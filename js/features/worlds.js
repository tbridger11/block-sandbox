// Step one: the world. Pick a ready-made one, or let an AI copy yours from a screenshot. Step two is in js/features/ai.js.
(function () {
  'use strict';
  const { el } = BS;
  const PICTURE = [320, 200];

  // ---- The pictures on the cards. The app draws them itself, once for each visit. ----
  const pictures = new Map();
  let busy = false, shown = 'all'; // shown is the pack picked last
  function drawPictures() {
    if (busy) return;
    const waiting = BS.worlds.all().filter((w) => !pictures.has(w.name));
    if (!waiting.length) return;
    busy = true;
    const canvas = el('canvas', { width: PICTURE[0], height: PICTURE[1] });
    let renderer;
    try { renderer = new BS.Renderer(canvas); } catch (e) { busy = false; return; } // the cards still work without pictures
    const next = () => {
      // The ones on screen come first.
      const seen = waiting.findIndex((w) => [...document.querySelectorAll(`[data-world="${w.name}"]`)].some((img) => img.offsetParent));
      const card = waiting.splice(Math.max(0, seen), 1)[0];
      if (!card) {
        busy = false;
        const spare = renderer.gl.getExtension('WEBGL_lose_context'); // browsers only allow a few 3D views at once
        if (spare) spare.loseContext();
        return;
      }
      const [w, , d] = card.world.size, yaw = 0.75, pitch = 0.5, look = BS.direction(yaw, pitch), dist = Math.hypot(w, d) * 0.56;
      renderer.setWorld(BS.build(BS.check({ name: card.title, world: card.world }).idea).world);
      renderer.draw({ eye: look.map((v, k) => v * dist + (k === 1 ? 2 : 0)), yaw, pitch, fov: 50 }, 0, false);
      pictures.set(card.name, canvas.toDataURL('image/jpeg', 0.85));
      document.querySelectorAll(`[data-world="${card.name}"]`).forEach((img) => { img.src = pictures.get(card.name); });
      setTimeout(next, 0); // lets clicks through between two worlds
    };
    setTimeout(next, 60); // the pop-up comes first
  }

  BS.features.add('worlds', {
    init(app) {
      const change = el('button', { text: 'World', title: 'Change the world under this build', onclick: () => app.pickWorld(app.record) });

      // Puts a world under an idea, or starts a new idea on it.
      function use(world, name, record) {
        const checked = BS.check(record ? { ...record.idea, world } : { name, world });
        if (!checked.ok) { app.toast(checked.errors.join(' ')); return false; }
        const kept = app.keep(checked.idea, record ? record.id : undefined);
        if (!kept) return false;
        // On a wide screen the panel beside the world already says what comes next.
        if (record) app.toast('The world was changed.', { label: 'Undo', run: () => { BS.library.restore(record); app.open(record.id); } });
        else if (window.matchMedia('(max-width: 1000px)').matches) app.toast('Your world is ready. Next, build something on it.', { label: 'Build with AI', run: () => { if (app.record && app.record.id === kept.id) app.buildWithAI(); } });
        return true;
      }

      // With a record, the world under that idea is changed. Without one, a new idea starts.
      app.pickWorld = (record = null) => {
        const title = record ? `World under “${record.idea.name}”` : 'Step 1: pick a world';
        const choose = (card) => { if (use(card.world, card.title, record)) box.close(); };
        const draw = (card) => el('li', {}, el('button', { class: 'world', 'aria-current': record && record.idea.world.terrain === card.name ? 'true' : null, onclick: () => choose(card) },
          el('img', { 'data-world': card.name, alt: '', width: PICTURE[0], height: PICTURE[1], src: pictures.get(card.name) || 'data:,' }), el('strong', { text: card.title }), el('small', { text: card.text })));
        // One heading for each pack, and buttons to see only one of them.
        const groups = BS.packs.all().map((pack) => [pack.name, el('section', {}, el('h3', { text: pack.title }), el('ul', { class: 'worlds' }, BS.worlds.all().filter((w) => w.pack === pack.name).map(draw)))]);
        const filters = [{ name: 'all', title: 'All' }, ...BS.packs.all()].map((pack) => [pack.name, el('button', { text: pack.title, onclick: () => show(pack.name) })]);
        const show = (name) => {
          shown = name;
          groups.forEach(([pack, section]) => { section.hidden = name !== 'all' && name !== pack; });
          filters.forEach(([pack, button]) => button.setAttribute('aria-pressed', String(pack === name)));
        };
        show(record ? 'all' : shown);
        const box = app.dialog(title, el('div', { class: 'form' },
          el('button', { class: 'own', onclick: () => { box.close(); copyWorld(record); } }, el('strong', { text: 'Use a screenshot of my world' }), el('small', { text: 'Any AI chat that can see pictures turns it into land you can build on' })),
          el('p', { class: 'quiet', text: `Or pick one of ${BS.worlds.all().length} ready-made ones:` }),
          el('div', { class: 'packs', role: 'group', 'aria-label': 'World packs' }, filters.map(([, button]) => button)),
          groups.map(([, section]) => section)),
        [el('button', { text: 'Cancel', onclick: () => box.close() })]);
        box.classList.add('wide');
        drawPictures();
      };

      function copyWorld(record) {
        const now = record ? record.idea.world : null;
        const words = el('textarea', { rows: 2, maxlength: 2000, 'aria-label': 'What the picture does not show', placeholder: 'The river goes on behind the hill. I want to build on the beach.' });
        const answer = el('textarea', { rows: 5, placeholder: 'Paste the whole answer here', spellcheck: 'false', 'aria-label': 'AI answer' });
        const problems = el('div', { role: 'alert' });
        const copy = el('button', { class: 'main', text: 'Copy world prompt', onclick: async () => {
          await app.copy(BS.worldPrompt(words.value, now), 'Prompt copied. Add your screenshot to the same message.');
          copy.textContent = 'Copied. Copy again';
        } });
        const make = () => {
          const result = BS.parseWorld(answer.value);
          if (result.ok) {
            if (!use(result.world, result.name, record)) return;
            box.close();
            if (result.notes.length) app.toast(result.notes.slice(0, 3).join(' '));
            return;
          }
          problems.replaceChildren(el('p', { class: 'problem', text: result.unread ? 'That answer could not be read:' : 'Nearly there. The AI got these things wrong:' }),
            el('ul', {}, result.errors.map((text) => el('li', { text }))), el('p', { text: 'Send this message to the AI, then paste its new answer above:' }),
            el('button', { class: 'main', text: 'Copy message for the AI', onclick: () => app.copy(BS.fixFor(result), 'Copied. Paste it into the same chat.') }));
          answer.select();
          problems.scrollIntoView({ block: 'nearest' });
        };
        const step = (title, ...rest) => el('li', {}, el('strong', { text: title }), ...rest);
        const box = app.dialog('Step 1: copy your world', el('div', { class: 'form' },
          el('ol', { class: 'steps' },
            step('Take a screenshot of your world', el('p', { class: 'quiet', text: 'Stand high up and look down over the land, with the place you want to build on in the middle. Hide anything that shows your coordinates, server or name first, as the AI chat will see it.' })),
            step('Anything the picture does not show?', words, el('p', { class: 'quiet', text: 'You can leave this empty. Without a screenshot, describe the whole world here.' })),
            step('Copy the prompt, paste it into an AI chat, add your screenshot and send it', copy, el('p', { class: 'quiet', text: 'Your picture goes from you to the chat. This page never gets it.' })),
            step('Copy the AI’s answer and paste it here', answer)), problems),
        [el('button', { text: 'Back', onclick: () => { box.close(); app.pickWorld(record); } }), el('button', { class: 'main', text: 'Make the world', onclick: make })]);
      }

      BS.on('open', () => { if (!change.isConnected) app.slots.actions.firstChild.after(change); });
    },
  });
})();
