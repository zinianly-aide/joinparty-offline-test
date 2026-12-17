/* background */
(function () {
  'use strict';
  const { Container, Sprite, Texture } = PIXI;
  /**
   * 背景：渐变（或自定义背景图）+ 星点 + 放射光线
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
      /** 自定义背景图，铺满画面（等比裁切） */
      this.image = new Sprite(Texture.EMPTY);
      this.image.anchor.set(0.5);
      this.image.visible = false;
      this.imageTexture = null;
      this.root.addChild(this.gradient, this.image, this.starLayer, this.streakLayer);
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
      this.fitImage();
      for (const star of this.stars) {
        star.sprite.position.set(star.x * width, star.y * height);
        star.sprite.scale.set((0.1 + star.base * 0.25) * (height / 1080));
      }
    }
    /** 换背景图，null 恢复默认渐变 */
    setImage(canvas) {
      const old = this.imageTexture;
      this.imageTexture = canvas ? Texture.from(canvas) : null;
      this.image.texture = this.imageTexture || Texture.EMPTY;
      this.image.visible = !!this.imageTexture;
      this.gradient.visible = !this.imageTexture;
      old?.destroy(true);
      this.fitImage();
    }
    /** 背景图压暗：0 原图，0.8 很暗 */
    setDim(dim) {
      const v = Math.round(255 * (1 - Math.min(0.9, Math.max(0, dim))));
      this.image.tint = (v << 16) | (v << 8) | v;
    }
    /** 等比放大铺满，多出的部分裁掉 */
    fitImage() {
      const tex = this.imageTexture;
      if (!tex) return;
      const scale = Math.max(this.width / tex.width, this.height / tex.height);
      this.image.scale.set(scale);
      this.image.position.set(this.width / 2, this.height / 2);
    }
    setStarsVisible(visible) {
      this.starLayer.visible = visible;
      this.streakLayer.visible = visible;
    }
    /** energy：1 为待机速度 */
    update(dt, energy) {
      this.time += dt;
      if (!this.starLayer.visible) return;
      for (const star of this.stars) {
        star.sprite.alpha = star.base * (0.6 + 0.4 * Math.sin(this.time * 1.5 + star.phase));
      }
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
        s.sprite.alpha = Math.min(1, s.dist * 2.5) * 0.25;
      }
    }
    destroy() {
      this.root.destroy({ children: true });
      this.gradientTexture.destroy(true);
      this.imageTexture?.destroy(true);
      this.dotTexture.destroy(true);
      this.streakTexture.destroy(true);
    }
  }

  Object.assign(SL, { Background });
})();
