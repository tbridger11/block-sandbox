// The full spruce treehouse plan: a hollow giant tree with four rooms, four towers, a base under the mound and a farm.
// This file only writes the list of steps. What comes out is plain data, the same as any other idea.
(function () {
  'use strict';
  const LOG = 'dark_log', PLANK = 'dark_planks', STRIP = 'smooth_log', TILE = 'slate_tiles', BRICK = 'slate_bricks', COB = 'slate_cobble';
  const FENCE = 'dark_fence', LAMP = 'lantern', AIR = 'air', SEAT = 'dark_plank_slab';
  const CRAFT = 'workbench', FURN = 'furnace', CHEST = 'chest', BARREL = 'barrel', POT = 'potted_plant', TABLE = 'table', SHELF = 'bookshelf', RUG = 'rug';
  const DECK = [PLANK, PLANK, PLANK, STRIP], STONE = [BRICK, BRICK, COB], MOSSY = [TILE, TILE, TILE, TILE, TILE, COB, 'moss'];

  // Where things stand. Each part uses the plan's own heights, where the ground is at 12 and parts sit 13 lower.
  const TREE = [7, -13, -20], MOUND = [-34, -13, 21], PLAN = [-94, -13, -83], FARM = [-61, -13, -69], PORTAL = [-145, -13, -42];
  const TOWERS = [[-24, -22], [22, -20], [26, 16], [-9, 32]], FLOORS = [47, 42, 37, 29];

  const box = (from, to, block, more) => ({ op: 'box', from, to, block, ...more });
  const some = (block, ...points) => ({ op: 'blocks', points, block });
  const range = (a, b, step = 1) => Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => a + i * step);

  // Collects single blocks and groups them by kind. Later blocks only replace rugs, so nothing is lost by accident.
  function place(y, fill) {
    const cells = new Map(), groups = new Map();
    fill((x, up, z, block) => {
      const key = `${x},${y + up},${z}`;
      if (!cells.has(key) || cells.get(key) === RUG) cells.set(key, block);
    });
    cells.forEach((block, key) => { if (!groups.has(block)) groups.set(block, []); groups.get(block).push(key.split(',').map(Number)); });
    return [...groups].map(([block, points]) => ({ op: 'blocks', points, block }));
  }

  // ---- Bridges and doorways ----
  const toward = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  const spot = (p, dir, far, y) => [Math.round(p[0] + dir[0] * far), y, Math.round(p[1] + dir[1] * far)];
  const rope = (from, to, sag) => ({ op: 'bridge', from, to, width: 2, block: DECK, edge: LOG, rail: FENCE, sag, lamps: 6 });
  const door = (p, dir, out, inn, y, width = 2) => ({ op: 'bridge', from: spot(p, dir, out, y), to: spot(p, dir, inn, y), width, block: PLANK });
  const LINKS = [[0, 14, 49, 1], [1, 6, 39, 1], [2, 15, 39, 1], [3, 8, 30, 2]];
  const HOPS = [[0, 1, 2], [1, 2, 1], [2, 3, 2], [3, 0, 1]];
  const roomDoor = (i) => { const [t, r, y] = LINKS[i]; return door([0, 0], toward([0, 0], TOWERS[t]), r + 1, 4.6, y); };
  const towerDoors = (i) => [[0, 0], ...HOPS.filter(([a, b]) => a === i || b === i).map(([a, b]) => TOWERS[a === i ? b : a])]
    .map((other) => door([0, 0], toward(TOWERS[i], other), 8, 4.4, FLOORS[i]));

  // ---- Towers ----
  const upstairs = (p, three, end, plants) => {
    three.forEach((b, i) => p(-3, 9, i - 1, b));
    if (plants) [-1, 0, 1].forEach((z) => p(-3, 10, z, POT)); else if (three[2] === TABLE) p(-3, 10, 1, POT);
    p(-2, 9, -3, end);
    p(2, 9, -3, SEAT);
    p(-2, 12, 0, LAMP);
  };
  function tower(i, name, notes, fill) {
    const y = FLOORS[i], upper = y + 8, top = y + 24, [x, z] = TOWERS[i];
    return {
      name, notes, at: [TREE[0] + x, TREE[1], TREE[2] + z],
      build: [
        { op: 'tower', center: [0, y, 0], radius: 5.6, height: 4, eave: 2, roof_to: 5, base: COB },
        { op: 'tower', center: [0, upper, 0], radius: 4.4, height: 4, deck: 1.4, eave: 1.6, roof_to: 1, steep: true },
        box([-1, 5, -1], [1, top + 13, 1], LOG),
        some(LOG, ...range(6, 14).flatMap((h) => [[2, h, 0], [-2, h, 0], [0, h, 2], [0, h, -2]])),
        { op: 'spiral', center: [0, 13, 0], radius: 3.6, width: 2, height: y - 12, end: 90, block: STRIP, rail: FENCE },
        { op: 'spiral', center: [0, y + 1, 0], radius: 3.6, width: 2, height: 8, end: 90, block: STRIP },
        { op: 'canopy', center: [0, top, 0], radius: 8, height: 20 },
        ...towerDoors(i),
        ...place(y, fill),
      ],
    };
  }

  // ---- Rooms in the giant tree ----
  const room = (name, notes, y, from, to, height, axis, more, doors, fill) => ({
    name, notes, at: TREE,
    build: [{ op: 'room', from: [from[0], y, from[1]], to: [to[0], y, to[1]], height, axis, brace: [0, 0, 0], ...more }, ...doors, ...place(y, fill)],
  });

  const rooms = [
    room('Entrance hall and kitchen', 'The lowest room, where the long bridge arrives. The kitchen runs along the back wall and the dining table sits by the window.', 30, [-13, -5], [1, 6], 5, 'x', { base: COB, roof: MOSSY },
      [roomDoor(3), { op: 'bridge', from: [-15, 30, 2], to: [-11, 30, -3], width: 3, block: PLANK }], (p) => {
        [[-11, FURN], [-10, FURN], [-9, 'basin'], [-8, CRAFT], [-7, BARREL], [-6, BARREL], [-4, CHEST], [-3, CHEST], [-2, CHEST]].forEach(([x, b]) => p(x, 1, -4, b));
        p(-6, 2, -4, POT);
        [-10, -9, -8].forEach((x) => { p(x, 1, 4, TABLE); p(x, 1, 5, SEAT); });
        p(-9, 2, 4, POT); p(-11, 1, 4, SEAT);
        range(-11, -5).forEach((x) => [0, 1].forEach((z) => p(x, 1, z, RUG)));
        [-9, -5].forEach((x) => { range(-4, 5).forEach((z) => p(x, 5, z, LOG)); p(x, 4, -2, LAMP); p(x, 4, 3, LAMP); });
      }),
    room('Workshop', 'Smelting, crafting and repairs. Furnaces are stacked on the window side, with storage and the anvil along the far wall.', 39, [-1, -3], [12, 9], 5, 'z', {},
      [roomDoor(1), roomDoor(2)], (p) => {
        [-2, -1, 0, 1].forEach((z) => { p(11, 1, z, FURN); p(11, 2, z, z < 0 ? FURN : CHEST); });
        [[0, CRAFT], [1, CHEST], [2, CHEST], [3, BARREL], [4, BARREL], [6, 'anvil'], [7, CRAFT]].forEach(([x, b]) => p(x, 1, 8, b));
        p(3, 2, 8, BARREL); p(4, 2, 8, BARREL);
        [5, 6, 7].forEach((z) => p(0, 1, z, CHEST));
        [6, 7, 8].forEach((x) => p(x, 1, 3, TABLE));
        p(6, 2, 3, POT); p(7, 2, 3, LAMP);
        range(5, 8).forEach((x) => [5, 6].forEach((z) => p(x, 1, z, RUG)));
        range(4, 11).forEach((x) => p(x, 5, 1, LOG)); range(0, 11).forEach((x) => p(x, 5, 6, LOG));
        p(7, 4, 1, LAMP); p(3, 4, 6, LAMP); p(8, 4, 6, LAMP);
      }),
    room('Enchanting library', 'The rune table sits in a horseshoe of bookshelves with a one block gap. A small desk and reading corner are by the stairs.', 49, [-10, -9], [3, 3], 5, 'z', { roof: MOSSY },
      [roomDoor(0)], (p) => {
        range(-3, 1).forEach((z) => [-8, -4].forEach((x) => [1, 2].forEach((y) => p(x, y, z, SHELF))));
        [-7, -6, -5].forEach((x) => [1, 2].forEach((y) => p(x, y, 1, SHELF)));
        p(-6, 1, -1, 'rune_table');
        p(0, 1, -8, TABLE); p(1, 1, -8, TABLE); p(1, 2, -8, POT); p(0, 1, -7, SEAT);
        [1, 2, 3].forEach((y) => [-8, -7].forEach((z) => p(2, y, z, SHELF)));
        p(-1, 1, -8, CHEST);
        range(-4, -1).forEach((x) => [-6, -5].forEach((z) => p(x, 1, z, RUG)));
        range(-9, 2).forEach((x) => p(x, 5, -5, LOG)); range(-9, -4).forEach((x) => p(x, 5, -1, LOG));
        p(-6, 4, -5, LAMP); p(0, 4, -5, LAMP); p(-6, 4, -1, LAMP);
      }),
    room('Bedroom', 'The top room, with the best view. Two beds face the windows, with a chest between them.', 58, [-3, -6], [10, 5], 4, 'x', {},
      [], (p) => {
        [-4, -1].forEach((z) => { p(9, 1, z, 'pillow'); p(8, 1, z, 'bed'); });
        p(9, 1, -3, CHEST); p(9, 1, -2, TABLE); p(9, 2, -2, LAMP);
        [4, 5, 6].forEach((x) => { p(x, 1, -5, BARREL); p(x, 2, -5, x === 5 ? POT : BARREL); });
        p(2, 1, -5, CHEST); p(1, 1, -5, CHEST);
        [5, 6, 7].forEach((x) => range(-3, 0).forEach((z) => p(x, 1, z, RUG)));
        p(9, 1, 1, TABLE); p(9, 2, 1, POT); p(9, 1, 2, SEAT); p(9, 1, 4, SHELF); p(9, 2, 4, SHELF); p(8, 1, 4, SHELF);
        range(4, 9).forEach((x) => p(x, 4, 0, LOG)); p(6, 3, 0, LAMP);
      }),
  ];

  const towers = [
    tower(0, 'Brewing tower', 'Back left. Potions downstairs, with a water basin and an ingredient chest. A small lookout with books is upstairs.', (p) => {
      p(-4, 1, -1, 'basin'); p(-4, 1, 0, TABLE); p(-4, 2, 0, 'potion_stand'); p(-4, 1, 1, TABLE); p(-4, 2, 1, 'potion_stand'); p(-4, 1, 2, CHEST); p(-3, 1, 3, BARREL); p(-3, 4, 1, LAMP);
      upstairs(p, [SHELF, SHELF, TABLE], CHEST);
    }),
    tower(1, 'Farm tower', 'Back right. Hay, barrels and food supplies, with a little plant room upstairs.', (p) => {
      p(4, 1, -1, 'hay'); p(4, 2, -1, 'hay'); p(4, 1, 0, 'hay'); p(4, 1, 1, BARREL); p(4, 2, 1, POT); p(4, 1, 2, CHEST); p(3, 1, 3, BARREL); p(3, 2, 3, POT); p(3, 4, 1, LAMP);
      upstairs(p, [TABLE, TABLE, TABLE], BARREL, true);
    }),
    tower(2, 'Guest tower', 'Front right. Crafting and storage downstairs, and a bed for a friend upstairs.', (p) => {
      p(4, 1, -1, CRAFT); p(4, 1, 0, FURN); p(4, 1, 1, CHEST); p(4, 1, 2, CHEST); p(3, 1, 3, BARREL); p(3, 2, 3, POT); p(3, 4, 1, LAMP);
      upstairs(p, ['pillow', 'bed', CHEST], TABLE);
    }),
    tower(3, 'Gear tower', 'Closest to the mound, so it is set up for grabbing gear and going.', (p) => {
      p(-4, 1, -1, 'anvil'); p(-4, 1, 0, CHEST); p(-4, 1, 1, CHEST); p(-4, 1, 2, BARREL); p(-4, 2, 2, BARREL); p(-3, 1, 3, CRAFT); p(-3, 4, 1, LAMP);
      upstairs(p, [BARREL, BARREL, CHEST], BARREL);
    }),
  ];

  // ---- The trunk: hollow, with water behind glass in the middle and stairs around it ----
  const tree = {
    name: 'Giant tree', at: TREE,
    notes: 'A hollow trunk with a water column behind glass and stairs winding around it, plus outside stairs up to the entrance hall.',
    build: [
      box([-3, 5, -3], [3, 76, 3], LOG), box([-2, 77, -2], [2, 86, 2], LOG), box([-1, 87, -1], [1, 94, 1], LOG),
      ...[[-3, -3], [3, -3], [-3, 3], [3, 3]].map(([x, z]) => box([x, -1, z], [x, 4, z], LOG)),
      box([-2, -1, -2], [2, 61, 2], AIR), box([-1, -1, -1], [1, 61, 1], 'glass'), box([0, -1, 0], [0, 61, 0], 'water'),
      { op: 'repeat', times: 4, step: [0, 16, 0], build: [
        { op: 'line', from: [-2, 0, -2], to: [1, 3, -2], block: STRIP }, { op: 'line', from: [2, 4, -2], to: [2, 7, 1], block: STRIP },
        { op: 'line', from: [2, 8, 2], to: [-1, 11, 2], block: STRIP }, { op: 'line', from: [-2, 12, 2], to: [-2, 15, -1], block: STRIP },
        some(LAMP, [-1, 3, 2], [1, 11, -2]),
      ] },
      { op: 'roots', center: [0, 12, 0], radius: 4, reach: 4, height: 8 },
      ...[12, 30, 39, 49, 58].flatMap((y) => [[3, 0], [-3, 0], [0, 3], [0, -3]].map(([x, z]) => box([x, y + 1, z], y === 12 ? [x * 2.67, y + 3, z * 2.67].map(Math.round) : [x, y + 3, z], AIR))),
      { op: 'spiral', center: [0, 13, 0], radius: 7.1, width: 2, height: 18, end: 90, block: STRIP, rail: FENCE },
      ...range(0, 8).map((i) => {
        const a = i * 2.4, y = 68 + i * 1.6, at = (r, up) => [Math.cos(a) * r, y + up, Math.sin(a) * r].map(Math.round);
        return { op: 'line', from: at(3, 0.6), to: at(9, 1.8), block: LOG };
      }),
      { op: 'canopy', center: [0, 70, 0], radius: 18, height: 28 },
    ],
  };

  const longBridge = {
    name: 'Long bridge', notes: 'About 40 blocks from the mound to the front door, held up by two tall spruces on the way.', at: TREE,
    build: [
      { op: 'bridge', from: [-41, 25, 31], to: [-14, 30, 1], width: 3, block: DECK, edge: LOG, rail: FENCE, sag: 3, lamps: 6 },
      { op: 'tree', at: [-26, 8, 22], kind: 'giant_mast', height: 35 }, { op: 'line', from: [-26, 23, 22], to: [-31, 23, 17], block: LOG },
      { op: 'tree', at: [-25, 8, 5], kind: 'giant_mast', height: 37 }, { op: 'line', from: [-25, 25, 5], to: [-20, 25, 10], block: LOG },
    ],
  };
  const ropeBridges = {
    name: 'Rope bridges', notes: 'Eight small bridges: one from each tower to the tree, and a ring joining the towers.', at: TREE,
    build: [
      ...LINKS.map(([t, r, y, sag]) => { const dir = toward([0, 0], TOWERS[t]); return rope(spot([0, 0], dir, r, y), spot(TOWERS[t], dir, -7, FLOORS[t]), sag); }),
      ...HOPS.map(([a, b, sag]) => { const dir = toward(TOWERS[a], TOWERS[b]); return rope(spot(TOWERS[a], dir, 7, FLOORS[a]), spot(TOWERS[b], dir, -7, FLOORS[b]), sag); }),
    ],
  };
  const gate = {
    name: 'Mound gate', notes: 'Slate posts, thick spruce legs and a pointed roof where the long bridge starts.', at: MOUND,
    build: [
      ...[-4, 4].flatMap((x) => [box([x - 1, 20, -13], [x + 1, 27, -11], BRICK), box([x, 28, -13], [x, 31, -11], LOG), box([x, 32, -12], [x, 34, -12], LOG), some(COB, [x, 27, -10]), some(LAMP, [x, 28, -10])]),
      box([-6, 34, -12], [6, 34, -12], LOG), box([-3, 33, -12], [3, 33, -12], STRIP),
      some('chain', [-2, 32, -12], [2, 32, -12]), some(LAMP, [-2, 31, -12], [2, 31, -12]),
      { op: 'roof', from: [-8, 34, -14], to: [8, 34, -10], block: TILE, axis: 'z', overhang: 0 },
      ...[-14, -10].flatMap((z) => [{ op: 'line', from: [-8, 34, z], to: [0, 42, z], block: LOG }, { op: 'line', from: [8, 34, z], to: [0, 42, z], block: LOG }]),
      box([0, 42, -14], [0, 42, -10], BRICK),
    ],
  };

  // ---- Below ground ----
  const grid = [-12, -6, 0, 6, 12];
  const deepBase = {
    name: 'Deep base', notes: 'The big room under the mound, 27 blocks below the round window. One whole wall is chests.', at: MOUND,
    build: [
      box([-16, -2, -13], [16, 5, 13], BRICK), box([-15, -1, -12], [15, 4, 12], AIR),
      box([-15, -2, -12], [15, -2, 12], PLANK),
      { op: 'cylinder', center: [0, -2, 0], radius: 8.2, block: TILE, hollow: true }, { op: 'cylinder', center: [0, -2, 0], radius: 4.1, block: TILE },
      { op: 'cylinder', center: [0, -2, 0], radius: 3, block: STRIP }, { op: 'cylinder', center: [0, -2, 0], radius: 1.2, block: 'moss' },
      box([-15, 5, -12], [15, 5, 12], PLANK), ...grid.map((x) => box([x, 5, -12], [x, 5, 12], LOG)), ...grid.map((z) => box([-15, 5, z], [15, 5, z], LOG)),
      box([-15, -1, -8], [-15, 1, 8], STRIP), box([-6, -1, -12], [6, 0, -12], COB), box([-8, -1, 12], [-2, 1, 12], TILE),
      ...[[-12, -9], [-12, 9], [12, 9]].flatMap(([x, z]) => [box([x, -1, z], [x, 4, z], LOG), some(LAMP, [x * 0.92, 4, z].map(Math.round))]),
      some('chain', ...[-9, 9].flatMap((x) => [-9, 0, 9].map((z) => [x, 4, z]))), some(LAMP, ...[-9, 9].flatMap((x) => [-9, 0, 9].map((z) => [x, 3, z]))),
      { op: 'cylinder', center: [0, 5, 0], radius: 7.6, height: 20, block: STONE, hollow: true }, { op: 'cylinder', center: [0, 5, 0], radius: 6.5, height: 21, block: AIR },
      { op: 'spiral', center: [0, -1, 0], radius: 6.6, width: 2, height: 27, end: 90, block: STRIP },
      { op: 'cylinder', center: [0, 25, 0], radius: 5.1, block: BRICK }, { op: 'cylinder', center: [0, 25, 0], radius: 4.1, block: 'glass' },
      some(LAMP, ...range(0, 7).flatMap((i) => [8, 14, 20].filter((y) => (i + y / 2) % 2).map((y) => [Math.round(Math.cos(i * 0.785 + 0.2) * 6.4), y, Math.round(Math.sin(i * 0.785 + 0.2) * 6.4)]))),
      box([-1, 25, -13], [1, 25, -8], [COB, STRIP]),
      ...place(-2, (p) => {
        range(-8, 8).forEach((z) => [1, 2, 3].forEach((y) => p(-14, y, z, CHEST)));
        range(-6, 6, 2).forEach((x) => { p(x, 1, -11, FURN); p(x, 2, -11, CHEST); });
        [-7, -6, -5, -4].forEach((x) => p(x, 1, 11, x % 2 ? CRAFT : BARREL)); p(-3, 1, 11, 'anvil');
        p(10, 1, 5, TABLE); p(11, 1, 5, TABLE); p(10, 2, 5, POT);
        range(9, 12).forEach((x) => range(4, 7).forEach((z) => p(x, 1, z, RUG)));
        [10, 11].forEach((x) => { p(x, 1, 8, SEAT); p(x, 1, 3, SEAT); });
        [[-7, -7], [-7, 7], [7, 7]].forEach(([x, z]) => { p(x, 1, z, BARREL); p(x, 2, z, POT); });
      }),
    ],
  };
  const mineRoom = {
    name: 'Mine room', notes: 'The bottom of the giant tree, where the tunnel comes out. Smelt, empty your bags, then take the stairs or the water column up.', at: TREE,
    build: [
      box([-12, -2, -8], [12, 5, 8], STONE), box([-11, -1, -7], [11, 4, 7], AIR), box([-11, -2, -7], [11, -2, 7], BRICK),
      ...[-10, -5, 5, 10].flatMap((x) => [box([x, 4, -6], [x, 4, 6], LOG), ...[-6, 6].filter((z) => !(x === -5 && z === 6)).flatMap((z) => [box([x, -1, z], [x, 4, z], LOG), some(LAMP, [x, 3, Math.round(z * 0.8)])])]),
      ...place(-2, (p) => {
        [-9, -8, -7, -6].forEach((x) => [1, 2].forEach((y) => p(x, y, -7, FURN)));
        range(2, 9).forEach((x) => [1, 2].forEach((y) => p(x, y, -7, CHEST)));
        range(-4, 4).forEach((z) => { p(11, 1, z, BARREL); if (z % 2 === 0) p(11, 2, z, BARREL); });
        p(-4, 1, -7, CRAFT); p(-2, 1, -7, 'anvil'); p(8, 1, 3, TABLE); p(8, 2, 3, LAMP); p(7, 1, 3, SEAT);
      }),
    ],
  };
  const tunnel = {
    name: 'Tunnel', notes: 'A straight run from the deep base to the mine room, with log arches and lanterns.', at: TREE,
    build: [{ op: 'tunnel', from: [-30, -2, 30], to: [-5, -2, 5], width: 5, height: 5, wall: ['stone', COB], floor: [BRICK, STRIP], ceiling: [PLANK, STRIP], arch: LOG }],
  };

  // ---- Around the tree ----
  const paths = {
    name: 'Paths', notes: 'Steps down from the mound, the farm street, and trails to the portal, the tree and the dock.', at: PLAN,
    build: [
      ...[[[85, 122], [90, 123], [157, 123]], [[85, 122], [84, 138], [78, 152], [64, 152], [64, 150]], [[105, 122], [105, 104], [103, 72]], [[94, 66], [72, 68], [55, 60]]]
        .map((line) => ({ op: 'path', points: line.map(([x, z]) => [x, 0, z]), width: 3, block: ['path', 'path', 'path', 'path', COB] })),
      { op: 'bridge', from: [70, 25, 112], to: [85, 12, 122], width: 3, block: STRIP, edge: BRICK },
      ...[[95, 121], [107, 121], [128, 121], [139, 121], [107, 110]].map(([x, z]) => [some(LOG, [x, 13, z]), some(FENCE, [x, 14, z]), some(LAMP, [x, 15, z])]).flat(),
    ],
  };
  function field(x, z, crop) {
    return [
      { op: 'walls', from: [x, 12, z], to: [x + 10, 12, z + 10], block: LOG }, { op: 'walls', from: [x, 13, z], to: [x + 10, 13, z + 10], block: FENCE, corners: LOG },
      box([x + 1, 12, z + 1], [x + 9, 12, z + 9], 'soil'), box([x + 1, 13, z + 1], [x + 9, 13, z + 9], crop),
      some('water', [x + 5, 12, z + 5]), some(AIR, [x + 5, 13, z + 5]), some('gate', [x + 5, 13, z]),
      some(LAMP, [x, 14, z], [x + 10, 14, z], [x, 14, z + 10], [x + 10, 14, z + 10]),
    ];
  }
  const crops = { name: 'Crop fields', notes: 'Wheat, carrots, and a pumpkin and melon patch. Each is 9 by 9 with water in the middle, which keeps the soil wet.', at: FARM,
    build: [...field(58, 113, 'wheat'), ...field(70, 113, 'carrots'), ...field(97, 113, ['carrots', 'carrots', 'carrots', 'pumpkin', 'melon', AIR])] };

  const sails = [];
  for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) for (let k = 2; k < 9; k++) for (const w of [1, 2]) {
    const [x, y] = a * b > 0 ? [a * (k + w - 1), b * (k - w)] : [a * (k - w), b * (k + w - 1)];
    if (Math.abs(x) < 10 && Math.abs(y) < 10 && k >= w && Math.abs(x) !== Math.abs(y)) sails.push([65 + x, 24 + y, 105]);
  }
  const windmill = { name: 'Windmill', notes: 'Slate at the bottom, spruce above, and big wool sails facing the fields. Grain is stored inside.', at: FARM,
    build: [
      { op: 'cylinder', center: [65, 12, 100], radius: 4, block: PLANK },
      { op: 'cylinder', center: [65, 13, 100], radius: 4.2, height: 3, block: STONE, hollow: true }, { op: 'cylinder', center: [65, 16, 100], radius: 3.6, height: 5, block: PLANK, hollow: true }, { op: 'cylinder', center: [65, 21, 100], radius: 3.2, height: 6, block: PLANK, hollow: true },
      { op: 'cylinder', center: [65, 16, 100], radius: 2.6, block: PLANK }, { op: 'cylinder', center: [65, 21, 100], radius: 2.2, block: PLANK },
      some('glass', [61, 18, 100], [69, 18, 100], [62, 23, 100], [68, 23, 100]),
      ...range(0, 5).map((q) => ({ op: 'cylinder', center: [65, 27 + q, 100], radius: 4.4 - q * 0.85, block: q ? TILE : BRICK })),
      box([64, 13, 103], [66, 15, 105], AIR), box([64, 12, 104], [66, 12, 112], 'path'),
      some(BARREL, [63, 13, 98], [67, 13, 98]), some(CHEST, [65, 13, 97]), some('hay', [63, 13, 100]), some(LAMP, [65, 15, 98], [63, 15, 105]),
      some(LOG, [65, 24, 104], [65, 24, 105]),
      ...[[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => ({ op: 'line', from: [65 + a, 24 + b, 105], to: [65 + a * 8, 24 + b * 8, 105], block: LOG })),
      { op: 'blocks', points: sails, block: 'white_cloth' },
    ] };
  const stables = { name: 'Stables', notes: 'Four stalls with hay, water and gates under a long slate roof.', at: FARM,
    build: [
      { op: 'room', from: [76, 12, 94], to: [93, 12, 104], height: 5, axis: 'x', base: COB, roof: MOSSY },
      ...[[77, 80], [82, 85], [87, 90], [92, 92]].map(([a, b]) => box([a, 13, 104], [b, 16, 104], AIR)),
      box([77, 12, 95], [92, 12, 98], [PLANK, PLANK, 'hay']), box([77, 12, 99], [92, 12, 103], [PLANK, PLANK, COB]),
      box([77, 13, 99], [92, 13, 99], FENCE), ...[80, 84, 88].flatMap((x) => [box([x, 13, 95], [x, 13, 98], FENCE), box([x, 13, 99], [x, 17, 99], LOG)]),
      ...[78, 82, 86, 90].flatMap((x) => [some('gate', [x, 13, 99]), some('horse', [x, 13, 97]), some('hay', [x - 1, 13, 95]), some('basin', [x + 1, 13, 95])]),
      box([77, 17, 101], [92, 17, 101], LOG), some(LAMP, [79, 16, 101], [84, 16, 101], [89, 16, 101]),
      some(CHEST, [92, 13, 101], [92, 13, 102]), some(BARREL, [92, 13, 103]), some('hay', [77, 13, 102], [77, 13, 103], [77, 14, 103]),
    ] };
  const pen = (x1, z1, x2, z2, g) => [box([x1, 13, z1], [x2, 13, z2], AIR), { op: 'walls', from: [x1, 13, z1], to: [x2, 13, z2], block: FENCE, corners: LOG }, some('gate', [g, 13, z1]), some(LAMP, [x1, 14, z1], [x2, 14, z1], [x1, 14, z2], [x2, 14, z2])];
  const pens = { name: 'Animal pens', notes: 'A horse paddock, sheep on one side, and cows and chickens on the other.', at: FARM,
    build: [
      ...pen(82, 113, 95, 123, 88), some('horse', [85, 13, 117], [91, 13, 120], [90, 13, 115]), some('hay', [83, 13, 122], [84, 13, 122], [83, 14, 122]), some('basin', [94, 13, 122]),
      ...pen(109, 113, 123, 123, 112), box([116, 13, 114], [116, 13, 122], FENCE), some('gate', [120, 13, 113]),
      some('sheep', [111, 13, 116], [113, 13, 119], [111, 13, 121], [114, 13, 115]), some('cow', [119, 13, 117], [121, 13, 120]), some('chicken', [118, 13, 121], [120, 13, 115], [122, 13, 116]),
      some('hay', [122, 13, 122]), some('basin', [110, 13, 122]),
    ] };
  const market = { name: 'Well and market', notes: 'A small stone square with a covered well, a striped stall and three beehives.', at: FARM,
    build: [
      { op: 'cylinder', center: [101, 12, 101], radius: 5, block: [BRICK, BRICK, COB, 'moss'] }, box([100, 12, 106], [102, 12, 108], 'path'),
      box([100, 13, 100], [102, 13, 102], COB), some('water', [101, 13, 101]),
      some(FENCE, ...[[100, 100], [102, 100], [100, 102], [102, 102]].flatMap(([x, z]) => [[x, 14, z], [x, 15, z]])),
      box([100, 16, 100], [102, 16, 102], TILE), some(LOG, [101, 16, 101]), some('slate_slab', [101, 17, 101]), some(LAMP, [101, 15, 101]),
      ...[96, 100].flatMap((x) => [93, 96].map((z) => box([x, 13, z], [x, 15, z], FENCE))),
      ...range(95, 101).map((x) => [box([x, 17, 92], [x, 17, 95], x % 2 ? 'red_cloth' : 'white_cloth'), box([x, 16, 96], [x, 16, 97], x % 2 ? 'red_cloth' : 'white_cloth')]).flat(),
      some(BARREL, [97, 13, 96], [98, 13, 96], [99, 13, 96]), some('pumpkin', [97, 14, 96]), some(POT, [98, 14, 96]), some('melon', [99, 14, 96]), some(CHEST, [98, 13, 93]), some(LAMP, [97, 16, 94]),
      some(LOG, [103, 13, 94], [105, 13, 94], [107, 13, 94]), some('beehive', [103, 14, 94], [105, 14, 94], [107, 14, 94]),
      some('red_flower', [102, 13, 94], [104, 13, 94], [106, 13, 94], [104, 13, 96]), some('white_flower', [103, 13, 95], [105, 13, 95], [107, 13, 95], [106, 13, 96]),
    ] };
  const portal = { name: 'Portal cabin', notes: 'Walk under a lantern arch and in through a wide open front. The portal stands at the back, with storage on the left and crafting on the right.', at: PORTAL,
    build: [
      { op: 'room', from: [109, 17, 92], to: [121, 17, 103], height: 5, axis: 'z', base: COB },
      box([110, 17, 93], [120, 17, 102], [PLANK, PLANK, PLANK, PLANK, COB]), box([114, 17, 93], [116, 17, 102], BRICK),
      box([112, 18, 93], [118, 18, 96], BRICK), box([113, 18, 97], [117, 18, 97], 'slate_slab'),
      ...[112, 118].map((x) => box([x, 18, 94], [x, 24, 94], [TILE, TILE, COB])), box([112, 25, 94], [118, 25, 94], TILE), box([114, 26, 94], [116, 26, 94], BRICK),
      box([113, 19, 94], [117, 24, 94], 'night_stone'), box([114, 20, 94], [116, 23, 94], 'portal'), some(LAMP, [112, 19, 96], [118, 19, 96]),
      some(CHEST, [110, 18, 96], [110, 18, 97]), some(BARREL, [110, 18, 99], [110, 18, 100]), some(POT, [110, 19, 100]), some('basin', [120, 18, 96]), some(CRAFT, [120, 18, 97]), some('anvil', [120, 18, 99]), some(FURN, [120, 18, 100]),
      ...[98, 101].flatMap((z) => [box([110, 23, z], [120, 23, z], LOG), some(LAMP, [112, 22, z], [118, 22, z])]),
      box([113, 18, 103], [117, 21, 103], AIR), some(LOG, [113, 21, 103], [117, 21, 103]),
      box([112, 17, 104], [118, 17, 108], BRICK), box([114, 17, 104], [116, 17, 108], [COB, STRIP]),
      ...[111, 119].flatMap((x) => [box([x, 18, 107], [x, 19, 107], BRICK), box([x, 20, 107], [x, 23, 107], LOG), some(LAMP, [x, 19, 106])]),
      box([109, 24, 107], [121, 24, 107], LOG), some('chain', [112, 23, 107], [118, 23, 107]), some(LAMP, [112, 22, 107], [118, 22, 107]),
      ...range(0, 5).flatMap((d) => [109 + d, 121 - d].map((x) => box([x, 25 + (d >> 1), 106], [x, 25 + (d >> 1), 108], TILE))), box([115, 27, 106], [115, 27, 108], TILE), some('slate_slab', [115, 28, 107]),
    ] };
  const dock = { name: 'River dock', notes: 'A fishing dock with a small shelter, joined to the giant tree by a path.', at: PLAN,
    build: [
      box([46, 7, 59], [55, 7, 61], DECK), box([46, 8, 59], [55, 11, 61], AIR), box([39, 7, 57], [45, 7, 63], DECK), box([39, 8, 57], [45, 12, 63], AIR),
      ...[39, 45].flatMap((x) => [57, 63].map((z) => box([x, 2, z], [x, 10, z], LOG))), some(LOG, [51, 8, 58], [51, 8, 62]), some(FENCE, [51, 9, 58], [51, 9, 62]), some(LAMP, [51, 10, 58], [51, 10, 62]),
      { op: 'roof', from: [38, 11, 56], to: [46, 11, 64], block: TILE, style: 'pyramid', overhang: 0 }, some('chain', [42, 11, 60], [42, 12, 60], [42, 13, 60], [42, 14, 60]), some(LAMP, [42, 10, 60]),
      some(BARREL, [40, 8, 58]), some(CHEST, [41, 8, 58]), some(SEAT, [40, 8, 62], [42, 8, 62]),
    ] };

  // ---- The tour. The camera spots come from the plan's grid. ----
  const plan = ([x, y, z]) => [x - 94, y - 13, z - 83], farm = ([x, y, z]) => [x - 61, y - 15, z - 69], cabin = ([x, y, z]) => [x - 145, y - 10, z - 42];
  const stop = (part, title, text, from, look, more) => ({ part, title, text, seconds: 5, from, look, ...more });
  const inside = (part, title, text, origin, from, look) => stop(part, title, text, plan(origin.map((v, k) => v + from[k] + (k === 1 ? 0 : 0.5))), plan(origin.map((v, k) => v + look[k] + (k === 1 ? 2 : 0.5))));
  const inTree = (y) => [101, y, 63], inTower = (i) => [101 + TOWERS[i][0], FLOORS[i], 63 + TOWERS[i][1]];
  const tour = [
    { title: 'Spruce treehouse', text: 'A giant hollow spruce on the river bend, with a mound, a farm and a base underground.', seconds: 6, from: plan([86, 66, 150]), look: plan([98, 36, 63]) },
    { title: 'The farmstead', text: 'A small village street beside the mound.', seconds: 5, from: farm([93, 40, 127]), look: farm([90, 14, 103]) },
    { part: 'Crop fields', title: 'Crop fields', text: 'Wheat, carrots, pumpkins and melons.', seconds: 4 },
    { part: 'Windmill', title: 'Windmill', text: 'Wool sails and grain storage.', seconds: 4 },
    stop('Stables', 'Stables', 'Four stalls, with the paddock across the street.', farm([83.5, 16.9, 110]), farm([83.5, 16.2, 96])),
    { part: 'Animal pens', title: 'Animal pens', text: 'Horses, sheep, cows and chickens.', seconds: 4 },
    { part: 'Well and market', title: 'Well and market', text: 'Plus three beehives at the back.', seconds: 4 },
    { title: 'Portal cabin', text: 'Built around the portal, with a wide open front.', seconds: 5, from: cabin([115, 18, 114]), look: cabin([115, 19, 100]) },
    stop('Portal cabin', 'Inside the portal cabin', 'Gear on the left, crafting on the right.', cabin([115.5, 17.6, 102]), cabin([115.5, 17.8, 94])),
    { title: 'River dock', text: 'A fishing spot, with a path to the giant tree.', seconds: 5, from: plan([30, 17, 76]), look: plan([44, 9, 59]) },
    { part: 'Mound gate', title: 'The mound', text: 'The bridge gate faces the giant tree.', seconds: 4 },
    stop('Long bridge', 'The long bridge', 'About 40 blocks, climbing up to the front door.', plan([68.6, 27.2, 85.5]), plan([96, 40, 65])),
    inside('Entrance hall and kitchen', 'Entrance hall and kitchen', 'The long bridge leads straight in here.', inTree(30), [-4.4, 3.3, 4.4], [-12, 0, -3]),
    inside('Workshop', 'Workshop', 'Furnaces, crafting and an anvil.', inTree(39), [4.4, 3.4, -1.4], [8, 0, 8]),
    inside('Enchanting library', 'Enchanting library', 'Bookshelves around the rune table.', inTree(49), [-5.4, 3.3, -7.4], [-6, -1, 2]),
    inside('Bedroom', 'Bedroom', 'Two beds at the very top.', inTree(58), [4.4, 3.2, 4.3], [9, 0, -4]),
    inside('Brewing tower', 'Brewing tower', 'Potion stands and a water basin.', inTower(0), [1.2, 3.2, 4.4], [-5, -0.5, 0]),
    inside('Farm tower', 'Farm tower', 'Hay, barrels and plants.', inTower(1), [-1.2, 3.2, 4.4], [5, -0.5, 0]),
    inside('Guest tower', 'Guest tower', 'Crafting and storage, with a bed upstairs.', inTower(2), [-1.2, 3.2, 4.4], [5, -0.5, 0]),
    inside('Gear tower', 'Gear tower', 'Anvil, chests and barrels, close to the mound.', inTower(3), [1.2, 3.2, 4.4], [-5, -0.5, 0]),
    inside('Deep base', 'Deep base', 'A wall of chests, furnaces and a seating corner.', [60, -2, 104], [13, 4.7, -1.5], [-14, -1, 0]),
    stop('Tunnel', 'The tunnel', 'A straight run underground to the giant tree.', plan([75.1, 1.1, 89.4]), plan([101, 0.4, 63.5])),
    inside('Mine room', 'Mine room', 'Furnaces and storage under the tree.', [101, -2, 63], [-8.2, 4, 4.6], [7, -0.5, -5]),
    { title: 'Night falls', text: 'Every lantern lit.', seconds: 8, from: plan([150, 60, 112]), look: plan([99, 42, 66]), night: true },
  ];

  BS.examples.push({
    key: 'spruce-treehouse',
    name: 'Spruce treehouse',
    summary: 'A hollow giant spruce on a river bend. Four handmade rooms, four towers joined by rope bridges, a long bridge to a mound with a base inside it, a tunnel, a farm, a portal cabin and a dock. Dark wood stands for spruce, and slate for deepslate.',
    tags: ['treehouse', 'spruce', 'base', 'farm'],
    world: { size: [188, 92, 166], terrain: 'riverside', seed: 1, trees: 0.5 },
    parts: [paths, deepBase, gate, longBridge, ropeBridges, ...rooms, ...towers, mineRoom, tree, tunnel, crops, windmill, stables, pens, market, portal, dock],
    tour,
  });
})();
