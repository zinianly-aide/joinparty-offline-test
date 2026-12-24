/* 参数面板 */
(function () {
  'use strict';
  const { h } = SL.dom;
  const { watch } = SL.reactivity;
  const {
    DEFAULT_SETTINGS,
    EASINGS,
    TRANSITION_EDGES,
    TRANSITION_TYPES,
    mergeSettings,
    replaceSettings,
    resetSettings,
    settings: s,
    backgroundStatus,
    setBackgroundFile,
    clearBackgroundFile,
    soundStatus,
    setSoundFile,
    clearSoundFile,
    previewSound,
    remoteFiles,
  } = SL;

  /*
   * 表单绑定：
   *   data-model="路径"         绑定 settings 的字段，例如 transitions.textToSphere.duration
   *   data-number              取数字
   *   data-lazy                change 时才写入
   *   data-text="名字"          显示 TEXTS[名字]() 的结果
   *   data-show="名字"          SHOWS[名字]() 为假时隐藏
   *   data-action="名字"        点击执行 ACTIONS[名字]
   */
  const TEMPLATE = `
    <div class="bar">
      <strong>参数面板</strong>
      <span class="state" data-text="state"></span>
      <button class="fullscreen" title="全屏 / 退出全屏（F 键）" data-action="fullscreen" data-text="fullscreenButton" data-show="screen"></button>
      <button class="close" title="关闭（\` 键）" data-action="close" data-show="screen">×</button>
    </div>

    <div class="scroll">
      <section class="quick">
        <h4>常用设置</h4>
        <label data-show="screen">奖项名<input data-model="prizeName" /></label>
        <div class="field">
          <span>中奖人数</span>
          <div class="counts">
            ${Array.from({ length: 10 }, (_, i) => `<button data-action="count" data-arg="${i + 1}" data-count="${i + 1}">${i + 1}</button>`).join('')}
          </div>
        </div>
        <label>照片组成的文字<input data-model="shapeText" data-lazy maxlength="16" /></label>
        <div class="pair">
          <label>每位揭晓（秒）<input data-model="digitSeconds" data-number type="number" min="0.3" max="5" step="0.1" /></label>
          <label>抽奖加速倍数<input data-model="rollBoost" data-number type="number" min="1" max="6" step="0.1" /></label>
        </div>
        <label class="check" data-show="demo"><input data-model="allowRepeat" type="checkbox" />允许重复中奖</label>
        <div class="buttons">
          <label class="file-btn" data-show="demo">导入名单 CSV<input type="file" accept=".csv,.txt" data-file="csv" /></label>
          <label class="file-btn" data-show="demo">导入照片文件夹<input type="file" webkitdirectory multiple data-file="photos" /></label>
          <button data-action="resetWinners" data-text="wonButton" data-show="demo"></button>
          <button data-action="fullscreen" data-text="fullscreenButtonKey" data-show="screen"></button>
        </div>
        <p class="tip" data-show="demo">CSV 的前三列依次为工号、姓名、部门，照片文件名为工号或姓名。</p>
        <p class="tip strong" data-show="sampleList">当前使用演示名单，请在正式抽奖前导入现场名单。</p>
        <p class="tip strong" data-text="importMessage" data-show="importMessage"></p>
      </section>
      <section data-show="screen">
        <h4>排练</h4>
        <div class="buttons">
          <button data-action="button">模拟按钮</button>
          <button data-action="abort">回到待机</button>
          <button data-action="jump" data-arg="text">文字</button>
          <button data-action="jump" data-arg="sphere">3D 球</button>
          <button data-action="jump" data-arg="helix">DNA</button>
          <button data-action="jump" data-arg="giant">巨幕</button>
        </div>
        <p class="tip">
          空格 / 回车 / PageDown：按钮（开始 → 停止 →
          下一轮）；1–9、0：中奖人数；Esc：中止；F：全屏；\`：面板
        </p>
      </section>

      <details open>
        <summary>文案</summary>
        <label>顶部标语<input data-model="slogan" placeholder="留空不显示" /></label>
        <label>副标题（揭晓中）<input data-model="prizeSubtitle" /></label>
        <label>副标题（全部揭晓后）<input data-model="prizeSubtitleDone" /></label>
        <label class="check"><input data-model="showWinnerName" type="checkbox" />揭晓后显示姓名部门</label>
      </details>

      <details open>
        <summary>抽奖</summary>
        <label>揭晓方式
          <select data-model="revealMode">
            <option value="together">同时翻牌</option>
            <option value="sequential">逐人翻牌</option>
          </select>
        </label>
        <label>中奖弹窗排法
          <select data-model="revealRows">
            <option value="auto">自动（超宽屏排成一排）</option>
            <option value="one">全部一排</option>
            <option value="two">分两排</option>
          </select>
        </label>
        <label><span data-text="revealCardScale"></span><input data-model="revealCardScale" data-number type="range" min="0.5" max="1" step="0.05" /></label>
      </details>

      <details>
        <summary>音效</summary>
        <label class="check"><input data-model="sound" type="checkbox" />音效总开关</label>
        <label><span data-text="soundVolume"></span><input data-model="soundVolume" data-number type="range" min="0" max="1" step="0.05" /></label>
        ${['before', 'roll', 'after', 'flip', 'win']
          .map(
            (kind) => `
        <div class="edge">
          <div class="edge-title">${{ before: '抽奖前（背景音乐）', roll: '抽奖中（背景音乐）', after: '抽奖后（背景音乐）', flip: '翻牌（每翻一下）', win: '中奖（揭晓完成）' }[kind]}</div>
          <label class="check"><input data-model="${kind}SoundOn" type="checkbox" />开启</label>
          <label><span data-text="${kind}SoundVolume"></span><input data-model="${kind}SoundVolume" data-number type="range" min="0" max="1" step="0.05" /></label>
          <p class="tip" data-text="${kind}SoundStatus"></p>
          <div class="buttons">
            <label class="file-btn">上传音频<input type="file" accept="audio/*" data-file="sound" data-arg="${kind}" /></label>
            <button data-action="previewSound" data-arg="${kind}">试听</button>
            <button data-action="clearSound" data-arg="${kind}">恢复默认</button>
          </div>
        </div>`,
          )
          .join('')}
        <p class="tip" data-text="fileWhere"></p>
      </details>

      <details open>
        <summary>各环节时长（秒，不含过渡）</summary>
        <label>文字<input data-model="textSeconds" data-number type="number" min="0.5" step="0.5" /></label>

        <label>3D 球<input data-model="sphereSeconds" data-number type="number" min="0.5" step="0.5" /></label>
        <label>DNA（分裂后）<input data-model="helixSeconds" data-number type="number" min="0.5" step="0.5" /></label>
        <label>巨幕<input data-model="giantSeconds" data-number type="number" min="0.5" step="0.5" /></label>
        <label>文字待机：每隔几秒来一阵翻牌<input data-model="textFlipGap" data-number type="number" min="1" max="20" step="0.5" /></label>
        <label>文字抽奖中：每张照片平均几秒换一次头像<input data-model="rollFlipGap" data-number type="number" min="0.3" max="3" step="0.05" /></label>
        <label>待机播放方式<select data-model="shapeOrder">
            <option value="journey">星河旅程（银河→球→DNA→巨幕→漫天头像→文字）</option>
            <option value="random">随机（每种轮一遍再洗牌）</option>
            <option value="fixed">固定（文字→球→DNA→巨幕→球）</option>
          </select></label>
        <label class="check" data-show="fixedOrder"><input data-model="textEveryCycle" type="checkbox" />每轮循环都出现文字</label>
      </details>

      <details>
        <summary>图案参数</summary>
        <label><span data-text="textRows"></span><input data-model="textRows" data-number type="range" min="5" max="20" step="1" /></label>
        <label><span data-text="textWidth"></span><input data-model="textWidth" data-number type="range" min="0.3" max="1" step="0.02" /></label>
        <label><span data-text="textHeight"></span><input data-model="textHeight" data-number type="range" min="0" max="0.9" step="0.02" /></label>
        <label><span data-text="motionSpeed"></span><input data-model="motionSpeed" data-number type="range" min="0" max="3" step="0.1" /></label>
        <label><span data-text="cameraDrift"></span><input data-model="cameraDrift" data-number type="range" min="0" max="2" step="0.1" /></label>
        <label><span data-text="stageScale"></span><input data-model="stageScale" data-number type="range" min="0.6" max="1.4" step="0.02" /></label>
        <label><span data-text="stageOffsetY"></span><input data-model="stageOffsetY" data-number type="range" min="-0.3" max="0.3" step="0.01" /></label>
        <label><span data-text="sphereSize"></span><input data-model="sphereSize" data-number type="range" min="0.4" max="1.3" step="0.05" /></label>
        <label><span data-text="sphereCount"></span><input data-model="sphereCount" data-number type="range" min="60" max="1500" step="50" /></label>
        <label><span data-text="sphereSpeed"></span><input data-model="sphereSpeed" data-number type="range" min="0" max="150" /></label>
        <label class="check"><input data-model="sphereRing" type="checkbox" />超宽屏时球外加一圈照片环（填满两侧）</label>
        <label><span data-text="helixSpeedRatio"></span><input data-model="helixSpeedRatio" data-number type="range" min="0.1" max="1.5" step="0.05" /></label>
        <label><span data-text="giantRows"></span><input data-model="giantRows" data-number type="range" min="3" max="20" /></label>
        <label><span data-text="giantCardSize"></span><input data-model="giantCardSize" data-number type="range" min="80" max="600" step="5" /></label>
        <label><span data-text="giantSpeed"></span><input data-model="giantSpeed" data-number type="range" min="0" max="150" /></label>
        <label>照片描边颜色<input data-model="ringColor" data-lazy type="color" /></label>
      </details>

      <details>
        <summary>过渡动画</summary>
        <label class="check"><input data-model="stageLights" type="checkbox" />星河转场与抽奖光效</label>
        <p class="tip">星河旅程使用整套编排。下方单项过渡用于固定、随机播放和排练。星河旅程的文字回到银河也使用第一项，选择随风飘散可保持整套效果。</p>
        ${TRANSITION_EDGES.map(
          (edge) => `
        <div class="edge">
          <div class="edge-title">${edge.label}</div>
          <div class="edge-row">
            <select data-model="transitions.${edge.key}.type">
              ${TRANSITION_TYPES.map((t) => `<option value="${t.value}">${t.label}</option>`).join('')}
            </select>
            <select data-model="transitions.${edge.key}.easing">
              ${EASINGS.map((t) => `<option value="${t.value}">${t.label}</option>`).join('')}
            </select>
          </div>
          <div class="edge-row">
            <label>时长<input data-model="transitions.${edge.key}.duration" data-number type="number" min="0.2" max="8" step="0.1" /></label>
            <label>错峰<input data-model="transitions.${edge.key}.stagger" data-number type="number" min="0" max="0.9" step="0.05" /></label>
          </div>
        </div>`,
        ).join('')}
      </details>

      <details>
        <summary>画面与性能</summary>
        <label>画布比例
          <select data-model="aspect">
            <option value="fill">铺满窗口（正式演出）</option>
            <option value="16:9">16:9</option>
            <option value="32:9">32:9</option>
            <option value="4:1">4:1</option>
            <option value="16:3">16:3（酒店 24×4.5 米屏）</option>
            <option value="custom">自定义（默认 9216×1728）</option>
          </select>
        </label>
        <div class="edge-row" data-show="customAspect">
          <label>宽<input data-model="customWidth" data-number type="number" min="100" /></label>
          <label>高<input data-model="customHeight" data-number type="number" min="100" /></label>
        </div>
        <label>性能档
          <select data-model="quality">
            <option value="high">高（独显）</option>
            <option value="standard">标准（一般电脑）</option>
          </select>
        </label>
        <label>渲染精度
          <select data-model="renderScale" data-number>
            <option value="1">1.0</option>
            <option value="1.25">1.25（超采样）</option>
            <option value="0.75">0.75</option>
          </select>
        </label>
        <label class="check"><input data-model="bloom" type="checkbox" />泛光</label>
        <label class="check"><input data-model="depthBlur" type="checkbox" />景深虚化</label>
        <label class="check"><input data-model="starfield" type="checkbox" />星空光线背景（叠在背景图上）</label>
        <p class="tip" data-text="background"></p>
        <div class="buttons">
          <label class="file-btn">上传背景图片<input type="file" accept="image/*" data-file="background" /></label>
          <button data-action="clearBackground">恢复默认背景</button>
        </div>
        <label><span data-text="backgroundDim"></span><input data-model="backgroundDim" data-number type="range" min="0" max="0.8" step="0.05" /></label>
        <label class="check"><input data-model="showFps" type="checkbox" />演出时显示 FPS</label>
        <label class="check"><input data-model="askFullscreen" type="checkbox" />打开页面时询问是否全屏</label>
      </details>

      <details data-show="demoData">
        <summary>名单与照片</summary>
        <label>演示人数
          <select data-model="demoPeople" data-number>
            <option value="30">30</option>
            <option value="300">300</option>
            <option value="2000">2000</option>
            <option value="5000">5000</option>
          </select>
        </label>
        <div class="buttons">
          <button data-action="useDemo">改回演示名单</button>
        </div>
      </details>

      <details>
        <summary>按钮与配置</summary>
        <p class="tip" data-text="buttonKeys"></p>
        <div class="buttons">
          <button data-action="recordKey" data-text="recordButton"></button>
          <button data-action="defaultKeys">恢复默认键</button>
        </div>
        <label>防抖（毫秒）<input data-model="buttonDebounceMs" data-number type="number" min="0" max="3000" step="100" /></label>
        <div class="buttons">
          <button data-action="exportConfig">导出配置</button>
          <label class="file-btn">导入配置<input type="file" accept=".json" data-file="config" /></label>
          <button data-action="resetSettings">全部恢复默认</button>
        </div>
      </details>
    </div>`;

  /** 按路径读写参数，例如 'transitions.textToSphere.duration' */
  const getPath = (path) => path.split('.').reduce((obj, key) => obj?.[key], s);
  const setPath = (path, value) => {
    const keys = path.split('.');
    const last = keys.pop();
    const obj = keys.reduce((o, key) => o[key], s);
    obj[last] = value;
  };
  /** 能转数字就转数字 */
  const toNumber = (value) => {
    const n = parseFloat(value);
    return Number.isNaN(n) ? value : n;
  };

  /**
   * status()：返回 { fps, stateLabel, peopleCount, wonCount, importMessage }
   * on：close / button / abort / jump / resetWinners / useDemo / csv / photos 事件回调
   */
  const createSettingsPanel = (status, on, { admin = false } = {}) => {
    const el = h('aside.panel', { html: TEMPLATE });
    // 面板内按键不触发快捷键
    el.addEventListener('keydown', (event) => event.stopPropagation());

    let recording = false;

    const TEXTS = {
      state: () => {
        const st = status();
        return `${st.stateLabel} · ${st.fps} fps · ${st.peopleCount} 人`;
      },
      fileWhere: () =>
        remoteFiles.on
          ? '上传的音频存在后端。支持 MP3 / WAV / OGG / M4A。'
          : '上传的音频只存在这台电脑的浏览器里。支持 MP3 / WAV / OGG / M4A。',
      wonButton: () => `清空已中奖（${status().wonCount}）`,
      importMessage: () => status().importMessage,
      buttonKeys: () => `按钮键：${s.buttonKeys.join(' / ')}`,
      recordButton: () => (recording ? '请按下按钮…' : '录入按钮键'),
      textRows: () => `文字行数 ${s.textRows}`,
      fullscreenButton: () => (document.fullscreenElement ? '退出全屏' : '⛶ 全屏'),
      fullscreenButtonKey: () => (document.fullscreenElement ? '退出全屏（F）' : '全屏（F）'),
      sphereSize: () => `球大小 ${s.sphereSize.toFixed(2)}`,
      sphereCount: () => `球照片数 ${s.sphereCount}`,
      sphereSpeed: () => `球转速 ${s.sphereSpeed}`,
      helixSpeedRatio: () => `DNA 速度比例 ${Math.round(s.helixSpeedRatio * 100)}%`,
      giantRows: () => `巨幕行数 ${s.giantRows}`,
      giantCardSize: () => `巨幕照片大小 ${s.giantCardSize}`,
      giantSpeed: () => `巨幕散射速度 ${s.giantSpeed}`,
      background: () => `当前背景：${backgroundStatus.value}`,
      backgroundDim: () => `背景图压暗 ${Math.round(s.backgroundDim * 100)}%`,
      textWidth: () => `文字最大宽度 ${Math.round(s.textWidth * 100)}% 屏宽`,
      textHeight: () =>
        s.textHeight > 0
          ? `文字最大高度 ${Math.round(s.textHeight * 100)}% 屏高`
          : '文字最大高度：自动（拖到最左为自动）',
      cameraDrift: () => `镜头漂移幅度 ${Math.round(s.cameraDrift * 100)}%`,
      motionSpeed: () => `照片律动速度 ${Math.round(s.motionSpeed * 100)}%`,
      stageScale: () => `图案整体大小 ${Math.round(s.stageScale * 100)}%`,
      stageOffsetY: () =>
        `图案上下位置 ${s.stageOffsetY > 0 ? '下移' : s.stageOffsetY < 0 ? '上移' : ''} ${Math.round(Math.abs(s.stageOffsetY) * 100)}%`,
      revealCardScale: () => `中奖卡片大小 ${Math.round(s.revealCardScale * 100)}%`,
      soundVolume: () => `总音量 ${Math.round(s.soundVolume * 100)}%`,
    };
    for (const kind of ['before', 'roll', 'after', 'flip', 'win']) {
      TEXTS[`${kind}SoundVolume`] = () => `音量 ${Math.round(s[`${kind}SoundVolume`] * 100)}%`;
      TEXTS[`${kind}SoundStatus`] = () => `当前：${soundStatus.value[kind]}`;
    }
    const SHOWS = {
      sampleList: () => !admin && status().usingDemo,
      fixedOrder: () => s.shapeOrder === 'fixed',
      customAspect: () => s.aspect === 'custom',
      importMessage: () => !!status().importMessage,
      // 后台网页里只改设置：隐藏排练、全屏、导入名单这些大屏现场操作
      screen: () => !admin,
      demo: () => !admin,
      // js/api.js 里 demo: false 时没有演示名单
      demoData: () => !admin && !!SL.api?.config.demo,
    };

    const recordKey = () => {
      recording = true;
      refresh();
      const handler = (event) => {
        event.preventDefault();
        event.stopPropagation();
        window.removeEventListener('keydown', handler, true);
        recording = false;
        refresh();
        if (event.code === 'Escape') return;
        if (!s.buttonKeys.includes(event.code)) s.buttonKeys = [...s.buttonKeys, event.code];
      };
      window.addEventListener('keydown', handler, true);
    };

    const exportConfig = () => {
      const blob = new Blob([JSON.stringify(s, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'starlight-lottery-config.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };

    const ACTIONS = {
      close: () => on.close(),
      button: () => on.button(),
      abort: () => on.abort(),
      jump: (arg) => on.jump(arg),
      resetWinners: () => on.resetWinners(),
      useDemo: () => on.useDemo(),
      recordKey,
      defaultKeys: () => (s.buttonKeys = [...DEFAULT_SETTINGS.buttonKeys]),
      exportConfig,
      resetSettings: () => resetSettings(),
      clearBackground: async () => {
        await clearBackgroundFile();
        refresh();
      },
      count: (arg) => (s.winnerCount = Number(arg)),
      previewSound: (arg) => previewSound(arg),
      clearSound: async (arg) => {
        await clearSoundFile(arg);
        refresh();
      },
      fullscreen: () => {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen().catch(() => {});
      },
    };

    const FILES = {
      async csv(input) {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        const buffer = await file.arrayBuffer();
        // UTF-8 解码失败时按 GBK 读取
        let text = new TextDecoder('utf-8').decode(buffer);
        if (text.includes('�')) text = new TextDecoder('gbk').decode(buffer);
        on.csv(text);
      },
      async background(input) {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        await setBackgroundFile(file);
        refresh();
      },
      async sound(input) {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        await setSoundFile(input.dataset.arg, file);
        refresh();
      },
      photos(input) {
        const files = Array.from(input.files || []);
        if (files.length) on.photos(files);
      },
      async config(input) {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        try {
          replaceSettings(mergeSettings(JSON.parse(await file.text())));
        } catch {
          alert('配置文件格式不对');
        }
      },
    };

    // ---------- 绑定 ----------
    const models = Array.from(el.querySelectorAll('[data-model]'));
    for (const input of models) {
      const path = input.dataset.model;
      const isNumber = 'number' in input.dataset;
      const isCheckbox = input.type === 'checkbox';
      const lazy = 'lazy' in input.dataset || input.tagName === 'SELECT' || isCheckbox;
      input.addEventListener(lazy ? 'change' : 'input', () => {
        let value = isCheckbox ? input.checked : input.value;
        if (isNumber) value = toNumber(value);
        setPath(path, value);
      });
    }
    for (const button of el.querySelectorAll('[data-action]')) {
      button.addEventListener('click', () => ACTIONS[button.dataset.action](button.dataset.arg));
    }
    for (const input of el.querySelectorAll('[data-file]')) {
      input.addEventListener('change', () => FILES[input.dataset.file](input));
    }
    const texts = Array.from(el.querySelectorAll('[data-text]'));
    const shows = Array.from(el.querySelectorAll('[data-show]'));
    const counts = Array.from(el.querySelectorAll('[data-count]'));

    /** 同步到表单，跳过正在输入的框 */
    const refresh = () => {
      for (const input of models) {
        const value = getPath(input.dataset.model);
        if (input.type === 'checkbox') input.checked = !!value;
        else if (document.activeElement !== input || input.tagName === 'SELECT') {
          const text = value === undefined || value === null ? '' : String(value);
          if (input.value !== text) input.value = text;
        }
      }
      for (const node of texts) {
        const text = TEXTS[node.dataset.text]();
        if (node.textContent !== text) node.textContent = text;
      }
      for (const node of shows) node.style.display = SHOWS[node.dataset.show]() ? '' : 'none';
      for (const node of counts)
        node.classList.toggle('on', s.winnerCount === Number(node.dataset.count));
    };
    refresh();
    const stop = watch(s, refresh);
    const stopSound = watch(soundStatus, refresh);
    // 全屏状态变了（按钮、F 键、Esc 退出）时更新按钮文字
    document.addEventListener('fullscreenchange', refresh);

    return {
      el,
      refresh,
      destroy() {
        stop();
        stopSound();
        document.removeEventListener('fullscreenchange', refresh);
        el.remove();
      },
    };
  };

  Object.assign(SL, { createSettingsPanel });
})();
