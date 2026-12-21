/* 中奖卡片 */
(function () {
  'use strict';
  const { h } = SL.dom;
  const { createFlipBoard, avatarUrl, playDing } = SL;

  /**
   * 中奖卡片：
   * - 入场：后三位直接显示，前面几位为 ?，照片开始快速切换（六位工号即前三位）；
   * - 从右向左逐位揭晓；
   * - 揭晓完显示中奖人照片和部门姓名。
   */

  /** 翻牌换字间隔 */
  const ROLL_MS = 170;
  /** 照片切换间隔 */
  const SWAP_MS = 120;
  /** 预加载头像数 */
  const PRELOAD = 24;
  /** 一次翻牌动画的时长 */
  const FLIP_DONE_MS = 380;

  /**
   * props：person、pool、width、
   * active、digitSeconds、enterDelay、showName；onRevealed：揭晓完成回调
   */
  const createWinnerCard = (props, onRevealed) => {
    let { width, active, showName } = props;
    const { person, pool, digitSeconds, enterDelay } = props;

    // 后三位直接显示，前面的逐位揭晓（工号按原样显示，不截断）
    const empNo = String(person.empNo);
    const hidden = Math.max(1, empNo.length - 3);
    const digits = [...Array(hidden).fill('?'), ...empNo.slice(hidden).split('')];
    /** 每一位翻到最终数字并落定后变金色 */
    const settled = Array(hidden).fill(false);
    let revealed = false;

    const tones = () => digits.map((_, n) => (n < hidden && settled[n] ? 'gold' : 'blue'));

    const img = h('img', { alt: '', draggable: 'false' });
    const photo = h('div.photo', {}, [img]);
    const board = createFlipBoard(digits, tones(), width);
    board.el.classList.add('digits');
    const label = h('div.label');
    const el = h('div.card', {}, [h('div.card-frame', {}, [photo]), board.el, label]);

    const applyWidth = () => {
      el.style.width = `${width}px`;
      el.style.setProperty('--w', `${width}px`);
      board.setWidth(width);
      const span = label.querySelector('span');
      if (span) span.style.fontSize = `${labelSize()}px`;
    };
    el.style.animationDelay = `${enterDelay}ms`;

    const labelText = `${person.dept} / ${person.name}`;
    /** 部门姓名字号：字多时缩小 */
    const labelSize = () => {
      const units = Array.from(labelText).reduce(
        (sum, ch) => sum + (/[\u0000-ÿ]/.test(ch) ? 0.55 : 1),
        0,
      );
      return Math.min(width * 0.11, (width * 0.96) / Math.max(1, units));
    };
    const renderLabel = () => {
      const show = revealed && showName;
      const span = label.querySelector('span');
      if (show && !span) {
        label.append(
          h('span', {
            text: labelText,
            style: { fontSize: `${labelSize()}px` },
          }),
        );
      } else if (!show && span) {
        span.remove();
      }
    };
    applyWidth();

    const timers = [];
    let rollTimer = 0;
    let swapTimer = 0;
    /** 已加载的头像地址 */
    const ready = [];
    let started = false;
    let lastPick = -1;
    let avatarSrc = '';

    const later = (ms, fn) => timers.push(window.setTimeout(fn, ms));
    const setAvatar = (url) => {
      avatarSrc = url;
      img.src = url;
    };
    const setDigit = (pos, value) => {
      digits[pos] = value;
      board.setDigits(digits);
    };

    const randomColleague = () => {
      const list = pool.filter((p) => p.key !== person.key);
      if (!list.length) return person;
      let n = Math.floor(Math.random() * list.length);
      if (n === lastPick) n = (n + 1) % list.length;
      lastPick = n;
      return list[n];
    };

    /** 预加载头像 */
    const preload = () => {
      const seen = new Set();
      for (let n = 0; n < PRELOAD * 2 && seen.size < PRELOAD; n++) {
        const url = avatarUrl(randomColleague(), 360);
        if (seen.has(url)) continue;
        seen.add(url);
        const pre = new Image();
        pre.onload = () => ready.push(url);
        pre.src = url;
      }
      const winner = new Image();
      winner.src = avatarUrl(person, 360);
    };

    /** 切换照片 */
    const swapPhoto = () => {
      if (!ready.length) return;
      let url = ready[Math.floor(Math.random() * ready.length)];
      if (url === avatarSrc && ready.length > 1) {
        url = ready[(ready.indexOf(url) + 1) % ready.length];
      }
      setAvatar(url);
    };

    const rollDigit = (pos, durationMs, done) => {
      const target = empNo[pos];
      clearInterval(rollTimer);
      const start = performance.now();
      rollTimer = window.setInterval(() => {
        if (performance.now() - start >= durationMs - ROLL_MS / 2) {
          clearInterval(rollTimer);
          setDigit(pos, target);
          later(FLIP_DONE_MS, () => {
            settled[pos] = true;
            board.setTones(tones());
          });
          done();
          return;
        }
        let d = String(Math.floor(Math.random() * 10));
        if (d === digits[pos]) d = String((Number(d) + 1) % 10);
        setDigit(pos, d);
      }, ROLL_MS);
    };

    /** 入场，开始切换照片 */
    const intro = () => {
      setAvatar(avatarUrl(randomColleague(), 360));
      preload();
      swapTimer = window.setInterval(swapPhoto, SWAP_MS);
    };

    /** 从右向左逐位揭晓，最后一位揭晓时停在中奖人 */
    const run = () => {
      if (started) return;
      started = true;
      const ms = Math.max(0.3, digitSeconds) * 1000;
      const step = (pos) => {
        rollDigit(pos, ms, () => {
          if (pos > 0) step(pos - 1);
          else finish();
        });
      };
      step(hidden - 1);
    };

    const finish = () => {
      clearInterval(swapTimer);
      setAvatar(avatarUrl(person, 360));
      photo.classList.add('locked');
      revealed = true;
      el.classList.add('revealed');
      renderLabel();
      playDing();
      onRevealed();
      later(400, () => photo.classList.remove('locked'));
    };

    intro();
    if (active) later(enterDelay + 1100, run);

    return {
      el,
      setWidth(w) {
        if (w === width) return;
        width = w;
        applyWidth();
      },
      setActive(value) {
        if (value === active) return;
        active = value;
        if (active) run();
      },
      setShowName(value) {
        showName = value;
        renderLabel();
      },
      destroy() {
        timers.forEach(clearTimeout);
        clearInterval(rollTimer);
        clearInterval(swapTimer);
      },
    };
  };

  Object.assign(SL, { createWinnerCard });
})();
