// AI Eyes: shows what js/inspect.js found in the open build, makes it glow red, and helps you send it back to the AI.
(function () {
  'use strict';
  const { el } = BS;
  const FEW = 6; // problems listed before "Show all"

  BS.features.add('eyes', {
    init(app) {
      const box = el('section', { class: 'eyes', 'aria-label': 'AI Eyes' });
      app.slots.actions.after(box);
      let report = null, picked = null, glow = true, everything = false;

      const paint = () => app.mark(glow && report ? report.problems.map((p) => p.cells) : [], glow ? picked : null);
      function show(i) {
        picked = i;
        glow = true;
        if (app.view.only !== null || app.view.top !== null) { app.view = { only: null, top: null }; app.refresh(); }
        const { min, max } = report.problems[i].box;
        app.lookAt({ min, max: max.map((v) => v + 1) }, null);
        draw();
      }

      function draw() {
        paint();
        const { problems, total } = report, scores = app.record.scores || [], listed = everything ? problems : problems.slice(0, FEW);
        box.replaceChildren(
          el('h3', { text: 'AI Eyes' }),
          el('p', { class: total ? 'problem' : 'fine', text: total ? `${total} ${total === 1 ? 'problem' : 'problems'} found` : 'No problems found' }),
          scores.length > 1 ? el('p', { class: 'quiet', text: `Problems so far: ${scores.join(' → ')}` }) : '',
          total ? el('ul', {}, listed.map((p, i) => el('li', {}, el('button', { 'aria-pressed': String(picked === i), onclick: () => show(i) }, el('strong', { text: p.title }), el('small', { text: p.detail }))))) : '',
          total ? el('div', { class: 'row' },
            el('button', { class: 'main', text: 'Fix with AI', onclick: () => app.buildWithAI(report) }),
            el('button', { text: 'Red glow', 'aria-pressed': String(glow), onclick: () => { glow = !glow; draw(); } }),
            problems.length > FEW ? el('button', { text: everything ? 'Show fewer' : `Show all ${problems.length}`, onclick: () => { everything = !everything; draw(); } }) : null) : '',
        );
      }

      BS.on('open', (record) => {
        report = null;
        picked = null;
        everything = false;
        box.hidden = !record || !app.result.parts.length;
        if (!record) return;
        app.mark([], null);
        if (box.hidden) return;
        box.replaceChildren(el('h3', { text: 'AI Eyes' }), el('p', { class: 'quiet', text: 'Looking at the build…' }));
        const { result } = app;
        // Waits a moment, so the build is on screen before the checks start.
        setTimeout(() => {
          if (app.result !== result) return;
          report = BS.inspect(record.idea, result);
          try { app.record = BS.library.score(record.id, report.total); } catch (e) { console.warn('The number of problems was not saved:', e.message); }
          draw();
        }, 60);
      });
    },
  });
})();
