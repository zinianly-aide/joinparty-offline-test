/* StageEngine */
(function () {
  'use strict';
  const { Application, BlurFilter, Container, Graphics, Matrix, Sprite } = PIXI;
  const { AdvancedBloomFilter } = PIXI.filters;
  const { effective, settings } = SL;
  const { AvatarAtlas, CELL, PHOTO_RATIO, SQUARE_RATIO } = SL;
  const { Background } = SL;
  const {
    BackdropFormation,
    GiantFormation,
    HelixFormation,
    SphereFormation,
    TextFormation,
    sampleTextPoints,
  } = SL;
  const { EASE, appearFrom, sortKeyOf, staggerOrder, transitionPlacement, vanishTo } = SL;
  /**
   * 照片舞台引擎。
   *
   * 所有图案共用一个精灵池，切换时照片从旧位置过渡到新位置；
   * 打断过渡时以当前画面为起点。
   */
  const POOL_SIZE = 2600;
  const MAX_GIANT = 2400;
  const TEXTURE_CIRCLE = CELL * PHOTO_RATIO;
  const TEXTURE_SQUARE = CELL * SQUARE_RATIO;
  /** 最近一帧的世界坐标，每个精灵 9 个数 */
  const STRIDE = 9;
  /** 背面头像颜色 */
  const BACK_TINT = 0x7f8fbf;
  /** 待机时翻面一次的时长（秒） */
  const IDLE_FLIP_SECONDS = 0.5;
  /** 抽奖中翻面一次的时长（秒） */
  const ROLL_FLIP_SECONDS = 0.24;
  /** 平均停顿 = 最长停顿 × 0.625（停顿在 0.25~1 倍间随机） */
  const MEAN_GAP = 0.625;
  /** 「每张平均几秒换一次」换算成翻完后的最长停顿 */
  const gapFor = (interval, flipSeconds) =>
    Math.max(0.05, Math.max(flipSeconds + 0.05, interval) - flipSeconds) / MEAN_GAP;
  /** 文字最大高度（占屏高）：0 为自动，普通屏 0.36，越宽越高 */
  const textHeightRatio = (view) => {
    const set = Number(settings.textHeight) || 0;
    if (set > 0) return Math.min(0.9, Math.max(0.2, set));
    const aspect = view.width / view.height;
    return Math.min(0.62, 0.36 + Math.max(0, aspect - 16 / 9) * 0.075);
  };
  const newPlacement = () => ({
    x: 0,
    y: 0,
    z: 0,
    nx: 0,
    ny: 0,
    nz: 1,
    size: 0,
    a: 0,
    shape: 0,
  });
  /** 快照，打断过渡时作为起点 */
  class SnapshotFormation {
    constructor(kind, data) {
      this.data = data;
      this.kind = kind;
      this.count = data.length / STRIDE;
    }
    update() {}
    place(i, out) {
      const o = i * STRIDE;
      const d = this.data;
      out.x = d[o];
      out.y = d[o + 1];
      out.z = d[o + 2];
      out.nx = d[o + 3];
      out.ny = d[o + 4];
      out.nz = d[o + 5];
      out.size = d[o + 6];
      out.a = d[o + 7];
      out.shape = d[o + 8];
    }
  }
  class StageEngine {
    constructor() {
      this.app = new Application();
      this.world = new Container();
      this.photoLayer = new Container();
      /** DNA 碱基对连线 */
      this.rungLayer = new Graphics();
      this.rungAlpha = 0;
      this.idxX = new Float32Array(POOL_SIZE);
      this.idxY = new Float32Array(POOL_SIZE);
      this.idxA = new Float32Array(POOL_SIZE);
      this.matrix = new Matrix();
      /** 卡片形状：1 方形，0 圆形 */
      this.spriteShape = new Uint8Array(POOL_SIZE);
      this.backLayer = new Container();
      this.frontLayer = new Container();
      this.sprites = [];
      this.cell = new Int32Array(POOL_SIZE).fill(-1);
      /** 在当前图案中的序号，-1 表示不在 */
      this.curIdx = new Int32Array(POOL_SIZE).fill(-1);
      this.fromIdx = new Int32Array(POOL_SIZE).fill(-1);
      this.toIdx = new Int32Array(POOL_SIZE).fill(-1);
      this.delay = new Float32Array(POOL_SIZE);
      this.seed = new Float32Array(POOL_SIZE);
      this.inBack = new Uint8Array(POOL_SIZE);
      /** 翻面进度，<0 表示未翻 */
      this.flipT = new Float32Array(POOL_SIZE).fill(-1);
      this.flipCell = new Int32Array(POOL_SIZE).fill(-1);
      /** 最近一帧的世界坐标 */
      this.last = new Float32Array(POOL_SIZE * STRIDE);
      this.current = null;
      this.transition = null;
      this.view = { width: 1920, height: 1080, focal: 2500 };
      this.energy = 1;
      this.energyTarget = 1;
      this.rotateTimer = 0;
      /** 抽奖滚动强度 0~1 */
      this.roll = 0;
      /** 揭晓时冻结 */
      this.frozen = false;
      /** 扫光状态 */
      /** 翻面速度（每秒进度） */
      this.flipRate = new Float32Array(POOL_SIZE).fill(1 / IDLE_FLIP_SECONDS);
      /** 头像已中奖，尽快换掉 */
      this.stale = new Uint8Array(POOL_SIZE);
      /** 是否计入「画面上看得见的头像」 */
      this.counted = new Uint8Array(POOL_SIZE);
      this.stageScale = 1;
      this.stageOffsetY = 0;
      /** 抽奖中下一次翻面的倒计时（秒） */
      this.nextFlip = new Float32Array(POOL_SIZE);
      /** 文字翻牌节奏：'' 未开始，'idle' 待机，'roll' 抽奖中 */
      this.textFlipMode = '';
      this.fpsValue = 60;
      this.bloom = null;
      this.blur = null;
      this.relayoutTimer = 0;
      this.resizeObserver = null;
      this.destroyed = false;
      this.tmpA = newPlacement();
      this.tmpB = newPlacement();
      this.tmpOut = newPlacement();
    }
    /** 是否正在图案过渡中 */
    /** 头像加载进度 */
    get loading() {
      return this.atlas
        ? { progress: this.atlas.loadProgress, ready: this.atlas.warm }
        : { progress: 0, ready: false };
    }
    get transitioning() {
      return this.transition !== null;
    }
    async init(host) {
      this.host = host;
      await this.app.init({
        resizeTo: host,
        background: '#02060f',
        antialias: true,
        autoDensity: true,
        resolution: Math.min(2, (window.devicePixelRatio || 1) * settings.renderScale),
        powerPreference: 'high-performance',
      });
      if (this.destroyed) return;
      host.appendChild(this.app.canvas);
      this.atlas = new AvatarAtlas(effective.atlasCount());
      this.atlas.setRingColor(settings.ringColor);
      this.background = new Background();
      this.background.setImage(this.backgroundCanvas || null);
      this.background.setDim(settings.backgroundDim);
      this.backLayer.sortableChildren = true;
      this.frontLayer.sortableChildren = true;
      this.photoLayer.addChild(this.rungLayer, this.backLayer, this.frontLayer);
      this.world.addChild(this.background.root, this.photoLayer);
      this.app.stage.addChild(this.world);
      for (let i = 0; i < POOL_SIZE; i++) {
        const sprite = new Sprite(this.atlas.circle[0]);
        sprite.anchor.set(0.5);
        sprite.visible = false;
        this.frontLayer.addChild(sprite);
        this.sprites.push(sprite);
        this.seed[i] = Math.random();
      }
      this.updateViewport();
      this.applyEffects();
      this.app.ticker.add((ticker) => this.tick(Math.min(0.05, ticker.deltaMS / 1000)));
      // resizeTo 只跟窗口大小走；面板里改画布比例时窗口没变，要自己让画布跟上，否则图案会被裁切
      this.resizeObserver = new ResizeObserver(() => {
        if (this.destroyed) return;
        this.app.resize();
        this.updateViewport();
        this.scheduleRelayout();
      });
      this.resizeObserver.observe(host);
    }
    get fps() {
      return Math.round(this.fpsValue);
    }
    get formation() {
      return this.transition ? this.transition.to.kind : (this.current?.kind ?? null);
    }
    setPeople(list) {
      if (!this.atlas) return;
      this.atlas.setPeople(list);
      // 换名单后重新分配
      for (let i = 0; i < POOL_SIZE; i++) this.setCell(i, -1);
    }
    /**
     * 已中奖的人不再上墙：画面上的这些照片尽快翻成别人。
     * keys 为空集合时恢复所有人。
     */
    setExcluded(keys) {
      if (!this.atlas) return;
      this.atlas.setExcluded(keys);
      for (let i = 0; i < POOL_SIZE; i++) {
        const person = this.cell[i] >= 0 ? this.atlas.cellPerson[this.cell[i]] : null;
        this.stale[i] = person && keys.has(person.key) ? 1 : 0;
      }
    }
    /** 取消进行中的翻面 */
    clearFlip(i) {
      if (this.flipCell[i] >= 0) {
        this.atlas.reserve(this.flipCell[i], -1);
        this.atlas.release(this.flipCell[i]);
      }
      this.flipCell[i] = -1;
      this.flipT[i] = -1;
    }
    /** 重新分配所有照片 */
    reshuffle() {
      if (!this.atlas) return;
      for (let i = 0; i < POOL_SIZE; i++) {
        this.clearFlip(i);
        this.stale[i] = 0;
        if (this.cell[i] >= 0) {
          this.setCell(i, -1);
          this.ensureCell(i);
        }
      }
    }
    /** 冻结照片，只保留转动 */
    setFrozen(frozen) {
      this.frozen = frozen;
      this.textFlipMode = '';
      if (frozen) {
        for (let i = 0; i < POOL_SIZE; i++) {
          const next = this.flipT[i] >= 0 ? this.flipCell[i] : -1;
          this.clearFlip(i);
          if (next >= 0) this.setCell(i, next);
        }
      }
    }
    /** 设置速度倍数（1 为待机） */
    setEnergy(target) {
      this.energyTarget = Math.max(0.1, target);
    }
    /** 画面设置变化 */
    applyEffects() {
      if (!this.atlas) return;
      this.atlas.setRingColor(settings.ringColor);
      const resolution = Math.min(2, (window.devicePixelRatio || 1) * settings.renderScale);
      if (this.app.renderer.resolution !== resolution) {
        // 需要调用 renderer.resize 才会更新投影
        this.app.renderer.resize(this.app.screen.width, this.app.screen.height, resolution);
      }
      const filters = [];
      if (effective.bloom()) {
        this.bloom ??
          (this.bloom = new AdvancedBloomFilter({
            threshold: 0.72,
            bloomScale: 0.6,
            brightness: 1,
            blur: 6,
            quality: 5,
          }));
        filters.push(this.bloom);
      }
      this.world.filters = filters.length ? filters : null;
      if (effective.depthBlur()) {
        this.blur ?? (this.blur = new BlurFilter({ strength: 3, quality: 3 }));
        this.backLayer.filters = [this.blur];
      } else {
        this.backLayer.filters = null;
      }
      this.background?.setStarsVisible(settings.starfield);
      this.background?.setDim(settings.backgroundDim);
    }
    /** 自定义背景图（canvas），null 用默认背景 */
    setBackgroundImage(canvas) {
      this.backgroundCanvas = canvas;
      this.background?.setImage(canvas);
    }
    /** 布局参数变化，重建当前图案 */
    scheduleRelayout() {
      clearTimeout(this.relayoutTimer);
      this.relayoutTimer = window.setTimeout(() => {
        this.updateViewport();
        const kind = this.formation;
        if (kind) this.show(kind, { type: 'morph', duration: 0.9, stagger: 0.2, easing: 'smooth' });
      }, 180);
    }
    /** 切到某个图案 */
    show(kind, spec) {
      const next = this.build(kind);
      if (!next) return;
      this.goto(next, spec);
      this.onFormation?.(kind);
    }
    destroy() {
      this.destroyed = true;
      clearTimeout(this.relayoutTimer);
      this.resizeObserver?.disconnect();
      this.atlas?.destroy();
      this.background?.destroy();
      try {
        this.app.destroy(true, { children: true });
      } catch {
        // init 未完成时 destroy 可能报错
      }
    }
    // ---------- 构建图案 ----------
    updateViewport() {
      const width = Math.max(1, this.app.screen.width);
      const height = Math.max(1, this.app.screen.height);
      // 超宽屏拉远镜头：透视和 16:9 一致，巨幕两侧不会放大出屏
      const wide = Math.max(1, width / height / (16 / 9));
      this.view = { width, height, focal: height * (2500 / 1080) * wide };
      this.background?.resize(width, height);
    }
    build(kind) {
      const view = this.view;
      switch (kind) {
        case 'sphere':
          return new SphereFormation(
            view,
            effective.sphereCount(),
            settings.sphereSize,
            () => settings.sphereSpeed,
            0,
            settings.sphereRing,
          );
        case 'helix':
          return new HelixFormation(
            view,
            effective.sphereCount(),
            () => settings.sphereSpeed * settings.helixSpeedRatio,
          );
        case 'giant':
          return new GiantFormation(
            view,
            effective.giantRows(),
            settings.giantCardSize,
            MAX_GIANT,
            () => settings.giantSpeed,
          );
        case 'backdrop':
          return new BackdropFormation(view, Math.min(500, effective.sphereCount()), () =>
            Number(settings.sphereSpeed),
          );
        case 'text': {
          const points = sampleTextPoints(
            settings.shapeText || ' ',
            effective.textRows(),
            effective.textMax(),
            view.width * Math.min(1, Math.max(0.3, settings.textWidth)),
            view.height * textHeightRatio(view),
          );
          if (!points)
            return new SphereFormation(
              view,
              effective.sphereCount(),
              settings.sphereSize,
              () => settings.sphereSpeed,
            );
          return new TextFormation(view, points, () => settings.motionSpeed);
        }
      }
    }
    /** 以当前画面为起点，过渡到新图案 */
    goto(next, spec) {
      let from = this.current;
      const fromIndex = new Int32Array(POOL_SIZE).fill(-1);
      if (this.transition) {
        // 打断时从最后一帧开始
        from = new SnapshotFormation(this.transition.to.kind, this.last.slice());
        for (let i = 0; i < POOL_SIZE; i++) {
          fromIndex[i] = this.toIdx[i] >= 0 && this.sprites[i].visible ? i : -1;
        }
      } else {
        for (let i = 0; i < POOL_SIZE; i++) fromIndex[i] = this.curIdx[i];
      }
      this.transition = null;
      const type = spec.type;
      const fromList = [];
      if (from) {
        for (let i = 0; i < POOL_SIZE; i++) {
          if (fromIndex[i] < 0) continue;
          const p = newPlacement();
          from.place(fromIndex[i], p);
          fromList.push({ sprite: i, key: sortKeyOf(type, p, this.seed[i]), p });
        }
      }
      const toList = [];
      for (let j = 0; j < next.count && j < POOL_SIZE; j++) {
        const p = newPlacement();
        next.place(j, p);
        toList.push({ index: j, key: sortKeyOf(type, p, Math.random()), p });
      }
      fromList.sort((a, b) => a.key - b.key);
      toList.sort((a, b) => a.key - b.key);
      this.fromIdx.fill(-1);
      this.toIdx.fill(-1);
      const nA = fromList.length;
      const nB = toList.length;
      const pairs = [];
      const used = new Uint8Array(POOL_SIZE);
      if (nA >= nB) {
        const taken = new Uint8Array(nA);
        for (let r = 0; r < nB; r++) {
          const aRank = Math.min(nA - 1, Math.floor(((r + 0.5) * nA) / nB));
          taken[aRank] = 1;
          const a = fromList[aRank];
          this.fromIdx[a.sprite] = fromIndex[a.sprite];
          this.toIdx[a.sprite] = toList[r].index;
          used[a.sprite] = 1;
          pairs.push({ sprite: a.sprite, from: a.p, to: toList[r].p });
        }
        for (let r = 0; r < nA; r++) {
          if (taken[r]) continue;
          const a = fromList[r];
          this.fromIdx[a.sprite] = fromIndex[a.sprite];
          used[a.sprite] = 1;
          pairs.push({ sprite: a.sprite, from: a.p, to: null });
        }
      } else {
        const taken = new Uint8Array(nB);
        for (let r = 0; r < nA; r++) {
          const bRank = Math.min(nB - 1, Math.floor(((r + 0.5) * nB) / nA));
          taken[bRank] = 1;
          const a = fromList[r];
          this.fromIdx[a.sprite] = fromIndex[a.sprite];
          this.toIdx[a.sprite] = toList[bRank].index;
          used[a.sprite] = 1;
          pairs.push({ sprite: a.sprite, from: a.p, to: toList[bRank].p });
        }
        let free = 0;
        for (let r = 0; r < nB; r++) {
          if (taken[r]) continue;
          while (free < POOL_SIZE && used[free]) free++;
          if (free >= POOL_SIZE) break;
          used[free] = 1;
          this.toIdx[free] = toList[r].index;
          pairs.push({ sprite: free, from: null, to: toList[r].p });
        }
      }
      // 隐藏未使用的精灵
      for (let i = 0; i < POOL_SIZE; i++) {
        if (!used[i]) {
          this.curIdx[i] = -1;
          this.hideSprite(i);
        }
      }
      const duration = Math.max(0.05, spec.duration);
      const stagger = Math.min(0.9, Math.max(0, spec.stagger));
      const extent = Math.max(this.view.width, this.view.height) * 0.5;
      for (const pair of pairs) {
        const a = pair.from || pair.to;
        const b = pair.to || pair.from;
        const order = staggerOrder(type, a, b, this.seed[pair.sprite], extent);
        this.delay[pair.sprite] = order * stagger * duration;
      }
      this.transition = {
        spec,
        from: from || next,
        to: next,
        t: 0,
        span: duration * (1 - stagger),
      };
    }
    finishTransition() {
      const tr = this.transition;
      if (!tr) return;
      for (let i = 0; i < POOL_SIZE; i++) {
        if (this.toIdx[i] >= 0) {
          this.curIdx[i] = this.toIdx[i];
        } else {
          this.curIdx[i] = -1;
          if (this.fromIdx[i] >= 0) this.hideSprite(i);
        }
      }
      this.fromIdx.fill(-1);
      this.toIdx.fill(-1);
      this.current = tr.to;
      this.transition = null;
    }
    // ---------- 每帧 ----------
    tick(dt) {
      if (!this.atlas) return;
      // 整体缩放和上下位置，每帧读一次
      this.stageScale = Math.min(1.4, Math.max(0.6, Number(settings.stageScale) || 1));
      this.stageOffsetY = Math.min(0.3, Math.max(-0.3, Number(settings.stageOffsetY) || 0));
      this.fpsValue += (1 / Math.max(0.001, dt) - this.fpsValue) * 0.05;
      // 约 0.5 秒达到目标速度
      this.energy += (this.energyTarget - this.energy) * Math.min(1, dt * 6);
      const speedMul = this.energy;
      this.roll = Math.min(
        1,
        Math.max(0, (this.energy - 1) / Math.max(0.5, settings.rollBoost - 1)),
      );
      const roll = this.roll;
      this.background.update(dt, this.energy);
      const tr = this.transition;
      if (tr) {
        tr.t += dt;
        tr.from.update(dt, speedMul, roll);
        tr.to.update(dt, speedMul, roll);
        const ease = EASE[tr.spec.easing] || EASE.smooth;
        const span = Math.max(0.01, tr.span);
        const out = this.tmpOut;
        for (let i = 0; i < POOL_SIZE; i++) {
          const f = this.fromIdx[i];
          const g = this.toIdx[i];
          if (f < 0 && g < 0) continue;
          this.ensureCell(i);
          const p = Math.min(1, Math.max(0, (tr.t - this.delay[i]) / span));
          const e = ease(p);
          const a = this.tmpA;
          const b = this.tmpB;
          if (g >= 0) tr.to.place(g, b);
          if (f >= 0) tr.from.place(f, a);
          if (f < 0) appearFrom(b, this.view.height, a);
          if (g < 0) vanishTo(a, this.view.height, b);
          if (p >= 1) {
            out.x = b.x;
            out.y = b.y;
            out.z = b.z;
            out.nx = b.nx;
            out.ny = b.ny;
            out.nz = b.nz;
            out.size = b.size;
            out.a = b.a;
            out.shape = b.shape;
          } else {
            transitionPlacement(
              tr.spec.type,
              a,
              b,
              e,
              this.seed[i],
              this.view.height,
              this.view.focal,
              out,
            );
          }
          this.apply(i, out, dt);
        }
        if (tr.t >= tr.span + tr.spec.duration * Math.min(0.9, tr.spec.stagger) + 0.02) {
          this.finishTransition();
        }
        this.drawRungs(null, dt);
      } else if (this.current) {
        const cur = this.current;
        cur.update(dt, speedMul, roll);
        const out = this.tmpOut;
        for (let i = 0; i < POOL_SIZE; i++) {
          const idx = this.curIdx[i];
          if (idx < 0) continue;
          this.ensureCell(i);
          cur.place(idx, out);
          this.apply(i, out, dt);
          if (idx < POOL_SIZE) {
            const sprite = this.sprites[i];
            this.idxX[idx] = sprite.x;
            this.idxY[idx] = sprite.y;
            this.idxA[idx] = sprite.visible ? out.a : 0;
          }
        }
        this.drawRungs(cur, dt);
        this.swapHidden(cur);
        this.swapByTimer(cur, dt);
      }
      this.rotateTimer -= dt;
      if (this.rotateTimer <= 0) {
        this.rotateTimer = 0.25;
        this.atlas.rotate(3);
      }
    }
    /** 给未分配的精灵分配头像 */
    ensureCell(i) {
      if (this.cell[i] >= 0 || !this.atlas.warm) return;
      const c = this.atlas.randomCell();
      if (c >= 0) this.setCell(i, c);
    }
    /** 看得见的照片才计入同屏去重 */
    setCounted(i, on) {
      const flag = on ? 1 : 0;
      if (this.counted[i] === flag) return;
      // 刚转到正面：这张头像画面上已经有了，在第一次显示前换成没上屏的
      if (on && this.flipT[i] < 0 && this.atlas.shownElsewhere(this.cell[i])) {
        const c = this.atlas.randomCell(true);
        if (c >= 0) this.setCell(i, c);
      }
      this.counted[i] = flag;
      this.atlas.reserve(this.cell[i], on ? 1 : -1);
    }
    setCell(i, c) {
      const old = this.cell[i];
      if (old === c) return;
      if (this.counted[i]) {
        this.atlas.reserve(old, -1);
        // 没有照片就不计；下次显示时重新检查是否重复
        if (c < 0) this.counted[i] = 0;
        else this.atlas.reserve(c, 1);
      }
      this.atlas.release(old);
      this.cell[i] = c;
      if (c >= 0) {
        this.atlas.retain(c);
        this.sprites[i].texture = (this.spriteShape[i] ? this.atlas.square : this.atlas.circle)[c];
      }
    }
    /** DNA 连线，切换时淡出 */
    drawRungs(cur, dt) {
      const helix = cur instanceof HelixFormation ? cur : null;
      const target = helix ? 1 : 0;
      this.rungAlpha += (target - this.rungAlpha) * Math.min(1, dt * (target ? 1.5 : 8));
      this.rungLayer.clear();
      if (!helix || this.rungAlpha < 0.02) return;
      const width = Math.max(1, (2 * this.view.height) / 1080);
      for (let k = 0; k < helix.perStrand; k++) {
        const a = k * 2;
        const b = a + 1;
        const alpha = this.rungAlpha * Math.min(this.idxA[a], this.idxA[b]) * 0.4;
        if (alpha < 0.02) continue;
        this.rungLayer
          .moveTo(this.idxX[a], this.idxY[a])
          .lineTo(this.idxX[b], this.idxY[b])
          .stroke({ width, color: 0x7fe9ff, alpha });
      }
    }
    hideSprite(i) {
      this.sprites[i].visible = false;
      this.setCounted(i, false);
      this.setCell(i, -1);
      this.clearFlip(i);
      this.stale[i] = 0;
      this.last[i * STRIDE + 7] = 0;
    }
    /** 背面的照片换人 */
    swapHidden(cur) {
      if (!cur.hidden || this.frozen || cur.kind === 'backdrop') return;
      const tries = 6 + Math.round(this.roll * 24);
      for (let n = 0; n < tries; n++) {
        const i = Math.floor(Math.random() * POOL_SIZE);
        const idx = this.curIdx[i];
        if (idx < 0 || this.flipT[i] >= 0 || !cur.hidden(idx)) continue;
        // 「背面」但其实看得见的（如 DNA 背景星云）也要避开画面上已有的头像
        const c = this.atlas.randomCell(this.counted[i] === 1);
        if (c >= 0) {
          this.setCell(i, c);
          this.stale[i] = 0;
        }
      }
    }
    /**
     * 换照片：只有文字图案的照片错开连续翻面换人，
     * 待机按「文字待机间隔」，抽奖中按「抽奖中间隔」。
     * 球 / DNA / 巨幕不按时翻，只有转到背面的照片由 swapHidden 换人。
     */
    swapByTimer(cur, dt) {
      if (this.frozen || !(cur instanceof TextFormation)) {
        this.textFlipMode = '';
        return;
      }
      const rolling = this.roll > 0.2;
      const flipSeconds = rolling ? ROLL_FLIP_SECONDS : IDLE_FLIP_SECONDS;
      const interval = rolling ? settings.rollFlipGap : settings.textFlipGap;
      this.flipAll(
        dt,
        // 换图案时重新错开起始时间
        rolling ? 'roll' : `idle-${cur.kind}`,
        flipSeconds,
        gapFor(Number(interval) || 1, flipSeconds),
      );
    }
    /**
     * 照片全部连续翻面换人。
     * 每张翻完后停顿 maxGap × (0.25~1) 秒再翻，起始时间随机错开，避免整齐划一。
     */
    flipAll(dt, mode, flipSeconds, maxGap) {
      const fresh = this.textFlipMode !== mode;
      this.textFlipMode = mode;
      for (let i = 0; i < POOL_SIZE; i++) {
        if (this.curIdx[i] < 0) continue;
        if (fresh) this.nextFlip[i] = Math.random() * maxGap;
        if (this.flipT[i] >= 0) {
          // 抽奖开始时，正在慢翻的照片也加快
          this.flipRate[i] = Math.max(this.flipRate[i], 1 / flipSeconds);
          continue;
        }
        // 屏幕外的不翻（翻面动画只在显示时推进）
        if (!this.sprites[i].visible) continue;
        if ((this.nextFlip[i] -= dt) > 0 && !this.stale[i]) continue;
        const c = this.atlas.randomCell(true);
        if (c < 0) return;
        // 占住这一格，翻到一半前不会被轮换成别人
        this.atlas.reserve(c, 1);
        this.atlas.retain(c);
        this.stale[i] = 0;
        this.flipT[i] = 0;
        this.flipCell[i] = c;
        this.flipRate[i] = 1 / flipSeconds;
        this.nextFlip[i] = maxGap * (0.25 + Math.random() * 0.75);
      }
    }
    /**
     * 投影到屏幕：照片贴在切平面上，
     * 由切平面两轴 u、v 的透视投影得到精灵的仿射矩阵。
     */
    apply(i, p, dt) {
      const sprite = this.sprites[i];
      const o = i * STRIDE;
      const last = this.last;
      last[o] = p.x;
      last[o + 1] = p.y;
      last[o + 2] = p.z;
      last[o + 3] = p.nx;
      last[o + 4] = p.ny;
      last[o + 5] = p.nz;
      last[o + 6] = p.size;
      last[o + 7] = p.a;
      last[o + 8] = p.shape;
      const F = this.view.focal;
      const depth = F - p.z;
      if (this.cell[i] < 0 || p.a <= 0.01 || depth < F * 0.12) {
        sprite.visible = false;
        this.setCounted(i, false);
        return;
      }
      const k = (F / depth) * this.stageScale;
      const size = p.size * k;
      const sx = this.view.width / 2 + p.x * k;
      const sy = this.view.height * (0.5 + this.stageOffsetY) + p.y * k;
      if (sx < -size || sx > this.view.width + size || sy < -size || sy > this.view.height + size) {
        sprite.visible = false;
        this.setCounted(i, false);
        return;
      }
      sprite.visible = true;
      // 背面淡色照片不计
      this.setCounted(i, p.nz > -0.2 || p.shape >= 0.5);
      // 卡片形状
      const square = p.shape >= 0.5 ? 1 : 0;
      if (square !== this.spriteShape[i]) {
        this.spriteShape[i] = square;
        sprite.texture = (square ? this.atlas.square : this.atlas.circle)[this.cell[i]];
      }
      // 翻面换人
      let flipScale = 1;
      let flash = 0;
      if (this.flipT[i] >= 0) {
        const t = (this.flipT[i] += dt * this.flipRate[i]);
        if (t >= 0.5 && this.flipCell[i] >= 0) {
          const next = this.flipCell[i];
          this.atlas.reserve(next, -1);
          this.flipCell[i] = -1;
          this.setCell(i, next);
          this.atlas.release(next);
        }
        if (t >= 1) {
          this.flipT[i] = -1;
        } else {
          flipScale = Math.max(0.02, Math.abs(Math.cos(t * Math.PI)));
          flash = Math.sin(t * Math.PI);
        }
      }
      const { nx, ny, nz } = p;
      let ux = 1 - nx * nx;
      let uy = -nx * ny;
      let uz = -nx * nz;
      const uLen = Math.hypot(ux, uy, uz);
      if (uLen < 1e-3) {
        ux = 0;
        uy = 0;
        uz = 1;
      } else {
        ux /= uLen;
        uy /= uLen;
        uz /= uLen;
      }
      const vx = ny * uz - nz * uy;
      const vy = nz * ux - nx * uz;
      const vz = nx * uy - ny * ux;
      const kk = (k * k) / F;
      const S = (p.size / (square ? TEXTURE_SQUARE : TEXTURE_CIRCLE)) * (1 + flash * 0.3);
      const su = S * flipScale;
      this.matrix.set(
        (k * ux + p.x * kk * uz) * su,
        (k * uy + p.y * kk * uz) * su,
        (k * vx + p.x * kk * vz) * S,
        (k * vy + p.y * kk * vz) * S,
        sx,
        sy,
      );
      sprite.setFromMatrix(this.matrix);
      sprite.zIndex = p.z;
      const back = nz < 0;
      sprite.tint = back ? BACK_TINT : 0xffffff;
      sprite.alpha = Math.min(1, p.a + flash * 0.3);
      // 景深：远处照片放入模糊层（带回差）
      const wantBack = this.inBack[i] ? nz < -0.02 || p.a < 0.4 : nz < -0.12 || p.a < 0.36;
      if (wantBack !== !!this.inBack[i]) {
        this.inBack[i] = wantBack ? 1 : 0;
        (wantBack ? this.backLayer : this.frontLayer).addChild(sprite);
      }
    }
  }

  Object.assign(SL, { StageEngine });
})();
