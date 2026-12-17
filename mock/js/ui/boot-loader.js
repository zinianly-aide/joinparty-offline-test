/* 开场加载动画 */
(function () {
  'use strict';
  const { h } = SL.dom;

  /** 加载动画：旋转光点 + 进度条 */
  const createBootLoader = () => {
    const rings = [1, 2, 3].map((ring) => {
      const count = ring * 4 + 2;
      return h(
        `span.ring.r${ring}`,
        {},
        Array.from({ length: count }, (_, i) =>
          h('i', { style: { '--a': `${(360 / count) * (i + 1)}deg` } }),
        ),
      );
    });
    const fill = h('div.fill', { style: { width: '0%' } });
    const hint = h('div.hint', { text: '正在加载头像 0%' });
    const el = h('div.boot', {}, [
      h('div.orbit', {}, [...rings, h('b.core')]),
      h('div.bar', {}, [fill]),
      hint,
    ]);
    return {
      el,
      setProgress(progress) {
        const pct = Math.round(Math.min(1, Math.max(0, progress)) * 100);
        fill.style.width = `${pct}%`;
        hint.textContent = `正在加载头像 ${pct}%`;
      },
      /** 淡出后移除 */
      leave() {
        el.classList.add('boot-leave-active');
        void el.offsetWidth;
        el.classList.add('boot-leave-to');
        window.setTimeout(() => el.remove(), 750);
      },
    };
  };

  Object.assign(SL, { createBootLoader });
})();
