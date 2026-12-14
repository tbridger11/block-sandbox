// Open tests.html in a browser to run these. They cover the checker and the builder, which everything else relies on, and the saved ideas.
(function () {
  'use strict';
  const results = [];
  const test = (name, fn) => { try { fn(); results.push([true, name]); } catch (e) { results.push([false, `${name}: ${e.message}`]); } };
  const is = (a, b) => { if (a !== b) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
  const yes = (value, why) => { if (!value) throw new Error(why); };
  const idea = (build, extra = {}) => ({ name: 'Test', world: { terrain: 'empty' }, parts: [{ name: 'A', build }], ...extra });
  const built = (build, extra) => { const c = BS.check(idea(build, extra)); yes(c.ok, c.errors.join(' ')); return BS.build(c.idea); };
  const says = (r, words) => { yes(!r.ok, 'it was accepted'); yes(r.errors.join(' ').includes(words), `the message was: ${r.errors.join(' ')}`); };
  const refused = (raw, words) => { const c = BS.check(raw); yes(!c.ok, 'it was accepted'); yes(c.errors.join(' ').includes(words), `the message was: ${c.errors.join(' ')}`); };

  test('a filled box counts every block', () => is(built([{ op: 'box', from: [0, 0, 0], to: [2, 2, 2], block: 'stone' }]).total, 27));
  test('a hollow box leaves out the middle', () => is(built([{ op: 'box', from: [0, 0, 0], to: [2, 2, 2], block: 'stone', hollow: true }]).total, 26));
  test('walls use their corner block', () => {
    const r = built([{ op: 'walls', from: [0, 0, 0], to: [4, 1, 4], block: 'planks', corners: 'log' }]);
    is(r.materials.find((m) => m.block === 'log').count, 8);
    is(r.materials.find((m) => m.block === 'planks').count, 24);
  });
  test('a replaced block is only counted for the last part', () => {
    const r = built([], { parts: [
      { name: 'A', build: [{ op: 'box', from: [0, 0, 0], to: [3, 0, 0], block: 'stone' }] },
      { name: 'B', build: [{ op: 'block', at: [0, 0, 0], block: 'gold' }] }] });
    is(r.parts[0].total, 3);
    is(r.parts[1].total, 1);
    is(r.total, 4);
  });
  test('air cuts a hole', () => is(built([{ op: 'box', from: [0, 0, 0], to: [2, 0, 0], block: 'stone' }, { op: 'block', at: [1, 0, 0], block: 'air' }]).total, 2));
  test('"at" moves a part', () => is(built([], { parts: [{ name: 'A', at: [5, 2, -5], build: [{ op: 'block', at: [1, 0, 0], block: 'gold' }] }] }).world.get(6, 2, -5), BS.blocks.get('gold').id));
  test('repeat moves each copy', () => {
    const r = built([{ op: 'repeat', times: 3, step: [2, 0, 0], build: [{ op: 'block', at: [0, 0, 0], block: 'gold' }] }]);
    is(r.total, 3);
    is(r.world.get(4, 0, 0), BS.blocks.get('gold').id);
  });
  test('blocks outside the world are left out, with a warning', () => {
    const r = built([{ op: 'block', at: [200, 0, 0], block: 'stone' }]);
    is(r.total, 0);
    is(r.warnings.length, 1);
  });
  test('every build step runs', () => {
    const samples = { point: [0, 2, 0], points: [[1, 1, 1]], block: 'stone', steps: [] };
    BS.ops.all().forEach((op) => {
      const step = { op: op.name };
      Object.entries(op.fields).forEach(([name, f]) => { if (f.default === undefined) step[name] = f.type === 'number' ? Math.max(f.min, 3) : f.type === 'flag' ? false : f.type === 'choice' ? f.options[0] : samples[f.type]; });
      if (step.to) step.to = [6, 4, 6];
      built([step]);
    });
  });
  const eyes = (parts, world = { terrain: 'flat', trees: 0 }) => {
    const c = BS.check({ name: 'Test', world, parts: parts.map((build, i) => ({ name: 'ABC'[i], build })) });
    yes(c.ok, c.errors.join(' '));
    const result = BS.build(c.idea);
    return { idea: c.idea, result, report: BS.inspect(c.idea, result) };
  };
  const kinds = (parts, world) => eyes(parts, world).report.problems.map((p) => p.kind).join();

  // Lets air in from the top corner of the world, and says where it gets into a section of a house. There should be no such place.
  function leak(steps, boxes) {
    const { world } = built(steps), { w, d, h, cells } = world, layer = w * d, seen = new Uint8Array(cells.length), queue = [cells.length - 1];
    seen[queue[0]] = 1;
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n], x = i % w, z = Math.floor(i / w) % d, y = Math.floor(i / layer);
      const go = (j, ok) => { if (ok && !seen[j] && !cells[j]) { seen[j] = 1; queue.push(j); } };
      go(i - 1, x > 0); go(i + 1, x < w - 1); go(i - w, z > 0); go(i + w, z < d - 1); go(i - layer, y > 0); go(i + layer, y < h - 1);
    }
    for (let n = 0; n < boxes.length; n += 2) for (let x = boxes[n][0] + 1; x < boxes[n + 1][0]; x++) for (let z = boxes[n][2] + 1; z < boxes[n + 1][2]; z++) for (let y = boxes[n][1] + 1; y <= boxes[n + 1][1] + 1; y++) {
      if (seen[world.index(x, y, z)]) return `${x},${y},${z}`;
    }
    return '';
  }
  const HOUSES = {
    'one section': [[-6, 0, -4], [6, 5, 4]],
    'a low wing and a small one': [[-8, 0, -5], [8, 10, 5], [2, 0, 5], [8, 5, 13], [-8, 0, 5], [-3, 5, 10]],
    'a higher section at the end': [[-8, 0, -5], [8, 5, 5], [8, 0, -4], [15, 10, 4]],
    'a cross': [[-10, 0, -4], [10, 5, 4], [-4, 0, -9], [4, 9, 9]],
    'a wing on a wing': [[-6, 0, -5], [8, 6, 7], [1, 0, 7], [6, 6, 16], [1, 0, 16], [8, 5, 21]],
    'walls side by side': [[-6, 0, -5], [6, 8, 5], [7, 0, -3], [13, 5, 3]],
    'three roofs in one corner': [[-7, 0, -6], [5, 9, 4], [-2, 0, -10], [5, 5, -2], [-7, 0, -11], [-3, 8, -3]],
  };
  Object.entries(HOUSES).forEach(([name, boxes]) => {
    test(`a house has no gaps: ${name}`, () => is(leak([{ op: 'house', boxes, door: 'none' }], boxes), ''));
    test(`you can walk through a house: ${name}`, () => {
      const people = boxes.filter((c, n) => n % 2 === 0).map((a, n) => ({ op: 'block', at: [a[0] + 2, a[1] + 1, Math.round((a[2] + boxes[n * 2 + 1][2]) / 2)], block: 'villager' }));
      is(eyes([[{ op: 'house', boxes }, ...people]]).report.problems.map((p) => p.title).join(), '');
    });
  });
  test('the gap test does find a gap', () => yes(leak([{ op: 'house', boxes: HOUSES['a cross'], door: 'none' }, { op: 'block', at: [0, 2, 9], block: 'air' }], HOUSES['a cross']), 'it found nothing'));
  test('a house with half a section says so', () => yes(BS.check(idea([{ op: 'house', boxes: [[0, 0, 0], [6, 5, 6], [9, 0, 9]] }])).notes.join().includes('two corners'), 'there was no note'));
  test('a roof placed as the prompt says sits on its walls', () => {
    for (const overhang of [0, 1, 2]) for (const style of ['gable', 'pyramid']) is(leak([
      { op: 'box', from: [-5, 0, -4], to: [5, 0, 4], block: 'planks' }, { op: 'walls', from: [-5, 1, -4], to: [5, 4, 4], block: 'planks' },
      { op: 'roof', from: [-5, 5 - overhang, -4], to: [5, 5 - overhang, 4], block: 'slate_tiles', style, overhang, ends: 'plaster' }], [[-5, 0, -4], [5, 4, 4]]), '');
  });
  test('spiral stairs placed as the prompt says end level with the next floor', () => {
    const r = built([{ op: 'box', from: [-6, 0, -6], to: [6, 0, 6], block: 'planks' }, { op: 'box', from: [-6, 6, -6], to: [6, 6, 6], block: 'planks' }, { op: 'spiral', center: [0, 1, 0], radius: 4, height: 6, block: 'stone' }]);
    const steps = [];
    for (let y = 0; y < 12; y++) for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) if (r.world.get(x, y, z) === BS.blocks.get('stone').id) steps.push(y);
    is(Math.min(...steps), 1);
    is(Math.max(...steps), 6);
  });
  test('every landscape builds', () => BS.terrains.names().forEach((terrain) => {
    const c = BS.check({ name: 'T', world: { terrain, trees: 1, clearing: 5, map: { heights: [[0, 1, 2], [0, 0, 0], [-4, -4, -4]] } }, parts: [] });
    yes(c.ok, c.errors.join(' '));
    BS.build(c.idea);
  }));
  test('the ground is level at y = -1 in the clearing', () => {
    const { world } = BS.build(BS.check({ name: 'T', world: { terrain: 'hills', clearing: 12, seed: 99 }, parts: [] }).idea);
    for (let x = -8; x <= 8; x++) is(world.groundAt(x, x / 2 | 0), -1);
  });
  test('a misspelled block gets a hint', () => refused(idea([{ op: 'block', at: [0, 0, 0], block: 'stone_brick' }]), 'Did you mean "stone_bricks"'));
  test('a missing field is named', () => refused(idea([{ op: 'box', from: [0, 0, 0], block: 'stone' }]), 'needs "to"'));
  test('names from JavaScript itself are not blocks or steps', () => {
    refused(idea([{ op: 'constructor' }]), 'no step called');
    refused(idea([{ op: 'block', at: [0, 0, 0], block: '__proto__' }]), 'no block called');
  });
  test('huge numbers are refused', () => refused(idea([{ op: 'box', from: [0, 0, 0], to: [1e9, 1, 1], block: 'stone' }]), 'between -256 and 256'));
  test('too much work is stopped', () => {
    const c = BS.check(idea([{ op: 'repeat', times: 64, step: [0, 0, 0], build: [{ op: 'box', from: [-40, 0, -40], to: [40, 40, 40], block: 'stone' }] }]));
    let stopped = false;
    try { BS.build(c.idea); } catch (e) { stopped = true; }
    yes(stopped, 'it kept going');
  });
  test('an answer wrapped in chat text is read', () => yes(BS.parse('Here you go!\n```json\n{"name":"Hut","parts":[]}\n```\nEnjoy').ok, 'not read'));
  // Answers that were damaged on the way from a chat
  const good = { name: 'Hut', world: { terrain: 'empty' }, parts: [{ name: 'A', notes: 'It\u2019s a 5" wall', build: [{ op: 'box', from: [0, 0, 0], to: [2, -1, 2], block: 'stone' }, { op: 'block', at: [0, 3, 0], block: 'stone_bricks' }] }] };
  const same = (text, label) => { const r = BS.parse(text); yes(r.ok, `${label}: ${r.errors.join(' ')}`); is(JSON.stringify(r.idea), JSON.stringify(BS.check(good).idea)); return r; };
  const line = JSON.stringify(good), tall = JSON.stringify(good, null, 2);
  test('a good answer is read without any repairs', () => is(same(line, 'plain').notes.length, 0));
  test('damaged answers are repaired to exactly the same build', () => {
    const curly = (t) => t.replace(/(?<!\\)"([^"\\]*(?:\\.[^"\\]*)*)"/g, '\u201c$1\u201d');
    const cases = {
      'curly quotes on one line': curly(line), 'curly quotes': curly(tall), 'the wrong curly quote': line.replace(/(?<!\\)"/g, '\u201d'),
      'names without quotes': line.replace(/"(\w+)":/g, '$1:'), 'single quotes': line.replace(/(?<!\\)"/g, "'").replace('It\u2019s', 'It\u2019s'),
      'odd spaces': tall.replace(/ {2}/g, '\u00a0\u200b'), 'extra commas': line.replace(/]/g, ',]').replace(/}/g, ',}'),
      'missing commas': tall.replace(/,\n/g, '\n'), 'one missing comma': line.replace('"box",', '"box" '), comments: tall.replace('"parts"', '// the hut\n"parts" /* here */'),
      // This is how a real answer from ChatGPT arrived
      'formatted text from a chat': tall.replace(/\n/g, '\\\n').replace(/^ {2}/gm, '&#x20; '), 'formatted text with curly quotes': curly(tall).replace(/\n/g, '\\\n').replace(/^ {2}/gm, '&#x20; '),
      'quotes as codes': line.replace(/(?<!\\)"/g, '&quot;'),
      'backslashes from a chat': line.replace(/([[\]_])/g, '\\$1'), 'a quote inside a text': line.replace('5\\" wall', '5" wall'),
      'brackets in the chat text': `I used {steps} for the { and } parts.\n${curly(line)}\nAsk for more {ideas}!`, 'a long minus sign': line.replace('-1', '\u22121'),
    };
    Object.entries(cases).forEach(([label, text]) => same(text, label));
    const again = JSON.stringify(tall.replace('5\\" wall', '5 wall')).slice(1, -1), r = BS.parse(again);
    yes(r.ok && r.idea.parts[0].build.length === 2, `JSON inside a text: ${r.errors.join(' ')}`);
  });
  test('path points written as [x, z, 0] are put right, and real ones are left alone', () => {
    const read = (points) => BS.check(idea([{ op: 'path', points }]));
    const flat = read([[0, 7, 0], [0, 11, 0], [4, 14, 0]]);
    is(JSON.stringify(flat.idea.parts[0].build[0].points), '[[0,0,7],[0,0,11],[4,0,14]]');
    is(flat.notes.length, 1);
    [[[0, 0, 0], [9, 0, 0]], [[0, 0, 0], [9, 3, 0]], [[0, 5, 0], [0, 7, 4]]].forEach((points) => { const r = read(points); is(JSON.stringify(r.idea.parts[0].build[0].points), JSON.stringify(points)); is(r.notes.length, 0); });
  });
  test('blocks an AI made up are swapped or left out, not refused', () => {
    const r = BS.parse(JSON.stringify(idea([
      { op: 'block', at: [0, 1, 0], block: 'blue_flower' }, { op: 'block', at: [0, 2, 0], block: 'bread' }, { op: 'block', at: [0, 3, 0], block: 'stone_brick' },
      { op: 'box', from: [0, 4, 0], to: [1, 4, 0], block: 'minecraft:oak_planks' }, { op: 'block', at: [0, 5, 0], block: 'Red Wool' }, { op: 'box', from: [0, 6, 0], to: [1, 6, 0], block: ['cobblestone', 'qqqq'] },
    ])));
    yes(r.ok, r.errors.join(' '));
    is(JSON.stringify(r.idea.parts[0].build.map((s) => s.block)), '["red_flower","stone_bricks","planks","red_cloth",["cobble"]]');
    yes(r.notes[0].includes('blue_flower for red_flower') && r.notes[1].includes('bread'), r.notes.join(' '));
    says(BS.parse(JSON.stringify(idea([{ op: 'box', from: [0, 0, 0], to: [1, 1, 1], block: 'constructor' }]))), 'no block called');
  });
  test('looking at places without changing them counts as work, so it cannot freeze the page', () => {
    const many = (step) => { const r = (build) => [{ op: 'repeat', times: 64, step: [0, 0, 0], build }]; return r(r(r([step]))); };
    const far = { from: [-256, 0, -256], to: [256, 0, 256] };
    [{ op: 'scatter', ...far, block: 'stone', chance: 0 }, { op: 'tunnel', ...far }, { op: 'path', points: [far.from, far.to, far.from], width: 9 }].forEach((step) => {
      let stopped = false;
      try { built(many(step)); } catch (e) { stopped = e.message.includes('too many blocks'); }
      yes(stopped, `${step.op} kept going`);
    });
  });
  test('odd values in place of names get a message, not a crash', () => {
    const odd = { toString: 1, valueOf: 1 };
    refused(idea([{ op: odd }]), 'no step called');
    refused(idea([{ op: 'block', at: [0, 0, 0], block: odd }]), 'no block called');
    refused(idea([], { tour: [{ part: odd }] }), 'no part called');
  });
  test('thousands of made up block names are read quickly', () => {
    const began = performance.now(), parts = [{ name: 'A', build: Array.from({ length: 5900 }, (_, i) => ({ op: 'block', at: [0, 0, 0], block: Array.from({ length: 8 }, (_, k) => `zzzz${i}q${k}zzzz`) })) }];
    BS.parse(JSON.stringify({ name: 'T', parts }));
    yes(performance.now() - began < 3000, `it took ${Math.round(performance.now() - began)} ms`);
  });
  test('a repair is mentioned', () => yes(BS.parse('{\u201cname\u201d:\u201cHut\u201d,\u201cparts\u201d:[]}').notes[0].includes('quote marks'), 'no note'));
  test('an answer that was cut off is never half built', () => {
    for (let n = 1; n < line.length; n++) { const r = BS.parse(line.slice(0, n)); yes(!r.ok && r.unread, `it took ${n} letters`); }
    yes(BS.parse(line.slice(0, 90)).cut, 'it was not called cut off');
  });
  test('left out steps are refused', () => ['{"name":"Hut","parts":[{"name":"A","build":[...]}]}', '{"name":"Hut","parts":[ // ... same as before\n]}'].forEach((t) => { const r = BS.parse(t); yes(!r.ok && r.errors[0].includes('real steps'), r.errors.join(' ') || 'it was accepted'); }));
  test('a mistake that cannot be repaired shows where it is', () => yes(BS.parse('{"name":"Hut","parts":[{"name":"A","build":[{"op" "box"}]}]}').errors[0].includes('"op" "box"'), 'no place'));
  test('damaged text cannot change JavaScript itself', () => {
    BS.parse('{\u201c__proto__\u201d:{\u201cbad\u201d:1},\u201cname\u201d:\u201cHut\u201d,\u201cparts\u201d:[]}');
    is({}.bad, undefined);
    yes(!BS.parse(`{\u201cname\u201d:${'['.repeat(100000)}`).ok, 'it was accepted');
  });
  test('the message for the AI fits the problem', () => {
    yes(BS.fixFor(BS.parse(line.slice(0, 90))).includes('shorter'), 'cut off');
    yes(BS.fixFor(BS.parse(line.replace('"op":"box"', '"op":"boxx"'))).includes('Did you mean "box"'), 'wrong step');
  });
  test('a checked idea passes again unchanged', () => BS.examples.forEach((raw) => {
    const once = BS.check(raw);
    yes(once.ok, once.errors.join(' '));
    is(JSON.stringify(BS.check(JSON.parse(JSON.stringify(once.idea))).idea), JSON.stringify(once.idea));
  }));
  test('the examples build with every part standing and no warnings', () => BS.examples.forEach((raw) => {
    const r = BS.build(BS.check(raw).idea);
    is(r.warnings.length, 0);
    r.parts.forEach((p) => yes(p.total > 0, `${p.name} is empty`));
  }));
  test('tour cameras in the examples are not stuck in a wall', () => BS.examples.forEach((raw) => {
    const { idea } = BS.check(raw), { world } = BS.build(idea), stuck = [];
    idea.tour.filter((s) => s.from).forEach((s) => { if (BS.world.solid[world.get(...s.from.map(Math.floor))]) stuck.push(s.title); });
    is(stuck.join(', '), '');
  }));
  test('every example has its own key', () => {
    const keys = BS.examples.map((e) => e.key);
    yes(keys.every((k) => /^[a-z-]+$/.test(k)), 'a key is missing');
    is(new Set(keys).size, keys.length);
  });
  test('a hall has an open doorway and no holes in its roof', () => ['x', 'z'].forEach((axis) => {
    const { world } = built([{ op: 'hall', from: [-6, 0, -5], to: [6, 0, 5], axis }]);
    is(world.get(0, 1, 5), 0);
    for (let x = -5; x <= 5; x++) for (let z = -4; z <= 4; z++) {
      let covered = false;
      for (let y = 5; y < 20; y++) covered = covered || world.get(x, y, z) > 0;
      yes(covered, `the sky shows at ${x}, ${z}`);
    }
  }));
  // Answers that only hold changes
  const gold = { op: 'block', at: [0, 0, 0], block: 'gold' }, stone = { op: 'block', at: [1, 0, 0], block: 'stone' };
  const base = () => BS.check({ name: 'Base', world: { terrain: 'empty' }, parts: [{ name: 'A', notes: 'first', at: [2, 0, 0], build: [gold] }, { name: 'B', build: [gold] }], tour: [{ part: 'A' }, { part: 'B' }] }).idea;
  const change = (raw, current = base()) => BS.parse(JSON.stringify(raw), current);
  const names = (r) => { yes(r.ok, r.errors.join(' ')); return r.idea.parts.map((p) => p.name).join(); };
  test('a change adds steps and keeps the rest', () => {
    const r = change({ change: true, parts: [{ name: 'a', add: [stone] }] });
    is(names(r), 'A,B');
    is(r.idea.parts[0].build.length, 2);
    is(r.idea.parts[0].notes, 'first');
    is(r.idea.parts[0].at.join(), '2,0,0');
    is(r.idea.tour.length, 2);
  });
  test('a change replaces, adds and removes parts', () => {
    const r = change({ change: true, parts: [{ name: 'A', build: [stone] }, { name: 'C', build: [stone] }], remove: ['B'] });
    is(names(r), 'A,C');
    is(r.idea.parts[0].build[0].block, 'stone');
    is(r.idea.tour.length, 1);
    is(r.changed, 'Changed A. Added C. Removed B. 1 tour stop went too.');
  });
  test('a change can move a part', () => {
    const r = change({ change: true, parts: [{ name: 'B', at: [0, 5, 0] }] });
    is(names(r), 'A,B');
    is(r.idea.parts[1].at.join(), '0,5,0');
    is(r.idea.parts[1].build.length, 1);
  });
  test('parts are kept when an AI forgets to say it is a change', () => is(names(change({ name: 'Base', world: {}, parts: [{ name: 'A', build: [stone] }] })), 'A,B'));
  test('parts sent without the wrapping still count as a change', () => {
    const r = BS.parse(`Tower:\n${JSON.stringify({ name: 'A', add: [stone] })}\nAnd:\n${JSON.stringify({ name: 'C', build: [stone] })}`, base());
    is(names(r), 'A,B,C');
    is(r.idea.name, 'Base');
  });
  test('a whole new build still replaces the old one', () => is(names(change({ name: 'New', world: {}, parts: [{ name: 'Z', build: [stone] }] })), 'Z'));
  test('mistakes in a change are named as the AI wrote them', () => {
    says(change({ change: true, parts: [{ name: 'B', add: [{ op: 'box', from: [0, 0, 0], to: [1, 1, 1], block: 'zzzz' }] }] }), 'parts[0].add[0].block');
    says(change({ change: true, parts: [{ name: 'Q', add: [stone] }] }), 'no part called "Q"');
    says(change({ change: true, remove: ['Q'] }), 'no part called "Q"');
    says(change({ change: true, parts: [{ name: 'A', at: [9, 0, 0], add: [stone] }] }), 'own "at"');
    says(change({ change: true }), 'no changes');
    says(change({ change: true, parts: [null] }), 'parts[0]');
  });
  test('a change needs a build to go with it', () => says(BS.parse('{"change":true,"parts":[]}'), 'changes to another build'));
  test('a change does not alter the old idea', () => {
    const before = base(), copy = JSON.stringify(before);
    change({ change: true, parts: [{ name: 'A', add: [stone] }], remove: ['B'] }, before);
    is(JSON.stringify(before), copy);
  });
  test('short prompts leave out nothing but defaults', () => BS.examples.forEach((raw) => {
    const { idea } = BS.check(raw);
    is(JSON.stringify(BS.check(BS.shortIdea(idea)).idea), JSON.stringify(idea));
  }));
  test('big builds fit in a short prompt that names every part', () => BS.examples.forEach((raw) => {
    const { idea } = BS.check(raw), text = BS.promptFor(idea, 'Add a flag', { parts: [0], tour: false });
    idea.parts.forEach((p) => yes(text.includes(p.name), `${p.name} is missing`));
    yes(text.length < 16000, `it has ${text.length} characters`);
  }));
  test('the AI prompt lists every step and block', () => {
    const text = BS.guideText();
    [...BS.ops.names(), ...BS.blocks.names()].forEach((n) => yes(text.includes(n), `${n} is missing`));
  });

  // ---- Step one: the world ----
  const flatMap = (more = {}) => ({ heights: Array(5).fill([0, 0, 0, 0, 0]), ...more });
  const mapped = (map, more = {}) => { const c = BS.check({ name: 'T', world: { terrain: 'map', trees: 0, map, ...more } }); yes(c.ok, c.errors.join(' ')); return { ...c, ...BS.build(c.idea) }; };
  const blockAt = (world, x, y, z) => BS.blocks.all()[world.get(x, y, z)].name;
  test('worlds: every ready-made one is level and dry in the middle', () => BS.worlds.all().forEach(({ title, world: raw }) => {
    const c = BS.check({ name: title, world: raw });
    yes(c.ok, c.errors.join(' '));
    if (raw.terrain === 'empty') return;
    const { world } = BS.build(c.idea);
    for (let x = -14; x <= 14; x += 2) for (let z = -14; z <= 14; z += 2) is(`${title} ${world.groundAt(x, z)}`, `${title} -1`);
  }));
  test('worlds: every one is in a pack, and no pack is empty', () => {
    BS.worlds.all().forEach((w) => yes(BS.packs.has(w.pack), `${w.title} has no pack`));
    BS.packs.all().forEach((p) => yes(BS.worlds.all().some((w) => w.pack === p.name), `${p.title} is empty`));
  });
  test('worlds: floating land has nothing under it, and the prompt says so', () => {
    const { world: made } = BS.check({ name: 'T', world: BS.worlds.get('skylands').world }).idea, { world } = BS.build({ world: made, parts: [] });
    is(blockAt(world, 0, -1, 0) === 'air', false);
    is(blockAt(world, 0, -19, 0), 'air');
    yes(world.ground.some((y) => y < -BS.world.DEPTH), 'there is no open sky');
    yes(BS.landFacts(made).includes('open sky'), 'the prompt does not mention it');
  });
  test('worlds: lava is called lava and not water', () => {
    const facts = BS.landFacts(BS.check({ name: 'T', world: BS.worlds.get('ember').world }).idea.world);
    yes(facts.includes('lakes are lava'), 'it does not mention lava');
    yes(!/water/i.test(facts), 'it mentions water');
  });
  test('worlds: only desert trees grow on sand', () => {
    const grown = (kind) => mapped({ step: 10, heights: Array(5).fill([0, 0, 0, 0, 0]), ground: Array(5).fill('sssss'), woods: Array(5).fill('99999'), kinds: [kind] }, { clearing: 4, trees: 1 }).world.cells;
    const trunk = (cells, name) => cells.includes(BS.blocks.get(name).id);
    yes(trunk(grown('palm'), 'smooth_log'), 'no palms grew');
    yes(trunk(grown('cactus'), 'cactus'), 'no cactuses grew');
    yes(!trunk(grown('round'), 'log'), 'an oak grew on sand');
  });
  test('worlds: a map sets the heights, the ground and the size', () => {
    const { world, idea: kept } = mapped({ step: 10, heights: [[20, 20, 20, 20, 20], [20, 20, 20, 20, 20], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]], ground: ['nnnnn', 'nnnnn', 'sssss', 'sssss', 'sssss'] });
    is(kept.world.size.join(), '40,64,40');
    is(world.groundAt(0, 15), -1);
    is(world.groundAt(0, -18), 19);
    is(blockAt(world, 0, -1, 12), 'sand');
    is(blockAt(world, 0, 19, -18), 'snow');
  });
  test('worlds: low land and places marked as water are under water', () => {
    const { world } = mapped(flatMap({ sea: -2, heights: [[-8, -8, -8, -8, -8], ...Array(4).fill([0, 0, 0, 0, 0])], ground: ['ggggg', 'ggggg', 'ggggg', 'ggggg', 'wwwww'] }));
    is(blockAt(world, 0, -3, -16), 'water');
    is(blockAt(world, 0, -2, -16), 'air');
    is(blockAt(world, 0, -3, 15), 'water');
    is(blockAt(world, 0, -1, 0), 'grass');
  });
  test('worlds: rows of different lengths are evened out, with a note', () => {
    const c = mapped({ heights: [[0, 0, 0, 0], [0, 0, 0], '0, 0, 0, 0', [0, 0, 0, 0, 9]], ground: ['gg', ['s', 's', 's', 's'], '?', null], woods: 7 });
    is(c.idea.world.map.heights.map((r) => r.length).join(), '4,4,4,4');
    is(c.idea.world.map.ground.join(), 'gggg,ssss,gggg,gggg');
    yes(c.notes.join(' ').includes('evened out'), 'there was no note');
  });
  test('worlds: a saved map reads back the same', () => {
    const { idea: kept } = mapped({ step: 7, sea: 1.2, heights: [[0.3, 99, -99], [1, 2, 3], [1, 2, 3]], ground: ['wgs', 'ggg', 'rrr'], woods: ['129', '000', '999'], kinds: ['Oak', 'spruce', 'nonsense'] });
    is(kept.world.map.kinds.join(), 'round,spruce');
    is(JSON.stringify(BS.check(JSON.parse(JSON.stringify(kept))).idea), JSON.stringify(kept));
  });
  test('worlds: broken maps are refused with a reason', () => {
    const world = (map) => ({ name: 'T', world: { terrain: 'map', map } });
    refused(world(undefined), 'world.map');
    refused(world([]), 'world.map');
    refused(world({ heights: 'high' }), 'heights');
    refused(world({ heights: [[0, 0, 0], [0, 'x', 0], [0, 0, 0]] }), 'heights[1]');
    refused(world({ heights: [[0, 0, 0], [0, { toString: 1 }, 0], [0, 0, 0]] }), 'heights[1]');
    refused(world({ heights: Array(5000).fill([0, 0, 0]) }), 'heights');
  });
  test('worlds: a hostile map cannot make a huge world', () => {
    const { world, idea: kept } = mapped({ step: 1e9, sea: 1e9, heights: Array(33).fill(Array(33).fill(1e9)), ground: Array(33).fill('w'.repeat(1e6)), kinds: ['__proto__', 'constructor', {}] }, { size: [1e9, 1e9, 1e9] });
    yes(world.cells.length <= 256 * 256 * 148, 'it is too big');
    yes(JSON.stringify(kept).length < 12000, 'it kept too much');
    is(kept.world.map.kinds.join(), 'round,pine');
  });
  test('worlds: an answer to the world prompt is read, also from its own example', () => {
    const answer = BS.parseWorld(BS.worldPrompt().match(/\{"name"[^]*?\}\}\}/)[0]);
    yes(answer.ok, answer.errors.join(' '));
    is(answer.name, 'Birch bay');
    BS.build({ world: answer.world, parts: [] });
    yes(BS.parseWorld(JSON.stringify(flatMap())).ok, 'a map by itself was refused');
    says(BS.parseWorld('{"name":"House","parts":[]}'), 'no map');
    says(BS.parseWorld('sorry, I cannot see a picture'), 'no JSON');
  });
  test('worlds: the prompt tells where the land is level and where the water is', () => {
    const { idea: kept } = mapped(flatMap({ step: 10, sea: -2, heights: [...Array(4).fill([3, 3, 3, 3, 3]), [-8, -8, -8, -8, -8]] })), text = BS.promptFor(kept, 'A pier');
    yes(/Level, dry ground: x -20 to 19, z -20 to \d+ at y = 3/.test(text), 'the level ground is missing');
    yes(text.includes('surface is at y = -2'), 'the water is missing');
    yes(text.includes('WHAT I WANT\nA pier'), 'the wish is missing');
  });
  test('worlds: the AI cannot swap the world it builds on', () => {
    const { world } = BS.check({ name: 'T', world: BS.worlds.get('coast').world }).idea, build = [{ op: 'block', at: [0, 0, 0], block: 'gold' }];
    const r = BS.parse(JSON.stringify({ world: { terrain: 'flat', seed: 9, size: [130, 20, 'x'] }, parts: [{ name: 'A', build }] }), null, world);
    yes(r.ok, r.errors.join(' '));
    is(JSON.stringify({ ...r.idea.world, size: 0 }), JSON.stringify({ ...world, size: 0 }));
    is(r.idea.world.size.join(), '140,80,128'); // only ever more room
    const next = BS.parse('{"change":true,"world":{"terrain":"empty","size":[999,999,999]},"parts":[{"name":"A","at":[1,0,0]}]}', r.idea, r.idea.world);
    yes(next.ok, next.errors.join(' '));
    is(next.idea.world.terrain, 'coast');
    yes(next.idea.world.size.every((v, k) => v <= [256, 128, 256][k]), 'it is too big');
  });
  test('worlds: more room leaves the land and its trees where they were', () => ['hills', 'valley', 'blossom', 'mesa', 'skylands', 'isles'].forEach((name) => {
    const { world } = BS.check({ name: 'T', world: BS.worlds.get(name).world }).idea;
    const a = BS.build({ world, parts: [] }).world, b = BS.build({ world: BS.keepWorld(world, { size: [150, 90, 170] }), parts: [] }).world;
    for (let x = -34; x < 34; x++) for (let z = -34; z < 34; z++) for (let y = -2; y < 30; y++) if (a.get(x, y, z) !== b.get(x, y, z)) throw new Error(`${name} changed at ${x}, ${y}, ${z}`);
  }));

  // ---- AI Eyes ----
  // A house with a floor one above the ground, a person inside, and a doorway if asked for.
  const house = (door, x = 0) => [
    { op: 'box', from: [x - 3, 0, -3], to: [x + 3, 0, 3], block: 'planks' }, { op: 'walls', from: [x - 3, 1, -3], to: [x + 3, 3, 3], block: 'plaster' },
    { op: 'box', from: [x - 3, 4, -3], to: [x + 3, 4, 3], block: 'slate_tiles' }, { op: 'block', at: [x, 1, 0], block: 'villager' },
    ...(door ? [{ op: 'box', from: [x, 1, 3], to: [x, 2, 3], block: 'air' }] : []),
  ];
  const cube = (from, to, block = 'stone') => ({ op: 'box', from, to, block });
  test('eyes: a normal house has no problems', () => is(kinds([house(true)]), ''));
  test('eyes: a house without a door is sealed', () => is(kinds([house(false)]), 'sealed'));
  test('eyes: a doorway of one block is too low', () => is(kinds([[...house(false), cube([0, 1, 3], [0, 1, 3], 'air')]]), 'sealed'));
  test('eyes: a fence across the doorway blocks it', () => is(kinds([[...house(true), cube([0, 1, 3], [0, 1, 3], 'fence')]]), 'sealed'));
  test('eyes: a gate in the doorway does not', () => is(kinds([[...house(true), cube([0, 1, 3], [0, 1, 3], 'gate')]]), ''));
  test('eyes: an empty closed space is not a problem', () => is(kinds([[cube([-3, 0, -3], [3, 5, 3]), cube([-2, 1, -2], [2, 4, 2], 'air')]]), ''));
  test('eyes: a room in the air needs stairs', () => {
    const legs = cube([0, 0, -3], [0, 9, -3], 'log'), up = house(true).map((s) => (s.at ? { ...s, at: [s.at[0], s.at[1] + 10, s.at[2]] } : { ...s, from: [s.from[0], s.from[1] + 10, s.from[2]], to: [s.to[0], s.to[1] + 10, s.to[2]] }));
    is(kinds([[legs, ...up]]), 'sealed');
    const stairs = Array.from({ length: 10 }, (_, i) => cube([0, i, 13 - i], [0, i, 13 - i]));
    is(kinds([[legs, ...up, ...stairs]]), '');
  });
  test('eyes: spiral stairs with a rail lead up to the next floor', () => {
    const tower = [cube([-5, 0, -5], [5, 0, 5]), { op: 'walls', from: [-5, 1, -5], to: [5, 9, 5], block: 'plaster' }, cube([-4, 5, -4], [4, 5, 4], 'planks'), cube([-5, 10, -5], [5, 10, 5]), cube([0, 1, 5], [0, 2, 5], 'air'), cube([4, 6, 4], [4, 6, 4], 'bed')];
    is(kinds([tower]), 'sealed');
    is(kinds([[...tower, { op: 'spiral', center: [0, 1, 0], radius: 2, height: 5, width: 1, block: 'planks', rail: 'fence' }]]), '');
  });
  test('eyes: a fix can move a part and add to it, and then nothing is wrong', () => {
    const before = eyes([house(true), [...house(true, 2), cube([8, 5, 0], [8, 5, 0], 'lantern')]]);
    is(before.report.problems.map((p) => p.kind).join(), 'overlap,loose');
    const fixed = BS.parse(JSON.stringify({ change: true, parts: [{ name: 'B', at: [12, 0, 0] }, { name: 'B', add: [cube([8, 0, 0], [8, 4, 0], 'fence')] }] }), before.idea);
    yes(fixed.ok, fixed.errors.join(' '));
    is(BS.inspect(fixed.idea, BS.build(fixed.idea)).total, 0);
  });
  test('eyes: a piece in the air floats', () => is(kinds([[cube([0, 5, 0], [3, 5, 3])]]), 'floating'));
  test('eyes: blocks that meet at a corner hold each other', () => is(kinds([[cube([0, 0, 0], [0, 2, 0]), cube([1, 3, 1], [4, 3, 4])]]), ''));
  test('eyes: loose lanterns are one problem', () => {
    const { report } = eyes([[cube([0, 5, 0], [0, 5, 0], 'lantern'), cube([9, 5, 0], [9, 5, 0], 'lantern')]]);
    is(report.problems.map((p) => p.title).join(), 'Loose lantern in 2 places in “A”');
    is(report.problems[0].cells.length, 2);
  });
  test('eyes: without land, the biggest piece is the build', () => is(kinds([[cube([0, 0, 0], [5, 5, 5]), cube([0, 9, 0], [2, 9, 2])]], { terrain: 'empty' }), 'floating'));
  test('eyes: people in the floor, in the ceiling and on nothing', () => {
    is(eyes([[cube([-3, 0, -3], [3, 0, 3]), cube([0, 0, 0], [0, 0, 0], 'villager')]]).report.problems[0].title, 'Villager stuck in “A”');
    is(eyes([[cube([0, 0, 0], [0, 0, 0], 'villager'), cube([0, 1, 0], [0, 1, 0])]]).report.problems[0].title, 'Villager with a block in the head in “A”');
    is(eyes([[cube([0, 0, 0], [0, 3, 0]), cube([1, 2, 0], [1, 2, 0], 'sheep')]]).report.problems[0].title, 'Sheep on nothing in “A”');
  });
  test('eyes: a building through another one is an overlap', () => {
    is(kinds([house(true), house(true, 2)]), 'overlap');
    is(kinds([house(true), house(true, 20)]), '');
  });
  test('eyes: a path over a doorstep is not an overlap', () => is(kinds([house(true), [{ op: 'box', from: [0, 0, 3], to: [0, 0, 12], block: 'path' }]]), ''));
  test('eyes: the fix message has places, the map and the change format', () => {
    const c = BS.check({ name: 'Test', world: { terrain: 'flat', trees: 0 }, parts: [{ name: 'Lamp', at: [10, 0, 0], build: [cube([1, 5, 2], [1, 5, 2], 'lantern')] }] }), result = BS.build(c.idea);
    const text = BS.fixMessage(c.idea, result, BS.inspect(c.idea, result));
    for (const words of ['[11,5,2]', '[1,5,2]', 'A = Lamp', '"change":true']) yes(text.includes(words), `${words} is missing`);
  });
  test('eyes: the map shows parts, ground and water', () => {
    const { idea: i, result } = eyes([[cube([0, 0, 0], [2, 0, 2])]]), rows = BS.textMap(i, result).split('\n');
    is(rows[3], '    0 ..AAA..');
  });
  test('eyes: the fix message for a very broken build stays short', () => {
    const { idea: i, result, report } = eyes([Array.from({ length: 60 }, (_, n) => cube([(n % 10) * 6 - 30, 5, Math.floor(n / 10) * 6 - 18], [(n % 10) * 6 - 28, 5, Math.floor(n / 10) * 6 - 16]))]);
    is(report.total, 60);
    is(report.problems.length, 40);
    yes(BS.fixMessage(i, result, report).length < 9000, 'it is too long');
  });
  test('eyes: the examples have no problems', () => BS.examples.forEach((raw) => {
    const { idea: i } = BS.check(raw), { problems } = BS.inspect(i, BS.build(i));
    is(problems.map((p) => `${p.title} ${JSON.stringify(p.box)}`).join('; '), '');
  }));

  // These run against pretend storage, so your own saved ideas are never touched.
  const IDEA = 'block-sandbox:idea:', ADDED = 'block-sandbox:examples-added';
  function storage(items = {}, refuses = () => false) {
    const kept = new Map(Object.entries(items));
    return {
      kept,
      get length() { return kept.size; },
      key: (i) => [...kept.keys()][i],
      getItem: (key) => (kept.has(key) ? kept.get(key) : null),
      setItem(key, value) { if (refuses(key)) throw new Error('full'); kept.set(key, String(value)); },
      removeItem: (key) => kept.delete(key),
    };
  }
  function withStorage(get, fn) {
    const before = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', { configurable: true, get });
    try { return fn(BS.library); } finally { Object.defineProperty(window, 'localStorage', before); }
  }
  const listed = (library, query) => library.list(query).map((r) => r.idea.name).join(', ');
  const lookup = (query, ...ideas) => withStorage(() => fake, (library) => {
    library.load();
    library.list().forEach((r) => library.remove(r.id));
    ideas.forEach((extra, i) => library.restore({ id: `t${i}`, idea: BS.check(idea([{ op: 'block', at: [0, 0, 0], block: 'stone' }], extra)).idea, saved: i, pinned: extra.pinned === true }));
    return listed(library, query);
  });
  const fake = storage();

  test('search: a name beats a tag, a part and the summary', () => {
    const part = [{ name: 'Tree', build: [{ op: 'block', at: [0, 0, 0], block: 'stone' }] }];
    is(lookup('tree', { name: 'Treehouse' }, { name: 'B', tags: ['tree'] }, { name: 'C', parts: part }, { name: 'D', summary: 'By a tree' }), 'Treehouse, B, C, D');
  });
  test('search: the start of a word beats the middle', () => is(lookup('house', { name: 'House' }, { name: 'Treehouse' }), 'House, Treehouse'));
  test('search: every word has to be there, in any order', () => is(lookup('lake CABIN', { name: 'Cabin by the lake' }, { name: 'Cabin' }), 'Cabin by the lake'));
  test('search: a tie goes to pinned ideas, then the newest', () => is(lookup('hut', { name: 'Hut 1', pinned: true }, { name: 'Hut 2' }, { name: 'Hut 3' }), 'Hut 1, Hut 3, Hut 2'));
  test('search: symbols are plain text', () => is(lookup('(', { name: 'Hut (old)' }, { name: 'Hut' }), 'Hut (old)'));

  const EXAMPLES = BS.examples.length;
  test('storage: examples are saved once, and deleted ones stay deleted', () => {
    const disk = storage();
    withStorage(() => disk, (library) => {
      yes(library.load(), 'it said something was not saved');
      is(library.count(), EXAMPLES);
      library.remove(library.list()[0].id);
      yes(library.load(), 'it said something was not saved');
      is(library.count(), EXAMPLES - 1);
    });
  });
  test('storage: the examples still open when it is blocked', () => withStorage(() => { throw new Error('blocked'); }, (library) => {
    is(library.load(), false);
    is(library.count(), EXAMPLES);
  }));
  test('storage: the examples still open when it is full, and are saved once there is room', () => {
    let full = true;
    const disk = storage({}, () => full);
    withStorage(() => disk, (library) => {
      is(library.load(), false);
      is(library.count(), EXAMPLES);
      full = false;
      yes(library.load(), 'it said something was not saved');
      is([...disk.kept.keys()].filter((key) => key.startsWith(IDEA)).length, EXAMPLES);
    });
  });
  test('storage: an example you changed is kept when a newer one comes out', () => {
    const raw = BS.examples.find((e) => e.edition), key = `${IDEA}example-${raw.key}`;
    const mine = { [key]: JSON.stringify({ idea: { ...BS.check(raw).idea, name: 'Zigzag' }, saved: 1 }), [ADDED]: '[]' };
    const after = (disk) => withStorage(() => disk, (library) => { library.load(); return listed(library, 'zigzag'); });
    is(after(storage(mine)), 'Zigzag (old)');
    const full = storage(mine, (k) => k === key); // room for the copy, but not for the new one
    is(after(full), 'Zigzag');
    is(JSON.parse(full.kept.get(key)).idea.name, 'Zigzag');
    is([...full.kept.values()].filter((v) => v.includes('Zigzag')).length, 1);
  });

  const failed = results.filter(([ok]) => !ok).length;
  document.getElementById('total').textContent = failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`;
  document.getElementById('results').append(...results.map(([ok, name]) => BS.el('li', { text: `${ok ? 'Pass' : 'FAIL'}: ${name}` })));
})();
