/* 奖项横幅 */
(function () {
  'use strict';
  const { h } = SL.dom;

  /**
   * 奖项横幅，尺寸按 --h（高度）缩放
   */

  /** 麦穗：贝塞尔曲线茎 + 两侧交替的叶子 */
  const laurel = (() => {
    const P = [
      [38, 6],
      [10, 42],
      [16, 108],
      [96, 134],
    ];
    const at = (t) => {
      const u = 1 - t;
      const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      return [0, 1].map((d) => k.reduce((s, w, n) => s + w * P[n][d], 0));
    };
    const tangent = (t) => {
      const a = at(Math.max(0, t - 0.01));
      const b = at(Math.min(1, t + 0.01));
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    };
    const leaves = [];
    const addLeaf = (t, side, scale) => {
      const [px, py] = at(t);
      // 叶子朝上张开约 38°
      const [tx, ty] = tangent(t);
      const base = Math.atan2(-ty, -tx) + side * 0.66;
      const len = (15 + 10 * t) * scale;
      leaves.push({
        cx: px + Math.cos(base) * len * 0.55,
        cy: py + Math.sin(base) * len * 0.55,
        rx: len * 0.5,
        ry: len * 0.27,
        angle: (base * 180) / Math.PI,
      });
    };
    addLeaf(0.0, 0, 0.9);
    for (let n = 0; n < 6; n++) {
      const t = 0.1 + n * 0.12;
      addLeaf(t, -1, 1);
      addLeaf(t + 0.05, 1, 0.95);
    }
    const stem = `M ${P[0].join(' ')} C ${P[1].join(' ')}, ${P[2].join(' ')}, ${P[3].join(' ')}`;
    return { stem, leaves };
  })();

  let uid = 0;

  const laurelSvg = (side, gradId, withDefs) => {
    const defs = withDefs
      ? `<defs><linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#fff5b8" />
          <stop offset="0.45" stop-color="#ffd23f" />
          <stop offset="1" stop-color="#c98a12" />
        </linearGradient></defs>`
      : '';
    const leaves = laurel.leaves
      .map(
        (leaf) =>
          `<ellipse cx="${leaf.cx}" cy="${leaf.cy}" rx="${leaf.rx}" ry="${leaf.ry}" transform="rotate(${leaf.angle} ${leaf.cx} ${leaf.cy})" fill="url(#${gradId})" />`,
      )
      .join('');
    return `<svg class="laurel ${side}" viewBox="0 0 100 140" aria-hidden="true">${defs}<path d="${laurel.stem}" fill="none" stroke="url(#${gradId})" stroke-width="2.4" stroke-linecap="round" />${leaves}</svg>`;
  };

  const createTitleBanner = ({ title, subtitle, height }) => {
    const gradId = `laurel-${++uid}`;
    const titleEl = h('div.title', { text: title });
    const body = h('div.body', {
      html: laurelSvg('left', gradId, true) + laurelSvg('right', gradId, false),
    });
    body.append(titleEl);
    let subtitleEl = null;
    let currentSubtitle = '';

    const setSubtitle = (text) => {
      if (text === currentSubtitle) return;
      currentSubtitle = text;
      if (!text) {
        subtitleEl?.remove();
        subtitleEl = null;
        return;
      }
      // 换文字时重建 span，重播淡入
      const span = h('span.sub-text', { text });
      if (!subtitleEl) {
        subtitleEl = h('div.subtitle', {}, [h('i.line.l'), span, h('i.line.r')]);
        body.append(subtitleEl);
      } else {
        subtitleEl.querySelector('.sub-text').replaceWith(span);
      }
    };
    setSubtitle(subtitle);

    const el = h('div.banner', { style: { '--h': `${height}px` } }, [
      h('div.rim', {}, [body]),
      h('i.flare.top'),
      h('i.flare.bottom'),
      h('i.flare.end'),
    ]);

    return {
      el,
      setTitle(text) {
        titleEl.textContent = text;
      },
      setSubtitle,
      setHeight(value) {
        el.style.setProperty('--h', `${value}px`);
      },
    };
  };

  Object.assign(SL, { createTitleBanner });
})();
