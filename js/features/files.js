// Idea files: open, drop, export, and follow a folder so a coding agent's edits show up by themselves.
(function () {
  'use strict';
  const { el } = BS;
  const CHECK_EVERY = 2000, BIGGEST = 2000000;

  BS.features.add('files', {
    init(app) {
      // Returns the saved record, or null if the file had problems.
      async function bring(file, id, open) {
        if (file.size > BIGGEST) { app.toast(`${file.name} is too big. Ideas can be up to 2 MB.`); return null; }
        const result = BS.parse(await file.text());
        if (!result.ok) {
          app.toast(`${file.name}: ${result.errors[0]}${result.errors.length > 1 ? ` (and ${result.errors.length - 1} more)` : ''}`,
            { label: 'Copy problems', run: () => app.copy(`${file.name} has these problems:\n${result.errors.map((e) => `- ${e}`).join('\n')}`, 'Problems copied.') });
          return null;
        }
        try {
          const same = app.record && app.record.id === id;
          BS.build(result.idea); // never save something that cannot be built
          const record = BS.library.save(result.idea, id);
          if (open || same) app.open(record.id, { keepCamera: same });
          if (result.notes.length && (open || same)) app.toast(`${file.name}: ${result.notes.slice(0, 3).join(' ')}`);
          return record;
        } catch (e) { app.toast(e.message); return null; }
      }

      const picker = el('input', { type: 'file', accept: '.json,application/json', multiple: true, hidden: true });
      picker.addEventListener('change', async () => {
        for (const file of [...picker.files]) await bring(file, undefined, true);
        picker.value = '';
      });
      app.slots.libraryButtons.append(el('button', { text: 'Open file', onclick: () => picker.click() }), picker);

      window.addEventListener('dragover', (e) => e.preventDefault());
      window.addEventListener('drop', async (e) => {
        e.preventDefault();
        for (const file of [...e.dataTransfer.files]) if (file.name.endsWith('.json')) await bring(file, undefined, true);
      });

      app.slots.actions.append(el('button', { text: 'Export', onclick: () => {
        const { idea } = app.record, url = URL.createObjectURL(new Blob([JSON.stringify(idea, null, 1)], { type: 'application/json' }));
        el('a', { href: url, download: `${idea.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'idea'}.json` }).click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      } }));

      // Following a folder is read-only, and only Chrome and Edge can do it.
      if (!window.showDirectoryPicker) return;
      const follow = el('button', { text: 'Follow folder', title: 'Pick the ideas folder. Changes made there show up here by themselves.', 'aria-pressed': 'false' });
      let folder = null, seen = new Map(), timer = 0;
      const stop = (why) => {
        clearTimeout(timer);
        folder = null;
        follow.textContent = 'Follow folder';
        follow.setAttribute('aria-pressed', 'false');
        if (why) app.toast(why);
      };
      async function scan(first) {
        const current = folder;
        if (!current) return;
        try {
          for await (const entry of current.values()) {
            if (folder !== current) return;
            if (entry.kind !== 'file' || !entry.name.endsWith('.json')) continue;
            const file = await entry.getFile();
            if (seen.get(entry.name) === file.lastModified) continue;
            seen.set(entry.name, file.lastModified);
            const id = `file-${entry.name}`, known = BS.library.get(id);
            if (first && known && known.saved >= file.lastModified) continue;
            await bring(file, id, !first);
          }
        } catch (e) { stop('That folder cannot be read any more.'); return; }
        if (folder === current) timer = setTimeout(() => scan(false), CHECK_EVERY);
      }
      follow.addEventListener('click', async () => {
        if (folder) { stop('Stopped following the folder.'); return; }
        try { folder = await window.showDirectoryPicker({ mode: 'read' }); } catch (e) { return; }
        seen = new Map();
        follow.textContent = `Following ${folder.name}`;
        follow.setAttribute('aria-pressed', 'true');
        scan(true);
      });
      app.slots.libraryButtons.append(follow);
    },
  });
})();
