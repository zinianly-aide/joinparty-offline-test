/* 中奖卡片 */
(function () {
  'use strict';
  const { h } = SL.dom;
  const { createFlipBoard, avatarUrl, portraitUrl, playDing } = SL;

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
  /** 预加载头像数，所有卡片共用 */
  const PRELOAD = 40;
  /** 一次翻牌动画的时长 */
  const FLIP_DONE_MS = 380;

  /**
   * props：person、pool、width、
   * ready（共用的已加载照片地址）、active、digitSeconds、enterDelay、showName；onRevealed：揭晓完成回调
   */
  const createWinnerCard = (props, onRevealed) => {
    let { width, active, showName } = props;
    const { person, ready, digitSeconds, enterDelay } = props;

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

    const labelText = [person.dept, person.name].filter(Boolean).join(' / ');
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
    let started = false;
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

    /**
     * 中奖人照片：大图、小图同时加载，用已经加载好的里面最清楚的；
     * 都没加载出来先用卡通头像，加载好再换上，不会空白。
     */
    let winnerSrc = '';
    let winnerRank = -1;
    const offerWinner = (url, rank) => {
      if (rank <= winnerRank) return;
      winnerRank = rank;
      winnerSrc = url;
      if (revealed) setAvatar(url);
    };
    const loadWinner = () => {
      if (person.photo) return offerWinner(avatarUrl(person, 360), 2);
      offerWinner(portraitUrl(person, 360), 0);
      [person.avatar, person.avatarLarge].forEach((url, n) => {
        if (!url) return;
        const pre = new Image();
        pre.fetchPriority = 'high';
        pre.onload = () => offerWinner(url, n + 1);
        pre.src = url;
        preloads.push(pre);
      });
    };
    const preloads = [];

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
      loadWinner();
      swapPhoto();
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
      setAvatar(winnerSrc);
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

  /** 揭晓时快速切换用的同事照片（小图），返回已加载好的地址，会陆续增加 */
  const preloadPhotos = (pool, winners) => {
    const ready = [];
    const skip = new Set(winners.map((p) => p.key));
    const list = pool.filter((p) => !skip.has(p.key));
    for (let n = 0; n < PRELOAD && list.length; n++) {
      const [person] = list.splice(Math.floor(Math.random() * list.length), 1);
      const url = (!person.photo && person.avatar) || avatarUrl(person, 360);
      const pre = new Image();
      pre.fetchPriority = 'low';
      pre.onload = () => ready.push(url);
      pre.src = url;
    }
    // 一张都没加载出来时先用卡通头像
    ready.push(portraitUrl({ key: 'cover', seed: Math.floor(Math.random() * 1e9) }, 360));
    return ready;
  };

  Object.assign(SL, { createWinnerCard, preloadPhotos });
})();
