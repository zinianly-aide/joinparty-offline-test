/* 工号翻牌面板 */
(function () {
  'use strict';
  const { h } = SL.dom;
  const { createFlipDigit } = SL;

  /**
   * 工号翻牌面板：左边待揭晓的几位，右边后三位（六位工号即左右各三位）。
   * 尺寸按 --p（面板宽度）缩放，超过六位时每一位按 --fs 缩小。
   */
  const createFlipBoard = (digits, tones, width) => {
    const flaps = digits.map((d, n) => createFlipDigit(d, tones[n]));
    const split = Math.max(1, digits.length - 3);
    const el = h(
      'div.flip-board',
      { style: { '--p': `${width}px`, '--fs': String(Math.min(1, 6 / digits.length)) } },
      [
        h(
          'div.group',
          {},
          flaps.slice(0, split).map((f) => f.el),
        ),
        h('div.divider', {}, [h('i')]),
        h(
          'div.group',
          {},
          flaps.slice(split).map((f) => f.el),
        ),
      ],
    );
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
