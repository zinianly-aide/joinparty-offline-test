(() => {
  'use strict';
  const { whirl, tide, wind, ease, clamp, mix } = SL.wide;
  const { sin, cos, PI, abs, min, max } = Math;
  const blue = ['#1653f2', '#32bfff', '#b9fcff'],
    gold = ['#ff751d', '#ffc16b', '#fff9d0'];
  const rand = SL.mulberry32(27453);
  const motes = Array.from({ length: 340 }, () => ({
    u: rand(),
    d: rand() + rand() + rand() - 1.5,
    a: rand(),
    v: rand(),
    r: rand() ** 3,
  }));
  function soft(c, x, y, rx, ry, color, a) {
    if (a < 0.002 || rx <= 0 || ry <= 0) return;
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const grad = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    grad.addColorStop(0, color);
    grad.addColorStop(0.16, color + 'a8');
    grad.addColorStop(0.43, color + '4a');
    grad.addColorStop(0.73, color + '11');
    grad.addColorStop(1, color + '00');
    c.fillStyle = grad;
    c.globalAlpha = clamp(a);
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function sun(c, x, y, r, palette, a) {
    soft(c, x, y, r * 2.3, r * 1.9, palette[0], a * 0.64);
    soft(c, x, y, r * 3.6, r * 0.063, palette[1], a * 0.87);
    soft(c, x, y, r * 1.72, r * 0.017, palette[2], a * 0.95);
    soft(c, x, y, r * 0.83, r * 0.66, palette[1], a * 0.68);
    soft(c, x, y, r * 0.28, r * 0.25, palette[2], a);
    soft(c, x, y, r * 0.085, r * 0.088, '#ffffff', a);
  }
  // 每条弧线由薄雾、弧面、细丝和沿轨迹流动的尘粒组成。
  function silk(c, fn, palette, a, phase, spread = 1) {
    if (a < 0.004) return;
    const points = [];
    for (let j = 0; j <= 112; j++) {
      const u = j / 112,
        [x, y] = fn(u);
      points.push({ x, y, u, env: sin(u * PI) ** 0.62 });
    }
    const first = points[0],
      last = points[112];
    const length = Math.hypot(last.x - first.x, last.y - first.y);
    if (length < 2) return;
    const dye = c.createLinearGradient(first.x, first.y, last.x, last.y);
    dye.addColorStop(0, palette[1] + '00');
    dye.addColorStop(0.12, palette[1]);
    dye.addColorStop(0.5, palette[2]);
    dye.addColorStop(0.9, palette[1]);
    dye.addColorStop(1, palette[1] + '00');
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const thin = SL.settings.quality === 'standard';
    for (let j = 0; j < (thin ? 9 : 19); j++) {
      c.beginPath();
      const k = j < 4 ? 0 : ((j - 11) / 8) * spread;
      for (const { x, y, u, env } of points) {
        const wobble = sin(u * 7 - phase * 6 + j * 0.21);
        c.lineTo(
          x + k * env * 11 * wobble,
          y + k * env * (13 + 11 * wobble + 9 * sin(u * 10 + phase * 4)),
        );
      }
      c.strokeStyle = j < 2 ? palette[0] : dye;
      c.lineWidth = j < 4 ? [54, 28, 8, 2.4][j] : 0.65 + 1.1 * (j % 3) * 0.5;
      c.globalAlpha = a * (j < 4 ? [0.051, 0.085, 0.13, 0.48][j] : 0.078 + 0.054 * (j % 3));
      c.stroke();
    }
    c.fillStyle = palette[2];
    for (let n = 0; n < motes.length; n += thin ? 3 : 1) {
      const m = motes[n];
      const u = (m.u + phase * (0.85 + m.v * 0.33)) % 1;
      const [x, y] = fn(u),
        w = sin(u * PI);
      const size = 0.65 + m.r * 2.7;
      c.globalAlpha = clamp(a * (0.19 + m.a * 0.8) * w);
      c.fillRect(x + m.d * 14, y + w * m.d * (29 + 27 * m.r) * spread, size, size);
    }
  }
  function wash(c, w, opacity) {
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = clamp(opacity);
    c.fillStyle = '#010518';
    c.fillRect(-w * 0.55, -310, w * 1.1, 620);
    c.globalCompositeOperation = 'lighter';
  }
  function rays(c, w, amount, p, palette) {
    if (amount < 0.01) return;
    for (const m of motes) {
      const angle = m.u * PI * 2,
        dx = cos(angle) * w * 0.58,
        dy = sin(angle) * 360;
      const d = (m.a + p * (0.86 + m.v * 0.53)) % 1;
      const tail = d * (0.97 - 0.26 * m.r);
      c.beginPath();
      c.moveTo(dx * tail, dy * tail);
      c.lineTo(dx * d, dy * d);
      c.strokeStyle = palette[m.r > 0.84 ? 2 : 1];
      c.globalAlpha = amount * (0.05 + 0.5 * m.r) * sin(PI * d);
      c.lineWidth = 0.49 + m.r * 1.7;
      c.stroke();
    }
  }
  function drawRoll(c, f, w, t, stopTime, shape, view) {
    const start = ease(t, 0, 0.85),
      stop = ease(stopTime, 0, 0.37);
    const on = start * (1 - ease(stopTime, 0.04, 0.43));
    const strike = sin(PI * ease(t, 0, 1.16)) * (1 - stop),
      lock = sin(PI * ease(stopTime, 0.03, 0.45));
    if (!on && !strike && !lock) return;
    wash(c, w, 0.38 * on);
    if (shape?.kind === 'sphere') {
      drawOrbit(c, f, shape, view, t, on);
    } else if (shape?.kind === 'helix') {
      for (const sign of [1, -1]) {
        const path = (u) => {
          const angle = u * shape.turns * 2 * PI + shape.angle;
          const k =
            ((600 / view.height) * view.focal) /
            (view.focal - sign * shape.helixRadius * sin(angle));
          return [(u - 0.5) * shape.length * k, sign * shape.helixRadius * cos(angle) * k];
        };
        silk(c, path, gold, on * 0.68, t * 0.36, 0.76);
        const pos = (t * 0.34 + (sign < 0 ? 0.5 : 0)) % 1;
        const [x, y] = path(pos);
        sun(f, x, y, 116, gold, 0.66 * on * sin(PI * pos));
      }
    } else {
      // 文字、巨幕把光留在边缘和头像后面。
      const pulse = (t * 0.52) % 1;
      const width =
        shape?.kind === 'text' ? min(0.45 * w, (shape.halfWidth * 600) / view.height) : 0.47 * w;
      for (const side of [-1, 1]) {
        const x = side * mix(0.54 * w, 0, pulse);
        soft(c, x, 0, 158, 352, gold[1], 0.42 * on * sin(PI * pulse));
        sun(c, x, 0, 115, gold, 0.51 * on * sin(PI * pulse));
        sun(f, side * mix(0.53 * w, width, pulse), 0, 88, gold, 0.55 * on * sin(PI * pulse));
      }
    }
    const fly = ease(t, 0, 1.12);
    rays(c, w, strike * 0.82, fly, blue);
    for (const side of [-1, 1]) {
      const sx = side * 0.55 * w * (1 - fly);
      sun(f, sx, 0, 162, blue, strike * 0.89);
      if (stop > 0) {
        const x = side * 0.54 * w * (1 - stop);
        silk(
          c,
          (u) => [mix(x, side * w * 0.59, u), side * 94 * sin(u * PI) * (1 - stop)],
          gold,
          lock,
          stop,
        );
        sun(f, x, 0, 164, gold, lock * 0.57);
      }
    }
    sun(f, 0, 0, w * 0.124, gold, lock * 0.68);
  }
  function drawOrbit(c, f, sphere, view, t, on) {
    const r = (sphere.radius * 600) / view.height;
    const orbRadius = r * (1.055 + 0.024 * sin(t * 4));
    soft(c, 0, 0, orbRadius * 1.66, orbRadius * 1.66, blue[1], 0.67 * on);
    const corona = c.createRadialGradient(0, 0, r * 0.83, 0, 0, r * 1.32);
    corona.addColorStop(0, '#327aff00');
    corona.addColorStop(0.32, '#5ddaff8a');
    corona.addColorStop(0.37, '#ffffe7ed');
    corona.addColorStop(0.5, '#ffbc5245');
    corona.addColorStop(1, '#ffad3600');
    c.fillStyle = corona;
    c.globalAlpha = 0.9 * on;
    c.fillRect(-r * 1.4, -r * 1.4, 2.8 * r, 2.8 * r);
    const k = 600 / view.height;
    const ellipse = (a) => {
      const dx = cos(a) * sphere.ringRadius,
        vz = sin(a) * sphere.ringRadius;
      const q = (k * view.focal) / (view.focal - vz * cos(sphere.ringTilt));
      return [q * dx, q * vz * sin(sphere.ringTilt)];
    };
    if (sphere.ringCount)
      for (const sign of [1, -1]) {
        const phase = 1.43 * t + sign * PI * 0.5;
        const arc = (u) => ellipse(phase + (u - 1) * 2.35);
        silk(c, arc, gold, on * 0.93, t * 0.53, 0.93);
        const [x, y] = arc(1);
        sun(f, x, y, 137, gold, 0.85 * on);
      }
  }
  function lights(behind, above, engine, trip, rollTime, stopTime) {
    const view = engine.view,
      w = (600 * view.width) / view.height;
    const camera = engine.camera,
      scale = 600 / view.height;
    const c = behind.getContext('2d'),
      f = above.getContext('2d');
    for (const layer of [c, f]) {
      const el = layer.canvas;
      layer.setTransform(1, 0, 0, 1, 0, 0);
      layer.clearRect(0, 0, el.width, el.height);
      layer.setTransform(el.width / w, 0, 0, el.height / 600, el.width / 2, el.height / 2);
      layer.translate(camera.x * scale, camera.y * scale + 600 * engine.stageOffsetY);
      layer.scale(camera.zoom * engine.stageScale, camera.zoom * engine.stageScale);
      layer.globalCompositeOperation = 'lighter';
    }
    if (rollTime !== null)
      return drawRoll(c, f, w, rollTime, stopTime, engine.transition?.to || engine.current, view);
    const { t, T } = trip;
    const from = (p, a, b) => ease(p, a, b),
      pulse = (p, a, b, d) => from(p, a, b) * (1 - from(p, b, d));
    if (t >= T.form && t < T.arrive) {
      const p = (t - T.form) / (T.arrive - T.form),
        a = pulse(p, 0.02, 0.38, 0.91);
      wash(c, w, 0.34 * a);
      for (const sign of [-1, 1]) {
        const path = (u) => {
          const [x, y] = whirl(u, p, sign);
          return [x * w, y * 600];
        };
        silk(c, path, blue, a, p, 1.72);
        const head = clamp(1.2 - p * 1.67),
          [x, y] = path(head);
        sun(f, x, y, 111, blue, a * 0.83);
      }
      const hit = pulse(p, 0.48, 0.68, 0.98);
      sun(c, 0, 0, w * 0.166, blue, hit * 0.93);
      rays(c, w, hit, ease(p, 0.54, 0.99), blue);
      sun(f, 0, 0, 142, blue, hit * 0.75);
      const radius = clamp((p - 0.62) * 3.2);
      if (radius > 0) {
        c.strokeStyle = blue[2];
        c.globalAlpha = 0.57 * sin(radius * PI);
        c.lineWidth = 2.2;
        c.beginPath();
        c.ellipse(0, 0, w * 0.54 * radius, 390 * radius, 0, 0, PI * 2);
        c.stroke();
      }
    } else if (t >= T.helix && t < T.helix + 2.6) {
      const p = (t - T.helix) / 2.6,
        collapse = pulse(p, 0, 0.285, 0.55),
        hit = pulse(p, 0.22, 0.39, 0.71);
      const h = trip.helix;
      wash(c, w, 0.38 * sin(PI * p));
      for (const sign of [-1, 1]) {
        const k = 1 - 0.89 * ease(p, 0.03, 0.42);
        silk(
          c,
          (u) => [
            w * k * 0.48 * cos(u * PI) * sign,
            sign * k * (180 * sin(u * PI) + 125 * cos(u * PI) * sin(p * 7)),
          ],
          blue,
          collapse,
          p,
        );
      }
      sun(f, 0, 0, w * 0.135, blue, hit * 0.89);
      sun(c, 0, 0, 468, blue, hit);
      const open = ease(p, 0.32, 0.96);
      const amp = ease(p, 0.29, 0.61);
      for (const side of [-1, 1])
        for (const s of [0, 1]) {
          const path = (u) => {
            const x = u * side * 0.511 * open;
            const angle = (x + 0.5) * h.turns * 2 * PI + s * PI + h.angle;
            const k = view.focal / (view.focal - amp * h.helixRadius * sin(angle));
            return [scale * x * h.length * k, scale * amp * h.helixRadius * cos(angle) * k];
          };
          const a = amp * (1 - ease(p, 0.74, 1));
          silk(c, path, blue, a, p, 0.73);
          const [x, y] = path(1);
          sun(f, x, y, 111, blue, a * 0.91);
        }
    } else if (t >= T.wall && t < T.wall + 2.6) {
      const p = (t - T.wall) / 2.6,
        energy = pulse(p, 0.01, 0.39, 0.94),
        fold = pulse(p, 0.03, 0.27, 0.52);
      wash(c, w, 0.44 * energy);
      for (const s of [-1, 1]) {
        const path = (u) => [
          (u - 0.5) * w * (1 - p * 0.94),
          s * 170 * sin(PI * 6 * u + p * 6) * (1 - ease(p, 0.05, 0.47)),
        ];
        silk(c, path, blue, fold, p);
        const q = ease(p, 0.3, 0.93),
          x = s * w * 0.536 * q;
        const turn = pulse(p, 0.31, 0.58, 0.93);
        const arc = (u) => [x - s * (u - 0.5) ** 2 * 255, (u - 0.5) * 811];
        silk(c, arc, gold, turn, p, 0.95);
        soft(f, x, 0, 138, 490, gold[1], turn * 0.32);
        sun(f, x, 0, 149, gold, turn * 0.68);
      }
      sun(c, 0, 0, 420, blue, energy);
    } else if (t >= T.burst && t < T.gather) {
      const p = (t - T.burst) / 2.2,
        energy = pulse(p, 0, 0.42, 0.98);
      wash(c, w, 0.33 * energy);
      rays(c, w, energy, p * 1.62, blue);
      const q = ease(p, 0.22, 0.81);
      for (const side of [-1, 1]) {
        const path = (u) => [
          (u - 0.5) * w * (0.63 + q * 0.55),
          side * (104 + q * 317) - (u - 0.5) ** 2 * 270,
        ];
        silk(c, path, blue, energy, p);
      }
      sun(f, 0, 0, 331, blue, energy * 0.66);
    } else if (t >= T.gather && t < T.done) {
      const p = (t - T.gather) / (T.done - T.gather),
        a = pulse(p, 0.02, 0.428, 0.91);
      wash(c, w, 0.51 * a);
      for (const s of [-1, 1]) {
        const path = (u) => {
          const [x, y] = tide(2 * u - 1, p, s);
          return [w * x, y * 600];
        };
        silk(c, path, gold, a, p * 1.8, 1.84);
        const v = ease(p, 0.49, 0.98),
          x = s * v * trip.text.halfWidth * scale;
        const power = pulse(p, 0.43, 0.64, 1);
        sun(f, x, -12, 124, gold, power * 0.78);
        soft(c, x, 0, 268, 396, gold[1], power * 0.47);
      }
      sun(c, 0, 0, 462, gold, pulse(p, 0.18, 0.516, 0.88));
    } else if (trip.departure && t < 0) {
      const p = clamp(1 + t / trip.departure),
        a = pulse(p, 0.01, 0.46, 1);
      wash(c, w, 0.32 * a);
      const path = (u) => {
        const [x, y] = wind(2 * u - 1, p);
        return [x * w, y * 600];
      };
      silk(c, path, blue, a, p * 1.55, 2);
      const [x, y] = path(ease(p, 0.05, 0.92));
      sun(f, x, y, 155, blue, a);
    }
  }
  // 光效独立分辨率，照片和开奖层保持原有清晰度。停留期间不重绘空画布。
  class StageLights {
    constructor(host, canvas) {
      this.back = document.createElement('canvas');
      this.front = document.createElement('canvas');
      this.back.className = 'stage-lights';
      this.front.className = 'stage-lights front';
      this.layers = [this.back, this.front];
      for (const layer of this.layers) {
        layer.setAttribute('aria-hidden', 'true');
        layer.style.display = 'none';
      }
      host.insertBefore(this.back, canvas);
      host.appendChild(this.front);
      this.visible = false;
      this.state = 'loop';
    }
    setState(state) {
      this.state = state;
      if (state === 'rolling') this.started = performance.now();
      if (state === 'stopping') this.stopped = performance.now();
    }
    update(engine) {
      const trip = engine.journey;
      const t = trip?.t,
        T = trip?.T;
      const rolling = this.state === 'rolling' || this.state === 'stopping';
      const moving =
        trip &&
        ((trip.departure && t < 0) ||
          (t >= T.form && t < T.arrive) ||
          (t >= T.helix && t < T.helix + 2.6) ||
          (t >= T.wall && t < T.wall + 2.6) ||
          (t >= T.burst && t < T.done));
      const visible = !!(SL.settings.stageLights && (rolling || (this.state === 'loop' && moving)));
      if (this.visible !== visible) {
        this.visible = visible;
        for (const layer of this.layers) layer.style.display = visible ? 'block' : 'none';
      }
      if (!visible) return;
      const { width, height } = engine.view;
      const standard = SL.settings.quality === 'standard';
      const scale = min(
        engine.app.renderer.resolution,
        (standard ? 1536 : 2560) / width,
        (standard ? 540 : 960) / height,
      );
      const w = max(1, Math.round(width * scale)),
        h = max(1, Math.round(height * scale));
      if (this.back.width !== w || this.back.height !== h)
        for (const layer of this.layers) {
          layer.width = w;
          layer.height = h;
        }
      const now = performance.now();
      lights(
        this.back,
        this.front,
        engine,
        trip,
        rolling ? (now - this.started) / 1000 : null,
        this.state === 'stopping' ? (now - this.stopped) / 1000 : 0,
      );
    }
    destroy() {
      for (const layer of this.layers) layer.remove();
    }
  }
  SL.StageLights = StageLights;
})();
