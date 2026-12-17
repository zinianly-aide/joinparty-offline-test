/* demo-avatars */
(function () {
  'use strict';
  /**
   * 演示头像 200 张（assets/avatars.js）
   * - 01–50：示例头像
   * - 51–200：生成的虚构人脸
   */
  const DEMO_AVATAR_COUNT = 200;
  // 头像数据来自 assets/avatars.js
  const DEMO_AVATARS = (window.SL_AVATAR_DATA || []).slice(0, DEMO_AVATAR_COUNT);

  Object.assign(SL, { DEMO_AVATAR_COUNT, DEMO_AVATARS });
})();
