// Checks an idea before it is built. Ideas come from AIs and from other people, so nothing in them is trusted.
// The result is a fresh copy holding only known fields, plus messages an AI can use to fix its own mistakes.
(function () {
  'use strict';
  const { blocks, ops, terrains } = BS;
  const LIMIT = { text: 2000000, parts: 60, steps: 6000, depth: 3, points: 3000, reach: 256, stops: 60, errors: 15 };
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  // How many letters differ between two words, for "did you mean" hints.
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  }
  function hint(word, names) {
    const w = String(word).toLowerCase().slice(0, 40);
    const score = (n) => Math.min(distance(w, n), n.includes(w) || w.includes(n) ? 3 : 99);
    const best = names.slice().sort((a, b) => score(a) - score(b))[0];
    return best && score(best) <= 3 ? ` Did you mean "${best}"?` : '';
  }

  function check(raw) {
    const errors = [], notes = [];
    let steps = 0;
    const fail = (where, message) => { errors.push(`${where}: ${message}`); return undefined; };
    const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

    function point(value, where, spec, depth, parts = 2) { // parts: 2 keeps halves, 10 keeps tenths
      if (!Array.isArray(value) || value.length !== 3 || !value.every((n) => Number.isFinite(n) && Math.abs(n) <= LIMIT.reach)) {
        return fail(where, `needs three numbers like [0, 5, -3], each between -${LIMIT.reach} and ${LIMIT.reach}.`);
      }
      return value.map((n) => Math.round(n * parts) / parts);
    }
    const whole = (p) => p && p.map(Math.round);

    const readers = {
      point,
      block(value, where) {
        const names = Array.isArray(value) ? value : [value];
        if (!names.length || names.length > 8) return fail(where, 'needs one block name, or a list of up to 8 to mix.');
        const bad = names.find((n) => typeof n !== 'string' || !blocks.has(n));
        if (bad !== undefined) return fail(where, `there is no block called "${String(bad).slice(0, 40)}".${hint(bad, blocks.names())}`);
        return Array.isArray(value) ? names.slice() : value;
      },
      number(value, where, spec) {
        if (!Number.isFinite(value) || value < spec.min || value > spec.max) return fail(where, `needs a number from ${spec.min} to ${spec.max}.`);
        return value;
      },
      flag: (value, where) => (typeof value === 'boolean' ? value : fail(where, 'needs true or false.')),
      choice: (value, where, spec) => (spec.options.includes(value) ? value : fail(where, `needs one of: ${spec.options.join(', ')}.`)),
      points(value, where) {
        if (!Array.isArray(value) || !value.length || value.length > LIMIT.points) return fail(where, `needs a list of 1 to ${LIMIT.points} points.`);
        return value.map((p, i) => whole(point(p, `${where}[${i}]`)));
      },
      steps: (value, where, spec, depth) => readSteps(value, where, depth + 1),
    };

    function readSteps(list, where, depth) {
      if (!Array.isArray(list)) return fail(where, 'needs a list of build steps.') || [];
      if (depth > LIMIT.depth) return fail(where, `repeats can only go ${LIMIT.depth} levels deep.`) || [];
      const out = [];
      for (let i = 0; i < list.length; i++) {
        const here = `${where}[${i}]`, step = list[i];
        if (errors.length >= LIMIT.errors) break;
        if (++steps > LIMIT.steps) { fail(here, `an idea can have at most ${LIMIT.steps} steps.`); break; }
        if (!isObject(step)) { fail(here, 'needs to be an object like {"op":"box", ...}.'); continue; }
        if (typeof step.op !== 'string' || !ops.has(step.op)) { fail(here, `there is no step called "${String(step.op).slice(0, 40)}".${hint(step.op, ops.names())}`); continue; }
        const clean = { op: step.op }, fields = ops.get(step.op).fields;
        for (const [name, spec] of Object.entries(fields)) {
          const value = step[name];
          if (value === undefined || value === null) {
            if (spec.default === undefined) fail(here, `"${step.op}" needs "${name}".`);
            else clean[name] = spec.default;
          } else {
            clean[name] = readers[spec.type](value, `${here}.${name}`, spec, depth);
            // Round shapes may sit between two blocks, so only "center" keeps halves.
            if (spec.type === 'point' && name !== 'center') clean[name] = whole(clean[name]);
          }
        }
        const extra = Object.keys(step).filter((k) => k !== 'op' && !Object.hasOwn(fields, k));
        if (extra.length && notes.length < LIMIT.errors) notes.push(`${here}: ignored ${extra.slice(0, 5).map((k) => `"${k.slice(0, 40)}"`).join(', ')}.`);
        out.push(clean);
      }
      return out;
    }

    if (!isObject(raw)) return { ok: false, errors: ['The idea needs to be a JSON object starting with {.'], notes };
    if (raw.format !== undefined && raw.format !== BS.FORMAT) fail('format', `this version reads format ${BS.FORMAT}.`);
    const name = text(raw.name, 80);
    if (!name) fail('name', 'the idea needs a name.');

    const w = isObject(raw.world) ? raw.world : {};
    const num = (value, fallback, min, max, where) => (value === undefined ? fallback : readers.number(value, where, { min, max }));
    const size = w.size === undefined ? [96, 64, 96] : w.size;
    let goodSize = [96, 64, 96];
    if (!Array.isArray(size) || size.length !== 3 || !size.every(Number.isFinite) || size[0] < 32 || size[2] < 32 || size[1] < 24 || size[0] > 256 || size[2] > 256 || size[1] > 128) {
      fail('world.size', 'needs [width, height, depth], with width and depth from 32 to 256 and height from 24 to 128.');
    } else goodSize = size.map((v) => Math.round(v / 2) * 2);
    const terrain = w.terrain === undefined ? 'hills' : w.terrain;
    if (typeof terrain !== 'string' || !terrains.has(terrain)) fail('world.terrain', `needs one of: ${terrains.names().join(', ')}.`);
    const world = {
      size: goodSize,
      terrain,
      seed: Math.round(num(w.seed, 1, 0, 999999, 'world.seed')),
      clearing: num(w.clearing, 22, 0, 80, 'world.clearing'),
      trees: num(w.trees, 0.5, 0, 1, 'world.trees'),
    };

    const rawParts = raw.parts === undefined ? [] : raw.parts;
    let parts = [];
    if (!Array.isArray(rawParts) || rawParts.length > LIMIT.parts) fail('parts', `needs a list of up to ${LIMIT.parts} parts.`);
    else parts = rawParts.map((part, i) => {
      if (!isObject(part)) { fail(`parts[${i}]`, 'needs to be an object with a name and build steps.'); return null; }
      return {
        name: text(part.name, 60) || `Part ${i + 1}`,
        notes: text(part.notes, 600),
        at: part.at === undefined ? [0, 0, 0] : whole(point(part.at, `parts[${i}].at`)),
        build: readSteps(part.build, `parts[${i}].build`, 0),
      };
    });

    const rawTour = raw.tour === undefined || raw.tour === null ? [] : raw.tour;
    let tour = [];
    if (!Array.isArray(rawTour) || rawTour.length > LIMIT.stops) fail('tour', `needs a list of up to ${LIMIT.stops} stops.`);
    else tour = rawTour.map((stop, i) => {
      const here = `tour[${i}]`;
      if (!isObject(stop)) { fail(here, 'needs to be an object.'); return null; }
      const clean = { title: text(stop.title, 60), text: text(stop.text, 240), seconds: num(stop.seconds, 5, 1, 30, `${here}.seconds`), night: stop.night === true };
      if (stop.part !== undefined) {
        if (!parts.some((p) => p && p.name === stop.part)) fail(`${here}.part`, `there is no part called "${String(stop.part).slice(0, 60)}".`);
        clean.part = stop.part;
      }
      if (stop.from !== undefined || stop.look !== undefined) {
        clean.from = point(stop.from, `${here}.from`, null, 0, 10);
        clean.look = point(stop.look, `${here}.look`, null, 0, 10);
        if (clean.from && clean.look && clean.from.every((v, k) => v === clean.look[k])) fail(here, '"from" and "look" need to be different places.');
      }
      return clean;
    });

    const tags = (Array.isArray(raw.tags) ? raw.tags : []).filter((t) => typeof t === 'string').map((t) => text(t, 24).toLowerCase()).filter(Boolean).slice(0, 8);
    if (errors.length) return { ok: false, errors: errors.slice(0, LIMIT.errors), notes };
    return { ok: true, errors, notes, idea: { format: BS.FORMAT, name, summary: text(raw.summary, 1000), tags: [...new Set(tags)], world, parts, tour } };
  }

  // Reads an AI's answer. It copes with the text and code fences that chat apps put around JSON.
  // With a current idea, the answer may hold only the changes to it.
  function parse(answer, current = null) {
    const source = String(answer);
    if (source.length > LIMIT.text) return { ok: false, errors: ['That is too long. An idea can be up to 2 MB.'], notes: [] };
    const start = source.indexOf('{'), end = source.lastIndexOf('}');
    if (start < 0 || end < start) return { ok: false, errors: ['There is no JSON in that text. It should start with { and end with }.'], notes: [] };
    let raw;
    try { raw = JSON.parse(source.slice(start, end + 1)); } catch (e) {
      return { ok: false, errors: [`The JSON is broken or cut off: ${e.message}`], notes: [] };
    }
    if (current && BS.isChange(raw, current)) return BS.applyChange(raw, current);
    if (isObject(raw) && raw.change === true) return { ok: false, errors: ['This only holds changes to another build. Open that build, press "Build with AI" and paste it there.'], notes: [] };
    return check(raw);
  }

  BS.check = check;
  BS.parse = parse;
})();
