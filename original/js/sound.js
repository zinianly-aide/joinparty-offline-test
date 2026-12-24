/* sound */
(function () {
  'use strict';
  const { ref } = SL.reactivity;
  const { settings, fileStore } = SL;
  /*
   * 背景音乐（循环播放，切换时淡入淡出）：
   *   before 抽奖前：照片墙待机时
   *   roll   抽奖中：照片滚动时
   *   after  抽奖后：中奖人全部揭晓后，直到回到照片墙
   * 音效：
   *   flip 翻牌（工号每翻一下响一次）
   *   win  中奖（揭晓完成时）
   *
   * 音频文件都放在 sounds 文件夹，路径写在 config.js；双击打开网页也能播放。
   * 优先级：参数面板上传的音频 > config.js 的路径 > 内置合成音效（抽奖前、抽奖后没有内置，为静音）。
   */
  const KINDS = ['before', 'roll', 'after', 'flip', 'win'];
  const LABELS = { before: '抽奖前', roll: '抽奖中', after: '抽奖后', flip: '翻牌', win: '中奖' };
  const FALLBACK = {
    before: '无音乐',
    roll: '内置音效',
    after: '无音乐',
    flip: '内置音效',
    win: '内置音效',
  };
  const storeKey = (kind) => `sound-${kind}`;

  let ctx = null;
  let master = null;
  let noise = null;
  /** 每种声音的来源：{ buffer } 上传的音频；{ players } 音频文件；null 用内置 */
  const sources = { before: null, roll: null, after: null, flip: null, win: null };
  /** 参数面板显示的说明 */
  const soundStatus = ref({ ...FALLBACK });
  const setStatus = (kind, text) => {
    soundStatus.value = { ...soundStatus.value, [kind]: text };
  };

  const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
  const kindOn = (kind) => settings.sound && settings[`${kind}SoundOn`];
  const kindVolume = (kind) => clamp01(settings[`${kind}SoundVolume`]);
  /** 音频文件直接用 <audio> 播放，音量要自己乘总音量 */
  const fileVolume = (kind) => kindVolume(kind) * clamp01(settings.soundVolume);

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

  // ---------- 音效 ----------
  /** 播放一次；没有音频文件时返回 false */
  const playOnce = (kind) => {
    const source = sources[kind];
    if (!source) return false;
    if (source.buffer) {
      playBuffer(source.buffer, kindVolume(kind));
      return true;
    }
    // 同一个文件准备了几个播放器轮流用，连续翻牌时声音可以重叠
    source.next = (source.next + 1) % source.players.length;
    const player = source.players[source.next];
    player.volume = fileVolume(kind);
    player.currentTime = 0;
    player.play().catch(() => {});
    return true;
  };

  let lastTick = 0;
  /** 翻牌声，带限频 */
  const playTick = () => {
    if (!kindOn('flip')) return;
    const now = performance.now();
    if (now - lastTick < 45) return;
    lastTick = now;
    if (!playOnce('flip')) synthTick(kindVolume('flip'));
  };

  let lastDing = 0;
  /** 揭晓完成提示音：多张同时揭晓只响一次 */
  const playDing = () => {
    if (!kindOn('win')) return;
    const now = performance.now();
    if (now - lastDing < 400) return;
    lastDing = now;
    if (!playOnce('win')) synthDing(kindVolume('win'));
  };

  // ---------- 背景音乐 ----------
  const FADE_IN = 0.6;
  const FADE_OUT = 0.5;
  /** 当前画面该放的音乐：before / roll / after，空为不放 */
  let scene = '';
  /** 正在放的：{ kind, source, setVolume, stop } */
  let playing = null;

  /** 音频文件循环播放 */
  const loopFile = (kind, player) => {
    let level = 0;
    let timer = 0;
    let stopped = false;
    const apply = () => (player.volume = clamp01(level * fileVolume(kind)));
    const fade = (to, seconds, done) => {
      clearInterval(timer);
      const step = (to - level) / Math.max(1, (seconds * 1000) / 40);
      timer = window.setInterval(() => {
        level += step;
        const end = step >= 0 ? level >= to : level <= to;
        if (end) {
          level = to;
          clearInterval(timer);
        }
        apply();
        if (end) done?.();
      }, 40);
    };
    player.loop = true;
    player.currentTime = 0;
    apply();
    const play = () => {
      player.play().then(
        () => !stopped && fade(1, FADE_IN),
        () => {}, // 浏览器要求先有按键或点击才能出声，见 resume
      );
    };
    play();
    return {
      setVolume: apply,
      resume: () => player.paused && play(),
      stop() {
        stopped = true;
        fade(0, FADE_OUT, () => player.pause());
      },
    };
  };
  /** 上传的音频循环播放 */
  const loopBuffer = (kind, buffer) => {
    const node = playBuffer(buffer, kindVolume(kind), true);
    if (!node) return null;
    return {
      setVolume: () => (node.gain.gain.value = kindVolume(kind)),
      resume: () => audio(),
      stop() {
        const t = ctx.currentTime;
        node.gain.gain.setValueAtTime(node.gain.gain.value, t);
        node.gain.gain.linearRampToValueAtTime(0, t + FADE_OUT);
        node.src.stop(t + FADE_OUT + 0.05);
      },
    };
  };
  /** 内置的「哒哒」滚动声 */
  const loopTicks = (kind) => {
    let n = 0;
    const timer = window.setInterval(
      () => synthTick(kindVolume(kind) * 0.8, n++ % 2 ? 1500 : 1100),
      85,
    );
    return { setVolume() {}, resume() {}, stop: () => clearInterval(timer) };
  };

  /** 让正在放的音乐和当前画面、开关、音量一致 */
  const refreshMusic = () => {
    if (master) master.gain.value = clamp01(settings.soundVolume);
    const kind = scene && kindOn(scene) ? scene : '';
    const source = kind ? sources[kind] : null;
    if (playing && playing.kind === kind && playing.source === source) {
      playing.setVolume();
      return;
    }
    playing?.stop();
    playing = null;
    if (!kind) return;
    let loop = null;
    if (source?.buffer) loop = loopBuffer(kind, source.buffer);
    else if (source) {
      // 上一次淡出还没结束时，换另一个播放器，互不影响
      source.next = (source.next + 1) % source.players.length;
      loop = loopFile(kind, source.players[source.next]);
    } else if (kind === 'roll') loop = loopTicks(kind);
    if (loop) playing = { kind, source, ...loop };
  };
  /** 画面切换时调用 */
  const playMusic = (next) => {
    scene = next;
    refreshMusic();
  };
  // 打开页面后第一次按键或点击，补放被浏览器拦住的音乐
  for (const type of ['keydown', 'pointerdown']) {
    window.addEventListener(type, () => playing?.resume(), true);
  }

  // ---------- 读取音频 ----------
  const decode = async (blob) => {
    const ac = audio();
    if (!ac) throw new Error('浏览器不支持音频');
    return ac.decodeAudioData(await blob.arrayBuffer());
  };
  /** 准备音频文件，读不到时报错 */
  const openFile = (url, count) =>
    new Promise((resolve, reject) => {
      const first = new Audio();
      first.preload = 'auto';
      first.oncanplaythrough = () => {
        first.oncanplaythrough = null;
        const players = [first];
        while (players.length < count) players.push(new Audio(url));
        resolve({ url, players, next: 0 });
      };
      first.onerror = () => reject(new Error('读取失败'));
      first.src = url;
    });
  /** config.js 里的路径 */
  const loadConfigSound = async (kind) => {
    const url = String(settings[`${kind}Sound`] || '').trim();
    // 已经在用这个文件：不重新读取，正在放的音乐不会从头开始
    if (url && sources[kind]?.url === url) return;
    if (!url) {
      sources[kind] = null;
      setStatus(kind, FALLBACK[kind]);
    } else {
      try {
        sources[kind] = await openFile(url, kind === 'flip' ? 8 : 2);
        setStatus(kind, url);
      } catch {
        sources[kind] = null;
        console.warn(`config.js：音频 ${url} 读取失败，已改用${FALLBACK[kind]}`);
        setStatus(kind, `${url} 读取失败，已改用${FALLBACK[kind]}`);
      }
    }
    refreshMusic();
  };
  const loadSound = async (kind) => {
    try {
      const blob = await fileStore.get(storeKey(kind));
      if (blob) {
        sources[kind] = { buffer: await decode(blob) };
        refreshMusic();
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
    sources[kind] = { buffer };
    refreshMusic();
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
    if (['before', 'roll', 'after'].includes(kind)) {
      const back = scene;
      playMusic(kind);
      window.setTimeout(() => scene === kind && playMusic(back), 4000);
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
    playMusic,
    refreshMusic,
    loadSounds,
    loadConfigSound,
    setSoundFile,
    clearSoundFile,
    previewSound,
  });
})();
