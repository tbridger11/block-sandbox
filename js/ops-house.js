// A whole house made of several sections. AIs get single walls right, but not the places where sections and roofs meet.
// So this step works those out: one height for every roof, and the highest one wins wherever two of them cross.
(function () {
  'use strict';
  const { ops } = BS, { block, number, choice, sort } = BS.fields;
  const MOST = 12; // sections in one house
  const SIDES = { '+z': [0, 1], '-z': [0, -1], '+x': [1, 0], '-x': [-1, 0] };

  const within = (s, x, z) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1;
  const indoors = (s, x, z) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1;
  // The level of the roof above a place. It is the first free block above the walls, and one higher for each block inwards.
  const roofAt = (s, x, z) => s.top + 1 + (s.axis === 'x' ? Math.min(z - s.z0, s.z1 - z) : Math.min(x - s.x0, s.x1 - x));
  // Is this place inside a section, counting the space under its roof?
  const inside = (s, x, y, z) => y < roofAt(s, x, z) && (within(s, x, z) ? y >= s.y : y > s.top && s.host !== null && within(s.roof, x, z) && within(s.host, x, z));
  // How much wall two sections share. 0 means that they do not meet, or only at a corner.
  function shared(s, h) {
    if (s.y > h.top || s.top < h.y) return 0;
    const across = (k) => Math.min(s[`${k}1`], h[`${k}1`]) - Math.max(s[`${k}0`], h[`${k}0`]), [x, z] = [across('x'), across('z')];
    return x < -1 || z < -1 ? 0 : Math.max(0, Math.max(x, z) - 1);
  }

  // Turns pairs of corners into sections, and decides how each one meets an earlier one.
  function plan(points) {
    const list = [];
    for (let n = 0; n + 1 < points.length && list.length < MOST; n += 2) {
      const [a, b] = sort(points[n], points[n + 1]);
      const s = { x0: a[0], x1: Math.max(b[0], a[0] + 3), z0: a[2], z1: Math.max(b[2], a[2] + 3), y: a[1], top: Math.max(b[1], a[1] + 3), host: null };
      s.axis = s.x1 - s.x0 >= s.z1 - s.z0 ? 'x' : 'z';
      const h = list.reduce((best, other) => (shared(s, other) > (best ? shared(s, best) : 0) ? other : best), null);
      if (h) {
        // Walls side by side become one shared wall.
        if (s.x0 === h.x1 + 1) s.x0--; else if (s.x1 === h.x0 - 1) s.x1++;
        if (s.z0 === h.z1 + 1) s.z0--; else if (s.z1 === h.z0 - 1) s.z1++;
      }
      s.roof = { x0: s.x0, x1: s.x1, z0: s.z0, z1: s.z1 };
      if (h) {
        // The ridge points at the section it sticks out of, and the roof runs on until it disappears into the other one.
        const out = { x0: h.x0 - s.x0, x1: s.x1 - h.x1, z0: h.z0 - s.z0, z1: s.z1 - h.z1 };
        const side = Object.keys(out).reduce((best, k) => (out[k] > out[best] ? k : best)), k = side[0], far = `${k}${side[1] === '0' ? 1 : 0}`;
        if (out[side] > 0) {
          s.host = h;
          s.axis = k;
          if (out[far] <= 0) { // not when it goes right through
            s.meets = far;
            if (s.top <= h.top) s.joined = far; // a higher section keeps its own gable, as there is no roof to run into
            const middle = (h[`${k}0`] + h[`${k}1`]) / 2;
            if (s.joined) s.roof[far] = side[1] === '0' ? Math.max(s[far], Math.floor(middle)) : Math.min(s[far], Math.ceil(middle));
          }
        }
      }
      list.push(s);
    }
    return list;
  }

  ops.add('house', {
    help: 'a finished house of one or more sections, with floors, windows, stairs, doorways and gable roofs that meet without gaps. boxes holds two corners for each section, the main one first: [x, floor, z] and [x, top of the walls, z]. Sections must touch or overlap. Two storeys with a low wing: "boxes":[[-8,0,-5],[8,10,5],[2,0,5],[8,5,13]]. storey is the distance between floors, so walls 10 high have floors at 0 and 5. door is the side of the main section with the front door',
    fields: {
      boxes: { type: 'points' }, storey: number(4, 10, 5), eave: number(0, 3, 1), door: choice([...Object.keys(SIDES), 'none'], '+z'),
      wall: block('plaster'), base: block('stone_bricks'), post: block('dark_log'), window: block('glass'), floor: block('planks'), gable: block('plaster'), roof: block('slate_tiles'), edge: block('dark_log'), stairs: block('dark_planks'), rail: block('dark_fence'), lamp: block('lantern'),
    },
    tidy(o) {
      const notes = [];
      if (o.boxes.length % 2) { notes.push('"boxes" needs two corners for each section, so the last one was left out.'); o.boxes.pop(); }
      if (o.boxes.length > MOST * 2) { notes.push(`a house can have up to ${MOST} sections, so the rest were left out.`); o.boxes.length = MOST * 2; }
      return notes.join(' ');
    },
    run(o, { put, fill, ground, empty, spend }) {
      const list = plan(o.boxes), eave = Math.round(o.eave), storey = Math.round(o.storey);
      const others = (s, test) => list.some((h) => h !== s && test(h));
      const each = (area, fn, grow = 0) => { for (let x = area.x0 - grow; x <= area.x1 + grow; x++) for (let z = area.z0 - grow; z <= area.z1 + grow; z++) { spend(); fn(x, z); } };
      for (const s of list) { s.floors = []; for (let y = s.y; y === s.y || y + 3 <= s.top; y += storey) s.floors.push(y); }

      // Choose every doorway first, so that no staircase ends up in front of one.
      const entrance = frontDoor(), links = list.map(opening).filter(Boolean), ways = [...entrance.cells, ...links.flatMap((l) => l.cells)];
      for (const s of list) {
        s.stairs = s.floors.length > 1 ? stairs(s) : null;
        // An upper floor that nobody can reach is left out, which makes one high room.
        if (!s.stairs) s.floors = s.floors.filter((y) => y === s.y || links.some((l) => l.s === s && l.h.floors.includes(y)));
      }

      // Empty the inside first, so that no section fills another one.
      for (const s of list) each(s, (x, z) => { if (indoors(s, x, z)) for (let y = s.y + 1; y < roofAt(s, x, z); y++) put(x, y, z, 'air'); });

      list.forEach((s, n) => {
        each(s, (x, z) => {
          const edge = !indoors(s, x, z);
          for (const y of s.floors) if (!list.slice(0, n).some((h) => within(h, x, z) && h.floors.includes(y))) put(x, y, z, edge ? o.base : o.floor);
          if (!edge) return;
          const low = ground(x, z);
          if (s.y - low < 10 && !others(s, (h) => within(h, x, z) && h.y < s.y)) for (let y = low + 1; y < s.y; y++) fill(x, y, z, o.base);
          const ex = x === s.x0 || x === s.x1, ez = z === s.z0 || z === s.z1;
          const along = ez ? x - s.x0 : z - s.z0, long = ez ? s.x1 - s.x0 : s.z1 - s.z0, bays = Math.max(1, Math.round(long / 5));
          const beam = (k) => Array.from({ length: bays + 1 }, (_, i) => Math.round((i * long) / bays)).includes(k);
          const [ox, oz] = ez ? [0, z === s.z0 ? -1 : 1] : [x === s.x0 ? -1 : 1, 0];
          for (let y = s.y + 1; y <= s.top; y++) {
            if (others(s, (h) => indoors(h, x, z) && y > h.y && y <= h.top)) continue; // open between sections that overlap
            const up = (y - s.y) % storey, floor = s.floors.includes(y);
            // No windows where another section or its roof is in front of them.
            const blocked = others(s, (h) => [0, 1].some((d) => [-1, 0, 1].some((e) => inside(h, x + ox, y + e, z + oz) || roofAt(h, x + ox, z + oz) === y - d) && x + ox >= h.x0 - eave && x + ox <= h.x1 + eave && z + oz >= h.z0 - eave && z + oz <= h.z1 + eave));
            const glass = !blocked && up >= 2 && up <= Math.max(2, storey - 2) && y < s.top && !beam(along - 1) && !beam(along + 1);
            put(x, y, z, (ex && ez) || beam(along) ? o.post : floor ? o.edge : y === s.y + 1 ? o.base : glass ? o.window : o.wall);
          }
        });
      });

      roofs();
      seal();
      for (const { s, h, cells } of links) for (const y of s.floors) if (h.floors.includes(y)) for (const [x, z] of cells) for (let up = 1; up <= 3 && y + up <= Math.min(s.top, h.top); up++) put(x, y + up, z, 'air');
      entrance.build();
      list.forEach(climb);

      function roofs() {
        for (const s of list) {
          const onX = s.axis === 'x', r = s.roof, ends = onX ? ['x0', 'x1'] : ['z0', 'z1'], covered = (x, y, z) => others(s, (h) => inside(h, x, y, z));
          each(r, (x, z) => {
            const along = onX ? x : z, across = onX ? Math.min(z - r.z0, r.z1 - z) : Math.min(x - r.x0, r.x1 - x);
            if (s.joined && (s.joined[1] === '0' ? along < r[s.joined] : along > r[s.joined])) return;
            // Past the wall of the other section, the eaves would stick out of its side.
            const line = s.joined && s[s.joined], past = s.joined && (s.joined[1] === '0' ? along < line : along > line);
            if (past && !within(s.host, x, z)) return;
            const y = roofAt(s, x, z), rim = across === -eave || ends.some((e) => e !== s.joined && along === r[e] + (e[1] === '0' ? -eave : eave));
            if (!covered(x, y, z)) put(x, y, z, rim && eave ? o.edge : o.roof);
          }, eave);
          for (const e of ends) {
            const low = onX ? r.z0 : r.x0, high = onX ? r.z1 : r.x1, middle = (low + high) / 2;
            for (let side = low; side <= high; side++) {
              let [x, z] = onX ? [r[e], side] : [side, r[e]];
              if (e === s.joined && !within(s.host, x, z)) [x, z] = onX ? [s[e], side] : [side, s[e]]; // wider than the section it meets
              for (let y = s.top + 1; y < roofAt(s, x, z); y++) {
                if (!covered(x, y, z)) put(x, y, z, e !== s.joined && high - low >= 8 && Math.abs(side - middle) < 1 && y > s.top + 1 && y < s.top + 4 && y < roofAt(s, x, z) - 1 ? o.window : o.gable);
              }
            }
          }
        }
      }

      // Closes what is still open where three or more roofs meet, so that no build can have a gap.
      function seal() {
        for (const s of list) each(s.roof, (x, z) => {
          for (let y = s.y + 1; y < roofAt(s, x, z); y++) {
            if (!inside(s, x, y, z) || !empty(x, y, z)) continue;
            for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) {
              const [X, Y, Z] = [x + a, y + b, z + c];
              if (empty(X, Y, Z) && !list.some((h) => inside(h, X, Y, Z))) put(X, Y, Z, b ? o.roof : o.gable);
            }
          }
        });
      }

      // The way through the wall that a section shares with the one it joins. Nothing if they overlap, as they are open to each other then.
      function opening(s) {
        const h = s.host;
        if (!h || !s.meets) return null;
        const [k, side] = s.meets, j = k === 'x' ? 'z' : 'x', line = s[s.meets];
        if (line !== h[k + (side === '0' ? 1 : 0)]) return null;
        const low = Math.max(s[`${j}0`], h[`${j}0`]) + 1, long = Math.min(s[`${j}1`], h[`${j}1`]) - low;
        if (long < 1) return null;
        const wide = long % 2 ? Math.min(3, long) : 2, first = low + (long - wide) / 2;
        return { s, h, cells: Array.from({ length: wide }, (_, n) => (k === 'x' ? [line, first + n] : [first + n, line])) };
      }

      function frontDoor() {
        const s = list[0];
        if (!s || o.door === 'none') return { cells: [], build() {} };
        // The side that was asked for, or the next one if a section is in the way.
        for (const name of [o.door, ...Object.keys(SIDES)]) {
          const [dx, dz] = SIDES[name], low = dx ? s.z0 : s.x0, long = (dx ? s.z1 : s.x1) - low + 1, wide = long % 2 ? 1 : 2, first = low + (long - wide) / 2;
          const at = (k, out) => (dx ? [(dx > 0 ? s.x1 : s.x0) + dx * out, k] : [k, (dz > 0 ? s.z1 : s.z0) + dz * out]);
          const spots = Array.from({ length: wide }, (_, k) => first + k);
          if (spots.some((k) => [1, 2].some((out) => others(s, (h) => within(h, ...at(k, out)) && h.y <= s.y + 3 && h.top >= s.y)))) continue;
          return { cells: spots.map((k) => at(k, 0)), build() {
            for (const k of spots) {
              const [x, z] = at(k, 0);
              for (let up = 1; up <= 2; up++) put(x, s.y + up, z, 'air');
              put(x, s.y + 3, z, o.edge);
              for (let out = 1; out <= 8; out++) { // steps down to the land
                const [a, b] = at(k, out), low = ground(a, b);
                if (s.y - out <= low || s.y - low > 8) break;
                for (let y = low + 1; y <= s.y - out; y++) fill(a, y, b, o.base);
              }
            }
            for (const k of [first - 1, first + wide]) { const [x, z] = at(k, 1); fill(x, s.y + 3, z, o.lamp); }
          } };
        }
        return { cells: [], build() {} };
      }

      // Straight stairs, along a wall if a doorway does not need that place. Every storey uses the same place, with a hole in the floor above.
      function stairs(s) {
        const runs = [];
        for (const [name, [dx, dz]] of Object.entries(SIDES)) for (const back of [false, true]) for (const inset of [0, 2]) {
          const low = (dx ? s.z0 : s.x0) + 1, high = (dx ? s.z1 : s.x1) - 1, deep = (dx ? s.x1 - s.x0 : s.z1 - s.z0) - 1, wide = deep >= 6 ? 2 : 1;
          if (high - low < storey || deep < wide + inset + 2) continue;
          const at = (k, w) => { const along = back ? high - k : low + k, off = 1 + inset + w; return dx ? [(dx > 0 ? s.x1 : s.x0) - dx * off, along] : [along, (dz > 0 ? s.z1 : s.z0) - dz * off]; };
          const cells = [];
          for (let k = 0; k <= storey; k++) for (let w = 0; w < wide; w++) cells.push(at(k, w));
          if (cells.some(([x, z]) => ways.some(([a, b]) => Math.abs(a - x) + Math.abs(b - z) < 2))) continue;
          const crowded = cells.some(([x, z]) => others(s, (h) => within(h, x, z)));
          runs.push({ at, wide, worst: (crowded ? 4 : 0) + inset + (name === o.door ? 1 : 0) });
        }
        return runs.sort((a, b) => a.worst - b.worst)[0] || null;
      }
      function climb(s) {
        if (!s.stairs) return;
        const { at, wide } = s.stairs;
        for (let n = 1; n < s.floors.length; n++) for (let k = 1; k < storey; k++) {
          const from = s.floors[n - 1], to = s.floors[n];
          for (let w = 0; w < wide; w++) { const [x, z] = at(k, w); put(x, to, z, 'air'); put(x, from + k, z, o.stairs); }
          const [x, z] = at(k, wide);
          put(x, to + 1, z, o.rail);
        }
      }
    },
  });
})();
