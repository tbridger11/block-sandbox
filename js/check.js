// Checks an idea before it is built. Ideas come from AIs and from other people, so nothing in them is trusted.
// The result is a fresh copy holding only known fields, plus messages an AI can use to fix its own mistakes.
(function () {
  'use strict';
  const { blocks, ops, terrains } = BS;
  const LIMIT = { text: 2000000, parts: 60, steps: 6000, depth: 3, points: 3000, reach: 256, stops: 60, errors: 15 };
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

  // JSON can hold things that String() fails on, such as {"toString":1}.
  const show = (v) => (v !== null && typeof v === 'object' ? (Array.isArray(v) ? 'a list' : 'an object') : String(v));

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
    const w = show(word).slice(0, 40).toLowerCase();
    const score = (n) => Math.min(distance(w, n), n.includes(w) || w.includes(n) ? 3 : 99);
    const best = names.slice().sort((a, b) => score(a) - score(b))[0];
    return best && score(best) <= 3 ? ` Did you mean "${best}"?` : '';
  }

  // AIs often use block names from other games, or make one up. This finds the block here that is closest in meaning, or returns null.
  const OTHER_NAMES = {
    cobblestone: 'cobble', bricks: 'red_bricks', brick: 'red_bricks', stone_brick: 'stone_bricks', deepslate: 'slate_bricks', iron: 'metal', iron_block: 'metal', gold_block: 'gold',
    torch: 'lantern', lamp: 'lantern', candle: 'lantern', campfire: 'lantern', glowstone: 'glow_block', glass_pane: 'glass', window: 'glass', crafting_table: 'workbench', smithing_table: 'workbench',
    farmland: 'soil', mud: 'soil', dirt_path: 'path', grass_block: 'grass', hay_bale: 'hay', hay_block: 'hay', flower: 'red_flower', flower_pot: 'potted_plant', bush: 'leaves', hedge: 'leaves',
    carpet: 'rug', cauldron: 'basin', brewing_stand: 'potion_stand', enchanting_table: 'rune_table', bell: 'gold', wood: 'planks', spruce_planks: 'dark_planks', dark_oak_planks: 'dark_planks', spruce_log: 'dark_log', dark_oak_log: 'dark_log',
  };
  function closest(word) {
    const w = String(word).slice(0, 40).trim().toLowerCase().replace(/^minecraft:/, '').replace(/[\s-]+/g, '_');
    if (blocks.has(w)) return w;
    if (Object.hasOwn(OTHER_NAMES, w)) return OTHER_NAMES[w];
    const cloth = w.replace(/_(wool|carpet|fabric|canvas)$/, '_cloth');
    if (blocks.has(cloth)) return cloth;
    const names = blocks.names(), typo = w.length > 4 && names.find((n) => Math.abs(n.length - w.length) < 2 && distance(w, n) === 1);
    if (typo) return typo;
    const last = w.split('_').pop();
    if (last === w || last.length < 3) return null;
    return blocks.has(last) ? last : names.find((n) => n.endsWith(`_${last}`)) || null;
  }
  const DECORATION = ['block', 'blocks', 'scatter'];

  // With "swap", block names that do not exist are replaced by the closest one instead of refusing the whole idea.
  function check(raw, { swap = false } = {}) {
    const swapped = new Map(), dropped = new Set();
    const errors = [], notes = [];
    let steps = 0;
    const fail = (where, message) => { errors.push(`${where}: ${message}`); return undefined; };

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
        if (bad !== undefined) return fail(where, `there is no block called "${show(bad).slice(0, 40)}".${hint(bad, blocks.names())}`);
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
        if (typeof step.op !== 'string' || !ops.has(step.op)) { fail(here, `there is no step called "${show(step.op).slice(0, 40)}".${hint(step.op, ops.names())}`); continue; }
        const clean = { op: step.op }, { fields, tidy } = ops.get(step.op), before = errors.length;
        let skip = false;
        for (const [name, spec] of Object.entries(fields)) {
          let value = step[name];
          if (swap && spec.type === 'block' && value !== undefined && value !== null) {
            const list = Array.isArray(value) ? value.slice(0, 8) : [value], known = [];
            for (const n of list) {
              const to = typeof n === 'string' ? closest(n) : null;
              if (to === null) { if (typeof n === 'string') dropped.add(n.slice(0, 40)); continue; }
              if (to !== n) swapped.set(n.slice(0, 40), to);
              known.push(to);
            }
            if (known.length) value = Array.isArray(value) ? known : known[0];
            else if (spec.default !== undefined) value = null;
            else if (DECORATION.includes(step.op)) { skip = true; break; } // a missing loaf of bread is no reason to refuse a village
          }
          if (value === undefined || value === null) {
            if (spec.default === undefined) fail(here, `"${step.op}" needs "${name}".`);
            else clean[name] = spec.default;
          } else {
            clean[name] = readers[spec.type](value, `${here}.${name}`, spec, depth);
            // Round shapes may sit between two blocks, so only "center" keeps halves.
            if (spec.type === 'point' && name !== 'center') clean[name] = whole(clean[name]);
          }
        }
        if (skip) continue;
        const fixed = tidy && errors.length === before ? tidy(clean) : '';
        if (fixed && notes.length < LIMIT.errors) notes.push(`${here}: ${fixed}`);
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

    const w = { ...(isObject(raw.world) ? raw.world : {}) };
    const land = typeof w.terrain === 'string' ? terrains.get(w.terrain) : null;
    const map = land && land.read ? land.read(w.map, fail, (text) => notes.push(text)) : null;
    // A map says how wide the land is. A bigger size only adds more of it around the edges.
    if (map) {
      const asked = Array.isArray(w.size) && w.size.length === 3 && w.size.every(Number.isFinite) ? w.size : [0, 0, 0];
      const across = (points, k) => Math.min(256, Math.max(32, (points - 1) * map.step, asked[k]));
      w.size = [across(map.heights[0].length, 0), Math.min(128, Math.max(64, Math.max(...map.heights.flat()) + 44, asked[1])), across(map.heights.length, 2)];
    }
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
      clearing: num(w.clearing, map ? 12 : 22, 0, 80, 'world.clearing'),
      trees: num(w.trees, 0.5, 0, 1, 'world.trees'),
      ...(map ? { map } : {}),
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
        if (!parts.some((p) => p && p.name === stop.part)) fail(`${here}.part`, `there is no part called "${show(stop.part).slice(0, 60)}".`);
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
    const few = (list) => `${list.slice(0, 6).join(', ')}${list.length > 6 ? ` and ${list.length - 6} more` : ''}`;
    if (dropped.size) notes.unshift(`Left out, as there is no such block: ${few([...dropped])}.`);
    if (swapped.size) notes.unshift(`Swapped blocks that do not exist: ${few([...swapped].map(([from, to]) => `${from} for ${to}`))}.`);
    return { ok: true, errors, notes, idea: { format: BS.FORMAT, name, summary: text(raw.summary, 1000), tags: [...new Set(tags)], world, parts, tour } };
  }

  // Reads an AI's answer. js/read.js finds the JSON in it and repairs small slips, then it is checked like any other idea.
  // With a current idea, the answer may hold only the changes to it.
  // With a world, the answer is built on that one, whatever world it asks for.
  function parse(answer, current = null, world = null) {
    const { raw: sent, notes, refused } = readRaw(answer);
    if (refused) return refused;
    const changes = current && BS.isChange(sent, current);
    let raw = sent;
    if (world && isObject(sent) && (!changes || isObject(sent.world))) {
      raw = { ...sent, world: BS.keepWorld(world, sent.world) };
      if (isObject(sent.world) && sent.world.terrain !== undefined && sent.world.terrain !== world.terrain) notes.push('Your world was kept. To change it, press World.');
      if (!changes && !text(sent.name, 80)) raw.name = current ? current.name : 'My build';
    }
    const withNotes = (result) => ({ ...result, notes: notes.concat(result.notes) });
    if (changes) return withNotes(BS.applyChange(raw, current));
    if (isObject(raw) && raw.change === true) return { ok: false, errors: ['This only holds changes to another build. Open that build, press "Build with AI" and paste it there.'], notes: [] };
    return withNotes(check(raw, { swap: true }));
  }

  // Finds the JSON in an answer. Returns { raw, notes }, or { refused } with what to tell the person.
  function readRaw(answer) {
    const source = String(answer);
    if (source.length > LIMIT.text) return { refused: { ok: false, errors: ['That is too long. An idea can be up to 2 MB.'], notes: [] } };
    const { raw, error, cut, notes } = BS.readAnswer(source);
    return error ? { refused: { ok: false, unread: true, cut, errors: [error], notes: [] } } : { raw, notes };
  }

  BS.check = check;
  BS.parse = parse;
  BS.readRaw = readRaw;
})();
