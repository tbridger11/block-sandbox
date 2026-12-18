// Draws a world with WebGL. It turns blocks into triangles once, then only redraws when something changes.
(function () {
  'use strict';
  const { blocks, textures } = BS;

  const unit = (v) => { const n = Math.hypot(...v); return v.map((c) => c / n); };
  const SUN = unit([0.52, 0.74, 0.43]); // every part is above zero, which keeps the shadow walk simple
  const MOST = 1 << 26; // numbers in one world's triangles (256 MB). More than this could crash the tab
  const SIZE = 9; // numbers per corner: position 3, texture 2, layer, sky light, sun light, glow
  const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const SIDES = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
  const CREASE = [0.52, 0.7, 0.85, 1];
  const facing = (axis, dir) => (axis === 1 ? (dir > 0 ? 1 : 0.56) : axis === 0 ? 0.78 : 0.88);

  const CHUNK = 16; // the world is drawn in columns this wide, so changing one block only redraws the columns near it

  class Corners {
    constructor(size = 1 << 18) { this.data = new Float32Array(size); this.used = 0; }
    quad(points, uvs, layer, sky, sun, glow, from) {
      if (this.used + SIZE * 4 > this.data.length) {
        if (this.data.length >= MOST) throw new Error('This idea has too much detail to draw. Try a smaller build.');
        const bigger = new Float32Array(this.data.length * 2);
        bigger.set(this.data);
        this.data = bigger;
      }
      for (let k = 0; k < 4; k++) {
        const i = (k + from) % 4, o = this.used, d = this.data;
        d[o] = points[i][0]; d[o + 1] = points[i][1]; d[o + 2] = points[i][2];
        d[o + 3] = uvs[i][0]; d[o + 4] = uvs[i][1];
        d[o + 5] = layer; d[o + 6] = sky[i]; d[o + 7] = sun[i]; d[o + 8] = glow;
        this.used += SIZE;
      }
    }
  }

  // Light from lanterns spreads outwards and loses one step per block.
  function spreadLight({ cells, opaque, all, world: { w, h, d } }) {
    const layer = w * d, light = new Uint8Array(cells.length), queue = [];
    for (let i = 0; i < cells.length; i++) if (cells[i] && all[cells[i]].light) { light[i] = all[cells[i]].light; queue.push(i); }
    for (let n = 0; n < queue.length; n++) {
      const i = queue[n], next = light[i] - 1;
      if (next < 1) continue;
      const X = i % w, Z = Math.floor(i / w) % d, Y = Math.floor(i / layer);
      const spread = (ok, j) => { if (ok && !opaque[cells[j]] && light[j] < next) { light[j] = next; queue.push(j); } };
      spread(X > 0, i - 1); spread(X < w - 1, i + 1);
      spread(Z > 0, i - w); spread(Z < d - 1, i + w);
      spread(Y > 0, i - layer); spread(Y < h - 1, i + layer);
    }
    return light;
  }

  // Works out which blocks are shown and how far light spreads. Kept by the renderer, so one changed block is quick to redraw.
  // view.only shows the land and one part, and view.bare hides the land too. view.top hides everything above that height.
  function prepare(world, view) {
    const { w, h, d, oy, owner } = world, all = blocks.all();
    const cells = world.cells.slice(), layer = w * d;
    const only = view.only === null || view.only === undefined ? 0 : view.only + 1;
    const cut = view.top === null || view.top === undefined ? h : view.top + oy + 1;
    let highest = 0;
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i]) continue;
      const Y = Math.floor(i / layer);
      if ((only && owner[i] !== only && (owner[i] || view.bare)) || Y >= cut) cells[i] = 0;
      else highest = Y;
    }
    const ctx = { world, view, cells, highest, all, opaque: all.map((b) => (b.opaque ? 1 : 0)) };
    ctx.light = spreadLight(ctx);
    return ctx;
  }

  // Turns the blocks in columns x0 to x1 and z0 to z1 (counted from the world's corner) into triangles.
  function mesh({ world, cells, light, highest, all, opaque }, x0, x1, z0, z1) {
    const { w, h, d, ox, oy, oz } = world;
    const at = (X, Y, Z) => (X < 0 || Y < 0 || Z < 0 || X >= w || Y >= h || Z >= d ? 0 : cells[X + w * (Z + d * Y)]);
    const glowAt = (X, Y, Z) => (X < 0 || Y < 0 || Z < 0 || X >= w || Y >= h || Z >= d ? 0 : (light[X + w * (Z + d * Y)] / 14) ** 1.6);

    // Walks from a point towards the sun. Returns 1 if nothing is in the way.
    const gx = 1 / SUN[0], gy = 1 / SUN[1], gz = 1 / SUN[2];
    const sunny = (x, y, z) => {
      let X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
      let tx = (X + 1 - x) * gx, ty = (Y + 1 - y) * gy, tz = (Z + 1 - z) * gz;
      while (Y <= highest && X < w && Z < d) {
        if (opaque[at(X, Y, Z)]) return 0;
        if (tx < ty && tx < tz) { X++; tx += gx; } else if (ty < tz) { Y++; ty += gy; } else { Z++; tz += gz; }
      }
      return 1;
    };

    const solid = new Corners(1 << 14), clear = new Corners(1 << 12);
    const uv = (axis, p) => (axis === 0 ? [p[2], 1 - p[1]] : axis === 1 ? [p[0], p[2]] : [p[0], 1 - p[1]]);
    const out = (X, Y, Z, p) => [X + p[0] - ox, Y + p[1] - oy, Z + p[2] - oz];

    const smallBox = (X, Y, Z, b, box, glow, sun) => {
      for (const [axis, dir] of SIDES) {
        const u = (axis + 1) % 3, v = (axis + 2) % 3, points = [], uvs = [], s = facing(axis, dir), lit = dir > 0 ? SUN[axis] * sun : 0;
        for (const [i, j] of dir > 0 ? CORNERS : CORNERS.slice().reverse()) {
          const p = [0, 0, 0];
          p[axis] = dir > 0 ? box[axis + 3] : box[axis];
          p[u] = i ? box[u + 3] : box[u];
          p[v] = j ? box[v + 3] : box[v];
          uvs.push(uv(axis, b.turns ? p.map((c) => (c + 0.5) / 2.6) : p));
          points.push(out(X, Y, Z, p));
        }
        const face = box[6] ? textures.get(box[6]).id : b.faces[axis === 1 ? (dir > 0 ? 0 : 2) : 1];
        solid.quad(points, uvs, face, [s, s, s, s], [lit, lit, lit, lit], glow, 0);
      }
    };
    const turned = (box, times) => {
      let [x1, y1, z1, x2, y2, z2, texture] = box;
      for (let i = 0; i < times; i++) [x1, z1, x2, z2] = [1 - z2, x1, 1 - z1, x2];
      return [x1, y1, z1, x2, y2, z2, texture];
    };

    for (let Y = 0; Y <= highest; Y++) for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++) {
      const cell = cells[X + w * (Z + d * Y)];
      if (!cell) continue;
      const b = all[cell];
      if (!b.whole) {
        const glow = b.light ? 1.3 : glowAt(X, Y, Z), sun = sunny(X + 0.5, Y + 0.5, Z + 0.5);
        if (b.look === 'plant') {
          const uvs = [[0, 1], [1, 1], [1, 0], [0, 0]], s = [0.9, 0.9, 1, 1], lit = Array(4).fill(sun * 0.6);
          for (const [x1, z1, x2, z2] of [[0.12, 0.12, 0.88, 0.88], [0.12, 0.88, 0.88, 0.12]]) {
            const points = [[x1, 0, z1], [x2, 0, z2], [x2, 1, z2], [x1, 1, z1]].map((p) => out(X, Y, Z, p));
            solid.quad(points, uvs, b.faces[1], s, lit, glow, 0);
            solid.quad(points.slice().reverse(), uvs.slice().reverse(), b.faces[1], s, lit, glow, 0);
          }
        } else if (b.join) {
          smallBox(X, Y, Z, b, [0.38, 0, 0.38, 0.62, 1, 0.62], glow, sun);
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const near = at(X + dx, Y, Z + dz);
            if (!near || !(all[near].join || opaque[near])) continue;
            for (const y of [0.36, 0.74]) {
              smallBox(X, Y, Z, b, dx ? [dx > 0 ? 0.62 : 0, y, 0.44, dx > 0 ? 1 : 0.38, y + 0.16, 0.56] : [0.44, y, dz > 0 ? 0.62 : 0, 0.56, y + 0.16, dz > 0 ? 1 : 0.38], glow, sun);
            }
          }
        } else {
          const way = b.way !== undefined ? b.way : b.turns ? Math.floor(BS.hash(X, Y, Z) * 4) : 0;
          for (const box of b.boxes) smallBox(X, Y, Z, b, way ? turned(box, way) : box, glow, sun);
        }
        continue;
      }

      for (const [axis, dir] of SIDES) {
        const n = [X, Y, Z];
        n[axis] += dir;
        if (n[1] < 0) continue;
        const near = at(n[0], n[1], n[2]);
        if (opaque[near] || near === cell) continue;
        const u = (axis + 1) % 3, v = (axis + 2) % 3, points = [], uvs = [], sky = [], sun = [], s = facing(axis, dir);
        const block = (i, j) => { const m = [n[0], n[1], n[2]]; m[u] += i; m[v] += j; return opaque[at(m[0], m[1], m[2])]; };
        for (const [i, j] of dir > 0 ? CORNERS : CORNERS.slice().reverse()) {
          const p = [0, 0, 0];
          p[axis] = dir > 0 ? 1 : 0;
          p[u] = i;
          p[v] = j;
          points.push(out(X, Y, Z, p));
          uvs.push(uv(axis, p));
          // Corners tucked between blocks get darker.
          const a = block(i ? 1 : -1, 0), c = block(0, j ? 1 : -1);
          sky.push(s * CREASE[a && c ? 0 : 3 - a - c - block(i ? 1 : -1, j ? 1 : -1)]);
          if (dir < 0) sun.push(0);
          else {
            const q = [X + p[0], Y + p[1], Z + p[2]];
            q[axis] += 0.02;
            q[u] += i ? -0.12 : 0.12;
            q[v] += j ? -0.12 : 0.12;
            sun.push(SUN[axis] * sunny(q[0], q[1], q[2]));
          }
        }
        const turn = sky[0] + sky[2] + sun[0] + sun[2] < sky[1] + sky[3] + sun[1] + sun[3] ? 1 : 0;
        (b.look === 'clear' ? clear : solid).quad(points, uvs, b.faces[axis === 1 ? (dir > 0 ? 0 : 2) : 1], sky, sun, b.light ? 1.2 : glowAt(n[0], n[1], n[2]), turn);
      }
    }
    return { solid, clear };
  }

  const SKY_TONES = `
    const vec3 DAY_LOW = vec3(.75,.86,.95), DAY_HIGH = vec3(.36,.60,.90), NIGHT_LOW = vec3(.10,.14,.26), NIGHT_HIGH = vec3(.03,.05,.13);`;
  const BLOCK_VS = `#version 300 es
    layout(location=0) in vec3 p; layout(location=1) in vec2 uv; layout(location=2) in vec4 l;
    uniform mat4 m; uniform vec3 eye; out vec3 t; out vec3 v; out float far;
    void main(){ gl_Position = m*vec4(p,1.); t = vec3(uv,l.x); v = l.yzw; far = distance(p,eye); }`;
  const BLOCK_FS = `#version 300 es
    precision highp float; precision highp sampler2DArray;
    in vec3 t; in vec3 v; in float far; uniform sampler2DArray tex; uniform float night, cut, haze, fade; out vec4 o;${SKY_TONES}
    void main(){
      vec4 c = texture(tex,t); if (c.a < cut) discard;
      vec3 day = vec3(.56,.62,.72)*v.x + vec3(.82,.74,.58)*v.y;
      vec3 dark = vec3(.12,.15,.27)*v.x + vec3(.10,.13,.22)*v.y;
      vec3 light = mix(day,dark,night) + vec3(1.,.74,.42)*v.z*mix(.22,1.15,night);
      vec3 fog = mix(DAY_LOW,NIGHT_LOW,night);
      o = vec4(mix(c.rgb*light, fog, smoothstep(haze,haze*2.6,far)*.85), c.a*fade);
    }`;
  const SKY_VS = `#version 300 es
    uniform vec3 f, r, u; out vec3 dir;
    void main(){ vec2 q = vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); dir = f+r*q.x+u*q.y; gl_Position = vec4(q,1.,1.); }`;
  const SKY_FS = `#version 300 es
    precision highp float; in vec3 dir; uniform vec3 eye; uniform float night; out vec4 o;${SKY_TONES}
    float h(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
    void main(){
      vec3 d = normalize(dir); float up = clamp(d.y*2.2+.04,0.,1.);
      vec3 c = mix(mix(DAY_LOW,DAY_HIGH,up), mix(NIGHT_LOW,NIGHT_HIGH,up), night);
      if (d.y > .03) {
        float t = (110.-eye.y)/d.y; vec2 q = floor((eye.xz+d.xz*t)/12.);
        float n = (h(q)+h(q+vec2(1,0))+h(q+vec2(0,1))+h(q+vec2(1,1)))/4.;
        if (n > .6 && t > 0.) c = mix(c, mix(vec3(1.),vec3(.2,.24,.36),night), .75*clamp(1.-t/900.,0.,1.));
        vec2 s = floor(d.xz/(d.y+.35)*150.); if (h(s+7.) > .9965) c += night*.6*up;
      }
      o = vec4(c,1.);
    }`;

  // The red glow over problems. w is 1 for the one that was picked.
  const MARK_VS = `#version 300 es
    layout(location=0) in vec4 p; uniform mat4 m; out float pick;
    void main(){ gl_Position = m*vec4(p.xyz,1.); pick = p.w; }`;
  const MARK_FS = `#version 300 es
    precision highp float; in float pick; uniform float strong; out vec4 o;
    void main(){ o = vec4(mix(vec3(1.,.16,.1),vec3(.2,.55,1.),pick), strong*mix(.75,1.,pick)); }`;
  const MOST_MARKS = 12000;

  class Renderer {
    constructor(canvas) {
      const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
      if (!gl) throw new Error('This browser cannot show 3D (WebGL 2 is missing or turned off).');
      this.canvas = canvas;
      this.gl = gl;
      this.blockProgram = this.program(BLOCK_VS, BLOCK_FS);
      this.skyProgram = this.program(SKY_VS, SKY_FS);
      this.markProgram = this.program(MARK_VS, MARK_FS);
      this.marks = { vao: gl.createVertexArray(), buffer: gl.createBuffer(), points: 0 };
      gl.bindVertexArray(this.marks.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.marks.buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      this.empty = gl.createVertexArray();
      this.indexBuffer = gl.createBuffer();
      this.indexed = 0;
      this.chunks = [];
      this.ghost = this.makeChunk().layers[0];
      this.loadTextures();
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }

    program(vertex, fragment) {
      const { gl } = this, program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(`Shader problem: ${gl.getShaderInfoLog(shader)}`);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(`Shader problem: ${gl.getProgramInfoLog(program)}`);
      const spots = {}, count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < count; i++) { const { name } = gl.getActiveUniform(program, i); spots[name] = gl.getUniformLocation(program, name); }
      return { program, spots };
    }

    loadTextures() {
      const { gl } = this, list = textures.all(), target = gl.TEXTURE_2D_ARRAY;
      gl.bindTexture(target, gl.createTexture());
      gl.texStorage3D(target, 5, gl.RGBA8, 16, 16, list.length);
      list.forEach((t) => gl.texSubImage3D(target, 0, 0, 0, t.id, 16, 16, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(BS.pixels(t).buffer)));
      gl.generateMipmap(target);
      gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_LINEAR);
      gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    // One chunk holds two layers: solid blocks, and see-through ones drawn after them.
    makeChunk() {
      const { gl } = this;
      return { floats: 0, layers: [0, 1].map(() => {
        const vao = gl.createVertexArray(), buffer = gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        [[0, 3, 0], [1, 2, 3], [2, 4, 5]].forEach(([slot, count, offset]) => {
          gl.enableVertexAttribArray(slot);
          gl.vertexAttribPointer(slot, count, gl.FLOAT, false, SIZE * 4, offset * 4);
        });
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
        gl.bindVertexArray(null);
        return { vao, buffer, quads: 0 };
      }) };
    }

    // A see-through block at cell (x, y, z), showing where a block would go. Pass null to hide it.
    preview(cell, name) {
      const { gl } = this, corners = new Corners(1 << 10);
      if (cell) {
        const b = blocks.get(name), p0 = cell.map((v) => v - 0.002), size = 1.004;
        for (const [axis, dir] of SIDES) {
          const u = (axis + 1) % 3, v = (axis + 2) % 3, points = [], uvs = [], s = facing(axis, dir), lit = dir > 0 ? SUN[axis] : 0;
          for (const [i, j] of dir > 0 ? CORNERS : CORNERS.slice().reverse()) {
            const p = [0, 0, 0];
            p[axis] = dir > 0 ? 1 : 0;
            p[u] = i;
            p[v] = j;
            points.push(p.map((c, k) => p0[k] + c * size));
            uvs.push(axis === 0 ? [p[2], 1 - p[1]] : axis === 1 ? [p[0], p[2]] : [p[0], 1 - p[1]]);
          }
          corners.quad(points, uvs, b.faces[axis === 1 ? (dir > 0 ? 0 : 2) : 1], [s, s, s, s], [lit, lit, lit, lit], 0.15, 0);
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ghost.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, corners.data.subarray(0, corners.used), gl.DYNAMIC_DRAW);
      this.ghost.quads = corners.used / (SIZE * 4);
      this.makeIndex(this.ghost.quads);
    }

    makeIndex(most) {
      const { gl } = this;
      if (most <= this.indexed) return;
      const count = Math.max(most, this.indexed * 2), index = new Uint32Array(count * 6);
      for (let q = 0; q < count; q++) index.set([0, 1, 2, 0, 2, 3].map((n) => q * 4 + n), q * 6);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.indexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
      this.indexed = count;
    }

    fillChunk(k) {
      const { gl, ctx } = this, { w, d } = ctx.world, cx = k % this.across, cz = Math.floor(k / this.across), chunk = this.chunks[k];
      const built = mesh(ctx, cx * CHUNK, Math.min(w, (cx + 1) * CHUNK) - 1, cz * CHUNK, Math.min(d, (cz + 1) * CHUNK) - 1);
      this.floats += built.solid.used + built.clear.used - chunk.floats;
      chunk.floats = built.solid.used + built.clear.used;
      if (this.floats > MOST) throw new Error('This idea has too much detail to draw. Try a smaller build.');
      [built.solid, built.clear].forEach((corners, i) => {
        gl.bindBuffer(gl.ARRAY_BUFFER, chunk.layers[i].buffer);
        gl.bufferData(gl.ARRAY_BUFFER, corners.data.subarray(0, corners.used), gl.STATIC_DRAW);
        chunk.layers[i].quads = corners.used / (SIZE * 4);
      });
      this.makeIndex(Math.max(...chunk.layers.map((l) => l.quads)));
    }

    setWorld(world, view = {}) {
      const { gl } = this;
      this.ctx = prepare(world, view);
      this.haze = Math.hypot(world.w, world.d) * 1.2; // bigger worlds are seen from further away
      for (const chunk of this.chunks) for (const l of chunk.layers) { gl.deleteBuffer(l.buffer); gl.deleteVertexArray(l.vao); }
      this.across = Math.ceil(world.w / CHUNK);
      this.chunks = Array.from({ length: this.across * Math.ceil(world.d / CHUNK) }, () => this.makeChunk());
      this.floats = 0;
      this.chunks.forEach((c, k) => this.fillChunk(k));
    }

    // Redraws after the block at (x, y, z) changed in the world last given to setWorld. Only the chunks near it are redone.
    update(world, x, y, z) {
      const { ctx } = this, i = world.index(x, y, z);
      if (i < 0) return;
      if (!ctx || ctx.world !== world || (ctx.view.only ?? null) !== null || (ctx.view.top ?? null) !== null) { this.setWorld(world, ctx ? ctx.view : {}); return; }
      const { w, h, d, ox, oy, oz } = world, X = x + ox, Y = y + oy, Z = z + oz, before = ctx.light, old = ctx.cells[i];
      ctx.cells[i] = world.cells[i];
      if (ctx.cells[i]) ctx.highest = Math.max(ctx.highest, Y);
      // Light reaches at most 14 blocks, so it only needs working out again with a lantern that close.
      let lit = ctx.all[old].light || ctx.all[ctx.cells[i]].light;
      for (let j = Math.max(0, Y - 14); j <= Math.min(h - 1, Y + 14) && !lit; j++) for (let k = Math.max(0, Z - 14); k <= Math.min(d - 1, Z + 14) && !lit; k++) {
        for (let m = Math.max(0, X - 14), row = w * (k + d * j); m <= Math.min(w - 1, X + 14); m++) if (ctx.all[ctx.cells[m + row]].light) { lit = true; break; }
      }
      if (lit) ctx.light = spreadLight(ctx);
      // Its neighbours, and the shadow it casts away from the sun (towards -x and -z), may change too.
      const box = [X - 24, X + 1, Z - 24, Z + 1];
      for (let j = 0; lit && j < before.length; j++) {
        if (before[j] === ctx.light[j]) continue;
        const jx = j % w, jz = Math.floor(j / w) % d;
        box[0] = Math.min(box[0], jx - 1); box[1] = Math.max(box[1], jx + 1); box[2] = Math.min(box[2], jz - 1); box[3] = Math.max(box[3], jz + 1);
      }
      const span = (a, b, size) => [Math.max(0, Math.floor(a / CHUNK)), Math.min(Math.ceil(size / CHUNK) - 1, Math.floor(b / CHUNK))];
      const [ax, bx] = span(box[0], box[1], w), [az, bz] = span(box[2], box[3], d);
      for (let cz = az; cz <= bz; cz++) for (let cx = ax; cx <= bx; cx++) this.fillChunk(cx + cz * this.across);
    }

    // Puts a glowing skin around groups of blocks. picked is the number of the group that stands out.
    mark(world, groups, picked = null) {
      const { gl } = this, { w, d, ox, oy, oz } = world, kind = new Map(), data = [];
      const order = picked === null ? groups : [groups[picked], ...groups];
      order.forEach((cells, n) => { for (const i of cells) if (kind.size < MOST_MARKS && !kind.has(i)) kind.set(i, picked !== null && n === 0 ? 1 : 0); });
      for (const [i, pick] of kind) {
        const spot = [i % w, Math.floor(i / (w * d)), Math.floor(i / w) % d], next = [1, w * d, w];
        for (const [axis, dir] of SIDES) {
          if (kind.has(i + next[axis] * dir)) continue;
          const u = (axis + 1) % 3, v = (axis + 2) % 3;
          const corners = (dir > 0 ? CORNERS : CORNERS.slice().reverse()).map(([a, b]) => {
            const p = [0, 0, 0];
            p[axis] = dir > 0 ? 1.03 : -0.03;
            p[u] = a ? 1.03 : -0.03;
            p[v] = b ? 1.03 : -0.03;
            return [spot[0] + p[0] - ox, spot[1] + p[1] - oy, spot[2] + p[2] - oz, pick];
          });
          for (const k of [0, 1, 2, 0, 2, 3]) data.push(...corners[k]);
        }
      }
      this.marks.points = data.length / 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.marks.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    }

    // pose is { eye, yaw, pitch, fov }. yaw and pitch point from what you look at back to the eye.
    draw(pose, night, marks = true) {
      const { gl, canvas } = this, ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio)), height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.isConnected && (canvas.width !== width || canvas.height !== height)) { canvas.width = width; canvas.height = height; }
      gl.viewport(0, 0, canvas.width, canvas.height);

      const { eye, yaw, pitch } = pose, cp = Math.cos(pitch), aspect = canvas.width / canvas.height;
      const f = [-cp * Math.sin(yaw), -Math.sin(pitch), -cp * Math.cos(yaw)];
      const r = [Math.cos(yaw), 0, -Math.sin(yaw)];
      const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
      const tall = Math.tan((pose.fov * Math.PI) / 360), wide = tall * aspect, near = 0.1, far = 900;
      const A = (far + near) / (far - near), B = (2 * far * near) / (far - near), dot = (a) => a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2];
      const matrix = new Float32Array([
        r[0] / wide, u[0] / tall, f[0] * A, f[0],
        r[1] / wide, u[1] / tall, f[1] * A, f[1],
        r[2] / wide, u[2] / tall, f[2] * A, f[2],
        -dot(r) / wide, -dot(u) / tall, -dot(f) * A - B, -dot(f),
      ]);

      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const sky = this.skyProgram;
      gl.useProgram(sky.program);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(this.empty);
      gl.uniform3fv(sky.spots.f, f);
      gl.uniform3fv(sky.spots.r, r.map((c) => c * wide));
      gl.uniform3fv(sky.spots.u, u.map((c) => c * tall));
      gl.uniform3fv(sky.spots.eye, eye);
      gl.uniform1f(sky.spots.night, night);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);

      const { program, spots } = this.blockProgram;
      gl.useProgram(program);
      gl.uniformMatrix4fv(spots.m, false, matrix);
      gl.uniform3fv(spots.eye, eye);
      gl.uniform1f(spots.night, night);
      gl.uniform1f(spots.haze, this.haze || 160);
      gl.uniform1f(spots.fade, 1);
      [0, 1].forEach((i) => {
        if (i) { gl.enable(gl.BLEND); gl.depthMask(false); }
        gl.uniform1f(spots.cut, i ? 0.02 : 0.4);
        for (const chunk of this.chunks) {
          const layer = chunk.layers[i];
          if (!layer.quads) continue;
          gl.bindVertexArray(layer.vao);
          gl.drawElements(gl.TRIANGLES, layer.quads * 6, gl.UNSIGNED_INT, 0);
        }
        if (i) { gl.disable(gl.BLEND); gl.depthMask(true); }
      });
      if (this.ghost.quads) {
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        gl.uniform1f(spots.fade, 0.5);
        gl.uniform1f(spots.cut, 0.02);
        gl.bindVertexArray(this.ghost.vao);
        gl.drawElements(gl.TRIANGLES, this.ghost.quads * 6, gl.UNSIGNED_INT, 0);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      }
      // Drawn twice: faintly through whatever is in front, then bright where it can be seen.
      if (marks && this.marks.points) {
        const { program: glow, spots: at } = this.markProgram;
        gl.useProgram(glow);
        gl.uniformMatrix4fv(at.m, false, matrix);
        gl.bindVertexArray(this.marks.vao);
        gl.enable(gl.BLEND);
        gl.depthMask(false);
        for (const [test, strong] of [[gl.GREATER, 0.3], [gl.LEQUAL, 0.62]]) {
          gl.depthFunc(test);
          gl.uniform1f(at.strong, strong);
          gl.drawArrays(gl.TRIANGLES, 0, this.marks.points);
        }
        gl.depthFunc(gl.LESS);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null);
    }
  }

  BS.Renderer = Renderer;
})();
