# Instructions for AI agents

People use this repo in two ways. Work out which one is being asked for.

## 1. "Build me a ..."

Write one JSON file in `ideas/`, such as `ideas/stone-lighthouse.json`. Do not change any code. To change a build, edit its file. `ideas/lakeside-cabin.json` is a complete example.

```json
{
  "format": 1,
  "name": "Stone lighthouse",
  "summary": "One or two sentences.",
  "tags": ["lighthouse", "coast"],
  "world": { "size": [96, 64, 96], "terrain": "island", "seed": 1, "clearing": 20, "trees": 0.5 },
  "parts": [
    { "name": "Tower", "notes": "What it is for.", "at": [0, 0, 0], "build": [
      { "op": "cylinder", "center": [0, 0, 0], "radius": 5, "height": 20, "block": "plaster", "hollow": true }
    ] }
  ],
  "tour": [
    { "part": "Tower", "title": "The tower", "text": "Short caption.", "seconds": 5 },
    { "from": [30, 20, 30], "look": [0, 10, 0], "title": "At night", "text": "", "night": true }
  ]
}
```

### Rules

- `x` and `z` are 0 in the middle of the world. `y` goes up, and `y = 0` is the first free space above the ground.
- The ground is level within `clearing` blocks of the middle, except on `riverside`, `peaks` and `map`.
- `size` is `[width, height, depth]`: width and depth 32 to 256, height 24 to 128.
- There are 20 layers of ground below `y = 0`, so cellars and tunnels can go down to `y = -18`. The islands of `skylands` are thinner.
- Split the build into parts that make sense alone. Each part gets its own materials list.
- `at` moves a whole part. Later steps and parts replace earlier ones.
- A part called `Placed by hand` holds the blocks the person placed or removed in fly mode. Keep it last and leave it as it is unless asked.
- `block` is one name, or a list to mix at random, like `["stone_bricks", "cobble"]`.
- `tour` is optional. Without it there is one stop per part. A camera inside a room must be in empty space.
- Use one `house` step for any building with a sloped roof, with every wing in its `boxes`. It works out where walls, floors, stairs and roofs meet. Wings made of separate `room` or `roof` steps cut into each other.
- By hand: floor at `F`, walls from `F + 1` to `T`, next floor at `T + 1`. A `roof` has the same corners as the walls and starts at `T + 1 - overhang`. A `spiral` up to a floor at `N` has its center at `F + 1` and height `N - F`.
- AI Eyes checks every build, so avoid what it flags: parts built through each other, anything that touches nothing, furnished rooms without a way in (doorways are 2 high), and people level with the floor instead of on it.
- Aim for depth: corner posts, roof overhangs, windows, lanterns and furniture.

### Landscapes

`flat`, `hills` (forest around a clearing), `island` (water level at y = -3), `empty` (no land), `valley` (a river on the +z side, water level at y = -3), `lake` (on the +z side, y = -2), `coast` (cliffs on the +z side, sea at y = -13), `snowpeaks` (mountains all around), `dunes` (desert), `canyon` (a gorge on the +x side, river at y = -14), `blossom` (cherry trees and ponds, y = -4), `map` (your own land, see below), `riverside` (a fixed river forest made for the spruce treehouse. Its middle is not level, so pick another one for new builds), `peaks` (fixed steep mountains made for the blossom mountain sect. Not level either)

From the world packs: `meadow` (flowers), `autumn` (orange trees, ponds at y = -4), `giants` (giant trees), `isles` (small islands, sea at y = -3), `atoll` (palm island, ring of sand, y = -3), `fjord` (deep water and cliffs on the +z side, y = -3), `swamp` (shallow pools, y = -2), `plateau` (flat mountain top above a forest), `terraces` (farm steps 3 high), `frozen` (ice on the +z side at y = -1), `icespikes`, `oasis` (pool on the +z side, y = -3), `savanna`, `mesa` (striped red mountains), `skylands` (floating islands, open sky between them), `volcano` (an island, mountain on the -x -z side, sea at y = -3), `ember` (black rock, lakes of lava at y = -4), `crystals` (giant crystals, ponds at y = -4)

