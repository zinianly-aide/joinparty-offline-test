/* formations */
(function () {
  'use strict';
  const { hasDotGlyphs, layoutDotText } = SL;
  const TAU = Math.PI * 2;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const frac = (v) => v - Math.floor(v);
  /** 转速 0~100 转为弧度/秒 */
  const omega = (speed) => (Math.max(0, speed) / 50) * 0.21;
  // ---------- 3D 照片球 ----------
  /** 宽高比不小于这个值算超宽屏 */
  const ULTRA_WIDE = 2.4;
  class SphereFormation {
    /** ring：超宽屏时球外加一圈照片环，填满两侧 */
    constructor(view, count, sizeRatio, speed, initialAngle = 0, ring = false) {
      this.speed = speed;
      this.kind = 'sphere';
      this.angle = 0;
      this.tilt = 0.32;
      this.sphereCount = Math.max(20, Math.floor(count));
      this.count = this.sphereCount;
      this.radius = (view.height * sizeRatio) / 2 / 1.25;
      // 按球面积分配照片大小
      this.cardSize = Math.sqrt((4 * Math.PI * this.radius * this.radius) / this.count) * 0.86;
      this.cosT = Math.cos(this.tilt);
      this.sinT = Math.sin(this.tilt);
      this.angle = initialAngle;
      this.ringCount = 0;
      if (ring && view.width / view.height >= ULTRA_WIDE) this.setupRing(view);
    }
    /** 照片环：横向铺到屏宽 90%，倾角按「上下不出屏」求出 */
    setupRing(view) {
      const F = view.focal;
      const ringRadius = view.width * 0.45;
      this.ringSize = Math.min(view.height * 0.16, this.cardSize * 1.15);
      const maxY = view.height * 0.48;
      // 环上最靠上 / 下的点投影后不超过 maxY
      const extentY = (tilt) => {
        let worst = 0;
        for (let n = 0; n < 72; n++) {
          const phi = (n / 72) * TAU;
          const z = ringRadius * Math.sin(phi) * Math.cos(tilt);
          const y = ringRadius * Math.sin(phi) * Math.sin(tilt);
          const depth = F - z;
          if (depth <= F * 0.15) return Infinity;
          // 近处照片透视放大，连照片半径一起算
          worst = Math.max(worst, (Math.abs(y) * F) / depth + (this.ringSize * 0.5 * F) / depth);
        }
        return worst;
      };
      let lo = 0;
      let hi = 0.6;
      for (let n = 0; n < 24; n++) {
        const mid = (lo + hi) / 2;
        if (extentY(mid) <= maxY) lo = mid;
        else hi = mid;
      }
      // 太扁看不出环，不加
      if (lo < 0.03) return;
      this.ringRadius = ringRadius;
      this.ringTilt = lo;
      this.ringCount = Math.min(260, Math.floor((TAU * ringRadius) / (this.ringSize * 1.25)));
      this.count = this.sphereCount + this.ringCount;
    }
    placeRing(n, out) {
      const phi = (n / this.ringCount) * TAU - this.angle * 0.6;
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      out.x = c * this.ringRadius;
      out.y = s * this.ringRadius * Math.sin(this.ringTilt);
      out.z = s * this.ringRadius * Math.cos(this.ringTilt);
      out.nx = 0;
      out.ny = 0;
      out.nz = 1;
      out.size = this.ringSize;
      // 后半圈变淡
      out.a = s < 0 ? 0.45 + 0.4 * (1 + s) : 1;
      out.shape = 0;
    }
    get phase() {
      return this.angle;
    }
    /** 抽奖时按 speedMul 加速 */
    update(dt, speedMul) {
      this.angle += omega(this.speed()) * speedMul * dt;
    }
    place(i, out) {
      if (i >= this.sphereCount) return this.placeRing(i - this.sphereCount, out);
      const y = 1 - (2 * (i + 0.5)) / this.sphereCount;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = i * GOLDEN_ANGLE + this.angle;
      const nx = r * Math.cos(theta);
      let nz = r * Math.sin(theta);
      // 轻微前倾
      const ny = y * this.cosT - nz * this.sinT;
      nz = y * this.sinT + nz * this.cosT;
      out.x = nx * this.radius;
      out.y = ny * this.radius;
      out.z = nz * this.radius;
      out.nx = nx;
      out.ny = ny;
      out.nz = nz;
      out.size = this.cardSize;
      // 远处和背面变淡
      out.a = nz < 0 ? 0.35 : Math.min(1, Math.max(0.7, 0.85 + nz * 0.15));
      out.shape = 0;
    }
    hidden(i) {
      if (i >= this.sphereCount) {
        const phi = ((i - this.sphereCount) / this.ringCount) * TAU - this.angle * 0.6;
        return Math.sin(phi) < -0.7;
      }
      const y = 1 - (2 * (i + 0.5)) / this.sphereCount;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const nz = y * this.sinT + r * Math.sin(i * GOLDEN_ANGLE + this.angle) * this.cosT;
      return nz < -0.55;
    }
  }
  // ---------- DNA 双螺旋 ----------
  class HelixFormation {
    constructor(view, count, speed) {
      this.view = view;
      this.speed = speed;
      this.kind = 'helix';
      this.angle = 0;
      this.flow = 0;
      this.count = Math.max(20, Math.floor(count));
      const { width, height } = view;
      this.length = Math.min(width * 0.9, height * 5.2);
      this.helixRadius = height * 0.26;
      // 螺距为直径的 2.6 倍
      this.turns = Math.max(1.3, this.length / (this.helixRadius * 2 * 2.6));
      const turnLength = Math.hypot(TAU * this.helixRadius, this.length / this.turns);
      const pathLength = this.turns * turnLength;
      // 照片间隔
      this.cardSize = Math.min(height * 0.15, Math.max(height * 0.07, pathLength / 58));
      this.perStrand = Math.min(
        Math.floor(this.count / 2),
        Math.max(12, Math.floor(pathLength / (this.cardSize * 1.22))),
      );
      this.nebulaRadius = Math.max(width, height) * 0.55;
    }
    /** 抽奖时加速 */
    update(dt, speedMul) {
      const w = omega(this.speed()) * speedMul;
      this.angle += w * 1.6 * dt;
      this.flow += w * 0.05 * dt;
    }
    place(i, out) {
      if (i >= this.perStrand * 2) {
        // 多余照片作为背景星云
        const n = i - this.perStrand * 2;
        const y = 1 - 2 * frac(n * 0.618034 + 0.05);
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        // 和上下位置用不同的步长，才会散开，不排成一条线
        const theta = frac(n * 0.7548777) * TAU + this.angle * 0.06;
        out.x = Math.cos(theta) * r * this.nebulaRadius;
        out.y = y * this.view.height * 0.5;
        out.z = -this.view.height * 0.9 + Math.sin(theta) * r * this.view.height * 0.4;
        out.nx = 0;
        out.ny = 0;
        out.nz = 1;
        out.size = this.cardSize * 0.55;
        out.a = 0.3;
        out.shape = 0;
        return;
      }
      const strand = i % 2;
      const k = Math.floor(i / 2);
      const u = frac((k + 0.5) / this.perStrand + this.flow);
      const edge = Math.min(u, 1 - u);
      const angle = u * this.turns * TAU + strand * Math.PI + this.angle;
      out.x = (u - 0.5) * this.length;
      out.y = this.helixRadius * Math.cos(angle);
      out.z = this.helixRadius * Math.sin(angle);
      out.nx = 0;
      out.ny = Math.cos(angle);
      out.nz = Math.sin(angle);
      out.size = this.cardSize;
      // 两端渐隐，背面变淡
      const depth = out.nz < 0 ? 0.35 : Math.min(1, Math.max(0.7, 0.85 + out.nz * 0.15));
      out.a = Math.min(1, edge / 0.04) * depth;
      out.shape = 0;
    }
    hidden(i) {
      if (i >= this.perStrand * 2) return true;
      const strand = i % 2;
      const k = Math.floor(i / 2);
      const u = frac((k + 0.5) / this.perStrand + this.flow);
      return Math.sin(u * this.turns * TAU + strand * Math.PI + this.angle) < -0.6;
    }
  }
  class TextFormation {
    constructor(view, text, motion = () => 1) {
      this.text = text;
      this.kind = 'text';
      this.motion = motion;
      /** 律动时间（受律动速度影响，抽奖中加快） */
      this.beat = 0;
      this.roll = 0;
      this.count = text.count;
      this.lift = view.height * 0.028;
      this.cardSize = Math.min(view.height * 0.24, text.spacing * 0.97);
      let max = 0;
      for (let n = 0; n < text.count; n++) max = Math.max(max, Math.abs(text.points[n * 2]));
      this.halfWidth = max + this.cardSize;
    }
    update(dt, _speedMul = 1, roll = 0) {
      const motion = Math.max(0, Number(this.motion()) || 0);
      this.swing = Math.min(1, motion) * (1 + roll * 0.6);
      this.beat += dt * motion * (1 + roll * 1.6);
      this.roll = roll;
    }
    /** 待机翻牌的先后：最左 0，最右 1，波浪略微倾斜 */
    flipOrder(i) {
      const x = this.text.points[i * 2] / this.halfWidth;
      const y = this.text.points[i * 2 + 1] / this.halfWidth;
      return Math.min(1, Math.max(0, 0.5 + x * 0.46 + y * 0.2));
    }
    /** 抽奖中翻牌的先后：一道波从左到右经过，波到哪里翻到哪里（单位：遍） */
    flipOffset(i) {
      return (
        (this.text.points[i * 2] / this.halfWidth) * 0.75 +
        (this.text.points[i * 2 + 1] / this.halfWidth) * 0.35
      );
    }
    place(i, out) {
      const x = this.text.points[i * 2];
      const y = this.text.points[i * 2 + 1];
      const swing = this.swing ?? 1;
      const card = this.cardSize;
      // 整体缓慢摆动
      const sway = Math.sin(this.beat * 0.5) * 0.06;
      // 像旗面一样从左往右传的波浪，叠一层小波，不那么规则
      const phase = this.beat * 1.7 - (x / this.halfWidth) * 5 - (y / this.halfWidth) * 2.2;
      const wave = Math.sin(phase);
      const ripple = Math.sin(phase * 1.9 + 1.3 + (y / this.halfWidth) * 4);
      const bulge = (wave + ripple * 0.35) * swing;
      const cos = Math.cos(sway);
      const sin = Math.sin(sway);
      out.x = x * cos + Math.cos(phase) * card * 0.06 * swing;
      out.y = y - this.lift - bulge * card * 0.28;
      out.z = -x * sin + bulge * card;
      // 照片跟着波面倾斜
      const nx = sin - Math.cos(phase) * 0.15 * swing;
      const ny = Math.cos(phase) * 0.05 * swing;
      const len = Math.hypot(nx, ny, cos);
      out.nx = nx / len;
      out.ny = ny / len;
      out.nz = cos / len;
      out.size = card * (1 + 0.03 * bulge);
      out.a = 1;
      out.shape = 0;
    }
  }
  /**
   * 文字取点：画到离屏画布后按方格采样，字高固定 rows 行。
   * 超宽屏时加大字间距。
   */
  const sampleTextPoints = (rawText, rows, maxCount, maxWidth, maxHeight) => {
    const text = Array.from(String(rawText || '').trim())
      .slice(0, 16)
      .join('');
    if (!text || rows <= 0) return null;
    // 有点阵的字直接用点阵
    if (hasDotGlyphs(text)) {
      const dots = layoutDotText(text);
      if (dots.points.length) {
        // 排满高度，太宽时按宽度缩小
        const unit = Math.min(maxHeight / dots.height, maxWidth / dots.width);
        const out = new Float32Array(dots.points.length);
        for (let n = 0; n < out.length; n++) out[n] = dots.points[n] * unit;
        return {
          points: out,
          count: out.length / 2,
          spacing: dots.spacing * unit,
        };
      }
    }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const font = (size) =>
      `900 ${size}px "Arial Black", "Microsoft YaHei", "PingFang SC", sans-serif`;
    const chars = Array.from(text);
    // 数字和字母横向收窄到 80%
    const squeeze = (ch) => (/[\x21-\x7e]/.test(ch) ? 0.8 : 1);
    const measure = (size) => {
      ctx.font = font(size);
      return chars.map((ch) => ctx.measureText(ch).width * squeeze(ch));
    };
    // 字间至少留一张照片的空隙
    const MIN_GAP = 0.12;
    const probe = 200;
    const probeWidth = Math.max(
      1,
      measure(probe).reduce((a, b) => a + b, 0),
    );
    const fontSize = Math.floor(
      Math.min(
        (probe * maxWidth) / (probeWidth + probe * MIN_GAP * (chars.length - 1)),
        maxHeight * 0.92,
      ),
    );
    const widths = measure(fontSize);
    const natural = widths.reduce((a, b) => a + b, 0);
    // 超宽屏加大字间距
    const extra =
      chars.length > 1 ? Math.max(0, (maxWidth * 0.88 - natural) / (chars.length - 1)) : 0;
    const letterGap = Math.max(fontSize * MIN_GAP, Math.min(extra, fontSize * 0.45));
    const textWidth = natural + letterGap * (chars.length - 1);
    const sampleScale = Math.min(1, 1100 / Math.max(textWidth, fontSize));
    const pad = Math.ceil(fontSize * 0.06);
    canvas.width = Math.max(1, Math.ceil((textWidth + pad * 2) * sampleScale));
    canvas.height = Math.max(1, Math.ceil((fontSize * 1.1 + pad * 2) * sampleScale));
    ctx.scale(sampleScale, sampleScale);
    ctx.font = font(fontSize);
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    let cursor = pad;
    chars.forEach((ch, n) => {
      ctx.save();
      ctx.translate(cursor, fontSize * 0.55 + pad);
      ctx.scale(squeeze(ch), 1);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
      cursor += widths[n] + letterGap;
    });
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;
    // 积分图，用于计算格子覆盖率
    const sum = new Float32Array((width + 1) * (height + 1));
    let top = height;
    let bottom = -1;
    let left = width;
    let right = -1;
    for (let y = 0; y < height; y++) {
      let rowSum = 0;
      for (let x = 0; x < width; x++) {
        const on = data[(y * width + x) * 4 + 3] > 110 ? 1 : 0;
        rowSum += on;
        sum[(y + 1) * (width + 1) + x + 1] = sum[y * (width + 1) + x + 1] + rowSum;
        if (on) {
          if (y < top) top = y;
          if (y > bottom) bottom = y;
          if (x < left) left = x;
          if (x > right) right = x;
        }
      }
    }
    if (bottom < 0) return null;
    const area = (x0, y0, x1, y1) => {
      const a = Math.max(0, Math.min(width, Math.round(x0)));
      const b = Math.max(0, Math.min(height, Math.round(y0)));
      const c = Math.max(0, Math.min(width, Math.round(x1)));
      const d = Math.max(0, Math.min(height, Math.round(y1)));
      if (c <= a || d <= b) return 0;
      const w1 = width + 1;
      return (
        (sum[d * w1 + c] - sum[b * w1 + c] - sum[d * w1 + a] + sum[b * w1 + a]) /
        ((c - a) * (d - b))
      );
    };
    const glyphH = bottom - top + 1;
    const glyphW = right - left + 1;
    // 按行列方格排列
    const collect = (rows) => {
      const step = glyphH / rows;
      const cols = Math.ceil(glyphW / step);
      const x0 = left + (glyphW - cols * step) / 2;
      const list = [];
      for (let r = 0; r < rows; r++) {
        const y = top + r * step;
        for (let c = 0; c < cols; c++) {
          const x = x0 + c * step;
          if (area(x, y, x + step, y + step) >= 0.42) list.push(x + step / 2, y + step / 2);
        }
      }
      return { list, step };
    };
    let best = collect(Math.round(rows));
    for (let r = Math.round(rows) - 1; r >= 3 && best.list.length / 2 > maxCount; r--) {
      best = collect(r);
    }
    const points = best.list;
    const used = points.length / 2;
    if (!used) return null;
    const toWorld = 1 / sampleScale;
    const cx = left + glyphW / 2;
    const cy = top + glyphH / 2;
    const out = new Float32Array(used * 2);
    for (let n = 0; n < used; n++) {
      out[n * 2] = (points[n * 2] - cx) * toWorld;
      out[n * 2 + 1] = (points[n * 2 + 1] - cy) * toWorld;
    }
    return { points: out, count: used, spacing: best.step * toWorld };
  };
  // ---------- 巨幕：圆柱墙，奇偶行反向转动 ----------
  class GiantFormation {
    constructor(view, rows, cardSizeDesign, maxCount, speed) {
      this.speed = speed;
      this.kind = 'giant';
      this.angle = 0;
      // 按 1080 高：半径 4800，焦距 2500
      const unit = view.height / 1080;
      this.radius = 4800 * unit * (view.focal / (2500 * unit));
      // 超宽屏圆柱更大、列数更多，照片总数不够排满行数时把照片放大，保持同样的高度
      const base = cardSizeDesign * unit;
      let scale = 1;
      for (; scale < 1.6; scale += 0.02) {
        const cols = Math.max(24, Math.round((TAU * this.radius) / (base * scale * 1.3)));
        const fit = Math.max(2, Math.min(rows, Math.floor(maxCount / cols)));
        if (fit >= rows || fit * scale >= rows) break;
      }
      this.cardSize = base * scale;
      this.rowSpacing = this.cardSize * 1.3;
      this.cols = Math.max(24, Math.round((TAU * this.radius) / (this.cardSize * 1.3)));
      this.rows = Math.max(2, Math.min(rows, Math.floor(maxCount / this.cols)));
      this.count = this.rows * this.cols;
    }
    /** 抽奖时加速 */
    update(dt, speedMul) {
      this.angle += (Math.max(0, this.speed()) / 50) * 0.05 * speedMul * dt;
    }
    theta(i) {
      const row = Math.floor(i / this.cols);
      const col = i % this.cols;
      return (col / this.cols) * TAU + (row % 2 === 0 ? this.angle : -this.angle);
    }
    place(i, out) {
      const row = Math.floor(i / this.cols);
      const theta = this.theta(i);
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);
      out.x = sin * this.radius;
      out.y = (row - (this.rows - 1) / 2) * this.rowSpacing;
      out.z = -cos * this.radius;
      // 卡片正对镜头，正中稍淡
      out.nx = 0;
      out.ny = 0;
      out.nz = 1;
      out.size = this.cardSize;
      out.a = cos > -0.1 ? Math.min(1, Math.max(0.4, 1.2 - cos * 0.5)) : 0;
      out.shape = 1;
    }
    hidden(i) {
      return Math.cos(this.theta(i)) < -0.2;
    }
  }
  // ---------- 揭晓背景：远处慢转的球 ----------
  class BackdropFormation {
    constructor(view, count, speed) {
      this.kind = 'backdrop';
      // 球接近屏高，慢速旋转
      this.sphere = new SphereFormation(view, count, 1.2, () => speed() * 0.5);
      this.count = this.sphere.count;
      this.depth = view.height * 0.15;
    }
    update(dt, speedMul) {
      this.sphere.update(dt, speedMul);
    }
    place(i, out) {
      this.sphere.place(i, out);
      out.z -= this.depth;
      out.a *= 0.9;
    }
    hidden(i) {
      return this.sphere.hidden(i);
    }
  }

  Object.assign(SL, {
    SphereFormation,
    HelixFormation,
    TextFormation,
    sampleTextPoints,
    GiantFormation,
    BackdropFormation,
  });
})();
