/* 对接后端：奖池、奖项、开奖、设置同步 */
(function () {
  'use strict';
  const { ref, shallowRef } = SL.reactivity;
  const { api, settings, mergeSettings, replaceSettings, people, wonKeys, remoteFiles } = SL;
  const cfg = api.config;

  const PENDING_KEY = 'starlight-lottery-release:pending-round:v1';

  /** 面板和提示条显示用的后端状态 */
  const info = ref({
    online: false,
    revision: null,
    poolCount: 0,
    wonCount: 0,
    currentPrizeId: '',
    statusPrizeId: '',
    latestRoundId: '',
    state: '',
    prizes: [],
    areas: [],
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

  /** 抽奖区域编号，空 = 全部；在大屏上选（按 P），记在本机，刷新后不变 */
  const AREA_KEY = 'starlight-lottery-release:area:v1';
  let area = String(readJson(AREA_KEY) || '');
  const setArea = (next) => {
    area = next;
    writeJson(AREA_KEY, next || null);
  };
  /** 演示后端的后台网页也能改区域（/status 的 currentAreaId），改了就跟着变 */
  let serverArea = '';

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
    // 当前奖项：/prizes 的 selected，没有就看 /status 的 currentPrizeId
    const current =
      list.find((p) => p.selected) ||
      list.find((p) => String(p.prizeId) === info.value.statusPrizeId) ||
      list[0] ||
      null;
    patch({ prizes: list, currentPrizeId: current ? String(current.prizeId) : '' });
    applyPrizeName();
  };

  const applyStatus = (data, revision) => {
    patch({
      online: true,
      revision,
      poolCount: Number(data?.poolCount) || 0,
      wonCount: Number(data?.wonCount) || 0,
      statusPrizeId: String(data?.currentPrizeId || ''),
      latestRoundId: String(data?.latestRoundId || ''),
      state: String(data?.state || ''),
      eventId: String(data?.eventId || ''),
    });
    if (typeof data?.currentAreaId === 'string' && data.currentAreaId !== serverArea) {
      serverArea = data.currentAreaId;
      setArea(serverArea);
    }
  };

  /** 名单内容没变（只是换了奖项等）：保留原来的，照片墙不用重新加载 */
  const samePeople = (a, b) => {
    if (a.length !== b.length) return false;
    const old = new Map(a.map((p) => [p.key, p]));
    return b.every((p) => {
      const q = old.get(p.key);
      return q && q.name === p.name && q.dept === p.dept && q.avatar === p.avatar;
    });
  };

  /** 全量同步：状态、奖项、奖池、已中奖 */
  const syncAll = () => {
    if (syncing) return syncing;
    syncing = (async () => {
      try {
        const st = await api.status();
        applyStatus(st.data, st.revision);
        const [prizes, pool, won] = await Promise.all([
          api.prizes(),
          api.pool(area),
          api.winners({ area }).catch(() => ({ items: [] })),
        ]);
        applyPrizes(prizes.data);
        const list = pool.items.map(toPerson);
        if (!samePeople(people.value, list)) people.value = list;
        const keys = new Set();
        for (const w of won.items) {
          if (!w.status || w.status === 'VALID') keys.add(`emp-${w.empNo}`);
        }
        wonKeys.value = keys;
        patch({ revision: pool.revision ?? info.value.revision, lastSync: Date.now() });
        dirty = false;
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

  // ---------- 切换奖项和区域 ----------
  /** 等正在进行的同步结束，再完整同步一次 */
  const resync = async () => {
    if (syncing) await syncing.catch(() => {});
    await syncAll();
  };
  /** 上一轮请求过但还不知道结果时不能切换，否则结果会对不上 */
  const checkNoPending = () => {
    if (readJson(PENDING_KEY)) throw new Error('上一轮还没有结果，请先按两次 Enter 完成上一轮');
  };
  /** 07 切换奖项，成功后重新读取奖项和名单 */
  const selectPrize = async (prizeId) => {
    checkNoPending();
    if (prizeId === info.value.currentPrizeId) return;
    try {
      await api.selectPrize({ prizeId, expectedRevision: info.value.revision });
    } catch (error) {
      if (error.status === 409) {
        await resync().catch(() => {});
        throw new Error(`${errorText(error)}，数据已刷新，请重新选择`);
      }
      throw error;
    }
    await resync();
  };
  /** 切换区域：只影响大屏读名单（02）和开奖（08）时带的 area */
  const selectArea = async (areaId) => {
    checkNoPending();
    if (areaId === area) return;
    const before = area;
    setArea(areaId);
    try {
      await resync();
    } catch (error) {
      setArea(before);
      throw error;
    }
  };
  /** 05 读取区域列表；后端没有分区时为空 */
  const loadAreas = async () => {
    try {
      const { data } = await api.areas();
      patch({ areas: Array.isArray(data) ? data : [] });
    } catch {
      patch({ areas: [] });
    }
  };

  // ---------- 轮询 ----------
  let pollTimer = 0;
  const poll = async () => {
    try {
      const st = await api.status();
      const before = info.value;
      const wasOffline = !before.online;
      const changed = st.revision !== before.revision;
      applyStatus(st.data, st.revision);
      const idle = showState() === 'loop';
      if (changed || wasOffline) {
        if (idle) await syncAll();
        else {
          dirty = true;
          patch({ revision: before.revision });
        }
      }
      if (wasOffline) say('后端已恢复连接');
      // 后台网页改了大屏设置 / 背景图 / 音效：待机时生效，抽奖揭晓中等回到待机
      if (idle) await syncSettings(st.data);
    } catch (error) {
      // keep：断线期间提示一直显示，恢复后自动消失
      if (info.value.online) say(`后端连接中断：${errorText(error)}`, 'error keep');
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
  /** 开场动画结束后要显示的提示 */
  let startNotice = '';
  const recoverPending = async () => {
    const pending = readJson(PENDING_KEY);
    if (!pending?.roundId) return;
    try {
      const list = await roundWinners(pending.roundId);
      // 后端已抽完、但大屏没显示完就关了或刷新了：下次开奖直接显示这一轮
      if (list.length) {
        writeJson(PENDING_KEY, Object.assign(pending, { done: true }));
        startNotice = '上一轮已经抽完，但中奖人还没显示完。按两次 Enter 显示上一轮的中奖人';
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

  /** 已拿到结果、正在大屏上显示的轮次；显示完才清除，中途刷新可以重新显示 */
  let showingRound = '';
  const clearShown = () => {
    if (showingRound && readJson(PENDING_KEY)?.roundId === showingRound)
      writeJson(PENDING_KEY, null);
    showingRound = '';
  };

  /** 中奖人登记到本地（照片墙移除） */
  const markWon = (list, roundId, prizeName) => {
    const next = new Set(wonKeys.value);
    for (const p of list) next.add(p.key);
    wonKeys.value = next;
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
      (pending.done ||
        pending.prizeId !== prizeId ||
        pending.area !== area ||
        pending.count !== count)
    ) {
      // 上一轮没显示完，或参数变了：先查上一轮后端到底有没有完成
      const done = await roundWinners(pending.roundId);
      if (done.length) {
        showingRound = pending.roundId;
        const list = done.map(toPerson);
        markWon(list, pending.roundId, done[0].prizeName || '');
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
        // 版本变了：刷新后再按一次就行；版本没变：名额或人数不够等，再按也没用，只显示原因
        if (info.value.revision === pending.expectedRevision)
          throw new Error(`${errorText(error)}，按 Esc 返回照片墙`);
        throw new Error(`${errorText(error)}，已重新同步，请再按一次`);
      }
      throw error;
    }
    const data = res.data || {};
    const list = (Array.isArray(data.winners) ? data.winners : []).map(toPerson);
    if (!list.length) {
      writeJson(PENDING_KEY, null);
      throw new Error('后端没有返回中奖人，按 Esc 返回照片墙');
    }
    showingRound = pending.roundId;
    patch({ revision: res.revision });
    const prize = info.value.prizes.find((p) => String(p.prizeId) === prizeId);
    markWon(list, pending.roundId, data.prizeName || prize?.name || '');
    void refreshPrizes();
    return list;
  };

  // ---------- 对外 ----------
  const backend = {
    get active() {
      return !!cfg.baseUrl;
    },
    info,
    notice,
    say,
    get area() {
      return area;
    },
    /** 启动：读设置、恢复上一轮、同步数据、开始轮询 */
    async init(getState) {
      if (!cfg.baseUrl) return;
      showState = getState || showState;
      await loadRemoteSettings();
      await recoverPending();
      try {
        await syncAll();
        const st = await api.status();
        settingsRevision = st.data?.settingsRevision ?? null;
        filesRevision = st.data?.filesRevision ?? null;
      } catch {
        // 连不上也继续启动，轮询会自动重连
      }
      pollTimer = window.setTimeout(poll, 1000);
    },
    /** 第二次 Enter：拿本轮结果 */
    draw: drawByApi,
    selectPrize,
    selectArea,
    loadAreas,
    /** 中奖人全部显示完 */
    onShown: clearShown,
    /** 开场动画结束 */
    onReady() {
      if (startNotice) say(startNotice, 'keep');
      startNotice = '';
    },
    /** 回到待机时，抽奖中积压的变化补同步 */
    onIdle() {
      clearShown();
      if (dirty) void syncAll().catch(() => {});
    },
    dispose() {
      clearTimeout(pollTimer);
    },
  };

  Object.assign(SL, { backend });
})();
