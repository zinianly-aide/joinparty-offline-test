/* 工号翻牌面板 */
(function () {
  'use strict';
  const { h } = SL.dom;
  const { createFlipDigit } = SL;

  /**
   * 六位工号翻牌面板，左右各三位。
   * 尺寸按 --p（面板宽度）缩放。
   */
  const createFlipBoard = (digits, tones, width) => {
    const flaps = digits.map((d, n) => createFlipDigit(d, tones[n]));
    const el = h('div.flip-board', { style: { '--p': `${width}px` } }, [
      h(
        'div.group',
        {},
        flaps.slice(0, 3).map((f) => f.el),
      ),
      h('div.divider', {}, [h('i')]),
      h(
        'div.group',
        {},
        flaps.slice(3).map((f) => f.el),
      ),
    ]);
    return {
      el,
      setDigits(list) {
        list.forEach((d, n) => flaps[n].setValue(d));
      },
      setTones(list) {
        list.forEach((t, n) => flaps[n].setTone(t));
      },
      setWidth(w) {
        el.style.setProperty('--p', `${w}px`);
      },
    };
  };

  Object.assign(SL, { createFlipBoard });
})();
