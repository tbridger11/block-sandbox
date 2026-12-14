// Open tests.html in a browser to run these. They cover the checker and the builder, which everything else relies on.
(function () {
  'use strict';
  const results = [];
  const test = (name, fn) => { try { fn(); results.push([true, name]); } catch (e) { results.push([false, `${name}: ${e.message}`]); } };
  const is = (a, b) => { if (a !== b) throw new Error(`expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
  const yes = (value, why) => { if (!value) throw new Error(why); };
  const idea = (build, extra = {}) => ({ name: 'Test', world: { terrain: 'empty' }, parts: [{ name: 'A', build }], ...extra });
  const built = (build, extra) => { const c = BS.check(idea(build, extra)); yes(c.ok, c.errors.join(' ')); return BS.build(c.idea); };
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
  test('every landscape builds', () => BS.terrains.names().forEach((terrain) => BS.build(BS.check({ name: 'T', world: { terrain, trees: 1, clearing: 5 }, parts: [] }).idea)));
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
  test('broken JSON gets a message', () => yes(BS.parse('{"name": "Hut", }').errors[0].includes('broken'), 'no message'));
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
  const says = (r, words) => { yes(!r.ok, 'it was accepted'); yes(r.errors.join(' ').includes(words), `the message was: ${r.errors.join(' ')}`); };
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
  test('a whole new build still replaces the old one', () => is(names(change({ name: 'New', world: {}, parts: [{ name: 'Z', build: [stone] }] })), 'Z'));
  test('mistakes in a change are named as the AI wrote them', () => {
    says(change({ change: true, parts: [{ name: 'B', add: [{ op: 'block', at: [0, 0, 0], block: 'golld' }] }] }), 'parts[0].add[0].block');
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

  const failed = results.filter(([ok]) => !ok).length;
  document.getElementById('total').textContent = failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`;
  document.getElementById('results').append(...results.map(([ok, name]) => BS.el('li', { text: `${ok ? 'Pass' : 'FAIL'}: ${name}` })));
})();
