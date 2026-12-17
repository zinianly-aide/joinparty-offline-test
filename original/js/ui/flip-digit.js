/* 单个翻牌 */
(function () {
  'use strict';
  const { h } = SL.dom;
  const { playTick } = SL;

  /**
   * 单个翻牌
   * tone：gold 已揭晓，blue 未揭晓 / 后三位
   *
   * 上半片显示新字，下半片显示旧字；
   * 上活页向下翻倒，下活页落下盖住旧字。
   * 换字时重建活页，动画重新播放。
   */
  const createFlipDigit = (value, tone = 'blue', speed = 150) => {
    let prev = value;
    let next = value;

    const topText = h('span', { text: next });
    const bottomText = h('span', { text: prev });
    const topHalf = h('div.half.top', {}, [topText]);
    const bottomHalf = h('div.half.bottom', {}, [bottomText]);
    const leafStyle = { '--flip-ms': `${speed}ms` };

    let topShade = null;
    let bottomShade = null;
    let foldLeaf = null;
    let unfoldLeaf = null;

    const el = h('div.flap', { class: tone }, [topHalf, bottomHalf]);
    const axle = h('div.axle');
    const pins = [h('i.pin.left'), h('i.pin.right')];

    /** 重建活页和阴影 */
    const remount = () => {
      const newTopShade = h('i.shade.top-shade');
      const newBottomShade = h('i.shade.bottom-shade');
      const newFold = h('div.half.top.leaf.fold', { style: leafStyle }, [
        h('span', { text: prev }),
      ]);
      const newUnfold = h('div.half.bottom.leaf.unfold', { style: leafStyle }, [
        h('span', { text: next }),
      ]);
      if (topShade) topShade.replaceWith(newTopShade);
      else topHalf.append(newTopShade);
      if (bottomShade) bottomShade.replaceWith(newBottomShade);
      else bottomHalf.append(newBottomShade);
      if (foldLeaf) {
        foldLeaf.replaceWith(newFold);
        unfoldLeaf.replaceWith(newUnfold);
      } else {
        el.append(newFold, newUnfold, axle, ...pins);
      }
      topShade = newTopShade;
      bottomShade = newBottomShade;
      foldLeaf = newFold;
      unfoldLeaf = newUnfold;
    };
    remount();

    return {
      el,
      setValue(value) {
        if (value === next) return;
        prev = next;
        next = value;
        topText.textContent = next;
        bottomText.textContent = prev;
        remount();
        playTick();
      },
      setTone(t) {
        el.classList.toggle('gold', t === 'gold');
        el.classList.toggle('blue', t !== 'gold');
      },
    };
  };

  Object.assign(SL, { createFlipDigit });
})();
