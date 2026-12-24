/* atlas */
(function () {
  'use strict';
  const { CanvasSource, Rectangle, Texture } = PIXI;
  const { loadAvatarBitmap } = SL;
  /**
   * 头像纹理图集。
   *
   * - 每张图集 2048×2048，切成 8×8 = 64 格，每格 256px。
   * - 每人两种卡片：
   *   圆形（3D 图案）和圆角方形（巨幕），各占一半。
   * - 最多 16 张图集。
   * - 人数超过格子数时轮换空闲格子。
   * - 绘制后批量上传（最多每 200ms 一次）。
   */
  const CELL = 256;
  const ATLAS_SIZE = 2048;
  const PER_ROW = ATLAS_SIZE / CELL;
  const PER_ATLAS = PER_ROW * PER_ROW;
  /** 圆形照片直径 / 格子边长 */
  const PHOTO_RATIO = 0.8;
  /** 方形卡片边长 / 格子边长 */
  const SQUARE_RATIO = 0.88;
  class AvatarAtlas {
    constructor(atlasCount) {
      /** 圆形卡片（3D 舞台用） */
      this.circle = [];
      /** 圆角方形卡片（巨幕用） */
      this.square = [];
      /** 每格当前是谁 */
      this.cellPerson = [];
      this.sheets = [];
      this.people = [];
      this.queue = [];
      this.queueIndex = 0;
      this.resident = new Set();
      /** 待发的头像 */
      this.deck = [];
      this.lastKey = '';
      this.cellsByImage = new Map();
      /** 不再上墙的人（已中奖），key 集合 */
      this.excluded = new Set();
      /** 还占着格子、但已不在名单里的人 */
      this.gone = new Set();
      /** 每个头像当前在画面上用了几次（同一画面尽量不重复） */
      this.imageUse = new Map();
      this.loading = 0;
      /** 待加载头像数 */
      this.loadTotal = 0;
      this.loadStartedAt = 0;
      this.flushTimer = 0;
      this.generation = 0;
      this.ringColor = '#7fffff';
      const perShape = Math.max(1, Math.floor(atlasCount / 2));
      this.capacity = perShape * PER_ATLAS;
      this.refCount = new Int32Array(this.capacity);
      this.ready = new Uint8Array(this.capacity);
      for (let s = 0; s < perShape * 2; s++) {
        const shape = s < perShape ? 'circle' : 'square';
        const canvas = document.createElement('canvas');
        canvas.width = ATLAS_SIZE;
        canvas.height = ATLAS_SIZE;
        const ctx = canvas.getContext('2d');
        const source = new CanvasSource({
          resource: canvas,
          autoGenerateMipmaps: true,
          scaleMode: 'linear',
        });
        source.style.mipmapFilter = 'linear';
        source.style.maxAnisotropy = 4;
        this.sheets.push({ shape, canvas, ctx, source, dirty: false });
        for (let i = 0; i < PER_ATLAS; i++) {
          const frame = new Rectangle(
            (i % PER_ROW) * CELL,
            Math.floor(i / PER_ROW) * CELL,
            CELL,
            CELL,
          );
          (shape === 'circle' ? this.circle : this.square).push(new Texture({ source, frame }));
          if (shape === 'circle') this.cellPerson.push(null);
        }
      }
    }
    setRingColor(color) {
      if (color === this.ringColor) return;
      this.ringColor = color;
      // 描边颜色变化，全部重画
      this.setPeople(this.people, true);
    }
    /** 换名单；整面墙重新加载时返回 true，只更新变动的人时返回 false */
    setPeople(list, force = false) {
      if (!force && (list === this.people || this.updatePeople(list))) return false;
      this.people = list;
      this.gone.clear();
      this.generation++;
      this.loadStartedAt = performance.now();
      this.resident.clear();
      this.imageUse.clear();
      this.cellPerson.fill(null);
      this.ready.fill(0);
      this.deck = [];
      this.shuffleQueue(list);
      const fill = Math.min(this.capacity, list.length);
      for (let c = 0; c < fill; c++) this.assign(c, this.nextPerson());
      this.loadTotal = this.loading;
      return true;
    }
    /** 打乱顺序 */
    shuffleQueue(list) {
      this.queue = list.slice();
      for (let i = this.queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]];
      }
      this.queueIndex = 0;
    }
    /**
     * 名单只变了一部分（有人中奖、撤销等）：没变的照片留在墙上，只换变动的人，画面不闪。
     * 变动超过一半时返回 false，由 setPeople 整面重来。
     */
    updatePeople(list) {
      const byKey = new Map(list.map((p) => [p.key, p]));
      const gone = new Set();
      let kept = 0;
      for (const person of this.cellPerson) {
        if (!person) continue;
        const now = byKey.get(person.key);
        if (now && now.avatar === person.avatar && now.photo === person.photo) kept++;
        else gone.add(person.key);
      }
      if (!kept || kept < gone.size) return false;
      this.people = list;
      this.gone = gone;
      this.deck = [];
      this.shuffleQueue(list);
      this.fillFree();
      return true;
    }
    /** 空格子和已离开的人的格子，换成还没有格子的人 */
    fillFree() {
      for (let c = 0; c < this.capacity; c++) {
        const old = this.cellPerson[c];
        if (old && !this.gone.has(old.key)) continue;
        const person = this.nextPerson();
        if (!person) return;
        // 这一格正在画面上时，「画面上出现几次」的计数转给新的人
        const shown = old ? this.imageUse.get(imageKey(old)) || 0 : 0;
        if (shown) this.imageUse.delete(imageKey(old));
        this.assign(c, person);
        if (shown) this.imageUse.set(imageKey(person), shown);
      }
    }
    /**
     * 头像加载完（最多 3 秒）再开始分配。
     */
    get warm() {
      return this.loading === 0 || performance.now() - this.loadStartedAt > 3000;
    }
    /** 头像加载进度 0~1 */
    get loadProgress() {
      return this.loadTotal ? Math.min(1, Math.max(0, 1 - this.loading / this.loadTotal)) : 1;
    }
    get overflow() {
      return this.people.length > this.capacity;
    }
    /** 已中奖的人不再上墙（allowRepeat 时传空集合） */
    setExcluded(keys) {
      this.excluded = new Set(keys);
      this.deck = [];
      if (this.people.length) this.fillFree();
    }
    /**
     * 分配一张照片：每个头像轮流发一次，发完重新洗牌。
     * 画面上还没出现的头像优先；所有头像都已在画面上（人数不够填满）时才重复，
     * 而且按轮次均匀重复。
     */
    /**
     * preferUnused：要马上显示的照片传 true，优先发画面上没有的头像；
     * 看不见的照片（背面、屏外）传 false，按牌堆顺序均匀发，等它转到正面时再检查。
     */
    randomCell(preferUnused = false) {
      const used = Math.min(this.capacity, this.people.length);
      if (!used) return -1;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (!this.deck.length) this.refillDeck();
        // 牌堆里从后往前找：画面上没有的头像优先，都有时取出现次数最少的
        let best = this.deck.length - 1;
        let bestUse = 0;
        const limit = preferUnused ? Math.max(0, this.deck.length - 64) : this.deck.length;
        if (preferUnused) bestUse = Infinity;
        for (let n = this.deck.length - 1; n >= limit; n--) {
          const use = this.imageUse.get(this.deck[n]) || 0;
          if (use < bestUse) {
            best = n;
            bestUse = use;
            if (use === 0) break;
          }
        }
        // 这一轮剩下的都在画面上，但还有别的头像没上屏：开新一轮再找
        if (
          preferUnused &&
          bestUse > 0 &&
          attempt === 0 &&
          this.imageUse.size < this.cellsByImage.size
        ) {
          this.refillDeck();
          continue;
        }
        while (best >= 0) {
          const [key] = this.deck.splice(best, 1);
          const c = this.pickCellFor(key);
          if (c >= 0) return c;
          best = this.deck.length - 1;
        }
        this.refillDeck();
      }
      return -1;
    }
    /**
     * 画面上看得见的头像计数（同一画面尽量不重复）。
     * 翻面途中的新头像也先占位，避免两张同时翻成同一人。
     */
    /** 这一格的头像在画面上已经出现了，而且还有没上屏的头像 */
    shownElsewhere(cell) {
      const person = cell >= 0 ? this.cellPerson[cell] : null;
      if (!person) return false;
      return (
        (this.imageUse.get(imageKey(person)) || 0) > 0 &&
        this.imageUse.size < this.cellsByImage.size
      );
    }
    /** 这个人在画面上不止一张，而且还有没上过画面的头像可换 */
    repeated(cell) {
      const person = cell >= 0 ? this.cellPerson[cell] : null;
      if (!person || this.imageUse.size >= this.cellsByImage.size) return false;
      return (this.imageUse.get(imageKey(person)) || 0) > 1;
    }
    reserve(cell, delta) {
      const person = cell >= 0 ? this.cellPerson[cell] : null;
      if (!person) return;
      const key = imageKey(person);
      const n = (this.imageUse.get(key) || 0) + delta;
      if (n > 0) this.imageUse.set(key, n);
      else this.imageUse.delete(key);
    }
    pickCellFor(key) {
      const cells = this.cellsByImage.get(key);
      if (!cells) return -1;
      let best = -1;
      let bestRef = Infinity;
      const start = Math.floor(Math.random() * cells.length);
      for (let n = 0; n < cells.length; n++) {
        const c = cells[(start + n) % cells.length];
        if (!this.ready[c] || imageKey(this.cellPerson[c]) !== key) continue;
        if (this.refCount[c] < bestRef) {
          best = c;
          bestRef = this.refCount[c];
          if (bestRef === 0) break;
        }
      }
      return best;
    }
    /** 重新洗牌 */
    refillDeck() {
      this.cellsByImage.clear();
      for (let c = 0; c < this.capacity; c++) {
        const person = this.cellPerson[c];
        if (!person || !this.ready[c]) continue;
        if (this.excluded.has(person.key) || this.gone.has(person.key)) continue;
        const key = imageKey(person);
        const list = this.cellsByImage.get(key);
        if (list) list.push(c);
        else this.cellsByImage.set(key, [c]);
      }
      // 人全部中完时照常显示所有人，画面不空
      if (!this.cellsByImage.size && this.excluded.size) {
        const saved = this.excluded;
        this.excluded = new Set();
        this.refillDeck();
        this.excluded = saved;
        return;
      }
      const deck = [...this.cellsByImage.keys()];
      for (let n = deck.length - 1; n > 0; n--) {
        const m = Math.floor(Math.random() * (n + 1));
        [deck[n], deck[m]] = [deck[m], deck[n]];
      }
      // 避免首尾重复
      if (deck.length > 1 && deck[deck.length - 1] === this.lastKey) {
        [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
      }
      this.deck = deck;
      if (deck.length) this.lastKey = deck[0];
    }
    /**
     * 轮换空闲格子，每次最多 count 格。
     */
    rotate(count) {
      if (!this.overflow) return;
      let done = 0;
      const used = this.capacity;
      for (let attempt = 0; attempt < count * 6 && done < count; attempt++) {
        const c = Math.floor(Math.random() * used);
        if (this.refCount[c] !== 0 || !this.ready[c]) continue;
        const person = this.nextPerson();
        if (!person) return;
        this.assign(c, person);
        done++;
      }
    }
    retain(cell) {
      if (cell >= 0) this.refCount[cell]++;
    }
    release(cell) {
      if (cell >= 0 && this.refCount[cell] > 0) this.refCount[cell]--;
    }
    destroy() {
      clearTimeout(this.flushTimer);
      for (const sheet of this.sheets) sheet.source.destroy();
      for (const texture of [...this.circle, ...this.square]) texture.destroy();
    }
    // ---------- 内部 ----------
    nextPerson() {
      const total = this.queue.length;
      if (!total) return null;
      for (let i = 0; i < total; i++) {
        const person = this.queue[this.queueIndex];
        this.queueIndex = (this.queueIndex + 1) % total;
        if (!this.resident.has(person.key) && !this.excluded.has(person.key)) return person;
      }
      return null;
    }
    assign(cell, person) {
      const old = this.cellPerson[cell];
      if (old) this.resident.delete(old.key);
      this.cellPerson[cell] = person;
      this.ready[cell] = 0;
      if (!person) return;
      this.resident.add(person.key);
      const generation = this.generation;
      this.loading++;
      loadAvatarBitmap(person, CELL)
        .then((image) => {
          if (generation !== this.generation || this.cellPerson[cell] !== person) return;
          this.paint(cell, image);
          this.ready[cell] = 1;
        })
        .finally(() => {
          this.loading--;
        });
    }
    /** 绘制一格（圆形 + 方形） */
    paint(cell, image) {
      const perShape = this.sheets.length / 2;
      const sheetIndex = Math.floor(cell / PER_ATLAS);
      const local = cell % PER_ATLAS;
      const x = (local % PER_ROW) * CELL;
      const y = Math.floor(local / PER_ROW) * CELL;
      const circle = this.sheets[sheetIndex];
      const square = this.sheets[perShape + sheetIndex];
      this.paintCircle(circle.ctx, x, y, image);
      this.paintSquare(square.ctx, x, y, image);
      circle.dirty = true;
      square.dirty = true;
      this.scheduleFlush();
    }
    /**
     * 圆形头像卡：发光描边 + 顶部高光
     */
    paintCircle(ctx, x, y, image) {
      const size = CELL * PHOTO_RATIO;
      const c = size / 2;
      const ring = size * 0.035;
      ctx.clearRect(x, y, CELL, CELL);
      ctx.save();
      ctx.translate(x + (CELL - size) / 2, y + (CELL - size) / 2);
      // 光晕和描边
      ctx.save();
      ctx.shadowColor = this.ringColor;
      ctx.shadowBlur = (8 / 60) * size;
      ctx.fillStyle = this.ringColor;
      ctx.beginPath();
      ctx.arc(c, c, c, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.arc(c, c, c - ring, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(image, ring, ring, size - ring * 2, size - ring * 2);
      const gloss = ctx.createLinearGradient(0, 0, 0, size);
      gloss.addColorStop(0, 'rgba(255,255,255,0.12)');
      gloss.addColorStop(0.4, 'rgba(255,255,255,0)');
      gloss.addColorStop(1, 'rgba(0,0,0,0.12)');
      ctx.fillStyle = gloss;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();
      ctx.restore();
    }
    /** 圆角方形头像卡 */
    paintSquare(ctx, x, y, image) {
      const size = CELL * SQUARE_RATIO;
      const radius = (7 / 160) * size;
      const border = Math.max(2, (1.6 / 160) * size);
      ctx.clearRect(x, y, CELL, CELL);
      ctx.save();
      ctx.translate(x + (CELL - size) / 2, y + (CELL - size) / 2);
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, radius);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.drawImage(image, 0, 0, size, size);
      ctx.restore();
      ctx.lineWidth = border;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.stroke();
      ctx.restore();
    }
    scheduleFlush() {
      if (this.flushTimer) return;
      this.flushTimer = window.setTimeout(() => {
        this.flushTimer = 0;
        for (const sheet of this.sheets) {
          if (!sheet.dirty) continue;
          sheet.dirty = false;
          sheet.source.update();
        }
      }, 120);
    }
  }
  /** 头像图片的标识 */
  const imageKey = (person) =>
    person
      ? person.photo
        ? `p:${person.key}`
        : person.avatar
          ? `a:${person.avatar}`
          : `p:${person.key}`
      : '';

  Object.assign(SL, { CELL, PHOTO_RATIO, SQUARE_RATIO, AvatarAtlas });
})();
