// Every block and its texture. Textures are original and drawn by the small functions below.
// To add a block: add a texture if you need one, then one block(...) line.
(function () {
  'use strict';
  const { hash, textures, blocks } = BS;

  // ---- Texture helpers. Each returns a function giving the colour of pixel (x, y), with y = 0 at the top. ----
  const tint = (rgb, k) => rgb.map((v) => BS.clamp(v * k, 0, 255));
  const speckle = (rgb, amount, seed) => (x, y) => tint(rgb, 1 - amount / 2 + hash(x, y, seed) * amount);
  const boards = (rgb, seed) => (x, y) => {
    const row = y >> 2;
    const gap = y % 4 === 3 ? 0.66 : x === (row % 2 ? 4 : 12) ? 0.76 : 1;
    return tint(rgb, gap * (0.92 + hash(x >> 1, y, seed) * 0.16));
  };
  const bark = (rgb, seed) => (x, y) => tint(rgb, (x % 4 === Math.floor(hash(0, y >> 2, seed) * 2) ? 0.66 : 0.94) + hash(x, y >> 1, seed) * 0.22);
  const rings = (rgb, edge) => (x, y) => {
    const r = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
    return r > 6 ? edge : tint(rgb, r % 2 ? 0.86 : 1.04);
  };
  const courses = (rgb, seed, gap = 0.62) => (x, y) => {
    const joint = y % 4 === 3 || (x + ((y >> 2) % 2 ? 4 : 0)) % 8 === 7;
    return tint(rgb, (joint ? gap : 1) * (0.9 + hash(x, y, seed) * 0.2));
  };
  const tiles = (rgb, seed) => (x, y) => {
    const k = x % 8 === 7 || y % 8 === 7 ? 0.56 : x % 8 === 0 || y % 8 === 0 ? 1.22 : 1;
    return tint(rgb, k * (0.9 + hash(x, y, seed) * 0.2));
  };
  const foliage = (rgb, seed) => (x, y) => tint(rgb, hash(x, y, seed) < 0.2 ? 0.5 : 0.76 + hash(x, y, seed + 1) * 0.46);
  const framed = (inside, rgb) => (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? rgb : inside(x, y));
  const NONE = (rgb) => [...rgb, 0];

  const add = (name, pixel) => textures.add(name, { pixel });
  const GRASS = [106, 158, 72], DIRT = [128, 94, 66], OAK = [176, 138, 86], DARK = [112, 80, 50], SLATE = [74, 78, 90];

  add('grass', speckle(GRASS, 0.28, 1));
  add('grass_side', (x, y) => (y < 3 + Math.floor(hash(x, 0, 9) * 3) ? tint(GRASS, 0.82 + hash(x, y, 1) * 0.24) : tint(DIRT, 0.84 + hash(x, y, 2) * 0.3)));
  add('dirt', speckle(DIRT, 0.3, 2));
  add('path', speckle([164, 138, 92], 0.26, 3));
  add('stone', (x, y) => tint([132, 134, 138], 0.9 + hash(x >> 1, y, 4) * 0.18));
  add('cobble', (x, y) => tint([124, 125, 130], 0.7 + hash(x >> 2, y >> 1, 5) * 0.4 + hash(x, y, 6) * 0.12));
  add('gravel', speckle([136, 130, 126], 0.46, 7));
  add('sand', speckle([222, 208, 160], 0.12, 8));
  add('snow', speckle([238, 244, 250], 0.07, 10));
  add('water', (x, y) => [...tint([62, 124, 206], 0.92 + hash(x >> 2, y, 11) * 0.16), 178]);
  add('log', bark([110, 82, 52], 12));
  add('log_top', rings([176, 140, 90], [96, 70, 44]));
  add('dark_log', bark([76, 54, 34], 13));
  add('dark_log_top', rings([126, 94, 58], [64, 44, 28]));
  add('planks', boards(OAK, 14));
  add('dark_planks', boards(DARK, 15));
  add('leaves', foliage([92, 148, 58], 16));
  add('pine_leaves', foliage([60, 108, 72], 18));
  add('blossom', foliage([232, 160, 186], 20));
  add('stone_bricks', courses([130, 132, 138], 22, 0.7));
  add('red_bricks', courses([164, 84, 68], 23, 1.28));
  add('slate_bricks', courses(SLATE, 24));
  add('slate_tiles', tiles(SLATE, 25));
  add('clay_tiles', tiles([186, 96, 62], 26));
  add('plaster', speckle([232, 224, 206], 0.08, 27));
  add('metal', framed(speckle([206, 210, 216], 0.07, 28), [160, 164, 172]));
  add('gold', framed(speckle([246, 204, 82], 0.16, 29), [206, 158, 50]));
  add('crystal', (x, y) => tint([118, 206, 214], 0.82 + hash(x >> 1, (x + y) >> 2, 30) * 0.4));
  add('glass', (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? [222, 240, 244, 220]
    : (x + y === 9 || x + y === 10) && x > 2 && x < 8 ? [255, 255, 255, 150] : [190, 226, 236, 46]));
  add('lantern', (x, y) => (y < 5 || y > 12 ? [70, 72, 84] : tint([255, 204, 110], 0.9 + hash(x, y, 31) * 0.2)));
  add('glow', speckle([255, 214, 128], 0.22, 32));
  add('chain', (x, y) => (y % 4 === 0 ? [42, 46, 56] : [92, 98, 112]));
  add('hay', (x, y) => (y === 4 || y === 11 ? [166, 76, 48] : tint([214, 178, 66], 0.82 + hash(x, y >> 2, 33) * 0.3)));
  add('soil', (x, y) => tint([92, 64, 42], (y % 4 === 3 ? 0.72 : 1) * (0.88 + hash(x, y, 34) * 0.22)));
  add('chest', (x, y) => (x > 6 && x < 9 && y > 4 && y < 9 ? [212, 212, 216] : y === 6 ? [72, 48, 26]
    : tint([182, 126, 62], (x < 2 || x > 13 || y < 2 || y > 14 ? 0.68 : 1) * (0.92 + hash(x >> 1, y, 35) * 0.14))));
  add('barrel', (x, y) => (y === 3 || y === 12 ? [82, 78, 76] : tint([142, 102, 60], (x % 4 === 0 ? 0.74 : 1) * (0.92 + hash(x, y, 36) * 0.14))));
  add('workbench', (x, y) => tint([170, 122, 72], (x === 0 || y === 0 || x === 15 || y === 15 ? 0.66 : x % 5 === 0 || y % 5 === 0 ? 0.78 : 1) * (0.94 + hash(x, y, 37) * 0.12)));
  add('furnace', (x, y) => (x > 3 && x < 12 && y > 8 && y < 14 ? (y > 10 && hash(x, y, 38) > 0.3 ? [255, 158, 62] : [46, 40, 38])
    : tint([124, 125, 128], (x === 0 || y === 0 || x === 15 || y === 15 ? 0.74 : 1) * (0.92 + hash(x, y, 39) * 0.14))));
  const SPINES = [[164, 62, 54], [66, 104, 154], [88, 130, 70], [190, 152, 72], [122, 82, 142]];
  add('bookshelf', (x, y) => (y < 2 || y > 13 || y === 7 || y === 8 ? tint(OAK, 0.8) : tint(SPINES[Math.floor(hash(x >> 1, y > 7 ? 1 : 0, 40) * 5)], 0.86 + hash(x, y, 41) * 0.2)));
  const CLOTH = { white: [236, 234, 226], red: [184, 58, 52], orange: [224, 130, 54], yellow: [240, 200, 76], green: [92, 140, 74], blue: [66, 104, 170], purple: [126, 80, 158], black: [52, 52, 60] };
  Object.entries(CLOTH).forEach(([name, rgb], i) => add(`${name}_cloth`, speckle(rgb, 0.12, 50 + i)));

  const FERN = [96, 146, 74];
  add('fern', (x, y) => {
    const up = 15 - y;
    return hash(x, y, 60) < 0.55 && Math.abs(x - 7.5) < 2 + up * 0.5 && up < 12 ? tint(FERN, 0.82 + hash(x, y, 61) * 0.34) : NONE(FERN);
  });
  const flower = (petal) => (x, y) => {
    const d = Math.hypot(x - 7.5, y - 6);
    if (d < 1.2) return [250, 216, 96];
    if (d < 3.2) return petal;
    return (x === 7 || x === 8) && y > 8 ? [82, 134, 62] : [82, 134, 62, 0];
  };
  add('red_flower', flower([222, 80, 70]));
  add('white_flower', flower([244, 244, 246]));
  const WHEAT = [222, 188, 92];
  add('wheat', (x, y) => (x % 3 !== 1 && y > 2 + hash(x, 1, 62) * 4 ? tint(WHEAT, 0.8 + hash(x, y, 63) * 0.3) : NONE(WHEAT)));

  add('smooth_log', (x, y) => tint([152, 116, 72], (x % 5 === 0 ? 0.86 : 1) * (0.93 + hash(x, y >> 2, 70) * 0.14)));
  add('slate_cobble', (x, y) => tint([86, 88, 96], 0.68 + hash(x >> 2, y >> 1, 71) * 0.42 + hash(x, y, 72) * 0.14));
  add('moss', speckle([98, 124, 54], 0.38, 73));
  add('forest_floor', speckle([124, 90, 50], 0.4, 74));
  add('anvil', (x, y) => tint([80, 80, 88], 0.87 + hash(x >> 1, y, 75) * 0.24));
  add('basin_top', (x, y) => (x > 2 && x < 13 && y > 2 && y < 13 ? tint([66, 124, 206], 0.92 + hash(x, y, 76) * 0.16) : tint([80, 80, 88], 0.95)));
  add('potion_stand', (x, y) => tint(y < 9 ? [224, 180, 80] : [112, 112, 120], 0.88 + hash(x, y, 77) * 0.22));
  add('potted_plant', (x, y) => (y > 9 ? tint([160, 92, 64], 0.92 + hash(x, y, 78) * 0.14) : hash(x, y, 79) < 0.12 ? [226, 108, 130] : tint([88, 144, 64], 0.76 + hash(x, y, 80) * 0.42)));
  add('rune_table', (x, y) => (y < 4 ? tint([64, 92, 150], 0.9 + hash(x, y, 81) * 0.2) : hash(x >> 1, y >> 1, 82) < 0.12 ? [120, 220, 226] : tint([52, 44, 72], 0.82 + hash(x, y, 83) * 0.36)));
  add('portal', (x, y) => tint([70, 190, 214], 0.66 + 0.26 * Math.sin(x * 0.8 + Math.sin(y * 0.7) * 2) + hash(x, y, 84) * 0.28));
  add('night_stone', (x, y) => tint([44, 40, 66], 0.74 + hash(x >> 1, y >> 1, 85) * 0.6));
  add('pumpkin', (x, y) => tint([222, 136, 52], (x % 5 === 0 ? 0.78 : 1) * (0.9 + hash(x, y >> 1, 86) * 0.16)));
  add('melon', (x, y) => tint(x % 4 < 2 ? [108, 150, 56] : [156, 182, 82], 0.88 + hash(x, y, 87) * 0.2));
  add('beehive', (x, y) => (y > 6 && y < 9 && x > 5 && x < 10 ? [52, 38, 26] : tint([216, 170, 92], (y % 5 === 4 ? 0.74 : 1) * (0.9 + hash(x, y, 88) * 0.16))));
  add('brown_coat', speckle([144, 94, 56], 0.18, 89));
  add('dark_coat', speckle([86, 62, 48], 0.22, 90));
  add('wool', (x, y) => tint([234, 230, 220], 0.88 + hash(x >> 1, y >> 1, 91) * 0.12));
  const REED = [140, 188, 100], CARROT = [94, 154, 62];
  add('reeds', (x, y) => (x % 5 === 2 || x % 5 === 3 ? tint(REED, (y % 8 === 0 ? 0.72 : 1) * (0.88 + hash(x, y, 92) * 0.2)) : NONE(REED)));
  add('carrots', (x, y) => (y > 7 + hash(x, 1, 93) * 5 && hash(x, y, 94) < 0.78 ? tint(CARROT, 0.76 + hash(x, y, 95) * 0.46) : NONE(CARROT)));

  // Mountain sect and old village
  add('red_wood', (x, y) => tint([170, 50, 42], (x % 5 === 0 ? 0.84 : 1) * (0.92 + hash(x, y >> 2, 100) * 0.14)));
  add('screen', (x, y) => (x === 0 || x === 15 || x === 8 || y === 0 || y === 15 || y % 5 === 0 ? tint([104, 74, 48], 0.9 + hash(x, y, 101) * 0.2) : tint([246, 238, 216], 0.96 + hash(x, y, 102) * 0.06)));
  add('tatami', (x, y) => (y === 0 || y === 15 ? [70, 92, 66] : tint([196, 190, 128], (y % 2 ? 0.95 : 1.03) * (0.95 + hash(x >> 1, y, 103) * 0.1))));
  add('raked_sand', (x, y) => tint([228, 222, 206], (y % 4 === 0 ? 0.9 : 1) * (0.97 + hash(x, y, 104) * 0.05)));
  add('target', (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 1.8 ? [206, 56, 46] : d < 3.6 ? [242, 238, 228] : d < 5.4 ? [206, 56, 46] : d < 7.2 ? [242, 238, 228] : tint([198, 164, 92], 0.85 + hash(x, y, 105) * 0.25); });
  add('petals', (x, y) => (hash(x, y, 106) < 0.3 ? tint([244, 178, 202], 0.9 + hash(x, y, 107) * 0.14) : NONE([244, 178, 202])));
  add('banner', (x, y) => {
    const petal = [0, 1, 2, 3, 4].some((i) => Math.hypot(x - 7.5 - Math.sin(i * 1.2566) * 3.6, y - 7.5 + Math.cos(i * 1.2566) * 3.6) < 2);
    return Math.hypot(x - 7.5, y - 7.5) < 1.5 ? [246, 204, 82] : petal ? [250, 226, 234] : tint([122, 34, 62], 0.92 + hash(x, y, 108) * 0.14);
  });
  add('thatch', (x, y) => tint([150, 122, 78], (0.78 + hash(x, y >> 3, 111) * 0.36) * (y % 8 === 7 ? 0.8 : 1)));
  add('skin', speckle([228, 184, 148], 0.06, 109));
  add('paper_lantern', (x, y) => (y < 2 || y > 13 ? [48, 36, 34] : tint([228, 74, 50], (y % 3 === 0 ? 0.84 : 1.04) * (0.94 + hash(x, y, 110) * 0.1))));

  // World packs
  const RED = [190, 98, 56];
  add('red_sand', speckle([204, 116, 66], 0.14, 120));
  add('red_rock', (x, y) => tint(RED, (y % 6 === 5 ? 0.82 : 1) * (0.9 + hash(x >> 2, y, 121) * 0.18)));
  add('black_rock', (x, y) => tint([56, 54, 62], 0.78 + hash(x >> 1, y >> 1, 122) * 0.4 + hash(x, y, 123) * 0.1));
  add('ice', (x, y) => tint([160, 204, 240], ((x + y * 2) % 23 === 0 || (x * 2 - y + 40) % 29 === 0 ? 1.12 : 1) * (0.95 + hash(x >> 2, y >> 1, 124) * 0.07)));
  add('lava', (x, y) => { const heat = 0.5 + 0.5 * Math.sin(x * 0.8 + Math.sin(y * 0.8) * 2.2); return tint([240, 92 + heat * 92, 28 + heat * 30], 0.86 + hash(x >> 1, y >> 1, 125) * 0.2); });
  add('autumn_leaves', foliage([222, 126, 44], 126));
  add('cactus', (x, y) => (x % 5 === 2 && y % 4 === 1 ? [232, 232, 200] : tint([84, 136, 66], (x % 5 === 0 ? 0.74 : 1) * (0.9 + hash(x, y, 127) * 0.16))));

  // ---- Blocks ----
  // look: 'solid' (default), 'clear' (see-through, like glass) or 'plant' (two crossed pictures)
  // boxes: smaller shapes inside the block, as [x1, y1, z1, x2, y2, z2] from 0 to 1. A 7th entry names another texture
  // turns: true to face a random way, for animals and people. Their boxes may stick out of the block
  // way:   with turns, always face one way instead. 0 is +x, 1 is +z, 2 is -x, 3 is -z
  // join:  true for fences, which connect to their neighbours
  // light: how far it glows, up to 14
  function block(name, label, faces, extra = {}) {
    const f = typeof faces === 'string' ? { top: faces, side: faces, bottom: faces } : { bottom: faces.top, ...faces };
    const look = extra.look || 'solid';
    const whole = !extra.boxes && !extra.join && look !== 'plant';
    blocks.add(name, {
      label, look, light: 0, ...extra, whole,
      opaque: whole && look === 'solid',
      faces: [f.top, f.side, f.bottom].map((t) => textures.get(t).id),
      picture: f.side,
    });
  }
  const HALF = { boxes: [[0, 0, 0, 1, 0.5, 1]] };

  blocks.add('air', { label: 'Air', look: 'clear', light: 0, opaque: false, whole: false, faces: [0, 0, 0], picture: null });
  block('grass', 'Grass', { top: 'grass', side: 'grass_side', bottom: 'dirt' });
  block('dirt', 'Dirt', 'dirt');
  block('path', 'Path', { top: 'path', side: 'dirt', bottom: 'dirt' });
  block('soil', 'Farm soil', { top: 'soil', side: 'dirt', bottom: 'dirt' });
  block('stone', 'Stone', 'stone');
  block('cobble', 'Cobble', 'cobble');
  block('gravel', 'Gravel', 'gravel');
  block('sand', 'Sand', 'sand');
  block('snow', 'Snow', 'snow');
  block('water', 'Water', 'water', { look: 'clear' });
  block('log', 'Log', { top: 'log_top', side: 'log' });
  block('dark_log', 'Dark log', { top: 'dark_log_top', side: 'dark_log' });
  block('planks', 'Planks', 'planks');
  block('dark_planks', 'Dark planks', 'dark_planks');
  block('leaves', 'Leaves', 'leaves');
  block('pine_leaves', 'Pine leaves', 'pine_leaves');
  block('blossom', 'Blossom', 'blossom');
  block('stone_bricks', 'Stone bricks', 'stone_bricks');
  block('red_bricks', 'Red bricks', 'red_bricks');
  block('slate_bricks', 'Slate bricks', 'slate_bricks');
  block('slate_tiles', 'Slate tiles', 'slate_tiles');
  block('clay_tiles', 'Clay tiles', 'clay_tiles');
  block('plaster', 'Plaster', 'plaster');
  block('metal', 'Metal', 'metal');
  block('gold', 'Gold', 'gold');
  block('crystal', 'Crystal', 'crystal', { light: 6 });
  block('glass', 'Glass', 'glass', { look: 'clear' });
  block('lantern', 'Lantern', 'lantern', { light: 14, boxes: [[0.28, 0, 0.28, 0.72, 0.66, 0.72], [0.44, 0.66, 0.44, 0.56, 1, 0.56]] });
  block('glow_block', 'Glow block', 'glow', { light: 14 });
  block('chain', 'Chain', 'chain', { boxes: [[0.42, 0, 0.42, 0.58, 1, 0.58]] });
  block('fence', 'Fence', 'planks', { join: true });
  block('dark_fence', 'Dark fence', 'dark_planks', { join: true });
  block('plank_slab', 'Plank slab', 'planks', HALF);
  block('dark_plank_slab', 'Dark plank slab', 'dark_planks', HALF);
  block('stone_slab', 'Stone slab', 'stone_bricks', HALF);
  block('slate_slab', 'Slate slab', 'slate_tiles', HALF);
  block('table', 'Table', 'planks', { boxes: [[0.4, 0, 0.4, 0.6, 0.85, 0.6], [0, 0.85, 0, 1, 1, 1]] });
  block('bed', 'Bed', 'red_cloth', { boxes: [[0, 0.15, 0, 1, 0.55, 1]] });
  block('pillow', 'Pillow', { top: 'white_cloth', side: 'red_cloth' }, { boxes: [[0, 0.15, 0, 1, 0.6, 1]] });
  block('rug', 'Rug', 'red_cloth', { boxes: [[0, 0, 0, 1, 0.07, 1]] });
  block('chest', 'Chest', 'chest', { boxes: [[0.06, 0, 0.06, 0.94, 0.88, 0.94]] });
  block('barrel', 'Barrel', { top: 'workbench', side: 'barrel' });
  block('workbench', 'Workbench', { top: 'workbench', side: 'planks' });
  block('furnace', 'Furnace', { top: 'stone', side: 'furnace' }, { light: 5 });
  block('bookshelf', 'Bookshelf', { top: 'planks', side: 'bookshelf' });
  block('hay', 'Hay', 'hay');
  Object.keys(CLOTH).forEach((c) => block(`${c}_cloth`, `${c[0].toUpperCase()}${c.slice(1)} cloth`, `${c}_cloth`));
  block('fern', 'Fern', 'fern', { look: 'plant' });
  block('red_flower', 'Red flower', 'red_flower', { look: 'plant' });
  block('white_flower', 'White flower', 'white_flower', { look: 'plant' });
  block('wheat', 'Wheat', 'wheat', { look: 'plant' });
  block('carrots', 'Carrots', 'carrots', { look: 'plant' });
  block('reeds', 'Reeds', 'reeds', { look: 'plant' });
  block('smooth_log', 'Smooth log', 'smooth_log');
  block('slate_cobble', 'Slate cobble', 'slate_cobble');
  block('moss', 'Moss', 'moss');
  block('forest_floor', 'Forest floor', { top: 'forest_floor', side: 'dirt', bottom: 'dirt' });
  block('night_stone', 'Night stone', 'night_stone');
  block('pumpkin', 'Pumpkin', 'pumpkin');
  block('melon', 'Melon', 'melon');
  block('beehive', 'Beehive', { top: 'planks', side: 'beehive' });
  block('portal', 'Portal', 'portal', { light: 11, boxes: [[0, 0, 0.36, 1, 1, 0.64]] });
  block('anvil', 'Anvil', 'anvil', { boxes: [[0.15, 0, 0.15, 0.85, 0.25, 0.85], [0.3, 0.25, 0.3, 0.7, 0.6, 0.7], [0.05, 0.6, 0.2, 0.95, 1, 0.8]] });
  block('basin', 'Water basin', { top: 'basin_top', side: 'anvil' }, { boxes: [[0, 0.16, 0, 1, 1, 1], [0, 0, 0, 0.2, 0.16, 0.2], [0.8, 0, 0.8, 1, 0.16, 1], [0.8, 0, 0, 1, 0.16, 0.2], [0, 0, 0.8, 0.2, 0.16, 1]] });
  block('potion_stand', 'Potion stand', 'potion_stand', { boxes: [[0.44, 0, 0.44, 0.56, 0.9, 0.56], [0.12, 0, 0.12, 0.88, 0.12, 0.88], [0.2, 0.12, 0.2, 0.38, 0.6, 0.38], [0.62, 0.12, 0.62, 0.8, 0.6, 0.8]] });
  block('potted_plant', 'Potted plant', 'potted_plant', { boxes: [[0.32, 0, 0.32, 0.68, 0.38, 0.68], [0.2, 0.38, 0.2, 0.8, 0.95, 0.8]] });
  block('rune_table', 'Rune table', 'rune_table', { light: 5, boxes: [[0, 0, 0, 1, 0.75, 1], [0.25, 0.86, 0.3, 0.75, 0.94, 0.7, 'white_cloth']] });
  block('gate', 'Gate', 'planks', { boxes: [[0, 0.1, 0.4, 0.14, 1, 0.6], [0.86, 0.1, 0.4, 1, 1, 0.6], [0.14, 0.3, 0.44, 0.86, 0.46, 0.56], [0.14, 0.7, 0.44, 0.86, 0.86, 0.56]] });
  block('horse', 'Horse', 'brown_coat', { turns: true, boxes: [[-0.35, 0.7, 0.2, 1.05, 1.32, 0.8], [-0.3, 0, 0.22, -0.08, 0.7, 0.42], [-0.3, 0, 0.58, -0.08, 0.7, 0.78], [0.8, 0, 0.22, 1.02, 0.7, 0.42], [0.8, 0, 0.58, 1.02, 0.7, 0.78],
    [0.85, 1.2, 0.35, 1.15, 1.95, 0.65], [0.95, 1.62, 0.33, 1.6, 2, 0.67], [0.74, 1.25, 0.44, 0.86, 2.02, 0.56, 'dark_coat'], [-0.5, 0.6, 0.42, -0.35, 1.25, 0.58, 'dark_coat'], [0.15, 1.3, 0.18, 0.6, 1.42, 0.82, 'red_cloth']] });
  block('cow', 'Cow', 'dark_coat', { turns: true, boxes: [[-0.2, 0.55, 0.14, 1.05, 1.22, 0.86], [0.15, 0.8, 0.12, 0.6, 1.24, 0.88, 'wool'], [-0.15, 0, 0.16, 0.08, 0.55, 0.4], [-0.15, 0, 0.6, 0.08, 0.55, 0.84], [0.78, 0, 0.16, 1, 0.55, 0.4], [0.78, 0, 0.6, 1, 0.55, 0.84], [1.03, 0.85, 0.26, 1.42, 1.36, 0.74], [1.4, 0.86, 0.32, 1.48, 1.06, 0.68, 'wool']] });
  block('sheep', 'Sheep', 'wool', { turns: true, boxes: [[-0.12, 0.45, 0.14, 0.98, 1.18, 0.86], [-0.05, 0, 0.2, 0.15, 0.45, 0.4, 'smooth_log'], [-0.05, 0, 0.6, 0.15, 0.45, 0.8, 'smooth_log'], [0.7, 0, 0.2, 0.9, 0.45, 0.4, 'smooth_log'], [0.7, 0, 0.6, 0.9, 0.45, 0.8, 'smooth_log'], [0.95, 0.8, 0.3, 1.3, 1.22, 0.7, 'smooth_log'], [0.92, 1.05, 0.26, 1.16, 1.3, 0.74]] });
  block('chicken', 'Chicken', 'wool', { turns: true, boxes: [[0.2, 0.22, 0.28, 0.72, 0.58, 0.72], [0.62, 0.45, 0.38, 0.84, 0.88, 0.62], [0.84, 0.6, 0.42, 0.95, 0.7, 0.58, 'pumpkin'], [0.66, 0.36, 0.46, 0.82, 0.46, 0.54, 'red_cloth'], [0.4, 0, 0.36, 0.46, 0.22, 0.42, 'pumpkin'], [0.4, 0, 0.58, 0.46, 0.22, 0.64, 'pumpkin']] });

  // Mountain sect and old village
  block('red_wood', 'Red wood', 'red_wood');
  block('red_fence', 'Red fence', 'red_wood', { join: true });
  block('screen', 'Paper screen', 'screen');
  block('tatami', 'Straw mat', 'tatami');
  block('thatch', 'Thatch', 'thatch');
  block('raked_sand', 'Raked sand', { top: 'raked_sand', side: 'sand' });
  block('petals', 'Fallen petals', 'petals', { boxes: [[0, 0, 0, 1, 0.03, 1]] });
  block('banner', 'Blossom banner', 'banner', { boxes: [[0, 0, 0.45, 1, 1, 0.55]] });
  block('target', 'Archery target', { top: 'hay', side: 'target' });
  block('paper_lantern', 'Paper lantern', 'paper_lantern', { light: 13, boxes: [[0.2, 0.06, 0.2, 0.8, 0.86, 0.8], [0.45, 0.86, 0.45, 0.55, 1, 0.55]] });
  block('stone_lantern', 'Stone lantern', 'stone', { light: 12, boxes: [[0.25, 0, 0.25, 0.75, 0.16, 0.75], [0.4, 0.16, 0.4, 0.6, 0.76, 0.6], [0.24, 0.76, 0.24, 0.76, 0.88, 0.76], [0.32, 0.88, 0.32, 0.68, 1.2, 0.68, 'glow'], [0.14, 1.2, 0.14, 0.86, 1.34, 0.86], [0.36, 1.34, 0.36, 0.64, 1.5, 0.64]] });
  block('sword_rack', 'Sword rack', 'dark_planks', { boxes: [[0.04, 0, 0.3, 0.14, 0.95, 0.7], [0.86, 0, 0.3, 0.96, 0.95, 0.7], [0.14, 0.3, 0.44, 0.86, 0.4, 0.56], [0, 0.46, 0.4, 1, 0.53, 0.47, 'metal'], [0, 0.66, 0.4, 1, 0.73, 0.47, 'metal'], [0, 0.86, 0.4, 1, 0.93, 0.47, 'metal'], [0.14, 0.4, 0.5, 0.2, 0.95, 0.56], [0.8, 0.4, 0.5, 0.86, 0.95, 0.56]] });
  block('training_post', 'Training post', 'smooth_log', { boxes: [[0.4, 0, 0.4, 0.6, 1.75, 0.6], [0.34, 0.85, 0.34, 0.66, 1.3, 0.66, 'hay'], [0.05, 1.36, 0.45, 0.95, 1.46, 0.55], [0.45, 0.66, 0.05, 0.55, 0.76, 0.95], [0.2, 0, 0.2, 0.8, 0.1, 0.8]] });
  block('planted_sword', 'Planted sword', 'metal', { boxes: [[0.4, 0, 0.47, 0.6, 1, 0.53], [0.22, 1, 0.42, 0.78, 1.1, 0.58, 'gold'], [0.45, 1.1, 0.45, 0.55, 1.48, 0.55, 'black_cloth']] });
  block('war_drum', 'War drum', 'red_wood', { boxes: [[0.1, 0.4, 0.14, 0.9, 1.2, 0.86], [0.14, 0.44, 0.08, 0.86, 1.16, 0.14, 'white_cloth'], [0.14, 0.44, 0.86, 0.86, 1.16, 0.92, 'white_cloth'], [0.1, 0, 0.2, 0.22, 0.4, 0.8, 'dark_planks'], [0.78, 0, 0.2, 0.9, 0.4, 0.8, 'dark_planks']] });
  const person = (robe, legs, sash, more) => [
    [0.32, 0, 0.26, 0.68, 0.82, 0.74, legs], [0.34, 0.82, 0.24, 0.66, 1.36, 0.76, robe], [0.31, 0.78, 0.23, 0.69, 0.9, 0.77, sash],
    [0.34, 1.36, 0.34, 0.66, 1.7, 0.66, 'skin'], [0.28, 1.5, 0.3, 0.56, 1.76, 0.7, 'black_cloth'], [0.32, 1.7, 0.32, 0.66, 1.78, 0.68, 'black_cloth'], ...more];
  block('swordsman', 'Swordsman', 'white_cloth', { turns: true, way: 1, boxes: person('white_cloth', 'black_cloth', 'red_cloth', [
    [0.38, 0.88, 0.1, 0.62, 1.32, 0.24], [0.5, 1.08, 0.76, 0.96, 1.26, 0.9], [0.38, 1.1, 0.76, 0.62, 1.32, 0.9], [0.36, 1.78, 0.42, 0.48, 1.92, 0.58, 'black_cloth'],
    [0.96, 0.92, 0.8, 1.02, 1.14, 0.86, 'black_cloth'], [0.93, 1.14, 0.74, 1.05, 1.19, 0.92, 'gold'], [0.96, 1.19, 0.8, 1.02, 2.05, 0.86, 'metal']]) });
  block('villager', 'Villager', 'blue_cloth', { turns: true, boxes: person('blue_cloth', 'brown_coat', 'white_cloth', [
    [0.38, 0.86, 0.1, 0.62, 1.32, 0.24], [0.38, 0.86, 0.76, 0.62, 1.32, 0.9], [0.1, 1.78, 0.1, 0.9, 1.84, 0.9, 'hay'], [0.28, 1.84, 0.28, 0.72, 1.94, 0.72, 'hay']]) });

  // World packs
  block('red_sand', 'Red sand', 'red_sand');
  block('red_rock', 'Red rock', 'red_rock');
  block('black_rock', 'Black rock', 'black_rock');
  block('ice', 'Ice', 'ice');
  block('lava', 'Lava', 'lava', { light: 11 });
  block('autumn_leaves', 'Autumn leaves', 'autumn_leaves');
  block('cactus', 'Cactus', 'cactus', { boxes: [[0.08, 0, 0.08, 0.92, 1, 0.92]] });

  // Small pictures of blocks for the materials lists.
  const pictures = new Map();
  BS.pixels = (texture) => {
    const data = new Uint8ClampedArray(16 * 16 * 4);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const p = texture.pixel(x, y), i = (y * 16 + x) * 4;
      data[i] = p[0]; data[i + 1] = p[1]; data[i + 2] = p[2]; data[i + 3] = p[3] === undefined ? 255 : p[3];
    }
    return data;
  };
  BS.picture = (blockName) => {
    if (!pictures.has(blockName)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 16;
      canvas.getContext('2d').putImageData(new ImageData(BS.pixels(textures.get(blocks.get(blockName).picture)), 16, 16), 0, 0);
      pictures.set(blockName, canvas.toDataURL());
    }
    return pictures.get(blockName);
  };
})();
