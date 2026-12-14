// Writes the instructions that go to an AI. The lists of steps and blocks come from the code, so they are never out of date.
(function () {
  'use strict';
  const describe = (name, f) => {
    const kinds = { point: '[x,y,z]', points: '[[x,y,z],...]', block: 'block', flag: 'true/false', steps: '[steps]', number: `${f.min}-${f.max}`, choice: (f.options || []).join('|') };
    return `${name}${f.default === undefined ? '' : '?'}: ${kinds[f.type]}`;
  };

  const WHOLE = [
    'SHAPE OF THE JSON',
    '{"format":1,"name":"...","summary":"...","tags":["..."],',
    ' "world":{"size":[96,64,96],"terrain":"hills","seed":1,"clearing":22,"trees":0.5},',
    ' "parts":[{"name":"Tower","notes":"what it is for","at":[0,0,0],"build":[ steps ]}],',
    ' "tour":[{"part":"Tower","title":"...","text":"...","seconds":5},{"from":[x,y,z],"look":[x,y,z],"title":"...","text":"...","night":true}]}',
  ];
  const CHANGE = [
    'SHAPE OF THE JSON',
    'The build already exists. Send only what changes, never the whole build. Anything you leave out stays as it is.',
    '{"change":true,',
    ' "parts":[{"name":"Tower","add":[ steps ]},',
    '          {"name":"Garden","notes":"what it is for","at":[0,0,0],"build":[ steps ]}],',
    ' "remove":["Old shed"]}',
    '- "add" puts extra steps at the end of a part that exists. Best for small changes. Its steps are counted from that part\'s own "at". To take something away, add a step with block "air".',
    '- "build" makes a new part. If the name is already used, it replaces all of that part\'s steps.',
    '- To move a part, send its "name" and a new "at" only.',
    '- "remove" deletes whole parts. Leave it out if there are none.',
    '- You can also send a new "name", "summary", "tags", "world" or "tour". A "tour" must be the full list of stops, like {"part":"Tower","title":"...","text":"...","seconds":5} or {"from":[x,y,z],"look":[x,y,z],"title":"...","text":"...","night":true}.',
  ];

  BS.guideText = (changing = false) => [
    'You design builds for Block Sandbox, a 3D block viewer. Reply with one JSON object and nothing else.',
    '',
    ...(changing ? CHANGE : WHOLE),
    '',
    'RULES',
    '- x and z are 0 in the middle of the world. y goes up, and y = 0 is the first free space above the ground, so floors can sit at y = -1 or y = 0.',
    '- There are 20 layers of ground below y = 0, so cellars and tunnels can go down to y = -18.',
    '- World size is [width, height, depth]: width and depth 32 to 256, height 24 to 128.',
    '- The ground is level within "clearing" blocks of the middle. Keep builds inside it unless they should meet the hills.',
    '- Split the build into parts that each make sense alone (a room, a bridge, a garden). Each part gets its own materials list.',
    '- "at" moves a whole part, so its steps can use small numbers around 0.',
    '- Later steps and later parts replace earlier ones.',
    '- "block" can be one name, or a list to mix at random, like ["stone_bricks","cobble"].',
    '- "tour" is optional. Without it the viewer makes its own. A tour camera inside a room needs to be in empty space.',
    '- Make railings and fences with "box" or "line" so they have no gaps, and close every open side of a balcony or deck.',
    '- Before you answer, check that you did everything that was asked, and that each doorway goes through the wall and not next to it.',
    '- Aim for depth: corner posts, roof overhangs, windows, lanterns and furniture. Plain boxes look dull.',
    '',
    'LANDSCAPES',
    ...BS.terrains.all().map((t) => `- ${t.name}: ${t.help}`),
    '',
    'BUILD STEPS (a ? means optional)',
    ...BS.ops.all().map((o) => `- {"op":"${o.name}", ${Object.entries(o.fields).map(([n, f]) => describe(n, f)).join(', ')}}  ${o.help}`),
    '',
    `BLOCKS\n${BS.blocks.names().join(', ')}`,
  ].join('\n');

  // Leaves out everything that is set to its default, to keep prompts short.
  function shortStep(step) {
    const fields = BS.ops.get(step.op).fields, out = { op: step.op };
    for (const [name, value] of Object.entries(step)) {
      if (name === 'op' || JSON.stringify(value) === JSON.stringify(fields[name].default)) continue;
      out[name] = fields[name].type === 'steps' ? value.map(shortStep) : value;
    }
    return out;
  }
  const shortPart = (p) => ({ ...p, build: p.build.map(shortStep) });
  const shortStop = ({ seconds, night, ...stop }) => ({ ...stop, ...(seconds === 5 ? {} : { seconds }), ...(night ? { night } : {}) });
  BS.shortIdea = (idea) => ({ ...idea, parts: idea.parts.map(shortPart), tour: idea.tour.map(shortStop) });

  // Shows some parts in full and only says where the others are.
  function outline(idea, see) {
    const built = BS.build(idea).parts, full = idea.parts.filter((p, i) => see.parts.includes(i));
    const rest = idea.parts.map((p, i) => [p, built[i]]).filter((pair, i) => !see.parts.includes(i));
    return [
      `Name: ${idea.name}`, `World: ${JSON.stringify(idea.world)}`,
      full.length ? `\nPARTS SHOWN IN FULL\n${full.map((p) => JSON.stringify(shortPart(p))).join('\n')}` : '',
      rest.length ? '\nOTHER PARTS (you cannot see their steps, so use "add" on them and never "build". The space they fill is counted from the middle of the world)' : '',
      ...rest.map(([p, b]) => `- ${p.name}: at [${p.at}], ${b.total ? `fills [${b.min}] to [${b.max}]` : 'empty'}. ${p.notes}`),
      see.tour ? `\nTOUR\n${JSON.stringify(idea.tour.map(shortStop))}` : '\nThe tour is not shown. Do not send one.',
    ].filter(Boolean).join('\n');
  }

  // see: { parts: [numbers of the parts to show in full], tour: true or false }. Without it the AI gets everything.
  BS.promptFor = (idea, wish = '', see = null) => {
    const started = idea.parts.length > 0;
    return [
      BS.guideText(started), '',
      started ? 'CURRENT BUILD' : 'THE IDEA TO BUILD',
      !started ? `Name: ${idea.name}\nTags: ${idea.tags.join(', ') || 'none'}\nLandscape: ${idea.world.terrain}\n${idea.summary}` : see ? outline(idea, see) : JSON.stringify(BS.shortIdea(idea)),
      wish.trim() ? `\n${started ? 'WHAT I WANT CHANGED' : 'ALSO'}\n${wish.trim()}` : '',
      '', started ? 'Make that change now. Return only the JSON with "change":true and the parts that change.' : 'Build this now. Return only the JSON.',
    ].join('\n');
  };
})();
