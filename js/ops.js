// The build steps an idea can use. Adding one here is enough: the checker and the AI prompt pick it up by themselves.
//
// Each step has:
//   help    one line telling the AI what it does
//   fields  what it accepts. A field without a "default" must be given.
//   tidy    optional. Puts a common slip right in a checked step, and returns a note saying what it did
//   run     places the blocks. tools.put(x, y, z, block) is the only way to change the world.
(function () {
  'use strict';
  const { ops } = BS;

  const point = (help) => ({ type: 'point', help });
  const block = (fallback) => ({ type: 'block', default: fallback });
  const number = (min, max, fallback) => ({ type: 'number', min, max, default: fallback });
  const flag = () => ({ type: 'flag', default: false });
  const choice = (options, fallback) => ({ type: 'choice', options, default: fallback });
  const sort = (a, b) => [a.map((v, k) => Math.min(v, b[k])), a.map((v, k) => Math.max(v, b[k]))];
  BS.fields = { point, block, number, flag, choice, sort }; // for step files like ops-big.js

  ops.add('block', {
    help: 'one block',
    fields: { at: point(), block: block() },
    run: (o, { put }) => put(...o.at, o.block),
  });

  ops.add('blocks', {
    help: 'the same block in several places',
    fields: { points: { type: 'points' }, block: block() },
    run: (o, { put }) => o.points.forEach((p) => put(...p, o.block)),
  });

  ops.add('box', {
    help: 'a filled box between two corners. hollow keeps only the outside. Use block "air" to cut a hole',
    fields: { from: point(), to: point(), block: block(), hollow: flag() },
    run(o, { put }) {
      const [a, b] = sort(o.from, o.to);
      for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) for (let x = a[0]; x <= b[0]; x++) {
        const edge = x === a[0] || x === b[0] || y === a[1] || y === b[1] || z === a[2] || z === b[2];
        if (!o.hollow || edge) put(x, y, z, o.block);
      }
    },
  });

  ops.add('walls', {
    help: 'the four sides of a box, with no floor or ceiling. corners sets a different block for the corner posts',
    fields: { from: point(), to: point(), block: block(), corners: block(null) },
    run(o, { put }) {
      const [a, b] = sort(o.from, o.to);
      for (let y = a[1]; y <= b[1]; y++) for (let z = a[2]; z <= b[2]; z++) for (let x = a[0]; x <= b[0]; x++) {
        const ex = x === a[0] || x === b[0], ez = z === a[2] || z === b[2];
        if (ex || ez) put(x, y, z, ex && ez && o.corners ? o.corners : o.block);
      }
    },
  });

  ops.add('line', {
    help: 'a straight line of blocks, at any angle',
    fields: { from: point(), to: point(), block: block() },
    run(o, { put }) {
      const n = Math.max(1, ...o.from.map((v, k) => Math.ceil(Math.abs(o.to[k] - v))));
      for (let i = 0; i <= n; i++) put(...o.from.map((v, k) => v + ((o.to[k] - v) * i) / n), o.block);
    },
  });

  ops.add('cylinder', {
    help: 'an upright round shape. center is the middle of the bottom layer. height 1 makes a disc, hollow makes a ring',
    fields: { center: point(), radius: number(0, 48), height: number(1, 96, 1), block: block(), hollow: flag() },
    run(o, { put }) {
      const [cx, cy, cz] = o.center, r = o.radius;
      for (let y = 0; y < o.height; y++) for (let z = Math.ceil(cz - r - 1); z <= cz + r + 1; z++) for (let x = Math.ceil(cx - r - 1); x <= cx + r + 1; x++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d <= r + 0.3 && (!o.hollow || d > r - 0.7)) put(x, cy + y, z, o.block);
      }
    },
  });

  ops.add('sphere', {
    help: 'a ball. hollow keeps only the shell, half keeps only the top (a dome)',
    fields: { center: point(), radius: number(0, 32), block: block(), hollow: flag(), half: flag() },
    run(o, { put }) {
      const [cx, cy, cz] = o.center, r = o.radius;
      for (let y = o.half ? Math.ceil(cy) : Math.ceil(cy - r - 1); y <= cy + r + 1; y++) for (let z = Math.ceil(cz - r - 1); z <= cz + r + 1; z++) for (let x = Math.ceil(cx - r - 1); x <= cx + r + 1; x++) {
        const d = Math.hypot(x - cx, y - cy, z - cz);
        if (d <= r + 0.2 && (!o.hollow || d > r - 0.9)) put(x, y, z, o.block);
      }
    },
  });

  ops.add('roof', {
    help: 'a sloped roof over the rectangle from..to, starting at the y of from. gable has a ridge along axis and ends fills its two triangles, pyramid slopes on all sides',
    fields: { from: point(), to: point(), block: block(), style: choice(['gable', 'pyramid'], 'gable'), axis: choice(['x', 'z'], 'x'), overhang: number(0, 4, 1), ends: block(null) },
    run(o, { put }) {
      const [a, b] = sort(o.from, o.to), y = o.from[1], v = Math.round(o.overhang);
      const x1 = a[0] - v, x2 = b[0] + v, z1 = a[2] - v, z2 = b[2] + v;
      if (o.style === 'pyramid') {
        for (let k = 0; x1 + k <= x2 - k && z1 + k <= z2 - k; k++) for (let z = z1 + k; z <= z2 - k; z++) for (let x = x1 + k; x <= x2 - k; x++) {
          if (x === x1 + k || x === x2 - k || z === z1 + k || z === z2 - k) put(x, y + k, z, o.block);
        }
        return;
      }
      const alongX = o.axis === 'x', [s1, s2, r1, r2] = alongX ? [z1, z2, x1, x2] : [x1, x2, z1, z2];
      const place = (ridge, side, up, what) => (alongX ? put(ridge, y + up, side, what) : put(side, y + up, ridge, what));
      for (let k = 0; s1 + k <= s2 - k; k++) {
        for (let r = r1; r <= r2; r++) {
          place(r, s1 + k, k, o.block);
          if (s2 - k !== s1 + k) place(r, s2 - k, k, o.block);
        }
        if (o.ends) for (let s = s1 + k + 1; s < s2 - k; s++) if (s >= s1 + v && s <= s2 - v) { place(r1 + v, s, k, o.ends); place(r2 - v, s, k, o.ends); }
      }
    },
  });

  ops.add('spiral', {
    help: 'spiral stairs climbing one block per step around center, with the space above each step cleared. start is the angle of the bottom step, or end fixes the angle of the top step (0 is +x, 90 is +z). rail adds an outside railing with lanterns',
    fields: { center: point(), radius: number(2, 24), height: number(2, 80), width: number(1, 6, 2), block: block(), start: number(0, 360, 0), end: number(0, 360, null), rail: block(null) },
    run(o, { put, fill }) {
      const [cx, cy, cz] = o.center, turn = 1.45 / (o.radius - 0.6), treads = new Map(), high = Math.round(o.height);
      const wide = Math.max(2, o.width); // steps of one block only meet at their corners, which is too tight to walk
      const first = o.end === null ? (o.start * Math.PI) / 180 : (o.end * Math.PI) / 180 - (high - 1) * turn;
      for (let y = 0; y < high; y++) for (let t = -0.5; t <= 0.5; t += 0.1) for (let r = o.radius - wide + 0.6; r <= o.radius; r += 0.5) {
        if (y === high - 1 && t > 0) continue;
        const angle = first + (y + t) * turn;
        treads.set(`${Math.round(cx + Math.cos(angle) * r)},${cy + y},${Math.round(cz + Math.sin(angle) * r)}`, true);
      }
      const cells = [...treads.keys()].map((k) => k.split(',').map(Number));
      for (const [x, y, z] of cells) for (let up = 1; up <= 3; up++) put(x, y + up, z, 'air');
      for (const [x, y, z] of cells) put(x, y, z, o.block);
      // Narrow stairs turn sharply, so a rail can land on the next step. Leave it out there, or nobody could walk up.
      const beside = (x, y, z, what) => { if (![1, 2, 3].some((down) => treads.has(`${Math.round(x)},${y - down},${Math.round(z)}`))) fill(x, y, z, what); };
      if (o.rail) for (let y = 0; y < high - 2; y++) for (const t of [-0.35, 0, 0.35]) {
        const angle = first + (y + t) * turn, x = cx + Math.cos(angle) * (o.radius + 0.5), z = cz + Math.sin(angle) * (o.radius + 0.5);
        beside(x, cy + y, z, o.block);
        beside(x, cy + y + 1, z, o.rail);
        if (t === 0 && y % 6 === 3) beside(x, cy + y + 2, z, 'lantern');
      }
    },
  });

  ops.add('bridge', {
    help: 'a walkway or ramp between two points. sag makes it hang in the middle, edge is the block along both sides, rail goes on top of the edge, lamps puts lantern posts every so many blocks (0 for none), and the space above is cleared',
    fields: { from: point(), to: point(), width: number(1, 15, 3), block: block(), edge: block(null), rail: block(null), lamps: number(0, 30, 0), sag: number(0, 12, 0) },
    run(o, { put, fill }) {
      const dx = o.to[0] - o.from[0], dz = o.to[2] - o.from[2], long = Math.hypot(dx, dz);
      if (long < 1) return;
      const ux = dx / long, uz = dz / long, half = (o.width - 1) / 2, deck = new Map(), sides = new Map();
      const walk = (into, offsets) => {
        for (let s = 0; s <= long; s += 0.25) {
          const t = s / long, y = Math.round(o.from[1] + (o.to[1] - o.from[1]) * t - o.sag * 4 * t * (1 - t));
          for (const q of offsets) {
            const key = `${Math.round(o.from[0] + ux * s - uz * q)},${Math.round(o.from[2] + uz * s + ux * q)}`;
            if (!into.has(key)) into.set(key, y);
          }
        }
      };
      const across = [];
      for (let q = -half; q <= half; q += 0.5) across.push(q);
      walk(deck, across);
      if (o.rail || o.edge) walk(sides, [-half - 1, half + 1]);
      for (const [key, y] of deck) {
        const [x, z] = key.split(',').map(Number);
        for (let up = 1; up <= 3; up++) put(x, y + up, z, 'air');
      }
      for (const [key, y] of deck) { const [x, z] = key.split(',').map(Number); put(x, y, z, o.block); }
      for (const [key, y] of sides) if (!deck.has(key)) {
        const [x, z] = key.split(',').map(Number);
        put(x, y, z, o.edge || o.block);
        if (o.rail) put(x, y + 1, z, o.rail);
      }
      const gaps = o.lamps ? Math.max(1, Math.round(long / o.lamps)) : 0;
      for (let i = 1; i < gaps; i++) for (const q of [-half - 1, half + 1]) {
        const s = (long * i) / gaps, x = Math.round(o.from[0] + ux * s - uz * q), z = Math.round(o.from[2] + uz * s + ux * q), key = `${x},${z}`;
        if (deck.has(key) || !sides.has(key)) continue;
        const y = sides.get(key);
        put(x, y + 1, z, o.edge || o.block);
        fill(x, y + 2, z, o.rail || o.block);
        fill(x, y + 3, z, 'lantern');
        fill(x, y - 1, z, 'chain');
        if (i % 2) fill(x, y - 2, z, 'lantern');
      }
    },
  });

  ops.add('tree', {
    help: 'a whole tree. at is the bottom of the trunk. The giant kinds have a trunk two blocks thick. Leaves never replace other blocks',
    fields: { at: point(), kind: choice(BS.treeKinds, 'pine'), height: number(4, 50, 9) },
    run: (o, { put, fill, trees }) => trees[o.kind]((x, y, z, name) => (name.endsWith('log') ? put : fill)(x, y, z, name), ...o.at, Math.round(o.height)),
  });

  ops.add('scatter', {
    help: 'drops blocks at random on the bare ground inside the rectangle from..to (y is ignored). chance is 0 to 1',
    fields: { from: point(), to: point(), block: block(), chance: number(0, 1, 0.1) },
    run(o, { put, ground, empty }) {
      const [a, b] = sort(o.from, o.to);
      for (let z = a[2]; z <= b[2]; z++) for (let x = a[0]; x <= b[0]; x++) {
        const y = ground(x, z) + 1;
        if (BS.hash(x, 77, z) < o.chance && empty(x, y, z)) put(x, y, z, o.block);
      }
    },
  });

  ops.add('repeat', {
    help: 'runs the steps in build several times, moving by step each time',
    fields: { times: number(1, 64), step: point(), build: { type: 'steps' } },
    run(o, { run }) {
      for (let i = 0; i < Math.round(o.times); i++) run(o.build, o.step[0] * i, o.step[1] * i, o.step[2] * i);
    },
  });
})();
