// The panel on the right: the open idea, each part with its own materials list, and the total.
(function () {
  'use strict';
  const { el } = BS;
  const many = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
  const stacks = (n) => (n < 64 ? '' : `${many(Math.floor(n / 64), 'stack')}${n % 64 ? ` + ${n % 64}` : ''}`);
  const asText = (title, materials) => [title, ...materials.map((m) => `${m.count} x ${m.label}`)].join('\n');

  const table = (materials) => el('ul', { class: 'materials' }, materials.map((m) => el('li', {},
    el('img', { src: BS.picture(m.block), alt: '', width: 24, height: 24 }),
    el('span', { text: m.label }), el('small', { text: stacks(m.count) }), el('b', { text: m.count.toLocaleString() }))));

  BS.features.add('details', {
    init(app) {
      const head = el('div'), actions = el('div', { class: 'row' }), body = el('div');
      app.slots.details.append(head, actions, body);
      app.slots.actions = actions;

      actions.append(
        el('button', { text: 'Edit', onclick: () => app.editIdea(app.record) }),
        el('button', { 'data-pin': true, onclick: () => { app.record = BS.library.pin(app.record.id, !app.record.pinned); drawPin(); } }),
        el('button', { text: 'Duplicate', onclick: () => app.keep({ ...app.record.idea, name: `${app.record.idea.name.slice(0, 74)} copy` }) }),
        el('button', { text: 'Delete', onclick: () => {
          const gone = app.record;
          BS.library.remove(gone.id);
          const next = BS.library.list()[0];
          if (next) app.open(next.id); else app.close();
          app.toast(`Deleted “${gone.idea.name}”.`, { label: 'Undo', run: () => { BS.library.restore(gone); app.open(gone.id); } });
        } }),
      );
      const drawPin = () => { actions.querySelector('[data-pin]').textContent = app.record && app.record.pinned ? 'Unpin' : 'Pin'; };

      function draw() {
        app.slots.details.hidden = !app.record;
        if (!app.record) return;
        const { idea } = app.record, { parts, materials, total } = app.result;
        drawPin();
        head.replaceChildren(el('h2', { text: idea.name }), el('p', { text: idea.summary }),
          idea.tags.length ? el('p', { class: 'quiet', text: idea.tags.map((t) => `#${t}`).join(' ') }) : '');
        if (!parts.length) {
          body.replaceChildren(el('ol', { class: 'stages' },
            el('li', { class: 'done' }, el('strong', { text: `World: ${BS.worldTitle(idea.world)}` }), el('span', { class: 'quiet', text: 'Drag to look around. Press World to pick another one.' })),
            el('li', { 'aria-current': 'step' }, el('strong', { text: 'Build on it' }), el('span', { class: 'quiet', text: 'Press Build with AI and say what you want. Any AI chat works.' }))));
          return;
        }
        body.replaceChildren(
          el('h3', { text: 'Parts' }),
          ...parts.map((part, i) => {
            const only = el('button', { text: 'Show only this part', 'aria-pressed': 'false', 'data-only': i, onclick: () => {
              app.view.only = app.view.only === i ? null : i;
              app.view.bare = app.view.only === i && part.buried; // lift the land off cellars and tunnels
              app.refresh();
              if (app.view.bare) app.lookAt(part, i);
            } });
            const spot = idea.tour.find((s) => s.part === part.name && s.from);
            const inside = spot ? el('button', { text: 'Look inside', onclick: () => {
              if (app.view.only !== null || app.view.top !== null) { app.view = { only: null, top: null }; app.refresh(); }
              app.camera.standAt(spot.from, spot.look);
            } }) : null;
            const block = el('details', { name: 'part' }, el('summary', {}, el('span', { text: part.name }), el('small', { text: many(part.total, 'block') })),
              part.notes ? el('p', { text: part.notes }) : null,
              el('div', { class: 'row' }, inside, only, el('button', { text: 'Copy list', onclick: () => app.copy(asText(part.name, part.materials), 'Materials list copied.') })),
              table(part.materials));
            block.addEventListener('toggle', () => {
              if (block.open) { if (!app.pose) app.lookAt(part, i); } else if (app.view.only === i) { app.view.only = null; app.view.bare = false; app.refresh(); }
            });
            return block;
          }),
          el('h3', { text: 'Whole build' }),
          el('div', { class: 'row' }, el('span', { text: many(total, 'block') }), el('button', { text: 'Copy list', onclick: () => app.copy(asText(idea.name, materials), 'Materials list copied.') })),
          table(materials),
        );
      }
      BS.on('open', draw);
      BS.on('view', () => body.querySelectorAll('[data-only]').forEach((b) => b.setAttribute('aria-pressed', String(app.view.only === Number(b.dataset.only)))));
    },
  });
})();
