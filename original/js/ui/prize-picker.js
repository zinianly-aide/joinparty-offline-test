/* 切换奖项 / 抽奖区域的小面板（对接后端时按 P 打开） */
(function () {
  'use strict';
  const { h } = SL.dom;
  const { watch } = SL.reactivity;

  const createPrizePicker = (onClose) => {
    const { backend } = SL;
    let busy = false;
    const prizeList = h('div.list');
    const areaList = h('div.list');
    const areaBox = h('div', {}, [h('div.label', { text: '抽奖区域' }), areaList]);
    const el = h('div.prize-picker', {}, [
      h('div.label', { text: '奖项' }),
      prizeList,
      areaBox,
      h('div.tip', { text: '鼠标点选，或按 ↑ ↓ 选择、Enter 确定；按 P 关闭' }),
    ]);

    /** 执行切换；进行中不接受第二次点击 */
    const run = async (action, doneText) => {
      if (busy) return;
      busy = true;
      el.classList.add('busy');
      try {
        await action();
        backend.say(doneText);
      } catch (error) {
        backend.say(error.message || String(error), 'error');
      } finally {
        busy = false;
        el.classList.remove('busy');
        render();
      }
    };

    const option = (id, name, note, on, onclick) =>
      h(on ? 'button.on' : 'button', { 'data-id': id, onclick }, [
        h('span', { text: name }),
        h('em', { text: note }),
      ]);

    const render = () => {
      const { prizes, areas, currentPrizeId } = backend.info.value;
      // 重画后焦点留在原来的选项上
      const focused = el.contains(document.activeElement) ? document.activeElement.dataset.id : '';
      prizeList.replaceChildren(
        ...prizes.map((p) => {
          const id = String(p.prizeId);
          return option(
            `prize-${id}`,
            p.name,
            `剩 ${p.remaining ?? '-'} / ${p.total ?? '-'}`,
            id === currentPrizeId,
            () => run(() => backend.selectPrize(id), `已切换奖项：${p.name}`),
          );
        }),
      );
      areaBox.style.display = areas.length ? '' : 'none';
      const all = { areaId: '', areaName: '全部区域' };
      areaList.replaceChildren(
        ...[all, ...areas].map((a) => {
          const id = String(a.areaId);
          return option(
            `area-${id}`,
            a.areaName || id,
            id ? `在池 ${a.poolCount ?? '-'} 人` : '',
            id === backend.area,
            () => run(() => backend.selectArea(id), `已切换区域：${a.areaName || id}`),
          );
        }),
      );
      if (focused) el.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus();
    };

    /** 键盘：↑ ↓ 移动，P / Esc 关闭；Enter 由浏览器触发当前按钮 */
    const onKey = (event) => {
      if (event.code === 'KeyP' || event.code === 'Escape') {
        event.preventDefault();
        if (!busy) onClose();
        return;
      }
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.code];
      if (!step) return;
      event.preventDefault();
      const buttons = [...el.querySelectorAll('button')].filter((b) => b.offsetParent);
      const at = buttons.indexOf(document.activeElement);
      buttons[(at + step + buttons.length) % buttons.length]?.focus();
    };

    render();
    const unwatch = watch(backend.info, render);
    void backend.loadAreas();
    return {
      el,
      onKey,
      focus: () => el.querySelector('button.on')?.focus(),
      destroy() {
        unwatch();
        el.remove();
      },
    };
  };

  Object.assign(SL, { createPrizePicker });
})();
