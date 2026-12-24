/* transitions */
(function () {
  'use strict';
  const EASE = {
    linear: (t) => t,
    smooth: (t) => t * t * (3 - 2 * t),
    smoother: (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
    back: (t) => {
      const c1 = 1.4;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
    expo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  };
  /**
   * 银河路径：从右下方银河深处的一个亮点出来，向左绕过来再流到目标位置。
   * q 为 0~1，seed 决定离主流的远近，返回屏幕坐标（以中心为原点）和远近 k（1 为正常大小）。
   */
  const FAR = 0.09;
  const riverPoint = { x: 0, y: 0, k: 1 };
  const riverAt = (q, seed, tx, ty, w, h, spread = 1) => {
    const r = 1 - q;
    const c0 = r * r * r;
    const c1 = 3 * r * r * q;
    const c2 = 3 * r * q * q;
    const c3 = q * q * q;
    const s1 = ((seed * 97.31) % 1) - 0.5;
    const s2 = ((seed * 53.17) % 1) - 0.5;
    // 越近散得越开，到位前收拢
    const wide = h * spread * (0.1 + 0.75 * q) * r;
    const swirl = Math.sin(q * 5 + seed * 6.283) * h * 0.05 * r;
    riverPoint.x = c0 * w * 0.3 + c1 * w * 0.2 - c2 * w * 0.5 + c3 * tx + s1 * wide * 1.6;
    riverPoint.y = c0 * h * 0.3 + c1 * h * 0.3 - c2 * h * 0.5 + c3 * ty + s2 * wide + swirl;
    riverPoint.k = Math.pow(FAR, r) * (1 + 0.5 * q * q * r * (0.5 + seed));
    return riverPoint;
  };
  /** 配对排序依据 */
  const sortKeyOf = (type, p, seed) => {
    switch (type) {
      case 'vortex':
        return Math.atan2(p.y, p.x);
      case 'explode':
      case 'zoom':
      case 'approach':
      case 'galaxy':
        return seed;
      default:
        return p.x + p.y * 0.001;
    }
  };
  /** 错峰顺序 0~1 */
  const staggerOrder = (type, from, to, seed, extent) => {
    switch (type) {
      case 'split':
        // 从中间分开
        return Math.min(1, Math.abs(to.x) / extent);
      case 'explode':
        return Math.min(1, Math.hypot(from.x, from.y) / extent);
      case 'galaxy':
        // 从左到右依次落位
        return Math.min(1, Math.max(0, 0.4 + (0.4 * to.x) / extent + seed * 0.2));
      case 'wind':
        return Math.min(1, Math.max(0, 0.4 + (0.4 * from.x) / extent + seed * 0.2));
      case 'vortex':
        return (Math.atan2(to.y, to.x) / (Math.PI * 2) + 0.5) % 1;
      default:
        return seed;
    }
  };
  const lerp = (a, b, t) => a + (b - a) * t;
  const blend = (a, b, t, out) => {
    out.x = lerp(a.x, b.x, t);
    out.y = lerp(a.y, b.y, t);
    out.z = lerp(a.z, b.z, t);
    let nx = lerp(a.nx, b.nx, t);
    let ny = lerp(a.ny, b.ny, t);
    let nz = lerp(a.nz, b.nz, t);
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-3) {
      nx = 0;
      ny = 0;
      nz = 1;
    } else {
      nx /= len;
      ny /= len;
      nz /= len;
    }
    out.nx = nx;
    out.ny = ny;
    out.nz = nz;
    out.size = lerp(a.size, b.size, t);
    out.a = lerp(a.a, b.a, t);
    // 过渡一半时切换卡片形状
    out.shape = t < 0.5 ? a.shape : b.shape;
  };
  const copy = (src, out) => {
    out.x = src.x;
    out.y = src.y;
    out.z = src.z;
    out.nx = src.nx;
    out.ny = src.ny;
    out.nz = src.nz;
    out.size = src.size;
    out.a = src.a;
    out.shape = src.shape;
  };
  /**
   * 过渡中某张照片的位置。
   * e 进度，seed 随机数，h、w 画面高宽，focal 焦距。
   */
  const transitionPlacement = (type, a, b, e, seed, h, focal, out, w) => {
    const bump = Math.sin(Math.PI * Math.min(1, Math.max(0, e)));
    switch (type) {
      case 'morph': {
        blend(a, b, e, out);
        out.z += bump * h * 0.45 * (0.4 + seed);
        out.y += bump * h * 0.12 * (seed - 0.5);
        break;
      }
      case 'split': {
        blend(a, b, e, out);
        out.y += bump * h * 0.06 * (seed - 0.5);
        out.z += bump * h * 0.08;
        break;
      }
      case 'explode': {
        blend(a, b, e, out);
        let dx = a.x;
        let dy = a.y;
        const len = Math.hypot(dx, dy);
        if (len < 1) {
          dx = Math.cos(seed * 6.283);
          dy = Math.sin(seed * 6.283);
        } else {
          dx /= len;
          dy /= len;
        }
        const radial = bump * h * (0.5 + seed * 0.9);
        out.x += dx * radial;
        out.y += dy * radial * 0.7;
        out.z += bump * h * 0.6 * seed;
        break;
      }
      case 'vortex': {
        blend(a, b, e, out);
        const angle = e * (1 - e) * 4 * Math.PI * (0.7 + seed * 0.5);
        const pull = 1 - 0.3 * bump;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const x = out.x * pull;
        const y = out.y * pull;
        out.x = x * cos - y * sin;
        out.y = x * sin + y * cos;
        out.z += bump * h * 0.25;
        break;
      }
      case 'dissolve': {
        // 前半段淡出，后半段浮现
        if (e < 0.5) {
          const q = e * 2;
          copy(a, out);
          out.z -= q * q * h * 0.8;
          out.y -= q * h * 0.05 * (seed - 0.3);
          out.a = a.a * (1 - q);
        } else {
          const q = (e - 0.5) * 2;
          copy(b, out);
          out.z -= (1 - q) * (1 - q) * h * 1.6;
          out.a = b.a * q;
        }
        break;
      }
      case 'galaxy': {
        // 旧图案的照片先被吸进银河深处，再顺着银河流回来，聚成新图案
        const OUT = 0.27;
        let k;
        let sx;
        let sy;
        if (e < OUT) {
          const q = Math.pow(e / OUT, 1.8);
          const ka = focal / (focal - a.z);
          const start = riverAt(0, seed, 0, 0, w, h);
          copy(a, out);
          k = Math.pow(Math.max(0.01, ka), 1 - q) * Math.pow(FAR, q);
          const bend = Math.sin(Math.PI * q) * h * 0.16;
          sx = lerp(a.x * ka, start.x, q) + bend * (seed - 0.5);
          sy = lerp(a.y * ka, start.y, q) + bend;
          out.size = lerp(a.size, b.size, q);
          out.nx = a.nx * (1 - q);
          out.ny = a.ny * (1 - q);
          out.nz = lerp(a.nz, 1, q);
          out.a = lerp(a.a, b.a * 0.5, q);
        } else {
          const p = (e - OUT) / (1 - OUT);
          const q = 1 - Math.pow(1 - p, 1.45);
          const kb = focal / (focal - b.z);
          const river = riverAt(q, seed, b.x * kb, b.y * kb, w, h);
          copy(b, out);
          k = river.k * lerp(1, kb, q);
          sx = river.x;
          sy = river.y;
          // 飞行途中微微翻转，到位时摆正
          out.nx = b.nx + Math.sin(q * 9 + seed * 20) * 0.7 * (1 - q);
          out.ny = b.ny + Math.cos(q * 7 + seed * 30) * 0.4 * (1 - q);
          out.a = b.a * Math.min(1, 0.5 + p * 2);
        }
        const len = Math.hypot(out.nx, out.ny, out.nz) || 1;
        out.nx /= len;
        out.ny /= len;
        out.nz /= len;
        out.x = sx / k;
        out.y = sy / k;
        out.z = focal - focal / k;
        break;
      }
      case 'wind': {
        // 像被风从左往右吹散，顺着气流飘成新图案
        blend(a, b, e, out);
        const curl = Math.sin(e * 6.5 + seed * 6.283 + a.x * 0.002);
        out.x += bump * w * (0.1 + seed * 0.16);
        out.y += bump * h * (curl * 0.16 - 0.1 + (seed - 0.5) * 0.3);
        out.z += bump * h * (0.15 + seed * 0.5);
        break;
      }
      case 'approach': {
        // 旧图案冲过镜头散去，新图案整体从远处一个小点飞近，直到正常大小
        const OUT = 0.3;
        if (e < OUT) {
          const q = e / OUT;
          copy(a, out);
          out.z += q * q * focal * 0.6;
          out.a = a.a * (1 - q);
        } else {
          const q = (e - OUT) / (1 - OUT);
          copy(b, out);
          // 画面上的大小从 3% 匀滑放大到 100%
          const scale = Math.pow(0.03, 1 - q);
          out.z = focal - (focal - b.z) / scale;
          out.a = b.a * Math.min(1, q * 4);
        }
        break;
      }
      case 'zoom': {
        // 旧图案冲向镜头，新图案从远处推进
        if (e < 0.5) {
          const q = e * 2;
          copy(a, out);
          out.z += q * q * focal * 0.85;
          out.a = a.a * (1 - q * q);
        } else {
          const q = (e - 0.5) * 2;
          copy(b, out);
          out.z -= (1 - q) * (1 - q) * h * 3;
          out.a = b.a * Math.min(1, q * 1.5);
        }
        break;
      }
    }
  };
  /** 新照片的起点 */
  const appearFrom = (b, h, out) => {
    copy(b, out);
    out.z -= h * 1.4;
    out.size *= 0.6;
    out.a = 0;
  };
  /** 多余照片的终点 */
  const vanishTo = (a, h, out) => {
    copy(a, out);
    out.z -= h * 1.2;
    out.size *= 0.6;
    out.a = 0;
  };

  Object.assign(SL, {
    riverAt,
    EASE,
    sortKeyOf,
    staggerOrder,
    transitionPlacement,
    appearFrom,
    vanishTo,
  });
})();
