/*
 * 后端接口：所有接口都在这一个文件里
 *
 * 对接只需要两步：
 *   1. 把下面的 baseUrl 改成你的后端地址；
 *   2. 接口路径不一样时，改「二、接口」里对应的那一行。
 */
(function () {
  'use strict';

  // ==================== 一、配置 ====================
  const config = {
    /** 后端地址，末尾不加 /，例如 'http://192.168.1.20:8080'；留空 = 不连后端 */
    baseUrl: '',
    /** 不连后端时，是否显示演示名单和演示头像 */
    demo: true,

    // 下面的一般不用改
    pollSeconds: 2, // 待机时每几秒查一次后端状态
    timeoutMs: 8000, // 请求超时（毫秒）
    pageSize: 500, // 名单每页拉多少人
    photoSize: { wall: 'thumb', reveal: 'large' }, // 照片尺寸：照片墙 / 中奖卡片
    settingsOnServer: true, // 后端有 /settings 接口时，从后端读大屏设置
  };

  // ==================== 二、接口 ====================
  // 注释里的编号对应《年会抽奖大屏接口协议 V1.0》
  const api = {
    /** 01 查状态：revision 变了，大屏就重新读名单和奖项 */
    status: () => get('/status'),

    /** 02 奖池名单：还没中奖的人；area 为区域编号，空 = 全部（自动翻页拉完） */
    pool: (area) => getAll('/pool', { area }),

    /** 05 区域列表 */
    areas: () => get('/areas'),

    /** 06 奖项列表 */
    prizes: () => get('/prizes'),

    /** 07 切换奖项：{ prizeId, expectedRevision } */
    selectPrize: (body) => post('/prize/select', body),

    /** 08 开奖：{ roundId, prizeId, area, count, expectedRevision } */
    draw: (body) => post('/draw', body, 15000),

    /** 09 中奖记录（自动翻页拉完） */
    winners: (query) => getAll('/winners', query),

    /** 11 员工照片地址，直接给 <img> 用 */
    photoUrl: (empNo, size) => buildUrl('/photo', { no: empNo, size }),

    // ---------- 可选：大屏设置、背景图、音效存在后端时才用，没有可以不做 ----------
    getSettings: () => get('/settings'),
    getFile: (key) => downloadFile(`/files/${key}`, key),
    putFile: (key, file) => uploadFile(`/files/${key}`, key, file),
    removeFile: (key) => deleteFile(`/files/${key}`),
  };

  // ==================== 三、请求方法（不用改） ====================

  /** 接口报错：message 会显示在大屏右上角 */
  class ApiError extends Error {
    constructor(message, status, code) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }

  /** 拼完整地址，空参数不带 */
  function buildUrl(path, query) {
    const url = new URL(config.baseUrl + path, location.href);
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
    }
    return url.toString();
  }

  /** 发请求并用 read 读取返回内容；超时（包括内容没传完）或连不上时报错 */
  async function send(method, path, read, { query, headers, body, timeoutMs } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs || config.timeoutMs);
    try {
      const res = await fetch(buildUrl(path, query), {
        method,
        headers,
        body,
        cache: 'no-store',
        signal: controller.signal,
      });
      return await read(res);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error?.name === 'AbortError') throw new ApiError('请求超时', 0, 'TIMEOUT');
      throw new ApiError('连不上后端', 0, 'NETWORK');
    } finally {
      clearTimeout(timer);
    }
  }

  /** 解析返回的 { code, message, revision, data }，code 不是 200 就报错 */
  async function readJson(res) {
    const json = await res.json().catch((error) => {
      if (error?.name === 'AbortError') throw error;
      return null;
    });
    const code = json?.code ?? res.status;
    if (!res.ok || code !== 200) {
      throw new ApiError(json?.message || `HTTP ${res.status}`, res.status, code);
    }
    return { revision: json?.revision ?? null, data: json?.data ?? null };
  }

  async function get(path, query) {
    return send('GET', path, readJson, { query });
  }

  async function post(path, body, timeoutMs) {
    const headers = { 'Content-Type': 'application/json' };
    return send('POST', path, readJson, { headers, body: JSON.stringify(body), timeoutMs });
  }

  /** 一页一页拉完；中途数据变了（revision 不同）就从头再拉 */
  async function getAll(path, query) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const items = [];
      let revision = null;
      let changed = false;
      for (;;) {
        const page = { limit: config.pageSize, offset: items.length };
        const res = await get(path, Object.assign({}, query, page));
        if (items.length && res.revision !== revision) {
          changed = true;
          break;
        }
        revision = res.revision;
        const list = res.data?.items || [];
        items.push(...list);
        if (!list.length || items.length >= (Number(res.data.total) || 0)) break;
      }
      if (!changed) return { revision, items };
    }
    throw new ApiError('后端数据一直在变化，同步失败', 0, 'UNSTABLE');
  }

  async function downloadFile(path, key) {
    const read = async (res) => {
      if (res.status === 204 || res.status === 404) return undefined; // 没上传过
      if (!res.ok) throw new ApiError(`HTTP ${res.status}`, res.status, res.status);
      const blob = await res.blob();
      const name = decodeURIComponent(res.headers.get('X-File-Name') || '');
      return new File([blob], name || key, { type: blob.type });
    };
    return send('GET', path, read, { timeoutMs: 60000 });
  }

  async function uploadFile(path, key, file) {
    const headers = {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name || key),
    };
    const read = (res) => {
      if (!res.ok) throw new ApiError(`上传失败 HTTP ${res.status}`, res.status, res.status);
    };
    return send('PUT', path, read, { headers, body: file, timeoutMs: 60000 });
  }

  async function deleteFile(path) {
    return send('DELETE', path, (res) => {
      if (!res.ok && res.status !== 404)
        throw new ApiError(`删除失败 HTTP ${res.status}`, res.status, res.status);
    });
  }

  // 网址后加 ?api=后端地址 可临时切换（这台电脑会记住）；?api= 留空则恢复用上面的 baseUrl
  try {
    const KEY = 'starlight-lottery-release:api-base:v1';
    const query = new URLSearchParams(location.search);
    if (query.has('api')) localStorage.setItem(KEY, JSON.stringify(query.get('api').trim()));
    config.baseUrl = JSON.parse(localStorage.getItem(KEY) || '""') || config.baseUrl;
  } catch {
    // 浏览器禁用了本地存储：直接用 baseUrl
  }
  config.baseUrl = config.baseUrl.trim().replace(/\/+$/, '');

  api.config = config;
  SL.api = api;
})();
