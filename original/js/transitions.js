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
  /** 配对排序依据 */
  const sortKeyOf = (type, p, seed) => {
    switch (type) {
      case 'vortex':
        return Math.atan2(p.y, p.x);
      case 'explode':
      case 'zoom':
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
   * e 进度，seed 随机数，h 画面高度，focal 焦距。
   */
  const transitionPlacement = (type, a, b, e, seed, h, focal, out) => {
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

  Object.assign(SL, { EASE, sortKeyOf, staggerOrder, transitionPlacement, appearFrom, vanishTo });
})();
