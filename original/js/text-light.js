/* text-light */
(function () {
  'use strict';
  const { Container, Sprite, Texture } = PIXI;
  const { riverAt } = SL;
  /**
   * 汇聚成字时，跟着照片一起流动的星尘。
   */
  const DUST = 320;
  class TextLight {
    constructor() {
      /** 放在照片后面 */
      this.back = new Container();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d');
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(215,235,255,0.55)');
      g.addColorStop(1, 'rgba(150,200,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      this.texture = Texture.from(canvas);
      this.dust = [];
      for (let n = 0; n < DUST; n++) {
        this.dust.push({
          sprite: this.add(this.back, n % 4 === 0 ? 0xe6b8ff : n % 3 === 0 ? 0xffffff : 0x9fd0ff),
          seed: Math.random(),
          delay: Math.random(),
          pick: Math.random(),
          size: 0.35 + Math.random() ** 3,
        });
      }
    }
    add(layer, tint) {
      const sprite = new Sprite(this.texture);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      sprite.tint = tint;
      sprite.visible = false;
      layer.addChild(sprite);
      return sprite;
    }
    /**
     * text：当前或正要变成的文字图案，没有时为 null
     * progress：汇聚进度 0~1；已经成字时为 1
     */
    update(text, progress, view, stageScale, offsetY, camera) {
      const scale = stageScale * camera.zoom;
      if (text) this.text = text;
      const { width, height } = view;
      const unit = height / 1080;
      for (let n = 0; n < DUST; n++) {
        const d = this.dust[n];
        const s = d.sprite;
        s.visible = false;
        if (!this.text) continue;
        const idx = Math.floor(d.pick * this.text.count);
        const tx = this.text.text.points[idx * 2];
        const ty = this.text.text.points[idx * 2 + 1] - this.text.lift;
        let x = 0;
        let y = 0;
        let alpha = 0;
        let size = 0;
        if (text && progress < 1) {
          // 跟着照片从银河深处流过来，到字边上熄灭
          const q = (progress - 0.1 - d.delay * 0.42) / 0.46;
          if (q <= 0 || q >= 1) continue;
          const p = riverAt(q, d.seed, tx, ty, width, height, 1.7);
          x = p.x;
          y = p.y;
          alpha = Math.sin(Math.PI * q) * 0.9;
          size = d.size * (16 + 34 * p.k) * unit;
        } else continue;
        s.visible = true;
        s.position.set(
          width / 2 + camera.x + x * scale,
          height * (0.5 + offsetY) + camera.y + y * scale,
        );
        s.scale.set((size * scale) / 64);
        s.alpha = Math.min(1, alpha);
      }
    }
    destroy() {
      this.texture.destroy(true);
    }
  }

  Object.assign(SL, { TextLight });
})();
