// Build by hand: fly around the world and place or remove blocks one at a time.
// What you place is kept as one part, "Placed by hand", made of "blocks" steps. So it is saved,
// exported and shared like everything else, and an AI that changes the idea sees it too.
(function () {
  'use strict';
  const { el, blocks, clamp } = BS;
  const PART = 'Placed by hand', REACH = 12, AIR = 4, SPEED = 12, FAST = 3, LOOK = 0.0028, CHUNK = 3000;

  // Follows a ray from the eye and returns the first block it meets, and the empty cell just before it.
  function aim(world, eye, dir) {
    const cell = eye.map(Math.floor), step = dir.map(Math.sign);
    const gap = dir.map((v) => (v ? Math.abs(1 / v) : Infinity));
    const next = dir.map((v, k) => (v > 0 ? (cell[k] + 1 - eye[k]) * gap[k] : v < 0 ? (eye[k] - cell[k]) * gap[k] : Infinity));
    let before = null;
    for (let travelled = 0; travelled <= REACH;) {
      const b = world.get(...cell);
      if (b && blocks.all()[b].name !== 'water') return { cell: cell.slice(), before, i: world.index(...cell) };
      before = cell.slice();
      const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
      travelled = next[k];
      cell[k] += step[k];
      next[k] += gap[k];
    }
    return null;
  }

  BS.features.add('fly', {
    init(app) {
      const { canvas, camera } = app, stage = app.slots.stage;
      let flying = false, id = null, locked = false, noLock = false, picking = false;
      let hand = new Map(); // "x,y,z" to block name. "air" removes a block of the land or of another part
      let saveTimer = 0, last = 0, target = null, last2 = null;
      const held = new Set();

      const button = el('button', { class: 'fly', text: 'Fly and build', 'aria-pressed': 'false', title: 'Fly around and place blocks by hand (F)', onclick: () => (flying ? stop() : start()) });
      const help = el('div', { class: 'flyhelp', hidden: true },
        el('p', {}, 'Move the mouse to look. ', el('b', { text: 'Esc' }), ' gives the mouse back, and a click takes it again.'),
        el('p', { text: 'WASD to move · Space up · Shift down · hold Q to go fast' }),
        el('p', { text: 'Left click places · Right click (or Alt + click) removes · Middle click copies a block' }),
        el('p', { text: '1 to 9 or the wheel picks a slot · E shows every block · F stops flying' }));
      const cross = el('div', { class: 'crosshair', hidden: true, 'aria-hidden': 'true' });
      app.slots.tools.prepend(button);
      stage.append(cross, help);

      // ---- The "Placed by hand" part ----
      const readHand = () => {
        hand = new Map();
        const part = app.record.idea.parts.find((p) => p.name === PART);
        if (part) for (const step of part.build) if (step.op === 'blocks') for (const p of step.points) hand.set(p.join(','), step.block);
      };
      const handPart = () => {
        const byBlock = new Map();
        for (const [key, block] of hand) {
          if (!byBlock.has(block)) byBlock.set(block, []);
          byBlock.get(block).push(key.split(',').map(Number));
        }
        const build = [];
        for (const [block, points] of byBlock) for (let k = 0; k < points.length; k += CHUNK) build.push({ op: 'blocks', block, points: points.slice(k, k + CHUNK) });
        return build.length ? { name: PART, notes: 'Blocks placed and removed by hand.', at: [0, 0, 0], build } : null;
      };
      // Saves without rebuilding the world, which is already up to date.
      const save = () => {
        clearTimeout(saveTimer);
        saveTimer = 0;
        const record = BS.library.get(id);
        if (!record) return true;
        const { idea } = record, part = handPart();
        const parts = [...idea.parts.filter((p) => p.name !== PART), ...(part ? [part] : [])]; // kept last, so it wins
        const checked = BS.check({ ...idea, parts });
        if (!checked.ok) { app.toast(`Could not save the blocks: ${checked.errors[0]}`); return false; }
        try {
          const kept = BS.library.save(checked.idea, id);
          if (app.record && app.record.id === id) app.record = kept;
        } catch (e) { app.toast(e.message); return false; }
        return true;
      };
      const ownerOfHand = () => {
        const i = app.record.idea.parts.findIndex((p) => p.name === PART);
        return Math.min(255, (i >= 0 ? i : app.record.idea.parts.length) + 1);
      };

      const change = (cell, block) => {
        const { world } = app.result;
        if (world.index(...cell) < 0) { app.toast('That is outside the world.'); return; }
        world.set(...cell, blocks.get(block).id, ownerOfHand());
        hand.set(cell.join(','), block);
        app.changed(...cell);
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 800);
      };

      // ---- Looking and aiming ----
      const forward = () => BS.direction(camera.yaw, camera.pitch).map((v) => -v);
      const eye = () => camera.pose().eye;
      const look = (dx, dy) => {
        const at = eye();
        camera.yaw -= dx * LOOK;
        camera.pitch = clamp(camera.pitch + dy * LOOK, -1.5, 1.5);
        const d = BS.direction(camera.yaw, camera.pitch);
        camera.target = at.map((v, k) => v - d[k] * camera.dist);
        aimAgain();
        app.redraw();
      };
      // target is the block you look at. spot is where a new block would go: in front of that block,
      // or in mid-air a few blocks ahead when nothing is in reach, so you can build in the sky too.
      let spot = null;
      const aimAgain = () => {
        const world = app.result && app.result.world;
        target = world ? aim(world, eye(), forward()) : null;
        spot = target ? target.before : null;
        if (world && !target) {
          const ahead = eye().map((v, k) => Math.floor(v + forward()[k] * AIR));
          spot = world.index(...ahead) >= 0 && !world.get(...ahead) ? ahead : null;
        }
        app.preview(spot, app.hotbar.block());
      };
      const act = (kind) => {
        aimAgain();
        if (kind === 'place') {
          if (!spot) return;
          change(spot, app.hotbar.block());
          app.hotbar.swing();
        } else if (target && kind === 'remove') { change(target.cell, 'air'); app.hotbar.swing(); }
        else if (target) app.hotbar.put(blocks.all()[app.result.world.get(...target.cell)].name);
        aimAgain();
      };
      BS.on('held', () => { if (flying) aimAgain(); });

      // ---- Moving ----
      const move = (now) => {
        if (!flying) return;
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const f = [-Math.sin(camera.yaw), -Math.cos(camera.yaw)], r = [Math.cos(camera.yaw), -Math.sin(camera.yaw)];
        const ahead = held.has('w') - held.has('s'), side = held.has('d') - held.has('a'), up = held.has(' ') - held.has('shift');
        if ((ahead || side || up) && !picking) {
          const speed = SPEED * (held.has('q') ? FAST : 1) * dt, { w, h, d } = app.result.world;
          const at = eye(), to = [at[0] + (f[0] * ahead + r[0] * side) * speed, at[1] + up * speed, at[2] + (f[1] * ahead + r[1] * side) * speed];
          const kept = [clamp(to[0], -w / 2 - 20, w / 2 + 20), clamp(to[1], -18, h + 20), clamp(to[2], -d / 2 - 20, d / 2 + 20)];
          camera.target = camera.target.map((v, k) => v + kept[k] - at[k]);
          aimAgain();
          app.redraw();
        }
        requestAnimationFrame(move);
      };

      // ---- Starting and stopping ----
      function start() {
        if (!app.result || flying) return;
        if (app.view.only !== null || app.view.top !== null) { app.view = { only: null, top: null }; app.refresh(); }
        flying = true;
        id = app.record.id;
        readHand();
        // Starts a short way back from whatever was in the middle of the view, so there is something in reach.
        const { w, h, d } = app.result.world, back = BS.direction(camera.yaw, camera.pitch);
        const at = camera.inside ? eye() : camera.target.map((v, k) => v + back[k] * Math.min(camera.dist, 14));
        const from = [clamp(at[0], -w / 2, w / 2), clamp(at[1], -18, h - 22), clamp(at[2], -d / 2, d / 2)];
        if (app.result.world.get(...from.map(Math.floor))) from[1] = Math.max(from[1], app.result.world.groundAt(from[0], from[2]) + 3);
        const ahead = forward();
        camera.standAt(from, from.map((v, k) => v + ahead[k]));
        camera.enabled = false;
        button.textContent = 'Stop flying';
        button.setAttribute('aria-pressed', 'true');
        stage.classList.add('flying');
        app.hotbar.show(true);
        help.hidden = cross.hidden = false;
        canvas.focus();
        grab();
        last = performance.now();
        requestAnimationFrame(move);
        aimAgain();
      }
      function stop() {
        if (!flying) return;
        flying = false;
        held.clear();
        if (document.pointerLockElement === canvas) document.exitPointerLock();
        if (saveTimer) save();
        const pose = camera.pose();
        camera.enabled = true;
        button.textContent = 'Fly and build';
        button.setAttribute('aria-pressed', 'false');
        stage.classList.remove('flying');
        app.hotbar.show(false);
        help.hidden = cross.hidden = true;
        app.preview(null);
        if (app.record && app.record.id === id) { // brings the materials lists up to date
          app.open(id, { keepCamera: true });
          camera.adopt(pose, 12);
        }
      }

      // ---- Mouse ----
      // The mouse is locked to the view, so moving it looks around with no button held, like most games.
      // If the browser will not lock it, moving it over the view still looks around and clicks still build.
      const grab = () => {
        if (locked || noLock) return;
        let asked;
        try { asked = canvas.requestPointerLock(); } catch (e) { noLock = true; return; }
        if (asked && asked.catch) asked.catch(() => { noLock = true; });
        setTimeout(() => { if (flying && !locked) noLock = true; }, 500);
      };
      document.addEventListener('pointerlockchange', () => {
        locked = document.pointerLockElement === canvas;
        if (locked) noLock = false;
        help.classList.toggle('small', locked);
      });
      document.addEventListener('pointerlockerror', () => { noLock = true; });
      const kind = (e) => (e.button === 2 || e.altKey ? 'remove' : e.button === 1 ? 'copy' : 'place');
      canvas.addEventListener('pointerdown', (e) => {
        if (!flying) return;
        e.preventDefault();
        if (locked || noLock) act(kind(e));
        else grab(); // after Esc, the first click takes the mouse back
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!flying) return;
        if (locked) look(e.movementX, e.movementY);
        else if (noLock) {
          if (last2) look(e.clientX - last2[0], e.clientY - last2[1]);
          last2 = [e.clientX, e.clientY];
        }
      });
      canvas.addEventListener('pointerleave', () => { last2 = null; });
      canvas.addEventListener('wheel', (e) => { if (flying && !picking) app.hotbar.step(Math.sign(e.deltaY)); });

      // ---- Keys ----
      const typing = (e) => e.target.closest && e.target.closest('input, textarea, select, dialog');
      document.addEventListener('keydown', (e) => {
        if (typing(e) || e.ctrlKey || e.metaKey) return;
        const key = e.key.toLowerCase();
        if (key === 'f') { e.preventDefault(); if (flying) stop(); else if (document.activeElement === canvas) start(); return; }
        if (!flying) return;
        if (/^[1-9]$/.test(key)) { app.hotbar.choose(Number(key) - 1); return; }
        if (key === 'e') { e.preventDefault(); if (document.pointerLockElement) document.exitPointerLock(); app.hotbar.open(); return; }
        if (['w', 'a', 's', 'd', ' ', 'shift', 'q'].includes(key)) { e.preventDefault(); held.add(key); }
      });
      document.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
      window.addEventListener('blur', () => held.clear());
      BS.on('picker', (open) => { picking = open; held.clear(); });

      // Another idea, a tour or a world change takes the camera back.
      BS.on('open', (record) => { if (flying && (!record || record.id !== id)) stop(); });
      window.addEventListener('beforeunload', () => { if (saveTimer) save(); });
      app.fly = { start, stop, flying: () => flying };
    },
  });
})();
