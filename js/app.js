// Ties everything together. Features get this "app" object and use it to add buttons and react to changes.
//
//   app.record / app.result   the open idea, and the world built from it
//   app.open(id)              open an idea          app.refresh()  redraw after changing app.view
//   app.slots                 places for buttons and panels
//   app.changed(x, y, z)      redraw after changing one block of app.result.world
//   app.preview(cell, block)  show a see-through block at a cell, or hide it with null
//   app.mark(groups)          make blocks glow red
//   app.toast, app.dialog     messages and pop-ups
//   BS.on('open' | 'library' | 'view' | 'grab', fn)   things a feature can listen for
(function () {
  'use strict';
  const { el } = BS;

  function start() {
    const $ = (id) => document.getElementById(id);
    const canvas = $('canvas'), message = $('message');
    let renderer;
    try { renderer = new BS.Renderer(canvas); } catch (e) {
      message.textContent = e.message;
      return;
    }

    let waiting = false;
    const app = {
      canvas,
      record: null,
      result: null,
      view: { only: null, top: null },
      night: 0,
      pose: null, // set by the tour to take over the camera
      slots: { library: $('library'), details: $('details'), tools: $('tools'), stage: $('stage') },
      redraw() {
        if (waiting) return;
        waiting = true;
        requestAnimationFrame(() => { waiting = false; renderer.draw(app.pose || app.camera.pose(), app.night, !app.pose); });
      },
      refresh() {
        if (!app.result) return;
        renderer.setWorld(app.result.world, app.view);
        BS.emit('view');
        app.redraw();
      },
      changed(x, y, z) { renderer.update(app.result.world, x, y, z); app.redraw(); },
      preview(cell, block) { renderer.preview(cell, block); app.redraw(); },
      // Makes groups of blocks glow red. The tour hides the glow.
      mark(groups, picked) { renderer.mark(app.result.world, groups, picked); app.redraw(); },
      aspect: () => canvas.clientWidth / Math.max(1, canvas.clientHeight),
      lookAt(box, part, ms) { app.camera.flyTo(BS.bestView(app.result.world, box, part, app.aspect()), ms); },

      // Shows the whole build, or the whole world while nothing is built. A world made from a screenshot is seen from the same side as the picture.
      lookHome(ms) {
        if (app.result.parts.length) { app.lookAt(app.result.whole, null, ms); return; }
        const { w, d } = app.result.world, [, high] = app.record.idea.world.size;
        app.camera.flyTo({ target: [0, 0, 0], yaw: app.record.idea.world.terrain === 'map' ? 0 : 0.75, pitch: 0.55, dist: Math.max(Math.hypot(w, d) * 0.62 * Math.max(1, 1.3 / app.aspect()), high * 0.8) }, ms);
      },

      open(id, { keepCamera = false } = {}) {
        const record = BS.library.get(id);
        if (!record) return;
        let result;
        try { result = BS.build(record.idea); } catch (e) { app.toast(e.message); return; }
        Object.assign(app, { record, result, view: { only: null, top: null }, pose: null });
        message.hidden = true;
        BS.emit('open', record);
        try { app.refresh(); } catch (e) { app.toast(e.message); return; } // too big to draw. It can still be deleted
        if (!keepCamera) app.lookHome(0);
        if (result.warnings.length) app.toast(result.warnings.join(' '));
      },
      close() {
        Object.assign(app, { record: null, result: null });
        message.hidden = false;
        message.textContent = 'Pick an idea, or make a new one.';
        BS.emit('open', null);
      },
      // Saves and shows an idea. Returns its record, or null if it could not be saved.
      keep(idea, id, options) {
        try {
          BS.build(idea); // stops here if it cannot be built, so a good idea is never replaced by a broken one
          const record = BS.library.save(idea, id);
          app.open(record.id, options);
          return record;
        } catch (e) { app.toast(e.message); return null; }
      },

      toast(text, action) {
        const note = el('div', { class: 'toast' }, el('span', { text }));
        const close = () => note.remove();
        if (action) note.append(el('button', { text: action.label, onclick: () => { close(); action.run(); } }));
        $('toasts').append(note);
        while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
        setTimeout(close, action ? 10000 : 6000);
      },
      dialog(title, body, buttons) {
        const box = el('dialog', { 'aria-label': title }, el('h2', { text: title }), body, el('div', { class: 'row end' }, buttons));
        box.addEventListener('close', () => box.remove());
        document.body.append(box);
        box.showModal();
        return box;
      },
      async copy(text, done) {
        try { await navigator.clipboard.writeText(text); app.toast(done); } catch (e) {
          const area = el('textarea', { rows: 12, readonly: true, value: text, 'aria-label': 'Text to copy' });
          app.dialog('Copy this text', area, [el('button', { text: 'Close', onclick: (ev) => ev.target.closest('dialog').close() })]);
          area.select();
        }
      },
    };
    app.camera = new BS.Camera(canvas, app.redraw);

    if (!BS.library.load()) app.toast('This browser could not save everything. Its storage may be full or blocked.');
    for (const feature of BS.features.all()) {
      try { feature.init(app); } catch (e) { console.error(`The "${feature.name}" feature did not start:`, e); }
    }
    new ResizeObserver(app.redraw).observe(canvas);
    canvas.addEventListener('webglcontextlost', () => { message.hidden = false; message.textContent = 'The 3D view stopped. Reload the page to bring it back.'; });

    const first = BS.library.list()[0];
    if (first) app.open(first.id); else app.close();
    BS.app = app;
  }

  BS.start = start;
})();
