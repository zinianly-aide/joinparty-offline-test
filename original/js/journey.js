/* journey */
(function () {
  'use strict';
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const ramp = (t, a, b) => {
    const p = clamp((t - a) / (b - a));
    return p * p * (3 - 2 * p);
  };
  const mix = (a, b, t) => a + (b - a) * t;
  const frac = (v) => v - Math.floor(v);
  /** 球拉开成 DNA、DNA 展开成滚动墙的用时（秒） */
  const STRETCH = 2.6;
  const UNROLL = 2.6;
  /** 各阶段的时间点（秒）；helixSeconds、wallSeconds：DNA 和滚动墙停留多久 */
  const timeline = (helixSeconds, wallSeconds) => {
    const helix = 8.6 + Math.max(.5, Number(SL.settings.sphereSeconds) || 5);
    const wall = helix + STRETCH + Math.max(0.5, helixSeconds);
    const burst = wall + UNROLL + Math.max(0.5, wallSeconds);
    return {
      /** 银河开始聚成球 */
      form: 4.6,
      /** 球已成形 */
      arrive: 8.6,
      helix,
      wall,
      burst,
      gather: burst + 2.4,
      done: burst + 5.6,
    };
  };
  const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  /** 滚动墙上转到侧后方的照片（在屏幕外很远），不参与飞行，只淡入淡出 */
  const SIDE = 0.15;
  /** 组成银河的照片数 */
  const RIVER = 340;
  /** 复制一份图案：抽奖时落到它上面，和旅程里的各转各的 */
  const copyOf = (f) => Object.assign(Object.create(Object.getPrototypeOf(f)), f);
  /**
   * 待机「星河旅程」：头像组成的银河 → 聚成照片球 → 拉开成 DNA → 展开成滚动墙 → 漫天头像 → 聚成文字。
   * 走完后引擎原地换成文字图案。
   */
  class JourneyFormation {
    /** lead：从别的图案切过来的过渡时长，过渡期间停在银河，过渡完才开始走 */
    constructor(view, { sphere, helix, wall, text }, helixSeconds, wallSeconds, lead = 0) {
      this.kind = 'journey';
      this.view = view;
      this.sphere = sphere;
      this.helix = helix;
      this.wall = wall;
      this.T = timeline(helixSeconds, wallSeconds);
      /** 每张照片在 DNA 上的位置，-1 为没有；owner 反过来，由位置查照片 */
      this.slots = null;
      this.owner = null;
      /** 每张照片在滚动墙上的格子，-1 为没有；DNA 开始展开时才分配 */
      this.cells = null;
      this.text = text;
      this.count = Math.max(sphere.count, RIVER, wall.count, text.count);
      this.t = -lead;
      this.tmp = {};
      this.tmpWall = {};
      this.data = [];
      for (let i = 0; i < this.count; i++) {
        this.data.push({
          d: Math.random(),
          s: 0.75 + Math.random() * 0.5,
          q: Math.random(),
          g: (Math.random() + Math.random() + Math.random() - 1.5) / 1.5,
          // 漫天头像的位置
          cx: (Math.random() - 0.5) * 1.08,
          cy: (Math.random() - 0.5) * 1.06,
          cd: 0.72 + Math.random() ** 1.3 * 1.5,
        });
      }
    }
    /** 看不见的照片，可以悄悄换人 */
    hidden(i) {
      const { T } = this;
      const t = this.t;
      if (t < T.form) return i >= RIVER;
      if (t < T.arrive) return false;
      if (t < T.helix) return i >= this.sphere.count || this.sphere.hidden(i);
      if (t > T.helix + STRETCH && t < T.wall && this.slots) {
        return this.slots[i] < 0 || this.helix.hidden(this.slots[i]);
      }
      if (t < T.wall + UNROLL || t > T.burst - 0.5 || !this.cells) return false;
      return this.cells[i] < 0 || this.wall.hidden(this.cells[i]);
    }
    /** 抽奖开始时停在哪个图案：取画面上最接近的 */
    landing() {
      const { T, t } = this;
      if (t < T.helix + 0.6) return copyOf(this.sphere);
      if (t < T.wall + 0.6) return copyOf(this.helix);
      return copyOf(t < T.burst ? this.wall : this.text);
    }
    /** DNA 已成形时返回它，用来画两条链之间的连线 */
    get shownHelix() {
      const { T, t } = this;
      return t > T.helix + STRETCH - 0.4 && t < T.wall ? this.helix : null;
    }
    get finished() {
      const { T } = this;
      return this.t >= T.done;
    }
    update(dt) {
      const { T } = this;
      this.t += dt;
      const t = this.t;
      // 成球后转快一点，再慢下来
      const spin = 1.4 * ramp(t, T.form, T.arrive) * (1 - ramp(t, T.helix - 1.2, T.helix));
      if (t < T.helix + STRETCH) this.sphere.update(dt, 1 + spin);
      if (t >= T.helix && !this.slots) this.assignHelix();
      if (t >= T.wall && !this.cells) this.assignWall();
      if (t >= T.helix && t < T.wall + UNROLL) this.helix.update(dt, 1);
      if (t >= T.wall && t < T.burst) this.wall.update(dt, 1);
      this.text.update(dt, 1, 0);
    }
    /** 横贯画面、缓缓流动的银河 */
    river(i, out) {
      const { width: w, height: h } = this.view;
      const m = this.data[i];
      // 近处的照片大、流得快，远处的小、流得慢
      const near = Math.pow(m.q, 3);
      const u = frac(m.d + this.t * (0.005 + 0.012 * near)) - 0.5;
      const thick = 0.15 + 0.2 * Math.exp(-u * u * 14);
      out.x = u * w * 1.3;
      out.y = (u * 0.42 + Math.sin(u * 5 + 0.4) * 0.07 + m.g * thick * 1.7) * h - h * 0.02;
      // 大的盖在小的上面
      out.z = (near - 1) * h * 0.05;
      out.nx = 0;
      out.ny = 0;
      out.nz = 1;
      out.size = h * (0.055 + 0.15 * near);
      out.a = i < RIVER ? 0.6 + 0.4 * near : 0;
      out.shape = 0;
    }
    /** 从 a 飞到 b（都是世界坐标），e 为 0~1；按屏幕位置走直线，turn 为绕终点旋转的角度 */
    fly(a, b, e, out, turn = 0) {
      const F = this.view.focal;
      const ka = F / (F - a.z);
      const kb = F / (F - b.z);
      const k = mix(ka, kb, e);
      const dx = (a.x * ka - b.x * kb) * (1 - e);
      const dy = (a.y * ka - b.y * kb) * (1 - e);
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const size = mix(a.size * ka, b.size * kb, e) / k;
      const alpha = mix(a.a, b.a, e);
      const nx = mix(a.nx, b.nx, e);
      const ny = mix(a.ny, b.ny, e);
      const nz = mix(a.nz, b.nz, e);
      out.x = (b.x * kb + dx * cos - dy * sin) / k;
      out.y = (b.y * kb + dx * sin * 0.5 + dy * cos) / k;
      out.z = F - F / k;
      out.nx = nx;
      out.ny = ny;
      out.nz = nz;
      out.size = size;
      out.a = alpha;
      out.shape = 0;
    }
    /** 银河旋着聚成球，靠近中间的先到 */
    form(i, out) {
      const { T, tmp } = this;
      const m = this.data[i];
      this.river(i, out);
      const far = clamp((Math.abs(out.x) / this.view.width) * 2);
      const start = T.form + (far * 0.6 + m.q * 0.4) * 1.5;
      const p = clamp((this.t - start) / (T.arrive - T.form - 1.5));
      if (i >= this.sphere.count) {
        out.a *= 1 - ramp(p, 0, 0.6);
        return;
      }
      this.sphere.place(i, tmp);
      const e = easeInOut(p);
      this.fly(out, tmp, e, out, Math.sin(Math.PI * e) * 0.9);
    }
    /** 给球上的照片分配 DNA 上的位置：从左到右对应，前面的照片上两条链 */
    assignHelix() {
      const p = {};
      const photos = [];
      for (let i = 0; i < this.sphere.count; i++) {
        this.sphere.place(i, p);
        photos.push({ i, x: p.x, y: p.y, z: p.z });
      }
      photos.sort((a, b) => b.z - a.z);
      const strands = this.helix.perStrand * 2;
      const slots = [];
      for (let s = 0; s < strands; s++) {
        this.helix.place(s, p);
        slots.push({ s, x: p.x, y: p.y });
      }
      slots.sort((a, b) => a.x - b.x);
      const front = photos.slice(0, strands).sort((a, b) => a.x - b.x);
      this.slots = new Int32Array(this.count).fill(-1);
      this.owner = new Int32Array(this.helix.count).fill(-1);
      const give = (i, s) => {
        this.slots[i] = s;
        this.owner[s] = i;
      };
      // 每四张一组，按上下对应，两条链各自往上往下分开
      for (let n = 0; n < front.length; n += 4) {
        const from = front.slice(n, n + 4).sort((a, b) => a.y - b.y);
        const to = slots.slice(n, n + from.length).sort((a, b) => a.y - b.y);
        from.forEach((photo, m) => give(photo.i, to[m].s));
      }
      // 其余作为 DNA 后面淡淡的背景
      photos.slice(strands).forEach((photo, n) => {
        if (strands + n < this.helix.count) give(photo.i, strands + n);
      });
    }
    /** DNA；返回照片是否在两条链上 */
    onHelix(i, out) {
      const slot = this.slots[i];
      this.helix.place(Math.max(0, slot), out);
      if (slot < 0) out.a = 0;
      return slot >= 0 && slot < this.helix.perStrand * 2;
    }
    /** 球向左右拉开成 DNA，中间的先动 */
    stretch(i, out) {
      const { T, tmp } = this;
      const m = this.data[i];
      if (i >= this.sphere.count) {
        this.onHelix(i, out);
        out.a = 0;
        return;
      }
      this.sphere.place(i, out);
      const on = this.onHelix(i, tmp);
      if (!on) {
        // 不上链的：在球上淡出，再在背景里淡入
        const p = ramp(this.t, T.helix + 0.2 + m.q * 0.7, T.helix + 1.5 + m.q * 0.9);
        if (p < 0.5) out.a *= 1 - p * 2;
        else {
          Object.assign(out, tmp);
          out.a *= p * 2 - 1;
        }
        return;
      }
      const far = clamp(Math.abs(tmp.x) / (this.helix.length / 2));
      const p = clamp((this.t - T.helix - (far * 0.6 + m.q * 0.4) * 0.8) / (STRETCH - 0.85));
      this.fly(out, tmp, easeInOut(p), out);
    }
    /** 给每张照片分配滚动墙上的格子：两条链上的照片按左右、上下就近展开，铺满屏幕 */
    assignWall() {
      const F = this.view.focal;
      const S = this.sphere.count;
      const p = {};
      const cells = [];
      for (let c = 0; c < this.wall.count; c++) {
        this.wall.place(c, p);
        const k = p.z < F * 0.8 ? F / (F - p.z) : 0;
        const on = k > 0 && Math.abs(p.x * k) < this.view.width / 2 + p.size * k;
        cells.push({ c, x: k ? p.x * k : 0, y: p.y, near: Math.cos(this.wall.theta(c)), on });
      }
      const photos = [];
      for (let i = 0; i < S; i++) {
        const on = this.onHelix(i, p);
        const k = F / (F - p.z);
        photos.push({ i, x: p.x * k, y: p.y * k, z: p.z + (on ? F : 0) });
      }
      // 靠前的照片去屏幕上的格子，其余去屏幕外
      photos.sort((a, b) => b.z - a.z);
      const shown = cells.filter((c) => c.on);
      const rest = cells.filter((c) => !c.on).sort((a, b) => b.near - a.near);
      const front = photos.slice(0, shown.length).sort((a, b) => a.x - b.x);
      shown.sort((a, b) => a.x - b.x);
      this.cells = new Int32Array(this.count).fill(-1);
      const rows = this.wall.rows;
      for (let n = 0; n < front.length; n += rows) {
        const from = front.slice(n, n + rows).sort((a, b) => a.y - b.y);
        const to = shown.slice(n, n + from.length).sort((a, b) => a.y - b.y);
        from.forEach((photo, m) => (this.cells[photo.i] = to[m].c));
      }
      const left = [...shown.slice(front.length), ...rest];
      const spare = photos.slice(front.length).map((photo) => photo.i);
      for (let i = S; i < this.count; i++) spare.push(i);
      left.forEach((cell, n) => {
        if (n < spare.length) this.cells[spare[n]] = cell.c;
      });
    }
    /** 滚动墙；没有格子的照片不显示。返回照片是否在屏幕附近（能参与飞行） */
    onWall(i, out) {
      const cell = this.cells[i];
      if (cell < 0) {
        this.wall.place(0, out);
        out.a = 0;
        return false;
      }
      this.wall.place(cell, out);
      return Math.cos(this.wall.theta(cell)) > SIDE;
    }
    /** DNA 从左到右展开成滚动墙，每张照片翻个面，由圆变方 */
    unroll(i, out) {
      const m = this.data[i];
      const w = this.tmpWall;
      const fly = this.onWall(i, w);
      const on = this.onHelix(i, out);
      const start = this.T.wall;
      if (!on || !fly) {
        // 不在链上的：直接在墙上淡入；去屏幕外的：原地淡出
        const p = ramp(this.t, start + 0.8 + m.q * 0.9, start + 1.4 + m.q * 0.9);
        if (p < 0.5) {
          out.a *= 1 - p * 2;
          return;
        }
        Object.assign(out, w);
        out.a *= p * 2 - 1;
        return;
      }
      const { width, focal: F } = this.view;
      const kb = F / (F - w.z);
      const order = clamp(0.5 + (w.x * kb) / width);
      const p = clamp((this.t - start - (order * 0.7 + m.q * 0.3) * 1.0) / (UNROLL - 1.05));
      const e = easeInOut(p);
      const ka = F / (F - out.z);
      const k = mix(ka, kb, e);
      out.x = mix(out.x * ka, w.x * kb, e) / k;
      out.y = mix(out.y * ka, w.y * kb, e) / k;
      out.size = mix(out.size * ka, w.size * kb, e) / k;
      out.z = F - F / k;
      const turn = Math.PI * e;
      const side = e < 0.5 ? 1 : -1;
      out.nx = mix(out.nx, 0, Math.min(1, e * 2)) + Math.sin(turn) * side;
      out.ny = mix(out.ny, 0, Math.min(1, e * 2));
      out.nz = mix(out.nz, 1, Math.min(1, e * 2)) * Math.abs(Math.cos(turn)) + 0.02;
      out.a = mix(out.a, w.a, e);
      out.shape = e < 0.5 ? 0 : 1;
    }
    cloud(i, out) {
      const { T } = this;
      const { width: w, height: h, focal: F } = this.view;
      const m = this.data[i];
      const S = this.sphere.count;
      const fly = this.onWall(i, out);
      const e = 1 - Math.pow(1 - clamp((this.t - T.burst) / 1.5), 3.2);
      const drift = (this.t - T.burst) * 0.035;
      const D = m.cd - drift * 0.6;
      const push = 1 + drift * 0.5;
      // 屏幕外的不飞进来，直接在天上分批亮起
      const go = fly ? e : 1;
      const from = fly ? out.a : 0;
      const wide = out.shape;
      out.x = mix(out.x, m.cx * w * D * push, go);
      out.y = mix(out.y, m.cy * h * D * push + Math.sin(this.t * 0.9 + m.q * 6.3) * h * 0.01, go);
      out.z = mix(out.z, F - D * F, go);
      // 炸开时翻个面，由方变圆
      const turn = Math.PI * go;
      out.nx = Math.sin(turn) * (go < 0.5 ? 1 : -1) + Math.sin(m.q * 9 + this.t) * 0.2 * go;
      out.ny = 0;
      out.nz = Math.abs(Math.cos(turn)) + 0.02;
      out.size = mix(out.size, h * 0.105 * m.s, go);
      const extra = i >= S && i % 5 < 3 ? 0 : 1;
      const lit = fly
        ? Math.min(1, e * 1.5)
        : ramp(this.t, T.burst + m.q * 0.8, T.burst + 0.3 + m.q * 0.8);
      out.a = mix(from, extra * Math.min(1, 1.35 - D * 0.35), lit);
      out.shape = go < 0.5 ? wide : 0;
    }
    place(i, out) {
      const { T, t } = this;
      if (t < T.form) this.river(i, out);
      else if (t < T.arrive) this.form(i, out);
      else if (t < T.helix) {
        this.sphere.place(i % this.sphere.count, out);
        if (i >= this.sphere.count) out.a = 0;
      } else if (t < T.helix + STRETCH) this.stretch(i, out);
      else if (t < T.wall) this.onHelix(i, out);
      else if (t < T.wall + UNROLL) this.unroll(i, out);
      else if (t < T.burst) this.onWall(i, out);
      else {
        this.cloud(i, out);
        if (t > T.gather) this.gather(i, out);
      }
      const len = Math.hypot(out.nx, out.ny, out.nz) || 1;
      out.nx /= len;
      out.ny /= len;
      out.nz /= len;
    }
    /** 漫天头像旋着聚成文字，从左到右落位；多出来的叠到字上后隐去 */
    gather(i, out) {
      const { T } = this;
      const m = this.data[i];
      const j = i % this.text.count;
      const b = this.tmp;
      this.text.place(j, b);
      const order = 0.5 + (0.42 * b.x) / this.text.halfWidth;
      const p = clamp((this.t - T.gather - (order * 0.75 + m.q * 0.25) * 1.2) / 1.95);
      const e = easeInOut(p);
      const { height: h, focal: F } = this.view;
      const ka = F / (F - out.z);
      const kb = F / (F - b.z);
      const k = mix(ka, kb, e);
      const swing = Math.sin(Math.PI * e);
      const x = mix(out.x * ka, b.x * kb, e);
      const y = mix(out.y * ka, b.y * kb, e);
      const turn = swing * (0.25 + m.q * 0.35);
      const dx = x - b.x * kb;
      const dy = y - b.y * kb;
      out.x = (b.x * kb + dx * Math.cos(turn) - dy * Math.sin(turn)) / k;
      out.y = (b.y * kb + dx * Math.sin(turn) * 0.6 + dy * Math.cos(turn) - swing * h * 0.05) / k;
      out.z = F - F / k;
      out.nx = mix(out.nx, b.nx, e);
      out.ny = mix(out.ny, b.ny, e);
      out.nz = mix(out.nz, b.nz, e);
      out.size = mix(out.size, b.size, e);
      out.a = i < this.text.count ? mix(out.a, 1, e) : out.a;
      if (i >= this.text.count) out.a *= 1 - clamp((p - 0.72) / 0.25);
    }
  }
  Object.assign(SL, { JourneyFormation });
})();
