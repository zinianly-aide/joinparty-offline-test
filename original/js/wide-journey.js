/* 星河旅程。所有停留画面沿用原有图案，飞行轨迹在屏幕空间内编排。 */
(() => {
  'use strict';
  const { sin, cos, abs, PI, max, min } = Math;
  const clamp = (x) => max(0, min(1, x));
  const mix = (a, b, p) => a + (b - a) * p;
  function ease(x, a = 0, b = 1) {
    const u = clamp((x - a) / (b - a));
    return u * u * (3 - 2 * u);
  }
  const Original = SL.JourneyFormation;
  // 两条相对旋臂，半径随时间缩小。
  function whirl(u, p, sign) {
    const r = (0.06 + 0.504 * u) * (1 - 0.49 * ease(p, 0.37, 0.76));
    const a = 1.15 - u * 3.92 + 5.05 * p;
    return [sign * r * cos(a), sign * r * 0.69 * sin(a) - 0.23 * sign * r * cos(a), sign * sin(a)];
  }
  function tide(u, p, sign) {
    return [
      u * 0.56,
      sign * (0.075 + 0.19 * sin(PI * (u + 0.8 * p))) - 0.17 * u,
      sign * cos(PI * (u + 0.8 * p)),
    ];
  }
  function wind(u, p) {
    return [0.61 * u, 0.27 * sin(3.7 * u - 5 * p) + u * 0.095, cos(3.7 * u - 5 * p)];
  }
  function normalize(a) {
    const n = Math.hypot(a.nx, a.ny, a.nz);
    if (n < 0.00001) {
      a.nx = 0;
      a.ny = 0;
      a.nz = 1;
    } else {
      a.nx /= n;
      a.ny /= n;
      a.nz /= n;
    }
  }
  // 以画面为单位排列航线，保留真实深度用于遮挡。
  function track(trip, x, y, z, diameter, alpha) {
    const { focal: F, width: w, height: h } = trip.view;
    const a = trip.trackPoint;
    const k = 1 + z * 0.22;
    a.x = (x * w) / k;
    a.y = (y * h) / k;
    a.z = F - F / k;
    a.size = (diameter * h) / k;
    a.a = alpha;
    a.nx = 0;
    a.ny = 0;
    a.nz = 1;
    a.shape = 0;
    return a;
  }
  class WideTrip extends Original {
    constructor(...args) {
      super(...args);
      this.T.gather = this.T.burst + 2.75;
      this.T.done = this.T.gather + 4.1;
      this.departure = 0;
      this.trackPoint = {};
      this.destination = {};
      this.returnFrame = Object.create(this);
      this.returnFrame.t = 0;
      this.spiral = this.data.map((m) => ({ u: abs(m.d - 0.5) * 2, sign: m.d < 0.5 ? -1 : 1 }));
    }
    // 从上一轮文字原位出发，避免重新分配文字笔画上的照片。
    depart(text, seconds) {
      this.text = text;
      this.departure = Math.max(0.2, Number(seconds) || 3.6);
      this.t = -this.departure;
    }
    // 抽奖时已成形的照片可直接沿用舞台位置，不必重新飞一次。
    settled() {
      const { t, T } = this;
      if (t >= T.arrive && t < T.helix) return { shape: this.sphere, slots: null };
      if (t >= T.helix + 2.6 && t < T.wall && this.slots)
        return { shape: this.helix, slots: this.slots };
      if (t >= T.wall + 2.6 && t < T.burst && this.cells)
        return { shape: this.wall, slots: this.cells };
      return null;
    }
    landing() {
      if (this.departure && this.t < -this.departure * 0.55) return this.text;
      return super.landing();
    }
    update(dt) {
      super.update(dt);
      const { T, t } = this;
      if (t >= T.helix && t < T.helix + 1.25) {
        this.sphere.update(dt, 2.8 * sin((PI * (t - T.helix)) / 1.25));
      }
    }
    form(i, out) {
      const { T } = this;
      const m = this.data[i],
        { u, sign } = this.spiral[i];
      const p = clamp((this.t - T.form) / (T.arrive - T.form));
      const start = 0.14 * u + 0.036 * m.q;
      const take = ease(p, start, start + 0.281);
      const ring = i >= this.sphere.sphereCount;
      const land = ease(p, (ring ? 0.56 : 0.4) + u * 0.086, (ring ? 0.91 : 0.79) + 0.09 * u);
      this.river(i, out);
      const [x, y, z] = whirl(u, p, sign);
      const a = track(
        this,
        x + m.g * 0.022,
        y + m.g * 0.12,
        z,
        0.024 + 0.021 * m.q + 0.012 * z,
        0.76 + 0.21 * z,
      );
      this.fly(out, a, take, out);
      if (i >= this.sphere.count) {
        out.a *= 1 - land;
        return;
      }
      this.sphere.place(i, this.destination);
      this.fly(out, this.destination, land, out);
    }
    stretch(i, out) {
      const p = clamp((this.t - this.T.helix) / 2.6),
        m = this.data[i],
        target = this.destination;
      const on = this.onHelix(i, target);
      this.sphere.place(i % this.sphere.count, out);
      if (i >= this.sphere.count) out.a = 0;
      const radius = clamp(abs(out.x) / (this.view.width * 0.45));
      // 外环向球心倒卷，同时将球心的照片沿两条螺旋推出。
      const squeeze = ease(p, 0.015 + radius * 0.055, 0.38 + radius * 0.055);
      const f = 1 - 0.94 * squeeze;
      const phi = squeeze * 1.62,
        x = out.x,
        y = out.y;
      out.x = f * (x * cos(phi) - y * sin(phi));
      out.y = f * (y * cos(phi) + x * sin(phi) * 0.19);
      out.z *= f;
      out.size *= 1 - 0.81 * squeeze;
      if (!on) {
        if (p < 0.45) {
          out.a *= 1 - ease(p, 0.22, 0.434);
          return;
        }
        Object.assign(out, target);
        out.a *= ease(p, 0.48 + 0.24 * m.q, 0.95);
        return;
      }
      const far = (abs(target.x) * 2) / this.helix.length;
      const emerge = ease(p, 0.31 + far * 0.2, 0.6 + far * 0.39);
      const xh = target.x * emerge;
      const strand = this.slots[i] % 2;
      const h = this.helix,
        u = xh / h.length + 0.5;
      const angle = u * h.turns * 2 * PI + strand * PI + h.angle;
      const open = ease(p, 0.32, 0.65);
      const yRadius = h.helixRadius * open;
      const from = ease(p, 0.28, 0.54);
      out.x = mix(out.x, xh, from);
      out.y = mix(out.y, yRadius * cos(angle), from);
      out.z = mix(out.z, yRadius * sin(angle), from);
      out.size = mix(out.size, target.size * (0.45 + 0.55 * emerge), from);
      out.a = mix(out.a, 0.6 + 0.38 * sin(angle), from);
      this.fly(out, target, ease(emerge, 0.57, 1), out);
    }
    unroll(i, out) {
      const p = clamp((this.t - this.T.wall) / 2.6);
      const wall = this.destination,
        { width: w, height: h, focal: F } = this.view;
      const on = this.onHelix(i, out);
      this.onWall(i, wall);
      const kw = F / (F - wall.z);
      const x = wall.x * kw,
        y = wall.y * kw;
      const dist = clamp((abs(x) * 2) / w);
      const far = clamp((abs(out.x) * 2) / w);
      const roll = ease(p, 0.03 + 0.16 * far, 0.39 + 0.18 * far);
      const turn = roll * PI * 1.15;
      const dy = out.y,
        dz = out.z;
      out.x *= 1 - 0.69 * roll;
      out.y = (dy * cos(turn) - dz * sin(turn)) * (1 - 0.86 * roll);
      out.z = (dz * cos(turn) + dy * sin(turn)) * (1 - 0.62 * roll);
      out.size *= 1 - 0.69 * roll;
      const foot = 0.2 + 0.4 * dist + (0.062 * abs(y)) / h;
      const e = ease(p, foot, foot + 0.36);
      if (e >= 1) {
        Object.assign(out, wall);
        return;
      }
      if (e <= 0) {
        out.a *= 1 - (on ? 0.18 : 0.83) * roll;
        return;
      }
      if (wall.a === 0 || kw <= 0 || abs(x) > w * 0.62) {
        out.a *= 1 - ease(p, 0.28, 0.55);
        return;
      }
      // 巨幕从深处先亮中列，再依次翻开左右两翼。
      const through = sin(e * PI);
      const zlift = 1 - 0.79 * (1 - e) + 0.22 * through;
      const source = track(
        this,
        (x / w) * (0.2 + 0.8 * e),
        (y / h) * zlift + 0.055 * through,
        -0.9 * (1 - e),
        ((wall.size * kw) / h) * zlift,
        wall.a,
      );
      const bridge = ease(e, 0, 0.4);
      if (!on) out.a *= 1 - 0.83 * roll;
      this.fly(out, source, bridge, out);
      out.a *= 1 - 0.61 * sin(PI * bridge);
      const angle = (1 - e) * PI;
      out.nx = mix(out.nx, Math.sign(x) * sin(angle) * (e < 0.5 ? -1 : 1), bridge);
      out.ny *= 1 - bridge;
      out.nz = mix(out.nz, abs(cos(angle)) + 0.015, bridge);
      out.shape = e < 0.5 ? 0 : 1;
      if (e > 0.64) {
        this.fly(out, wall, ease(e, 0.64, 1), out);
        out.shape = 1;
      }
    }
    cloud(i, out) {
      const { view, T, t } = this;
      if (t >= T.burst + 1.98) {
        super.cloud(i, out);
        return;
      }
      const end = this.destination;
      this.onWall(i, out);
      const { focal: F, width: w, height: h } = view;
      const k = F / (F - out.z),
        x = (k * out.x) / w,
        y = (k * out.y) / h;
      const near = k > 0 && abs(x) < 0.55 && out.a > 0;
      const f = near ? clamp(abs(x) * 1.9) : this.data[i].q;
      const delta = t - T.burst;
      const bend = ease(delta, 0.015 + 0.21 * f, 0.69 + 0.26 * f);
      const zoom = ease(delta, 0.61 + 0.39 * f, 1.52 + 0.45 * f);
      if (!near) out.a = 0;
      if (near) {
        const retreat = 1 - bend * 0.45;
        out.x *= retreat;
        out.y = out.y * retreat + (((0.5 - f * f) * h) / k) * 0.27 * bend;
        out.size *= retreat;
        out.nx = Math.sign(x) * 0.77 * bend * f;
      }
      if (!zoom) return;
      super.cloud(i, end);
      if (!near) {
        Object.assign(out, end);
        out.x *= 0.15 + 0.85 * zoom;
        out.y *= 0.15 + 0.85 * zoom;
        out.size *= zoom;
        out.a *= zoom;
        return;
      }
      const arc = sin(zoom * PI);
      this.fly(out, end, zoom, out);
      out.size *= 1 + 0.46 * arc;
      out.nx = arc * (zoom < 0.5 ? 1 : -1);
      out.nz = abs(cos(PI * zoom));
      out.shape = zoom < 0.5 ? 1 : 0;
    }
    gather(i, out) {
      const { T, t } = this,
        m = this.data[i];
      const p = clamp((t - T.gather) / (T.done - T.gather));
      const j = i % this.text.count;
      this.text.place(j, this.destination);
      const target = this.destination;
      const far = clamp(abs(target.x) / this.text.halfWidth);
      const x0 = clamp(abs(m.cx) * 2);
      const take = ease(p, 0.01 + 0.095 * (1 - x0) + m.q * 0.05, 0.4 + 0.09 * (1 - x0));
      const land = ease(p, 0.39 + 0.27 * far, 0.65 + 0.34 * far);
      const u = m.cx * 2,
        sign = m.cy < 0 ? -1 : 1;
      const [x, , z] = tide(u, p, sign);
      const slot = target.x / this.view.width;
      const order = ease(p, 0.23, 0.59);
      const sx = mix(x, slot * 1.28, order);
      const sy = tide(sx / 0.56, p, sign)[1];
      const stream = track(
        this,
        sx,
        sy + m.g * 0.092,
        z,
        0.026 + 0.017 * m.q,
        (0.77 + 0.2 * z) * (i >= this.text.count ? 0.45 : 1),
      );
      stream.a *= mix(ease(out.a, 0, 0.3), 0.94, take);
      this.fly(out, stream, take, out);
      this.fly(out, target, land, out);
      if (i >= this.text.count) out.a *= 1 - ease(land, 0, 0.69);
    }
    place(i, out) {
      const { t, T } = this;
      if (!this.departure || t >= 0) {
        super.place(i, out);
        return;
      }
      const p = clamp(1 + t / this.departure);
      const m = this.data[i];
      this.text.place(i % this.text.count, out);
      if (i >= this.text.count) out.a = 0;
      if (p <= 0) return;
      const rank = clamp(0.5 + (0.5 * out.x) / this.text.halfWidth);
      const lift = ease(p, rank * 0.34, 0.33 + rank * 0.34);
      const lower = ease(p, 0.37 + 0.27 * m.d, 0.71 + 0.29 * m.d);
      const u = mix(rank * 2 - 1, m.d * 2 - 1, ease(p, 0.24, 0.69));
      const [x, y, z] = wind(u, p);
      const a = track(this, x, y + m.g * 0.086, z, 0.039 + 0.04 * m.q, 0.8 + 0.16 * z);
      if (i >= this.text.count) a.a *= i < 340 ? lift * 0.78 : 0;
      this.fly(out, a, lift, out);
      this.returnFrame.river(i, this.destination);
      this.fly(out, this.destination, lower, out);
      normalize(out);
    }
  }
  Object.assign(SL, { JourneyFormation: WideTrip, wide: { whirl, tide, wind, ease, clamp, mix } });
})();
