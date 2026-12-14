// A spruce forest on a river bend, with a tall round mound and a level yard. Made for the spruce treehouse.
// The numbers below use the treehouse plan's own grid, where the world's middle is (94, 83) and its level ground is at 12.
(function () {
  'use strict';
  const { hash, smooth, terrains } = BS;
  const MIDDLE = [94, 83], LEVEL = 13, SEA = 6;
  const TREE = [101, 63], MOUND = [60, 104], MOUND_TOP = 25;
  const YARD = [90, 105, 157, 139], PAD = [55, 130, 73, 151], PAD_TOP = 17;
  const RIVER = [[-20, 122], [18, 90], [36, 66], [58, 38], [90, 14], [138, 16], [166, 44], [173, 100], [171, 170]];
  const TRAILS = [[[85, 122], [90, 123], [157, 123]], [[85, 122], [84, 138], [78, 152], [64, 152], [64, 150]], [[105, 122], [105, 104], [103, 72]], [[94, 66], [72, 68], [55, 60]]];
  const TOWERS = [[77, 41], [123, 43], [127, 79], [92, 95]];

  const toLine = (line, x, z) => {
    let best = 999;
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = line[i], [c, d] = line[i + 1];
      const u = BS.clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1);
      best = Math.min(best, Math.hypot(x - a - (c - a) * u, z - b - (d - b) * u));
    }
    return best;
  };
  const toRect = ([x1, z1, x2, z2], x, z) => Math.hypot(Math.max(x1 - x, 0, x - x2), Math.max(z1 - z, 0, z - z2));
  const toTrail = (x, z) => Math.min(...TRAILS.map((t) => toLine(t, x, z)));
  const away = (p, x, z) => Math.hypot(x - p[0], z - p[1]);

  // True on the inner side of the river, where the treehouse stands.
  function inner(x, z) {
    let inside = false;
    for (let i = 0, j = RIVER.length - 1; i < RIVER.length; j = i++) {
      const [ax, az] = RIVER[i], [bx, bz] = RIVER[j];
      if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
    }
    return inside || (z > 122 && x < 171);
  }

  function height(x, z) {
    let h = 12.2 + Math.sin(x * 0.11) * 0.9 + Math.cos(z * 0.13 + x * 0.04);
    const river = toLine(RIVER, x, z) + Math.sin(x * 0.21 + z * 0.13) * 1.3;
    if (!inner(x, z)) h += (x < 110 ? 15 : 5) * smooth(13, 38, river) + (x < 110 ? Math.sin(x * 0.16 - z * 0.1) * 2 * smooth(13, 30, river) : 0);
    h += (12 - h) * (1 - smooth(8, 18, away(TREE, x, z)));
    h += (2 - h) * (1 - smooth(5, 13, river));
    h += (MOUND_TOP - h) * (1 - smooth(15.5, 25, away(MOUND, x, z) + Math.sin(z * 0.4) * 0.8 + Math.cos(x * 0.5) * 0.6));
    h += (12 - h) * (1 - smooth(0.5, 6, toRect(YARD, x, z)));
    h += (PAD_TOP - h) * (1 - smooth(0.5, 10, toRect(PAD, x, z)));
    return Math.round(h);
  }

  terrains.add('riverside', {
    help: 'a fixed spruce forest on a river bend with a tall mound, for the spruce treehouse. The middle is not level, so pick another landscape for new builds',
    sea: SEA - LEVEL,
    height: (x, z) => height(x + MIDDLE[0], z + MIDDLE[1]) - LEVEL,
    cover(wx, wz) {
      const x = wx + MIDDLE[0], z = wz + MIDDLE[1];
      if (away(MOUND, x, z) > 30 && toRect(YARD, x, z) > 3 && hash(x >> 2, z >> 2, 30) < 0.42) return 'forest_floor';
      return away(TREE, x, z) < 14 && hash(x, z, 31) < 0.3 ? 'moss' : 'grass';
    },
    decorate({ world, put, trees, options }) {
      const top = (x, z) => world.groundAt(x - MIDDLE[0], z - MIDDLE[1]) + LEVEL;
      const place = (x, y, z, name) => put(x - MIDDLE[0], y - LEVEL, z - MIDDLE[1], name);
      const width = 188, depth = 166;
      for (let z = 1; z < depth - 1; z++) for (let x = 1; x < width - 1; x++) {
        const h = top(x, z);
        if (h < SEA) continue;
        const bank = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => top(x + a, z + b) < SEA);
        if (bank && x < 70 && z > 40 && z < 90 && hash(x >> 1, z >> 1, 34) < 0.45 && toTrail(x, z) > 5) {
          for (let y = 1; y <= 2 + hash(x, z, 35) * 2; y++) place(x, h + y, z, 'reeds');
        } else if (h > SEA && hash(x, z, 32) < (away(MOUND, x, z) > 30 ? 0.12 : 0.04)) {
          const r = hash(x, z, 33);
          place(x, h + 1, z, r < 0.08 ? 'red_flower' : r < 0.16 ? 'white_flower' : 'fern');
        }
      }

      const spots = [], across = Math.SQRT1_2, wanted = Math.round(540 * options.trees);
      for (let i = 0; i < 7000 && spots.length < wanted; i++) {
        const x = 4 + Math.floor(hash(i, 1, 40) * 180), z = 4 + Math.floor(hash(i, 2, 41) * (depth - 8)), h = top(x, z);
        const side = (x - TREE[0] + z - TREE[1]) * across;
        if (h < 8 || away(MOUND, x, z) < 28 || away(TREE, x, z) < 20 || toRect(YARD, x, z) < 4 || toRect(PAD, x, z) < 5 || toTrail(x, z) < 5) continue;
        if (x < TREE[0] && x > MOUND[0] - 6 && Math.abs(side) < 11) continue; // keeps the long bridge clear
        if (TOWERS.some((t) => away(t, x, z) < 9.5) || spots.some((t) => away(t, x, z) < 5.2)) continue;
        const r = hash(i, 3, 42), kind = hash(i, 4, 43), front = side > 8;
        if (front && x < TREE[0] - 14 && r > 0.4) continue; // a clearer view from the front
        spots.push([x, z]);
        const grow = (name, tall) => trees[name](put, x - MIDDLE[0], h + 1 - LEVEL, z - MIDDLE[1], Math.floor(tall));
        if (front) grow(kind < 0.35 ? 'mast' : 'spruce', 7 + r * 6);
        else if (kind < 0.3) grow('giant_spruce', 20 + r * 13);
        else if (kind < 0.5) grow('giant_mast', 19 + r * 13);
        else if (kind < 0.72) grow('mast', 9 + r * 6);
        else grow('spruce', 8 + r * 7);
      }
      for (let i = 0; i < 60; i++) {
        const x = 6 + Math.floor(hash(i, 5, 44) * 176), z = 6 + Math.floor(hash(i, 6, 45) * (depth - 14)), h = top(x, z);
        if (h < 8 || toRect(PAD, x, z) < 4 || toRect(YARD, x, z) < 3 || toTrail(x, z) < 3.5 || away(TREE, x, z) < 10 || away(MOUND, x, z) < 18) continue;
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) place(x + a, h + 1, z + b, 'leaves');
      }
    },
  });
})();
