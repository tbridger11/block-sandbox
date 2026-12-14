// The list on the left: search, new idea, and every saved idea with the newest at the top.
(function () {
  'use strict';
  const { el } = BS;

  function ago(time) {
    const minutes = Math.round((Date.now() - time) / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} min ago`;
    if (minutes < 60 * 24) return `${Math.round(minutes / 60)} h ago`;
    const days = Math.round(minutes / 1440);
    return days === 1 ? 'yesterday' : days < 30 ? `${days} days ago` : new Date(time).toLocaleDateString();
  }

  BS.features.add('library', {
    init(app) {
      const search = el('input', { type: 'search', placeholder: 'Search ideas', 'aria-label': 'Search ideas', oninput: draw });
      const list = el('ul', { class: 'ideas' });
      const row = el('div', { class: 'row' }, el('button', { class: 'main', text: 'New idea', onclick: () => edit(null) }));
      const github = (inside) => el('a', { href: 'https://github.com/tbridger11', target: '_blank', rel: 'noopener noreferrer' }, inside);
      const logo = github(el('img', { src: 'images/logo.png', alt: 'tbridger11 on GitHub', width: 64, height: 64 }));
      app.slots.library.append(el('div', { class: 'title' }, logo, el('div', {}, el('h1', { text: 'Block Sandbox' }), github('tbridger11 on GitHub'))), search, row, list);
      app.slots.libraryButtons = row;

      function draw() {
        const found = BS.library.list(search.value);
        list.replaceChildren(...found.map((r) => {
          const n = r.idea.parts.length, open = app.record && app.record.id === r.id;
          return el('li', {}, el('button', { class: 'idea', 'aria-current': open ? 'true' : null, onclick: () => app.open(r.id) },
            el('strong', { text: r.idea.name }),
            el('small', { text: [r.pinned ? 'Pinned' : null, n ? `${n} part${n === 1 ? '' : 's'}` : 'Just an idea', ago(r.saved)].filter(Boolean).join(' · ') })));
        }));
        if (found.length) return;
        list.append(BS.library.count()
          ? el('li', { class: 'quiet', text: 'No ideas match that search.' })
          : el('li', { class: 'quiet' }, 'Nothing saved yet. ', el('button', { text: 'Bring back the examples', onclick: () => BS.library.addExamples() })));
      }

      // The form for a new idea, and for changing the words on an old one.
      function edit(record) {
        const idea = record ? record.idea : { name: '', summary: '', tags: [], world: { terrain: 'hills' }, parts: [], tour: [] };
        const name = el('input', { value: idea.name, maxlength: 80, required: true });
        const summary = el('textarea', { rows: 5, maxlength: 1000, value: idea.summary, placeholder: 'A lighthouse on a cliff, with a spiral staircase and a keeper’s cottage…' });
        const tags = el('input', { value: idea.tags.join(', '), placeholder: 'castle, snow' });
        const land = el('select', {}, BS.terrains.all().map((t) => el('option', { value: t.name, text: `${t.name[0].toUpperCase()}${t.name.slice(1)}: ${t.help}` })));
        land.value = idea.world.terrain;
        const problem = el('p', { class: 'problem', role: 'alert' });
        const save = () => {
          const checked = BS.check({ ...idea, name: name.value, summary: summary.value, tags: tags.value.split(','), world: { ...idea.world, terrain: land.value } });
          if (!checked.ok) { problem.textContent = name.value.trim() ? checked.errors.join(' ') : 'Give the idea a name first.'; name.focus(); return; }
          if (!app.keep(checked.idea, record ? record.id : undefined)) return;
          box.close();
          if (!record && app.buildWithAI) app.buildWithAI(); // a new idea is empty, so the next step is building it
        };
        const box = app.dialog(record ? 'Edit idea' : 'New idea', el('div', { class: 'form' },
          el('label', {}, 'Name', name), el('label', {}, 'What should it be?', summary), el('label', {}, 'Tags, split by commas', tags), el('label', {}, 'Landscape', land), problem),
        [el('button', { text: 'Cancel', onclick: () => box.close() }), el('button', { class: 'main', text: 'Save idea', onclick: save })]);
        name.focus();
      }

      app.editIdea = edit;
      BS.on('library', draw);
      BS.on('open', draw);
      draw();
    },
  });
})();
