// The camera you steer by hand: drag to turn, scroll or pinch to zoom, right-drag or two fingers to move.
(function () {
  'use strict';
  const { clamp, smooth } = BS;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // The direction from what you look at, back to the eye.
  const direction = (yaw, pitch) => [Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)];
  const anglesTo = (eye, look) => {
    const d = eye.map((v, k) => v - look[k]);
    return { yaw: Math.atan2(d[0], d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) };
  };
  const nearestTurn = (from, to) => to + Math.round((from - to) / (2 * Math.PI)) * 2 * Math.PI;

  class Camera {
    constructor(canvas, changed) {
      Object.assign(this, { canvas, changed, target: [0, 8, 0], inside: false, fov: 50, yaw: 0.7, pitch: 0.45, dist: 70, enabled: true, flight: 0 });
      const pointers = new Map();
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('pointerdown', (e) => {
        BS.emit('grab');
        if (!this.enabled) return;
        this.flight++;
        canvas.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, [e.clientX, e.clientY]);
      });
      const drop = (e) => pointers.delete(e.pointerId);
      canvas.addEventListener('pointerup', drop);
      canvas.addEventListener('pointercancel', drop);
      canvas.addEventListener('pointermove', (e) => {
        const last = pointers.get(e.pointerId);
        if (!last || !this.enabled) return;
        const dx = e.clientX - last[0], dy = e.clientY - last[1];
        if (pointers.size === 2) {
          const other = [...pointers].find(([id]) => id !== e.pointerId)[1];
          const before = Math.hypot(last[0] - other[0], last[1] - other[1]), after = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
          this.zoom(before / Math.max(after, 1));
          this.pan(dx / 2, dy / 2);
        } else if (e.buttons & 2 || e.shiftKey) this.pan(dx, dy);
        else this.turn(-dx * 0.006, dy * 0.006);
        pointers.set(e.pointerId, [e.clientX, e.clientY]);
      });
      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (this.enabled) { this.flight++; this.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0012)); }
      }, { passive: false });
      canvas.addEventListener('keydown', (e) => {
        const keys = { ArrowLeft: () => this.turn(-0.1, 0), ArrowRight: () => this.turn(0.1, 0), ArrowUp: () => this.turn(0, 0.07), ArrowDown: () => this.turn(0, -0.07), '+': () => this.zoom(0.9), '=': () => this.zoom(0.9), '-': () => this.zoom(1.1) };
        if (!keys[e.key] || !this.enabled || e.ctrlKey || e.metaKey) return;
        e.preventDefault();
        this.flight++;
        keys[e.key]();
      });
    }
    // Standing in a room, the eye stays put: dragging looks around and zooming narrows the view.
    turn(yaw, pitch) {
      const way = this.inside ? -0.6 : 1, eye = this.inside && this.pose().eye;
      this.yaw += yaw * way;
      this.pitch = clamp(this.pitch + pitch * way, this.inside ? -1.4 : -0.5, 1.5);
      if (eye) { const d = direction(this.yaw, this.pitch); this.target = eye.map((v, k) => v - d[k] * this.dist); }
      this.changed();
    }
    zoom(by) {
      if (this.inside) this.fov = clamp(this.fov * by, 25, 90); else this.dist = clamp(this.dist * by, 2, 360);
      this.changed();
    }
    standAt(eye, look) {
      this.flight++;
      const { yaw, pitch } = anglesTo(eye, look), d = direction(yaw, pitch);
      Object.assign(this, { inside: true, fov: 72, yaw, pitch, dist: 1, target: eye.map((v, k) => v - d[k]) });
      this.changed();
    }
    pan(dx, dy) {
      if (this.inside) return;
      const k = (this.dist * 1.1) / this.canvas.clientHeight, c = Math.cos(this.yaw), s = Math.sin(this.yaw), up = Math.sin(this.pitch);
      this.target = [this.target[0] - dx * k * c - dy * k * s * up, this.target[1] + dy * k * Math.cos(this.pitch), this.target[2] + dx * k * s - dy * k * c * up].map((v) => clamp(v, -120, 120));
      this.changed();
    }
    pose() {
      const d = direction(this.yaw, this.pitch);
      return { eye: this.target.map((v, k) => v + d[k] * this.dist), yaw: this.yaw, pitch: this.pitch, fov: this.inside ? this.fov : 50 };
    }
    // Takes over from a fixed pose, such as a tour that was stopped.
    adopt(pose, dist = 20) {
      const d = direction(pose.yaw, pose.pitch);
      Object.assign(this, { inside: false, yaw: pose.yaw, pitch: clamp(pose.pitch, -0.5, 1.5), dist, target: pose.eye.map((v, k) => v - d[k] * dist) });
      this.changed();
    }
    flyTo({ target, yaw, pitch, dist }, ms = 900) {
      const flight = ++this.flight, from = { target: this.target, yaw: this.yaw, pitch: this.pitch, dist: this.dist }, began = performance.now();
      if (this.inside) { this.inside = false; ms = 0; } // step straight out instead of flying through a wall
      const end = nearestTurn(this.yaw, yaw);
      const frame = (now) => {
        if (flight !== this.flight) return;
        const raw = calm.matches || ms <= 0 ? 1 : clamp((now - began) / ms, 0, 1), t = smooth(0, 1, raw), mix = (a, b) => a + (b - a) * t;
        this.target = from.target.map((v, k) => mix(v, target[k]));
        this.yaw = mix(from.yaw, end);
        this.pitch = mix(from.pitch, pitch);
        this.dist = mix(from.dist, dist);
        this.changed();
        if (raw < 1) requestAnimationFrame(frame);
      };
      frame(ms <= 0 ? began : performance.now());
    }
  }

  // Finds a good spot to see a box from: tries a ring of places and keeps the one with the clearest view.
  function bestView(world, box, part, aspect = 1.6) {
    const mid = box.min.map((v, k) => (v + box.max[k]) / 2), size = box.max.map((v, k) => v - box.min[k]);
    const dist = Math.max(9, Math.hypot(...size) * 0.5 * 1.8 * Math.max(1, 1.2 / aspect));
    const samples = [mid];
    for (const a of [0.12, 0.88]) for (const b of [0.15, 0.85]) for (const c of [0.12, 0.88]) samples.push([a, b, c].map((t, k) => box.min[k] + size[k] * t));
    let best = null;
    for (let i = 0; i < 24; i++) for (const pitch of [0.2, 0.42, 0.75]) {
      const yaw = (i / 24) * 2 * Math.PI, d = direction(yaw, pitch), eye = mid.map((v, k) => v + d[k] * dist);
      if (eye[1] < world.groundAt(eye[0], eye[2]) + 2 || world.get(...eye.map(Math.floor))) continue;
      let seen = 0;
      for (const s of samples) {
        const hit = world.hit(eye, s);
        if (hit < 0 || (part === null ? world.owner[hit] > 0 : world.owner[hit] === part + 1)) seen++;
      }
      const score = seen - Math.abs(pitch - 0.42) * 2.2 + (Math.sin(yaw) * 0.52 + Math.cos(yaw) * 0.43) * 1.1; // prefers the sunny side
      if (!best || score > best.score) best = { score, target: mid, yaw, pitch, dist };
    }
    return best || { target: mid, yaw: 0.8, pitch: 1.1, dist };
  }

  Object.assign(BS, { Camera, bestView, direction, anglesTo, nearestTurn });
})();
