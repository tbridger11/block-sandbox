// Saved ideas. They stay in this browser's own storage. Nothing is sent anywhere.
// To keep ideas somewhere else later, replace the "store" object and leave the rest as it is.
(function () {
  'use strict';
  const PREFIX = 'block-sandbox:idea:', SEEDED = 'block-sandbox:examples-added';

  const scores = (list) => (Array.isArray(list) ? list.filter((n) => Number.isInteger(n) && n >= 0).slice(-12) : []);

  const store = {
    readAll() {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key.startsWith(PREFIX)) continue;
        try {
          const record = JSON.parse(localStorage.getItem(key)), checked = BS.check(record.idea);
          if (checked.ok) out.push({ id: key.slice(PREFIX.length), idea: checked.idea, saved: Number(record.saved) || 0, pinned: record.pinned === true, original: record.original === true, scores: scores(record.scores) });
        } catch (e) { console.warn('Skipped a saved idea that could not be read:', key); }
      }
      return out;
    },
    write(record) {
      const { id, ...rest } = record;
      try { localStorage.setItem(PREFIX + id, JSON.stringify(rest)); } catch (e) {
        throw new Error('This browser has no room left for ideas. Export and delete a few, then try again.');
      }
    },
    erase(id) { try { localStorage.removeItem(PREFIX + id); } catch (e) { console.warn('Saved ideas are blocked in this browser.'); } },
  };

  const records = new Map();
  const newId = () => Date.now().toString(36) + [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const put = (record) => { store.write(record); records.set(record.id, record); BS.emit('library'); return record; };

  const searchable = ({ idea }) => [idea.name, idea.summary, ...idea.tags, ...idea.parts.map((p) => p.name)].join(' ').toLowerCase();

  // Decides which search results come first. A higher number is listed higher, and a tie goes to the newest.
  // record.idea has name, summary, tags (a list) and parts (each with a name). words is the search, in lower case.
  // Each word counts once, for the best place it was found. Starting a word beats being in the middle of one.
  function scoreMatch({ idea }, words) {
    const places = [[idea.name, 8], [idea.tags.join(' '), 4], [idea.parts.map((p) => p.name).join(' '), 2], [idea.summary, 1]]
      .map(([text, worth]) => [` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')}`, text.toLowerCase(), worth]);
    const best = (word) => Math.max(0, ...places.map(([starts, text, worth]) => (starts.includes(` ${word}`) ? worth : text.includes(word) ? worth / 2 : 0)));
    return words.reduce((total, word) => total + best(word), 0);
  }

  BS.library = {
    // Returns false if this browser would not save everything. The examples still open, but only for this visit.
    load() {
      records.clear();
      try { store.readAll().forEach((r) => records.set(r.id, r)); } catch (e) {
        console.warn('Saved ideas could not be read:', e);
        this.addExamples();
        return false;
      }
      // Remembers which examples were added, so new ones show up once and deleted ones stay deleted.
      const before = localStorage.getItem(SEEDED) || '';
      let had = Number(before) >= 2 ? ['spruce-treehouse'] : []; // older versions only kept a count
      if (before.startsWith('[')) try { had = JSON.parse(before); } catch (e) { console.warn('The list of added examples could not be read.'); }
      return this.addExamples(had);
    },
    addExamples(had = []) {
      const tag = (raw) => (raw.edition ? `${raw.key}@${raw.edition}` : raw.key), missed = [];
      BS.examples.forEach((raw, i) => {
        if (had.includes(tag(raw))) return;
        const checked = BS.check(raw), id = `example-${raw.key}`, old = records.get(id);
        if (!checked.ok) { console.error(`Example "${raw.name}" has problems:`, checked.errors); return; }
        // A newer edition takes the place of the old one. If you may have changed yours, it is kept beside it.
        const example = { id, idea: checked.idea, saved: Date.now() + i, pinned: old ? old.pinned : false, original: true };
        let copy = null;
        try {
          if (old && !old.original) copy = put({ ...old, id: newId(), idea: { ...old.idea, name: `${old.idea.name.slice(0, 50)} (old)` } });
          put(example);
        } catch (e) { // storage is full or blocked, so leave yours alone and try again next time
          missed.push(tag(raw));
          if (copy) this.remove(copy.id);
          if (!old) records.set(id, example);
        }
      });
      try { localStorage.setItem(SEEDED, JSON.stringify(BS.examples.map(tag).filter((t) => !missed.includes(t)))); } catch (e) { return false; }
      return !missed.length;
    },
    get: (id) => records.get(id),
    count: () => records.size,
    // Pinned ideas first, then the newest. A search keeps ideas that contain every word.
    list(query = '') {
      const words = query.toLowerCase().split(/\s+/).filter(Boolean);
      return [...records.values()]
        .filter((r) => { const text = searchable(r); return words.every((w) => text.includes(w)); })
        .map((r) => ({ r, score: words.length ? scoreMatch(r, words) : 0 }))
        .sort((a, b) => b.score - a.score || b.r.pinned - a.r.pinned || b.r.saved - a.r.saved)
        .map(({ r }) => r);
    },
    // Saves a checked idea. Give an id to replace that idea, or leave it out to add a new one.
    save(idea, id = newId()) {
      const old = records.get(id);
      return put({ id, idea, saved: Date.now(), pinned: old ? old.pinned : false, scores: old ? old.scores : [] });
    },
    // Keeps how many problems each version had, for js/features/eyes.js.
    score(id, problems) {
      const old = records.get(id), before = scores(old.scores);
      return before[before.length - 1] === problems ? old : put({ ...old, scores: scores([...before, problems]) });
    },
    restore: (record) => put(record),
    pin(id, pinned) { return put({ ...records.get(id), pinned }); },
    remove(id) { store.erase(id); records.delete(id); BS.emit('library'); },
  };
})();
