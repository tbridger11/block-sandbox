// The hotbar and the block picker, for building by hand (see js/features/fly.js).
// Nine slots along the bottom of the view. The picker shows every block with its picture and a search box.
//
//   app.hotbar.block()      the name of the block in the chosen slot
//   app.hotbar.choose(n)    choose slot n (0 to 8)
//   app.hotbar.put(name)    put a block in the chosen slot
//   app.hotbar.open()       open the picker
//   app.hotbar.swing()      swing the hand that holds the block
//   BS.on('held', fn)       the block in hand changed
(function () {
  'use strict';
  const { el, blocks } = BS;
  const KEY = 'block-sandbox:hotbar', SLOTS = 9;
  const START = ['grass', 'dirt', 'stone', 'cobble', 'planks', 'log', 'glass', 'stone_bricks', 'leaves'];

  // Decides whether a block shows up for what was typed in the search box.
  // block has name (like "dark_planks") and label (like "Dark planks"). words is the search in lower case, split on spaces.
  function blockMatches(block, words) {
    // Every word must start a word of the label or the name, so "dark plank" narrows down, "lan" finds lanterns
    // but not planks, and "red_sand" works too.
    const starts = `${block.label} ${block.name}`.toLowerCase().split(/\s+/);
    return words.every((word) => starts.some((start) => start.startsWith(word)));
  }

  // A picture of one texture, for the faces of the block in your hand.
  const faces = new Map();
  const facePicture = (id) => {
    if (!faces.has(id)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 16;
      canvas.getContext('2d').putImageData(new ImageData(BS.pixels(BS.textures.all()[id]), 16, 16), 0, 0);
      faces.set(id, `url(${canvas.toDataURL()})`);
    }
    return faces.get(id);
  };

  const choosable = () => blocks.all().filter((b) => b.name !== 'air');

  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      if (Array.isArray(saved) && saved.length === SLOTS) return saved.map((n, i) => (typeof n === 'string' && blocks.has(n) && n !== 'air' ? n : START[i]));
    } catch (e) { console.warn('The hotbar could not be read, so it starts fresh.'); }
    return START.slice();
  }

  BS.features.add('inventory', {
    init(app) {
      const slots = load();
      let chosen = 0;
      const bar = el('div', { class: 'hotbar', role: 'toolbar', 'aria-label': 'Hotbar', hidden: true });
      const name = el('div', { class: 'held', 'aria-live': 'polite', hidden: true });
      const sides = ['top', 'front', 'right'].map((side) => el('i', { class: side }));
      const flat = el('img', { class: 'flat', alt: '' });
      const hand = el('div', { class: 'hand', hidden: true, 'aria-hidden': 'true' }, el('div', { class: 'cube' }, sides), flat);
      // Shows the chosen block as a cube held in the corner of the view. Plants are held as a flat picture.
      const holdBlock = () => {
        const b = blocks.get(slots[chosen]), plant = b.look === 'plant';
        hand.classList.toggle('plant', plant);
        flat.src = BS.picture(b.name);
        sides.forEach((face, k) => { face.style.backgroundImage = facePicture(b.faces[k === 0 ? 0 : 1]); });
        BS.emit('held', b.name);
      };

      const save = () => { try { localStorage.setItem(KEY, JSON.stringify(slots)); } catch (e) { /* the bar still works for this visit */ } };
      const draw = () => {
        bar.replaceChildren(...slots.map((block, i) => el('button', {
          class: 'slot', title: `${i + 1}: ${blocks.get(block).label}`, 'aria-label': `Slot ${i + 1}, ${blocks.get(block).label}`, 'aria-pressed': String(i === chosen),
          onclick: () => choose(i),
        }, el('img', { src: BS.picture(block), alt: '', width: 32, height: 32 }), el('span', { text: String(i + 1) }))),
        el('button', { class: 'slot more', title: 'All blocks (E)', 'aria-label': 'All blocks', onclick: () => open() }, el('span', { text: '⋯' })));
        name.textContent = blocks.get(slots[chosen]).label;
        holdBlock();
      };
      const choose = (i) => { chosen = ((i % SLOTS) + SLOTS) % SLOTS; draw(); };
      const put = (block) => {
        // Moving a block that is already on the bar swaps it, so the same block is never there twice.
        const had = slots.indexOf(block);
        if (had >= 0 && had !== chosen) slots[had] = slots[chosen];
        slots[chosen] = block;
        save();
        draw();
      };

      function open() {
        BS.emit('picker', true);
        const search = el('input', { type: 'search', placeholder: 'Search blocks, like "brick" or "glass"', 'aria-label': 'Search blocks' });
        const grid = el('ul', { class: 'picker' });
        const count = el('small', { class: 'quiet' });
        const fill = () => {
          const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
          const found = choosable().filter((b) => !words.length || blockMatches(b, words));
          grid.replaceChildren(...found.map((b) => el('li', {}, el('button', {
            title: b.label, 'aria-pressed': String(b.name === slots[chosen]),
            onclick: () => { put(b.name); box.close(); },
          }, el('img', { src: BS.picture(b.name), alt: '', width: 40, height: 40 }), el('span', { text: b.label })))));
          count.textContent = found.length ? `${found.length} block${found.length === 1 ? '' : 's'}. Pick one for slot ${chosen + 1}.` : 'No blocks match that search.';
        };
        search.addEventListener('input', fill);
        search.addEventListener('keydown', (e) => { // Enter takes the first match
          const first = grid.querySelector('button');
          if (e.key === 'Enter' && first) first.click();
        });
        const box = app.dialog('All blocks', el('div', { class: 'form' }, search, count, grid), [el('button', { text: 'Close', onclick: () => box.close() })]);
        box.classList.add('wide');
        box.addEventListener('close', () => BS.emit('picker', false));
        fill();
        search.focus();
      }

      let swingTimer = 0;
      const swing = () => {
        hand.classList.remove('swing');
        void hand.offsetWidth; // starts the swing again if it was already going
        hand.classList.add('swing');
        clearTimeout(swingTimer);
        swingTimer = setTimeout(() => hand.classList.remove('swing'), 250);
      };
      app.hotbar = { block: () => slots[chosen], choose, put, open, swing, step: (by) => choose(chosen + by), show(on) { bar.hidden = name.hidden = hand.hidden = !on; } };
      app.slots.stage.append(hand, name, bar);
      draw();
    },
  });
})();
