import { TAU, LIGHT, cross, dot, frame, mix3, norm, smooth, sub } from '../engine/math.js';
import { petalSurface } from '../engine/petal.js';

const C = {
  crimson: [0.82, 0.07, 0.27], pink: [0.95, 0.33, 0.52], pale: [1.0, 0.86, 0.91], deep: [0.46, 0.01, 0.14],
  nectar: [0.90, 0.82, 0.22], backPink: [0.80, 0.42, 0.55], backGreen: [0.66, 0.70, 0.34],
  wiltY: [0.88, 0.76, 0.26], wiltP: [0.74, 0.40, 0.50], leafD: [0.10, 0.26, 0.08], leafL: [0.32, 0.52, 0.18],
};

export const lily = {
  id: 'lily',
  name: 'Lily',
  species: 'Lilium',
  seed: 20261110,
  pointCapacity: 380000,
  view: { halfHeight: 2.28, offset: 0.15, pointSize: 2.35 },
  generate,
};

function generate({ foliage, rand, rnd, point, line, fiber, petals, emerge, endPart, lateThreads, pollen }) {
  // Keep sampling in the original order so this seed reproduces lily.html.
  const surfSamples = [];

  function addPetal(fr, o, mode, nPts, nHair) {
    if (mode !== 'leaf') {
      const base = fr.pt([0, 0, 0]);
      const delay = 0.11 + 0.08 * Math.sin(o.az) + 0.06 * base[1];
      petals(base, Math.max(0, delay), (u, v) => {
        // Six seams spiral into a long, pointed bud along this lily's axis.
        const angle = o.az + 0.59 * v + 0.37 * u;
        const r = o.L * 0.165 * Math.sin(Math.PI * u) ** 0.71;
        return fr.pt([r * Math.cos(angle), r * Math.sin(angle), o.L * 0.81 * u]);
      });
    }
    if (mode === 'leaf') foliage(fr.pt([0,0,0]));
    const S = petalSurface(o);
    const spots = [];
    const spotCount = mode === 'leaf' ? 0 : mode === 'lily' ? 110 : 40;
    for (let i = 0; i < spotCount; i++) {
      spots.push([0.07 + 0.62 * Math.pow(rand(), 1.25), rnd(-0.8, 0.8), rnd(0.004, 0.011) * o.L]);
    }
    for (let i = 0; i < nPts; i++) {
      const u = Math.pow(rand(), 0.85), v = rnd(-1, 1), av = Math.abs(v);
      const P = S.pos(u, v), e = 0.004;
      const Pu = S.pos(u + e, v), Pv = S.pos(u, v + e);
      let nl = norm(cross(sub(Pu, P), sub(Pv, P)));
      if (dot(nl, S.inner(u)) < 0) nl = [-nl[0], -nl[1], -nl[2]];
      let n = fr.dir(nl);
      const W = fr.pt(P);
      const front = n[2] > 0;
      if (!front) n = [-n[0], -n[1], -n[2]];
      let c;
      if (mode === 'leaf') {
        c = mix3(C.leafD, C.leafL, 0.25 + 0.5 * rand() * u);
        if (av < 0.06) c = mix3(c, C.leafL, 0.6);
      } else if (mode === 'wilt') {
        c = mix3(C.wiltY, C.wiltP, smooth(0.25, 0.9, av) * 0.8 + 0.15 * Math.sin(u * 9 + v * 3));
        c = mix3(c, C.pale, smooth(0.86, 1, av) * 0.8);
      } else if (front) {
        c = mix3(C.crimson, C.pink, smooth(0.3, 0.85, av));
        if (av < 0.12 && u > 0.25) c = mix3(c, C.deep, 0.35 * (1 - av / 0.12));
        c = mix3(c, C.pale, Math.max(smooth(0.8, 1.0, av), smooth(0.86, 1, u) * 0.6));
        const nect = (1 - smooth(0.12, 0.5, u)) * (1 - smooth(0.08, 0.3 + 0.2 * (1 - u), av));
        c = mix3(c, C.nectar, nect);
      } else {
        c = mix3(C.backPink, C.backGreen, (1 - smooth(0.0, 0.35, av)) * 0.75);
        c = mix3(c, C.pale, smooth(0.8, 1, av) * 0.7);
      }
      if (mode !== 'leaf' && (front || mode === 'wilt')) {
        const w = S.width(u);
        for (let s = 0; s < spots.length; s++) {
          const sp = spots[s], du = (u - sp[0]) * o.L, dv = (v - sp[1]) * w;
          if (du * du * 0.5 + dv * dv < sp[2] * sp[2]) {
            c = mix3(c, C.deep, mode === 'lily' ? 0.9 : 0.5);
            break;
          }
        }
      }
      const diff = Math.max(0, dot(n, LIGHT));
      let sh = (0.36 + 0.8 * diff) * (0.55 + 0.45 * smooth(0, 0.3, u)) * (0.84 + 0.3 * rand());
      if (rand() < 0.04) sh *= 1.5; // sparkle grains
      c = [Math.min(1, c[0] * sh), Math.min(1, c[1] * sh), Math.min(1, c[2] * sh)];
      point(W, c, undefined, u, v);
      if (i % 14 === 0) surfSamples.push(W);
    }
    for (let i = 0; i < nHair; i++) {
      const u = 0.06 + 0.94 * Math.pow(rand(), 0.8), v = rand() < 0.5 ? -1 : 1;
      const P = S.pos(u, v), Q = S.pos(Math.min(1.02, u + 0.03 * rnd(-1, 2)), v * 1.3);
      let d = norm(sub(Q, P));
      d = norm([d[0] + rnd(-.45, .45), d[1] + rnd(-.45, .45), d[2] + rnd(-.45, .45)]);
      const len = o.L * rnd(0.025, 0.075) * (rand() < 0.08 ? 2.2 : 1) * (mode === 'leaf' ? 0.6 : 1);
      const W = fr.pt(P), V = fr.dir(d).map(x => x * len);
      const base = mode === 'leaf' ? [0.45, 0.6, 0.3] : mode === 'wilt' ? [0.95, 0.88, 0.6] : [0.97, 0.8, 0.86];
      const tip = mode === 'leaf' ? [0.7, 0.8, 0.55] : [1, 0.95, 0.96];
      fiber(W, V, base, tip, u, v);
    }
    foliage();
    endPart();
  }

  function petalOpts(L, az, inner, droop) {
    return {
      L: L * rnd(0.9, 1.06), W: L * (inner ? rnd(0.2, 0.235) : rnd(0.15, 0.18)), az,
      phi0: droop ? rnd(0.05, 0.25) : rnd(0.7, 0.9),
      a1: droop ? rnd(0.3, 0.7) : rnd(0.9, 1.25),
      a2: droop ? rnd(0.2, 1.2) : rnd(1.2, 2.3),
      tw: rnd(-1.0, 1.0), bend: rnd(-0.18, 0.18), k: rnd(0.22, 0.4),
      ruf: rnd(0.16, 0.3), fr: rnd(16, 26), ph: rnd(0, TAU),
    };
  }

  function addStamens(fr, L) {
    const base = rnd(0, TAU);
    for (let i = 0; i < 7; i++) {
      const pist = i === 6, a = pist ? rnd(0, TAU) : base + i * TAU / 6 + rnd(-.25, .25);
      const len = L * (pist ? 0.78 : rnd(0.55, 0.68)), spread = pist ? 0.12 : rnd(0.28, 0.42);
      const ca = Math.cos(a), sa = Math.sin(a);
      const at = t => {
        const r = spread * len * t * t;
        return [ca * r, sa * r, len * t * (1 - 0.15 * t)];
      };
      for (let k = 0; k < 520; k++) {
        const t = rand(), p = at(t), j = 0.007 * L;
        const c = pist ? [0.72, 0.8, 0.42] : mix3([0.80, 0.86, 0.36], [0.97, 0.80, 0.2], t);
        const sh = rnd(0.7, 1.15);
        point(fr.pt([p[0] + rnd(-j, j), p[1] + rnd(-j, j), p[2] + rnd(-j, j)]), c.map(x => Math.min(1, x * sh)));
      }
      const tip = at(1), t0 = at(0.96), ax = norm(sub(tip, t0));
      if (!pist) pollen(fr.pt(tip));
      const side = norm(cross(ax, [ca, sa, 0.3]));
      const along = pist ? ax : side, across = pist ? side : ax;
      const o2 = cross(along, across), hl = (pist ? 0.02 : 0.075) * L;
      for (let k = 0; k < (pist ? 160 : 420); k++) { // anther or stigma
        const s = rnd(-1, 1), th = rnd(0, TAU), rr = (pist ? 0.022 : 0.02) * L * Math.sqrt(1 - s * s);
        const p = [0, 1, 2].map(q => tip[q] + along[q] * s * hl
          + (o2[q] * Math.cos(th) + across[q] * Math.sin(th)) * rr);
        const c = pist ? [0.45, 0.5, 0.22] : mix3([0.55, 0.2, 0.05], [0.9, 0.5, 0.15], rand());
        point(fr.pt(p), c);
      }
    }
  }

  function addLily(center, axis, L, opts = {}) {
    const fr = frame(center, axis), base = rnd(0, TAU), droop = !!opts.wilt;
    const n = opts.n || 15000;
    for (const inner of [false, true]) {
      const count = inner ? n : Math.floor(n * 0.8);
      for (let i = 0; i < 3; i++) {
        const az = base + i * TAU / 3 + (inner ? TAU / 6 : 0) + rnd(-.12, .12);
        addPetal(fr, petalOpts(L, az, inner, droop), droop ? 'wilt' : 'lily', count, droop ? 400 : 700);
      }
    }
    if (!droop) {
      emerge(center, 0.36);
      addStamens(fr, L);
      endPart();
    }
  }

  function addLeaf(origin, axis, az, L) {
    const fr = frame(origin, axis);
    addPetal(fr, {
      L, W: L * 0.13, az, phi0: rnd(0.9, 1.3), a1: rnd(0.2, 0.6), a2: rnd(0, 0.5),
      tw: rnd(-.5, .5), bend: rnd(-.1, .1), k: 0.5, ruf: 0.05, fr: 9, ph: rnd(0, TAU),
    }, 'leaf', 6500, 160);
  }

  function addBud(center, axis, L) {
    const fr = frame(center, axis);
    for (let i = 0; i < 9000; i++) {
      const s = rand(), th = rnd(0, TAU), rib = Math.cos(3 * th);
      const rad = 0.17 * L * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.72)), 0.8) * (1 + 0.1 * rib);
      const p = fr.pt([rad * Math.cos(th), rad * Math.sin(th), s * L]);
      let n = fr.dir(norm([Math.cos(th), Math.sin(th), 0.25 - s * 0.5]));
      if (n[2] < 0) n = n.map(x => -x);
      let c = mix3([0.28, 0.46, 0.14], [0.88, 0.84, 0.3], smooth(0.05, 0.55, s));
      if (rib < -0.75) c = mix3(c, [0.3, 0.4, 0.1], 0.6);
      const sh = (0.3 + 0.8 * Math.max(0, dot(n, LIGHT))) * rnd(0.85, 1.15);
      point(p, c.map(x => Math.min(1, x * sh)));
      if (i % 14 === 0) surfSamples.push(p);
      if (i % 22 === 0) {
        const direction = norm([Math.cos(th) + rnd(-.4, .4), Math.sin(th) + rnd(-.4, .4), rnd(-.3, .5)]);
        const d = fr.dir(direction).map(x => x * L * rnd(0.02, 0.05));
        fiber(p, d, [0.9, 0.88, 0.5], [1, 1, 0.85]);
      }
    }
  }

  function addStem(a, ctrl, b, rad) {
    for (let i = 0; i < 4200; i++) {
      const t = rand(), m = 1 - t, th = rnd(0, TAU);
      const c = [0, 1, 2].map(q => m * m * a[q] + 2 * m * t * ctrl[q] + t * t * b[q]);
      const n = [Math.cos(th), 0, Math.sin(th)];
      const p = [c[0] + n[0] * rad, c[1], c[2] + n[2] * rad];
      const sh = (0.25 + 0.75 * Math.max(0, n[0] * LIGHT[0] + Math.abs(n[2]) * LIGHT[2])) * rnd(0.8, 1.15);
      point(p, [0.22 * sh, 0.42 * sh, 0.13 * sh]);
      if (i % 40 === 0) surfSamples.push(p);
    }
  }

  const root = [0.12, -2.5, -0.35];
  const blooms = [
    { c: [-0.52, 0.80, 0.00], a: [-0.72, 0.28, 0.63], L: 1.15 },
    { c: [0.52, 0.18, 0.28], a: [0.30, 0.02, 0.95], L: 1.2 },
    { c: [-0.60, -0.85, 0.12], a: [-0.42, -0.5, 0.75], L: 1.18 },
  ];
  const wilt = { c: [0.78, -0.8, -0.1], a: [0.22, -0.95, 0.2], L: 0.95 };
  const bud = { c: [0.34, 1.2, -0.3], a: [0.25, 0.95, 0.15], L: 0.72 };
  for (const f of [...blooms, wilt, bud]) {
    const ax = norm(f.a), back = [f.c[0] - ax[0] * 0.7, f.c[1] - ax[1] * 0.7 - 0.3, f.c[2] - ax[2] * 0.7];
    addStem(f.c, back, root, 0.032);
  }
  addLeaf([0.05, 0.75, -0.3], [0.2, 0.9, 0.3], 0.3, 0.9);
  addLeaf([0.1, -0.2, -0.3], [-0.1, 0.9, 0.3], 2.6, 0.85);
  addLeaf([0.2, -0.5, -0.35], [0.5, 0.7, 0.3], 0.0, 0.95);
  addLeaf([0.1, -1.4, -0.3], [-0.5, 0.6, 0.4], 3.3, 0.8);
  addLeaf([0.55, 0.9, -0.4], [0.6, 0.6, 0.2], 0.4, 0.7);
  addBud(bud.c, bud.a, bud.L);
  addLily(wilt.c, wilt.a, wilt.L, { wilt: true, n: 9000 });
  for (const f of blooms) addLily(f.c, f.a, f.L);

  // Bin samples by height to find almost horizontal threads behind the plant.
  lateThreads();
  const bins = new Map(), bh = 0.022;
  for (const p of surfSamples) {
    const k = Math.floor(p[1] / bh);
    if (!bins.has(k)) bins.set(k, []);
    bins.get(k).push(p);
  }
  let made = 0, guard = 0;
  while (made < 6000 && guard++ < 200000) {
    const a = surfSamples[rand() * surfSamples.length | 0];
    const row = bins.get(Math.floor(a[1] / bh) + (rand() * 3 | 0) - 1);
    if (!row) continue;
    const b = row[rand() * row.length | 0], dx = Math.abs(a[0] - b[0]);
    if (dx < 0.25 || dx > 1.3) continue;
    const z = Math.min(a[2], b[2]) - rnd(0.2, 0.5), g = rnd(0.3, 0.9);
    const col = [g, g * 0.95, g * 0.93];
    line([a[0], a[1], z], [b[0], b[1], z], col);
    made++;
  }
}
