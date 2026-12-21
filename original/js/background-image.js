/* 自定义背景图 */
(function () {
  'use strict';
  const { ref } = SL.reactivity;
  const { settings } = SL;
  /*
   * 两种来源，上传的优先：
   * 1. 参数面板上传：对接后端时存到后端（/files 接口），否则存在本机浏览器（IndexedDB）；
   * 2. config.js 的 backgroundImage 写图片路径（需要用网址打开，双击本地打开时浏览器不允许读取）。
   */
  const DB_NAME = 'starlight-lottery';
  const STORE = 'files';
  const KEY = 'background';
  /** 图片最长边，超过时缩小（显卡纹理上限，也省显存） */
  const MAX_SIDE = 4096;

  /** 当前背景图（canvas），null 表示用默认背景 */
  const backgroundImage = ref(null);
  /** 当前背景说明，显示在参数面板 */
  const backgroundStatus = ref('默认背景');

  const openDb = () =>
    new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  /** 在一个事务里读写，返回请求结果 */
  const withStore = async (mode, run) => {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const request = run(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  };

  /** 本机文件存储（IndexedDB） */
  const localStore = {
    get: (key) => withStore('readonly', (store) => store.get(key)),
    put: (key, file) => withStore('readwrite', (store) => store.put(file, key)),
    remove: (key) => withStore('readwrite', (store) => store.delete(key)),
  };
  /**
   * 文件存储（背景图、音效共用）：
   * 后端支持 /files 接口时存到后端，否则存本机浏览器。
   * remoteFiles.on 由 backend.js 启动时探测后设置。
   */
  const remoteFiles = { on: false };
  const fileStore = {
    get: (key) => (remoteFiles.on ? SL.api.getFile(key) : localStore.get(key)),
    put: (key, file) => (remoteFiles.on ? SL.api.putFile(key, file) : localStore.put(key, file)),
    remove: (key) => (remoteFiles.on ? SL.api.removeFile(key) : localStore.remove(key)),
  };

  /** 画到 canvas，过大时等比缩小 */
  const toCanvas = (image, width, height) => {
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  const decodeBlob = async (blob) => {
    const bitmap = await createImageBitmap(blob);
    try {
      return toCanvas(bitmap, bitmap.width, bitmap.height);
    } finally {
      bitmap.close?.();
    }
  };
  const decodeUrl = (url) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(toCanvas(img, img.naturalWidth, img.naturalHeight));
      img.onerror = () => reject(new Error('图片加载失败'));
      img.src = url;
    });

  /** 没有上传的图片时，用 config.js 里的路径 */
  const loadConfigImage = async () => {
    const url = String(settings.backgroundImage || '').trim();
    if (!url) {
      backgroundImage.value = null;
      backgroundStatus.value = '默认背景';
      return;
    }
    if (location.protocol === 'file:') {
      console.warn('config.js：双击本地打开时浏览器不允许读取背景图，请用参数面板上传');
      backgroundImage.value = null;
      backgroundStatus.value = `config.js 的背景图（${url}）需要用网址打开才能显示，本地请用上传`;
      return;
    }
    try {
      backgroundImage.value = await decodeUrl(url);
      backgroundStatus.value = `config.js 的背景图：${url}`;
    } catch {
      console.warn(`config.js：背景图 ${url} 加载失败，已改用默认背景`);
      backgroundImage.value = null;
      backgroundStatus.value = `背景图 ${url} 加载失败，已用默认背景`;
    }
  };

  /** 启动时读取背景 */
  const loadBackgroundImage = async () => {
    try {
      const blob = await fileStore.get(KEY);
      if (blob) {
        backgroundImage.value = await decodeBlob(blob);
        backgroundStatus.value = `上传的背景图${blob.name ? `：${blob.name}` : ''}`;
        return;
      }
    } catch (error) {
      console.warn('读取上传的背景图失败', error);
    }
    await loadConfigImage();
  };

  /** 上传背景图：先解码确认是图片，再存起来 */
  const setBackgroundFile = async (file) => {
    if (!file) return;
    let canvas;
    try {
      canvas = await decodeBlob(file);
    } catch {
      alert('这个文件不是能识别的图片，请换 JPG / PNG / WebP');
      return;
    }
    backgroundImage.value = canvas;
    backgroundStatus.value = `上传的背景图：${file.name}`;
    try {
      // 存 File 本身，文件名一起保存
      await fileStore.put(KEY, file);
    } catch (error) {
      console.warn('保存背景图失败', error);
      backgroundStatus.value = `上传的背景图：${file.name}（保存失败，刷新后需要重新上传）`;
    }
  };

  /** 删除上传的背景图，回到 config.js 的图或默认背景 */
  const clearBackgroundFile = async () => {
    try {
      await fileStore.remove(KEY);
    } catch (error) {
      console.warn('删除背景图失败', error);
    }
    await loadConfigImage();
  };

  Object.assign(SL, {
    fileStore,
    remoteFiles,
    backgroundImage,
    backgroundStatus,
    loadBackgroundImage,
    setBackgroundFile,
    clearBackgroundFile,
  });
})();
