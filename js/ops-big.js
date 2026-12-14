// Bigger build steps: whole rooms, towers, treetops, roots, tunnels and paths.
// They save an AI from placing every wall by hand, and they can all be furnished and changed afterwards.
(function () {
  'use strict';
  const { ops, hash } = BS,{ point, block, number, flag, choice, sort } = BS.fields;
  const SLATE = ['slate_tiles', 'slate_tiles', 'slate_tiles', 'slate_tiles', 'slate_tiles', 'slate_tiles', 'slate_cobble'];

  ops.add('room', {
    help: 'a finished room with floor, posts, windows and a gable roof. from and to are opposite floor corners and the y of from is the floor. height is the wall height, axis is the ridge direction, base is a different bottom row, brace leans supports towards a point below (such as a trunk) and hangs corner lanterns. The walls stand exactly on the from and to edges, starting one block above the floor. Cut doorways afterwards in the wall itself: for a room from [-5,0,-4] to [5,0,4], a doorway in the +z wall is a box of "air" from [0,1,4] to [1,2,4]',
    fields: { from: point(), to: point(), height: number(3, 12, 4), axis: choice(['x', 'z'], 'x'), wall: block('dark_planks'), floor: block('dark_planks'), post: block('dark_log'), trim: block('smooth_log'), base: block(null), window: block('glass'), roof: block(SLATE), edge: block('slate_bricks'), cap: block('slate_slab'), brace: { ...point(), default: null } },
    run(o, { put, fill }) {
      const [a, b] = sort(o.from, o.to), [x0, , z0] = a, [x1, , z1] = b, y = o.from[1], h = Math.round(o.height);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const ex = x === x0 || x === x1, ez = z === z0 || z === z1;
        put(x, y, z, o.floor);
        if ((x - x0) % 4 === 0 || ez) put(x, y - 1, z, o.post);
        for (let j = 1; j <= h; j++) {
          if (ex && ez) { put(x, y + j, z, o.post); continue; }
          if (!ex && !ez) { put(x, y + j, z, 'air'); continue; }
          const k = ez ? x - x0 : z - z0, left = (ez ? x1 - x0 : z1 - z0) - k;
          put(x, y + j, z, k % 5 === 0 && left > 2 ? o.post : j === 1 && o.base ? o.base : j > 1 && j < h && k > 1 && left > 1 ? o.window : j === h ? o.trim : o.wall);
        }
      }
      const along = o.axis === 'x', [s0, s1, r0, r1] = along ? [z0 - 2, z1 + 2, x0 - 2, x1 + 2] : [x0 - 2, x1 + 2, z0 - 2, z1 + 2];
      const place = (ridge, level, side, what) => (along ? put(ridge, level, side, what) : put(side, level, ridge, what));
      const middle = (s0 + s1) / 2;
      let top = y + h;
      for (let s = s0; s <= s1; s++) {
        const d = Math.min(s - s0, s1 - s), level = y + h - 1 + d;
        top = Math.max(top, level);
        for (let r = r0; r <= r1; r++) place(r, level, s, r === r0 || r === r1 ? (d === 0 ? o.edge : o.post) : o.roof);
        if (d > 2) for (let up = y + h + 1; up < level; up++) for (const r of [r0 + 2, r1 - 2]) place(r, up, s, Math.abs(s - middle) < 1.6 && up < y + h + 4 ? o.window : o.trim);
      }
      for (let r = r0; r <= r1; r++) place(r, top + 1, Math.round(middle), o.cap);
      if (!o.brace) return;
      for (const x of [x0, x1]) for (const z of [z0, z1]) {
        const far = Math.hypot(x - o.brace[0], z - o.brace[2]), n = Math.max(2, far - 4);
        for (let k = 0; k < n; k++) put(x + ((o.brace[0] - x) * k) / far, y - 2 - k * 0.8, z + ((o.brace[2] - z) * k) / far, o.post);
        fill(x + (x === x0 ? -1 : 1), y + h - 2, z, 'lantern');
      }
    },
  });

  const SHAPES = {
    round: (x, z) => Math.hypot(x, z),
    octagon: (x, z) => Math.max(Math.abs(x), Math.abs(z), (Math.abs(x) + Math.abs(z)) * 0.72),
  };
  ops.add('tower', {
    help: 'one round or eight-sided storey: floor, railed deck, windowed walls and a pointed roof that starts at height + 1 above the floor. roof_to is the radius where the roof stops (use a big one to stack another storey on top), steep doubles the roof slope, eave is how far it hangs over',
    fields: { center: point(), radius: number(2, 24), height: number(3, 12, 4), shape: choice(['octagon', 'round'], 'octagon'), deck: number(0, 6, 1.6), eave: number(0, 5, 2), roof_to: number(0, 24, 1), steep: flag(), posts: number(4, 32, 8), wall: block('dark_planks'), floor: block('dark_planks'), post: block('dark_log'), trim: block('smooth_log'), base: block(null), window: block('glass'), rail: block('dark_fence'), roof: block(SLATE), edge: block('slate_bricks') },
    run(o, { put, fill }) {
      const [cx, y, cz] = o.center, far = SHAPES[o.shape], r = o.radius, h = Math.round(o.height), posts = Math.round(o.posts);
      const scan = (size, fn) => { const n = Math.ceil(size) + 1; for (let x = -n; x <= n; x++) for (let z = -n; z <= n; z++) fn(x, z, far(x, z)); };
      scan(r + o.deck, (x, z, d) => {
        const rim = d > r + o.deck - 0.7;
        if (d <= r + o.deck + 0.4) {
          put(cx + x, y, cz + z, rim ? o.edge : d > r - 0.5 ? o.trim : o.floor);
          if (rim && o.deck > 1) fill(cx + x, y + 1, cz + z, o.rail);
          if (d < r + 0.3 && (x === 0 || z === 0 || Math.abs(x) === Math.abs(z))) put(cx + x, y - 1, cz + z, o.post);
        }
        if (d <= r + 0.4 && d > r - 0.6) {
          const k = ((Math.atan2(z, x) / (Math.PI * 2) + 1) * posts) % 1, post = k < 0.16 || k > 0.84;
          for (let j = 1; j <= h; j++) put(cx + x, y + j, cz + z, post ? o.post : j === h ? o.trim : j > 1 && k > 0.28 && k < 0.72 ? o.window : j === 1 && o.base ? o.base : o.wall);
        } else if (d < r - 0.5) for (let j = 1; j <= h; j++) put(cx + x, y + j, cz + z, 'air');
      });
      const wide = r + o.eave;
      let level = y + h + 1;
      for (let q = wide; q >= o.roof_to - 1e-6; q -= o.steep ? 0.5 : 1) {
        const first = q === wide;
        scan(wide, (x, z, d) => {
          if (d <= q + 0.4 && d > q - 1.5) put(cx + x, level, cz + z, first ? o.edge : o.roof);
          if (first && d <= q + 0.4 && d > q - 0.6 && hash(x, y, z + cx) < 0.16) fill(cx + x, level - 1, cz + z, 'lantern');
        });
        level++;
      }
      const braces = Math.ceil(r * 0.62);
      for (let i = 0; i < 8; i++) for (let k = 0; k < braces; k++) {
        const angle = (i * Math.PI) / 4, q = Math.min(2 + k, r);
        put(cx + Math.cos(angle) * q, y - 1 - (braces - k), cz + Math.sin(angle) * q, o.post);
      }
    },
  });

  ops.add('canopy', {
    help: 'a tall layered treetop, wide at the bottom and pointed at the top. center is its bottom middle. Leaves never replace other blocks',
    fields: { center: point(), radius: number(2, 24), height: number(4, 48), block: block('pine_leaves') },
    run(o, { fill }) {
      const [cx, cy, cz] = o.center, n = Math.round(o.height);
      for (let y = 0; y <= n; y++) {
        const k = n - y, r = k < 2 ? 0.5 : Math.max(1, o.radius * (0.1 + (0.9 * k) / n) * (0.58 + (0.42 * (k % 5)) / 4)), reach = Math.ceil(r);
        for (let x = -reach; x <= reach; x++) for (let z = -reach; z <= reach; z++) {
          const d = Math.hypot(x, z);
          if (d <= r + 0.25 && !(d > r - 0.7 && k % 5 === 4 && hash(cx + x, y, cz + z) < 0.25)) fill(cx + x, cy + y, cz + z, o.block);
        }
      }
    },
  });

  ops.add('roots', {
    help: 'thick roots spreading from a trunk. radius is the trunk radius, reach is how far they go out, height is how high they climb the trunk',
    fields: { center: point(), radius: number(1, 12), reach: number(1, 12, 4), height: number(1, 16, 6), count: number(3, 32, 14), block: block('dark_log') },
    run(o, { put, ground }) {
      const count = Math.round(o.count), [cx, , cz] = o.center;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2, tall = o.height * (0.4 + hash(i, 1, 70) * 0.6);
        for (let k = 0; k < o.reach; k++) {
          const x = Math.round(cx + Math.cos(angle) * (o.radius + k)), z = Math.round(cz + Math.sin(angle) * (o.radius + k)), low = ground(x, z);
          for (let y = -1; y < tall * (1 - k / o.reach); y++) put(x, low + 1 + y, z, o.block);
        }
      }
    },
  });

  ops.add('tunnel', {
    help: 'a lined passage through the ground between two floor points, with arches and lanterns. It only replaces solid blocks, so it joins rooms that are already dug out',
    fields: { from: point(), to: point(), width: number(1, 9, 5), height: number(2, 9, 5), wall: block(['stone', 'cobble']), floor: block(['stone_bricks', 'planks']), ceiling: block('planks'), arch: block('log'), gap: number(3, 20, 7) },
    run(o, { put, empty, spend }) {
      const dx = o.to[0] - o.from[0], dz = o.to[2] - o.from[2], long = Math.hypot(dx, dz);
      if (long < 1) return;
      const ux = dx / long, uz = dz / long, half = o.width / 2 + 0.1, reach = Math.ceil(half + 2), high = Math.round(o.height), [a, b] = sort(o.from, o.to);
      for (let x = a[0] - reach; x <= b[0] + reach; x++) for (let z = a[2] - reach; z <= b[2] + reach; z++) {
        spend();
        const px = x - o.from[0], pz = z - o.from[2], t = px * ux + pz * uz, side = Math.abs(px * uz - pz * ux);
        if (side > half + 1 || t < 0 || t > long) continue;
        const wall = side > half, arch = t % o.gap < 1.1, y = Math.round(o.from[1] + ((o.to[1] - o.from[1]) * t) / long);
        for (let j = 0; j <= high + 1; j++) {
          if (empty(x, y + j, z)) continue;
          if (j === 0) put(x, y, z, o.floor);
          else if (wall || j === high + 1) put(x, y + j, z, arch ? o.arch : wall ? o.wall : o.ceiling);
          else put(x, y + j, z, arch && side > half - 0.95 ? (j === high ? o.arch : j === high - 1 ? 'lantern' : 'air') : 'air');
        }
      }
    },
  });

  ops.add('path', {
    help: 'a path painted onto the ground along a list of points like [x,0,z] (y is ignored). It follows hills, clears plants and stops at water',
    fields: { points: { type: 'points' }, width: number(1, 9, 3), block: block('path') },
    // AIs sometimes write these points as [x, z, 0]. Two in a row straight above each other make no sense on a path, so that gives it away.
    tidy(o) {
      const p = o.points;
      if (!p.every((q) => q[2] === 0) || !p.some((q, i) => i > 0 && q[0] === p[i - 1][0] && q[1] !== p[i - 1][1])) return '';
      o.points = p.map(([x, z]) => [x, 0, z]);
      return 'its points were written as [x, z, 0], so they were read as [x, 0, z].';
    },
    run(o, { put, ground, nameAt, spend }) {
      const done = new Set(), half = (o.width - 1) / 2 + 0.2;
      const paint = (cx, cz) => {
        spend();
        for (let x = Math.ceil(cx - half); x <= cx + half; x++) for (let z = Math.ceil(cz - half); z <= cz + half; z++) {
          if (done.has(`${x},${z}`)) continue;
          done.add(`${x},${z}`);
          const y = ground(x, z);
          if (nameAt(x, y + 1, z) === 'water' || nameAt(x, y, z) === 'air') continue;
          put(x, y, z, o.block);
          for (let up = 1; up <= 3; up++) { const name = nameAt(x, y + up, z); if (name !== 'air' && (name.endsWith('leaves') || BS.blocks.get(name).look === 'plant')) put(x, y + up, z, 'air'); }
        }
      };
      o.points.forEach((p, i) => {
        const q = o.points[i + 1] || p, n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[2] - p[2]) * 2));
        for (let k = 0; k <= n; k++) paint(p[0] + ((q[0] - p[0]) * k) / n, p[2] + ((q[2] - p[2]) * k) / n);
      });
    },
  });
})();
