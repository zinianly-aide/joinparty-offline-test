/* 自定义背景图 */
(function () {
  'use strict';
  const { ref } = SL.reactivity;
  const { settings } = SL;
  /*
   * 两种来源，上传的优先：
   * 1. 参数面板上传：对接后端时存到后端（/files 接口），否则存在本机浏览器（IndexedDB）；
   * 2. config.js 的 backgroundImage 写图片路径，双击打开网页也能显示。
   * 图片由网页直接铺在照片画布后面，不经过显卡贴图。
   */
  const DB_NAME = 'starlight-lottery-release';
  const STORE = 'files';
  const KEY = 'background';
  /** 当前背景图的地址，空表示用默认背景 */
  const backgroundImage = ref('');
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

  /** 确认图片能显示，不能显示时报错 */
  const checkImage = (url) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(url);
      img.onerror = () => reject(new Error('图片加载失败'));
      img.src = url;
    });
  let blobUrl = '';
  /** 换成新的背景图地址，释放上一张上传的图片 */
  const useUrl = (url) => {
    backgroundImage.value = url;
    if (blobUrl && blobUrl !== url) URL.revokeObjectURL(blobUrl);
    blobUrl = url.startsWith('blob:') ? url : '';
  };
  /** 上传的图片 */
  const useBlob = async (blob) => {
    const url = URL.createObjectURL(blob);
    try {
      useUrl(await checkImage(url));
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  };

  /** 没有上传的图片时，用 config.js 里的路径 */
  const loadConfigImage = async () => {
    const url = String(settings.backgroundImage || '').trim();
    if (!url) {
      useUrl('');
      backgroundStatus.value = '默认背景';
      return;
    }
    try {
      useUrl(await checkImage(url));
      backgroundStatus.value = `config.js 的背景图：${url}`;
    } catch {
      console.warn(`config.js：背景图 ${url} 加载失败，已改用默认背景`);
      useUrl('');
      backgroundStatus.value = `背景图 ${url} 加载失败，已用默认背景`;
    }
  };

  /** 启动时读取背景 */
  const loadBackgroundImage = async () => {
    try {
      const blob = await fileStore.get(KEY);
      if (blob) {
        await useBlob(blob);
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
    try {
      await useBlob(file);
    } catch {
      alert('这个文件不是能识别的图片，请换 JPG / PNG / WebP');
      return;
    }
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
