// The buttons over the 3D view: whole build, night, and a height slider for building layer by layer.
(function () {
  'use strict';
  const { el } = BS;

  BS.features.add('view-tools', {
    init(app) {
      const night = el('button', { text: 'Night', 'aria-pressed': 'false', onclick: () => {
        app.night = app.night > 0.5 ? 0 : 1;
        night.setAttribute('aria-pressed', String(app.night === 1));
        app.redraw();
      } });
      const reset = el('button', { text: 'Whole build', onclick: () => {
        if (!app.result) return;
        if (app.view.only !== null || app.view.top !== null) { app.view = { only: null, top: null }; app.refresh(); }
        app.lookAt(app.result.whole, null);
      } });
      const label = el('output', { text: 'All layers' });
      const slider = el('input', { type: 'range', 'aria-label': 'Show layers up to this height' });
      let timer = 0;
      slider.addEventListener('input', () => {
        const top = Number(slider.value) >= Number(slider.max) ? null : Number(slider.value);
        label.textContent = top === null ? 'All layers' : `Up to layer ${top + 1}`;
        clearTimeout(timer);
        timer = setTimeout(() => { app.view.top = top; app.refresh(); }, 50);
      });
      app.slots.tools.append(reset, night, el('label', { class: 'layers' }, slider, label));

      BS.on('view', () => {
        if (app.view.top !== null) return;
        clearTimeout(timer);
        slider.min = Math.min(0, app.result.whole.min[1]);
        slider.max = app.result.whole.max[1];
        slider.value = slider.max;
        label.textContent = 'All layers';
      });
    },
  });
})();
