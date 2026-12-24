/* 主界面 */
(function () {
  'use strict';
  const { h } = SL.dom;
  const { ref, watch } = SL.reactivity;
  const {
    settings,
    attachPhotos,
    createDemoPeople,
    parsePeopleCsv,
    people,
    resetWinners,
    wonKeys,
    StageEngine,
    STATE_LABEL,
    useShow,
    createRevealBoard,
    createBootLoader,
    createSettingsPanel,
    createPrizePicker,
    backgroundImage,
    loadBackgroundImage,
    loadSounds,
    playMusic,
    refreshMusic,
    backend,
  } = SL;
  /** 对接后端：名单、结果以后端为准，演示控制全部禁用 */
  const live = backend.active;
  /** js/api.js 的 demo：false 时不生成演示名单，名单为空，需要导入 */
  const demoData = SL.api.config.demo;

  const panelOpen = ref(false);
  const cursorHidden = ref(false);
  const fps = ref(60);
  const importMessage = ref('');
  const windowSize = ref({ w: window.innerWidth, h: window.innerHeight });
  /** 用的是演示名单还是导入的名单 */
  const usingDemo = ref(demoData);

  let engine = null;
  let cursorTimer = 0;

  const { state, winners, startLoop, pressButton, abort, onRevealDone, jumpTo } = useShow(
    () => engine,
  );

  const showBoard = () => state.value === 'reveal' || state.value === 'done';
  const roundKey = () => winners.value.map((p) => p.key).join(',');

  // ---------- 页面骨架 ----------
  const stageBackground = h('div.stage-background');
  const stageHost = h('div.stage', {}, [stageBackground]);
  const frame = h('div.frame', {}, [stageHost]);
  const viewport = h('div.viewport', { onmousemove: () => wakeCursor() }, [frame]);
  document.getElementById('app').append(viewport);

  // ---------- 画布比例 ----------
  const applyFrame = () => {
    const { w, h: height } = windowSize.value;
    const ratios = { '16:9': 16 / 9, '32:9': 32 / 9, '4:1': 4, '16:3': 16 / 3 };
    const ratio =
      settings.aspect === 'custom'
        ? Math.max(0.1, settings.customWidth) / Math.max(0.1, settings.customHeight)
        : ratios[settings.aspect];
    if (!ratio) {
      frame.style.width = '100%';
      frame.style.height = '100%';
      return;
    }
    const width = Math.min(w, height * ratio);
    frame.style.width = `${width}px`;
    frame.style.height = `${width / ratio}px`;
  };

  const onResize = () => {
    windowSize.value = { w: window.innerWidth, h: window.innerHeight };
  };

  // ---------- 名单 ----------
  const useDemoPeople = () => {
    if (live || !demoData) return;
    usingDemo.value = true;
    people.value = createDemoPeople(settings.demoPeople);
    resetWinners();
    importMessage.value = '';
  };

  const onCsv = (text) => {
    if (live) return;
    const stats = {};
    const list = parsePeopleCsv(text, stats);
    if (!list.length) {
      importMessage.value = '未替换名单。没有读到有效数字工号，请检查 CSV。';
      return;
    }
    usingDemo.value = false;
    people.value = list;
    resetWinners();
    importMessage.value =
      `已导入 ${list.length} 人` +
      (stats.invalid ? `，跳过 ${stats.invalid} 行无效工号` : '') +
      (stats.duplicates ? `，跳过 ${stats.duplicates} 行重复工号` : '');
  };

  const onPhotos = (files) => {
    if (live) return;
    const list = people.value.slice();
    const matched = attachPhotos(list, files);
    people.value = list;
    importMessage.value = `照片匹配 ${matched} / ${list.length} 人${usingDemo.value ? '（演示名单按工号匹配）' : ''}`;
  };

  watch(people, (list) => engine?.setPeople(list));
  /** 已中奖的人不再上墙（允许重复中奖时不排除） */
  const excludedKeys = () => (settings.allowRepeat && !live ? new Set() : wonKeys.value);
  watch(
    () => [wonKeys.value, settings.allowRepeat, people.value],
    () => engine?.setExcluded(excludedKeys()),
  );
  watch(
    () => settings.demoPeople,
    () => {
      if (usingDemo.value) useDemoPeople();
    },
  );

  // ---------- 设置变化 ----------
  watch(
    () => [
      settings.shapeText,
      settings.textRows,
      settings.textWidth,
      settings.textHeight,
      settings.sphereSize,
      settings.sphereCount,
      settings.sphereRing,
      settings.giantRows,
      settings.giantCardSize,
      settings.quality,
    ],
    () => engine?.scheduleRelayout(),
  );
  watch(
    () => [
      settings.bloom,
      settings.depthBlur,
      settings.starfield,
      settings.ringColor,
      settings.renderScale,
      settings.quality,
    ],
    () => engine?.applyEffects(),
  );

  // ---------- 音效 ----------
  /** 各画面的背景音乐；翻牌揭晓时不放音乐，只有翻牌声 */
  const MUSIC = { loop: 'before', rolling: 'roll', done: 'after' };
  watch(
    () => state.value,
    (now) => {
      engine?.stageLights?.setState(now);
      playMusic(MUSIC[now] || '');
      if (now === 'done' && live) backend.onShown();
    },
  );
  watch(
    () => [
      settings.sound,
      settings.soundVolume,
      ...['before', 'roll', 'after'].flatMap((kind) => [
        settings[`${kind}SoundOn`],
        settings[`${kind}SoundVolume`],
      ]),
    ],
    () => refreshMusic(),
  );
  // config 音频路径变了（导入配置）重新读取
  watch(
    () => ['before', 'roll', 'after', 'flip', 'win'].map((kind) => settings[`${kind}Sound`]),
    () => void loadSounds(),
  );

  // ---------- 界面各部分 ----------
  let slogan = null;
  let rollingHint = null;
  let board = null;
  let boardKey = '';
  let fpsEl = null;
  let panel = null;
  let gear = null;

  const renderSlogan = () => {
    const show = !!settings.slogan && !showBoard();
    if (show && !slogan) {
      slogan = h('div.slogan');
      stageHost.after(slogan);
    } else if (!show && slogan) {
      slogan.remove();
      slogan = null;
    }
    if (slogan) slogan.textContent = settings.slogan;
  };

  const renderRollingHint = () => {
    const show = state.value === 'rolling';
    if (show && !rollingHint) {
      rollingHint = h('div.rolling-hint', {}, [
        h('i.beam.l'),
        h('div.pill', {}, [h('span.text', { text: '抽奖进行中' })]),
        h('i.beam.r'),
      ]);
      (slogan || stageHost).after(rollingHint);
    } else if (!show && rollingHint) {
      rollingHint.remove();
      rollingHint = null;
    }
  };

  const boardProps = () => ({
    winners: winners.value,
    // 照片滚动不出现已中奖的人
    pool:
      settings.allowRepeat && !live
        ? people.value
        : people.value.filter((p) => !wonKeys.value.has(p.key)),
    // 用这一轮自己的奖项名：后端开奖后可能已经自动换到下一个奖项
    prizeName: (live && backend.info.value.lastRound?.prizeName) || settings.prizeName,
    subtitle: settings.prizeSubtitle,
    subtitleDone: settings.prizeSubtitleDone,
    digitSeconds: settings.digitSeconds,
    mode: settings.revealMode,
    showName: settings.showWinnerName,
  });

  const renderBoard = () => {
    stageHost.classList.toggle('dimmed', showBoard());
    const key = showBoard() ? roundKey() : '';
    if (key !== boardKey) {
      board?.destroy();
      board = null;
      boardKey = key;
      if (key) {
        board = createRevealBoard(boardProps(), onRevealDone);
        (rollingHint || slogan || stageHost).after(board.el);
        board.mount();
      }
    } else if (board) {
      board.update(boardProps());
    }
  };

  const renderFps = () => {
    const show = settings.showFps && !panelOpen.value;
    if (show && !fpsEl) {
      fpsEl = h('div.fps');
      const anchor = board?.el || rollingHint || slogan || stageHost;
      anchor.after(fpsEl);
    } else if (!show && fpsEl) {
      fpsEl.remove();
      fpsEl = null;
    }
    if (fpsEl) fpsEl.textContent = `${fps.value} fps`;
  };

  const panelStatus = () => ({
    fps: fps.value,
    stateLabel: STATE_LABEL[state.value],
    peopleCount: people.value.length,
    usingDemo: usingDemo.value,
    wonCount: wonKeys.value.size,
    importMessage: importMessage.value,
    live,
  });

  const renderPanel = () => {
    // 对接后端时大屏没有参数面板，设置都在后端的后台网页里改
    if (live) return;
    if (panelOpen.value) {
      gear?.remove();
      gear = null;
      if (!panel) {
        panel = createSettingsPanel(panelStatus, {
          close: () => (panelOpen.value = false),
          button: pressButton,
          abort,
          jump: jumpTo,
          resetWinners,
          useDemo: useDemoPeople,
          csv: onCsv,
          photos: onPhotos,
        });
        viewport.append(panel.el);
      } else {
        panel.refresh();
      }
      return;
    }
    panel?.destroy();
    panel = null;
    if (!cursorHidden.value && !gear) {
      gear = h('button.gear', { title: '参数面板（` 键）', text: '⚙' });
      gear.addEventListener('click', () => (panelOpen.value = true));
      viewport.append(gear);
    } else if (cursorHidden.value && gear) {
      gear.remove();
      gear = null;
    }
  };

  // ---------- 后端提示条 ----------
  let toast = null;
  let toastTimer = 0;
  const renderNotice = () => {
    const { text, level } = backend.notice.value;
    clearTimeout(toastTimer);
    if (!text) {
      toast?.remove();
      toast = null;
      return;
    }
    if (!toast) {
      toast = h('div.api-toast');
      frame.append(toast);
    }
    toast.className = `api-toast ${level}`;
    toast.textContent = text;
    // 出错提示停留久一点；keep 一直显示到有新的提示
    if (!level.includes('keep')) {
      toastTimer = window.setTimeout(() => backend.say(''), level.includes('error') ? 8000 : 4000);
    }
  };
  watch(backend.notice, renderNotice);

  const render = () => {
    viewport.classList.toggle('hide-cursor', !panelOpen.value && cursorHidden.value);
    applyFrame();
    renderSlogan();
    renderRollingHint();
    renderBoard();
    renderFps();
    renderPanel();
  };

  watch(
    () => [
      state.value,
      winners.value,
      people.value,
      wonKeys.value,
      panelOpen.value,
      cursorHidden.value,
      fps.value,
      importMessage.value,
      windowSize.value,
    ],
    render,
  );
  watch(settings, render);

  // ---------- 全屏询问 ----------
  let fsPrompt = null;
  const closeFullscreenPrompt = () => {
    fsPrompt?.remove();
    fsPrompt = null;
  };
  const enterFullscreen = () => {
    closeFullscreenPrompt();
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  };
  const showFullscreenPrompt = () => {
    if (!settings.askFullscreen || document.fullscreenElement) return;
    fsPrompt = h('div.fs-prompt', {}, [
      h('div.dialog', {}, [
        h('div.title', { text: '是否全屏显示？' }),
        h('div.desc', {
          html: usingDemo.value
            ? '当前为演示名单。正式抽奖前请在参数面板导入名单。<br />按 F 切换全屏，按 Esc 可先进入窗口模式。'
            : '按 F 键可随时切换全屏。',
        }),
        h('div.actions', {}, [
          h('button.primary', { text: '全屏（Enter）', onclick: enterFullscreen }),
          h('button', { text: '暂不（Esc）', onclick: closeFullscreenPrompt }),
        ]),
      ]),
    ]);
    fsPrompt.addEventListener('click', (event) => {
      if (event.target === fsPrompt) closeFullscreenPrompt();
    });
    frame.append(fsPrompt);
  };

  // ---------- 切换奖项 / 区域 ----------
  let picker = null;
  const closePicker = () => {
    picker?.destroy();
    picker = null;
  };
  const openPicker = () => {
    // 协议要求：滚动和揭晓中禁止切换
    if (state.value !== 'loop') {
      backend.say('请先回到照片墙，再切换奖项或区域', 'error');
      return;
    }
    picker = createPrizePicker(closePicker);
    frame.append(picker.el);
    picker.focus();
  };

  // ---------- 键盘 / 翻页笔 ----------
  const onKey = (event) => {
    const target = event.target;
    if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
    if (event.repeat) return;
    // 开场加载完之前不接受按键，避免误开奖
    if (!booted) return;
    // 询问框打开时只处理确认 / 取消
    if (fsPrompt) {
      event.preventDefault();
      if (['Enter', 'NumpadEnter', 'Space'].includes(event.code)) enterFullscreen();
      else if (event.code === 'Escape') closeFullscreenPrompt();
      return;
    }
    // 面板打开时按键只用来选择，不会开始抽奖
    if (picker) {
      picker.onKey(event);
      return;
    }
    if (live && event.code === 'KeyP' && !event.ctrlKey) {
      openPicker();
      return;
    }
    if (settings.buttonKeys.includes(event.code)) {
      event.preventDefault();
      pressButton();
      return;
    }
    if (event.code === 'Escape') {
      abort();
      return;
    }
    if (!live && (event.code === 'Backquote' || (event.ctrlKey && event.code === 'Comma'))) {
      event.preventDefault();
      panelOpen.value = !panelOpen.value;
      return;
    }
    if (event.code === 'KeyF' && !event.ctrlKey) {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen();
      return;
    }
    if (event.ctrlKey && event.code === 'KeyR') {
      event.preventDefault();
      // 对接后端时中奖记录以后端为准，大屏不能清空
      if (!live) resetWinners();
      return;
    }
    const digit = /^(Digit|Numpad)(\d)$/.exec(event.code);
    if (digit && !event.ctrlKey) {
      const n = Number(digit[2]);
      settings.winnerCount = n === 0 ? 10 : n;
    }
  };

  const wakeCursor = () => {
    cursorHidden.value = false;
    clearTimeout(cursorTimer);
    cursorTimer = window.setTimeout(() => (cursorHidden.value = true), 2500);
  };

  // ---------- 加载动画：头像加载完（最多 3 秒）且至少显示 1.2 秒 ----------
  let booted = false;
  const boot = createBootLoader();
  let bootProgress = 0;
  const watchBoot = (instance) => {
    const startedAt = performance.now();
    const check = () => {
      const { progress, ready } = instance.loading;
      // 进度条平滑过渡
      bootProgress += (progress - bootProgress) * 0.35;
      boot.setProgress(bootProgress);
      if (ready && performance.now() - startedAt > 1200) {
        boot.setProgress(1);
        window.setTimeout(() => {
          boot.leave();
          booted = true;
          playMusic(MUSIC[state.value] || '');
          if (live) backend.onReady();
          showFullscreenPrompt();
        }, 250);
        return;
      }
      window.setTimeout(check, 50);
    };
    check();
  };

  // ---------- 启动 ----------
  const start = async () => {
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    wakeCursor();
    if (live) {
      usingDemo.value = false;
      // 先读后端设置和奖池，再建照片墙
      await backend.init(() => state.value);
    } else {
      people.value = demoData ? createDemoPeople(settings.demoPeople) : [];
    }
    render();
    // 字形提前算好，文字第一次出现时不卡
    if (SL.hasDotGlyphs(settings.shapeText)) SL.layoutDotText(settings.shapeText);
    void loadBackgroundImage();
    void loadSounds();
    const instance = new StageEngine();
    engine = instance;
    // 背景图跟着镜头轻微移动
    instance.onCamera = (x, y, scale) => {
      stageBackground.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(5)})`;
    };
    await instance.init(stageHost);
    // 背景图铺在画布后面；画布比例和窗口不一致时，两侧空白也铺，不出黑边
    const paintBackground = () => {
      const url = backgroundImage.value;
      const image = url ? `url(${JSON.stringify(url)})` : '';
      const dim = Math.min(0.9, Math.max(0, Number(settings.backgroundDim) || 0));
      stageBackground.style.backgroundImage =
        image && `linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${dim})), ${image}`;
      viewport.style.backgroundImage = image;
      instance.setBackgroundImage(!!url);
    };
    watch(() => [backgroundImage.value, settings.backgroundDim], paintBackground, {
      immediate: true,
    });
    // 导入配置等改了 config 图片路径时重新读取
    watch(
      () => settings.backgroundImage,
      () => void loadBackgroundImage(),
    );
    instance.setPeople(people.value);
    instance.setExcluded(excludedKeys());
    watchBoot(instance);
    startLoop(null);
    window.setInterval(() => (fps.value = instance.fps), 500);
    // 调试用
    window.__stage = instance;
  };
  start();
})();
