// Step two: builds on the world that was picked, with any AI chat.
// It works by copy and paste: say what you want, copy the prompt out, paste the answer back.
(function () {
  'use strict';
  const { el } = BS;
  const BIG = BS.PROMPT_LIMIT;

  BS.features.add('ai', {
    init(app) {
      app.slots.actions.prepend(el('button', { class: 'main', text: 'Build with AI', onclick: () => app.buildWithAI() }));

      // fix is a report from js/inspect.js. With it, the problems take the place of your own words.
      app.buildWithAI = (fix = null) => {
        const target = app.record;
        if (!target) return;
        const { idea } = target, started = idea.parts.length > 0, vague = !started && !idea.summary;
        const wish = el('textarea', { rows: 3, maxlength: 2000, placeholder: started ? 'Add a balcony to the top floor' : vague ? 'A lighthouse on the shore, with a spiral staircase and a keeper’s cottage…' : 'Anything to add? You can leave this empty' });
        const answer = el('textarea', { rows: 6, placeholder: 'Paste the whole answer here', spellcheck: 'false' });
        const asNew = el('input', { type: 'checkbox' });
        const problems = el('div', { role: 'alert' });

        // Big builds only: pick which parts the AI gets in full.
        const pickable = !fix && started && BS.promptFor(idea).length > BIG;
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
          if ((started || vague) && !wish.value.trim()) { wish.focus(); problems.replaceChildren(el('p', { class: 'problem', text: started ? 'Say what you want changed first.' : 'Say what you want to build first.' })); return; }
          problems.replaceChildren();
          await app.copy(BS.promptFor(idea, wish.value, see()), 'Prompt copied.');
          copy.textContent = 'Copied. Copy again';
        } });
        const build = () => {
          const result = BS.parse(answer.value, started ? idea : null, idea.world);
          if (!result.ok) {
            problems.replaceChildren(el('p', { class: 'problem', text: result.unread ? 'That answer could not be read:' : 'Nearly there. The AI got these things wrong:' }),
              el('ul', {}, result.errors.map((text) => el('li', { text }))),
              result.unread ? el('p', { text: 'First try copying it again with the copy button on the code block in the chat. If the same thing happens, send this message to the AI:' }) : el('p', { text: 'Send this message to the AI, then paste its new answer above:' }),
              el('button', { class: 'main', text: 'Copy message for the AI', onclick: () => app.copy(BS.fixFor(result), 'Copied. Paste it into the same chat.') }));
            answer.select();
            problems.scrollIntoView({ block: 'nearest' });
            return;
          }
          if (!app.keep(result.idea, asNew.checked ? undefined : target.id)) return;
          box.close();
          if (result.notes.length) app.toast(`Built. ${result.notes.slice(0, 3).join(' ')}${result.notes.length > 3 ? ` (and ${result.notes.length - 3} more)` : ''}`);
          const done = result.changed || `Updated “${result.idea.name}”.`;
          if (asNew.checked) app.toast(`Saved as a new idea. ${result.changed || ''}`.trim());
          else app.toast(done, { label: 'Undo', run: () => { BS.library.restore(target); app.open(target.id); } });
        };
        const send = (label, text) => el('button', { class: label === 'Same chat' ? 'main' : '', text: label, onclick: () => app.copy(text(), 'Copied. Paste it into the chat and send it.') });
        const broken = () => ({ parts: [...new Set(fix.problems.flatMap((p) => p.parts))], tour: false });
        const copyFix = fix && el('div', { class: 'row' },
          send('Same chat', () => BS.fixMessage(idea, app.result, fix)),
          send('New chat', () => { const words = BS.problemText(idea, app.result, fix); return BS.promptFor(idea, words, BS.promptFor(idea, words).length > BIG ? broken() : null); }));
        const step = (title, ...rest) => el('li', {}, el('strong', { text: title }), ...rest);
        const box = app.dialog(fix ? `Fix “${idea.name}” with AI` : started ? `Build “${idea.name}” with AI` : 'Step 2: build on it', el('div', { class: 'form' },
          el('ol', { class: 'steps' },
            fix ? null : step(started ? 'What should change?' : vague ? `What should stand on “${BS.worldTitle(idea.world)}”?` : 'Anything else it should know?', wish),
            pickable ? step('Tick the parts you want changed', el('p', { class: 'quiet', text: 'The AI sees those in full, and a short outline of the rest.' }), picker, size) : null,
            fix ? step('Copy the fix message, then paste it into your AI chat and send it', el('p', { class: 'quiet', text: 'Use “Same chat” for the one that made this build. “New chat” is longer, as it explains everything first.' }), copyFix)
              : step('Copy the prompt, then paste it into any AI chat and send it', copy),
            step('Copy the AI’s answer and paste it here', el('p', { class: 'quiet', text: 'Use the copy button in the corner of its code block. Selecting the text by hand can miss some of it.' }), answer)),
          started ? el('label', { class: 'check' }, asNew, 'Keep this build as it is and save the answer as a new idea') : null, problems),
        [el('button', { text: 'Cancel', onclick: () => box.close() }), el('button', { class: 'main', text: 'Check and build', onclick: build })]);
        wish.setAttribute('aria-label', 'What you want');
        answer.setAttribute('aria-label', 'AI answer');
      };
    },
  });
})();
