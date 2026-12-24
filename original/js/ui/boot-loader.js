/* 开场加载动画：画面写在 index.html 里（一打开就显示），这里只管进度和淡出 */
(function () {
  'use strict';
  /** 脚本加载阶段占进度条的前半段，剩下的是头像 */
  const SCRIPTS_PART = 0.5;

  /** 浏览器还缓存着旧的 index.html 时，页面里没有加载动画，这里补一个，避免打不开 */
  const createFallback = () => {
    const el = document.createElement('div');
    el.className = 'boot';
    el.innerHTML =
      '<div class="orbit"><b class="core"></b></div>' +
      '<div class="bar"><div class="fill"></div></div><div class="hint">正在加载</div>';
    document.body.append(el);
    return el;
  };

  const createBootLoader = () => {
    const el = document.getElementById('boot') || createFallback();
    const fill = el.querySelector('.fill');
    const hint = el.querySelector('.hint');
    // 停掉脚本阶段的缓慢前进，换成按头像进度走
    fill.classList.add('counting');
    return {
      setProgress(progress) {
        const loaded = Math.min(1, Math.max(0, progress));
        const pct = Math.round((SCRIPTS_PART + loaded * (1 - SCRIPTS_PART)) * 100);
        fill.style.width = `${pct}%`;
        hint.textContent = `正在加载 ${pct}%`;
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
