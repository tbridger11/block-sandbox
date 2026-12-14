// Writes the instructions that go to an AI. The lists of steps and blocks come from the code, so they are never out of date.
(function () {
  'use strict';
  const describe = (name, f) => {
    if (f.type === 'block') return `${name}${f.default === undefined ? '' : '?'}`; // the most common kind, so it goes without saying
    const kinds = { point: 'xyz', points: '[xyz,xyz,...]', flag: 'true/false', steps: '[steps]', number: `${f.min}-${f.max}`, choice: (f.options || []).join('|') };
    return `${name}${f.default === undefined ? '' : '?'}: ${kinds[f.type]}`;
  };

  const WHOLE = [
    'SHAPE OF THE JSON',
    '{"format":1,"name":"...","summary":"...","tags":["..."],',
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
    '- "add" puts extra steps at the end of a part that exists. Its steps are counted from that part\'s own "at". To take something away, add a step with block "air".',
    '- "build" makes a new part. If the name is already used, it replaces all of that part\'s steps.',
    '- To move a part, send its "name" and a new "at" only.',
    '- "remove" deletes whole parts.',
    '- You can also send a new "name", "summary", "tags" or "tour". A "tour" must be the full list of stops, like {"part":"Tower","title":"...","text":"...","seconds":5} or with "from":[x,y,z],"look":[x,y,z],"night":true in place of "part".',
  ];

  BS.guideText = (changing = false) => [
    'You design builds for Block Sandbox, a 3D block viewer. Reply with one JSON object inside one ```json code block, and nothing else.',
    '',
    ...(changing ? CHANGE : WHOLE),
    '',
    'FORMAT',
    '- Always use a ```json code block. Outside one, copying breaks the JSON.',
    '- Write complete, valid JSON: straight double quotes around every name and text, no comments, no trailing commas.',
    '- Never shorten with "..." or "same as before". Where the shape above says steps, write the real steps.',
    '- If it would be very long, use fewer steps. "repeat", "house", "room", "tower" and "hall" do a lot in one step. A small finished build beats a cut off big one.',
    '',
    'RULES',
    '- x and z are 0 in the middle of the world. y goes up, and y = 0 is the first free space above the ground, so floors can sit at y = -1 or y = 0.',
    '- There are 20 layers of ground below y = 0, so cellars and tunnels can go down to y = -18.',
    '- THE WORLD at the end is already made, and you build on it. Use its numbers to find level land, and do not make land of your own.',
    '- Split the build into parts that each make sense alone (a room, a bridge, a garden). Each part gets its own materials list.',
    '- "at" moves a whole part, so its steps can use small numbers around 0.',
    '- Later steps and later parts replace earlier ones.',
    '- "block" can be one name, or a list to mix at random, like ["stone_bricks","cobble"].',
    ...(changing ? [] : ['- "tour" is optional. Without it the viewer makes its own. A tour camera inside a room needs to be in empty space.']),
    '- A floor at y = 0 fills y = 0, so doorways, furniture, people and animals inside start at y = 1.',
    '- Give every building its own ground. Work out where each one starts and ends ("at" plus its corners), and leave 5 free blocks between them, as roofs stick out 2.',
    '- Nothing should float. Posts go all the way from the floor up to the roof they hold.',
    '- Make railings and fences with "box" or "line" so they have no gaps, and close every open side of a balcony or deck.',
    '- Before you answer, check that you did everything that was asked, and that each doorway goes through the wall and not next to it.',
    '- Aim for depth: corner posts, roof overhangs, windows, lanterns and furniture.',
    '',
    'JOINING LAYERS (this goes wrong most often)',
    '- Make every house, inn or manor with one "house" step that lists all its wings in "boxes". It joins the walls, floors, stairs and roofs. Wings made of separate "room", "walls" or "roof" steps cut into each other.',
    '- "house", "room", "tower" and "hall" already have a floor, walls and a roof. Do not add a "roof" to them or let two of them overlap. Furnish them afterwards.',
    '- By hand, work out the levels first. Both corners count, so walls from y = 1 to y = 4 are 4 high. Floor at F, walls from F + 1 to T, next floor at T + 1.',
    '- A "roof" has the same x and z as the walls and starts at y = T + 1 - overhang. Give "ends" to close its triangles.',
    '- A "spiral" from a floor at F to one at N has its center at y = F + 1 and height N - F. Put it after both floors, as it cuts its own hole.',
    '- A "bridge" starts and ends at the y of the floors it joins.',
    ...(changing ? ['- If a house has gaps or roofs that cut into each other, do not patch it. Replace that part with a new "build": one "house" step with the same corners, then its furniture.'] : []),
    '',
    'BUILD STEPS',
    'Write each one as JSON, like {"op":"box","from":[0,0,0],"to":[4,0,4],"block":"stone"}. A ? means optional, xyz is a place like [0,0,0], and a name without a colon takes a block.',
    ...BS.ops.all().map((o) => `- ${o.name} {${Object.entries(o.fields).map(([n, f]) => describe(n, f)).join(', ')}} ${o.help}`),
    '',
    `BLOCKS (only these names exist)\n${BS.blocks.names().join(' ')}`,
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
      `Name: ${idea.name}`,
      full.length ? `\nPARTS SHOWN IN FULL\n${full.map((p) => JSON.stringify(shortPart(p))).join('\n')}` : '',
      rest.length ? '\nOTHER PARTS (you cannot see their steps, so use "add" on them and never "build". The space they fill is counted from the middle of the world)' : '',
      ...rest.map(([p, b]) => `- ${p.name}: at [${p.at}], ${b.total ? `fills [${b.min}] to [${b.max}]` : 'empty'}. ${p.notes}`),
      see.tour ? `\nTOUR\n${JSON.stringify(idea.tour.map(shortStop))}` : '\nThe tour is not shown. Do not send one.',
    ].filter(Boolean).join('\n');
  }

  // What to send back to the AI when its answer had mistakes. An answer that could not be read needs different advice from one with a wrong block.
  BS.fixFor = ({ errors, unread, cut }) => [
    cut ? 'Your answer was cut off before the end, so it could not be used.' : unread ? 'Your answer could not be read as JSON.' : 'Your JSON was read, but these things in it are wrong:',
    ...(cut ? [] : errors.map((e) => `- ${e}`)), '',
    cut ? 'Send the whole answer again, but shorter: use fewer steps, so that it fits in one message.' : 'Fix this and send the whole answer again, not only the fixed lines.',
    'Put it in one ```json code block with nothing else. Use straight double quotes, no comments and no "...".',
  ].join('\n');

  // see: { parts: [numbers of the parts to show in full], tour: true or false }. Without it the AI gets everything.
  BS.PROMPT_LIMIT = 16000; // longer prompts, in characters, can be too much for a free chat
  const noLand = ({ world, ...rest }) => rest;
  BS.promptFor = (idea, wish = '', see = null) => {
    const started = idea.parts.length > 0, described = Boolean(idea.summary || idea.tags.length);
    const first = described ? `Name: ${idea.name}\nTags: ${idea.tags.join(', ') || 'none'}\n${idea.summary}` : 'Give it a good name yourself.';
    const write = (land) => [
      BS.guideText(started), '',
      started ? 'CURRENT BUILD' : 'THE IDEA TO BUILD',
      !started ? first : see ? outline(idea, see) : JSON.stringify(noLand(BS.shortIdea(idea))),
      wish.trim() ? `\n${started ? 'WHAT I WANT CHANGED' : described ? 'ALSO' : 'WHAT I WANT'}\n${wish.trim()}` : '',
      '', `THE WORLD (already made)\n${land}`,
      '', started ? 'Make that change now. Return only one ```json code block with "change":true and the parts that change.' : 'Build this now. Return only one ```json code block.',
    ].join('\n');
    const versions = [2, 1, 0].map((detail) => write(BS.landFacts(idea.world, detail)));
    return versions.find((text) => text.length < BS.PROMPT_LIMIT) || versions[2];
  };
})();
