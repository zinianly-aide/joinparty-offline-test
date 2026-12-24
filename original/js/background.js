/* background */
(function () {
  'use strict';
  const { Container, Sprite, Texture } = PIXI;
  /**
   * 背景：渐变 + 星点；待机时偶尔一颗流星，抽奖时才有放射光线
   */
  const canvasTexture = (w, h, draw) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d'));
    return Texture.from(canvas);
  };
  class Background {
    constructor() {
      this.root = new Container();
      this.starLayer = new Container();
      this.streakLayer = new Container();
      this.streaks = [];
      this.stars = [];
      this.width = 1;
      this.height = 1;
      this.time = 0;
      this.gradientTexture = canvasTexture(512, 512, (ctx) => {
        const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 362);
        g.addColorStop(0, '#0d2a55');
        g.addColorStop(0.5, '#071733');
        g.addColorStop(1, '#02060f');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 512, 512);
      });
      this.dotTexture = canvasTexture(32, 32, (ctx) => {
        const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.3, 'rgba(190,225,255,0.6)');
        g.addColorStop(1, 'rgba(160,210,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 32, 32);
      });
      this.streakTexture = canvasTexture(256, 8, (ctx) => {
        const g = ctx.createLinearGradient(0, 0, 256, 0);
        g.addColorStop(0, 'rgba(120,200,255,0)');
        g.addColorStop(0.75, 'rgba(160,220,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0.95)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 2, 256, 4);
      });
      this.gradient = new Sprite(this.gradientTexture);
      /** 流星：划过时 meteorT 从 0 到 1，平时倒计时 */
      this.meteor = new Sprite(this.streakTexture);
      this.meteor.anchor.set(1, 0.5);
      this.meteor.blendMode = 'add';
      this.meteor.visible = false;
      this.meteorT = -1;
      this.meteorWait = 4;
      this.root.addChild(this.gradient, this.starLayer, this.meteor, this.streakLayer);
      for (let i = 0; i < 360; i++) {
        const sprite = new Sprite(this.dotTexture);
        sprite.anchor.set(0.5);
        this.starLayer.addChild(sprite);
        this.stars.push({
          sprite,
          x: Math.random(),
          y: Math.random(),
          phase: Math.random() * 6.28,
          base: 0.15 + Math.random() * 0.55,
        });
      }
      for (let i = 0; i < 140; i++) {
        const sprite = new Sprite(this.streakTexture);
        sprite.anchor.set(1, 0.5);
        sprite.blendMode = 'add';
        this.streakLayer.addChild(sprite);
        this.streaks.push({
          sprite,
          angle: Math.random() * Math.PI * 2,
          dist: Math.random(),
          speed: 0.05 + Math.random() * 0.12,
          length: 0.3 + Math.random() * 0.7,
        });
      }
    }
    resize(width, height) {
      this.width = width;
      this.height = height;
      this.gradient.width = width;
      this.gradient.height = height;
      for (const star of this.stars) {
        star.sprite.position.set(star.x * width, star.y * height);
        star.sprite.scale.set((0.1 + star.base * 0.25) * (height / 1080));
      }
    }
    /** 有背景图时不画渐变，露出画布后面的图片 */
    setGradientVisible(visible) {
      this.gradient.visible = visible;
    }
    setStarsVisible(visible) {
      this.starLayer.visible = visible;
      this.streakLayer.visible = false;
      if (!visible) this.meteor.visible = false;
    }
    /** energy：1 为待机速度 */
    update(dt, energy) {
      this.time += dt;
      if (!this.starLayer.visible) return;
      for (const star of this.stars) {
        star.sprite.alpha = star.base * (0.6 + 0.4 * Math.sin(this.time * 1.5 + star.phase));
      }
      this.updateMeteor(dt, energy);
      // 放射光线：待机时没有，抽奖加速时出现
      const rush = Math.min(1, Math.max(0, energy - 1));
      this.streakLayer.visible = rush > 0.01;
      if (!this.streakLayer.visible) return;
      const cx = this.width / 2;
      const cy = this.height / 2;
      const reach = Math.hypot(cx, cy);
      // 只加速，亮度和长度不变
      const boost = 0.6 * (1 + Math.max(0, energy - 1) * 0.75);
      for (const s of this.streaks) {
        s.dist += s.speed * dt * boost;
        if (s.dist > 1) {
          s.dist = 0.02;
          s.angle = Math.random() * Math.PI * 2;
        }
        const d = s.dist * s.dist * reach * 1.1;
        s.sprite.position.set(cx + Math.cos(s.angle) * d, cy + Math.sin(s.angle) * d);
        s.sprite.rotation = s.angle;
        const len = (0.04 + s.dist * 0.5 * s.length) * reach * 0.6;
        s.sprite.scale.set(len / 256, (this.height / 1080) * (0.6 + s.dist));
        s.sprite.alpha = Math.min(1, s.dist * 2.5) * 0.25 * rush;
      }
    }
    /** 流星：待机时每隔 9~16 秒从上方斜着划过 */
    updateMeteor(dt, energy) {
      const m = this.meteor;
      if (this.meteorT < 0) {
        if (energy > 1.1) return;
        if ((this.meteorWait -= dt) > 0) return;
        this.meteorWait = 9 + Math.random() * 7;
        this.meteorT = 0;
        const toRight = Math.random() < 0.5;
        const angle = 0.3 + Math.random() * 0.25;
        this.meteorPath = {
          x: this.width * (toRight ? 0.05 + Math.random() * 0.45 : 0.5 + Math.random() * 0.45),
          y: this.height * (0.02 + Math.random() * 0.2),
          dx: Math.cos(angle) * (toRight ? 1 : -1),
          dy: Math.sin(angle),
          seconds: 0.9 + Math.random() * 0.4,
        };
      }
      const path = this.meteorPath;
      this.meteorT += dt / path.seconds;
      const t = this.meteorT;
      if (t >= 1) {
        this.meteorT = -1;
        m.visible = false;
        return;
      }
      m.visible = true;
      const go = this.height * 0.95 * t;
      m.position.set(path.x + path.dx * go, path.y + path.dy * go);
      m.rotation = Math.atan2(path.dy, path.dx);
      const fade = Math.sin(Math.PI * t);
      m.scale.set((this.height * 0.42 * (0.3 + 0.7 * fade)) / 256, (this.height / 1080) * 1.3);
      m.alpha = fade;
    }
    /** 镜头漂移时星点跟着移动，比照片慢，显得更远 */
    setShift(x, y) {
      this.starLayer.position.set(x, y);
    }
    destroy() {
      this.root.destroy({ children: true });
      this.gradientTexture.destroy(true);
      this.dotTexture.destroy(true);
      this.streakTexture.destroy(true);
    }
  }

  Object.assign(SL, { Background });
})();
