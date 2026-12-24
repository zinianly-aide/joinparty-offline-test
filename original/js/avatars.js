/* avatars */
(function () {
  'use strict';
  const { mulberry32 } = SL;
  /**
   * 程序绘制的演示头像
   */
  const SKINS = ['#f5d0b5', '#eec1a0', '#e0ac85', '#c98e66', '#f9dcc4', '#d9a27a'];
  const HAIRS = ['#1b1b1f', '#2a1c14', '#3b2618', '#4a3426', '#151515', '#5a3b22', '#6b6b70'];
  const SHIRTS = [
    '#1f4e8c',
    '#2b6cb0',
    '#2f855a',
    '#9b2c2c',
    '#4a5568',
    '#6b46c1',
    '#c05621',
    '#2c7a7b',
    '#1a202c',
    '#e2e8f0',
  ];
  const BACKS = [
    ['#5b8def', '#2d4fa8'],
    ['#57c4b8', '#1f7a72'],
    ['#f0a35b', '#b4602a'],
    ['#c084fc', '#6d28d9'],
    ['#f472b6', '#9d174d'],
    ['#94a3b8', '#334155'],
    ['#fcd34d', '#b45309'],
    ['#7dd3fc', '#0369a1'],
  ];
  const pick = (rand, list) => list[Math.floor(rand() * list.length)];
  /** 在 (x, y) 处画一张 size × size 的方形肖像 */
  const drawPortrait = (ctx, seed, x, y, size) => {
    const rand = mulberry32(seed);
    const female = rand() < 0.48;
    const skin = pick(rand, SKINS);
    const hair = pick(rand, HAIRS);
    const shirt = pick(rand, SHIRTS);
    const [b1, b2] = pick(rand, BACKS);
    const u = size / 100;
    ctx.save();
    ctx.translate(x, y);
    const bg = ctx.createLinearGradient(0, 0, 0, size);
    bg.addColorStop(0, b1);
    bg.addColorStop(1, b2);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);
    const cx = 50 * u + (rand() - 0.5) * 6 * u;
    const headY = 44 * u + (rand() - 0.5) * 4 * u;
    const headW = (17 + rand() * 3) * u;
    const headH = (21 + rand() * 3) * u;
    // 长发在脑后
    if (female && rand() < 0.75) {
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.ellipse(cx, headY + 8 * u, headW * 1.35, headH * 1.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // 肩膀和衣服
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.ellipse(cx, 104 * u, 40 * u, 30 * u, 0, Math.PI, 0);
    ctx.fill();
    // 领口
    ctx.fillStyle = rand() < 0.5 ? '#ffffff' : skin;
    ctx.beginPath();
    ctx.moveTo(cx - 8 * u, 75 * u);
    ctx.lineTo(cx, 86 * u);
    ctx.lineTo(cx + 8 * u, 75 * u);
    ctx.fill();
    // 脖子
    ctx.fillStyle = skin;
    ctx.fillRect(cx - 6 * u, headY + headH * 0.6, 12 * u, 14 * u);
    // 脸
    ctx.beginPath();
    ctx.ellipse(cx, headY, headW, headH, 0, 0, Math.PI * 2);
    ctx.fill();
    // 耳朵
    ctx.beginPath();
    ctx.ellipse(cx - headW, headY + 2 * u, 3 * u, 5 * u, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + headW, headY + 2 * u, 3 * u, 5 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    // 头发（顶部）
    ctx.fillStyle = hair;
    const style = Math.floor(rand() * 4);
    ctx.beginPath();
    ctx.ellipse(
      cx,
      headY - headH * 0.35,
      headW * 1.08,
      headH * 0.78,
      0,
      Math.PI * 1.02,
      Math.PI * 1.98,
    );
    ctx.fill();
    if (style === 1) {
      // 侧分
      ctx.beginPath();
      ctx.ellipse(
        cx - headW * 0.35,
        headY - headH * 0.55,
        headW * 0.9,
        headH * 0.42,
        -0.35,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    } else if (style === 2) {
      ctx.beginPath();
      ctx.ellipse(cx, headY - headH * 0.62, headW * 1.02, headH * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 3 && female) {
      // 发髻
      ctx.beginPath();
      ctx.arc(cx, headY - headH * 1.05, 7 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    if (female) {
      ctx.beginPath();
      ctx.ellipse(cx - headW * 0.95, headY + 2 * u, 4 * u, headH * 0.8, 0.1, 0, Math.PI * 2);
      ctx.ellipse(cx + headW * 0.95, headY + 2 * u, 4 * u, headH * 0.8, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // 眼睛、眉毛
    const eyeY = headY + 1 * u;
    const eyeDx = headW * 0.42;
    ctx.fillStyle = '#1d1d22';
    ctx.beginPath();
    ctx.ellipse(cx - eyeDx, eyeY, 1.9 * u, 2.3 * u, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + eyeDx, eyeY, 1.9 * u, 2.3 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hair;
    ctx.lineWidth = 1.6 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - eyeDx - 3.5 * u, eyeY - 5.5 * u);
    ctx.lineTo(cx - eyeDx + 3.5 * u, eyeY - 6.2 * u);
    ctx.moveTo(cx + eyeDx - 3.5 * u, eyeY - 6.2 * u);
    ctx.lineTo(cx + eyeDx + 3.5 * u, eyeY - 5.5 * u);
    ctx.stroke();
    // 眼镜
    if (rand() < 0.22) {
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 1.2 * u;
      ctx.beginPath();
      ctx.arc(cx - eyeDx, eyeY, 4.4 * u, 0, Math.PI * 2);
      ctx.moveTo(cx + eyeDx + 4.4 * u, eyeY);
      ctx.arc(cx + eyeDx, eyeY, 4.4 * u, 0, Math.PI * 2);
      ctx.moveTo(cx - eyeDx + 4.4 * u, eyeY);
      ctx.lineTo(cx + eyeDx - 4.4 * u, eyeY);
      ctx.stroke();
    }
    // 鼻子、嘴
    ctx.strokeStyle = 'rgba(120, 60, 40, 0.55)';
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    ctx.moveTo(cx, eyeY + 3 * u);
    ctx.lineTo(cx - 1.5 * u, eyeY + 8 * u);
    ctx.lineTo(cx + 1 * u, eyeY + 8.5 * u);
    ctx.stroke();
    ctx.strokeStyle = female ? '#c2415d' : '#9a4a3a';
    ctx.lineWidth = 1.8 * u;
    ctx.beginPath();
    ctx.arc(cx, eyeY + 10 * u, 4.5 * u, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
    // 腮红
    if (female) {
      ctx.fillStyle = 'rgba(240, 120, 120, 0.25)';
      ctx.beginPath();
      ctx.arc(cx - eyeDx - 1 * u, eyeY + 7 * u, 3 * u, 0, Math.PI * 2);
      ctx.arc(cx + eyeDx + 1 * u, eyeY + 7 * u, 3 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };
  /** 读取头像位图并裁成正方形 */
  /** 演示头像（内嵌数据）位图缓存 */
  const remoteCache = new Map();
  const loadEmbedded = (url) => {
    let hit = remoteCache.get(url);
    if (!hit) {
      hit = fetch(url)
        .then((res) => res.blob())
        .then((blob) => createImageBitmap(blob));
      // 失败不缓存
      hit.catch(() => remoteCache.delete(url));
      remoteCache.set(url, hit);
    }
    return hit;
  };

  /*
   * 后端照片：
   * - 最多同时下载 4 张。浏览器对同一地址最多 6 个连接，要给开奖等接口留出来；
   * - 裁成小图压缩后再缓存，原图用完就释放，照片再大也不会占满内存。
   */
  const PHOTO_CONNECTIONS = 4;
  let photoActive = 0;
  const photoQueue = [];
  const nextPhoto = () => {
    while (photoActive < PHOTO_CONNECTIONS && photoQueue.length) {
      photoActive++;
      photoQueue
        .shift()()
        .finally(() => {
          photoActive--;
          nextPhoto();
        });
    }
  };
  const inPhotoQueue = (task) =>
    new Promise((resolve, reject) => {
      photoQueue.push(() => task().then(resolve, reject));
      nextPhoto();
    });
  /** 地址 → 压缩后的小图；null 表示后端没有这张照片 */
  const photoCache = new Map();
  const drawAndClose = (bitmap, size) => {
    const canvas = cropSquare(bitmap, size);
    bitmap.close();
    return canvas;
  };
  const loadRemotePhoto = async (url, size) => {
    if (photoCache.has(url)) {
      const small = photoCache.get(url);
      if (!small) throw new Error('404');
      return drawAndClose(await createImageBitmap(small), size);
    }
    const canvas = await inPhotoQueue(async () => {
      const res = await fetch(url, { priority: 'low', signal: AbortSignal.timeout(30000) });
      if (res.status === 404) photoCache.set(url, null);
      if (!res.ok) throw new Error(String(res.status));
      return drawAndClose(await createImageBitmap(await res.blob()), size);
    });
    canvas
      .convertToBlob({ type: 'image/webp', quality: 0.9 })
      .then((small) => photoCache.set(url, small))
      .catch(() => {});
    return canvas;
  };
  /** 裁成正方形，竖图取偏上部分 */
  const cropSquare = (bitmap, size) => {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = bitmap.height > bitmap.width ? (bitmap.height - side) * 0.2 : 0;
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, size, size);
    return canvas;
  };
  /** 头像优先级：导入照片 > 示例头像 > 程序绘制 */
  const loadAvatarBitmap = async (person, size) => {
    if (person.photo) {
      try {
        const bitmap = await createImageBitmap(person.photo);
        const canvas = cropSquare(bitmap, size);
        bitmap.close();
        return canvas;
      } catch {
        // 照片损坏时降级
      }
    }
    if (person.avatar) {
      try {
        if (person.avatar.startsWith('data:'))
          return cropSquare(await loadEmbedded(person.avatar), size);
        return await loadRemotePhoto(person.avatar, size);
      } catch {
        // 加载失败时降级
      }
    }
    const canvas = new OffscreenCanvas(size, size);
    drawPortrait(canvas.getContext('2d'), person.seed, 0, 0, size);
    return canvas;
  };
  // ---------- DOM 用的头像地址 ----------
  const urlCache = new Map();
  const URL_CACHE_LIMIT = 400;
  /** 揭晓卡片的头像地址（带缓存） */
  const avatarUrl = (person, size = 320) => {
    const key = `${person.key}@${size}`;
    const hit = urlCache.get(key);
    if (hit) {
      urlCache.delete(key);
      urlCache.set(key, hit);
      return hit;
    }
    if (!person.photo && (person.avatarLarge || person.avatar))
      return person.avatarLarge || person.avatar;
    let url;
    if (person.photo) {
      url = URL.createObjectURL(person.photo);
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      drawPortrait(canvas.getContext('2d'), person.seed, 0, 0, size);
      url = canvas.toDataURL('image/jpeg', 0.9);
    }
    urlCache.set(key, url);
    if (urlCache.size > URL_CACHE_LIMIT) {
      const [oldKey, oldUrl] = urlCache.entries().next().value;
      urlCache.delete(oldKey);
      if (oldUrl.startsWith('blob:')) URL.revokeObjectURL(oldUrl);
    }
    return url;
  };

  /** 卡通头像地址（没有照片或照片加载不出来时用） */
  const portraitUrl = (person, size) =>
    avatarUrl({ key: `portrait-${person.key}`, seed: person.seed }, size);

  Object.assign(SL, { drawPortrait, loadAvatarBitmap, avatarUrl, portraitUrl });
})();
