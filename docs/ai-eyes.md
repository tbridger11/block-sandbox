# How AI Eyes works

## The problem

Language models are good at describing a house and poor at knowing whether the one they wrote makes sense. They output coordinates, and nothing tells them what those add up to. Asking a model to check its own work does not help much, as it still cannot see the result.

AI Eyes measures the finished blocks and sends the facts back.

```mermaid
sequenceDiagram
  participant You
  participant Page as Block Sandbox
  participant AI as AI chat
  You->>AI: Prompt
  AI->>You: Build as JSON
  You->>Page: Paste
  Page->>Page: Build, then run the checks
  Page->>You: Problems in red, and a fix message
  You->>AI: Fix message
  AI->>You: Only the parts that change
  You->>Page: Paste
```

You carry the messages by copy and paste. That keeps it working with every chat, with no API key to pay for or leak.

## The checks

All of them are in [`js/inspect.js`](../js/inspect.js). They read two arrays: the block in each cell, and the part that put it there.

### Overlaps

When a part replaces a block of an earlier part, [`js/world.js`](../js/world.js) writes that down during the build. Some of it is normal: a path runs up to a doorstep, and a room shares a wall with the tree it hangs on. A pair of parts is only reported when the earlier one lost at least 8 blocks and 25% of itself, on 3 or more levels, or when it lost 60% on any number of levels.

The two big examples set that line. The most that one part of them takes from another on purpose is 20%. A town hall dropped on a market square took 42%.

### Floating pieces

This is connected components. Starting from each unvisited block, it spreads to all 26 neighbours and collects the piece. A piece that never meets the land is floating. Diagonal neighbours count, because stepped roofs only touch at their edges. In a world without land, the biggest piece is taken to be the build.

### Rooms without a way in

This is a breadth-first search that walks like a person:

- It starts from every spot under the open sky.
- A spot needs a floor and two free blocks above it.
- One step can go up 1 block or down 3. Going up needs space above your head.
- A diagonal step needs room beside the corner, so you cannot slip between two walls.
- Fences block the way, and gates do not.

What it never reaches is grouped into rooms. Roof spaces and gaps in walls are unreachable too, so a room is only reported when it has furniture or people in it and a ceiling over most of it.

### People and animals

Each one is checked for solid blocks on all four sides (level with the floor), a block in its head, and nothing to stand on.

## The fix message

A chat needs facts it can act on, so every problem comes with its place, the same place counted from the part's own origin, and a suggestion. Below that is a map from above in plain text, one letter per part, as many free chats cannot take a picture:

```text
   -6 ....CCCCCC...ABBBBBADDDDD........
   -3 ..MMCCCCCCLLLABBBBBADDDDD....MM..
    0 ..MMCCCCCLLLLABBBBBADDDDD....MMM.
Key: A = Market Square, B = Town Hall, C = Rose Cottage, ...
```

The message lists 12 problems at most, so it stays short enough for a free chat. The answer goes through the same repair and checking as any other AI answer.

## Results

| Build | Blocks come from | Problems | Time |
| --- | --- | --- | --- |
| Small test village | ChatGPT, free | 12 | 32 ms |
| Market village | ChatGPT, free | 5, then 0 after one fix message answered by Claude | 52 ms |
| Harbour village | Claude | 0 | 34 ms |
| Spruce treehouse | Example in this repo | 0 | 104 ms |
| Blossom Mountain sect | Example in this repo | 0 | 241 ms |

These are single runs on one PC, so read them as examples and not as a benchmark. The slowest world that was tried, the largest size with 24 full floors, took 1.3 seconds.

The last two examples did not start at 0. The checks found these bugs in this repo, which nobody had spotted by eye:

- **Roofs on nothing.** In the `hall` step, a gap of two blocks was left between the walls and the roof, so whole storeys floated.
- **Stairs you could not climb.** The railing of narrow `spiral` stairs was placed on the next step.
- **Loose supports.** The slanted beams under a small `tower` stopped one block short of the floor.
- **Lanterns hanging from nothing** in both big examples and in `ideas/lakeside-cabin.json`.

## Limits

- The overlap line is a judgement from a few builds. Two parts that only cut a corner off each other are not reported.
- Doors are found by walking, so a secret room with a bed in it is reported. The message tells the AI to leave things that are meant to be that way.
- It finds what is broken, not what is ugly. A build with 0 problems can still be dull.
- A chat can answer with a fix that breaks something else. The count goes up when that happens, and every change can be undone.

## Related work

Measuring a model's output and feeding the result back is an active research idea. [3D Building Generation in Minecraft via Large Language Models](https://arxiv.org/abs/2406.08751) has models write buildings as JSON and repairs the result, and [Text2BIM](https://arxiv.org/abs/2408.08054) uses a rule-based checker to guide models that design real buildings. AI Eyes is a small version of the idea for the browser, without an API.

## Try changing it

- Add a check for dark rooms, using the `light` value of blocks.
- Report houses without windows.
- Suggest the nearest free space for a part that overlaps.

Each check is one function that returns places, plus a few lines in `BS.inspect` that put it into words.
