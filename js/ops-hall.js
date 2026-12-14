// An old East Asian hall with wide, stepped roofs. It makes houses, temples, gates and pagodas.
(function () {
  'use strict';
  const { ops } = BS, { point, block, number, choice, sort } = BS.fields;
  const TILES = ['slate_tiles', 'slate_tiles', 'slate_tiles', 'slate_tiles', 'slate_tiles', 'slate_cobble'];

  ops.add('hall', {
    help: 'a finished old Japanese or Chinese style hall: raised floor, posts, paper screens, a veranda and wide tiled roofs with raised corners. from and to are opposite corners of the walls and the y of from is the floor, which should be one above the ground. tiers stacks smaller storeys on top (4 or 5 on a square makes a pagoda, 2 makes a grand hall). top is a gable ridge along axis, or a point. door cuts a doorway in the middle of that side',
    fields: {
      from: point(), to: point(), height: number(3, 10, 4), tiers: number(1, 6, 1), axis: choice(['x', 'z'], 'x'), top: choice(['gable', 'point'], 'gable'), door: choice(['+z', '-z', '+x', '-x', 'none'], '+z'),
      veranda: number(0, 4, 1), eave: number(1, 4, 2), wall: block('plaster'), screen: block('screen'), post: block('dark_log'), floor: block('planks'), deck: block('dark_planks'), roof: block(TILES), edge: block('slate_bricks'), gable: block('plaster'), lamp: block('paper_lantern'),
    },
    run(o, { put, fill }) {
      const [a, b] = sort(o.from, o.to), porch = Math.round(o.veranda), out = porch + Math.round(o.eave), tiers = Math.round(o.tiers);
      let x0 = a[0], x1 = b[0], z0 = a[2], z1 = b[2], y = o.from[1];

      for (let x = x0 - porch; x <= x1 + porch; x++) for (let z = z0 - porch; z <= z1 + porch; z++) {
        put(x, y, z, x < x0 || x > x1 || z < z0 || z > z1 ? o.deck : o.floor);
      }
      for (let t = 0; t < tiers; t++) {
        const last = t === tiers - 1 || Math.min(x1 - x0, z1 - z0) < 4, h = t ? Math.max(3, Math.round(o.height) - 2) : Math.round(o.height);
        storey(h, t);
        y = roof(y + h + 1, last);
        if (last) return;
        x0++; x1--; z0++; z1--;
      }

      function storey(h, t) {
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const ex = x === x0 || x === x1, ez = z === z0 || z === z1;
          if (t) put(x, y, z, o.floor);
          const k = ez ? Math.min(x - x0, x1 - x) : Math.min(z - z0, z1 - z);
          for (let j = 1; j <= h; j++) put(x, y + j, z, !ex && !ez ? 'air' : k % 4 === 0 || (ex && ez) ? o.post : j === 1 || j === h ? o.wall : o.screen);
        }
        if (t) return;
        if (porch > 1) for (let x = x0 - porch; x <= x1 + porch; x++) for (let z = z0 - porch; z <= z1 + porch; z++) {
          const ex = x === x0 - porch || x === x1 + porch, ez = z === z0 - porch || z === z1 + porch;
          const k = ez ? Math.min(x - x0, x1 - x) + porch : Math.min(z - z0, z1 - z) + porch;
          if ((ex || ez) && k % 5 === 0) for (let j = 1; j <= h; j++) put(x, y + j, z, o.post);
        }
        if (o.door === 'none') return;
        const way = o.door[0] === '+' ? 1 : -1, onX = o.door[1] === 'x';
        const face = onX ? (way > 0 ? x1 : x0) : way > 0 ? z1 : z0, low = onX ? z0 : x0, long = (onX ? z1 : x1) - low + 1;
        const wide = long % 2 ? (long >= 7 ? 3 : 1) : 2, first = low + (long - wide) / 2;
        const at = (side, up, forward, what, how = put) => (onX ? how(face + forward * way, y + up, side, what) : how(side, y + up, face + forward * way, what));
        for (let s = first; s < first + wide; s++) {
          for (let up = 1; up <= Math.min(3, h - 1); up++) at(s, up, 0, 'air');
          at(s, 0, porch + 1, 'stone_slab', fill);
        }
        at(first - 2, h, 1, o.lamp, fill);
        at(first + wide + 1, h, 1, o.lamp, fill);
      }

      // Each layer is a ring. The first ones are wide, which gives the roof its curve. Returns the level it ends on.
      function roof(E, last) {
        const X0 = x0 - out, X1 = x1 + out, Z0 = z0 - out, Z1 = z1 + out, along = o.axis === 'x', pointed = !last || o.top === 'point';
        const half = Math.min(X1 - X0, Z1 - Z0) / 2, inset = [0], cap = out + 1;
        while (inset[inset.length - 1] <= (last ? half : out)) inset.push(inset[inset.length - 1] + (inset.length === 1 || (inset.length === 2 && last && half > 7) ? 2 : 1));
        const layer = (i) => { const r = pointed ? i : Math.min(i, cap); return along ? [X0 + r, X1 - r, Z0 + i, Z1 - i] : [X0 + i, X1 - i, Z0 + r, Z1 - r]; };
        const inside = (x, z, r) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
        let level = E, ridge = null;
        for (let k = 0; k < inset.length - 1; k++) {
          const now = layer(inset[k]), next = layer(inset[k + 1]);
          if (now[0] > now[1] || now[2] > now[3]) break;
          level = E + k;
          ridge = now;
          for (let x = now[0]; x <= now[1]; x++) for (let z = now[2]; z <= now[3]; z++) {
            if (!inside(x, z, next)) put(x, level, z, k === 0 && (x === X0 || x === X1 || z === Z0 || z === Z1) ? o.edge : o.roof);
            else if (!pointed && inset[k] < cap && inset[k + 1] >= cap && (along ? x === next[0] || x === next[1] : z === next[2] || z === next[3])) put(x, level, z, o.roof); // the ledge in front of the gable
            else if (!pointed && inset[k] >= cap && (along ? x === X0 + cap + 1 || x === X1 - cap - 1 : z === Z0 + cap + 1 || z === Z1 - cap - 1)) put(x, level, z, o.gable);
          }
        }
        // The eaves hang lower than the roof above the walls, so carry the walls up to meet it.
        const rise = inset.findIndex((v, k) => v <= out && !(inset[k + 1] <= out));
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const ex = x === x0 || x === x1, ez = z === z0 || z === z1;
          if (ex || ez) for (let up = 0; up < rise; up++) fill(x, E + up, z, ex && ez ? o.post : o.wall);
        }
        for (const x of [X0, X1]) for (const z of [Z0, Z1]) {
          put(x, E + 1, z, o.edge);
          fill(x + (x === X0 ? 1 : -1), E - 1, z + (z === Z0 ? 1 : -1), o.lamp);
        }
        if (!last) return level;
        for (let x = ridge[0]; x <= ridge[1]; x++) for (let z = ridge[2]; z <= ridge[3]; z++) {
          put(x, level + 1, z, o.edge);
          if (!pointed && (along ? x === ridge[0] || x === ridge[1] : z === ridge[2] || z === ridge[3])) put(x, level + 2, z, o.edge);
        }
        if (pointed) for (let up = 2; up <= (tiers > 2 ? 4 : 2); up++) put(Math.round((ridge[0] + ridge[1]) / 2), level + up, Math.round((ridge[2] + ridge[3]) / 2), 'gold');
        return level;
      }
    },
  });
})();
