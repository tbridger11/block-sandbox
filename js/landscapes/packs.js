// More ready-made worlds, sorted into packs. The packs themselves are listed at the bottom of presets.js, where the helper for cards lives too.
// Each landscape is level at y = 0 within "clearing" blocks of the middle, so there is always somewhere to build.
(function () {
  'use strict';
  const { hash, smooth, noise, terrains } = BS, card = BS.worldCard;
  const away = (x, z, o, wide = 16) => smooth(o.clearing, o.clearing + wide, Math.hypot(x, z));
  const mix = (a, b, t) => a + (b - a) * t;
  // Soft patches with a ragged edge. much is how much of the land they cover, from 0 to 1.
  const patch = (x, z, seed, much, size = 11) => noise(x, z, size, seed) + (hash(x, seed, z) - 0.5) * 0.14 > 1 - much;
  // Tall thin spikes, one at most in each square of "cell" blocks. Gives their height above the land, or 0.
  function spike(x, z, seed, cell, chance, tall) {
    const a = Math.floor(x / cell), b = Math.floor(z / cell);
    if (hash(a, seed, b) > chance) return 0;
    const wide = 2 + hash(a, seed + 1, b) * 2.6, free = cell - 2 * wide;
    const d = Math.hypot(x - a * cell - wide - hash(a, seed + 2, b) * free, z - b * cell - wide - hash(a, seed + 3, b) * free);
    return d < wide ? (1 - d / wide) * tall * (0.6 + wide / 6) : 0;
  }

  // ---- Fields and forests ----
  terrains.add('meadow', {
    help: 'gentle fields full of flowers', sea: null, kinds: ['round', 'blossom', 'round'],
    height: (x, z, o) => -1 + away(x, z, o, 24) * (noise(x, z, 30, o.seed) * 7 - 1),
    cover: (x, z) => (patch(x, z, 120, 0.2) ? 'moss' : 'grass'),
    plants: (x, z, r) => (r > 0.34 ? null : patch(x, z, 121, 0.45, 9) ? 'red_flower' : patch(x, z, 122, 0.5, 9) ? 'white_flower' : r < 0.12 ? 'fern' : null),
    woods: (x, z) => (patch(x, z, 123, 0.35, 20) ? 0.5 : 0.04),
  });

  terrains.add('autumn', {
    help: 'rolling hills with orange autumn trees and ponds', sea: -4, kinds: ['autumn', 'autumn', 'autumn', 'round', 'spruce'],
    height: (x, z, o) => -1 + away(x, z, o) * ((noise(x, z, 26, o.seed) - 0.34) * 18 + (noise(x, z, 8, o.seed + 1) - 0.5) * 2),
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : patch(x, z, 124, 0.45) ? 'forest_floor' : 'grass'),
    woods: () => 1,
  });

  terrains.add('giants', {
    help: 'a mossy forest of giant trees', sea: null, kinds: ['giant_spruce', 'giant_mast', 'giant_spruce', 'spruce'],
    height: (x, z, o) => -1 + away(x, z, o) * ((noise(x, z, 28, o.seed) - 0.2) * 13 + noise(x, z, 7, o.seed + 1) * 2),
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : patch(x, z, 125, 0.4) ? 'moss' : 'forest_floor'),
    plants: (x, z, r) => (r < 0.16 ? 'fern' : null),
    woods: () => 0.7,
  });

  // ---- Coast and water ----
  const isle = (x, z, o) => {
    const own = o.clearing + 12 - Math.hypot(x, z) - noise(x, z, 9, o.seed) * 5, other = (noise(x, z, 21, o.seed + 1) - 0.6) * 46;
    return Math.max(own, Math.min(other, 11 + noise(x, z, 8, o.seed + 2) * 3)); // how far up the beach a place is
  };
  terrains.add('isles', {
    help: 'a group of small green islands in the sea', sea: -3, kinds: ['round', 'pine', 'round'],
    height(x, z, o) {
      const d = isle(x, z, o), hill = smooth(5, 14, d) * 9 * away(x, z, o, 8);
      return mix(-10, -1 + hill, smooth(-6, 4, d));
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : isle(x, z, o) < 5 ? 'sand' : 'grass'),
    woods: () => 0.8,
  });

  const reef = (x, z, o) => Math.abs(Math.hypot(x, z) - o.clearing - 27 + (noise(x, z, 15, o.seed) - 0.5) * 8); // how far from the ring a place is
  terrains.add('atoll', {
    help: 'a palm island in a shallow lagoon, with a ring of sand around it', sea: -3, kinds: ['palm'],
    height(x, z, o) {
      const d = Math.hypot(x, z) - o.clearing + (noise(x, z, 10, o.seed + 1) - 0.5) * 4, gap = smooth(0.36, 0.46, noise(x, z, 17, o.seed + 2));
      if (d < 12) return mix(-1, -5, smooth(3, 11, d));
      return mix(-5 - smooth(30, 42, d) * 8, -1, smooth(7, 3, reef(x, z, o)) * gap);
    },
    cover: (x, z, o) => (Math.hypot(x, z) < o.clearing - 2 + noise(x, z, 6, o.seed + 3) * 4 ? 'grass' : 'sand'),
    woods: () => 0.9,
  });

  const inlet = (x, z, o) => z - (o.clearing + 20 + Math.sin(x * 0.045 + o.seed) * 4 + (noise(x, z, 9, o.seed) - 0.5) * 4);
  terrains.add('fjord', {
    help: 'deep water between high, wooded cliffs', sea: -3, kinds: ['spruce', 'pine', 'spruce'],
    height(x, z, o) {
      const d = inlet(x, z, o), far = Math.abs(d), high = 13 + noise(x, z, 26, o.seed + 1) * 22 + noise(x, z, 8, o.seed + 2) * 3;
      const bank = d > 0 ? smooth(11, 20, far) : smooth(12, 34, far) * away(x, z, o, 26);
      return mix(-15, -1 + bank * high, smooth(9, 12, far));
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : Math.abs(inlet(x, z, o)) < 14 ? 'gravel' : patch(x, z, 126, 0.3) ? 'moss' : 'grass'),
    woods: () => 0.85,
  });

  const pool = (x, z, o) => noise(x, z, 13, o.seed) * 0.75 + noise(x, z, 5, o.seed + 1) * 0.25;
  terrains.add('swamp', {
    help: 'flat wet land with shallow pools, reeds and thick trees', sea: -2, kinds: ['round', 'round', 'mast'],
    height: (x, z, o) => -1 + away(x, z, o, 8) * Math.max(-4, Math.min(1.4, (pool(x, z, o) - 0.48) * 22)),
    cover: (x, z) => (patch(x, z, 127, 0.5) ? 'moss' : patch(x, z, 128, 0.4) ? 'forest_floor' : 'grass'),
    plants: (x, z, r, o) => (pool(x, z, o) < 0.5 && r < 0.4 && Math.hypot(x, z) > o.clearing ? 'reeds' : r < 0.1 ? 'fern' : null),
    woods: () => 0.8,
  });

  // ---- Mountains and snow ----
  const rim = (x, z, o) => Math.hypot(x, z) - o.clearing - 8 + (noise(x, z, 12, o.seed) - 0.5) * 12;
  terrains.add('plateau', {
    help: 'a flat mountain top with cliffs all around, high above a forest', sea: null, kinds: ['pine', 'round', 'spruce'],
    height: (x, z, o) => mix(-1, -17 + noise(x, z, 22, o.seed + 1) * 6, smooth(0, 5, rim(x, z, o)) * 0.75 + smooth(4, 16, rim(x, z, o)) * 0.25),
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : patch(x, z, 129, 0.25) ? 'moss' : 'grass'),
    woods: (x, z, o) => (rim(x, z, o) > 8 ? 1 : 0.25),
  });

  const climb = (x, z, o) => smooth(o.clearing + 3, o.clearing + 62, Math.hypot(x, z) + (noise(x, z, 24, o.seed) - 0.5) * 22 - z * 0.25);
  terrains.add('terraces', {
    help: 'hills cut into level farm steps, each 3 blocks high', sea: null, kinds: ['round', 'blossom', 'bamboo'],
    height: (x, z, o) => -1 + Math.floor(climb(x, z, o) * 10 * smooth(o.clearing, o.clearing + 4, Math.hypot(x, z))) * 3,
    cover: (x, z, o, steep) => (steep > 2 ? 'cobble' : climb(x, z, o) > 0.1 && Math.floor(climb(x, z, o) * 10) % 3 ? 'soil' : 'grass'),
    layer: (x, y, z, cover) => (cover === 'cobble' ? 'cobble' : null),
    plants: (x, z, r, o, cover) => (cover === 'soil' ? (r < 0.85 ? (patch(x, z, 130, 0.5, 16) ? 'wheat' : 'carrots') : null) : cover === 'grass' && r < 0.05 ? 'fern' : null),
    woods: () => 0.5,
  });

  const frost = (x, z, o) => Math.hypot(x * 0.75, z - o.clearing - 25) + (noise(x, z, 11, o.seed) - 0.5) * 6;
  terrains.add('frozen', {
    help: 'a frozen lake in a snowy spruce forest. The ice holds people and buildings', sea: null, kinds: ['spruce', 'spruce', 'pine', 'giant_spruce'],
    height(x, z, o) {
      const d = frost(x, z, o), hill = smooth(24, 52, d) * away(x, z, o);
      return d < 21 ? -2 : -1 + hill * (4 + noise(x, z, 20, o.seed + 1) * 15);
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : frost(x, z, o) < 21 && !patch(x, z, 131, 0.28) ? 'ice' : 'snow'),
    woods: (x, z, o) => (frost(x, z, o) < 24 ? 0 : 0.9),
  });

  const icicle = (x, z, o) => (Math.hypot(x, z) > o.clearing + 7 ? spike(x, z, o.seed + 9, 12, 0.5, 26) : 0);
  terrains.add('icespikes', {
    help: 'snow fields with tall spikes of ice', sea: null, kinds: ['spruce'],
    height: (x, z, o) => -1 + away(x, z, o) * noise(x, z, 24, o.seed) * 6 + icicle(x, z, o),
    cover: (x, z, o) => (icicle(x, z, o) ? 'ice' : 'snow'),
    layer: (x, y, z, cover) => (cover === 'ice' ? 'ice' : null),
    woods: () => 0.06,
  });

  // ---- Deserts and canyons ----
  const spring = (x, z, o) => Math.hypot(x * 0.7, z - o.clearing - 13) + (noise(x, z, 8, o.seed) - 0.5) * 4;
  terrains.add('oasis', {
    help: 'a pool with palm trees between sand dunes', sea: -3, kinds: ['palm'],
    height(x, z, o) {
      const d = spring(x, z, o), dune = 1 - Math.abs(2 * noise(x + z * 0.4, z, 25, o.seed + 1) - 1);
      return mix(-7, -1 + Math.max(0, dune * 11 - 1) * away(x, z, o) * smooth(16, 32, d), smooth(6, 11, d));
    },
    cover: (x, z, o) => (spring(x, z, o) < 17 && spring(x, z, o) > 9 ? 'grass' : 'sand'),
    woods: (x, z, o) => (spring(x, z, o) < 22 ? 0.9 : 0.02),
  });

  terrains.add('savanna', {
    help: 'dry, open grassland with flat-topped trees', sea: null, kinds: ['acacia'],
    height: (x, z, o) => -1 + away(x, z, o) * (noise(x, z, 32, o.seed) * 9 + noise(x, z, 9, o.seed + 1) - 1),
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : patch(x, z, 132, 0.42, 14) ? 'path' : patch(x, z, 133, 0.25) ? 'sand' : 'grass'),
    plants: (x, z, r, o, cover) => (r < (cover === 'grass' ? 0.22 : 0.1) && Math.hypot(x, z) > o.clearing - 6 ? 'wheat' : null),
    woods: () => 0.4,
  });

  const BANDS = ['red_rock', 'red_rock', 'red_sand', 'red_rock', 'path', 'red_rock', 'dirt', 'red_rock', 'red_rock', 'plaster']; // the stripes, from the bottom up
  terrains.add('mesa', {
    help: 'red desert with striped, flat-topped mountains and cactuses', sea: null, kinds: ['cactus'],
    height(x, z, o) {
      const n = noise(x, z, 25, o.seed) + (noise(x, z, 7, o.seed + 1) - 0.5) * 0.12, small = noise(x, z, 12, o.seed + 2) * 2;
      return -1 + away(x, z, o, 12) * (small + smooth(0.5, 0.56, n) * 11 + smooth(0.64, 0.69, n) * 10 + smooth(0.76, 0.8, n) * 8);
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'red_rock' : 'red_sand'),
    layer: (x, y, z) => (y > -3 ? BANDS[(y + 30) % BANDS.length] : null),
    woods: () => 0.22,
  });

  // ---- Fantasy ----
  // How far inside an island a place is, or below 0 for open sky.
  const inside = (x, z, o) => {
    const own = (o.clearing + 7 - Math.hypot(x, z) - noise(x, z, 9, o.seed) * 5) / 14, clear = smooth(o.clearing + 9, o.clearing + 15, Math.hypot(x, z));
    return Math.max(own, clear ? (noise(x, z, 23, o.seed + 1) - 0.6) * 5 * clear : -1);
  };
  const lift = (x, z, o) => -1 + away(x, z, o, 8) * (noise(x, z, 46, o.seed + 2) - 0.42) * 44;
  terrains.add('skylands', {
    help: 'green islands that float in the sky. There is nothing between them, and the middle one is only about 12 blocks deep', sea: null, kinds: ['round', 'blossom', 'round', 'pine'],
    height: (x, z, o) => (inside(x, z, o) > 0 ? lift(x, z, o) + smooth(0.2, 0.9, inside(x, z, o)) * 4 * away(x, z, o) : null),
    bottom: (x, z, o) => lift(x, z, o) - 1 - Math.min(1.1, inside(x, z, o)) * 12 - noise(x, z, 4, o.seed + 3) * 3,
    cover: (x, z) => (patch(x, z, 134, 0.25) ? 'moss' : 'grass'),
    woods: () => 0.6,
  });

  // The mountain stands behind the clearing. Two streams of lava run down past it, one on each side.
  const PEAK = [-30, -34];
  const cone = (x, z) => Math.hypot(x - PEAK[0], z - PEAK[1]);
  const stream = (x, z, o) => [[1, 0.08], [0.08, 1]].some(([a, b]) => {
    const long = Math.hypot(a, b), along = ((x - PEAK[0]) * a + (z - PEAK[1]) * b) / long, side = ((x - PEAK[0]) * b - (z - PEAK[1]) * a) / long;
    return along > 0 && along < 46 && Math.abs(side + Math.sin(along * 0.3 + o.seed) * 1.6) < 1.5;
  });
  terrains.add('volcano', {
    help: 'a green island below a volcano with streams of lava', sea: -3, kinds: ['round', 'palm', 'round'],
    height(x, z, o) {
      const edge = Math.hypot(x + 12, z + 14) + (noise(x, z, 14, o.seed) - 0.5) * 12, d = cone(x, z);
      const slope = Math.max(0, 1 - (d + (noise(x, z, 7, o.seed + 1) - 0.5) * 4) / 36) ** 1.35 * 44, crater = d < 6 ? 26 : d < 8 ? 31 : Math.min(slope, 34);
      return mix(-1 + away(x, z, o, 10) * (Math.max(crater, noise(x, z, 18, o.seed + 2) * 4) - (stream(x, z, o) && d > 7 ? 1 : 0)), -11, smooth(54, 66, edge));
    },
    cover(x, z, o) {
      const d = cone(x, z);
      if (d < 6 || (d > 7 && stream(x, z, o) && Math.hypot(x, z) > o.clearing + 2)) return 'lava';
      if (d < 25 + noise(x, z, 8, o.seed + 3) * 8 && Math.hypot(x, z) > o.clearing) return 'black_rock';
      return Math.hypot(x + 12, z + 14) + (noise(x, z, 14, o.seed) - 0.5) * 12 > 54 ? 'sand' : patch(x, z, 135, 0.3) ? 'moss' : 'grass';
    },
    layer: (x, y, z) => (cone(x, z) < 34 && y > -3 ? 'black_rock' : null),
    woods: () => 0.8,
  });

  terrains.add('ember', {
    help: 'black rock with lakes of lava and tall stone spikes', sea: -4, liquid: 'lava', bed: 'black_rock',
    height(x, z, o) {
      const land = (noise(x, z, 20, o.seed) - 0.5) * 26 + (noise(x, z, 7, o.seed + 1) - 0.5) * 3;
      return -1 + away(x, z, o, 12) * Math.max(-8, land) + (Math.hypot(x, z) > o.clearing + 8 ? spike(x, z, o.seed + 4, 17, 0.45, 24) : 0);
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'black_rock' : patch(x, z, 136, 0.35) ? 'night_stone' : patch(x, z, 137, 0.2) ? 'gravel' : 'black_rock'),
    layer: () => 'black_rock',
    plants: () => null,
    woods: () => 0,
  });

  const shard = (x, z, o) => (Math.hypot(x, z) > o.clearing + 6 ? spike(x, z, o.seed + 5, 13, 0.42, 22) : 0);
  terrains.add('crystals', {
    help: 'mossy hills with ponds and giant glowing crystals', sea: -4, kinds: ['blossom', 'spruce', 'cherry'],
    height: (x, z, o) => -1 + away(x, z, o) * ((noise(x, z, 24, o.seed) - 0.3) * 16) + shard(x, z, o),
    cover: (x, z, o, steep) => (shard(x, z, o) ? 'crystal' : steep > 2 ? 'night_stone' : patch(x, z, 138, 0.5) ? 'moss' : patch(x, z, 139, 0.3) ? 'night_stone' : 'grass'),
    layer: (x, y, z, cover) => (cover === 'crystal' ? 'crystal' : null),
    woods: () => 0.5,
  });

  card('green', 'meadow', 'Flower meadow', 'Gentle fields full of flowers', { seed: 2 });
  card('green', 'autumn', 'Autumn woods', 'Orange trees, hills and ponds', { seed: 2, trees: 0.6 });
  card('green', 'giants', 'Giant forest', 'Huge old trees and moss', { trees: 0.5 });
  card('water', 'isles', 'Green islands', 'Small islands to join with bridges', { seed: 3 });
  card('water', 'atoll', 'Palm lagoon', 'Palms, shallow water and a sand ring');
  card('water', 'fjord', 'Fjord', 'Deep water between high cliffs');
  card('water', 'swamp', 'Swamp', 'Pools, reeds and thick trees', { trees: 0.6 });
  card('peaks', 'plateau', 'Mountain top', 'Level land above the forest', { seed: 2 });
  card('peaks', 'terraces', 'Terraced hills', 'Farm steps going up a hill', { trees: 0.2 });
  card('peaks', 'frozen', 'Frozen lake', 'Thick ice in a snowy forest', { seed: 2 });
  card('peaks', 'icespikes', 'Ice spikes', 'Snow fields and towers of ice');
  card('dry', 'oasis', 'Oasis', 'A palm pool between the dunes', { seed: 2 });
  card('dry', 'savanna', 'Savanna', 'Dry grass and flat-topped trees');
  card('dry', 'mesa', 'Red mesa', 'Striped red rock and cactuses', { seed: 2 });
  card('fantasy', 'skylands', 'Floating islands', 'Green land high in the sky', { seed: 2 });
  card('fantasy', 'volcano', 'Volcano', 'An island with streams of lava', { size: [144, 80, 144], clearing: 21 });
  card('fantasy', 'ember', 'Lava fields', 'Black rock and lakes of lava');
  card('fantasy', 'crystals', 'Crystal hills', 'Giant crystals that glow at night');
})();
