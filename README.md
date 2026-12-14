# Block Sandbox

Describe a build to any AI and see it in 3D, in your browser. There is nothing to install, no account and no API key.

<p align="center">
  <img src="images/demo.gif" alt="Block Sandbox in use: flying past a mountain temple and a giant treehouse, turning a written idea into a cabin, materials lists, building layer by layer, the video tour, and lanterns at night" width="720">
</p>

- Walk-around 3D view with day, night and a layer-by-layer slider
- A video tour of every build
- Separate parts, each with its own materials list and block counts
- A library of your ideas with search, newest first

Two big examples are in the library from the start: a **Spruce treehouse** in a river forest, and the **Blossom Mountain sect**, a sword school on steep peaks with an old village below.

## Start

1. Clone or download this repo.
2. Open `index.html` in a recent version of Chrome, Edge, Firefox or Safari.

## Build something

**With any AI chat, free ones included**

1. Press **New idea** and describe it. The **Build with AI** box opens by itself.
2. Press **Copy prompt**, paste it into the chat and send it.
3. Copy the whole answer, paste it into the box, then press **Check and build**.

Use the copy button on the chat's code block for step 3. Small slips such as curly quotes or a missing comma are repaired for you, and blocks that do not exist are swapped for the closest one or left out. If something bigger is wrong, you get a ready-made message to send back to the AI. To change a build later, press **Build with AI** and say what should change.

For a change, the AI only sends back the parts that change, and the rest of your build stays as it is. On big builds such as the spruce treehouse, you also tick which parts the AI gets to see in full, which keeps the prompt short enough for free chats.

**With a coding agent**

1. Open this folder in your agent and ask, for example, "Build me a lighthouse". It reads `AGENTS.md` and writes a file in `ideas/`.
2. Press **Open file** and pick that file. In Chrome or Edge, press **Follow folder** and pick `ideas` instead, and changes show up by themselves.

Try it with `ideas/lakeside-cabin.json`.

## Your ideas and privacy

- Ideas are saved in this browser only. Clearing your browser data deletes them, so **Export** the ones you want to keep.
- The page cannot contact any server. The only thing an AI sees is what you paste into it.
- Ideas are plain data and never run as code. Each one is checked before it is built.

## Add to it

| To add | Where |
| --- | --- |
| A block or texture | `js/blocks.js` |
| A build step, like `box` or `roof` | `js/ops.js`, or `js/ops-big.js` and `js/ops-hall.js` for whole buildings |
| A landscape | a new file in `js/landscapes/`, plus one line in `index.html` and `tests.html` |
| An example | a new file in `js/examples/` with its own `key`, plus one line in `index.html` and `tests.html` |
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

## Licence

MIT. All textures are original and drawn by code. This is not an official Minecraft product, and it is not approved by or connected to Mojang or Microsoft.
