/* sound */
(function () {
  'use strict';
  const { settings } = SL;
  /** 翻牌音效（WebAudio 合成） */
  let ctx = null;
  let noise = null;
  let lastTick = 0;
  const audio = () => {
    if (!settings.sound) return null;
    try {
      ctx ?? (ctx = new AudioContext());
      if (ctx.state === 'suspended') void ctx.resume();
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
  /** 翻牌声，带限频 */
  const playTick = () => {
    const now = performance.now();
    if (now - lastTick < 45) return;
    lastTick = now;
    const ac = audio();
    if (!ac || !noise) return;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2200 + Math.random() * 600;
    const gain = ac.createGain();
    gain.gain.value = 0.35;
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start();
  };
  /** 揭晓提示音 */
  const playDing = () => {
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
      gain.gain.linearRampToValueAtTime(0.22, t + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + delay + 1.2);
      osc.connect(gain).connect(ac.destination);
      osc.start(t + delay);
      osc.stop(t + delay + 1.3);
    }
  };

  Object.assign(SL, { playTick, playDing });
})();
