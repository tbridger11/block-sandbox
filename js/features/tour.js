// The video tour. Every idea gets one: its own stops if it has them, or one stop per part if not.
// The camera flies between stops, and fades instead when a wall is in the way.
(function () {
  'use strict';
  const { el, clamp, smooth } = BS;
  const mix = (a, b, t) => a + (b - a) * t;

  function stopsFor(app) {
    const { idea } = app.record, { parts, whole } = app.result;
    if (idea.tour.length) return idea.tour;
    return [
      { title: idea.name, text: idea.summary.slice(0, 240), seconds: 5 },
      ...parts.filter((p) => p.total).map((p) => ({ part: p.name, title: p.name, text: p.notes.slice(0, 240), seconds: 5 })),
      { title: 'Night falls', text: '', seconds: 6, night: true, box: whole },
    ];
  }

  // Works out the whole flight first, as a list of holds and moves with start times.
  function plan(app) {
    const { world, parts, whole } = app.result, steps = [];
    const stops = stopsFor(app).map((stop) => {
      const index = stop.part === undefined ? -1 : parts.findIndex((p) => p.name === stop.part);
      let pose;
      if (stop.from) {
        const eye = stop.from, angle = BS.anglesTo(eye, stop.look);
        pose = (t) => ({ eye, yaw: angle.yaw + (t - 0.5) * 0.1, pitch: angle.pitch, fov: 68 });
      } else {
        const view = BS.bestView(world, index < 0 ? whole : parts[index], index < 0 ? null : index, app.aspect());
        pose = (t) => {
          const yaw = view.yaw + (t - 0.5) * 0.3, d = BS.direction(yaw, view.pitch);
          return { eye: view.target.map((v, k) => v + d[k] * view.dist), yaw, pitch: view.pitch, fov: 50 };
        };
      }
      return { ...stop, pose };
    });

    let time = 0;
    const add = (length, step) => { steps.push({ ...step, start: time, length }); time += length; };
    stops.forEach((stop, i) => {
      add(stop.seconds, { stop, night: [stop.night, stop.night], at: (t) => ({ pose: stop.pose(t), fade: 0 }) });
      const next = stops[i + 1];
      if (!next) return;
      const a = stop.pose(1), b = next.pose(0), far = Math.hypot(...a.eye.map((v, k) => v - b.eye[k]));
      const yaw = BS.nearestTurn(a.yaw, b.yaw), night = [stop.night, next.night];
      const path = (lift) => (t) => a.eye.map((v, k) => {
        const middle = (v + b.eye[k]) / 2 + (k === 1 ? lift * 2 : 0);
        return (1 - t) * (1 - t) * v + 2 * t * (1 - t) * middle + t * t * b.eye[k];
      });
      const open = (route) => {
        for (let n = 0; n < 24; n++) if (world.hit(route(n / 24), route((n + 1) / 24)) >= 0) return false;
        return true;
      };
      const lift = [0, 5, 12, 22].find((l) => open(path(l)));
      if (lift === undefined) {
        add(1, { stop: next, night, at: (t) => ({ pose: t < 0.5 ? a : b, fade: 1 - Math.abs(t * 2 - 1) }) });
        return;
      }
      const route = path(lift), length = clamp(Math.max((far + lift) / 16, Math.abs(yaw - a.yaw) / 0.8), 1.8, 8);
      add(length, { stop: next, night, at: (raw) => {
        const t = smooth(0, 1, raw);
        return { pose: { eye: route(t), yaw: mix(a.yaw, yaw, t), pitch: mix(a.pitch, b.pitch, t), fov: mix(a.fov, b.fov, t) }, fade: 0 };
      } });
    });
    return { steps, length: time, stops: stops.length };
  }

  BS.features.add('tour', {
    init(app) {
      let flight = null, now = 0, playing = false, last = 0, nightBefore = 0;
      const title = el('strong'), text = el('span');
      const caption = el('div', { class: 'caption', 'aria-live': 'polite' }, title, text);
      const fade = el('div', { class: 'fade' });
      const play = el('button', { class: 'main', onclick: () => (playing ? pause() : resume()) });
      const seek = el('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Place in the tour', oninput: () => { show((seek.value / 1000) * flight.length); label(); } });
      const speed = el('select', { 'aria-label': 'Speed' }, [['0.6', 'Slow'], ['1', 'Normal'], ['1.7', 'Fast']].map(([value, t]) => el('option', { value, text: t })));
      speed.value = '1';
      const bar = el('div', { class: 'tourbar', hidden: true }, caption, el('div', { class: 'row' }, play, seek, speed, el('button', { text: 'Close tour', onclick: () => leave() })));
      app.slots.stage.append(fade, bar);
      const watch = el('button', { class: 'main', text: 'Watch tour', onclick: begin });
      app.slots.tools.prepend(watch);
      BS.on('open', () => { watch.hidden = !app.result || !app.result.parts.length; }); // there is nothing to show in an empty world

      const label = () => { play.textContent = playing ? 'Pause' : now >= flight.length ? 'Watch again' : 'Play'; };
      function show(time) {
        now = clamp(time, 0, flight.length);
        const step = flight.steps.find((s) => now < s.start + s.length) || flight.steps[flight.steps.length - 1];
        const t = clamp((now - step.start) / step.length, 0, 1), { pose, fade: dark } = step.at(t);
        app.pose = pose;
        app.night = mix(step.night[0] ? 1 : 0, step.night[1] ? 1 : 0, t);
        fade.style.opacity = dark;
        if (title.textContent !== step.stop.title) title.textContent = step.stop.title;
        if (text.textContent !== step.stop.text) text.textContent = step.stop.text;
        caption.hidden = !step.stop.title && !step.stop.text;
        seek.value = Math.round((now / flight.length) * 1000);
        app.redraw();
      }
      function tick(stamp) {
        if (!playing) return;
        const gap = Math.min(0.1, (stamp - last) / 1000);
        last = stamp;
        show(now + gap * Number(speed.value));
        if (now >= flight.length) pause(); else requestAnimationFrame(tick);
      }
      const pause = () => { playing = false; label(); };
      const resume = () => {
        if (now >= flight.length) now = 0;
        playing = true;
        last = performance.now();
        label();
        requestAnimationFrame(tick);
      };
      function begin() {
        if (!app.result) return;
        if (app.view.only !== null || app.view.top !== null) { app.view = { only: null, top: null }; app.refresh(); }
        flight = plan(app);
        app.tour = flight;
        nightBefore = app.night;
        app.camera.enabled = false;
        app.camera.flight++;
        app.slots.tools.hidden = true;
        bar.hidden = false;
        now = 0;
        show(0);
        resume();
        play.focus();
      }
      function leave(keepPlace) {
        if (!flight) return;
        const pose = app.pose;
        playing = false;
        flight = null;
        app.pose = null;
        app.night = nightBefore;
        app.camera.enabled = true;
        fade.style.opacity = 0;
        bar.hidden = true;
        app.slots.tools.hidden = false;
        if (keepPlace && pose) app.camera.adopt(pose);
        else if (app.result) app.lookHome(0);
      }
      BS.on('grab', () => leave(true));
      BS.on('open', () => leave(false));
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && flight) leave(false); });
    },
  });
})();