To copy land from a picture or a description, use `map`:

```json
"world": { "terrain": "map", "clearing": 12, "trees": 1, "map": {
  "step": 10, "sea": -2,
  "heights": [[9, 8, 6, 4, 3], [5, 3, 1, 1, 2], [2, 0, 0, 0, 1], [0, 0, 0, 0, -1], [-1, -2, -4, -5, -6]],
  "ground": ["rnggg", "ggggg", "ggggg", "gggss", "sswww"],
  "woods": ["00689", "24447", "20002", "10000", "00000"],
  "kinds": ["round", "spruce"] } }
```

- The three grids have the same shape, 3 to 33 points each way. The first row is the far side (-z). `step` is the number of blocks between two points, and the world gets its width and depth from it.
- `heights` are the first free `y` at each point, -18 to 70. `sea` is the same for the water, or `null`.
- `ground`: g grass, m moss, f forest floor, s sand, n snow, r stone, b night stone, v gravel, d dirt, p path, i ice, e red sand, t red rock, k black rock, l lava, w water. `woods`: 0 no trees to 9 thick forest. `kinds`: up to 4 kinds of `tree`. Only palm, acacia and cactus grow on sand.

### Build steps (a `?` means optional)

| op | fields |
| --- | --- |
| `block` | `at`, `block` |
| `blocks` | `points` (list of places), `block` |
| `box` | `from`, `to`, `block`, `hollow?`. Use block `air` to cut holes |
| `walls` | `from`, `to`, `block`, `corners?` (another block for the corner posts) |
| `line` | `from`, `to`, `block` |
| `cylinder` | `center` (bottom middle), `radius` 0-48, `height?` 1-96, `block`, `hollow?` |
| `sphere` | `center`, `radius` 0-32, `block`, `hollow?`, `half?` (a dome) |
| `roof` | `from`, `to`, `block`, `style?` gable or pyramid, `axis?` x or z (ridge direction), `overhang?` 0-4, `ends?` (block for gable triangles) |
| `spiral` | `center`, `radius` 2-24, `height` 2-80, `width?` 1-6, `block`, `start?` 0-360 (angle of the bottom step), `end?` 0-360 (angle of the top step, used instead of `start`), `rail?` (block) |
| `bridge` | `from`, `to`, `width?` 1-15, `block`, `edge?` (block along the sides), `rail?` (block), `lamps?` 0-30 (blocks between lantern posts), `sag?` 0-12 |
| `tree` | `at` (bottom of trunk), `kind?` pine, round, blossom, autumn, cactus, palm, acacia, cherry, bamboo, spruce, mast, giant_spruce or giant_mast, `height?` 4-50 |
| `scatter` | `from`, `to`, `block`, `chance?` 0-1. Lands on bare ground |
| `repeat` | `times` 1-64, `step` [x, y, z], `build` (steps) |
| `house` | `boxes` (two corners for each section, the main one first: `[x, floor, z]` and `[x, top of the walls, z]`), `storey?` 4-10 (from one floor to the next), `eave?` 0-3, `door?` +z, -z, +x, -x or none, and blocks `wall?`, `base?`, `post?`, `window?`, `floor?`, `gable?`, `roof?`, `edge?`, `stairs?`, `rail?`, `lamp?`. Sections that touch or overlap are joined, with their roofs |
| `room` | `from`, `to` (floor corners), `height?` 3-12, `axis?` x or z, `brace?` (a point the supports lean towards), and blocks `wall?`, `floor?`, `post?`, `trim?`, `base?`, `window?`, `roof?`, `edge?`, `cap?`. The walls stand on the `from` and `to` edges, so cut doorways there afterwards with a `box` of `air` |
| `tower` | `center`, `radius` 2-24, `height?` 3-12, `shape?` octagon or round, `deck?` 0-6, `eave?` 0-5, `roof_to?` 0-24, `steep?`, `posts?` 4-32, and blocks `wall?`, `floor?`, `post?`, `trim?`, `base?`, `window?`, `rail?`, `roof?`, `edge?` |
| `hall` | `from`, `to` (wall corners, floor one above the ground), `height?` 3-10, `tiers?` 1-6 (stacked storeys, 4 on a square makes a pagoda), `axis?` x or z (ridge), `top?` gable or point, `door?` +z, -z, +x, -x or none, `veranda?` 0-4, `eave?` 1-4, and blocks `wall?`, `screen?`, `post?`, `floor?`, `deck?`, `roof?`, `edge?`, `gable?`, `lamp?`. An old Japanese or Chinese style hall |
| `canopy` | `center` (bottom middle), `radius` 2-24, `height` 4-48, `block?`. A layered treetop |
| `roots` | `center`, `radius` 1-12, `reach?` 1-12, `height?` 1-16, `count?` 3-32, `block?` |
| `tunnel` | `from`, `to` (floor points), `width?` 1-9, `height?` 2-9, `gap?` 3-20 (between arches), and blocks `wall?`, `floor?`, `ceiling?`, `arch?` |
| `path` | `points` as `[x, 0, z]`, `width?` 1-9, `block?`. Follows the ground |

