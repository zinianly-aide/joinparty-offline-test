/*
 * 命名空间和简单的响应式：
 * - ref / shallowRef
 * - reactive：深层代理
 * - watch：值变化时回调，同一轮合并
 */
window.SL = {};
(function () {
  'use strict';

  const watchers = new Set();
  let scheduled = false;

  const flush = () => {
    scheduled = false;
    for (const w of Array.from(watchers)) w.check();
  };
  const trigger = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(flush);
  };

  const REF = Symbol('ref');
  const RAW = Symbol('raw');

  const ref = (initial) => {
    let v = initial;
    return {
      [REF]: true,
      get value() {
        return v;
      },
      set value(next) {
        if (Object.is(next, v)) return;
        v = next;
        trigger();
      },
    };
  };
  const shallowRef = ref;

  const proxies = new WeakMap();
  const reactive = (target) => {
    if (target === null || typeof target !== 'object' || target[RAW]) return target;
    const hit = proxies.get(target);
    if (hit) return hit;
    const proxy = new Proxy(target, {
      get(obj, key, receiver) {
        if (key === RAW) return obj;
        const value = Reflect.get(obj, key, receiver);
        return value !== null && typeof value === 'object' ? reactive(value) : value;
      },
      set(obj, key, value, receiver) {
        const raw = value !== null && typeof value === 'object' && value[RAW] ? value[RAW] : value;
        const old = obj[key];
        const ok = Reflect.set(obj, key, raw, receiver);
        if (!Object.is(old, raw) || Array.isArray(obj)) trigger();
        return ok;
      },
      deleteProperty(obj, key) {
        const ok = Reflect.deleteProperty(obj, key);
        trigger();
        return ok;
      },
    });
    proxies.set(target, proxy);
    return proxy;
  };
  const isReactive = (v) => v !== null && typeof v === 'object' && !!v[RAW];

  /** 深比较快照 */
  const snapshot = (v, deep) => (deep ? JSON.stringify(v) : v);

  const watch = (source, callback, options = {}) => {
    let getter;
    let deep = !!options.deep;
    if (typeof source === 'function') getter = source;
    else if (source && source[REF]) getter = () => source.value;
    else if (isReactive(source)) {
      getter = () => source;
      deep = true;
    } else throw new Error('watch: 不支持的监听对象');

    let oldValue = getter();
    let oldSnap = snapshot(oldValue, deep);
    const w = {
      check() {
        const value = getter();
        let changed;
        if (deep) {
          const snap = snapshot(value, true);
          changed = snap !== oldSnap;
          oldSnap = snap;
        } else if (
          Array.isArray(value) &&
          Array.isArray(oldValue) &&
          typeof source === 'function'
        ) {
          // 数组逐项比较
          changed =
            value.length !== oldValue.length || value.some((x, i) => !Object.is(x, oldValue[i]));
        } else {
          changed = !Object.is(value, oldValue);
        }
        if (!changed) return;
        const prev = oldValue;
        oldValue = value;
        callback(value, prev);
      },
    };
    watchers.add(w);
    if (options.immediate) callback(oldValue, undefined);
    return () => watchers.delete(w);
  };

  SL.reactivity = { ref, shallowRef, reactive, watch };
})();

/* 创建 DOM 元素 */
(function () {
  'use strict';
  /**
   * h('div.a.b', { style: {...}, onclick: fn, text: '...' }, [子元素])
   */
  const h = (tag, props = {}, children = []) => {
    const [name, ...classes] = tag.split('.');
    const el = document.createElement(name || 'div');
    if (classes.length) el.className = classes.join(' ');
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null) continue;
      if (key === 'style') {
        for (const [k, v] of Object.entries(value)) {
          if (k.startsWith('--')) el.style.setProperty(k, v);
          else el.style[k] = v;
        }
      } else if (key === 'text') el.textContent = value;
      else if (key === 'html') el.innerHTML = value;
      else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
      else if (key === 'class') el.className = [el.className, value].filter(Boolean).join(' ');
      else el.setAttribute(key, value);
    }
    for (const child of [].concat(children)) {
      if (child === null || child === undefined || child === false) continue;
      el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return el;
  };
  SL.dom = { h };
})();
