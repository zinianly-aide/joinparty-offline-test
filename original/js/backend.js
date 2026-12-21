/* 对接后端：奖池、奖项、开奖、设置同步 */
(function () {
  'use strict';
  const { ref, shallowRef } = SL.reactivity;
  const { api, settings, mergeSettings, replaceSettings, people, wonKeys, remoteFiles } = SL;
  const cfg = api.config;

  const PENDING_KEY = 'starlight-lottery:pending-round:v1';
  const SHOWN_KEY = 'starlight-lottery:last-shown-round:v1';

  /** 面板和提示条显示用的后端状态 */
  const info = ref({
    online: false,
    revision: null,
    poolCount: 0,
    wonCount: 0,
    currentPrizeId: '',
    latestRoundId: '',
    state: '',
    prizes: [],
    areas: [],
    missingPhotos: null,
    settingsOnServer: false,
    lastSync: 0,
    lastRound: null,
  });
  /** 屏幕右上角提示（出错、等待结果等），空字符串为不显示 */
  const notice = shallowRef({ text: '', level: 'info', at: 0 });
  const say = (text, level = 'info') => {
    notice.value = { text, level, at: Date.now() };
  };
  const patch = (fields) => {
    info.value = Object.assign({}, info.value, fields);
  };

  const readJson = (key) => {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null');
    } catch {
      return null;
    }
  };
  const writeJson = (key, value) => {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 忽略
    }
  };

  /** 抽奖区域：后端 /status 给了 currentAreaId（后台网页设置）就跟后端，否则用 api-config.js */
  let area = String(cfg.area || '');

  /** 字符串转固定种子（缺照片时画占位头像用） */
  const seedOf = (text) => {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  };
  /** 接口人员 → 大屏人员 */
  const toPerson = (item) => {
    const empNo = String(item.empNo ?? '');
    return {
      key: `emp-${empNo}`,
      empNo,
      name: String(item.name ?? ''),
      dept: String(item.dept ?? ''),
      areaId: String(item.areaId ?? ''),
      seed: seedOf(empNo),
      avatar: item.hasPhoto === false ? undefined : api.photoUrl(empNo, cfg.photoSize?.wall),
      avatarLarge: item.hasPhoto === false ? undefined : api.photoUrl(empNo, cfg.photoSize?.reveal),
    };
  };

  const errorText = (error) => error?.message || String(error);

  // ---------- 同步 ----------
  let showState = () => 'loop';
  let syncing = null;
  /** 抽奖或揭晓中后端有变化，回到待机后再同步 */
  let dirty = false;

  /** 横幅上的奖项名始终是后端当前奖项 */
  const applyPrizeName = () => {
    const current = info.value.prizes.find((p) => String(p.prizeId) === info.value.currentPrizeId);
    if (current?.name && settings.prizeName !== String(current.name)) {
      settings.prizeName = String(current.name);
    }
  };
  const applyPrizes = (prizes) => {
    const list = Array.isArray(prizes) ? prizes : [];
    const current = list.find((p) => p.selected) || list[0] || null;
    patch({ prizes: list, currentPrizeId: current ? String(current.prizeId) : '' });
    applyPrizeName();
  };

  const applyStatus = (data, revision) => {
    patch({
      online: true,
      revision,
      poolCount: Number(data?.poolCount) || 0,
      wonCount: Number(data?.wonCount) || 0,
      latestRoundId: String(data?.latestRoundId || ''),
      state: String(data?.state || ''),
      eventId: String(data?.eventId || ''),
    });
    if (typeof data?.currentAreaId === 'string') area = data.currentAreaId;
  };

  /** 全量同步：状态、奖项、区域、奖池、已中奖 */
  const syncAll = () => {
    if (syncing) return syncing;
    syncing = (async () => {
      try {
        const st = await api.status();
        applyStatus(st.data, st.revision);
        const [prizes, areas, pool, won] = await Promise.all([
          api.prizes(),
          api.areas().catch(() => ({ data: [] })),
          api.pool(area),
          api.winners({ area }).catch(() => ({ items: [] })),
        ]);
        applyPrizes(prizes.data);
        patch({ areas: Array.isArray(areas.data) ? areas.data : [] });
        people.value = pool.items.map(toPerson);
        const keys = new Set();
        for (const w of won.items) {
          if (!w.status || w.status === 'VALID') keys.add(`emp-${w.empNo}`);
        }
        wonKeys.value = keys;
        patch({ revision: pool.revision ?? info.value.revision, lastSync: Date.now() });
        dirty = false;
        void api
          .missingPhotos(area)
          .then((res) => patch({ missingPhotos: res.items.length }))
          .catch(() => patch({ missingPhotos: null }));
      } catch (error) {
        patch({ online: false });
        say(`后端同步失败：${errorText(error)}`, 'error');
        throw error;
      } finally {
        syncing = null;
      }
    })();
    return syncing;
  };

  /** 只更新奖项库存（开奖后） */
  const refreshPrizes = () =>
    api
      .prizes()
      .then((res) => applyPrizes(res.data))
      .catch(() => {});

  // ---------- 轮询 ----------
  let pollTimer = 0;
  const poll = async () => {
    try {
      const st = await api.status();
      const before = info.value;
      const wasOffline = !before.online;
      const changed = st.revision !== before.revision;
      applyStatus(st.data, st.revision);
      if (wasOffline) say('后端已恢复连接');
      const idle = showState() === 'loop';
      if (changed || wasOffline) {
        if (idle) await syncAll();
        else {
          dirty = true;
          patch({ revision: before.revision });
        }
      }
      // 后台网页改了大屏设置 / 背景图 / 音效：待机时生效，抽奖揭晓中等回到待机
      if (idle) await syncSettings(st.data);
    } catch (error) {
      if (info.value.online) say(`后端连接中断：${errorText(error)}`, 'error');
      patch({ online: false });
    } finally {
      pollTimer = window.setTimeout(poll, Math.max(0.5, Number(cfg.pollSeconds) || 2) * 1000);
    }
  };

  // ---------- 大屏设置（在后台网页里改，大屏只读） ----------
  let settingsRevision = null;
  let filesRevision = null;
  const applyRemoteSettings = (data) => {
    // 后台没保存过：用 config.js 默认值
    replaceSettings(
      mergeSettings(data && typeof data === 'object' && Object.keys(data).length ? data : null),
    );
    applyPrizeName();
  };
  const loadRemoteSettings = async () => {
    if (!cfg.settingsOnServer) return;
    try {
      const res = await api.getSettings();
      applyRemoteSettings(res.data);
      remoteFiles.on = true;
      patch({ settingsOnServer: true });
    } catch (error) {
      // 404：后端没有扩展接口，用 config.js 和本机保存的设置
      if (error?.status !== 404)
        say(`读取后端设置失败，先用本机设置：${errorText(error)}`, 'error');
    }
  };
  /** 版本号变了就重新读取设置、背景图、音效 */
  const syncSettings = async (status) => {
    if (!info.value.settingsOnServer) return;
    const sRev = status?.settingsRevision ?? null;
    const fRev = status?.filesRevision ?? null;
    if (sRev !== null && settingsRevision !== null && sRev !== settingsRevision) {
      try {
        applyRemoteSettings((await api.getSettings()).data);
      } catch {
        return;
      }
    }
    if (fRev !== null && filesRevision !== null && fRev !== filesRevision) {
      void SL.loadBackgroundImage();
      void SL.loadSounds();
    }
    settingsRevision = sRev;
    filesRevision = fRev;
  };

  // ---------- 断线恢复 ----------
  const roundWinners = async (roundId) => {
    const res = await api.winners({ roundId });
    return res.items.filter((w) => !w.status || w.status === 'VALID');
  };
  const recoverPending = async () => {
    const pending = readJson(PENDING_KEY);
    if (!pending?.roundId) return;
    try {
      const list = await roundWinners(pending.roundId);
      if (list.length) {
        writeJson(PENDING_KEY, null);
        writeJson(SHOWN_KEY, pending.roundId);
        say(`上一轮 ${pending.roundId} 已在后端登记 ${list.length} 人（断线前已完成，不重复抽取）`);
      }
      // 没查到：保留，下次开奖用同一个 roundId 重试
    } catch {
      // 查不到就保留，等下次开奖
    }
  };

  // ---------- 开奖 ----------
  const newRoundId = () => {
    const d = new Date();
    const pad = (n, w = 2) => String(n).padStart(w, '0');
    return `R${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}${pad(Math.floor(Math.random() * 1000), 3)}`;
  };

  /** 中奖人登记到本地（照片墙移除） */
  const markWon = (list, roundId, prizeName) => {
    const next = new Set(wonKeys.value);
    for (const p of list) next.add(p.key);
    wonKeys.value = next;
    writeJson(SHOWN_KEY, roundId);
    patch({
      latestRoundId: roundId,
      lastRound: { roundId, prizeName, winners: list.map((p) => p.empNo) },
    });
  };

  /** 大屏调用 POST /draw */
  const drawByApi = async (count) => {
    const prizeId = info.value.currentPrizeId;
    if (!prizeId) throw new Error('后端没有可用的奖项');
    let pending = readJson(PENDING_KEY);
    if (
      pending &&
      (pending.prizeId !== prizeId || pending.area !== area || pending.count !== count)
    ) {
      // 参数变了：先确认上次那一轮后端到底有没有完成
      const done = await roundWinners(pending.roundId);
      if (done.length) {
        writeJson(PENDING_KEY, null);
        const list = done.map(toPerson);
        markWon(list, pending.roundId, done[0].prizeName || '');
        say(`上次未显示的一轮 ${pending.roundId} 已在后端完成，直接揭晓`);
        return list;
      }
      pending = null;
    }
    if (!pending) {
      pending = {
        roundId: newRoundId(),
        prizeId,
        area,
        count,
        expectedRevision: info.value.revision,
      };
      // 先保存 roundId 再提交，超时重试用同一个 roundId
      writeJson(PENDING_KEY, pending);
    }
    let res;
    try {
      res = await api.draw({
        roundId: pending.roundId,
        prizeId: pending.prizeId,
        area: pending.area,
        count: pending.count,
        expectedRevision: pending.expectedRevision,
      });
    } catch (error) {
      const retryable = !error.status || error.status >= 500;
      if (retryable) {
        throw new Error(
          `${errorText(error)}，请再按一次（用同一轮次 ${pending.roundId} 重试，不会重复抽取）`,
        );
      }
      // 业务拒绝：这一轮作废
      writeJson(PENDING_KEY, null);
      if (error.status === 409) {
        await syncAll().catch(() => {});
        throw new Error(`${errorText(error)}，已重新同步，请再按一次`);
      }
      throw error;
    }
    writeJson(PENDING_KEY, null);
    const data = res.data || {};
    const list = (Array.isArray(data.winners) ? data.winners : []).map(toPerson);
    if (!list.length) throw new Error('后端没有返回中奖人');
    if (list.length !== count) say(`本轮只抽出 ${list.length} 人（请求 ${count} 人）`);
    patch({ revision: res.revision });
    markWon(list, pending.roundId, data.prizeName || '');
    void refreshPrizes();
    return list;
  };

  /** 原系统抽取：等最新一轮结果出来 */
  const drawByWatch = async (cancelled) => {
    const lastShown = readJson(SHOWN_KEY);
    let waited = false;
    for (;;) {
      if (cancelled()) throw new Error('已中止');
      try {
        const st = await api.status();
        applyStatus(st.data, st.revision);
        const roundId = String(st.data?.latestRoundId || '');
        if (roundId && roundId !== lastShown && st.data?.state !== 'DRAWING') {
          const done = await roundWinners(roundId);
          if (done.length) {
            const list = done.map(toPerson);
            markWon(list, roundId, done[0].prizeName || '');
            void refreshPrizes();
            if (waited) say('');
            return list;
          }
        }
      } catch (error) {
        say(`读取结果失败：${errorText(error)}，继续重试…`, 'error');
      }
      if (!waited) {
        waited = true;
        say('等待原系统抽取结果…');
      }
      await new Promise((r) => window.setTimeout(r, 1000));
    }
  };

  // ---------- 对外 ----------
  const backend = {
    get active() {
      return api.enabled;
    },
    info,
    notice,
    say,
    get area() {
      return area;
    },
    /** 启动：读设置、恢复上一轮、同步数据、开始轮询 */
    async init(getState) {
      if (!api.enabled) return;
      showState = getState || showState;
      await loadRemoteSettings();
      await recoverPending();
      try {
        await syncAll();
        const st = await api.status();
        settingsRevision = st.data?.settingsRevision ?? null;
        filesRevision = st.data?.filesRevision ?? null;
        if (readJson(SHOWN_KEY) === null) writeJson(SHOWN_KEY, info.value.latestRoundId || '');
      } catch {
        // 连不上也继续启动，轮询会自动重连
      }
      pollTimer = window.setTimeout(poll, 1000);
    },
    /** 第二次 Enter：拿本轮结果 */
    draw(count, cancelled = () => false) {
      return cfg.drawMode === 'watch' ? drawByWatch(cancelled) : drawByApi(count);
    },
    /** 回到待机时，抽奖中积压的变化补同步 */
    onIdle() {
      if (dirty) void syncAll().catch(() => {});
    },
    dispose() {
      clearTimeout(pollTimer);
    },
  };

  Object.assign(SL, { backend });
})();
