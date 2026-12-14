// Connects any AI chat by copy and paste, in three steps: say what you want, copy the prompt out, paste the answer back.
(function () {
  'use strict';
  const { el } = BS;
  const BIG = 16000; // prompts longer than this many characters can be too much for a free chat

  BS.features.add('ai', {
    init(app) {
      app.slots.actions.prepend(el('button', { class: 'main', text: 'Build with AI', onclick: () => app.buildWithAI() }));

      app.buildWithAI = () => {
        const target = app.record;
        if (!target) return;
        const { idea } = target, started = idea.parts.length > 0;
        const wish = el('textarea', { rows: 3, maxlength: 2000, placeholder: started ? 'Add a balcony to the top floor' : 'Anything to add? You can leave this empty' });
        const answer = el('textarea', { rows: 6, placeholder: 'Paste the whole answer here', spellcheck: 'false' });
        const asNew = el('input', { type: 'checkbox' });
        const problems = el('div', { role: 'alert' });

        // Big builds only: pick which parts the AI gets in full.
        const pickable = started && BS.promptFor(idea).length > BIG;
        const boxes = pickable ? [...idea.parts.map((p) => p.name), 'The tour'].map((name) => ({ name, input: el('input', { type: 'checkbox' }) })) : [];
        const size = el('p', { class: 'quiet', role: 'status' });
        const see = () => (pickable ? { parts: idea.parts.map((p, i) => i).filter((i) => boxes[i].input.checked), tour: boxes[idea.parts.length].input.checked } : null);
        const showSize = () => {
          const long = BS.promptFor(idea, '', see()).length;
          size.textContent = `The prompt is about ${(Math.round(long / 100) * 100).toLocaleString()} characters.${long > BIG ? ' That may be too long for a free chat, so untick some parts if it struggles.' : ''}`;
        };
        const picker = pickable ? el('div', { class: 'picks', role: 'group', 'aria-label': 'Parts to show the AI' }, boxes.map((b) => el('label', { class: 'check' }, b.input, b.name))) : null;
        if (picker) { picker.addEventListener('change', showSize); showSize(); }

        const copy = el('button', { class: 'main', text: 'Copy prompt', onclick: async () => {
          if (started && !wish.value.trim()) { wish.focus(); problems.replaceChildren(el('p', { class: 'problem', text: 'Say what you want changed first.' })); return; }
          problems.replaceChildren();
          await app.copy(BS.promptFor(idea, wish.value, see()), 'Prompt copied.');
          copy.textContent = 'Copied. Copy again';
        } });
        const build = () => {
          const result = BS.parse(answer.value, started ? idea : null);
          if (!result.ok) {
            problems.replaceChildren(el('p', { class: 'problem', text: 'That did not build. Send these problems back to your AI:' }),
              el('ul', {}, result.errors.map((text) => el('li', { text }))),
              el('button', { text: 'Copy problems', onclick: () => app.copy(`Your JSON had these problems. Fix them and return your whole answer again as one JSON object:\n${result.errors.map((e) => `- ${e}`).join('\n')}`, 'Problems copied.') }));
            return;
          }
          if (!app.keep(result.idea, asNew.checked ? undefined : target.id)) return;
          box.close();
          if (result.notes.length) app.toast(`Built, with ${result.notes.length} small thing${result.notes.length === 1 ? '' : 's'} ignored: ${result.notes[0]}`);
          const done = result.changed || `Updated “${result.idea.name}”.`;
          if (asNew.checked) app.toast(`Saved as a new idea. ${result.changed || ''}`.trim());
          else app.toast(done, { label: 'Undo', run: () => { BS.library.restore(target); app.open(target.id); } });
        };
        const step = (title, ...rest) => el('li', {}, el('strong', { text: title }), ...rest);
        const box = app.dialog(`Build “${idea.name}” with AI`, el('div', { class: 'form' },
          el('ol', { class: 'steps' },
            step(started ? 'What should change?' : 'Anything else it should know?', wish),
            pickable ? step('Tick the parts you want changed', el('p', { class: 'quiet', text: 'The AI sees those in full, and a short outline of the rest.' }), picker, size) : null,
            step('Copy the prompt, then paste it into any AI chat and send it', copy),
            step('Copy the AI’s whole answer and paste it here', answer)),
          started ? el('label', { class: 'check' }, asNew, 'Keep this build as it is and save the answer as a new idea') : null, problems),
        [el('button', { text: 'Cancel', onclick: () => box.close() }), el('button', { class: 'main', text: 'Check and build', onclick: build })]);
        wish.setAttribute('aria-label', 'What you want');
        answer.setAttribute('aria-label', 'AI answer');
      };
    },
  });
})();