### Blocks

air, grass, dirt, path, soil, stone, cobble, gravel, sand, snow, water, log, dark_log, planks, dark_planks, leaves, pine_leaves, blossom, stone_bricks, red_bricks, slate_bricks, slate_tiles, clay_tiles, plaster, metal, gold, crystal, glass, lantern, glow_block, chain, fence, dark_fence, plank_slab, dark_plank_slab, stone_slab, slate_slab, table, bed, pillow, rug, chest, barrel, workbench, furnace, bookshelf, hay, white_cloth, red_cloth, orange_cloth, yellow_cloth, green_cloth, blue_cloth, purple_cloth, black_cloth, fern, red_flower, white_flower, wheat, carrots, reeds, smooth_log, slate_cobble, moss, forest_floor, night_stone, pumpkin, melon, beehive, portal, anvil, basin, potion_stand, potted_plant, rune_table, gate, horse, cow, sheep, chicken, red_wood, red_fence, screen, tatami, thatch, raked_sand, petals, banner, target, paper_lantern, stone_lantern, sword_rack, training_post, planted_sword, war_drum, swordsman, villager, red_sand, red_rock, black_rock, ice, lava, autumn_leaves, cactus

## 2. "Add a feature" or "fix this"

- Plain JavaScript, with no build step and no dependencies. It must keep working by double-clicking `index.html`, so use normal scripts, not modules.
- Add to the lists in `js/core.js` (`BS.blocks`, `BS.ops`, `BS.terrains`, `BS.packs`, `BS.worlds`, `BS.features`) instead of editing the code that reads them.
- New features go in their own file in `js/features/`, with a script line in `index.html`. The `app` object they get is described at the top of `js/app.js`.
- Ideas are untrusted. `js/read.js` finds and repairs the JSON in an AI's answer, then every field goes through `js/check.js`. Never use `eval`, and never put idea text in `innerHTML`.
- Keep the content security policy in `index.html`. The page must not contact any server.
- If you change blocks, steps or landscapes, update the lists in this file. Run `tests.html` in a browser afterwards.
- The world comes first, then the build. `js/worlds.js` writes the prompt that turns a screenshot into a `map`, and describes the land to the AI that builds on it. An AI's answer may make the world bigger but never swap it.
- Ready-made worlds are cards in a pack, made with `BS.worldCard(pack, landscape, title, text, world)`. Each one must be level and dry at y = 0 in the middle, and `tests.html` checks that. Never change how an existing landscape comes out, because saved builds stand on it.
- `js/inspect.js` (AI Eyes) measures finished builds. The examples must come out with no problems, and `tests.html` checks that. A new check needs a test for a build it should flag and one it should leave alone.
- Use original names and textures. Do not add files taken from any game.
