/* show */
(function () {
  'use strict';
  const { ref, shallowRef } = SL.reactivity;
  const { settings } = SL;
  const { pickWinners } = SL;
  const STATE_LABEL = {
    loop: '待机照片墙',
    rolling: '抽奖中',
    stopping: '停止中',
    reveal: '揭晓中',
    done: '结果定格',
  };
  const SEGMENT = {
    text: () => settings.textSeconds,
    sphere: () => settings.sphereSeconds,
    helix: () => settings.helixSeconds,
    giant: () => settings.giantSeconds,
  };
  /** 揭晓时背景速度，最多 1.3 倍 */
  const REVEAL_ENERGY = () => Math.min(1.3, 1 + (Math.max(1, settings.rollBoost) - 1) * 0.5);
  const LOOP_KINDS = ['text', 'sphere', 'helix', 'giant'];
  const useShow = (engine) => {
    const state = ref('loop');
    const winners = shallowRef([]);
    const stageKind = ref(null);
    let timer = 0;
    let textShown = false;
    let lastButton = 0;
    /** 随机顺序的待抽列表 */
    let bag = [];
    let lastKind = null;
    const drawRandom = () => {
      if (!bag.length) {
        bag = [...LOOP_KINDS];
        for (let n = bag.length - 1; n > 0; n--) {
          const m = Math.floor(Math.random() * (n + 1));
          [bag[n], bag[m]] = [bag[m], bag[n]];
        }
        // 避免和上一个重复
        if (bag[bag.length - 1] === lastKind)
          [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
      }
      return bag.pop();
    };
    /** 切到目标图案用的过渡 */
    const edgeTo = (to, from) => {
      switch (to) {
        case 'text':
          return 'giantToText';
        case 'sphere':
          return from === 'text' ? 'textToSphere' : 'giantToSphere';
        case 'helix':
          return 'sphereToHelix';
        case 'giant':
          return 'helixToGiant';
      }
    };
    const enter = (kind, edge) => {
      const e = engine();
      if (!e) return;
      const spec = edge
        ? settings.transitions[edge]
        : { type: 'dissolve', duration: 1.6, stagger: 0.5, easing: 'smooth' };
      e.show(kind, spec);
      stageKind.value = kind;
      clearTimeout(timer);
      if (kind === 'backdrop') return;
      lastKind = kind;
      const hold = (spec.duration + Math.max(0.5, SEGMENT[kind]())) * 1000;
      timer = window.setTimeout(() => advance(kind), hold);
    };
    /** 下一段 */
    const advance = (kind) => {
      if (settings.shapeOrder === 'random') {
        const next = drawRandom();
        return enter(next, edgeTo(next, kind));
      }
      switch (kind) {
        case 'text':
          return enter('sphere', 'textToSphere');
        case 'sphere':
          return enter('helix', 'sphereToHelix');
        case 'helix':
          return enter('giant', 'helixToGiant');
        case 'giant':
          return settings.textEveryCycle
            ? enter('text', 'giantToText')
            : enter('sphere', 'giantToSphere');
      }
    };
    /** 开始照片墙循环 */
    let rollWait = 0;
    const cancelRollWait = () => {
      clearTimeout(rollWait);
      rollWait = 0;
    };
    const startRollWhenSettled = () => {
      cancelRollWait();
      const tick = () => {
        if (state.value !== 'rolling') return;
        const e = engine();
        if (e?.transitioning) {
          rollWait = window.setTimeout(tick, 30);
          return;
        }
        rollWait = 0;
        e?.setEnergy(Math.max(1, settings.rollBoost));
      };
      tick();
    };
    const startLoop = (edge) => {
      cancelRollWait();
      state.value = 'loop';
      winners.value = [];
      engine()?.setFrozen(false);
      engine()?.setEnergy(1);
      if (settings.shapeOrder === 'random') {
        let next = drawRandom();
        // 从不同的图案开始
        if (next === lastKind) next = drawRandom();
        enter(next, edge);
        return;
      }
      if (!textShown || settings.textEveryCycle) {
        textShown = true;
        enter('text', edge);
      } else {
        enter('sphere', edge);
      }
    };
    /** 按钮：开始 / 停止 / 下一轮 */
    const pressButton = () => {
      const now = performance.now();
      if (now - lastButton < settings.buttonDebounceMs) return;
      lastButton = now;
      switch (state.value) {
        case 'loop':
          // 过渡中则等过渡结束再加速
          clearTimeout(timer);
          state.value = 'rolling';
          startRollWhenSettled();
          return;
        case 'rolling':
          return stop();
        case 'done':
          // 重新洗牌
          engine()?.reshuffle();
          return startLoop('backToLoop');
        default:
          return;
      }
    };
    const stop = async () => {
      cancelRollWait();
      state.value = 'stopping';
      let list;
      try {
        list = await SL.mockDraw(Math.min(10, Math.max(1, settings.winnerCount)));
      } catch(e) {
        state.value = 'rolling';
        alert('Mock API failed; retry the same round: '+e.message);
        return;
      }
      if (!list.length) {
        // 没人可抽
        state.value = 'loop';
        engine()?.setEnergy(1);
        return;
      }
      winners.value = list;
      state.value = 'stopping';
      clearTimeout(timer);
      // 冻结背景，降速
      const e = engine();
      e?.setFrozen(true);
      e?.setEnergy(REVEAL_ENERGY());
      timer = window.setTimeout(() => {
        state.value = 'reveal';
      }, 450);
    };
    const onRevealDone = () => {
      if (state.value !== 'reveal') return;
      state.value = 'done';
      engine()?.setEnergy(1);
      SL.mockSync().catch(e=>alert('Pool sync failed: '+e.message));
    };
    /** 中止本轮 */
    const abort = () => {
      if (state.value === "stopping" || state.value === "reveal") return;
      clearTimeout(timer);
      startLoop('backToLoop');
    };
    /** 跳到指定图案 */
    const jumpTo = (kind) => {
      if (state.value !== 'loop' && state.value !== 'rolling') return;
      const edge = {
        text: 'giantToText',
        sphere: 'giantToSphere',
        helix: 'sphereToHelix',
        giant: 'helixToGiant',
      };
      if (state.value === 'rolling') {
        // 抽奖中：过渡完再恢复加速
        engine()?.setEnergy(1);
        enter(kind, edge[kind]);
        startRollWhenSettled();
        return;
      }
      enter(kind, edge[kind]);
    };
    const dispose = () => {
      clearTimeout(timer);
      cancelRollWait();
    };
    return {
      state,
      winners,
      stageKind,
      startLoop,
      pressButton,
      abort,
      onRevealDone,
      jumpTo,
      dispose,
    };
  };

  Object.assign(SL, { STATE_LABEL, useShow });
})();
