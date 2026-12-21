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
    backgroundImage,
    loadBackgroundImage,
    loadSounds,
    startRoll,
    stopRoll,
    refreshRoll,
    backend,
  } = SL;
  /** 对接后端：名单、结果以后端为准，演示控制全部禁用 */
  const live = backend.active;

  const panelOpen = ref(false);
  const cursorHidden = ref(false);
  const fps = ref(60);
  const importMessage = ref('');
  const windowSize = ref({ w: window.innerWidth, h: window.innerHeight });
  /** 用的是演示名单还是导入的名单 */
  const usingDemo = ref(true);

  let engine = null;
  let cursorTimer = 0;

  const { state, winners, startLoop, pressButton, abort, onRevealDone, jumpTo } = useShow(
    () => engine,
  );

  const showBoard = () => state.value === 'reveal' || state.value === 'done';
  const roundKey = () => winners.value.map((p) => p.key).join(',');

  // ---------- 页面骨架 ----------
  const stageHost = h('div.stage');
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
    if (live) return;
    usingDemo.value = true;
    people.value = createDemoPeople(settings.demoPeople);
    resetWinners();
    importMessage.value = '';
  };

  const onCsv = (text) => {
    if (live) return;
    const list = parsePeopleCsv(text);
    if (!list.length) {
      importMessage.value = '没有读到有效名单：需要六位工号';
      return;
    }
    usingDemo.value = false;
    people.value = list;
    resetWinners();
    importMessage.value = `已导入 ${list.length} 人`;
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
      settings.backgroundDim,
      settings.ringColor,
      settings.renderScale,
      settings.quality,
    ],
    () => engine?.applyEffects(),
  );

  // ---------- 音效 ----------
  watch(
    () => state.value,
    (now, before) => {
      if (now === 'rolling') startRoll();
      else if (before === 'rolling') stopRoll();
    },
  );
  watch(
    () => [settings.sound, settings.soundVolume, settings.rollSoundOn, settings.rollSoundVolume],
    () => refreshRoll(),
  );
  // config 音频路径变了（导入配置）重新读取
  watch(
    () => [settings.rollSound, settings.flipSound, settings.winSound],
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
    prizeName: settings.prizeName,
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
    // 出错提示停留久一点；等待结果的提示一直显示到有结果
    if (!text.startsWith('等待')) {
      toastTimer = window.setTimeout(() => backend.say(''), level === 'error' ? 8000 : 4000);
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
        h('div.desc', { html: '大屏演出建议全屏显示。<br />之后也可以随时按 F 键切换全屏。' }),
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

  // ---------- 键盘 / 翻页笔 ----------
  const onKey = (event) => {
    const target = event.target;
    if (target && /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
    if (event.repeat) return;
    // 询问框打开时只处理确认 / 取消
    if (fsPrompt) {
      event.preventDefault();
      if (['Enter', 'NumpadEnter', 'Space'].includes(event.code)) enterFullscreen();
      else if (event.code === 'Escape') closeFullscreenPrompt();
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
  const boot = createBootLoader();
  frame.append(boot.el);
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
      people.value = createDemoPeople(settings.demoPeople);
    }
    render();
    void loadBackgroundImage();
    void loadSounds();
    const instance = new StageEngine();
    engine = instance;
    await instance.init(stageHost);
    watch(backgroundImage, (canvas) => instance.setBackgroundImage(canvas), { immediate: true });
    // 画布比例和窗口不一致时，两侧空白也铺背景图，不出黑边
    let barsUrl = '';
    const paintBars = (canvas) => {
      if (barsUrl) URL.revokeObjectURL(barsUrl);
      barsUrl = '';
      viewport.style.backgroundImage = '';
      if (!canvas) return;
      canvas.toBlob(
        (blob) => {
          if (!blob || backgroundImage.value !== canvas) return;
          barsUrl = URL.createObjectURL(blob);
          viewport.style.backgroundImage = `url(${barsUrl})`;
        },
        'image/jpeg',
        0.85,
      );
    };
    watch(backgroundImage, paintBars, { immediate: true });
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
