// Steep granite peaks with level terraces cut into them, a waterfall, and a valley with a river in front.
// Made for the blossom mountain sect. The terraces and stairs below line up with js/examples/blossom-mountain.js.
(function () {
  'use strict';
  const { hash, smooth, clamp, noise, terrains } = BS;
  const VALLEY = -1, SEA = -2;

  // Level places: [x1, z1, x2, z2, height of the ground, how far the slope around it reaches]
  const TERRACES = [[-12, 34, 12, 44, 14, 14], [-30, -16, 30, 18, 30, 22], [-52, -88, 52, -34, 48, 30], [-54, -10, -34, 16, 26, 14], [34, -10, 54, 16, 26, 14]];
  const FIELDS = [[-70, 58, 64, 80], [-93, 2, -74, 60], [77, 2, 93, 60]];
  // Round peaks: [x, z, level radius, height, how far it reaches, steepness]
  const PEAKS = [
    [-88, -56, 11, 70, 42, 2], [87, -50, 9, 58, 38, 2], [0, -102, 9, 106, 38, 2], [0, -62, 26, 50, 100, 1.3],
    [-40, -108, 2, 88, 32, 1.7], [38, -106, 2, 96, 34, 1.7], [-108, -104, 2, 94, 40, 1.8], [104, -104, 2, 100, 44, 1.8], [72, -108, 2, 76, 30, 1.8], [-78, -116, 1, 84, 28, 1.8],
    [112, -46, 2, 56, 30, 1.8], [-112, -34, 2, 50, 30, 1.8], [-116, 30, 3, 20, 22, 1.5], [114, 32, 3, 18, 20, 1.5],
  ];
  // Stairs: [x, z, height] at both ends, then half the width
  const STAIRS = [[0, 68, -1, 0, 44, 14, 5], [0, 34, 14, 0, 18, 30, 6], [0, -16, 30, 0, -34, 48, 8], [-30, 4, 30, -34, 4, 26, 4], [30, 4, 30, 34, 4, 26, 4], [-52, -53, 48, -77, -55, 70, 3]];
  const CLIFF_WALK = [[-82, -65, 70, -58, -94, 84], [-58, -94, 84, -9, -100, 106]];
  const RIVER = [[-130, 74], [-104, 78], [-60, 90], [-20, 88], [20, 88], [58, 90], [104, 78], [130, 74]];
  const STREAM = [[66, -10], [70, 14], [71, 60], [69, 76], [60, 89]];
  const FALLS = [[55, -70], [62, -58], [66, -34], [66, -10]];

  const toRect = (r, x, z) => Math.hypot(Math.max(r[0] - x, 0, x - r[2]), Math.max(r[1] - z, 0, z - r[3]));
  const toLine = (line, x, z) => {
    let best = 999;
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = line[i], [c, d] = line[i + 1];
      const t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1);
      best = Math.min(best, Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t));
    }
    return best;
  };
  // How far from a flight of stairs, and how high the stairs are at that point.
  const toStairs = ([a, b, low, c, d, high], x, z) => {
    const t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1);
    return [Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t), low + (high - low) * t];
  };
  const toWalk = (x, z) => CLIFF_WALK.map((leg) => toStairs(leg, x, z)).reduce((a, b) => (b[0] < a[0] ? b : a));
  const snowy = (x, z, h) => h > 62 && Math.abs(x) > 30 && z < -78;

  function shape(x, z) {
    let h = VALLEY, calm = 99;
    const rise = (far, top, reach, power) => { h = Math.max(h, VALLEY + (top - VALLEY) * (1 - clamp(far / reach, 0, 1)) ** power); };
    const wobble = noise(x, z, 9, 5) * 7 + noise(x, z, 4, 6) * 2.5;
    for (const [px, pz, flat, top, reach, power] of PEAKS) {
      const d = Math.max(0, Math.hypot(x - px, z - pz) - flat);
      rise(d + wobble * smooth(0, 5, d), top, reach, power);
      if (flat > 5 && flat < 12) calm = Math.min(calm, d);
    }
    // A rock face behind the cliff walk, so the planks run along a wall of stone.
    CLIFF_WALK.forEach((leg, i) => {
      const [a, b, , c, e] = leg, long = Math.hypot(c - a, e - b), along = ((x - a) * (c - a) + (z - b) * (e - b)) / long, [off, path] = toStairs(leg, x, z);
      if ((x - a) * (e - b) - (z - b) * (c - a) <= 0) return;
      const ends = (i ? 1 : smooth(0, 8, along)) * (i < CLIFF_WALK.length - 1 ? 1 : smooth(0, 8, long - along));
      rise(Math.max(0, off - 4) + wobble * 0.8 * smooth(4, 9, off), path + 2 + noise(x, z, 7, 11) * 15, 30 * ends + 0.01, 1.7);
    });
    for (const t of TERRACES) {
      const d = toRect(t, x, z);
      rise(d + wobble * 0.6 * smooth(0, 5, d), t[4], t[5], 2);
      calm = Math.min(calm, d);
    }
    const stairs = STAIRS.map((s) => [...toStairs(s, x, z), s[6]]);
    for (const [d, , half] of stairs) calm = Math.min(calm, d - half);
    const field = Math.min(...FIELDS.map((f) => toRect(f, x, z)));
    h += (noise(x, z, 7, 8) - 0.5) * 5 * smooth(2, 18, h) * smooth(2, 7, calm) + (noise(x, z, 16, 9) - 0.4) * 5 * smooth(2, 14, Math.min(calm, field));

    h = Math.max(h, VALLEY);
    h += (VALLEY - h) * (1 - smooth(1, 8, field));
    for (const t of TERRACES) h += (t[4] - h) * (1 - smooth(0.5, 3, toRect(t, x, z)));
    for (const [d, high, half] of stairs) h += (high - h) * (1 - smooth(half, half + 3, d));
    const [walk, high] = toWalk(x, z);
    if (walk < 6) h = Math.min(h, high - 1 + smooth(3, 6, walk) * 30);
    h -= 3 * (1 - smooth(1, 4, toLine(FALLS, x, z)));
    h += (-5 - h) * (1 - smooth(2, 6, toLine(STREAM, x, z)));
    h += (-6 - h) * (1 - smooth(4, 7, toLine(RIVER, x, z)));
    return Math.round(h);
  }
  // The shape is always the same, so each place is worked out once.
  const SIDE = 264, kept = new Int16Array(SIDE * SIDE).fill(-999);
  const height = (x, z) => {
    const i = x + 132 + SIDE * (z + 132);
    if (kept[i] === -999) kept[i] = shape(x, z);
    return kept[i];
  };
  const steep = (x, z) => Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => Math.abs(height(x + a, z + b) - height(x, z))));
  const level = (x, z) => Math.min(...TERRACES.map((t) => toRect(t, x, z)), ...PEAKS.slice(0, 3).map((p) => Math.hypot(x - p[0], z - p[1]) - p[2]));

  terrains.add('peaks', {
    help: 'fixed steep granite peaks with terraces, a waterfall, cherry trees and a river valley, for the blossom mountain sect. The middle is not level, so pick another landscape for new builds',
    sea: SEA,
    height,
    rock: (x, z) => steep(x, z) > 1,
    cover(x, z) {
      const h = height(x, z), s = steep(x, z);
      if (snowy(x, z, h) && s < 6) return 'snow';
      if (s > 2) return 'stone';
      if (s === 2) return hash(x, z, 21) < 0.5 ? 'stone' : 'moss';
      return hash(x >> 2, z >> 2, 22) < 0.14 ? 'moss' : 'grass';
    },
    decorate({ world, put, trees, options }) {
      const [WATER, STONE] = ['water', 'stone'].map((n) => BS.blocks.get(n).id), COBBLE = BS.blocks.get('cobble').id, MOSS = BS.blocks.get('moss').id;
      const w = world.ox - 2, d = world.oz - 2, ground = (x, z) => world.groundAt(x, z);

      // Bands and patches on the cliffs, so big walls of rock are not all one grey.
      for (let z = -d; z <= d; z++) for (let x = -w; x <= w; x++) {
        const top = ground(x, z), low = Math.min(ground(x + 1, z), ground(x - 1, z), ground(x, z + 1), ground(x, z - 1));
        if (top - low < 3) continue;
        const bend = noise(x, z, 12, 23) * 10;
        for (let y = low; y <= top; y++) {
          if (world.get(x, y, z) !== STONE) continue;
          if (hash(Math.floor((y + bend) / 3), 24, 1) < 0.28) world.set(x, y, z, COBBLE);
          else if (hash(x, y >> 1, z) < 0.05) world.set(x, y, z, MOSS);
        }
      }

      // The waterfall: water lies on every step and hangs in front of every drop.
      const wet = new Map();
      for (let i = 0; i < FALLS.length - 1; i++) {
        const [a, b] = FALLS[i], [c, e] = FALLS[i + 1], long = Math.hypot(c - a, e - b);
        for (let s = 0; s <= long; s += 0.4) for (const q of [-1, 0, 1]) {
          const x = Math.round(a + ((c - a) * s - (e - b) * q) / long), z = Math.round(b + ((e - b) * s + (c - a) * q) / long);
          wet.set(`${x},${z}`, [x, z]);
        }
      }
      wet.forEach(([x, z]) => {
        let high = ground(x, z);
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (wet.has(`${x + a},${z + b}`)) high = Math.max(high, ground(x + a, z + b));
        for (let y = Math.max(ground(x, z), SEA); y <= high; y++) world.set(x, y, z, WATER);
      });

      // The last test keeps the far bank clear, so the village can be seen over its bridge.
      const busy = (x, z) => level(x, z) < 5.5 || (Math.abs(x) < 26 && z > 84) || STAIRS.some((s) => toStairs(s, x, z)[0] < s[6] + 6) || toWalk(x, z)[0] < 7
        || FIELDS.some((f) => toRect(f, x, z) < 4) || toLine(RIVER, x, z) < 8 || toLine(STREAM, x, z) < 7 || toLine(FALLS, x, z) < 5;
      const spots = [], wanted = Math.round(820 * options.trees);
      for (let i = 0; i < 16000 && spots.length < wanted; i++) {
        const x = Math.floor((hash(i, 1, 25) * 2 - 1) * (w - 4)), z = Math.floor((hash(i, 2, 26) * 2 - 1) * (d - 4)), s = steep(x, z), h = ground(x, z);
        if (s > 4 || h <= SEA || busy(x, z) || spots.some((p) => Math.hypot(p[0] - x, p[1] - z) < 6.5)) continue;
        spots.push([x, z]);
        const kind = hash(i, 3, 27), tall = hash(i, 4, 28), cold = snowy(x, z, h);
        if (cold || s > 2) trees.spruce(put, x, h + 1, z, 5 + Math.floor(tall * 4));
        else if (kind < 0.62) trees.cherry(put, x, h + 1, z, 9 + Math.floor(tall * 5));
        else if (kind < 0.9) trees.pine(put, x, h + 1, z, 8 + Math.floor(tall * 5));
        else trees.round(put, x, h + 1, z, 5 + Math.floor(tall * 2));
        if (kind < 0.62 && !cold && s <= 2) for (let k = 0; k < 26; k++) {
          const a = x + Math.round((hash(i, k, 29) - 0.5) * 14), b = z + Math.round((hash(i, k, 30) - 0.5) * 14), y = ground(a, b);
          if (y > SEA && !busy(a, b) && !world.get(a, y + 1, b)) put(a, y + 1, b, 'petals');
        }
      }
      for (let z = -d; z <= d; z++) for (let x = -w; x <= w; x++) {
        const h = ground(x, z);
        if (h > SEA && h < 48 && steep(x, z) < 3 && hash(x, 31, z) < 0.06 && !busy(x, z) && !world.get(x, h + 1, z)) put(x, h + 1, z, hash(x, 32, z) < 0.2 ? 'white_flower' : 'fern');
      }
    },
  });
})();
