// Step one is the world, and step two builds on it, so the land has to be known before an AI starts building.
// This file writes the prompt that turns a screenshot into a world, reads the answer, and tells the next AI what the land is like.
(function () {
  'use strict';
  const { terrains, worlds } = BS;
  const MOST = [256, 128, 256];
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  BS.worldTitle = ({ terrain }) => (worlds.has(terrain) ? worlds.get(terrain).title : terrain === 'map' ? 'Your own world' : `${terrain[0].toUpperCase()}${terrain.slice(1)}`);

  // ---- From a screenshot to a world ----
  // words is what the person says about it. now is the world to change, if they already have one.
  BS.worldPrompt = (words = '', now = null) => [
    'Turn a screenshot into land for Block Sandbox, a 3D block viewer. Look at the attached picture of a block world and copy its LAND as a small map. Reply with one JSON object inside one ```json code block, and nothing else.',
    words.trim() ? 'If there is no picture, use my words at the end.' : 'If there is no picture attached, do not guess. Ask me for it instead.',
    '', 'SHAPE OF THE JSON (yours needs a bigger map than this)',
    '{"name":"Birch bay","world":{"terrain":"map","map":{"step":10,"sea":-2,',
    ' "heights":[[9,8,6,4,3],[5,3,1,1,2],[2,0,0,0,1],[0,0,0,0,-1],[-1,-2,-4,-5,-6]],',
    ' "ground":["rnggg","ggggg","ggggg","gggss","sswww"],',
    ' "woods":["00689","24447","20002","10000","00000"],',
    ' "kinds":["round","spruce"]}}}',
    '', 'THE MAP',
    '- It is seen from straight above. The first row is the far side of the picture and the last row is the side nearest the camera. Each row goes from left to right.',
    '- Use 13 rows of 13. "heights", "ground" and "woods" need the same number of rows, and every row the same length. Count them.',
    '- "step" is how many blocks lie between two points, from 2 to 20. With a step of 10, 13 points are 120 blocks. Judge distances by things you know the size of: a small tree is 5 to 8 blocks tall and a door is 2.',
    '- "heights" are in blocks, from -18 to 70. 0 is the level of the place I would build on. Higher land is above 0 and lower land is below it.',
    '- Put that place in the middle of the map: the clearing or flat land that the picture is about. Give at least 3 x 3 points there the same height, 0, so it is level.',
    '- "sea" is the height of the water\'s surface in the same numbers, or null without water. Land lower than it is under water, so make the bed of a lake or river 3 to 8 lower. All water has the same surface.',
    '- A cliff is a big jump between two points next to each other. Make mountains as high as they look.',
    `- "ground" letters: ${Object.entries(BS.mapLetters).map(([c, name]) => `${c} = ${name.replace('_', ' ')}`).join(', ')}. Use the closest one.`,
    '- "woods" digits: 0 is no trees, 3 is a few, 9 is thick forest.',
    `- "kinds" are up to 4 of: ${BS.treeKinds.join(', ')}. Oak and birch are round. Only palm, acacia and cactus grow on sand.`,
    '- For land that the picture does not show, carry on with what is next to it.',
    '- Copy only the land. Leave out buildings, people, animals and anything on the screen that is not the world, such as text or an item bar.',
    '- Write complete, valid JSON with straight double quotes, no comments and no "...".',
    now && now.terrain === 'map' ? `\nMY WORLD NOW (keep what is right, change what is not, and send all of it)\n${JSON.stringify({ world: now })}` : '',
    words.trim() ? `\nWHAT I SAY ABOUT IT\n${words.trim()}` : '',
    '', 'Make the map now. Return only one ```json code block.',
  ].filter((line, i, list) => line || list[i - 1]).join('\n');

  // Reads the answer to that prompt. The result has a checked "world" and a "name".
  BS.parseWorld = (answer) => {
    const { raw, notes, refused } = BS.readRaw(answer);
    if (refused) return refused;
    const inner = isObject(raw.world) ? raw.world : raw, map = isObject(inner.map) ? inner.map : Array.isArray(inner.heights) ? inner : null;
    if (!map) return { ok: false, errors: ['There is no map in that answer. It needs a "world" with a "map" in it.'], notes };
    const { size, seed, clearing, trees = 1 } = inner;
    const checked = BS.check({ name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'My world', world: { terrain: 'map', map, size, seed, clearing, trees } });
    return { ok: checked.ok, errors: checked.errors, notes: notes.concat(checked.notes), ...(checked.ok ? { name: checked.idea.name, world: checked.idea.world } : {}) };
  };

  // An AI that builds may ask for more room, but it never swaps the land.
  // Worlds grow by 12 at a time, because trees stand on a grid of 6 that starts at the edge, and would move otherwise.
  BS.keepWorld = (world, asked) => {
    const size = isObject(asked) && Array.isArray(asked.size) ? asked.size : [];
    return { ...world, size: world.size.map((v, k) => {
      const more = Number.isFinite(size[k]) ? Math.ceil((Math.min(size[k], MOST[k]) - v) / 12) * 12 : 0;
      return more <= 0 ? v : v + more > MOST[k] ? v + more - 12 : v + more;
    }) };
  };

  // ---- What the land is like, in words and numbers ----
  // Finds the biggest rectangle of level, dry ground that is not in "used" yet.
  // For each row it knows how far every column stays level behind it, which turns this into finding the biggest rectangle under a bar chart.
  function biggest(world, sea, used) {
    const { w, d, ox, oz, ground } = world, run = new Int32Array(w);
    let best = null;
    for (let z = 0; z < d; z++) {
      for (let x = 0; x < w; x++) {
        const i = x + w * z;
        run[x] = used[i] || ground[i] <= sea || ground[i] < -BS.world.DEPTH ? 0 : z && ground[i] === ground[i - w] ? run[x] + 1 : 1;
      }
      for (let start = 0; start < w;) {
        let end = start + 1;
        while (end < w && ground[end + w * z] === ground[start + w * z]) end++;
        const stack = []; // [left side, height] of bars that can still get wider, lowest first
        for (let x = start; x <= end; x++) {
          const tall = x < end ? run[x] : 0;
          let from = x;
          while (stack.length && stack[stack.length - 1][1] >= tall) {
            const [left, high] = stack.pop(), area = high * (x - left);
            if (Math.min(high, x - left) >= 6 && (!best || area > best.area)) best = { area, x1: left - ox, x2: x - 1 - ox, z1: z - high + 1 - oz, z2: z - oz, y: ground[start + w * z] + 1 };
            from = left;
          }
          stack.push([from, tall]);
        }
        start = end;
      }
    }
    return best;
  }

  let last = null; // the prompt is made again for every tick in the part picker, so the latest land is remembered
  function survey(world) {
    const key = JSON.stringify(world);
    if (last && last.key === key) return last;
    const land = BS.build({ world, parts: [] }).world, level = BS.seaOf(world), sea = level === null ? -Infinity : level;
    const used = new Uint8Array(land.w * land.d), spots = [];
    while (spots.length < 4) {
      const spot = biggest(land, sea, used);
      if (!spot) break;
      spots.push(spot);
      for (let z = spot.z1 + land.oz; z <= spot.z2 + land.oz; z++) used.fill(1, spot.x1 + land.ox + land.w * z, spot.x2 + 1 + land.ox + land.w * z);
    }
    last = { key, ground: land.ground, at: (x, z) => land.groundAt(x, z), level, sea, spots };
    return last;
  }

  // detail is 2 for everything, 1 without the table of heights, or 0 for only the size, for when the prompt is getting long.
  BS.landFacts = (world, detail = 2) => {
    const [w, h, d] = world.size, { ground, at, level, sea, spots } = survey(world), liquid = terrains.get(world.terrain).liquid || 'water', ox = w / 2, oz = d / 2, land = (v) => v >= -BS.world.DEPTH;
    const room = `- x goes from ${-ox} to ${ox - 1}, z from ${-oz} to ${oz - 1}, and y up to ${h - 1}. For more room, add "world":{"size":[width,height,depth]} with bigger numbers, up to [${MOST}].`;
    if (!detail) return room;
    const lines = [`${BS.worldTitle(world)}: ${terrains.get(world.terrain).help}.`, room];
    if (!ground.some(land)) return [...lines, '- There is no ground and no water. The build hangs in the air, so make it one connected piece.'].join('\n');
    if (spots.length) lines.push(`- Level, dry ground: ${spots.map((s) => `x ${s.x1} to ${s.x2}, z ${s.z1} to ${s.z2} at y = ${s.y}`).join('; ')}. That y is the first free space there.`);
    if (ground.every((v) => v === ground[0])) return lines.join('\n');
    if (ground.some((v) => !land(v))) lines.push('- "-" in the table means open sky with no ground. Join islands with bridges, and keep buildings on them.');
    lines.push('- Put each building on level ground it fits on, at that y. Where it meets a slope, carry its base down to the ground.');
    if (level !== null && ground.some((v) => land(v) && v <= sea)) lines.push(liquid === 'water' ? `- Water: its surface is at y = ${level + 1}. Piers, boats and bridges go there, with posts down to the bed.` : `- The lakes are ${liquid}, with the surface at y = ${level + 1}. Only stone bridges go there, with posts down to the bed.`);
    if (detail < 2) return lines.join('\n');
    const step = Math.max(8, Math.ceil(Math.max(w, d) / 17));
    const along = (half) => { const n = Math.floor((half - 1) / step); return Array.from({ length: 2 * n + 1 }, (_, i) => (i - n) * step); };
    const across = along(ox);
    return [...lines, `- The first free y every ${step} blocks, with ~ for ${liquid}:`, `z\\x ${across.join(' ')}`,
      ...along(oz).map((z) => `${z}: ${across.map((x) => (!land(at(x, z)) ? '-' : at(x, z) <= sea ? '~' : at(x, z) + 1)).join(' ')}`)].join('\n');
  };
})();
