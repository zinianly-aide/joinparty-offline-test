/* settings */
(function () {
  'use strict';
  const { reactive, watch } = SL.reactivity;
  const TRANSITION_EDGES = [
    { key: 'textToSphere', label: '文字散开（变成其他图案）' },
    { key: 'sphereToHelix', label: '球 → DNA（分裂）' },
    { key: 'helixToGiant', label: 'DNA → 巨幕' },
    { key: 'giantToSphere', label: '巨幕 → 3D 球' },
    { key: 'giantToText', label: '出现文字（2027 F10）' },
    { key: 'backToLoop', label: '揭晓后回到照片墙' },
  ];
  const TRANSITION_TYPES = [
    { value: 'morph', label: '飞行重组（弧线）' },
    { value: 'split', label: '分裂拉伸' },
    { value: 'explode', label: '爆散重组' },
    { value: 'vortex', label: '旋涡' },
    { value: 'dissolve', label: '渐隐渐显' },
    { value: 'zoom', label: '穿越缩放' },
    { value: 'galaxy', label: '银河汇聚' },
    { value: 'wind', label: '随风飘散' },
    { value: 'approach', label: '由远及近' },
  ];
  const EASINGS = [
    { value: 'smooth', label: '平滑' },
    { value: 'smoother', label: '强平滑' },
    { value: 'back', label: '回弹' },
    { value: 'expo', label: '急停' },
    { value: 'linear', label: '匀速' },
  ];
  /** 内置默认值，config.js 缺项时使用 */
  const BUILTIN_DEFAULTS = {
    settingsVersion: 9,
    shapeText: '2027 F10',
    slogan: '',
    prizeName: '星耀幸运奖',
    prizeSubtitle: '正在揭晓获奖员工...',
    prizeSubtitleDone: '恭喜以下获奖员工',
    showWinnerName: true,
    textSeconds: 8,
    textFlipGap: 4.5,
    rollFlipGap: 0.7,
    sphereSeconds: 5,
    helixSeconds: 2,
    giantSeconds: 5,
    textEveryCycle: false,
    shapeOrder: 'journey',
    textRows: 8,
    textWidth: 0.92,
    textHeight: 0,
    motionSpeed: 1,
    cameraDrift: 0.6,
    stageScale: 1,
    stageOffsetY: 0,
    sphereSize: 1.2,
    sphereCount: 260,
    sphereSpeed: 75,
    sphereRing: true,
    helixSpeedRatio: 0.5,
    giantRows: 5,
    giantCardSize: 420,
    giantSpeed: 75,
    rollBoost: 3,
    winnerCount: 3,
    digitSeconds: 1,
    revealMode: 'together',
    revealRows: 'auto',
    revealCardScale: 1,
    allowRepeat: false,
    sound: true,
    soundVolume: 0.8,
    beforeSoundOn: true,
    beforeSoundVolume: 0.4,
    beforeSound: 'sounds/抽奖前.mp3',
    rollSoundOn: true,
    rollSoundVolume: 0.6,
    rollSound: 'sounds/抽奖中.mp3',
    afterSoundOn: true,
    afterSoundVolume: 0.5,
    afterSound: 'sounds/抽奖后.mp3',
    flipSoundOn: true,
    flipSoundVolume: 0.8,
    flipSound: 'sounds/翻牌.mp3',
    winSoundOn: true,
    winSoundVolume: 0.8,
    winSound: 'sounds/中奖.mp3',
    ringColor: '#7fffff',
    transitions: {
      textToSphere: { type: 'wind', duration: 3.4, stagger: 0.45, easing: 'smooth' },
      sphereToHelix: { type: 'split', duration: 1.8, stagger: 0.35, easing: 'smoother' },
      helixToGiant: { type: 'explode', duration: 2.4, stagger: 0.4, easing: 'smoother' },
      giantToSphere: { type: 'vortex', duration: 2.4, stagger: 0.45, easing: 'smoother' },
      giantToText: { type: 'galaxy', duration: 4.4, stagger: 0.45, easing: 'linear' },
      toReveal: { type: 'zoom', duration: 1.4, stagger: 0.3, easing: 'expo' },
      backToLoop: { type: 'dissolve', duration: 1.8, stagger: 0.5, easing: 'smooth' },
    },
    aspect: 'custom',
    customWidth: 9216,
    customHeight: 1728,
    renderScale: 1,
    quality: 'high',
    bloom: false,
    depthBlur: false,
    starfield: true,
    stageLights: true,
    backgroundImage: 'images/星空背景.jpg',
    backgroundDim: 0.2,
    showFps: false,
    askFullscreen: true,
    demoPeople: 300,
    buttonKeys: ['Space', 'Enter', 'NumpadEnter', 'PageDown', 'ArrowRight'],
    buttonDebounceMs: 800,
  };
  const clone = (value) => JSON.parse(JSON.stringify(value));

  /**
   * 默认配置 = 内置默认值 + config.js
   * 类型不对的项忽略
   */
  const applyConfig = (base, config) => {
    if (!config || typeof config !== 'object') return base;
    for (const key of Object.keys(base)) {
      if (key === 'settingsVersion' || !(key in config)) continue;
      const value = config[key];
      if (key === 'transitions') {
        for (const edge of Object.keys(base.transitions)) {
          const spec = value?.[edge];
          if (!spec || typeof spec !== 'object') continue;
          for (const field of Object.keys(base.transitions[edge])) {
            if (typeof spec[field] === typeof base.transitions[edge][field]) {
              base.transitions[edge][field] = spec[field];
            }
          }
        }
        continue;
      }
      if (typeof value === typeof base[key] || (Array.isArray(base[key]) && Array.isArray(value))) {
        base[key] = clone(value);
      } else {
        console.warn(`config.js：${key} 的值类型不对，已改用内置默认值`, value);
      }
    }
    return base;
  };
  const DEFAULT_SETTINGS = applyConfig(clone(BUILTIN_DEFAULTS), window.SL_CONFIG);
  const STORAGE_KEY = 'starlight-lottery-release:settings:v1';
  /** 合并存档，缺的字段用默认值 */
  const mergeSettings = (raw) => {
    const base = clone(DEFAULT_SETTINGS);
    if (!raw || typeof raw !== 'object') return base;
    const source = raw;
    for (const key of Object.keys(base)) {
      if (!(key in source)) continue;
      if (key === 'transitions') {
        const transitions = source.transitions;
        for (const edge of Object.keys(base.transitions)) {
          if (transitions?.[edge]) Object.assign(base.transitions[edge], transitions[edge]);
        }
        continue;
      }
      const value = source[key];
      if (typeof value === typeof base[key] || (Array.isArray(base[key]) && Array.isArray(value))) {
        base[key] = value;
      }
    }
    return base;
  };
  /**
   * config.js 中有变化的项覆盖存档
   */
  const CONFIG_STAMP_KEY = 'starlight-lottery-release:config-stamp:v1';
  const applyConfigChanges = (merged) => {
    let stamp = null;
    try {
      stamp = JSON.parse(localStorage.getItem(CONFIG_STAMP_KEY) || 'null');
    } catch {
      stamp = null;
    }
    if (stamp && typeof stamp === 'object') {
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (key === 'settingsVersion') continue;
        if (key === 'transitions') {
          for (const edge of Object.keys(DEFAULT_SETTINGS.transitions)) {
            for (const field of Object.keys(DEFAULT_SETTINGS.transitions[edge])) {
              const now = DEFAULT_SETTINGS.transitions[edge][field];
              if (!same(now, stamp.transitions?.[edge]?.[field]))
                merged.transitions[edge][field] = now;
            }
          }
          continue;
        }
        if (!same(DEFAULT_SETTINGS[key], stamp[key])) merged[key] = clone(DEFAULT_SETTINGS[key]);
      }
    }
    try {
      localStorage.setItem(CONFIG_STAMP_KEY, JSON.stringify(DEFAULT_SETTINGS));
    } catch {
      // 忽略存储失败
    }
  };

  const load = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      const merged = mergeSettings(raw);
      // v2
      if (raw && Number(raw.settingsVersion || 1) < 3) {
        // v2、v3：照片数量和大小
        merged.sphereCount = DEFAULT_SETTINGS.sphereCount;
        merged.giantRows = DEFAULT_SETTINGS.giantRows;
        merged.giantCardSize = DEFAULT_SETTINGS.giantCardSize;
      }
      if (raw && Number(raw.settingsVersion || 1) < 4) {
        // v4：描边颜色、泛光、景深
        if (merged.ringColor === '#4fd6ff') merged.ringColor = DEFAULT_SETTINGS.ringColor;
        merged.bloom = false;
        merged.depthBlur = false;
      }
      if (raw && Number(raw.settingsVersion || 1) < 5) {
        // v5：rollBoost
        if (merged.rollBoost === 2.5) merged.rollBoost = DEFAULT_SETTINGS.rollBoost;
      }
      if (raw && Number(raw.settingsVersion || 1) < 6) {
        // v6：rollBoost 改为 3
        if (merged.rollBoost === 1.8) merged.rollBoost = DEFAULT_SETTINGS.rollBoost;
      }
      if (raw && Number(raw.settingsVersion || 1) < 7) {
        // v7：球和巨幕转速调快为 1.5 倍
        merged.sphereSpeed = Math.min(150, Math.round(merged.sphereSpeed * 1.5));
        merged.giantSpeed = Math.min(150, Math.round(merged.giantSpeed * 1.5));
        // 2027 和 F10 中间要有空格
        if (merged.shapeText.replace(/\s+/g, '') === '2027F10') merged.shapeText = '2027 F10';
      }
      // 旧的默认副标题
      if (merged.prizeSubtitle === '后三位已揭晓 · 前三位依次翻牌') {
        merged.prizeSubtitle = DEFAULT_SETTINGS.prizeSubtitle;
      }
      merged.settingsVersion = DEFAULT_SETTINGS.settingsVersion;
      applyConfigChanges(merged);
      return merged;
    } catch {
      return clone(DEFAULT_SETTINGS);
    }
  };
  const settings = reactive(load());
  let saveTimer = 0;
  watch(
    settings,
    () => {
      clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      }, 300);
    },
    { deep: true },
  );
  const replaceSettings = (next) => {
    Object.assign(settings, clone(next));
  };
  const resetSettings = () => replaceSettings(DEFAULT_SETTINGS);
  /** 性能档：standard 关闭特效并限制照片数 */
  const effective = {
    sphereCount: () =>
      settings.quality === 'standard' ? Math.min(settings.sphereCount, 600) : settings.sphereCount,
    textRows: () =>
      Math.max(4, Math.min(settings.quality === 'standard' ? 16 : 24, settings.textRows)),
    /** 文字最多用的照片数 */
    textMax: () => (settings.quality === 'standard' ? 600 : 1500),
    giantRows: () =>
      settings.quality === 'standard' ? Math.min(settings.giantRows, 10) : settings.giantRows,
    bloom: () => settings.quality === 'high' && settings.bloom,
    depthBlur: () => settings.quality === 'high' && settings.depthBlur,
    atlasCount: () => (settings.quality === 'standard' ? 8 : 16),
  };

  Object.assign(SL, {
    TRANSITION_EDGES,
    TRANSITION_TYPES,
    EASINGS,
    DEFAULT_SETTINGS,
    mergeSettings,
    settings,
    replaceSettings,
    resetSettings,
    effective,
  });
})();
