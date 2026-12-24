/* StageEngine */
(function () {
  'use strict';
  const { Application, BlurFilter, Container, Graphics, Matrix, Sprite } = PIXI;
  const { AdvancedBloomFilter } = PIXI.filters;
  const { effective, settings } = SL;
  const { AvatarAtlas, CELL, PHOTO_RATIO, SQUARE_RATIO } = SL;
  const { Background, JourneyFormation, TextLight } = SL;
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
  /** 文字最大高度（占屏高）：0 为自动，普通屏 0.36，越宽越高 */
  const textHeightRatio = (view) => {
    const set = Number(settings.textHeight) || 0;
    if (set > 0) return Math.min(0.9, Math.max(0.2, set));
    const aspect = view.width / view.height;
    return Math.min(0.62, 0.36 + Math.max(0, aspect - 16 / 9) * 0.12);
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
      /** 镜头漂移：平移（像素）、左右和上下的视角、远近 */
      this.camera = { x: 0, y: 0, yaw: 0, pitch: 0, zoom: 1, time: Math.random() * 60 };
      this.stageOffsetY = 0;
      /** 每张照片翻到第几遍 */
      this.flipRound = new Int32Array(POOL_SIZE);
      /** 翻牌波浪走了几遍 */
      this.flipWave = 0;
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
        // 画布透明，背景图在画布后面
        backgroundAlpha: 0,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(2, (window.devicePixelRatio || 1) * settings.renderScale),
        powerPreference: 'high-performance',
      });
      if (this.destroyed) return;
      host.appendChild(this.app.canvas);
      this.stageLights = new SL.StageLights(host, this.app.canvas);
      this.atlas = new AvatarAtlas(effective.atlasCount());
      this.atlas.setRingColor(settings.ringColor);
      this.background = new Background();
      this.background.setGradientVisible(!this.hasBackgroundImage);
      this.backLayer.sortableChildren = true;
      this.frontLayer.sortableChildren = true;
      this.photoLayer.addChild(this.rungLayer, this.backLayer, this.frontLayer);
      this.textLight = new TextLight();
      this.world.addChild(this.background.root, this.textLight.back, this.photoLayer);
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
      if (!this.atlas.setPeople(list)) return;
      // 整面重来：重新分配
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
        const out = person && (keys.has(person.key) || this.atlas.gone.has(person.key));
        this.stale[i] = out ? 1 : 0;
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
    }
    /** 画布后面是否有背景图；没有时画默认渐变 */
    setBackgroundImage(on) {
      this.hasBackgroundImage = on;
      this.background?.setGradientVisible(!on);
    }
    /** 布局参数变化，重建当前图案 */
    scheduleRelayout() {
      clearTimeout(this.relayoutTimer);
      this.relayoutTimer = window.setTimeout(() => {
        this.updateViewport();
        const kind = this.formation;
        const trip = this.journey;
        if (!kind) return;
        this.show(kind, { type: 'morph', duration: 0.9, stagger: 0.2, easing: 'smooth' });
        // 旅程接着走，不从头来
        if (trip && this.journey) {
          this.journey.t = trip.t;
        }
      }, 180);
    }
    /** 切到某个图案，返回实际显示的图案 */
    show(kind, spec) {
      const next = this.build(kind, spec.duration);
      if (!next) return kind;
      if (
        next instanceof JourneyFormation && !this.transition &&
        this.current instanceof TextFormation && spec.type === 'wind' &&
        this.current.count === next.text.count
      ) {
        next.depart(this.current, spec.duration);
        let idx = this.current.count;
        for (let i = 0; i < POOL_SIZE && idx < next.count; i++) {
          if (this.curIdx[i] < 0) this.curIdx[i] = idx++;
        }
        this.current = next;
        return next.kind;
      }
      this.goto(next, spec);
      return next.kind;
    }
    /** 正在走的星河旅程，没有时为 null */
    get journey() {
      const now = this.transition ? this.transition.to : this.current;
      return now instanceof JourneyFormation ? now : null;
    }
    /** 旅程没走完就开始抽奖：顺势落到球或文字上，返回落到的图案；不在旅程中返回 null */
    landJourney() {
      const trip = this.journey;
      if (!trip) return null;
      const settled = !this.transition && trip.settled();
      if (settled) {
        const { shape, slots } = settled;
        for (let i = 0; i < POOL_SIZE; i++) {
          const old = this.curIdx[i];
          if (old < 0) continue;
          const slot = slots ? slots[old] : old;
          if (slot >= 0 && slot < shape.count) this.curIdx[i] = slot;
          else {
            this.curIdx[i] = -1;
            this.hideSprite(i);
          }
        }
        this.current = shape;
        return shape.kind;
      }
      const next = trip.landing();
      this.goto(next, { type: 'morph', duration: 1.1, stagger: 0.25, easing: 'smooth' });
      return next.kind;
    }
    destroy() {
      this.destroyed = true;
      clearTimeout(this.relayoutTimer);
      this.resizeObserver?.disconnect();
      this.stageLights?.destroy();
      this.atlas?.destroy();
      this.background?.destroy();
      this.textLight?.destroy();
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
    build(kind, lead = 0) {
      const view = this.view;
      switch (kind) {
        case 'journey': {
          const sphere = this.build('sphere');
          const text = this.build('text');
          // 没填文字时只显示球
          if (!(text instanceof TextFormation)) return sphere;
          return new JourneyFormation(
            view,
            { sphere, helix: this.build('helix'), wall: this.build('giant'), text },
            settings.helixSeconds,
            settings.giantSeconds,
            lead,
          );
        }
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
      this.moveCamera(dt);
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
      const textNow = tr ? tr.to : this.current;
      this.textLight.update(
        textNow instanceof TextFormation ? textNow : null,
        tr ? Math.min(0.999, tr.t / tr.spec.duration) : 1,
        this.view,
        this.stageScale,
        this.stageOffsetY,
        this.camera,
      );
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
              this.view.width,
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
        if (cur instanceof JourneyFormation) {
          this.refreshTrip(dt);
          if (cur.finished) this.arrive(cur);
        }
      }
      this.rotateTimer -= dt;
      this.stageLights?.update(this);
      if (this.rotateTimer <= 0) {
        this.rotateTimer = 0.25;
        this.atlas.rotate(3);
      }
    }
    /**
     * 镜头很慢地左右移动、推近拉远。照片动得多，星点次之，背景图最少，画面有前后层次。
     * 只往小缩不往大放，撑满屏高的球不会被裁掉。
     */
    moveCamera(dt) {
      const cam = this.camera;
      const power = Math.min(2, Math.max(0, Number(settings.cameraDrift) || 0));
      cam.time += dt;
      const t = cam.time;
      const left = Math.sin(t * 0.21) * 0.7 + Math.sin(t * 0.13 + 1.7) * 0.3;
      const up = Math.sin(t * 0.17 + 0.6);
      const near = 0.5 + 0.5 * Math.sin(t * 0.15 + 2.4);
      const h = this.view.height;
      cam.x = left * h * 0.022 * power;
      cam.y = up * h * 0.002 * power;
      cam.yaw = left * 0.045 * power;
      cam.pitch = up * 0.003 * power;
      cam.zoom = 1 - (0.012 + 0.04 * (1 - near)) * power;
      this.background.setShift(cam.x * 0.55, cam.y * 0.55);
      this.onCamera?.(cam.x * 0.3, cam.y * 0.3, 1 + 0.012 * near * power);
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
      const helix = cur instanceof HelixFormation ? cur : cur?.shownHelix || null;
      // 旅程里照片的序号和 DNA 上的位置不同，要换算
      const owner = helix && helix !== cur ? cur.owner : null;
      const target = helix ? 1 : 0;
      this.rungAlpha += (target - this.rungAlpha) * Math.min(1, dt * (target ? 1.5 : 8));
      this.rungLayer.clear();
      if (!helix || this.rungAlpha < 0.02) return;
      const width = Math.max(1, (2 * this.view.height) / 1080);
      for (let k = 0; k < helix.perStrand; k++) {
        const a = owner ? owner[k * 2] : k * 2;
        const b = owner ? owner[k * 2 + 1] : k * 2 + 1;
        if (a < 0 || b < 0) continue;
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
    /** 旅程走完：原地换成文字图案，照片不变 */
    arrive(trip) {
      for (let i = 0; i < POOL_SIZE; i++) {
        if (this.curIdx[i] < trip.text.count) continue;
        this.curIdx[i] = -1;
        this.hideSprite(i);
      }
      this.current = trip.text;
      this.onArrive?.();
    }
    /**
     * 旅程中换照片：有人中奖（后端在别处开奖）时，把他的照片翻成别人；
     * 刚打开页面照片还没加载完、同一个人重复出现时，加载到新的就陆续换上。
     */
    refreshTrip(dt) {
      if (this.frozen) return;
      // 加载完再换几秒就停：人数少时重复是正常的，不用一直换
      this.freshTime = this.atlas.loadProgress < 1 ? 6 : Math.max(0, (this.freshTime || 0) - dt);
      const start = Math.floor(Math.random() * POOL_SIZE);
      let budget = this.freshTime > 0 ? 3 : 0;
      for (let n = 0; n < POOL_SIZE; n++) {
        const i = (start + n) % POOL_SIZE;
        if (this.curIdx[i] < 0 || this.flipT[i] >= 0) continue;
        if (!this.stale[i]) {
          if (!budget || !this.counted[i] || !this.atlas.repeated(this.cell[i])) continue;
          budget--;
        }
        const c = this.atlas.randomCell(true);
        if (c < 0) return;
        this.stale[i] = 0;
        if (!this.sprites[i].visible) {
          this.setCell(i, c);
          continue;
        }
        this.atlas.reserve(c, 1);
        this.atlas.retain(c);
        this.flipT[i] = 0;
        this.flipCell[i] = c;
        this.flipRate[i] = 1 / IDLE_FLIP_SECONDS;
      }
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
     * 换照片：只有文字图案的照片翻面换人，球 / DNA / 巨幕只有转到背面的照片由 swapHidden 换人。
     * 待机：每隔 textFlipGap 秒，一道波浪从左翻到右，其余时间安静；
     * 抽奖中：波浪一遍接一遍，每张照片隔 rollFlipGap 秒翻一次。
     */
    swapByTimer(cur, dt) {
      if (this.frozen || !(cur instanceof TextFormation)) {
        this.textFlipMode = '';
        return;
      }
      const rolling = this.roll > 0.2;
      const flipSeconds = rolling ? ROLL_FLIP_SECONDS : IDLE_FLIP_SECONDS;
      const interval = Number(rolling ? settings.rollFlipGap : settings.textFlipGap) || 1;
      const period = Math.max(flipSeconds + 0.05, interval);
      const mode = rolling ? 'roll' : 'idle';
      const fresh = this.textFlipMode !== mode;
      // 待机刚开始先安静一会儿，再来第一阵
      if (fresh && !rolling) this.flipWave = 1 - Math.min(1.5, period * 0.3) / period;
      else this.flipWave += dt / period;
      this.textFlipMode = mode;
      // 待机时波浪从最左到最右的用时、每张随机错开的时间（秒）
      const travel = Math.min(1.7, period * 0.35);
      const jitter = Math.min(0.8, period * 0.18);
      for (let i = 0; i < POOL_SIZE; i++) {
        const idx = this.curIdx[i];
        if (idx < 0) continue;
        // 每张随机错开，同一时刻只有一部分侧过来，字始终完整
        const later = rolling
          ? cur.flipOffset(idx) + this.seed[i] * 0.5
          : (cur.flipOrder(idx) * travel + this.seed[i] * jitter) / period;
        const round = Math.floor(this.flipWave - later);
        if (fresh) this.flipRound[i] = round;
        if (this.flipT[i] >= 0) {
          // 抽奖开始时，正在慢翻的照片也加快
          this.flipRate[i] = Math.max(this.flipRate[i], 1 / flipSeconds);
          continue;
        }
        // 屏幕外的不翻（翻面动画只在显示时推进）
        if (!this.sprites[i].visible) continue;
        if (round <= this.flipRound[i] && !this.stale[i]) continue;
        const c = this.atlas.randomCell(true);
        if (c < 0) return;
        // 占住这一格，翻到一半前不会被轮换成别人
        this.atlas.reserve(c, 1);
        this.atlas.retain(c);
        this.stale[i] = 0;
        this.flipT[i] = 0;
        this.flipCell[i] = c;
        this.flipRate[i] = 1 / flipSeconds;
        this.flipRound[i] = round;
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
      const cam = this.camera;
      const k = (F / depth) * this.stageScale * cam.zoom;
      const size = p.size * k;
      // 镜头漂移：远近不同的照片移动幅度不同
      const px = p.x + p.z * cam.yaw;
      const py = p.y + p.z * cam.pitch;
      const sx = this.view.width / 2 + cam.x + px * k;
      const sy = this.view.height * (0.5 + this.stageOffsetY) + cam.y + py * k;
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
          // 最窄留四成宽，不变成细线，字的笔画不会断
          flipScale = Math.max(0.4, Math.abs(Math.cos(t * Math.PI)));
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
        (k * ux + px * kk * uz) * su,
        (k * uy + py * kk * uz) * su,
        (k * vx + px * kk * vz) * S,
        (k * vy + py * kk * vz) * S,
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
