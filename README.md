# Block Sandbox

Describe a build to any AI and see it in 3D, in your browser. There is nothing to install, no account and no API key.

**[▶ Try it live in your browser](https://tbridger11.github.io/block-sandbox/)**

<p align="center">
  <img src="images/demo.gif" alt="Block Sandbox in use: flying past a mountain temple and a giant treehouse, picking one of 29 worlds such as a volcano, floating islands, a red desert and crystal hills, turning a written idea into a cabin on an island, flying in to build a stone arch by hand with the hotbar and block search, AI Eyes marking mistakes in red, materials lists, building layer by layer, the video tour, and lanterns at night" width="680">
</p>

- **World first, then the build**: pick one of 29 ready-made worlds in 5 packs, from meadows and fjords to floating islands and a volcano, or have an AI copy yours from a screenshot
- **AI Eyes**, which measures each build, marks the mistakes in red and tells the AI how to fix them
- Walk-around 3D view with day, night and a layer-by-layer slider
- **Fly and build**: fly through the world and place blocks by hand, with a hotbar and a searchable picker of every block
- A video tour of every build
- Separate parts, each with its own materials list and block counts
- A library of your ideas with search, newest first

Two big examples are in the library from the start: a **Spruce treehouse** in a river forest, and the **Blossom Mountain sect**, a sword school on steep peaks with an old village below.

## AI Eyes

An AI writes a build as a list of coordinates and never sees the result. So it puts a hall on top of a well, hangs lanterns in mid-air, and stands villagers inside the floor, and it has no way to notice.

<p align="center">
  <img src="images/ai-eyes.gif" alt="AI Eyes in use: five problems in a village glow red, one is picked and shown up close, a fix message is copied, and the fixed village has no problems left" width="636">
</p>

AI Eyes closes that loop. After every build it runs four checks, shows you each problem in 3D, and writes a message with the exact places and a text map of the build. Paste it into your chat, paste the answer back, and only the broken parts change. It works with free chats, as it needs no API key and no picture support.

| Check | How it works |
| --- | --- |
| Buildings built through each other | Tracks which part owned each block, and what was lost |
| Pieces that float | Connected components over up to 9.7 million cells |
| Rooms nobody can walk into | Breadth-first search from outside, using a person's height and step |
| People stuck in floors, or standing on nothing | Looks at the blocks around each one |

The same build always gets the same result, because the checks are geometry and not a second AI. They also found real bugs in this repo: roofs that never touched their walls, and spiral stairs whose own railing blocked the steps. [How AI Eyes works](docs/ai-eyes.md) has the algorithms, the numbers and the limits.

## Start

[Open the live version](https://tbridger11.github.io/block-sandbox/), or run your own copy:

1. Clone or download this repo.
2. Open `index.html` in a recent version of Chrome, Edge, Firefox or Safari.

## Build something

**With any AI chat, free ones included**

*Step 1, the world.* Press **New idea** and pick one of the ready-made worlds. The buttons at the top show one pack at a time. Or press **Use a screenshot of my world**, copy the prompt, send it to an AI chat together with your screenshot, and paste the answer back. This needs a chat that can see pictures, or you can describe the world in words instead.

*Step 2, the build.*

1. Press **Build with AI**, say what you want, and press **Copy prompt**.
2. Paste it into the chat and send it.
3. Copy the whole answer, paste it into the box, then press **Check and build**.

The prompt tells the AI where the land is level, how high it is and where the water starts, so builds stand on the ground. The AI cannot swap your world. Press **World** to change it yourself, and your build stays.

Use the copy button on the chat's code block when you copy an answer. Small slips such as curly quotes or a missing comma are repaired for you, and blocks that do not exist are swapped for the closest one or left out. If something bigger is wrong, you get a ready-made message to send back to the AI. To change a build later, press **Build with AI** and say what should change.

For a change, the AI only sends back the parts that change, and the rest of your build stays as it is. On big builds such as the spruce treehouse, you also tick which parts the AI gets to see in full, which keeps the prompt short enough for free chats.

**By hand**

Press **Fly and build** (or **F**). Move the mouse to look around, with no button held. Press **Esc** to get the mouse back, and click the view to take it again. You hold the chosen block in the corner of the view, and a see-through copy shows where it will go. With nothing in reach, it goes a few blocks ahead in mid-air.

| Key | Does |
| --- | --- |
| W A S D | Move |
| Space / Shift | Up / down |
| Q (hold) | Go faster |
| Left click | Place the block in your hand |
| Right click, or Alt + click | Remove a block |
| Middle click | Put the block you look at in your hand |
| 1 to 9, or the wheel | Pick a hotbar slot |
| E | Show every block, with a search box |
| F | Stop flying |

What you place is saved as one part called **Placed by hand**, so it has a materials list and an AI that changes the build can see it.

**With a coding agent**

1. Open this folder in your agent and ask, for example, "Build me a lighthouse". It reads `AGENTS.md` and writes a file in `ideas/`.
2. Press **Open file** and pick that file. In Chrome or Edge, press **Follow folder** and pick `ideas` instead, and changes show up by themselves.

Try it with `ideas/lakeside-cabin.json`.

## Your ideas and privacy

- Ideas are saved in this browser only. Clearing your browser data deletes them, so **Export** the ones you want to keep.
- The page cannot contact any server once it has loaded. The only thing an AI sees is what you paste into it.
- Your screenshot goes from you to the AI chat, and never into this page. Hide coordinates, server names and player names before you take it.
- The live version is hosted by GitHub Pages, so GitHub can see that you visited, as with any website. It never gets your ideas.
- Ideas are plain data and never run as code. Each one is checked before it is built.

## Under the hood

About 6,000 lines of plain JavaScript with no dependencies and no build step, and a WebGL 2 renderer written for this project.

```mermaid
flowchart LR
  W[Ready-made world<br>or screenshot] --> B
  A[Your idea] --> B[Prompt made<br>from the code]
  B --> C[Any AI chat]
  C --> D[Repair the JSON]
  D --> E[Check every field]
  E --> F[Build the blocks]
  F --> G[Draw in WebGL 2]
  F --> H[AI Eyes]
  H -- fix message --> C
```

| Topic | What is in the code | Where |
| --- | --- | --- |
| Untrusted input | An AI's answer is treated like any unknown file: repaired, then checked against an allowlist of steps, blocks and number ranges. It is data and never code | `js/read.js`, `js/check.js` |
| Content security policy | The page blocks inline scripts and all network connections, so even a bug could not easily send data out | `index.html` |
| Denial of service | Every build has a work limit, so a tiny file cannot freeze or crash the browser | `js/world.js` |
| Graph search | Connected components and breadth-first search on a 3D grid | `js/inspect.js` |
| Graphics | Own meshing with hidden faces removed, soft corner shadows, sunlight, texture arrays and shaders. The world is drawn in 16-block columns, so placing a block only redraws the columns near it | `js/render.js` |
| Building by hand | Picking the block under the crosshair by stepping a ray through the grid, and keeping edits as one part of the idea | `js/features/fly.js`, `js/features/inventory.js` |
| Describing land to an AI | The biggest level rectangles on a height map, found in one pass with a stack, plus a small table of heights | `js/worlds.js` |
| Working with AI models | Prompts generated from the code, small edits instead of whole files, and feedback from measurements | `js/prompt.js`, `js/change.js` |
| Extending it | Blocks, steps, landscapes and panels are lists that new files add to | `js/core.js` |

109 checks in `tests.html` cover the reader, the checker, the worlds, the builder, AI Eyes, search and saving, including hostile input. Open the file in a browser to run them.

## Add to it

| To add | Where |
| --- | --- |
| A block or texture | `js/blocks.js` |
| A build step, like `box` or `roof` | `js/ops.js`, or `js/ops-big.js`, `js/ops-hall.js` and `js/ops-house.js` for whole buildings |
| A landscape or ready-made world | `js/landscapes/packs.js`, or a new file in `js/landscapes/` plus one line in `index.html` and `tests.html` |
| An example | a new file in `js/examples/` with its own `key`, plus one line in `index.html` and `tests.html` |
| A check for AI Eyes | `js/inspect.js`, with a test in `js/tests.js` |
| A button, panel or tool | a new file in `js/features/`, plus one line in `index.html` |
| Another place to save ideas | `store` in `js/library.js` |

New blocks, steps and landscapes show up in the AI prompt by themselves. Add them to `AGENTS.md` too.

A small feature looks like this:

```js
BS.features.add('hello', {
  init(app) {
    app.slots.tools.append(BS.el('button', { text: 'Hello', onclick: () => app.toast('Hi!') }));
  },
});
```

Open `tests.html` in a browser to run the checks.

## Questions

Found a bug? [Open an issue](https://github.com/tbridger11/block-sandbox/issues). If it's a security problem, [report it privately](SECURITY.md). For anything else, email [tbridger11ongithub@gmail.com](mailto:tbridger11ongithub@gmail.com).

## Support

💙 Like my work? [Support me on GitHub Sponsors](https://github.com/sponsors/tbridger11).

## Licence

MIT. All textures are original and drawn by code. This is not an official Minecraft product, and it is not approved by or connected to Mojang or Microsoft.
