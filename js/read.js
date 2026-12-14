// Finds the JSON in an AI's answer and reads it, even when copying from a chat has damaged it.
// It puts up with curly quotes, missing or extra commas, comments, names without quotes and text around the JSON.
// Nothing is ever run as code. The result is plain data, and js/check.js still checks every field of it.
(function () {
  'use strict';
  const DEEPEST = 40, TRIES = 50;
  const DOUBLE = '"\u201c\u201d\u201e\u201f\u2033\u00ab\u00bb', SINGLE = '\'\u2018\u2019\u201a\u201b\u2032`';
  // Includes the invisible characters that chat apps add.
  const SPACE = /[\s\u00a0\u180e\u200b-\u200f\u2028-\u202f\u2060\ufeff]/;
  const ESCAPES = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' };
  const WORDS = { true: true, false: false, null: null, True: true, False: false, None: null, undefined: null };
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

  class Problem extends Error {
    constructor(message, pairs, cut = false) { super(message); Object.assign(this, { pairs, cut }); }
  }

  // Reads one object that starts at "start". Throws a Problem that says where it got stuck.
  function readObject(text, start, fixes) {
    let i = start, pairs = 0;
    const near = (at) => text.slice(Math.max(start, at - 25), at + 25).replace(/\s+/g, ' ').trim();
    const stuck = (message, at = i) => {
      if (at >= text.length) throw new Problem('The answer stops before it is finished, so part of the JSON is missing.', pairs, true);
      throw new Problem(`The JSON has a mistake near  ${near(at)}  (${message}).`, pairs);
    };

    function skip() {
      for (;;) {
        if (i < text.length && SPACE.test(text[i])) i++;
        else if (text.startsWith('```', i)) { i += 3; while (/[a-z]/i.test(text[i] || '')) i++; }
        else if (text.startsWith('//', i) || text.startsWith('/*', i)) {
          const line = text[i + 1] === '/', close = text.indexOf(line ? '\n' : '*/', i + 2), end = close < 0 ? text.length : close + (line ? 0 : 2);
          if (/\.\.\.|\u2026/.test(text.slice(i, end))) stuck('a comment was left where the real steps should be');
          fixes.add('comments');
          i = end;
        } else if (text[i] === '\\' && 'nrt'.includes(text[i + 1] || ' ')) { fixes.add('extra backslashes'); i += 2; }
        else if (text[i] === '\\' && /[[\]{}":,_\\]/.test(text[i + 1] || '') && !DOUBLE.includes(text[i + 1])) { fixes.add('extra backslashes'); i++; }
        else return;
      }
    }

    // A quote ends the text if what follows could come after a value. Otherwise it is a quote inside the text.
    function ends(at) {
      let newLine = false;
      for (; at < text.length && SPACE.test(text[at]); at++) if (text[at] === '\n') newLine = true;
      return newLine || at >= text.length || ',:}]'.includes(text[at]) || /^(\/[/*]|\\[nrt,:}\]]|["\u201c][\w ]{1,40}["\u201d]\s*:)/.test(text.slice(at, at + 60));
    }

    function readText() {
      const escaped = text[i] === '\\';
      if (escaped) { fixes.add('extra backslashes'); i++; }
      const opened = i, family = DOUBLE.includes(text[i]) ? DOUBLE : SINGLE;
      if (text[i] !== '"') fixes.add('quote marks');
      let out = '';
      for (i++; i < text.length; i++) {
        const c = text[i];
        if (c === '\\') {
          const next = text[i + 1] || '';
          if (escaped && family.includes(next) && ends(i + 2)) { i += 2; return out; }
          if (next === 'u' && /^[0-9a-f]{4}$/i.test(text.slice(i + 2, i + 6))) { out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16)); i += 5; continue; }
          out += Object.hasOwn(ESCAPES, next) ? ESCAPES[next] : next;
          i++;
        } else if (family.includes(c) && ends(i + 1)) {
          if (c !== '"') fixes.add('quote marks');
          i++;
          return out;
        } else out += c;
      }
      return stuck('a quote is never closed', /[}\]`]\s*$/.test(text) ? opened : text.length);
    }

    const quoted = () => { const c = text[i] === '\\' ? text[i + 1] : text[i]; return c !== undefined && (DOUBLE.includes(c) || SINGLE.includes(c)); };
    const word = () => { const found = /^[A-Za-z_$][\w$-]*/.exec(text.slice(i, i + 80)); if (found) i += found[0].length; return found && found[0]; };

    function readValue(depth) {
      skip();
      if (depth > DEEPEST) stuck('too many brackets inside each other');
      if (i >= text.length) stuck();
      if (text[i] === '{') return readPairs(depth);
      if (text[i] === '[') return readList(depth);
      if (quoted()) return readText();
      if (text.startsWith('...', i) || text[i] === '\u2026') stuck('"..." was left where the real steps should be');
      const number = /^[+\-\u2212]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(text.slice(i, i + 40));
      if (number) { i += number[0].length; return Number(number[0].replace('\u2212', '-')); }
      const plain = word();
      if (plain === null) return stuck('a value is missing');
      if (Object.hasOwn(WORDS, plain)) return WORDS[plain];
      fixes.add('quote marks');
      return plain;
    }

    // Moves past the comma between two things. Returns true at the closing bracket.
    function next(close, first) {
      let commas = 0;
      for (skip(); text[i] === ','; skip()) { i++; commas++; }
      if (i >= text.length) stuck();
      const done = text[i] === close;
      if (commas !== (first || done ? 0 : 1)) fixes.add('commas');
      if (done) i++;
      return done;
    }

    function readList(depth) {
      const out = [];
      for (i++; !next(']', !out.length);) {
        if (text[i] === '}') stuck('a ] is missing');
        out.push(readValue(depth + 1));
      }
      return out;
    }

    function readPairs(depth) {
      const entries = [];
      for (i++; !next('}', !entries.length);) {
        if (text[i] === ']') stuck('a } is missing');
        if (text.startsWith('...', i) || text[i] === '\u2026') stuck('"..." was left where the real steps should be');
        const name = quoted() ? readText() : word();
        if (name === null) stuck('a name in quotes was expected');
        skip();
        if (text[i] !== ':') stuck(`a : is missing after "${name.slice(0, 40)}"`);
        i++;
        entries.push([name, readValue(depth + 1)]);
        pairs++;
      }
      return Object.fromEntries(entries); // a name such as __proto__ stays plain data this way
    }

    const value = readPairs(0);
    return { value, end: i };
  }

  const KNOWN = ['parts', 'change', 'remove', 'world', 'tour', 'format'];
  const isBuild = (v) => KNOWN.some((k) => Object.hasOwn(v, k));
  const isPart = (v) => typeof v.name === 'string' && (Array.isArray(v.add) || Array.isArray(v.build));

  // Some chats copy an answer as formatted text: every line ends in a backslash, and spaces and quotes turn into codes like &#x20;
  const CODES = { '#x20': ' ', '#32': ' ', nbsp: ' ', '#xa0': ' ', '#160': ' ', '#x9': '\t', quot: '"', '#34': '"', '#x22': '"', apos: "'", '#39': "'", '#x27': "'", lt: '<', gt: '>', amp: '&' };
  const unformat = (text) => text.replace(/\\[ \t]*(?=\r?\n|$)/g, '').replace(/&(#x?[0-9a-f]{1,4}|[a-z]{2,4});/gi, (same, code) => (Object.hasOwn(CODES, code.toLowerCase()) ? CODES[code.toLowerCase()] : same));

  function strict(text) {
    try {
      const raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
      return isBuild(raw) || !isPart(raw) ? raw : null;
    } catch (e) { return null; }
  }

  // Returns { raw, notes } or { error }.
  BS.readAnswer = (answer) => {
    const given = String(answer), first = given.indexOf('{');
    if (first < 0) return { error: 'There is no JSON in that text. It should start with { and end with }.' };
    // Most answers are fine, so try the strict way first, then without the chat's formatting, then the patient way below.
    const asIs = strict(given);
    if (asIs) return { raw: asIs, notes: [] };
    const text = unformat(given), clean = text === given ? null : strict(text);
    if (clean) return { raw: clean, notes: ['Repaired the JSON first: chat formatting.'] };

    const found = [];
    let problem = null;
    for (let at = text.indexOf('{'), tries = 0; at >= 0 && tries < TRIES; tries++) {
      const fixes = new Set();
      try {
        const { value, end } = readObject(text, at, fixes);
        found.push({ value, fixes, size: end - at });
        at = text.indexOf('{', end);
      } catch (e) {
        if (!(e instanceof Problem)) throw e;
        problem = problem && problem.pairs ? problem : e;
        // Brackets in a sentence hold no names and values. Anything else is the real answer, so never pick pieces out of it.
        if (e.pairs || e.cut) break;
        at = text.indexOf('{', at + 1);
      }
    }
    if (problem && (problem.pairs || problem.cut)) return { error: problem.message, cut: problem.cut };
    const builds = found.filter((f) => isBuild(f.value)).sort((a, b) => b.size - a.size), parts = found.filter((f) => isPart(f.value));
    const best = builds[0] || (parts.length ? { value: { change: true, parts: parts.map((f) => f.value) }, fixes: new Set(parts.flatMap((f) => [...f.fixes])) } : found[0]);
    if (!best) return { error: problem.message, cut: problem.cut };
    const notes = [];
    if (best.fixes.size) notes.push(`Repaired the JSON first: ${[...best.fixes].join(', ')}.`);
    if (builds.filter((f) => isObject(f.value) && Array.isArray(f.value.parts) && f.value.parts.length).length > 1) notes.push('There was more than one build in that answer. Only the longest was used.');
    return { raw: best.value, notes };
  };
})();
