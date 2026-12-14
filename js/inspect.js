// AI Eyes: looks at a finished build the way a visitor would, and lists what is wrong with it.
// An AI only writes coordinates and never sees the result. This measures the result, so its mistakes can be named exactly.
// It is all plain geometry with no AI in it, so the same build always gets the same answer. docs/ai-eyes.md explains each check.
(function () {
  'use strict';
  const { blocks } = BS;
  const LIMIT = { problems: 40, cells: 4000, listed: 12 };
  const ROOM = 3, FALL = 3, ROOF = 14; // fewest places to stand that count as a room, deepest drop, highest ceiling
  const PEOPLE = ['villager', 'swordsman'], ANIMALS = ['horse', 'cow', 'sheep', 'chicken'];
  const FURNITURE = ['bed', 'pillow', 'table', 'chest', 'barrel', 'workbench', 'furnace', 'bookshelf', 'rug', 'anvil', 'basin', 'potion_stand', 'rune_table', 'sword_rack', ...PEOPLE, ...ANIMALS];

  const all = blocks.all(), flags = (test) => Uint8Array.from(all, (b) => (test(b) ? 1 : 0));
  const named = (names) => flags((b) => names.includes(b.name));
  const thin = (b) => b.boxes && b.boxes.every((box) => box[4] <= 0.1); // rugs and petals
  const living = named([...PEOPLE, ...ANIMALS]), tall = named([...PEOPLE, 'horse']), furniture = named(FURNITURE);
  // What you can walk through, and what you can stand on. Fences are too high to climb.
  const open = flags((b) => b.name === 'air' || b.name === 'gate' || b.look === 'plant' || thin(b) || living[b.id]);
  const floor = flags((b) => !(b.name === 'air' || b.name === 'water' || b.name === 'gate' || b.name === 'chain' || b.look === 'plant' || b.join || thin(b) || living[b.id]));

  // Turns a place in the list of cells into x, y, z and back.
  function grid(world) {
    const { w, d, h, ox, oy, oz } = world, layer = w * d;
    return { w, d, h, layer, size: world.cells.length, at: (i) => [(i % w) - ox, Math.floor(i / layer) - oy, (Math.floor(i / w) % d) - oz] };
  }
  const count = (n, word) => `${n.toLocaleString('en')} ${word}${n === 1 ? '' : 's'}`;
  const most = (counts) => [...counts].sort((a, b) => b[1] - a[1])[0][0];
  const tally = (counts, key) => counts.set(key, (counts.get(key) || 0) + 1);
  const hasLand = (world) => world.ground.some((y) => y > -BS.world.DEPTH - 1);
  function around(g, cells) {
    const min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (const i of cells) g.at(i).forEach((v, k) => { min[k] = Math.min(min[k], v); max[k] = Math.max(max[k], v); });
    return { min, max };
  }

  // ---- 1. Floating: joins the build's blocks into pieces, and keeps the pieces that never touch the land ----
  function floating(world, g) {
    const { cells, owner } = world, seen = new Uint8Array(g.size), pieces = [];
    for (let start = 0; start < g.size; start++) {
      if (!owner[start] || seen[start]) continue;
      const piece = [start];
      let held = false;
      seen[start] = 1;
      for (let n = 0; n < piece.length; n++) {
        const i = piece[n], X = i % g.w, Z = Math.floor(i / g.w) % g.d, Y = Math.floor(i / g.layer);
        // Corners count as touching, as sloped roofs and slanted beams only meet at their edges.
        for (let a = Y > 0 ? -1 : 0; a <= (Y < g.h - 1 ? 1 : 0); a++) for (let b = Z > 0 ? -1 : 0; b <= (Z < g.d - 1 ? 1 : 0); b++) for (let c = X > 0 ? -1 : 0; c <= (X < g.w - 1 ? 1 : 0); c++) {
          const j = i + a * g.layer + b * g.w + c;
          if (!cells[j]) continue;
          if (!owner[j]) held = true; else if (!seen[j]) { seen[j] = 1; piece.push(j); }
        }
      }
      if (!held) pieces.push(piece);
    }
    pieces.sort((a, b) => b.length - a.length);
    return hasLand(world) ? pieces : pieces.slice(1); // in a world without land, the biggest piece is the build itself
  }

  // ---- 2. Sealed rooms: walks in from outside, then looks for furnished places that were never reached ----
  function sealed(world, g) {
    const { cells, owner } = world, up = g.layer;
    const stand = new Uint8Array(g.size), reached = new Uint8Array(g.size), queue = [];
    for (let i = up; i < g.size - up; i++) if (open[cells[i]] && floor[cells[i - up]] && open[cells[i + up]]) stand[i] = 1;
    // Start from every place under the open sky that stands on the land, or on anything if there is no land.
    const land = hasLand(world);
    for (let column = 0; column < up; column++) {
      let i = column + up * (g.h - 1);
      while (i >= up && open[cells[i]]) i -= up;
      i += up;
      if (i < g.size && stand[i] && (!land || Math.floor(i / up) - world.oy <= world.ground[column] + 1)) { reached[i] = 1; queue.push(i); }
    }
    // Calls fn with each neighbour on the same level. Corners also get the two places you would squeeze between.
    const sides = (i, fn, corner) => {
      const X = i % g.w, Z = Math.floor(i / g.w) % g.d;
      for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
        if ((!x && !z) || (x && z && !corner) || X + x < 0 || X + x >= g.w || Z + z < 0 || Z + z >= g.d) continue;
        if (x && z) corner(i + x + z * g.w, i + x, i + z * g.w); else fn(i + x + z * g.w);
      }
    };
    const body = (i) => open[cells[i]] && open[cells[i + up]]; // two free blocks, enough for a person
    // One step in any direction, going up one block or falling a few. Nothing may be in the way of your head.
    const steps = (i, fall, fn) => {
      const move = (j, a = j, b = j) => {
        const level = body(a) || body(b);
        if (stand[j]) { if (level) fn(j); return; }
        if (stand[j + up]) { if (i + 2 * up < g.size && open[cells[i + 2 * up]] && (body(a + up) || body(b + up))) fn(j + up); return; }
        if (!level || !body(j)) return;
        for (let n = 1, k = j - up; n <= fall && k >= up; n++, k -= up) {
          if (stand[k]) { fn(k); return; }
          if (!open[cells[k]]) return;
        }
      };
      sides(i, move, move);
    };
    for (let n = 0; n < queue.length; n++) steps(queue[n], FALL, (j) => { if (!reached[j]) { reached[j] = 1; queue.push(j); } });

    const rooms = [];
    for (let start = up; start < g.size; start++) {
      if (!stand[start] || reached[start]) continue;
      const room = [start], parts = new Map();
      let things = 0, covered = 0;
      reached[start] = 1;
      for (let n = 0; n < room.length; n++) {
        const i = room[n];
        if (furniture[cells[i]]) things++;
        sides(i, (j) => { if (furniture[cells[j]]) things++; });
        for (let k = i + 2 * up, high = 0; k < g.size && high < ROOF; k += up, high++) if (!open[cells[k]]) { covered++; break; }
        if (owner[i - up]) tally(parts, owner[i - up]);
        steps(i, 1, (j) => { if (!reached[j]) { reached[j] = 1; room.push(j); } });
      }
      // An empty space inside a roof is fine. Furniture or people show that somebody was meant to get in.
      if (room.length >= ROOM && things && parts.size && covered > room.length / 2) rooms.push({ cells: room, part: most(parts) - 1 });
    }
    return rooms;
  }

  // ---- 3. People and animals that stand in a floor, in a wall or on nothing ----
  function misplaced(world, g) {
    const { cells, owner } = world, up = g.layer, found = [];
    const solid = (j) => j >= 0 && j < g.size && floor[cells[j]];
    for (let i = up; i < g.size - up; i++) {
      if (!living[cells[i]] || !owner[i]) continue;
      const X = i % g.w, Z = Math.floor(i / g.w) % g.d;
      const boxed = X > 0 && X < g.w - 1 && Z > 0 && Z < g.d - 1 && solid(i - 1) && solid(i + 1) && solid(i - g.w) && solid(i + g.w);
      const why = boxed ? 'sunk' : tall[cells[i]] && solid(i + up) ? 'head' : open[cells[i - up]] || cells[i - up] === blocks.get('water').id ? 'air' : null;
      if (why) found.push({ i, why, part: owner[i] - 1 });
    }
    return found;
  }

  // ---- 4. Overlaps: parts that were built through each other. js/world.js notes every block that one part took from another ----
  function overlaps(world, g, parts) {
    const found = [];
    for (const [key, { count, cells }] of world.taken) {
      const later = Math.floor(key / 256) - 1, earlier = (key % 256) - 1;
      const levels = new Map();
      cells.forEach((i) => tally(levels, Math.floor(i / g.layer)));
      found.push({ later, earlier, count, cells, levels, share: count / (count + parts[earlier].total) });
    }
    return found;
  }

  // Turns the measurements into a list of problems, worst first. Each one has:
  //   title and detail   for people        where and fix   for the AI
  //   cells and box      for the 3D view   parts           numbers of the parts it is about
  BS.inspect = (idea, result) => {
    const { world, parts } = result, g = grid(world), problems = [];
    if (!parts.length) return { problems, total: 0 };
    const name = (p) => `“${idea.parts[p].name}”`;
    const add = (kind, about, cells, words) => problems.push({ kind, parts: about, cells: cells.slice(0, LIMIT.cells), box: around(g, cells), ...words });

    // Small overlaps are normal: paths run up to doors, and rooms share a wall with the tree they hang on.
    for (const o of overlaps(world, g, parts)) {
      if (o.count < 8 || o.share < 0.25 || (o.levels.size < 3 && o.share < 0.6)) continue;
      const space = (p) => (parts[p].total ? `fills [${parts[p].min}] to [${parts[p].max.map((v) => v - 1)}]` : 'has nothing left');
      add('overlap', [o.later, o.earlier], o.cells, {
        title: `${name(o.later)} is built through ${name(o.earlier)}`,
        detail: `It replaced ${count(o.count, 'block')}, which is ${Math.round(o.share * 100)}% of that part.`,
        fix: `${name(o.later)} now ${space(o.later)} and ${name(o.earlier)} ${space(o.earlier)}. Move one of them to free space with a new "at", or rebuild it smaller.`,
      });
    }

    for (const r of sealed(world, g)) add('sealed', [r.part], r.cells, {
      title: `No way into a room in ${name(r.part)}`,
      detail: 'It has furniture or people, but you cannot walk to it from outside.',
      fix: 'Cut a doorway 2 high (a box of "air" in the wall), or build stairs or a spiral up to it with a hole in the floor above them.',
    });

    const loose = new Map();
    for (const piece of floating(world, g)) {
      const owners = new Map();
      piece.forEach((i) => tally(owners, world.owner[i]));
      const p = most(owners) - 1, block = all[world.cells[piece[0]]].label.toLowerCase();
      if (piece.length > 3) {
        add('floating', [p], piece, {
          title: `A piece of ${name(p)} floats`,
          detail: `${count(piece.length, 'block')} touch neither the ground nor the rest of the build.`,
          fix: 'Build what should hold it up, such as walls or posts that reach it, or move it so that it touches the rest.',
        });
        continue;
      }
      const key = `${p} ${block}`;
      if (!loose.has(key)) loose.set(key, { p, block, cells: [], pieces: 0 });
      const l = loose.get(key);
      l.cells.push(...piece);
      l.pieces++;
    }

    const people = new Map();
    for (const m of misplaced(world, g)) {
      const key = `${m.part} ${m.why}`;
      if (!people.has(key)) people.set(key, { ...m, cells: [] });
      people.get(key).cells.push(m.i);
    }
    for (const m of people.values()) {
      const who = m.cells.length === 1 ? all[world.cells[m.i]].label : `${m.cells.length} people or animals`, one = m.cells.length === 1;
      add('people', [m.part], m.cells, {
        sunk: { title: `${who} stuck in ${name(m.part)}`, detail: 'Solid blocks on all four sides.', fix: 'They share a level with the floor. Put the floor back there and move them up by 1.' },
        head: { title: `${who} with a block in the head in ${name(m.part)}`, detail: 'A person needs two free blocks.', fix: 'Move them, or clear the block above them.' },
        air: { title: `${who} on nothing in ${name(m.part)}`, detail: `There is no floor under ${one ? 'it' : 'them'}.`, fix: 'Put a floor block below them, or move them onto the floor.' },
      }[m.why]);
    }

    for (const l of loose.values()) add('loose', [l.p], l.cells, {
      title: `Loose ${l.block}${l.pieces === 1 ? '' : ` in ${l.pieces} places`} in ${name(l.p)}`,
      detail: `Nothing holds ${l.pieces === 1 ? 'it' : 'them'} up.`,
      fix: 'Hang it from a chain or beam that reaches the ceiling, stand it on something, or move it next to a wall.',
    });
    return { problems: problems.slice(0, LIMIT.problems), total: problems.length };
  };

  // ---- Telling the AI ----
  // Places as the AI writes them: single spots when there are few, otherwise the box around them.
  function where(idea, world, problem) {
    const g = grid(world), shift = idea.parts[problem.parts[0]].at;
    const say = (move) => {
      const own = (v) => `[${v.map((n, k) => n - move[k])}]`;
      return problem.cells.length <= 6 ? problem.cells.map((i) => own(g.at(i))).join(', ') : `${own(problem.box.min)} to ${own(problem.box.max)}`;
    };
    return `${say([0, 0, 0])}${shift.some(Boolean) ? `. Counted from the "at" of that part: ${say(shift)}` : ''}`;
  }

  // A map from above in plain text, as a chat without pictures can still read that.
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  BS.textMap = (idea, { world, whole }, wide = 44) => {
    const water = blocks.get('water').id, edge = 2;
    const from = [0, 2].map((k) => whole.min[k] - edge), to = [0, 2].map((k) => whole.max[k] + edge);
    const step = Math.max(1, Math.ceil(Math.max(to[0] - from[0], to[1] - from[1]) / wide)), rows = [], used = new Set();
    const top = (x, z) => {
      for (let y = world.h - 1 - world.oy; y >= -world.oy; y--) { const i = world.index(x, y, z); if (i >= 0 && world.cells[i]) return i; }
      return -1;
    };
    for (let z = from[1]; z < to[1]; z += step) {
      let row = '';
      for (let x = from[0]; x < to[0]; x += step) {
        const seen = new Map();
        for (let a = 0; a < step; a++) for (let b = 0; b < step; b++) {
          const i = top(x + a, z + b);
          tally(seen, i < 0 ? ' ' : world.owner[i] ? LETTERS[world.owner[i] - 1] || '#' : world.cells[i] === water ? '~' : '.');
        }
        const built = [...seen].filter(([c]) => !' .~'.includes(c)), mark = most(built.length ? built : seen);
        if (built.length) used.add(mark);
        row += mark;
      }
      rows.push(`${String(z).padStart(5)} ${row}`);
    }
    return [
      `The build from above. Each letter covers ${step} x ${step} blocks. The first column is x = ${from[0]} and x goes up to the right. The number before each row is its z.`,
      ...rows,
      `Key: ${idea.parts.map((p, i) => [LETTERS[i] || '#', p.name]).filter(([c]) => used.has(c)).map(([c, n]) => `${c} = ${n}`).join(', ')}, . = ground, ~ = water`,
    ].join('\n');
  };

  // What is wrong, as a wish that fits in any prompt.
  BS.problemText = (idea, result, { problems, total }) => [
    `I built your answer and measured it. ${total === 1 ? 'This problem was' : `These ${total} problems were`} found. Places are [x,y,z] counted from the middle of the world.`,
    ...problems.slice(0, LIMIT.listed).map((p, i) => `${i + 1}. ${p.title}. ${p.detail}\n   Where: ${where(idea, result.world, p)}\n   Fix: ${p.fix}`),
    total > LIMIT.listed ? `The other ${total - LIMIT.listed} come after these are fixed.` : '',
    '', BS.textMap(idea, result),
  ].filter((line, i, list) => line || list[i - 1]).join('\n');

  // For the chat that made the build. It knows the steps and blocks already, so this only adds how to send a change.
  BS.fixMessage = (idea, result, report) => [
    BS.problemText(idea, result, report), '',
    'Fix these and keep everything else as it is. If something is meant to be like that, leave it. Send only what changes, as one ```json code block in this shape:',
    '{"change":true,"parts":[{"name":"Existing part","add":[ extra steps ]},{"name":"Part to redo","at":[0,0,0],"build":[ all its steps ]},{"name":"Part to move","at":[5,0,0]}]}',
    '"add" puts steps after the ones a part has, counted from its own "at". "build" replaces all of its steps. Use block "air" to take blocks away. Never put "at" and "add" together: to move a part and add to it, list it twice.',
  ].join('\n');
})();
