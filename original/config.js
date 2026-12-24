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
   * 音频文件都放在 sounds 文件夹。换声音最简单的办法：用自己的 MP3 替换同名文件。
   * 也可以改下面的文件名；写成 '' 时，抽奖前、抽奖后没有音乐，其他三个用内置音效。
   * xxxSoundOn：true 开、false 关；xxxSoundVolume：音量 0 ~ 1。
   */
  /** 抽奖前：照片墙待机时的背景音乐（循环） */
  beforeSoundOn: true,
  beforeSoundVolume: 0.4,
  beforeSound: 'sounds/抽奖前.mp3',
  /** 抽奖中：照片滚动时的背景音乐（循环） */
  rollSoundOn: true,
  rollSoundVolume: 0.6,
  rollSound: 'sounds/抽奖中.mp3',
  /** 抽奖后：中奖人全部揭晓后的背景音乐（循环） */
  afterSoundOn: true,
  afterSoundVolume: 0.5,
  afterSound: 'sounds/抽奖后.mp3',
  /** 翻牌：工号每翻一下响一次 */
  flipSoundOn: true,
  flipSoundVolume: 0.8,
  flipSound: 'sounds/翻牌.mp3',
  /** 中奖：揭晓完成时响一次 */
  winSoundOn: true,
  winSoundVolume: 0.8,
  winSound: 'sounds/中奖.mp3',

  // ---------------- 各环节时长（秒，不含过渡） ----------------
  /** 文字图案停留时长 */
  textSeconds: 8,
  /** 文字待机时，每隔几秒来一阵翻牌（从左翻到右，其余时间安静）：1 ~ 20 */
  textFlipGap: 4.5,
  /** 文字抽奖中每张照片平均几秒翻一次换人：0.3 ~ 3 */
  rollFlipGap: 0.7,
  /** 3D 球停留时长 */
  sphereSeconds: 5,
  /** DNA 螺旋停留时长，星河旅程里也用这个 */
  helixSeconds: 5,
  /** 巨幕（滚动墙）停留时长，星河旅程里也用这个 */
  giantSeconds: 5,
  /**
   * 待机播放方式：
   * 'journey' 星河旅程（银河 → 照片球 → DNA → 滚动墙 → 漫天头像 → 聚成文字 → 银河）
   * 'random' 文字、球、DNA、巨幕随机轮换；'fixed' 按固定顺序轮换（文字→球→DNA→巨幕→球）
   */
  shapeOrder: 'journey',
  /** 固定顺序时，是否每轮都出现文字：true / false */
  textEveryCycle: false,

  // ---------------- 图案参数 ----------------
  /** 文字的行数（字高占几排照片，越多照片越小）：5 ~ 20 */
  textRows: 8,
  /** 文字最大宽度（占屏宽）：0.3 ~ 1 */
  textWidth: 0.92,
  /** 文字最大高度（占屏高）：0.2 ~ 0.9；0 = 自动（普通屏 0.36，超宽屏更高） */
  textHeight: 0,
  /** 文字波浪起伏的快慢（0 = 静止）：0 ~ 3 */
  motionSpeed: 1,
  /** 镜头缓慢漂移的幅度（0 = 不动）：0 ~ 2 */
  cameraDrift: 0.6,
  /** 所有图案整体缩放：0.6 ~ 1.4 */
  stageScale: 1,
  /** 所有图案整体上下位置（占屏高，负数往上）：-0.3 ~ 0.3 */
  stageOffsetY: 0,
  /** 3D 球大小：0.4 ~ 1.3 */
  sphereSize: 1.2,
  /** 3D 球上的照片数：60 ~ 1500 */
  sphereCount: 260,
  /** 3D 球转速：0 ~ 150 */
  sphereSpeed: 75,
  /** 超宽屏（4:1、16:3 等）时球外加一圈照片环，填满两侧：true / false */
  sphereRing: true,
  /** DNA 转速相对球转速的比例：0.1 ~ 1.5 */
  helixSpeedRatio: 0.5,
  /** 巨幕行数：3 ~ 20 */
  giantRows: 5,
  /** 巨幕照片大小：80 ~ 600（行数少时调大，照片才能排满高度） */
  giantCardSize: 420,
  /** 巨幕转速：0 ~ 150 */
  giantSpeed: 75,
  /** 照片描边颜色（十六进制颜色） */
  ringColor: '#7fffff',

  // ---------------- 过渡动画 ----------------
  /*
   * type 过渡方式：'morph' 飞行重组、'split' 分裂拉伸、'explode' 爆散重组、
   *               'vortex' 旋涡、'dissolve' 渐隐渐显、'zoom' 穿越缩放、'approach' 由远及近、
   *               'galaxy' 银河汇聚、'wind' 随风飘散
   * duration 时长（秒）：0.2 ~ 8
   * stagger  错峰（照片先后出发的程度）：0 ~ 0.9
   * easing   节奏：'smooth' 平滑、'smoother' 强平滑、'back' 回弹、'expo' 急停、'linear' 匀速
   */
  transitions: {
    /** 文字散开，变成其他图案，默认随风飘散 */
    textToSphere: { type: 'wind', duration: 3.6, stagger: 0.45, easing: 'smooth' },
    /** 球 → DNA（分裂） */
    sphereToHelix: { type: 'split', duration: 1.8, stagger: 0.35, easing: 'smoother' },
    /** DNA → 巨幕 */
    helixToGiant: { type: 'explode', duration: 2.4, stagger: 0.4, easing: 'smoother' },
    /** 巨幕 → 3D 球 */
    giantToSphere: { type: 'vortex', duration: 2.4, stagger: 0.45, easing: 'smoother' },
    /** 出现文字（从任何图案切到文字、开场出现文字都用这个），默认银河汇聚 */
    giantToText: { type: 'galaxy', duration: 4.4, stagger: 0.45, easing: 'linear' },
    /** 揭晓后回到照片墙 */
    backToLoop: { type: 'dissolve', duration: 1.8, stagger: 0.5, easing: 'smooth' },
  },

  // ---------------- 画面与性能 ----------------
  /** 画布比例：'fill' 铺满窗口、'16:9'、'32:9'、'4:1'、'16:3'（酒店 24×4.5 米屏）、'custom' 按下面的宽高（默认） */
  aspect: 'custom',
  /** 画布的宽、高，只用来算比例（9216×1728 = 16:3），不固定像素；窗口比例不同时留边 */
  customWidth: 9216,
  customHeight: 1728,
  /** 渲染精度：1、1.25（超采样，更清晰更吃显卡）、0.75 */
  renderScale: 1,
  /** 性能档：'high' 高（独显），'standard' 标准（一般电脑） */
  quality: 'high',
  /** 泛光：true / false */
  bloom: false,
  /** 景深虚化：true / false */
  depthBlur: false,
  /** 星光效果：星点闪烁、待机时偶尔一颗流星、抽奖时的放射光线：true / false */
  starfield: true,
  /** 星河旅程转场、抽奖启动、运转和收光的舞台光效。关闭后保留照片运动。 */
  stageLights: true,
  /**
   * 背景图片。换背景最简单的办法：用自己的图片替换 images 文件夹里的同名文件。
   * 也可以改下面的文件名；留空 '' 用纯色渐变背景。建议横图，宽 3840 以上。
   * 参数面板上传的图片优先。
   */
  backgroundImage: 'images/星空背景.jpg',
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
