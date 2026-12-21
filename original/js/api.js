/* 后端接口（协议见《年会抽奖大屏接口协议》V1.0） */
(function () {
  'use strict';
  const cfg = Object.assign(
    {
      baseUrl: '',
      drawMode: 'draw',
      area: '',
      pollSeconds: 2,
      timeoutMs: 8000,
      pageSize: 500,
      photoSize: { wall: 'thumb', reveal: 'large' },
      settingsOnServer: true,
      authorization: '',
    },
    window.SL_API || {},
  );

  // 网址 ?api=... 临时切换后端，记在本机浏览器
  const OVERRIDE_KEY = 'starlight-lottery:api-base:v1';
  try {
    const query = new URLSearchParams(location.search);
    if (query.has('api')) {
      const value = (query.get('api') || '').trim();
      localStorage.setItem(OVERRIDE_KEY, JSON.stringify(value));
    }
    const saved = localStorage.getItem(OVERRIDE_KEY);
    if (saved !== null) cfg.baseUrl = JSON.parse(saved);
  } catch {
    // 忽略
  }
  cfg.baseUrl = String(cfg.baseUrl || '')
    .trim()
    .replace(/\/+$/, '');

  /** 接口返回的错误 */
  class ApiError extends Error {
    constructor(message, status, code, revision) {
      super(message);
      this.status = status;
      this.code = code;
      this.revision = revision;
    }
  }

  /** 最近一次响应的 revision */
  let lastRevision = null;

  const headers = (extra) => {
    const out = Object.assign({}, extra);
    if (cfg.authorization) out.Authorization = cfg.authorization;
    return out;
  };

  const buildUrl = (path, query) => {
    const url = new URL(cfg.baseUrl + path, location.href);
    for (const [key, value] of Object.entries(query || {})) {
      if (value === undefined || value === null || value === '') continue;
      url.searchParams.set(key, String(value));
    }
    return url.toString();
  };

  /** 发请求，返回 { revision, data }；失败抛 ApiError */
  const request = async (method, path, { query, body, timeoutMs } = {}) => {
    const init = { method, headers: headers(), cache: 'no-store' };
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs || cfg.timeoutMs);
    init.signal = controller.signal;
    let res;
    try {
      res = await fetch(buildUrl(path, query), init);
    } catch (error) {
      const timeout = error?.name === 'AbortError';
      throw new ApiError(timeout ? '请求超时' : '连不上后端', 0, timeout ? 'TIMEOUT' : 'NETWORK');
    } finally {
      clearTimeout(timer);
    }
    let json = null;
    try {
      json = await res.json();
    } catch {
      // 非 JSON
    }
    if (json && typeof json.revision === 'number') lastRevision = json.revision;
    const code = json?.code ?? res.status;
    if (!res.ok || (json && code !== 200)) {
      const message = json?.message || `HTTP ${res.status}`;
      throw new ApiError(message, res.status, code, json?.revision);
    }
    return { revision: json?.revision ?? null, data: json ? json.data : null };
  };

  const get = (path, query) => request('GET', path, { query });
  const post = (path, body, options) => request('POST', path, Object.assign({ body }, options));

  /** 分页拉完整列表；中途 revision 变化就从头再拉 */
  const getAllPages = async (path, query) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const items = [];
      let revision = null;
      let offset = 0;
      let total = Infinity;
      let changed = false;
      while (offset < total) {
        const res = await get(path, Object.assign({}, query, { limit: cfg.pageSize, offset }));
        if (revision === null) revision = res.revision;
        else if (res.revision !== revision) {
          changed = true;
          break;
        }
        const page = res.data || {};
        total = Number(page.total) || 0;
        const list = Array.isArray(page.items) ? page.items : [];
        items.push(...list);
        if (!list.length) break;
        offset += list.length;
      }
      if (!changed) return { revision, items };
    }
    throw new ApiError('后端数据一直在变化，同步失败', 0, 'UNSTABLE');
  };

  const api = {
    config: cfg,
    get enabled() {
      return !!cfg.baseUrl;
    },
    get revision() {
      return lastRevision;
    },
    ApiError,
    request,
    status: () => get('/status'),
    pool: (area) => getAllPages('/pool', { area }),
    emp: (no) => get('/emp', { no }),
    check: (no) => get('/check', { no }),
    areas: () => get('/areas'),
    prizes: () => get('/prizes'),
    selectPrize: (prizeId, expectedRevision) =>
      post('/prize/select', { prizeId, expectedRevision }),
    draw: (body) => post('/draw', body, { timeoutMs: Math.max(cfg.timeoutMs, 15000) }),
    winners: (query) => getAllPages('/winners', query),
    missingPhotos: (area) => getAllPages('/photos/missing', { area }),
    photoUrl: (empNo, size) => buildUrl('/photo', { no: empNo, size }),
    // ---------- 扩展：设置和上传文件存到后端 ----------
    getSettings: () => get('/settings'),
    putSettings: (settings) => request('PUT', '/settings', { body: { settings } }),
    getFile: async (key) => {
      const res = await fetch(buildUrl(`/files/${encodeURIComponent(key)}`), {
        headers: headers(),
        cache: 'no-store',
      });
      // 204：后端没有这个文件
      if (res.status === 204 || res.status === 404) return undefined;
      if (!res.ok) throw new ApiError(`HTTP ${res.status}`, res.status, res.status);
      const blob = await res.blob();
      const name = decodeURIComponent(res.headers.get('X-File-Name') || '');
      return new File([blob], name || key, { type: blob.type });
    },
    putFile: async (key, file) => {
      const res = await fetch(buildUrl(`/files/${encodeURIComponent(key)}`), {
        method: 'PUT',
        headers: headers({
          'Content-Type': file.type || 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name || key),
        }),
        body: file,
      });
      if (!res.ok) throw new ApiError(`上传失败 HTTP ${res.status}`, res.status, res.status);
    },
    removeFile: async (key) => {
      const res = await fetch(buildUrl(`/files/${encodeURIComponent(key)}`), {
        method: 'DELETE',
        headers: headers(),
      });
      if (!res.ok && res.status !== 404)
        throw new ApiError(`删除失败 HTTP ${res.status}`, res.status, res.status);
    },
  };

  Object.assign(SL, { api });
})();
