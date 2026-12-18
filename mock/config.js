/*
 * ============================================================
 *  默认配置
 * ============================================================
 *  用记事本打开本文件，改等号右边的值，保存后刷新（F5）页面即可生效。
 *
 *  · 文字要加英文引号，例如 '星耀幸运奖'；数字、true / false 不加引号。
 *  · 每一行末尾的英文逗号不要删。
 *  · 改了本文件里的某一项，打开页面时这一项会用新值（覆盖之前在参数面板里调过的值）；
 *    没改的项，仍然保留参数面板里调过的值。
 *  · 参数面板里的「全部恢复默认」恢复的就是本文件里的值。
 * ============================================================
 */
window.SL_CONFIG = {
  // ---------------- 文案 ----------------
  /** 照片组成的文字（支持数字、空格和字母 F 的点阵字形，最多 16 个字） */
  shapeText: '2027 F10',
  /** 顶部标语，留空 '' 不显示 */
  slogan: '',
  /** 中奖弹窗上的奖项名 */
  prizeName: '星耀幸运奖',
  /** 中奖弹窗副标题：揭晓中 */
  prizeSubtitle: '正在揭晓获奖员工...',
  /** 中奖弹窗副标题：全部揭晓后 */
  prizeSubtitleDone: '恭喜以下获奖员工',
  /** 揭晓后是否显示「部门 / 姓名」：true 显示，false 不显示 */
  showWinnerName: true,

  // ---------------- 抽奖 ----------------
  /** 每次中奖人数：1 ~ 10 */
  winnerCount: 10,
  /** 工号前三位每一位的揭晓时间（秒）：0.3 ~ 5 */
  digitSeconds: 3,
  /** 揭晓方式：'together' 同时翻牌，'sequential' 逐人翻牌 */
  revealMode: 'together',
  /** 抽奖中照片墙的转速倍数（相对待机转速，3 = 转速是平时的 3 倍）：1 ~ 6 */
  rollBoost: 3,
  /** 是否允许同一人重复中奖：true / false */
  allowRepeat: false,
  /** 中奖弹窗的排法：'auto' 自动（超宽屏一排）、'one' 全部一排、'two' 分两排 */
  revealRows: 'auto',
  /** 中奖卡片大小（相对能放下的最大尺寸）：0.5 ~ 1 */
  revealCardScale: 1,

  // ---------------- 音效 ----------------
  /** 音效总开关：true 开，false 全部静音 */
  sound: true,
  /** 总音量：0 ~ 1 */
  soundVolume: 0.8,
  /*
   * 三个环节的音效：抽奖滚动（rollSound，循环播放）、翻牌揭晓（flipSound，每翻一下响一次）、
   * 中奖（winSound，揭晓完成时）。
   * xxxSound 填音频文件路径，例如 'assets/roll.mp3'（放进 assets 文件夹，需要用网址打开页面）；
   * 留空 '' 用内置音效。参数面板里上传的音频优先。
   * xxxSoundOn：true 开、false 关；xxxSoundVolume：音量 0 ~ 1。
   */
  rollSoundOn: true,
  rollSoundVolume: 0.5,
  rollSound: '',
  flipSoundOn: true,
  flipSoundVolume: 0.8,
  flipSound: '',
  winSoundOn: true,
  winSoundVolume: 0.8,
  winSound: '',

  // ---------------- 各环节时长（秒，不含过渡） ----------------
  /** 文字图案停留时长 */
  textSeconds: 5,
  /** 文字待机时，每张照片平均几秒翻一次换人（所有照片错开翻）：0.6 ~ 10 */
  textFlipGap: 1.2,
  /** 文字抽奖中每张照片平均几秒翻一次换人：0.3 ~ 3 */
  rollFlipGap: 0.45,
  /** 3D 球停留时长 */
  sphereSeconds: 5,
  /** DNA 螺旋停留时长 */
  helixSeconds: 5,
  /** 巨幕停留时长 */
  giantSeconds: 5,
  /** 图案顺序：'random' 随机（每种轮一遍再洗牌），'fixed' 固定（文字→球→DNA→巨幕→球） */
  shapeOrder: 'random',
  /** 固定顺序时，是否每轮都出现文字：true / false */
  textEveryCycle: false,

  // ---------------- 图案参数 ----------------
  /** 文字的行数（字高占几排照片，越多照片越小）：5 ~ 20 */
  textRows: 8,
  /** 文字最大宽度（占屏宽）：0.3 ~ 1 */
  textWidth: 0.92,
  /** 文字最大高度（占屏高）：0.2 ~ 0.9；0 = 自动（普通屏 0.36，超宽屏更高） */
  textHeight: 0,
  /** 照片律动速度（文字摆动、呼吸的快慢，0 = 静止）：0 ~ 3 */
  motionSpeed: 1,
  /** 所有图案整体缩放：0.6 ~ 1.4 */
  stageScale: 1,
  /** 所有图案整体上下位置（占屏高，负数往上）：-0.3 ~ 0.3 */
  stageOffsetY: 0,
  /** 3D 球大小：0.4 ~ 1.3 */
  sphereSize: 0.9,
  /** 3D 球上的照片数：60 ~ 1500 */
  sphereCount: 260,
  /** 3D 球转速：0 ~ 150 */
  sphereSpeed: 75,
  /** 超宽屏（4:1、16:3 等）时球外加一圈照片环，填满两侧：true / false */
  sphereRing: true,
  /** DNA 转速相对球转速的比例：0.1 ~ 1.5 */
  helixSpeedRatio: 0.5,
  /** 巨幕行数：4 ~ 20 */
  giantRows: 9,
  /** 巨幕照片大小：80 ~ 260 */
  giantCardSize: 220,
  /** 巨幕转速：0 ~ 150 */
  giantSpeed: 75,
  /** 照片描边颜色（十六进制颜色） */
  ringColor: '#7fffff',

  // ---------------- 过渡动画 ----------------
  /*
   * type 过渡方式：'morph' 飞行重组、'split' 分裂拉伸、'explode' 爆散重组、
   *               'vortex' 旋涡、'dissolve' 渐隐渐显、'zoom' 穿越缩放
   * duration 时长（秒）：0.2 ~ 8
   * stagger  错峰（照片先后出发的程度）：0 ~ 0.9
   * easing   节奏：'smooth' 平滑、'smoother' 强平滑、'back' 回弹、'expo' 急停、'linear' 匀速
   */
  transitions: {
    /** 文字 → 3D 球 */
    textToSphere: { type: 'dissolve', duration: 2.2, stagger: 0.6, easing: 'smooth' },
    /** 球 → DNA（分裂） */
    sphereToHelix: { type: 'split', duration: 1.8, stagger: 0.35, easing: 'smoother' },
    /** DNA → 巨幕 */
    helixToGiant: { type: 'explode', duration: 2.4, stagger: 0.4, easing: 'smoother' },
    /** 巨幕 → 3D 球 */
    giantToSphere: { type: 'vortex', duration: 2.4, stagger: 0.45, easing: 'smoother' },
    /** 巨幕 → 文字 */
    giantToText: { type: 'morph', duration: 2.4, stagger: 0.5, easing: 'smoother' },
    /** 揭晓后回到照片墙 */
    backToLoop: { type: 'dissolve', duration: 1.8, stagger: 0.5, easing: 'smooth' },
  },

  // ---------------- 画面与性能 ----------------
  /** 画布比例：'fill' 铺满窗口、'16:9'、'32:9'、'4:1'、'16:3'（酒店 24×4.5 米屏）、'custom' 自定义（用下面的宽高） */
  aspect: 'fill',
  /** 自定义比例的宽、高（只用来算比例） */
  customWidth: 3840,
  customHeight: 960,
  /** 渲染精度：1、1.25（超采样，更清晰更吃显卡）、0.75 */
  renderScale: 1,
  /** 性能档：'high' 高（独显），'standard' 标准（一般电脑） */
  quality: 'high',
  /** 泛光：true / false */
  bloom: false,
  /** 景深虚化：true / false */
  depthBlur: false,
  /** 星空光线背景（叠在背景图上面）：true / false */
  starfield: true,
  /**
   * 背景图片路径，例如 'assets/background.jpg'（图片放进 assets 文件夹）；留空 '' 用默认背景。
   * 需要用网址打开页面才能显示；双击本地打开时，请在参数面板「上传背景图片」。
   * 参数面板上传的图片优先。
   */
  backgroundImage: '',
  /** 背景图压暗，让照片更突出：0（原图）~ 0.8 */
  backgroundDim: 0.2,
  /** 演出时左上角显示帧率：true / false */
  showFps: false,
  /** 打开页面时询问是否全屏：true 询问，false 不询问（之后都可以按 F 切换全屏） */
  askFullscreen: true,

  // ---------------- 名单 ----------------
  /** 演示名单人数：30、300、2000、5000 */
  demoPeople: 300,

  // ---------------- 按钮 ----------------
  /** 当作「抽奖按钮」的按键（翻页笔 / 2.4G 按钮一般是其中之一） */
  buttonKeys: ['Space', 'Enter', 'NumpadEnter', 'PageDown', 'ArrowRight'],
  /** 按钮防抖（毫秒）：两次按下间隔小于这个时间时忽略后一次 */
  buttonDebounceMs: 800,
};
