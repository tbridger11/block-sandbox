// The ready-made worlds in the picker, and the packs they are sorted into. More worlds are in packs.js.
// To add one: give it a landscape with terrains.add, then a card with the name of its pack.
// Each landscape is level at y = 0 within "clearing" blocks of the middle, so there is always somewhere to build.
(function () {
  'use strict';
  const { hash, smooth, noise, terrains, packs, worlds } = BS;
  const away = (x, z, o, wide = 16) => smooth(o.clearing, o.clearing + wide, Math.hypot(x, z));
  const mix = (a, b, t) => a + (b - a) * t;
  const patch = (x, z, seed, chance) => hash(x >> 2, z >> 2, seed) < chance;

  // A river bends past the clearing, with wooded hills on both sides.
  const river = (x, z, o) => Math.abs(z - (o.clearing + 15 + Math.sin(x * 0.06 + o.seed) * 4 + Math.sin(x * 0.023) * 3));
  terrains.add('valley', {
    help: 'a river between wooded hills', sea: -3, kinds: ['round', 'round', 'pine'],
    height(x, z, o) {
      const d = river(x, z, o), hill = smooth(10, 34, d) * away(x, z, o, 24);
      return mix(-7, -1 + hill * (7 + noise(x, z, 24, o.seed) * 16 + noise(x, z, 8, o.seed + 1) * 3), smooth(3, 8, d));
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : river(x, z, o) < 7 ? 'sand' : patch(x, z, 50, 0.12) ? 'moss' : 'grass'),
    woods: (x, z, o) => 0.35 + noise(x, z, 20, o.seed + 4),
  });

  const shore = (x, z, o) => Math.hypot(x * 0.72, z - o.clearing - 26) + (noise(x, z, 11, o.seed) - 0.5) * 6;
  terrains.add('lake', {
    help: 'a quiet lake in a deep spruce forest', sea: -2, kinds: ['spruce', 'spruce', 'mast', 'giant_spruce'],
    height(x, z, o) {
      const d = shore(x, z, o), hill = smooth(26, 52, d) * away(x, z, o);
      return mix(-9, -1 + hill * (3 + noise(x, z, 20, o.seed + 1) * 12), smooth(14, 23, d));
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : shore(x, z, o) < 23 ? 'gravel' : patch(x, z, 51, 0.5) ? 'forest_floor' : patch(x, z, 52, 0.2) ? 'moss' : 'grass'),
    woods: () => 1,
  });

  const cliff = (x, z, o) => o.clearing + 8 - z + (noise(x, z, 13, o.seed) - 0.5) * 12; // how far inland a place is
  terrains.add('coast', {
    help: 'grassy cliffs high above the sea', sea: -13, kinds: ['round', 'pine'],
    height(x, z, o) {
      const d = cliff(x, z, o), hill = smooth(20, 60, d) * away(x, z, o);
      const stack = smooth(0.7, 0.76, noise(x, z, 9, o.seed + 6)) * smooth(-10, -14, d) * 10; // rocks that stand in the sea
      return mix(-17 + stack, -1 + hill * (3 + noise(x, z, 22, o.seed + 1) * 10), smooth(-3, 1.5, d));
    },
    cover: (x, z, o, steep) => (steep > 2 || cliff(x, z, o) < 0 ? 'stone' : patch(x, z, 53, 0.1) ? 'moss' : 'grass'),
    woods: (x, z, o) => smooth(14, 40, cliff(x, z, o)) * 0.6,
  });

  terrains.add('snowpeaks', {
    help: 'a snowy clearing with steep mountains all around', sea: null, kinds: ['spruce'],
    height(x, z, o) {
      const ridge = 1 - Math.abs(2 * noise(x, z, 30, o.seed) - 1), far = smooth(o.clearing, o.clearing + 34, Math.hypot(x, z));
      return -1 + far * (6 + ridge * ridge * 30 + noise(x, z, 8, o.seed + 1) * 5);
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : 'snow'),
    woods: (x, z, o) => 0.9 - smooth(o.clearing + 12, o.clearing + 34, Math.hypot(x, z)) * 0.7,
  });

  terrains.add('dunes', {
    help: 'sand dunes with flat-topped rocks', sea: null,
    height(x, z, o) {
      const dune = 1 - Math.abs(2 * noise(x + z * 0.4, z, 24, o.seed) - 1), rock = smooth(0.66, 0.72, noise(x, z, 26, o.seed + 5));
      return -1 + away(x, z, o) * Math.max(dune * 8 - 2 + noise(x, z, 9, o.seed + 1) * 2, rock * 17);
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : 'sand'),
    woods: () => 0,
  });

  // A dry plateau that drops into a gorge in steps. The far side is higher.
  const gorge = (x, z, o) => x - (o.clearing + 28 + Math.sin(z * 0.05 + o.seed) * 6 + (noise(x, z, 10, o.seed) - 0.5) * 6);
  terrains.add('canyon', {
    help: 'a dry plateau beside a deep canyon with a river in it', sea: -14, kinds: ['round'],
    height(x, z, o) {
      const d = gorge(x, z, o), drop = Math.min(1, Math.floor(smooth(16, 5, Math.abs(d)) * 4 + 0.3) / 4);
      const top = -1 + (d > 0 ? 9 : away(x, z, o) * noise(x, z, 24, o.seed + 1) * 7);
      return mix(top, -17, drop);
    },
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : Math.abs(gorge(x, z, o)) < 14 ? 'gravel' : noise(x, z, 14, 54) + hash(x, 54, z) * 0.12 > 0.66 ? 'path' : 'sand'),
    woods: () => 0.15,
  });

  terrains.add('blossom', {
    help: 'soft hills with ponds, cherry trees and bamboo', sea: -4, kinds: ['cherry', 'blossom', 'blossom', 'bamboo'],
    height: (x, z, o) => -1 + away(x, z, o) * ((noise(x, z, 24, o.seed) - 0.34) * 15 + (noise(x, z, 8, o.seed + 1) - 0.5) * 2),
    cover: (x, z, o, steep) => (steep > 2 ? 'stone' : patch(x, z, 56, 0.16) ? 'moss' : 'grass'),
    woods: () => 1,
  });

  packs.add('green', { title: 'Fields and forests' });
  packs.add('water', { title: 'Coast and water' });
  packs.add('peaks', { title: 'Mountains and snow' });
  packs.add('dry', { title: 'Deserts and canyons' });
  packs.add('fantasy', { title: 'Fantasy' });

  const card = (pack, terrain, title, text, world = {}) => worlds.add(terrain, { pack: packs.get(pack).name, title, text, world: { size: [128, 80, 128], terrain, seed: 1, clearing: 22, trees: 0.5, ...world } });
  BS.worldCard = card;
  card('green', 'hills', 'Forest clearing', 'Rolling hills and ponds', { size: [96, 64, 96] });
  card('green', 'flat', 'Open field', 'Level grass, nothing in the way', { size: [96, 64, 96], trees: 0 });
  card('green', 'valley', 'River valley', 'A river between wooded hills');
  card('green', 'lake', 'Forest lake', 'Spruce trees around still water', { seed: 4 });
  card('water', 'island', 'Island', 'A beach all the way round', { size: [96, 64, 96] });
  card('water', 'coast', 'Sea cliffs', 'Grassy cliffs high above the sea', { seed: 2 });
  card('peaks', 'snowpeaks', 'Snowy peaks', 'A clearing below steep mountains');
  card('dry', 'dunes', 'Desert', 'Dunes and flat-topped rocks', { seed: 3 });
  card('dry', 'canyon', 'Canyon', 'A plateau beside a deep gorge');
  card('green', 'blossom', 'Blossom hills', 'Cherry trees, bamboo and ponds', { trees: 0.4 });
  card('fantasy', 'empty', 'Empty sky', 'No land, for floating builds', { size: [96, 64, 96], trees: 0 });
})();
