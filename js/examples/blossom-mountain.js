// A sword sect on a blossom mountain, with an old village in the valley around it. Terraces match js/landscapes/peaks.js.
// This file only writes the list of steps. What comes out is plain data, the same as any other idea.
(function () {
  'use strict';
  const STONE = ['stone_bricks', 'stone_bricks', 'stone_bricks', 'cobble'], RED = 'red_wood', RAIL = 'red_fence', LAMP = 'stone_lantern', AIR = 'air';
  const range = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);
  const box = (from, to, block) => ({ op: 'box', from, to, block });
  const some = (block, ...points) => ({ op: 'blocks', points, block });
  const hall = (from, to, more) => ({ op: 'hall', from, to, ...more });
  const cherry = (at, height = 7) => ({ op: 'tree', at, kind: 'cherry', height });
  const disc = (center, radius, block, more) => ({ op: 'cylinder', center, radius, block, ...more });
  const petals = (from, to, chance) => ({ op: 'scatter', from, to, block: 'petals', chance });

  // ---- Stairs ----
  const flight = ([x, y, z], [x2, y2, z2], width, gap) => {
    const side = (width - 1) / 2 + 1, long = Math.abs(z2 - z);
    const lamps = range(gap, long - 2, gap).flatMap((s) => [-side, side].map((q) => [x + q, Math.round(y + ((y2 - y) * s) / long) + 1, z + Math.sign(z2 - z) * s]));
    return [{ op: 'bridge', from: [x, y, z], to: [x2, y2, z2], width, block: STONE, edge: 'slate_bricks' }, some(LAMP, ...lamps)];
  };
  const stairs = { name: 'Heaven stairs', notes: 'Stone steps from the village to the sect gate, the training grounds and the main hall, with lanterns on both sides.', build: [
    ...flight([0, -1, 68], [0, 14, 44], 7, 5), ...flight([0, 14, 34], [0, 30, 18], 9, 5), ...flight([0, 30, -16], [0, 48, -34], 13, 4),
    { op: 'bridge', from: [-30, 30, 4], to: [-34, 26, 4], width: 5, block: STONE, edge: 'slate_bricks' }, { op: 'bridge', from: [30, 30, 4], to: [34, 26, 4], width: 5, block: STONE, edge: 'slate_bricks' },
    { op: 'bridge', from: [-52, 48, -53], to: [-77, 70, -55], width: 3, block: STONE, edge: 'slate_bricks', rail: RAIL, lamps: 8 },
  ] };

  const gate = { name: 'Sect gate', notes: 'A two-roofed red gate halfway up the stairs, with the blossom crest over the way in and two guards.', build: [
    box([-12, 14, 34], [12, 14, 44], STONE),
    hall([-8, 15, 37], [8, 15, 41], { height: 6, tiers: 2, wall: RED, post: RED, floor: 'stone_bricks', deck: 'slate_bricks' }),
    box([-2, 16, 37], [2, 19, 41], AIR), box([-2, 15, 35], [2, 15, 35], 'stone_slab'), box([-2, 15, 43], [2, 15, 43], 'stone_slab'),
    some('banner', [-1, 20, 42], [0, 20, 42], [1, 20, 42], [-6, 18, 42], [-6, 17, 42], [6, 18, 42], [6, 17, 42]),
    some('swordsman', [-5, 15, 44], [5, 15, 44]), some(LAMP, [-11, 15, 43], [11, 15, 43]), cherry([-12, 15, 35], 10), cherry([12, 15, 35], 10),
  ] };

  // ---- The training grounds ----
  const crest = [0, 1, 2, 3, 4].map((i) => disc([Math.round(Math.sin(i * 1.2566) * 6) / 2, 31, -Math.round(Math.cos(i * 1.2566) * 6) / 2], 1.2, 'red_cloth'));
  const rows = range(10, 19, 3).flatMap((x) => range(-9, 9, 3).map((z) => [x, 31, z]));
  const training = { name: 'Training grounds', notes: 'Raked sand around a raised duelling stage. Sword forms on the left, striking posts on the right, then archery lanes and balance poles at the edges.', build: [
    box([-30, 30, -16], [30, 30, 18], 'stone_bricks'), box([-22, 30, -13], [22, 30, 14], 'slate_bricks'), box([-21, 30, -12], [21, 30, 13], 'raked_sand'), box([-2, 30, -16], [2, 30, 18], 'stone_bricks'),
    box([-7, 31, -7], [7, 31, 7], RED), box([-6, 31, -6], [6, 31, 6], 'smooth_log'), ...crest, some('gold', [0, 31, 0]),
    ...[-8, 8].flatMap((d) => [box([-2, 31, d], [2, 31, d], 'stone_slab'), box([d, 31, -2], [d, 31, 2], 'stone_slab')]),
    ...[-7, 7].flatMap((x) => [-7, 7].flatMap((z) => [box([x, 32, z], [x, 33, z], RED), some('lantern', [x, 34, z])])),
    some('swordsman', [0, 32, -5], [-3, 32, 3], [3, 32, 3]),
    some('swordsman', ...rows.map(([x, y, z]) => [-x, y, z])), some('training_post', ...rows), some('swordsman', ...rows.filter((p, i) => i % 2 === 0).map(([x, y, z]) => [x, y, z - 1])),
    box([23, 31, -15], [29, 33, -15], 'hay'), some('fence', [24, 31, -14], [26, 31, -14], [28, 31, -14]), some('target', [24, 32, -14], [26, 32, -14], [28, 32, -14]),
    box([23, 30, 9], [29, 30, 12], 'planks'), some('swordsman', [26, 31, 9]), some('barrel', [29, 31, 12]),
    ...range(0, 20).map((i) => { const x = -28 + (i % 3) * 2, z = -13 + Math.floor(i / 3) * 2; return box([x, 31, z], [x, 31 + ((i * 5) % 4), z], 'smooth_log'); }),
    some('sword_rack', ...range(8, 18, 2).flatMap((x) => [[-x, 31, 16], [x, 31, 16]])), some('war_drum', [-9, 31, -15], [9, 31, -15]),
    ...[-30, 30].flatMap((x) => [[-16, 0], [8, 18]].flatMap(([a, b]) => [box([x, 31, a], [x, 32, b], 'plaster'), box([x, 33, a], [x, 33, b], 'slate_slab')]).concat([0, 8].map((z) => box([x, 31, z], [x, 34, z], RED)))),
    ...[[-29, -6], [6, 29]].map(([a, b]) => box([a, 31, 18], [b, 31, 18], RAIL)),
    ...[-5, 5].flatMap((x) => [box([x < 0 ? -6 : 6, 31, 16], [x < 0 ? -6 : 6, 35, 16], RED), some('banner', [x < 0 ? -7 : 7, 35, 16], [x < 0 ? -7 : 7, 34, 16], [x < 0 ? -7 : 7, 33, 16])]),
    cherry([-20, 31, -15], 11), cherry([19, 31, -15], 11), cherry([-27, 31, 14], 10), cherry([27, 31, 15], 9), petals([-29, 0, -16], [29, 0, 17], 0.035),
  ] };

  // ---- The upper court ----
  const petal = (x, y) => [0, 1, 2, 3, 4].some((i) => Math.hypot(x - Math.sin(i * 1.2566) * 3, y - Math.cos(i * 1.2566) * 3) < 1.8);
  const wallCrest = range(-5, 5).flatMap((x) => range(-5, 5).filter((y) => petal(x, y)).map((y) => [x, 60 + y, -75]));
  const both = (fn) => [-1, 1].flatMap(fn);
  const mainHall = { name: 'Hall of Ten Thousand Blossoms', notes: 'The great temple of the sect: three roofs on a stone platform, with red pillars, a wall-high blossom crest and a raised seat. It looks straight down the stairs to the training grounds.', build: [
    box([-52, 48, -88], [52, 48, -34], 'stone_bricks'), box([-4, 48, -49], [4, 48, -34], 'slate_tiles'), box([-52, 42, -33], [-9, 48, -33], STONE), box([9, 42, -33], [52, 48, -33], STONE), box([-52, 49, -34], [-9, 49, -34], RAIL), box([9, 49, -34], [52, 49, -34], RAIL),
    ...both((s) => [box([s * 11, 48, -50], [s * 30, 48, -36], 'slate_bricks'), box([s * 12, 48, -49], [s * 29, 48, -37], 'raked_sand'), some(['cobble', 'stone'], [s * 14, 49, -46], [s * 15, 49, -46], [s * 14, 49, -45], [s * 14, 50, -46], [s * 27, 49, -39], [s * 26, 49, -39])]),
    box([-27, 49, -83], [27, 51, -50], STONE), box([-27, 51, -83], [27, 51, -50], 'slate_bricks'), ...range(0, 2).map((i) => box([-6, 49, i - 49], [6, 51 - i, i - 49], STONE)),
    hall([-20, 52, -76], [20, 52, -56], { height: 8, tiers: 3, veranda: 3, eave: 3, post: RED, floor: 'planks', deck: 'dark_planks' }), box([-3, 53, -56], [3, 57, -56], AIR),
    ...both((s) => [7, 14].flatMap((x) => [-71, -66, -61].map((z) => box([s * x, 53, z], [s * x, 65, z], RED)))),
    box([-2, 53, -71], [2, 53, -57], 'rug'), box([-9, 53, -75], [9, 53, -72], RED), box([-5, 55, -75], [5, 65, -75], 'black_cloth'), some('blossom', ...wallCrest), disc([0, 59, -75], 0, 'gold'), some('gold', [0, 60, -75], [1, 60, -75], [-1, 60, -75], [0, 61, -75], [0, 54, -74]),
    some('swordsman', ...both((s) => [[s * 3, 54, -73], [s * 4, 53, -68], [s * 4, 53, -64], [s * 4, 53, -60]])), some('lantern', [-8, 54, -74], [8, 54, -74]), some('potted_plant', [-6, 54, -74], [6, 54, -74], [-18, 53, -58], [18, 53, -58]),
    ...both((s) => [5, 11].flatMap((x) => [-69, -62].flatMap((z) => [box([s * x, 60, z], [s * x, 65, z], 'chain'), some('paper_lantern', [s * x, 59, z])]))),
    some('rug', ...both((s) => [9, 11].flatMap((x) => [-69, -67, -65, -63].map((z) => [s * x, 53, z])))), ...both((s) => [box([s * 19, 53, -70], [s * 19, 55, -67], 'bookshelf'), some('sword_rack', [s * 12, 53, -75], [s * 14, 53, -75], [s * 16, 53, -75])]),
    disc([0, 49, -42], 1.4, 'slate_bricks'), some('basin', [0, 50, -42]), some(LAMP, ...both((s) => [[s * 6, 49, -36], [s * 6, 49, -40], [s * 6, 49, -44], [s * 8, 52, -51], [s * 26, 52, -51]])),
    ...both((s) => [cherry([s * 21, 49, -43], 15), cherry([s * 29, 49, -86], 11)]), petals([-51, 0, -50], [51, 0, -35], 0.12),
  ] };
  const temple = (s) => [
    box([s * 31, 49, -76], [s * 47, 49, -56], STONE), box([s * 30, 49, -67], [s * 30, 49, -65], 'stone_slab'), hall([s * 33, 50, -74], [s * 45, 50, -58], { height: 5, tiers: 2, axis: 'z', post: RED, door: s < 0 ? '+x' : '-x' }),
    box([s * 34, 51, -66], [s * 42, 51, -66], 'rug'), box([s * 44, 51, -70], [s * 43, 51, -62], RED), ...[-70, -62].flatMap((z) => [box([s * 39, 56, z], [s * 39, 57, z], 'chain'), some('paper_lantern', [s * 39, 55, z])]),
    some(LAMP, [s * 31, 50, -69], [s * 31, 50, -63]), some('banner', ...[-73, -59].flatMap((z) => [38, 39, 40].map((x) => [s * x, 54, z]))),
  ];
  const swords = { name: 'Temple of Swords', notes: 'The western side temple. Blades of fallen masters stand on the altar, and each new disciple picks a first sword here.', build: [
    ...temple(-1), some('planted_sword', ...range(-70, -62, 2).map((z) => [-44, 52, z])), some('sword_rack', ...[-73, -59].flatMap((z) => [-42, -40, -38, -36].map((x) => [x, 51, z]))), some('swordsman', [-37, 51, -69], [-37, 51, -63]),
  ] };
  const petalsTemple = { name: 'Temple of Petals', notes: 'The eastern side temple, for quiet prayer. A golden altar between potted blossoms, with mats to kneel on.', build: [
    ...temple(1), some('gold', [44, 52, -66], [44, 53, -66], [44, 52, -67], [44, 52, -65]), some('potted_plant', [44, 52, -70], [44, 52, -68], [44, 52, -64], [44, 52, -62], [34, 51, -73], [34, 51, -59]), some('lantern', [43, 52, -70], [43, 52, -62]),
    some('rug', ...[-71, -69, -63, -61].flatMap((z) => [36, 38, 41].map((x) => [x, 51, z]))), some('villager', [38, 51, -67]),
  ] };
  const elders = { name: 'Elders’ hall', notes: 'A quiet meeting room with straw mats, low tables and tea.', build: [
    hall([-47, 49, -47], [-35, 49, -41], { floor: 'tatami', post: RED }),
    some('dark_plank_slab', ...range(-44, -38, 2).map((x) => [x, 50, -44])), some('rug', ...range(-44, -38, 2).flatMap((x) => [[x, 50, -45], [x, 50, -43]])), some('banner', [-42, 52, -46], [-41, 52, -46], [-40, 52, -46]), some('potted_plant', [-46, 50, -46], [-36, 50, -46]),
  ] };
  const library = { name: 'Scripture library', notes: 'Sword manuals and old scrolls, shelved along the walls with a reading desk in the middle.', build: [
    hall([35, 49, -47], [47, 49, -41], { floor: 'tatami', post: RED }),
    box([36, 50, -46], [46, 52, -46], 'bookshelf'), box([36, 50, -45], [36, 52, -43], 'bookshelf'), box([46, 50, -45], [46, 52, -43], 'bookshelf'), some('table', [39, 50, -44], [43, 50, -44]), some('lantern', [39, 51, -44]), some('rug', [40, 50, -44], [41, 50, -44], [42, 50, -44]),
  ] };
  const beds = (z, way) => [some('pillow', ...range(-50, -40, 2).map((x) => [x, 28, z])), some('bed', ...range(-50, -40, 2).map((x) => [x, 28, z + way]))];
  const dorms = { name: 'Disciple dorms', notes: 'Two long sleeping halls around a swept yard, with a bed and a spot on the sword rack for twelve disciples.', build: [
    box([-52, 26, 0], [-34, 26, 6], 'raked_sand'), hall([-51, 27, -8], [-39, 27, -2], { floor: 'tatami' }), hall([-51, 27, 8], [-39, 27, 14], { floor: 'tatami', door: '-z' }),
    ...beds(-7, 1), ...beds(13, -1), some('sword_rack', [-50, 28, -3], [-48, 28, -3], [-50, 28, 9], [-48, 28, 9]), some('chest', [-40, 28, -3], [-40, 28, 9]),
    some('basin', [-53, 27, 3]), some(LAMP, [-37, 27, 0], [-37, 27, 7]), cherry([-53, 27, 0], 9), some('swordsman', [-45, 27, 3], [-42, 27, 3]),
  ] };
  const forge = { name: 'Sword forge', notes: 'Where the sect makes its blades. Two fires, two anvils, a cooling trough and finished swords on the racks.', build: [
    hall([38, 27, -9], [50, 27, -3], { wall: 'stone_bricks', floor: 'stone_bricks', gable: 'dark_planks' }), box([48, 28, -9], [49, 41, -8], 'red_bricks'), some('furnace', [48, 28, -7], [49, 28, -7], [47, 28, -8], [47, 29, -8]),
    some('anvil', [45, 28, -6], [42, 28, -6]), some('basin', [44, 28, -8]), some('sword_rack', [39, 28, -8], [41, 28, -8]), some('chest', [39, 28, -4], [40, 28, -4]), some('barrel', [49, 28, -4], [49, 29, -4]),
    box([34, 26, 1], [40, 26, 6], STONE), some(LAMP, [37, 27, 0]), box([40, 26, -1], [48, 26, 0], STONE),
  ] };
  const spring = { name: 'Hot spring', notes: 'A stone bath on the cliff edge for sore disciples, under cherry trees.', build: [
    disc([46, 26, 9], 6, ['cobble', 'stone', 'moss']), disc([46, 25, 9], 5, 'stone'), disc([46, 26, 9], 4.6, 'water'), some('stone', [46, 26, 9], [46, 27, 9], [47, 26, 9]), some('villager', [40, 27, 10]),
    cherry([52, 27, 14], 10), cherry([38, 27, 15], 9), box([41, 27, 3], [43, 27, 3], 'plank_slab'), some('paper_lantern', [44, 27, 3], [40, 27, 3]), box([54, 27, -2], [54, 28, 12], 'dark_fence'), petals([38, 0, 2], [53, 0, 15], 0.15),
  ] };

  // ---- The high peaks ----
  const pagoda = { name: 'Blossom pagoda', notes: 'Five storeys on the western peak, holding the sect’s oldest swords. The cliff walk starts behind it.', at: [-28, 16, -14], build: [
    disc([-60, 54, -42], 10.6, 'stone_bricks'), hall([-65, 55, -47], [-55, 55, -37], { tiers: 5, top: 'point', door: '+x', post: RED }),
    some('planted_sword', ...[-63, -60, -57].flatMap((x) => [-45, -39].map((z) => [x, 56, z]))), box([-61, 56, -43], [-59, 56, -41], 'slate_slab'), some('planted_sword', [-60, 57, -42]), some(LAMP, [-51, 55, -38], [-51, 55, -46]),
  ] };
  const walk = { name: 'Cliff walk', notes: 'A narrow plank path along the rock face, from the pagoda up to the summit. Only the steady make it.', build: [
    { op: 'bridge', from: [-82, 70, -65], to: [-58, 84, -94], width: 2, block: 'dark_planks', edge: 'dark_log', rail: RAIL, lamps: 7 },
    { op: 'bridge', from: [-58, 84, -94], to: [-9, 106, -100], width: 2, block: 'dark_planks', edge: 'dark_log', rail: RAIL, lamps: 7 }, disc([-58, 84, -94], 2, 'dark_planks'), box([-59, 85, -95], [-57, 87, -93], AIR),
  ] };
  const summit = { name: 'Sword saint’s summit', notes: 'A great stone-set sword and an ancient cherry tree at the top of the mountain, with the swords of past masters around them.', at: [0, 32, -28], build: [
    disc([0, 74, -74], 8.4, 'stone_bricks'), disc([0, 74, -74], 7, 'raked_sand'), cherry([2, 75, -78], 15),
    disc([-3, 75, -71], 1.4, 'cobble'), box([-3, 76, -71], [-3, 83, -71], 'metal'), box([-5, 84, -71], [-1, 84, -71], 'gold'), box([-3, 85, -71], [-3, 87, -71], 'black_cloth'), some('gold', [-3, 88, -71]),
    some('planted_sword', [1, 75, -70], [3, 75, -71], [5, 75, -73], [-6, 75, -74], [-5, 75, -77]), some('swordsman', [1, 75, -68]), some(LAMP, [4, 75, -68], [-4, 75, -67]), petals([-6, 0, -80], [6, 0, -68], 0.3),
  ] };
  const pavilion = { name: 'Moon pavilion', notes: 'An open pavilion for meditation on the eastern peak, reached by a rope bridge over the waterfall.', at: [29, 10, -10], build: [
    { op: 'bridge', from: [23, 38, -43], to: [49, 48, -41], width: 2, block: 'planks', edge: 'dark_log', rail: RAIL, lamps: 7, sag: 1 },
    disc([58, 48, -40], 8.6, 'stone_bricks'), hall([55, 49, -43], [61, 49, -37], { top: 'point', wall: AIR, screen: AIR, post: RED, floor: 'tatami', door: 'none' }),
    some('rug', [58, 50, -40], [57, 50, -40], [59, 50, -40]), some('dark_plank_slab', [58, 50, -38]), some('swordsman', [58, 50, -41]), cherry([65, 49, -37], 9), cherry([54, 49, -33], 9), petals([50, 0, -47], [66, 0, -33], 0.12),
  ] };

  // ---- The village ----
  const torii = (x, y, z, w = 4, tall = 6) => [
    box([x - w, y, z], [x - w, y + tall, z], RED), box([x + w, y, z], [x + w, y + tall, z], RED), box([x - w - 1, y + tall - 2, z], [x + w + 1, y + tall - 2, z], RED), some('black_cloth', [x, y + tall - 1, z]),
    box([x - w - 2, y + tall, z], [x + w + 2, y + tall, z], RED), box([x - w - 2, y + tall + 1, z], [x + w + 2, y + tall + 1, z], 'slate_slab'), some('slate_tiles', [x - w - 2, y + tall + 1, z], [x + w + 2, y + tall + 1, z]),
  ];
  const house = (x, north, more = {}, wide = 4) => hall([x - wide, 0, north ? 61 : 75], [x + wide, 0, north ? 67 : 79], { eave: 1, door: north ? '+z' : '-z', wall: 'dark_planks', floor: 'tatami', gable: 'dark_planks', ...more });
  const THATCH = { roof: 'thatch', edge: 'thatch' };
  const street = { name: 'Village street', notes: 'A lantern-lit street along the foot of the mountain. The red bridge crosses the river and leads straight to the stairs.', build: [
    { op: 'path', points: [[-83, 0, 60], [-68, 0, 71], [58, 0, 71]], width: 3, block: ['path', 'path', 'gravel'] }, box([-3, -1, 69], [3, -1, 80], STONE),
    { op: 'bridge', from: [0, -1, 80], to: [0, 3, 85], width: 5, block: 'planks', edge: RED, rail: RAIL }, { op: 'bridge', from: [0, 3, 85], to: [0, 3, 91], width: 5, block: 'planks', edge: RED, rail: RAIL }, { op: 'bridge', from: [0, 3, 91], to: [0, -1, 95], width: 5, block: 'planks', edge: RED, rail: RAIL },
    ...[-3, 3].flatMap((x) => [85, 91].map((z) => box([x, -6, z], [x, 2, z], RED))), ...torii(0, 0, 78), ...torii(0, 0, 69, 5, 7),
    { op: 'bridge', from: [58, -1, 70], to: [80, -1, 62], width: 3, block: 'planks', edge: 'dark_log', rail: 'dark_fence' },
    some(LAMP, ...[-64, -50, -35, -21, -8, 8, 21, 47].flatMap((x) => [[x, 0, 69], [x, 0, 73]])), ...[-50, -35, -21, -8, 8, 21, 36].map((x) => cherry([x, 0, 77], 9)),
    some('villager', [-55, 0, 72], [-40, 0, 70], [-31, 0, 71], [-12, 0, 72], [5, 0, 71], [18, 0, 70], [33, 0, 72], [50, 0, 71], [1, 4, 88], [-2, 0, 75]), petals([-66, 0, 69], [60, 0, 80], 0.07),
  ] };
  const inn = { name: 'Inn and tea house', notes: 'Beds for travellers upstairs at the inn, and tea and noodles next door.', build: [
    house(-58, true, { tiers: 2, wall: 'plaster' }, 5), house(-43, true), some('table', [-60, 1, 64], [-56, 1, 64], [-45, 1, 64], [-41, 1, 64]), some('rug', [-61, 1, 64], [-55, 1, 64], [-46, 1, 64], [-40, 1, 64]), some('barrel', [-62, 1, 62], [-61, 1, 62], [-46, 1, 62]), some('furnace', [-43, 1, 62], [-42, 1, 62]), some('chest', [-54, 1, 62]),
  ] };
  const dojo = { name: 'Village dojo', notes: 'A wide practice hall where village children train before they dare the stairs.', build: [
    hall([24, 0, 60], [44, 0, 67], { height: 5, eave: 1, floor: 'smooth_log', post: RED }), box([27, 0, 62], [41, 0, 65], 'tatami'), some('training_post', [26, 1, 62], [26, 1, 65], [42, 1, 62], [42, 1, 65]), some('sword_rack', ...range(30, 38, 2).map((x) => [x, 1, 61])), some('swordsman', [31, 1, 63], [34, 1, 63], [37, 1, 63]), some('banner', [33, 4, 61], [34, 4, 61], [35, 4, 61]),
  ] };
  const homes = { name: 'Merchant houses', notes: 'Homes and shops on both sides of the street: a sake seller, a cloth shop, a potter and a sword polisher.', build: [
    house(-28, true), house(-14, true, THATCH), house(14, true), house(56, true, THATCH), ...[-57, -42, -28, -14, 14, 28, 43].map((x, i) => house(x, false, i % 3 === 1 ? THATCH : {})),
    some('barrel', ...[-31, -30, -29].flatMap((x) => [[x, 1, 62], [x, 2, 62]]), [-57, 1, 78], [28, 1, 78]), some('sword_rack', [12, 1, 62], [14, 1, 62], [16, 1, 62]), some('potted_plant', [-16, 1, 62], [-14, 1, 62], [-12, 1, 62], [43, 1, 78]),
    some('red_cloth', [-44, 1, 78]), some('blue_cloth', [-42, 1, 78]), some('yellow_cloth', [-40, 1, 78]), some('table', [-28, 1, 77], [-14, 1, 77], [14, 1, 77], [56, 1, 64]), some('pillow', [-12, 1, 78], [16, 1, 78], [58, 1, 62]), some('bed', [-13, 1, 78], [15, 1, 78], [57, 1, 62]),
  ] };
  const tower = { name: 'Fire watchtower', notes: 'Someone is always up here at night, looking for smoke.', at: [-66, 0, 77], build: [
    ...[-2, 2].flatMap((x) => [-2, 2].map((z) => box([x, 0, z], [x, 13, z], 'dark_log'))), ...[4, 8].map((y) => ({ op: 'walls', from: [-2, y, -2], to: [2, y, 2], block: 'smooth_log' })), box([-2, 11, -2], [2, 11, 2], 'planks'), { op: 'walls', from: [-2, 12, -2], to: [2, 12, 2], block: 'dark_fence', corners: 'dark_log' },
    { op: 'roof', from: [-2, 14, -2], to: [2, 14, 2], block: 'slate_tiles', style: 'pyramid', overhang: 1 }, some('war_drum', [0, 12, 0]), some('paper_lantern', [0, 15, 0], [3, 13, 3], [-3, 13, 3]), box([0, 0, 3], [0, 11, 3], 'smooth_log'),
  ] };
  const paddy = (z) => [box([-92, -1, z], [-76, -1, z + 11], 'path'), box([-91, -1, z + 1], [-77, -1, z + 10], 'water'), box([-91, 0, z + 1], [-77, 0, z + 10], ['carrots', 'carrots', AIR]), some('villager', [-80, 0, z])];
  const rice = { name: 'Rice fields', notes: 'Flooded fields west of the mountain, with a thatched farmhouse at the end of the path.', build: [
    ...[4, 17, 30].flatMap(paddy), hall([-90, 0, 48], [-82, 0, 54], { eave: 1, axis: 'x', wall: 'dark_planks', floor: 'tatami', gable: 'dark_planks', ...THATCH }), some('hay', [-79, 0, 50], [-79, 0, 51], [-79, 1, 50]), some('barrel', [-89, 1, 49], [-88, 1, 49]), some('bed', [-84, 1, 49]), some('pillow', [-83, 1, 49]), some('cow', [-78, 0, 46], [-76, 0, 54]), cherry([-94, 0, 44], 10),
  ] };
  const shrine = { name: 'Blossom shrine', notes: 'A small red shrine east of the stream. Four gates and a row of cherry trees lead up to it.', build: [
    { op: 'path', points: [[80, 0, 62], [84, 0, 52], [84, 0, 17]], width: 3, block: 'gravel' }, ...[20, 25, 30, 35].flatMap((z) => torii(84, 0, z, 3, 5)),
    hall([81, 0, 8], [87, 0, 14], { top: 'point', post: RED, wall: RED, floor: 'planks' }), some('gold', [84, 1, 9]), some('potted_plant', [83, 1, 9], [85, 1, 9]), some(LAMP, [81, 0, 18], [87, 0, 18], [81, 0, 38], [87, 0, 38]),
    ...[22, 29, 36].flatMap((z) => [cherry([77, 0, z], 9), cherry([91, 0, z], 9)]), ...range(0, 17).map((i) => ({ op: 'tree', at: [78 + ((i * 7) % 15), 0, 3 + (i % 3)], kind: 'bamboo', height: 6 + (i % 4) })),
    hall([87, 0, 45], [92, 0, 53], { axis: 'z', eave: 1, veranda: 0, door: '-x', wall: 'dark_planks', floor: 'tatami', gable: 'dark_planks', ...THATCH }), some('table', [90, 1, 49]), some('chest', [91, 1, 46]), petals([78, 0, 16], [92, 0, 40], 0.15),
  ] };

  const stop = (title, text, from, look, seconds = 5, more = {}) => ({ title, text, seconds, from, look, ...more });
  BS.examples.push({
    key: 'blossom-mountain',
    edition: 3, // raise this when the landscape or the build changes, so libraries get the new one
    name: 'Blossom Mountain sect',
    summary: 'A sword sect on steep granite peaks covered in cherry trees. Clean training grounds sit at its heart, under a great three-roofed temple, with side temples, a forge, a pagoda and a cliff walk around it, and an old Edo style village around the foot of the mountain.',
    tags: ['samurai', 'mountain', 'cherry blossom', 'village'],
    world: { size: [240, 128, 256], terrain: 'peaks', seed: 1, trees: 0.8 },
    parts: [gate, training, mainHall, swords, petalsTemple, elders, library, dorms, forge, spring, pagoda, pavilion, summit, stairs, walk, street, inn, dojo, homes, tower, rice, shrine],
    tour: [
      stop('Blossom Mountain sect', 'A sword sect high above an old river village.', [84, 74, 116], [0, 42, -36], 6),
      stop('The village', 'Over the red bridge and under the gates.', [16, 9, 101], [-4, 4, 70]),
      stop('Village street', 'Shops, an inn and lanterns along the foot of the mountain.', [-34, 5, 71], [10, 3, 71]),
      { part: 'Rice fields', title: 'Rice fields', text: 'Flooded fields on the west side.', seconds: 4 },
      { part: 'Blossom shrine', title: 'Blossom shrine', text: 'Four gates lead to a small red shrine.', seconds: 4 },
      stop('Heaven stairs', 'The long way up.', [9, 10, 72], [0, 18, 36]),
      stop('Training grounds', 'Raked sand, sword forms and a duelling stage with the sect crest.', [24, 50, 36], [0, 30, -2], 7),
      stop('The duelling stage', 'Disciples practise in rows while the master watches.', [-13, 37, 15], [2, 32, -6]),
      stop('The temple court', 'The great temple, with a side temple on each side.', [40, 88, -8], [-5, 56, -62], 6),
      stop('Hall of Ten Thousand Blossoms', 'Three roofs over the whole mountain.', [5, 55, -20], [0, 68, -66]),
      { part: 'Hall of Ten Thousand Blossoms', ...stop('Inside the hall', 'A raised seat, banners and the best blades.', [0.5, 57.5, -57.5], [0.5, 58, -75]) },
      { part: 'Temple of Swords', ...stop('Temple of Swords', 'The blades of past masters.', [-34.5, 54.5, -60.5], [-43, 52, -68], 4) },
      { part: 'Temple of Petals', ...stop('Temple of Petals', 'A quiet golden altar.', [34.8, 54.5, -60.8], [43, 52, -67.5], 4) },
      { part: 'Disciple dorms', ...stop('Disciple dorms', 'Straw mats and a bed for each disciple.', [-40.5, 30.5, -2.6], [-49, 28, -7], 4) },
      { part: 'Sword forge', ...stop('Sword forge', 'Two fires and two anvils.', [39.5, 30.5, -4.5], [48, 28, -7.5], 4) },
      { part: 'Blossom pagoda', title: 'Blossom pagoda', text: 'Five storeys on the western peak.', seconds: 5 },
      { part: 'Cliff walk', title: 'Cliff walk', text: 'A plank path to the summit. Do not look down.', seconds: 5 },
      { part: 'Sword saint’s summit', title: 'Sword saint’s summit', text: 'The great sword under an ancient cherry tree.', seconds: 5 },
      { part: 'Moon pavilion', title: 'Moon pavilion', text: 'A quiet place above the waterfall.', seconds: 5 },
      stop('Night falls', 'Lanterns all the way up the mountain.', [-80, 72, 116], [0, 42, -36], 8, { night: true }),
    ],
  });
})();
