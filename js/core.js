// The shared base: every other file adds to window.BS.
// Plain scripts are used instead of modules so index.html works by double-clicking it.
(function () {
  'use strict';

  // A named list that other files add to. Blocks, build steps, landscapes and features all use one.
  function registry(label) {
    const items = new Map();
    return {
      add(name, item) {
        if (items.has(name)) throw new Error(`There is already a ${label} called "${name}"`);
        const entry = { ...item, name, id: items.size };
        items.set(name, entry);
        return entry;
      },
      get: (name) => items.get(name),
      has: (name) => items.has(name),
      names: () => [...items.keys()],
      all: () => [...items.values()],
    };
  }

  const listeners = new Map();
  const on = (event, fn) => {
    if (!listeners.has(event)) listeners.set(event, []);
    listeners.get(event).push(fn);
  };
  const emit = (event, data) => (listeners.get(event) || []).forEach((fn) => fn(data));

  // Makes an element. Text always goes in as text, never as HTML, so an idea cannot inject markup.
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (value === undefined || value === null || value === false) continue;
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'text') node.textContent = value;
      else if (key === 'value') node.value = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return node;
  }

  // The same three numbers always give the same result from 0 to 1, so worlds look identical every time.
  function hash(x, y, z) {
    let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smooth = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

  window.BS = {
    FORMAT: 1,
    registry, on, emit, el, hash, clamp, smooth,
    textures: registry('texture'),
    blocks: registry('block'),
    ops: registry('build step'),
    terrains: registry('landscape'),
    packs: registry('world pack'),
    worlds: registry('ready-made world'),
    features: registry('feature'),
  };
})();
