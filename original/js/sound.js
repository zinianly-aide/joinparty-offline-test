/* sound */
(function () {
  'use strict';
  const { ref } = SL.reactivity;
  const { settings, fileStore } = SL;
  /*
   * 三个环节的音效：
   *   roll 抽奖滚动（循环播放，停止抽奖时淡出）
   *   flip 翻牌揭晓（工号每翻一下响一次）
   *   win  中奖（揭晓完成时）
   * 每个环节：参数面板上传的音频 > config.js 的音频路径 > 内置合成音效。
   * 上传的音频：对接后端时存到后端（/files 接口），否则存在本机浏览器（IndexedDB）。
   */
  const KINDS = ['roll', 'flip', 'win'];
  const LABELS = { roll: '抽奖滚动', flip: '翻牌揭晓', win: '中奖' };
  const storeKey = (kind) => `sound-${kind}`;

  let ctx = null;
  let master = null;
  let noise = null;
  /** 解码好的自定义音频 */
  const buffers = { roll: null, flip: null, win: null };
  /** 参数面板显示的说明 */
  const soundStatus = ref({ roll: '内置音效', flip: '内置音效', win: '内置音效' });
  const setStatus = (kind, text) => {
    soundStatus.value = { ...soundStatus.value, [kind]: text };
  };

  const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
  const kindOn = (kind) => settings.sound && settings[`${kind}SoundOn`];
  const kindVolume = (kind) => clamp01(settings[`${kind}SoundVolume`]);

  /** 音频环境（首次按键后才能出声） */
  const audio = () => {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        master = ctx.createGain();
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') void ctx.resume();
      master.gain.value = clamp01(settings.soundVolume);
      if (!noise) {
        noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++)
          data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
      }
      return ctx;
    } catch {
      return null;
    }
  };
  /** 播放一段音频，返回节点 */
  const playBuffer = (buffer, volume, loop = false) => {
    const ac = audio();
    if (!ac) return null;
    const src = ac.createBufferSource();
    src.buffer = buffer;
    src.loop = loop;
    const gain = ac.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(master);
    src.start();
    return { src, gain };
  };

  // ---------- 内置合成音效 ----------
  const synthTick = (volume, freq = 2200 + Math.random() * 600) => {
    const ac = audio();
    if (!ac || !noise) return;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ac.createGain();
    gain.gain.value = 0.35 * volume;
    src.connect(filter).connect(gain).connect(master);
    src.start();
  };
  const synthDing = (volume) => {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime;
    for (const [freq, delay] of [
      [880, 0],
      [1318.5, 0.09],
      [1760, 0.18],
    ]) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, t + delay);
      gain.gain.linearRampToValueAtTime(0.22 * volume, t + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 1.2);
      osc.connect(gain).connect(master);
      osc.start(t + delay);
      osc.stop(t + delay + 1.3);
    }
  };

  // ---------- 翻牌揭晓 ----------
  let lastTick = 0;
  /** 翻牌声，带限频 */
  const playTick = () => {
    if (!kindOn('flip')) return;
    const now = performance.now();
    if (now - lastTick < 45) return;
    lastTick = now;
    if (buffers.flip) playBuffer(buffers.flip, kindVolume('flip'));
    else synthTick(kindVolume('flip'));
  };

  // ---------- 中奖 ----------
  let lastDing = 0;
  /** 揭晓完成提示音：多张同时揭晓只响一次 */
  const playDing = () => {
    if (!kindOn('win')) return;
    const now = performance.now();
    if (now - lastDing < 400) return;
    lastDing = now;
    if (buffers.win) playBuffer(buffers.win, kindVolume('win'));
    else synthDing(kindVolume('win'));
  };

  // ---------- 抽奖滚动 ----------
  let rollNode = null;
  let rollTimer = 0;
  const startRoll = () => {
    stopRoll(0);
    if (!kindOn('roll')) return;
    if (buffers.roll) {
      rollNode = playBuffer(buffers.roll, kindVolume('roll'), true);
      return;
    }
    // 内置：快速的「哒哒」滚动声
    let n = 0;
    rollTimer = window.setInterval(() => {
      if (!kindOn('roll')) return;
      synthTick(kindVolume('roll') * 0.8, n++ % 2 ? 1500 : 1100);
    }, 85);
  };
  /** 停止滚动声，fade 秒内淡出 */
  const stopRoll = (fade = 0.35) => {
    clearInterval(rollTimer);
    rollTimer = 0;
    if (!rollNode) return;
    const { src, gain } = rollNode;
    rollNode = null;
    try {
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + fade);
      src.stop(t + fade + 0.05);
    } catch {
      // 已停止
    }
  };
  /** 面板调音量 / 开关时，正在播的滚动声跟着变 */
  const refreshRoll = () => {
    if (master) master.gain.value = clamp01(settings.soundVolume);
    if (rollNode) {
      if (!kindOn('roll')) stopRoll(0.1);
      else rollNode.gain.gain.value = kindVolume('roll');
    }
  };

  // ---------- 自定义音频 ----------
  const decode = async (blob) => {
    const ac = audio();
    if (!ac) throw new Error('浏览器不支持音频');
    return ac.decodeAudioData(await blob.arrayBuffer());
  };
  /** config.js 里的路径 */
  const loadConfigSound = async (kind) => {
    const url = String(settings[`${kind}Sound`] || '').trim();
    buffers[kind] = null;
    if (!url) return setStatus(kind, '内置音效');
    if (location.protocol === 'file:') {
      return setStatus(kind, `config.js 的音频（${url}）需要用网址打开，本地请用上传`);
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(String(res.status));
      buffers[kind] = await decode(await res.blob());
      setStatus(kind, `config.js 的音频：${url}`);
    } catch {
      console.warn(`config.js：音频 ${url} 加载失败，已改用内置音效`);
      setStatus(kind, `音频 ${url} 加载失败，已用内置音效`);
    }
  };
  const loadSound = async (kind) => {
    try {
      const blob = await fileStore.get(storeKey(kind));
      if (blob) {
        buffers[kind] = await decode(blob);
        return setStatus(kind, `上传的音频${blob.name ? `：${blob.name}` : ''}`);
      }
    } catch (error) {
      console.warn(`读取上传的${LABELS[kind]}音效失败`, error);
    }
    await loadConfigSound(kind);
  };
  const loadSounds = () => Promise.all(KINDS.map(loadSound));
  /** 上传音频：先解码确认能播，再存起来 */
  const setSoundFile = async (kind, file) => {
    if (!file || !KINDS.includes(kind)) return;
    let buffer;
    try {
      buffer = await decode(file);
    } catch {
      alert('这个文件不是能识别的音频，请换 MP3 / WAV / OGG / M4A');
      return;
    }
    buffers[kind] = buffer;
    setStatus(kind, `上传的音频：${file.name}`);
    try {
      await fileStore.put(storeKey(kind), file);
    } catch (error) {
      console.warn('保存音频失败', error);
      setStatus(kind, `上传的音频：${file.name}（保存失败，刷新后需要重新上传）`);
    }
  };
  const clearSoundFile = async (kind) => {
    try {
      await fileStore.remove(storeKey(kind));
    } catch (error) {
      console.warn('删除音频失败', error);
    }
    await loadConfigSound(kind);
  };
  /** 试听 */
  const previewSound = (kind) => {
    if (kind === 'roll') {
      startRoll();
      window.setTimeout(() => stopRoll(), 1500);
    } else if (kind === 'flip') {
      let n = 0;
      const timer = window.setInterval(() => {
        lastTick = 0;
        playTick();
        if (++n >= 8) clearInterval(timer);
      }, 110);
    } else {
      lastDing = 0;
      playDing();
    }
  };

  Object.assign(SL, {
    SOUND_KINDS: KINDS,
    SOUND_LABELS: LABELS,
    soundStatus,
    playTick,
    playDing,
    startRoll,
    stopRoll,
    refreshRoll,
    loadSounds,
    loadConfigSound,
    setSoundFile,
    clearSoundFile,
    previewSound,
  });
})();
