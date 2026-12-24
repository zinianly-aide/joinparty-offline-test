/* 中奖揭晓 */
(function () {
  'use strict';
  const { h } = SL.dom;
  const { createTitleBanner, createWinnerCard, preloadPhotos, settings } = SL;

  /**
   * 中奖揭晓：奖项横幅 + 1~10 张中奖卡片
   * 横屏按 PRESETS 排列，竖屏自动计算行列。
   */

  /** 卡片高宽比：照片 1.2 + 0.06 + 翻牌 0.257 + 0.05 + 姓名 0.16（实测 1.753，留一点余量） */
  const CARD_RATIO = 1.77;

  /**
   * 横屏排法：每排人数和间距
   * gap 为卡宽的倍数
   */
  const PRESETS = {
    1: { rows: [1], gap: 0 },
    2: { rows: [2], gap: 0.32 },
    3: { rows: [3], gap: 0.22 },
    4: { rows: [4], gap: 0.18 },
    5: { rows: [5], gap: 0.15 },
    6: { rows: [6], gap: 0.14 },
    7: { rows: [4, 3], gap: 0.18 },
    8: { rows: [4, 4], gap: 0.18 },
    9: { rows: [5, 4], gap: 0.15 },
    10: { rows: [5, 5], gap: 0.15 },
  };
  /** 行间距（卡宽倍数） */
  const ROW_GAP = 0.08;

  /** 超宽屏（宽高比不小于这个值）自动排法改为「卡片最大」，一般就是一排 */
  const ULTRA_WIDE = 2.4;
  /** 按指定行数平均分 */
  const splitRows = (n, r) => {
    const rows = [];
    let left = n;
    for (let k = Math.min(r, n); k > 0; k--) {
      rows.push(Math.ceil(left / k));
      left -= rows[rows.length - 1];
    }
    return rows;
  };
  /** 竖屏：选卡片最大的行数 */
  const autoRows = (n, W, H) => {
    let best = { rows: [n], w: 0 };
    for (let r = 1; r <= n; r++) {
      const cols = Math.ceil(n / r);
      if ((r - 1) * cols >= n) continue;
      const w = Math.min(W / (cols + (cols - 1) * 0.15), H / (r * CARD_RATIO + (r - 1) * ROW_GAP));
      if (w > best.w * 1.001) {
        const rows = [];
        let left = n;
        for (let k = r; k > 0; k--) {
          rows.push(Math.ceil(left / k));
          left -= rows[rows.length - 1];
        }
        best = { rows, w };
      }
    }
    return { rows: best.rows, gap: 0.15 };
  };

  /**
   * props：winners、pool、prizeName、subtitle、subtitleDone、
   * digitSeconds、mode（together / sequential）、showName；onDone：全部揭晓后回调
   */
  const createRevealBoard = (props, onDone) => {
    const { winners, pool, digitSeconds, mode } = props;
    let { prizeName, subtitle, subtitleDone, showName } = props;

    let size = { width: 1920, height: 1080 };
    let revealedCount = 0;
    /** -1 表示全部同时揭晓 */
    let activeIndex = mode === 'sequential' ? 0 : -1;
    let doneTimer = 0;
    const timers = [];

    /** 两排时缩小横幅 */
    const twoRows = () => layoutRows() > 1;
    /** 横幅高度：屏高 14%（两排 12%），窄屏按宽度限制 */
    const bannerHeight = () =>
      Math.min(size.height * (twoRows() ? 0.12 : 0.14), (size.width * 0.6) / 4.38);
    const headHeight = () => bannerHeight() + size.height * (twoRows() ? 0.05 : 0.07);

    const allRevealed = () => winners.length > 0 && revealedCount >= winners.length;
    const currentSubtitle = () => (allRevealed() && subtitleDone ? subtitleDone : subtitle);

    /** 选排法（只用来定行数，横幅高度按一排估算） */
    const choosePlan = () => {
      const n = Math.min(10, Math.max(1, winners.length));
      const W = size.width * 0.86;
      const H = size.height * (1 - 0.21 - 0.08);
      const aspect = size.width / size.height;
      if (settings.revealRows === 'one') return { rows: [n], gap: n <= 6 ? PRESETS[n].gap : 0.15 };
      if (settings.revealRows === 'two' && n > 1) return { rows: splitRows(n, 2), gap: 0.15 };
      if (aspect >= 1.3 && aspect < ULTRA_WIDE && PRESETS[n]) return PRESETS[n];
      return autoRows(n, W, H);
    };
    const layoutRows = () => choosePlan().rows.length;

    const layout = () => {
      // 留边
      const W = size.width * 0.86;
      const H = size.height - headHeight() - size.height * 0.08;
      const plan = choosePlan();
      const cols = Math.max(...plan.rows);
      const rowCount = plan.rows.length;
      // 卡宽上限为屏宽 24%
      // 卡片大小设置只能缩小，不会盖住奖项横幅
      const scale = Math.min(1, Math.max(0.5, Number(settings.revealCardScale) || 1));
      const cardWidth =
        Math.min(
          W / (cols + (cols - 1) * plan.gap),
          H / (rowCount * CARD_RATIO + (rowCount - 1) * ROW_GAP),
          size.width * 0.24,
        ) * scale;
      const rows = [];
      let index = 0;
      for (const count of plan.rows) {
        const row = [];
        for (let k = 0; k < count && index < winners.length; k++, index++) row.push(index);
        if (row.length) rows.push(row);
      }
      return { rows, cardWidth, gap: cardWidth * plan.gap, rowGap: cardWidth * ROW_GAP };
    };

    const banner = createTitleBanner({
      title: prizeName,
      subtitle: currentSubtitle(),
      height: bannerHeight(),
    });
    const head = h('header.head', {}, [banner.el]);
    const grid = h('div.grid');
    const el = h('div.reveal-board', {}, [head, grid]);

    const onRevealed = (index) => {
      revealedCount++;
      banner.setSubtitle(currentSubtitle());
      if (mode === 'sequential' && index + 1 < winners.length) {
        timers.push(
          window.setTimeout(() => {
            activeIndex = index + 1;
            cards.forEach((card, i) => card.setActive(activeIndex === -1 || activeIndex === i));
          }, 500),
        );
      }
      if (revealedCount >= winners.length) {
        doneTimer = window.setTimeout(() => onDone(), 600);
      }
    };

    let current = layout();
    const ready = preloadPhotos(pool, winners);
    const cards = winners.map((person, index) =>
      createWinnerCard(
        {
          person,
          ready,
          width: current.cardWidth,
          active: activeIndex === -1 || activeIndex === index,
          digitSeconds,
          enterDelay: index * 90,
          showName,
        },
        () => onRevealed(index),
      ),
    );

    /** 按当前尺寸排版 */
    let rowSignature = '';
    const apply = () => {
      current = layout();
      head.style.height = `${headHeight()}px`;
      banner.setHeight(bannerHeight());
      grid.style.gap = `${current.rowGap}px`;
      const signature = current.rows.map((r) => r.join(',')).join('|');
      if (signature !== rowSignature) {
        rowSignature = signature;
        grid.replaceChildren(
          ...current.rows.map((row) =>
            h(
              'div.row',
              {},
              row.map((i) => cards[i].el),
            ),
          ),
        );
      }
      for (const row of grid.children) row.style.gap = `${current.gap}px`;
      cards.forEach((card) => card.setWidth(current.cardWidth));
    };

    const observer = new ResizeObserver(([entry]) => {
      size = { width: entry.contentRect.width, height: entry.contentRect.height };
      apply();
    });

    return {
      el,
      /** 挂载后调用 */
      mount() {
        const rect = el.getBoundingClientRect();
        if (rect.width && rect.height) size = { width: rect.width, height: rect.height };
        apply();
        observer.observe(el);
      },
      update(next) {
        if (next.prizeName !== prizeName) {
          prizeName = next.prizeName;
          banner.setTitle(prizeName);
        }
        subtitle = next.subtitle;
        subtitleDone = next.subtitleDone;
        banner.setSubtitle(currentSubtitle());
        if (next.showName !== showName) {
          showName = next.showName;
          cards.forEach((card) => card.setShowName(showName));
        }
        // 排法、卡片大小可能改了
        apply();
      },
      destroy() {
        observer.disconnect();
        clearTimeout(doneTimer);
        timers.forEach(clearTimeout);
        cards.forEach((card) => card.destroy());
        el.remove();
      },
    };
  };

  Object.assign(SL, { createRevealBoard });
})();
