// Applies a small answer such as {"change":true,"parts":[...],"remove":[...]} to a build that is already there.
// An AI can then edit a big build without sending all of it back. Anything it does not mention stays as it was.
(function () {
  'use strict';
  const MOST = 60, OTHER = ['name', 'summary', 'tags', 'world', 'tour'];
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const given = (v) => v !== undefined && v !== null;
  const tidy = (name) => (typeof name === 'string' ? name.trim().slice(0, 60) : '');

  // The same name wins. Without one, capital letters are ignored.
  function find(parts, name) {
    const exact = parts.filter((p) => p.name === name);
    return exact.length ? exact : parts.filter((p) => p.name.toLowerCase() === name.toLowerCase());
  }

  // AIs sometimes forget "change". An answer holding only some of the parts still counts as one, so the rest are never lost.
  BS.isChange = (raw, current) => {
    if (!isObject(raw)) return false;
    const sent = (Array.isArray(raw.parts) ? raw.parts.slice(0, MOST) : []).filter(isObject);
    if (raw.change === true || given(raw.remove) || sent.some((p) => given(p.add))) return true;
    const names = new Set(sent.map((p) => tidy(p.name).toLowerCase()));
    const back = current.parts.filter((p) => names.has(p.name.toLowerCase())).length;
    return back < current.parts.length && (back > 0 || !given(raw.world));
  };

  BS.applyChange = (raw, current) => {
    const refuse = (errors) => ({ ok: false, errors: errors.slice(0, 15), notes: [] });
    const sent = given(raw.parts) ? raw.parts : [], remove = given(raw.remove) ? raw.remove : [];
    if (!Array.isArray(sent) || sent.length > MOST) return refuse([`parts: needs a list of up to ${MOST} parts.`]);
    if (!Array.isArray(remove) || remove.length > MOST || !remove.every(tidy)) return refuse([`remove: needs a list of up to ${MOST} part names.`]);
    if (!sent.length && !remove.length && !OTHER.some((k) => given(raw[k]))) return refuse(['There are no changes in that answer. Put new or changed parts in "parts".']);

    const errors = [];
    sent.forEach((p, i) => {
      if (!isObject(p) || !tidy(p.name)) errors.push(`parts[${i}]: needs to be an object with a "name".`);
      else if (given(p.build) && given(p.add)) errors.push(`parts[${i}]: use "add" or "build", not both.`);
    });
    if (errors.length) return refuse(errors);

    // Check what was sent by itself first, so the numbers in the messages match the AI's own answer.
    const alone = BS.check({ name: 'Change', parts: sent.map((p) => ({ name: p.name, notes: p.notes, at: p.at, build: given(p.add) ? p.add : given(p.build) ? p.build : [] })) }, { swap: true });
    if (!alone.ok) return refuse(alone.errors.map((e) => e.replace(/^parts\[(\d+)\]\.build/, (same, i) => (given(sent[i].add) ? `parts[${i}].add` : same))));

    let parts = current.parts.slice();
    const changed = new Set(), added = new Set(), removed = new Set();
    const missing = (name) => `there is no part called "${name}". The parts are: ${parts.map((p) => p.name).join(', ') || 'none'}.`;
    remove.forEach((name, i) => {
      const found = find(parts, tidy(name));
      if (!found.length) errors.push(`remove[${i}]: ${missing(tidy(name))}`);
      found.forEach((p) => removed.add(p.name));
      parts = parts.filter((p) => !found.includes(p));
    });
    sent.forEach((p, i) => {
      const clean = alone.idea.parts[i], found = find(parts, clean.name), old = found[0], here = `parts[${i}]`;
      if (found.length > 1) { errors.push(`${here}: ${found.length} parts are called "${clean.name}". Use "remove" on that name, then send them again with different names.`); return; }
      if (!old && !given(p.build)) { errors.push(`${here}: ${missing(clean.name)} Use "build" to make a new part.`); return; }
      if (given(p.add) && given(p.at) && clean.at.some((v, k) => v !== old.at[k])) { errors.push(`${here}: "add" uses the part's own "at", which is [${old.at.join(', ')}]. Leave "at" out. To move the part as well, list it twice: once with only "at", once with "add".`); return; }
      const next = {
        name: old ? old.name : clean.name,
        notes: old && !given(p.notes) ? old.notes : clean.notes,
        at: old && !given(p.at) ? old.at : clean.at,
        build: given(p.add) ? old.build.concat(clean.build) : given(p.build) ? clean.build : old.build,
      };
      parts = old ? parts.map((q) => (q === old ? next : q)) : parts.concat(next);
      if (!old) added.add(next.name); else if (!added.has(next.name)) changed.add(next.name);
    });
    if (errors.length) return refuse(errors);

    const stops = current.tour.filter((s) => s.part === undefined || parts.some((p) => p.name === s.part));
    const pick = (key) => (given(raw[key]) ? raw[key] : current[key]);
    const result = BS.check({
      format: BS.FORMAT, name: pick('name'), summary: pick('summary'), tags: pick('tags'), parts,
      world: isObject(raw.world) ? { ...current.world, ...raw.world } : current.world,
      tour: given(raw.tour) ? raw.tour : stops,
    });
    const say = (word, names) => (names.size ? `${word} ${names.size > 3 ? `${names.size} parts` : [...names].join(', ')}.` : '');
    const gone = given(raw.tour) ? 0 : current.tour.length - stops.length;
    result.notes = alone.notes.concat(result.notes);
    result.changed = [say('Changed', changed), say('Added', added), say('Removed', removed), gone ? `${gone} tour stop${gone === 1 ? '' : 's'} went too.` : ''].filter(Boolean).join(' ') || 'Updated the details.';
    return result;
  };
})();
