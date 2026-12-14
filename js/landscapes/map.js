// Your own world, drawn from a small map. An AI writes the map after looking at a screenshot, see js/worlds.js.
//   step     blocks between two points of the map
//   heights  rows of numbers, far side first. Each is the first free y there, so 0 is level with the middle of other worlds
//   sea      the first free y above the water, or null. Lower land is under water
//   ground   rows of letters, one for each height. woods: rows of digits, 0 for no trees up to 9 for thick forest
//   kinds    the trees to mix
(function () {
  'use strict';
  const { clamp, noise, terrains } = BS;
  const LETTERS = { g: 'grass', m: 'moss', f: 'forest_floor', s: 'sand', n: 'snow', r: 'stone', b: 'night_stone', v: 'gravel', d: 'dirt', p: 'path', i: 'ice', e: 'red_sand', t: 'red_rock', k: 'black_rock', l: 'lava', w: 'water' };
  const ROCKS = ['night_stone', 'red_rock', 'black_rock', 'ice', 'lava']; // these also cover cliffs
  const LOW = -18, HIGH = 70, FEWEST = 3, MOST = 33, WIDEST = 256;
  // What other games call their trees.
  const TREES = { oak: 'round', birch: 'round', dark_oak: 'round', coconut: 'palm', maple: 'autumn', apple: 'round', jungle: 'giant_mast', cherry_blossom: 'cherry', fir: 'spruce', mega_spruce: 'giant_spruce', redwood: 'giant_spruce' };
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  // Rows often come back one number short, so they are evened out to the most common length instead of being refused.
  function even(rows, wide, high) {
    const fit = (list, n) => Array.from({ length: n }, (_, i) => list[Math.min(i, list.length - 1)]);
    return fit(rows.map((row) => fit(row, wide)), high);
  }
  function usual(rows) {
    const count = new Map();
    rows.forEach((r) => count.set(r.length, (count.get(r.length) || 0) + 1));
    return [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  }

  // Turns a row of letters or digits into a list of single characters, whether it came as text or as a list.
  function characters(row) {
    const text = Array.isArray(row) ? row.slice(0, MOST).map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c).slice(0, 1) : '')).join('') : typeof row === 'string' ? row.slice(0, 200) : '';
    return [...text.replace(/[\s,]/g, '').toLowerCase()];
  }

  // Returns a clean copy of the map, or undefined after calling fail(where, message).
  function read(raw, fail, note) {
    if (!isObject(raw)) return fail('world.map', 'needs an object with "heights", "ground" and "woods".');
    const size = `${FEWEST} to ${MOST}`, given = raw.heights;
    if (!Array.isArray(given) || given.length < FEWEST || given.length > MOST) return fail('world.map.heights', `needs a list of ${size} rows.`);
    const rows = given.map((row) => (typeof row === 'string' ? row.slice(0, 600).split(/[\s,]+/).filter(Boolean).map(Number) : row));
    const bad = rows.findIndex((r) => !Array.isArray(r) || r.length < FEWEST || r.length > MOST || !r.every(Number.isFinite));
    if (bad >= 0) return fail(`world.map.heights[${bad}]`, `needs a list of ${size} numbers.`);
    const wide = usual(rows), high = rows.length, at = (v) => clamp(Math.round(v * 2) / 2, LOW, HIGH);
    if (rows.some((r) => r.length !== wide)) note('Some rows of the map were not the same length, so they were evened out.');
    const heights = even(rows, wide, high).map((r) => r.map(at));

    const most = Math.floor(WIDEST / (Math.max(wide, high) - 1));
    const step = clamp(Math.round(Number.isFinite(raw.step) ? raw.step : 8), 2, Math.min(32, most));
    let sea = Number.isFinite(raw.sea) ? at(raw.sea) : null;

    // Anything that is not a known letter or digit becomes "other".
    const grid = (value, known, other) => {
      const lines = (Array.isArray(value) ? value.slice(0, MOST) : []).map(characters);
      if (!lines.some((l) => l.length)) return Array(high).fill(other.repeat(wide));
      return even(lines.map((l) => (l.length ? l : [other])), wide, high).map((r) => r.map((c) => (known(c) ? c : other)).join(''));
    };
    const ground = grid(raw.ground, (c) => Object.hasOwn(LETTERS, c), 'g');
    const woods = grid(raw.woods, (c) => c >= '0' && c <= '9', '2');

    // Places marked as water are always under it.
    const wet = heights.flatMap((r, z) => r.filter((v, x) => ground[z][x] === 'w'));
    if (wet.length && sea === null) sea = Math.max(LOW + 3, Math.min(...wet));
    if (wet.length) heights.forEach((r, z) => r.forEach((v, x) => { if (ground[z][x] === 'w') r[x] = Math.max(LOW, Math.min(v, sea - 2)); }));

    const names = (Array.isArray(raw.kinds) ? raw.kinds.slice(0, 12) : []).filter((k) => typeof k === 'string')
      .map((k) => k.slice(0, 40).trim().toLowerCase().replace(/[\s-]+/g, '_'))
      .map((k) => (Object.hasOwn(TREES, k) ? TREES[k] : k)).filter((k) => BS.treeKinds.includes(k));
    return { step, sea, heights, ground, woods, kinds: names.length ? [...new Set(names)].slice(0, 4) : ['round', 'pine'] };
  }

  // Where a place in the world is on the map, kept inside its edges.
  const spot = ({ step, heights }, x, z) => {
    const w = heights[0].length - 1, h = heights.length - 1;
    return [clamp(x / step + w / 2, 0, w), clamp(z / step + h / 2, 0, h)];
  };
  const blend = (grid, [u, v]) => {
    const a = Math.min(Math.floor(u), grid[0].length - 2), b = Math.min(Math.floor(v), grid.length - 2), s = u - a, t = v - b;
    return (grid[b][a] * (1 - s) + grid[b][a + 1] * s) * (1 - t) + (grid[b + 1][a] * (1 - s) + grid[b + 1][a + 1] * s) * t;
  };
  // How uneven the land is at each point. Level places stay level, and slopes get small bumps so they look natural.
  const known = new WeakMap();
  function bumps({ heights }) {
    if (known.has(heights)) return known.get(heights);
    const steepest = (x, z) => Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => {
      const beside = heights[z + b] && heights[z + b][x + a];
      return beside === undefined ? 0 : Math.abs(beside - heights[z][x]);
    }));
    const rough = heights.map((r, z) => r.map((v, x) => Math.min(2, steepest(x, z) / 2)));
    known.set(heights, rough);
    return rough;
  }
  // The nearest letter or digit, with a wobbly edge between two kinds of ground.
  function near(grid, map, x, z, seed) {
    const wobble = (n) => (noise(x, z, 4, seed + n) - 0.5) * map.step * 0.9, [u, v] = spot(map, x + wobble(8), z + wobble(9));
    return grid[Math.round(v)][Math.round(u)];
  }

  terrains.add('map', {
    help: 'your own land, from a map in "world"',
    read,
    sea: ({ map }) => (map.sea === null ? null : Math.ceil(map.sea) - 1),
    kinds: ({ map }) => map.kinds,
    height(x, z, { map, seed }) {
      const p = spot(map, x, z), bump = blend(bumps(map), p);
      return blend(map.heights, p) - 1 + (bump ? (noise(x, z, 6, seed + 2) - 0.5) * 2 * bump : 0);
    },
    cover(x, z, { map, seed }, steep) {
      const name = LETTERS[near(map.ground, map, x, z, seed)];
      return steep > 2 && !ROCKS.includes(name) ? 'stone' : name === 'water' ? 'sand' : name;
    },
    woods: (x, z, { map, seed }) => Number(near(map.woods, map, x, z, seed)) / 9,
  });
  BS.mapLetters = LETTERS;
})();
