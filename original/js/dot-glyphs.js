/* dot-glyphs */
(function () {
  'use strict';
  /**
   * 数字和字母 F 的字形：先画出笔画中心线，再用照片把有宽度的笔画均匀填满。
   * 笔画约两张照片宽，照片顺着笔画边缘排列，远看是完整的字。
   *
   * 没有字形的字改用字体取点（见 formations.js）。
   */
  /** 笔画宽度、照片间距（和中心线坐标同单位，字宽约 3.8） */
  const STROKE = 1.7;
  const SPACING = 0.93;
  /** 中心线高度再拉高一点，字更挺拔 */
  const STRETCH_Y = 1.1;
  const HEIGHT = 5.8 * STRETCH_Y;
  const SIX =
    'M3.4 .5C2.9 .1 2.5 0 2 0C.5 0 0 1.4 0 3.2C0 5 .7 5.8 1.9 5.8C3.1 5.8 3.8 5 3.8 4C3.8 2.9 3 2.4 2 2.4C1 2.4 .3 3 .05 3.8';
  const PATHS = {
    0: 'M1.9 0C.4 0 0 1.2 0 2.9S.4 5.8 1.9 5.8S3.8 4.6 3.8 2.9S3.4 0 1.9 0Z',
    1: 'M0 1.2L1.5 0L1.5 5.8',
    2: 'M.1 1.2C.4 .2 1.1 0 1.9 0C3.1 0 3.7 .7 3.7 1.6C3.7 2.9 1.6 4.2 .1 5.8L3.9 5.8',
    3: 'M.1 .9C.5 .2 1.1 0 1.8 0C3 0 3.6 .6 3.6 1.4C3.6 2.3 2.9 2.75 1.7 2.75C3 2.75 3.8 3.3 3.8 4.3C3.8 5.3 3 5.8 1.8 5.8C1 5.8 .4 5.5 0 4.8',
    4: 'M2.9 5.8L2.9 0L0 3.9L4.1 3.9',
    5: 'M3.6 0L.5 0L.3 2.6C.8 2.3 1.3 2.2 1.9 2.2C3.1 2.2 3.8 2.9 3.8 4C3.8 5.1 3 5.8 1.8 5.8C1 5.8 .4 5.5 0 5',
    6: SIX,
    7: 'M0 0L3.9 0L1.4 5.8',
    8: 'M1.9 2.75C.8 2.75 .3 2.1 .3 1.4C.3 .5 1 0 1.9 0C2.8 0 3.5 .5 3.5 1.4C3.5 2.1 3 2.75 1.9 2.75C.6 2.75 0 3.4 0 4.3C0 5.3 .8 5.8 1.9 5.8C3 5.8 3.8 5.3 3.8 4.3C3.8 3.4 3.2 2.75 1.9 2.75Z',
    9: SIX,
    F: 'M3.5 0L0 0L0 5.8M0 2.8L3.1 2.8',
  };
  /** 固定的随机数，每次打开排法一样 */
  const randomFrom = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const cache = new Map();
  /** 一个字的照片位置：pts 为 [x, y] */
  const buildGlyph = (ch) => {
    const hit = cache.get(ch);
    if (hit) return hit;
    // 中心线取点
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', PATHS[ch]);
    const total = path.getTotalLength();
    const line = [];
    for (let n = 0; n <= 160; n++) {
      const p = path.getPointAtLength((total * n) / 160);
      line.push(ch === '9' ? [3.8 - p.x, 5.8 - p.y] : [p.x, p.y]);
    }
    for (const p of line) p[1] *= STRETCH_Y;
    const minX = Math.min(...line.map((p) => p[0]));
    const width = Math.max(...line.map((p) => p[0])) - minX;
    // 笔画范围内的小格子
    const RES = 0.115;
    const cells = [];
    const half = STROKE / 2;
    for (let y = -half; y <= HEIGHT + half; y += RES) {
      for (let x = minX - half; x <= minX + width + half; x += RES) {
        let best = Infinity;
        for (const p of line) {
          const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
          if (d < best) best = d;
        }
        if (best <= half * half) cells.push(x, y);
      }
    }
    const count = Math.round(((cells.length / 2) * RES * RES) / (0.866 * SPACING * SPACING));
    // 反复把每个点移到自己那一片的中心，直到疏密均匀
    const random = randomFrom(ch.charCodeAt(0) * 97);
    const px = new Float64Array(count);
    const py = new Float64Array(count);
    for (let n = 0; n < count; n++) {
      const c = Math.floor((random() * cells.length) / 2) * 2;
      px[n] = cells[c];
      py[n] = cells[c + 1];
    }
    for (let round = 0; round < 45; round++) {
      const sx = new Float64Array(count);
      const sy = new Float64Array(count);
      const num = new Float64Array(count);
      for (let c = 0; c < cells.length; c += 2) {
        let best = 0;
        let bestD = Infinity;
        for (let n = 0; n < count; n++) {
          const dx = px[n] - cells[c];
          const dy = py[n] - cells[c + 1];
          const d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            best = n;
          }
        }
        sx[best] += cells[c];
        sy[best] += cells[c + 1];
        num[best]++;
      }
      for (let n = 0; n < count; n++) {
        if (!num[n]) continue;
        px[n] = sx[n] / num[n];
        py[n] = sy[n] / num[n];
      }
    }
    const pts = [];
    for (let n = 0; n < count; n++) {
      pts.push([px[n] - minX, py[n]]);
    }
    const glyph = { width, pts };
    cache.set(ch, glyph);
    return glyph;
  };
  /** 相邻两个字笔画之间的空隙、空格宽度 */
  const LETTER_GAP = 0.95;
  const SPACE = 2.4;
  /** 是否全部有字形 */
  const hasDotGlyphs = (text) =>
    Array.from(text).every((ch) => ch === ' ' || PATHS[ch.toUpperCase()]);
  /**
   * 排版，返回以中心为原点的坐标、总宽高、照片间距
   */
  const layoutDotText = (text) => {
    const out = [];
    let cursor = STROKE / 2;
    let letters = 0;
    for (const ch of Array.from(text)) {
      if (ch === ' ') {
        if (letters) cursor += SPACE;
        continue;
      }
      if (!PATHS[ch.toUpperCase()]) continue;
      const g = buildGlyph(ch.toUpperCase());
      if (letters) cursor += STROKE + LETTER_GAP;
      for (const [x, y] of g.pts) out.push(cursor + x, y);
      cursor += g.width;
      letters++;
    }
    const width = cursor + STROKE / 2;
    for (let n = 0; n < out.length; n += 2) {
      out[n] -= width / 2;
      out[n + 1] -= HEIGHT / 2;
    }
    return { points: out, width, height: HEIGHT + STROKE, spacing: SPACING };
  };

  Object.assign(SL, { hasDotGlyphs, layoutDotText });
})();
