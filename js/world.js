// The grid of blocks, the landscapes, and turning an idea into a finished world.
// Coordinates: x and z are 0 in the middle of the world. y = 0 is the first free space above the ground in the clearing.
(function () {
  'use strict';
  const { hash, clamp, smooth, blocks, terrains, ops } = BS;
  const DEPTH = 20; // layers below y = 0, for cellars and tunnels
  const MAX_WORK = 3000000; // stops one idea from freezing the page. Looking at a place counts as work too
  const id = (name) => blocks.get(name).id;

  class World {
    constructor([w, h, d]) {
      Object.assign(this, { w, d, h: h + DEPTH, ox: w >> 1, oy: DEPTH, oz: d >> 1 });
      this.cells = new Uint8Array(w * this.h * d);
      this.owner = new Uint8Array(this.cells.length); // 0 is the land, 1 and up are the parts
      this.ground = new Int16Array(w * d).fill(-DEPTH - 1);
      this.taken = new Map(); // blocks that one part took from another, for js/inspect.js
    }
    index(x, y, z) {
      const X = x + this.ox, Y = y + this.oy, Z = z + this.oz;
      return X < 0 || Y < 0 || Z < 0 || X >= this.w || Y >= this.h || Z >= this.d ? -1 : X + this.w * (Z + this.d * Y);
    }
    get(x, y, z) {
      const i = this.index(x, y, z);
      return i < 0 ? 0 : this.cells[i];
    }
    set(x, y, z, block, owner = 0) {
      const i = this.index(x, y, z);
      if (i < 0) return false;
      this.cells[i] = block;
      this.owner[i] = block ? owner : 0;
      return true;
    }
    // Remembers that a block of one part is about to be replaced by a later part.
    note(i, owner) {
      const old = this.owner[i];
      if (!old || old === owner) return;
      const key = owner * 256 + old;
      if (!this.taken.has(key)) this.taken.set(key, { count: 0, cells: [] });
      const t = this.taken.get(key);
      if (t.cells.length < 20000) t.cells.push(i);
      t.count++;
    }
    groundAt(x, z) {
      const X = Math.round(x) + this.ox, Z = Math.round(z) + this.oz;
      return X < 0 || Z < 0 || X >= this.w || Z >= this.d ? -1 : this.ground[X + this.w * Z];
    }
    // Follows a straight line and returns the first block in the way, or -1. Glass, water and plants do not count.
    hit(a, b) {
      const dir = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], far = Math.hypot(...dir);
      if (far < 1e-6) return -1;
      const cell = a.map(Math.floor), step = dir.map(Math.sign);
      const gap = dir.map((v) => (v ? Math.abs(far / v) : Infinity));
      const next = dir.map((v, k) => (v > 0 ? (cell[k] + 1 - a[k]) * gap[k] : v < 0 ? (a[k] - cell[k]) * gap[k] : Infinity));
      for (;;) {
        const i = this.index(...cell);
        if (i >= 0 && this.cells[i] && BS.world.solid[this.cells[i]]) return i;
        const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
        if (next[k] > far) return -1;
        cell[k] += step[k];
        next[k] += gap[k];
      }
    }
  }

  // ---- Trees, used by the landscapes and by the "tree" build step ----
  const TREES = {
    pine(put, x, y, z, height) {
      const top = y + height;
      for (let k = 0; k < height - 1; k++) {
        const r = Math.min(3, (k % 2) + (k >> 2));
        for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (a * a + b * b <= r * r + 0.5) put(x + a, top - k, z + b, 'pine_leaves');
      }
      for (let k = 0; k < height; k++) put(x, y + k, z, 'dark_log');
    },
    round(put, x, y, z, height, leaf = 'leaves') {
      const r = height > 6 ? 3 : 2.3;
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let c = -2; c <= 3; c++) {
        if (Math.hypot(a, b, c * 1.15) <= r + hash(x + a, y + c, z + b) * 0.5 - 0.2) put(x + a, y + height - 1 + c, z + b, leaf);
      }
      for (let k = 0; k < height; k++) put(x, y + k, z, 'log');
    },
    blossom(put, x, y, z, height) { TREES.round(put, x, y, z, height, 'blossom'); },
    autumn(put, x, y, z, height) { TREES.round(put, x, y, z, height, 'autumn_leaves'); },
    cactus(put, x, y, z, height) { for (let k = 0; k < height; k++) put(x, y + k, z, 'cactus'); },
    // A leaning trunk with long leaves that hang down.
    palm(put, x, y, z, height) {
      const turn = hash(x, z, 87) * 6.28, lean = (k) => (k / height) ** 2 * Math.min(4, height * 0.3), top = y + height - 1;
      const cx = x + Math.round(Math.cos(turn) * lean(height)), cz = z + Math.round(Math.sin(turn) * lean(height));
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) [[1, 1], [2, 1], [3, 0], [4, -1]].forEach(([far, up]) => put(cx + a * far, top + up, cz + b * far, 'leaves'));
      for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) [[1, 1], [2, 0], [3, -1]].forEach(([far, up]) => put(cx + a * far, top + up, cz + b * far, 'leaves'));
      put(cx, top + 1, cz, 'leaves');
      for (let k = 0; k < height; k++) put(x + Math.round(Math.cos(turn) * lean(k)), y + k, z + Math.round(Math.sin(turn) * lean(k)), 'smooth_log');
    },
    // A bare trunk that splits in two, with flat crowns.
    acacia(put, x, y, z, height) {
      const turn = hash(x, z, 88) * 6.28, split = Math.floor(height * 0.5);
      for (const [way, high, r] of [[turn, height, 3.4], [turn + 2.6, height - 2, 2.4]]) {
        const at = (k) => Math.max(0, k - split) * 0.8, cx = x + Math.round(Math.cos(way) * at(high - 1)), cz = z + Math.round(Math.sin(way) * at(high - 1));
        for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
          const d = Math.hypot(a, b) + hash(cx + a, high, cz + b) * 0.5;
          if (d <= r) put(cx + a, y + high - 1, cz + b, 'leaves');
          if (d <= r - 1.3) put(cx + a, y + high, cz + b, 'leaves');
        }
        for (let k = 0; k < high; k++) put(x + Math.round(Math.cos(way) * at(k)), y + k, z + Math.round(Math.sin(way) * at(k)), 'log');
      }
    },
    // A wide, spreading cherry tree with several clouds of blossom.
    cherry(put, x, y, z, height) {
      const r = clamp(height * 0.42, 2.2, 9), top = y + height - 1, trunk = height > 14 ? 3 : height > 9 ? 2 : 1;
      const cloud = (cx, cy, cz, q) => {
        const n = Math.ceil(q + 1);
        for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (let c = -n; c <= n; c++) {
          if (Math.hypot(a, b, c * 1.35) <= q + hash(cx + a, cy + c, cz + b) * 0.7 - 0.35) put(cx + a, cy + c, cz + b, 'blossom');
        }
      };
      cloud(x, top, z, r * 0.75);
      for (let i = 0; i < 5; i++) {
        const angle = i * 1.2566 + hash(x, z, 84) * 6.28, far = r * (0.6 + hash(x + i, z, 85) * 0.3);
        const to = [Math.round(x + Math.cos(angle) * far), top - 1 - Math.floor(hash(x, z + i, 86) * 2), Math.round(z + Math.sin(angle) * far)];
        cloud(...to, r * 0.58);
        to[1]--; // branches end just under the middle of their blossom
        const from = [x, y + Math.floor(height * 0.45), z];
        for (let k = 0; k <= 6; k++) put(...from.map((v, j) => Math.round(v + ((to[j] - v) * k) / 6)), 'dark_log');
      }
      for (let k = 0; k < height - 1; k++) for (let a = 0; a < trunk; a++) for (let b = 0; b < trunk; b++) put(x + a, y + k, z + b, 'dark_log');
    },
    bamboo(put, x, y, z, height) { for (let k = 0; k < height; k++) put(x, y + k, z, k < height - 1 ? 'reeds' : 'fern'); },
    // A thin spruce with branches almost to the ground.
    spruce(put, x, y, z, height) {
      const top = y + height, long = Math.max(3, height - 2);
      let r = hash(x, z, 81) < 0.5 ? 0 : 1, limit = 1, back = 0;
      for (let i = 0; i < long; i++) {
        ring(put, x, top - i, z, r, 1);
        if (r >= limit) { r = back; back = 1; limit = Math.min(limit + 1, long > 8 ? 3 : 2); } else r++;
      }
      for (let k = 0; k < height; k++) put(x, y + k, z, 'dark_log');
    },
    // Mostly bare trunk with leaves at the top.
    mast(put, x, y, z, height) {
      [0, 1, 1, 2, 1].forEach((r, i) => ring(put, x, y + height - i, z, r, 1));
      for (let k = 0; k < height; k++) put(x, y + k, z, 'dark_log');
    },
    // The same two with a trunk two blocks thick, for tall trees.
    giant_spruce(put, x, y, z, height) { thick(put, x, y, z, height, Math.min(height - 2, 13 + Math.floor(hash(x, z, 83) * 5))); },
    giant_mast(put, x, y, z, height) { thick(put, x, y, z, height, Math.min(height - 2, 6 + Math.floor(hash(x, z, 82) * 4))); },
  };
  function ring(put, x, y, z, r, width) {
    for (let a = -r; a < r + width; a++) for (let b = -r; b < r + width; b++) {
      if (width === 1) { if (r > 0 && Math.abs(a) === r && Math.abs(b) === r) continue; } else {
        const p = a > 0 ? a - 1 : a, q = b > 0 ? b - 1 : b;
        if (p * p + q * q > r * r + 0.5) continue;
      }
      put(x + a, y, z + b, 'pine_leaves');
    }
  }
  function thick(put, x, y, z, height, crown) {
    let last = 0;
    for (let i = 0; i <= crown; i++) {
      const step = Math.floor((i / crown) * 3.5);
      ring(put, x, y + height - i, z, step + (i > 0 && step === last && i % 2 === 0 ? 1 : 0), 2);
      last = step;
    }
    for (let k = 0; k < height; k++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) put(x + a, y + k, z + b, 'dark_log');
  }

  // ---- Landscapes. height() gives the top ground block. sea is the water level, or null for none. ----
  // Optional: cover(x, z, o, steep) names the top block, where steep is the biggest step to the ground beside it. rock(x, z) is true for bare cliffs.
  // kinds is a list of trees to mix, woods(x, z, o) says how thick the forest is from 0 to 1, and decorate(tools) replaces the usual plants and trees.
  // plants(x, z, r, o, cover) names the plant on a place or gives null, where r is random from 0 to 1. layer(x, y, z, cover) names the blocks under the top one, or gives null for the usual ones.
  // bottom(x, z, o) is the lowest block, for land that floats. liquid and bed replace water and the sand under it.
  // sea and kinds can also be functions that get the world's options. Ready-made worlds for the picker go in BS.worlds, see js/landscapes/presets.js.
  function noise(x, z, size, seed) {
    const gx = Math.floor(x / size), gz = Math.floor(z / size);
    const u = smooth(0, 1, x / size - gx), v = smooth(0, 1, z / size - gz);
    const at = (a, b) => hash(gx + a, seed, gz + b);
    return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
  }
  terrains.add('flat', { help: 'level grass everywhere', sea: null, height: () => -1 });
  terrains.add('hills', {
    help: 'rolling hills, small ponds and forest around a level clearing', sea: -4,
    height(x, z, o) {
      const away = smooth(o.clearing, o.clearing + 16, Math.hypot(x, z));
      return -1 + ((noise(x, z, 22, o.seed) - 0.36) * 20 + (noise(x, z, 9, o.seed + 1) - 0.5) * 4) * away;
    },
  });
  terrains.add('island', {
    help: 'a level island with a beach, surrounded by water', sea: -3,
    height(x, z, o) {
      const edge = Math.hypot(x, z) + (noise(x, z, 14, o.seed) - 0.5) * 10;
      return -1 - 8 * smooth(o.clearing, o.clearing + 12, edge);
    },
  });
  terrains.add('empty', { help: 'no land at all, for floating builds', sea: null, height: () => null });

  const ask = (value, o) => (typeof value === 'function' ? value(o) : value);
  const BARE = ['stone', 'sand', 'gravel', 'path', 'night_stone', 'soil', 'cobble', 'red_sand', 'red_rock', 'black_rock', 'ice', 'lava', 'crystal'].map(id); // nothing grows here
  const SANDY = ['sand', 'red_sand', 'path'].map(id), DRY = ['palm', 'cactus', 'acacia']; // except these trees on these blocks
  const GREEN = ['grass', 'moss', 'forest_floor'].map(id);
  // The shortest height of each kind of tree, and how much taller it can get.
  const TALL = { pine: [8, 6], round: [5, 3], blossom: [5, 3], cherry: [8, 7], bamboo: [6, 7], autumn: [5, 4], palm: [7, 5], acacia: [6, 3], cactus: [2, 3], spruce: [8, 7], mast: [9, 6], giant_spruce: [19, 10], giant_mast: [18, 10] };

  function makeLand(world, o) {
    const land = terrains.get(o.terrain), [GRASS, DIRT, STONE, SAND, WATER] = ['grass', 'dirt', 'stone', 'sand', 'water'].map(id);
    const { ox, oz, w, d } = world, level = ask(land.sea, o), sea = level === null ? -Infinity : level, LIQUID = land.liquid ? id(land.liquid) : WATER, BED = land.bed ? id(land.bed) : SAND;
    for (let z = -oz; z < d - oz; z++) for (let x = -ox; x < w - ox; x++) {
      const raw = land.height(x, z, o);
      if (raw !== null) world.ground[x + ox + w * (z + oz)] = clamp(Math.round(raw), -DEPTH + 1, world.h - DEPTH - 14);
    }
    const steep = (x, z, top) => {
      let most = 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + a >= -ox && x + a < w - ox && z + b >= -oz && z + b < d - oz) most = Math.max(most, Math.abs(world.groundAt(x + a, z + b) - top));
      return most;
    };
    for (let z = -oz; z < d - oz; z++) for (let x = -ox; x < w - ox; x++) {
      const top = world.groundAt(x, z);
      if (top < -DEPTH) continue;
      const cover = land.cover ? id(land.cover(x, z, o, steep(x, z, top))) : GRASS, soil = cover === STONE || (land.rock && land.rock(x, z)) ? 0 : 3, under = cover === SAND ? SAND : DIRT;
      const name = blocks.all()[cover].name, low = land.bottom ? Math.max(-DEPTH, Math.round(land.bottom(x, z, o))) : -DEPTH;
      for (let y = low; y <= top; y++) {
        const own = land.layer && y < top && top > sea ? land.layer(x, y, z, name) : null;
        world.set(x, y, z, own ? id(own) : y < top - soil ? STONE : top <= sea ? BED : y < top ? under : cover);
      }
      for (let y = top + 1; y <= sea; y++) world.set(x, y, z, LIQUID);
      const r = hash(x, o.seed + 7, z);
      if (land.plants) {
        const plant = o.trees > 0 && top > sea ? land.plants(x, z, r, o, name) : null;
        if (plant) world.set(x, top + 1, z, id(plant));
      } else if (!land.decorate && top > sea && GREEN.includes(cover) && o.trees > 0 && Math.hypot(x, z) > o.clearing - 4 && r < 0.07) world.set(x, top + 1, z, id(r < 0.008 ? 'red_flower' : r < 0.016 ? 'white_flower' : 'fern'));
    }
    if (!o.trees) return;
    const put = (x, y, z, name) => {
      const now = world.get(x, y, z);
      if (!now || blocks.all()[now].look === 'plant' || name.endsWith('log')) world.set(x, y, z, id(name));
    };
    if (land.decorate) { land.decorate({ world, put, trees: TREES, options: o }); return; }
    const kinds = ask(land.kinds, o);
    for (let gz = -oz + 4; gz < d - oz - 8; gz += 6) for (let gx = -ox + 4; gx < w - ox - 8; gx += 6) {
      const x = gx + Math.floor(hash(gx, o.seed + 20, gz) * 4), z = gz + Math.floor(hash(gx, o.seed + 21, gz) * 4);
      const top = world.groundAt(x, z);
      if (top <= sea || top <= -DEPTH || Math.hypot(x, z) < o.clearing + 3 || hash(gx, o.seed + 22, gz) > o.trees * (land.woods ? land.woods(x, z, o) : 1)) continue;
      const pick = hash(gx, o.seed + 24, gz), kind = kinds ? kinds[Math.floor(pick * kinds.length)] : pick < 0.65 ? 'pine' : 'round', [low, more] = TALL[kind], ground = world.get(x, top, z);
      if (land.cover && BARE.includes(ground) && !(DRY.includes(kind) && SANDY.includes(ground))) continue;
      TREES[kind](put, x, top + 1, z, low + Math.floor(hash(gx, o.seed + 23, gz) * more));
    }
  }

  // ---- Building an idea ----
  // Expects an idea that has been through BS.check, so every field is already valid.
  function build(idea) {
    const world = new World(idea.world.size), warnings = [];
    makeLand(world, idea.world);
    let work = 0, outside = 0;
    const spend = () => {
      if (++work > MAX_WORK) throw new Error('This idea places too many blocks at once. Try a smaller build.');
    };

    const run = (steps, base, owner) => {
      const put = (x, y, z, names) => {
        spend();
        const gx = Math.round(x + base[0]), gy = Math.round(y + base[1]), gz = Math.round(z + base[2]);
        const name = Array.isArray(names) ? names[Math.floor(hash(gx, gy, gz) * names.length)] : names;
        const i = world.index(gx, gy, gz), block = id(name);
        if (i >= 0) world.note(i, owner);
        if (!world.set(gx, gy, gz, block, owner) && name !== 'air') outside++;
      };
      const nameAt = (x, y, z) => { spend(); return blocks.all()[world.get(Math.round(x + base[0]), Math.round(y + base[1]), Math.round(z + base[2]))].name; };
      const tools = {
        put,
        nameAt,
        spend, // for steps that look at many places without changing them
        // Places a block only where there is air, a plant or leaves.
        fill(x, y, z, names) {
          const now = blocks.get(nameAt(x, y, z));
          if (now.name === 'air' || now.look === 'plant' || now.name.endsWith('leaves')) put(x, y, z, names);
        },
        trees: TREES,
        empty: (x, y, z) => { spend(); return !world.get(Math.round(x + base[0]), Math.round(y + base[1]), Math.round(z + base[2])); },
        ground: (x, z) => { spend(); return world.groundAt(x + base[0], z + base[2]) - base[1]; },
        run: (inner, dx, dy, dz) => run(inner, [base[0] + dx, base[1] + dy, base[2] + dz], owner),
      };
      for (const step of steps) {
        spend();
        ops.get(step.op).run(step, tools);
      }
    };
    idea.parts.forEach((part, i) => run(part.build, part.at, i + 1));
    if (outside) warnings.push(`${outside.toLocaleString()} blocks fell outside the world and were left out.`);

    // Count what is really standing at the end, so a block that was replaced is never counted twice.
    const parts = idea.parts.map((p) => ({ name: p.name, notes: p.notes, total: 0, counts: new Map(), min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] }));
    const all = new Map();
    for (let i = 0; i < world.cells.length; i++) {
      const o = world.owner[i];
      if (!o) continue;
      const part = parts[o - 1], b = world.cells[i];
      part.total++;
      part.counts.set(b, (part.counts.get(b) || 0) + 1);
      all.set(b, (all.get(b) || 0) + 1);
      const at = [(i % world.w) - world.ox, Math.floor(i / (world.w * world.d)) - world.oy, (Math.floor(i / world.w) % world.d) - world.oz];
      for (let k = 0; k < 3; k++) {
        part.min[k] = Math.min(part.min[k], at[k]);
        part.max[k] = Math.max(part.max[k], at[k] + 1);
      }
    }
    const list = (counts) => [...counts].sort((a, b) => b[1] - a[1]).map(([b, count]) => ({ block: blocks.all()[b].name, label: blocks.all()[b].label, count }));
    const built = parts.filter((p) => p.total);
    const whole = built.length
      ? { min: [0, 1, 2].map((k) => Math.min(...built.map((p) => p.min[k]))), max: [0, 1, 2].map((k) => Math.max(...built.map((p) => p.max[k]))) }
      : { min: [-10, 0, -10], max: [10, 10, 10] };
    parts.forEach((p) => {
      p.materials = list(p.counts);
      delete p.counts;
      if (!p.total) { p.min = whole.min; p.max = whole.max; }
      const [x, y, z] = p.min.map((v, k) => (v + p.max[k]) / 2);
      p.buried = y < world.groundAt(x, z); // cellars and tunnels, which the land would hide
    });
    return { world, parts, whole, warnings, materials: list(all), total: parts.reduce((n, p) => n + p.total, 0) };
  }

  BS.world = { DEPTH, solid: blocks.all().map((b) => b.id !== 0 && b.look === 'solid') };
  BS.seaOf = (o) => ask(terrains.get(o.terrain).sea, o); // the top layer of water, or null
  BS.noise = noise; // for landscape files
  BS.treeKinds = Object.keys(TREES);
  BS.build = build;
})();
