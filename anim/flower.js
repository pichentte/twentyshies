// The bouquet as 3D particles. A butterfly flies in on a black trail, the wrap
// builds from the bottom, flowers fill in, the bunny appears, it turns, the
// camera goes in and back out, and the butterfly lands on the bunny.
const Flower = (() => {
  const URL3 = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js";
  const PHONE = 32000, DESKTOP = 45000;
  const END = 14.6;
  let lib, raf, alive = false, view, resize;

  const load = () => (lib ??= import(URL3).catch((e) => { lib = null; throw e; }));

  // Same bouquet every time.
  let seed = 7;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const R = (a, b) => a + (b - a) * rnd();
  const TAU = Math.PI * 2;
  const mix = (a, b, k) => a + (b - a) * k;
  const mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hex = (h) => [(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sphere = () => { const z = R(-1, 1), a = R(0, TAU), r = Math.sqrt(1 - z * z); return [r * Math.cos(a), z, r * Math.sin(a)]; };
  const rotZ = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
  // Turn a flower built facing +z so it faces `axis`.
  const frame = (axis) => {
    const z = norm(axis), x = norm(cross([0, 1, 0.01], z)), y = cross(z, x);
    return (p) => add(add(add([0, 0, 0], x, p[0]), y, p[1]), z, p[2]);
  };

  // Each part is [share of particles, build start, build end, sampler, by height?].
  // A sampler returns { p, n, c, two } : position, normal, colour, visible from both sides.
  function parts() {
    const list = [];
    const put = (share, t0, t1, fn, up) => list.push({ share, t0, t1, fn, up });

    // Wrap
    const PINK = hex(0xf3c1bb), PINKD = hex(0xd6989a), PINKL = hex(0xf8d3cc);
    const wrapAt = (a, h, layer) => {
      const fold = Math.sin(a * 11 + h * 1.5), corner = Math.pow(Math.abs(Math.sin(a * 2.5 + layer)), 3);
      const r = mix(0.2, 1.08 - layer * 0.12, Math.pow(h, 0.85)) * (1 + 0.035 * fold * h) + 0.16 * corner * step(0.75, 1, h);
      const back = 0.5 - 0.5 * Math.sin(a); // taller behind the bunny
      const top = 0.02 + 0.2 * corner + 0.5 * back * back;
      return { p: [r * Math.cos(a), mix(-1.45, top, h), r * Math.sin(a)], n: norm([Math.cos(a), -0.45, Math.sin(a)]), fold };
    };
    for (const layer of [0, 1]) put(layer ? 0.1 : 0.21, 1.2, 4.6, () => {
      const a = R(0, TAU), h = layer ? R(0.62, 1) : Math.pow(rnd(), 0.62), w = wrapAt(a, h, layer);
      let c = mix3(PINKD, layer ? PINKL : PINK, 0.62 + 0.38 * w.fold);
      if (h > 0.97) c = PINKL;
      return { p: w.p, n: w.n, c, two: 1 };
    }, true);
    put(0.035, 1, 1.7, () => { // skirt under the ribbon
      const a = R(0, TAU), h = rnd(), f = Math.sin(a * 11), r = mix(0.2, 0.44, h) * (1 + 0.08 * f * h);
      return { p: [r * Math.cos(a), -1.45 - 0.36 * h, r * Math.sin(a)], n: norm([Math.cos(a), 0.3, Math.sin(a)]), c: mix3(PINKD, PINK, 0.6 + 0.4 * f), two: 1 };
    }, true);
    const RIB = hex(0xfffaf0);
    put(0.022, 1.7, 2.3, () => { // ribbon and bow
      if (rnd() < 0.4) { const a = R(0, TAU); return { p: [0.235 * Math.cos(a), -1.45 + R(-0.05, 0.05), 0.235 * Math.sin(a)], n: [Math.cos(a), 0, Math.sin(a)], c: RIB }; }
      const s = rnd() < 0.5 ? -1 : 1;
      if (rnd() < 0.65) { const a = R(0, TAU), k = Math.sqrt(rnd()); return { p: [s * (0.17 + 0.15 * k * Math.cos(a)), -1.42 + 0.09 * k * Math.sin(a) * (1 + Math.cos(a)) * 0.8, 0.27 + 0.03 * Math.cos(a * 2)], n: [0, 0.1, 1], c: mix3(hex(0xd9c6b4), RIB, k), two: 1 }; }
      const h = rnd(); return { p: [s * (0.03 + 0.16 * h) + R(-0.03, 0.03), -1.47 - 0.33 * h, 0.27 + 0.12 * h], n: [0, 0.1, 1], c: RIB, two: 1 };
    });

    // Dark green filling between the flowers
    put(0.05, 3.6, 4.6, () => { const a = R(0, TAU), r = 0.98 * Math.sqrt(rnd()); return { p: [r * Math.cos(a), 0.16 + 0.16 * (1 - r * r) + R(-0.03, 0.03), r * Math.sin(a)], n: norm([Math.cos(a) * r, 1, Math.sin(a) * r]), c: mix3(hex(0x24401f), hex(0x4e7434), rnd()), two: 1 }; });

    // Flowers
    const gerbera = (share, t, at, axis, size, col, dark, eye) => {
      const f = frame(axis);
      put(share, t, t + 0.9, () => {
        if (rnd() < 0.17) {
          const a = R(0, TAU), k = Math.sqrt(rnd()), r = size * 0.27 * k;
          return { p: add(at, f([r * Math.cos(a), r * Math.sin(a), size * (0.13 - 0.06 * k)])), n: norm(axis), c: k < 0.5 ? eye : mix3(eye, col, rnd() * 0.9), two: 1 };
        }
        const lay = rnd() < 0.6 ? 0 : 1, count = 15, i = Math.floor(rnd() * count);
        const u = Math.sqrt(R(0.03, 1)), v = R(-1, 1), a = ((i + lay * 0.5) / count) * TAU;
        const r = size * (lay ? 0.8 : 1) * mix(0.2, 1, u), w = size * 0.125 * Math.pow(Math.sin(Math.PI * (0.16 + 0.76 * u)), 0.6) * v;
        const p = [r * Math.cos(a) - w * Math.sin(a), r * Math.sin(a) + w * Math.cos(a), size * (0.07 * lay + 0.12 * u - 0.2 * u * u - 0.05 * v * v)];
        const tone = 0.35 + 0.65 * u - 0.45 * Math.pow(Math.abs(v), 4) + 0.1 * Math.cos(v * 9);
        return { p: add(at, f(p)), n: norm(add(axis, f([Math.cos(a), Math.sin(a), 0]), 0.35 * u)), c: mix3(dark, col, Math.min(1, Math.max(0, tone))), two: 1 };
      });
    };
    const RED = hex(0xe0201c), REDD = hex(0x7d0b10), PEACH = hex(0xffb48e), PEACHD = hex(0xe2765c), EYE = hex(0x2a1410), EYE2 = hex(0x6e3f22);
    gerbera(0.06, 4.3, [-0.62, 0.42, 0.62], [-0.45, 0.62, 0.85], 0.42, RED, REDD, EYE);
    gerbera(0.062, 4.5, [0.6, 0.38, 0.68], [0.4, 0.62, 0.9], 0.45, PEACH, PEACHD, EYE2);
    gerbera(0.035, 4.7, [0.62, 0.46, -0.6], [0.6, 0.7, -0.8], 0.38, RED, REDD, EYE);
    gerbera(0.035, 4.8, [-0.58, 0.46, -0.62], [-0.6, 0.7, -0.8], 0.38, PEACH, PEACHD, EYE2);

    const ball = Array.from({ length: 46 }, (_, i) => { const y = 1 - (2 * i + 1) / 46, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [r * Math.cos(a), y, r * Math.sin(a)]; });
    const mum = (share, t, at, size, col, dark) => put(share, t, t + 0.8, () => {
      const d = sphere();
      let best = -1;
      for (const b of ball) best = Math.max(best, b[0] * d[0] + b[1] * d[1] + b[2] * d[2]);
      const petal = step(0.93, 0.99, best);
      return { p: add(at, d, size * (0.88 + 0.12 * petal)), n: d, c: mix3(dark, col, 0.2 + 0.8 * petal) };
    });
    const MUM = hex(0xe9a2b8), MUMD = hex(0x9c4566), CARN = hex(0xff97a4), CARND = hex(0xd44f69);
    mum(0.024, 4.6, [-0.17, 0.27, 0.93], 0.19, MUM, MUMD);
    mum(0.024, 4.7, [0.2, 0.24, 0.95], 0.18, MUM, MUMD);
    mum(0.014, 4.9, [0.02, 0.43, 0.8], 0.14, MUM, MUMD);
    mum(0.012, 5.0, [-0.22, 0.47, 0.72], 0.12, MUM, MUMD);
    mum(0.02, 5.0, [0.86, 0.5, 0.05], 0.2, CARN, CARND);
    mum(0.016, 5.1, [-0.88, 0.42, 0.05], 0.18, MUM, MUMD);
    mum(0.016, 5.1, [0, 0.45, -0.85], 0.2, CARN, CARND);

    // Yellow buttons, baby's breath, green sprigs
    const dots = (share, t, spots, size, colour) => put(share, t, t + 0.9, () => {
      const s = spots[Math.floor(rnd() * spots.length)], d = sphere();
      return { p: add(s, d, size), n: d, c: colour(d) };
    });
    const around = (n, a0, a1, r0, r1, y0, y1) => Array.from({ length: n }, () => { const a = R(a0, a1), r = R(r0, r1); return [r * Math.cos(a), R(y0, y1), r * Math.sin(a)]; });
    dots(0.012, 5.0, [[0.22, 0.52, 0.62], [0.32, 0.56, 0.5], [0.9, 0.42, 0.38], [0.1, 0.55, 0.62], [-0.3, 0.55, -0.6], [0.35, 0.55, -0.72]], 0.075, (d) => (d[2] > 0.72 ? EYE : hex(0xf4b81e)));
    dots(0.04, 5.2, [...around(20, 1.76, 2.02, 0.92, 1.12, 0.12, 0.36), ...around(12, 0.1, 0.6, 0.92, 1.08, 0.3, 0.66), ...around(18, 3.4, 6, 0.85, 1.05, 0.35, 0.7)], 0.042, () => hex(0xfffef8));
    dots(0.025, 5.2, [...around(18, 2.4, 3.1, 0.75, 1.05, 0.6, 1.0), ...around(10, 4, 5.5, 0.75, 1, 0.6, 0.9)], 0.035, () => hex(0x86a63a));

    // Bunny
    const FUR = hex(0xfff8ea), FURD = hex(0xe2cfb2);
    const blob = (share, t, c, r, tilt = 0, col = FUR, dark = FURD, fur = 0.035) => put(share, t, t + 0.9, () => {
      const d = sphere(), q = [d[0] * r[0], d[1] * r[1], d[2] * r[2]], n = norm([d[0] / r[0], d[1] / r[1], d[2] / r[2]]);
      return { p: add(add(c, rotZ(q, tilt)), sphere(), fur * rnd()), n: rotZ(n, tilt), c: mix3(dark, col, R(0.45, 1)) };
    }, true);
    blob(0.06, 5.5, [0, 0.92, 0], [0.43, 0.52, 0.38]);
    blob(0.075, 6.2, [0, 1.66, 0.05], [0.47, 0.42, 0.42]);
    blob(0.026, 6.4, [0, 1.5, 0.36], [0.27, 0.2, 0.18]);
    blob(0.026, 6.6, [-0.5, 1.45, 0], [0.14, 0.46, 0.16], -0.14);
    blob(0.026, 6.6, [0.5, 1.45, 0], [0.14, 0.46, 0.16], 0.14);
    blob(0.026, 5.7, [-0.27, 0.6, 0.46], [0.22, 0.2, 0.27]);
    blob(0.026, 5.7, [0.27, 0.6, 0.46], [0.22, 0.2, 0.27]);
    blob(0.016, 6.1, [-0.27, 1.02, 0.36], [0.26, 0.12, 0.14], 0.35);
    blob(0.016, 6.1, [0.27, 1.02, 0.34], [0.26, 0.13, 0.14], -0.5);
    blob(0.005, 7, [0, 1.6, 0.55], [0.085, 0.05, 0.035], 0, hex(0xd98f72), hex(0xb96c52), 0);
    blob(0.0025, 7, [-0.22, 1.76, 0.42], [0.036, 0.05, 0.036], 0, hex(0x2b2f3a), hex(0x17120f), 0);
    blob(0.0025, 7, [0.22, 1.76, 0.42], [0.036, 0.05, 0.036], 0, hex(0x2b2f3a), hex(0x17120f), 0);

    // The red rose the bunny holds
    const ROSE = hex(0xf0261a), ROSED = hex(0xb01210);
    blob(0.024, 7, [-0.2, 1.18, 0.62], [0.32, 0.13, 0.17], 0.16, ROSE, ROSED, 0.01);
    blob(0.015, 7.1, [-0.33, 1.34, 0.6], [0.12, 0.2, 0.13], 0.5, ROSE, ROSED, 0.01);
    blob(0.012, 7.2, [-0.18, 1.33, 0.58], [0.1, 0.17, 0.12], 0.25, hex(0xd01a14), hex(0x7d0b10), 0.01);
    put(0.008, 6.9, 7.4, () => { const a = R(0, TAU), h = rnd(); return { p: [mix(-0.16, 0.06, h) + 0.05 * Math.cos(a), mix(1.1, 0.68, h), 0.6 + 0.05 * Math.sin(a)], n: [Math.cos(a), 0, Math.sin(a)], c: hex(0x3f5a34) }; });
    return list;
  }

  const PERCH = [0.12, 2.16, 0.12];
  // Butterfly path: in from the left, two loops up around the bouquet, then away and back.
  function path(t) {
    const a = 2.6 - (t - 1) * 1.75;
    const rise = step(1, 7.4, t);
    const r = mix(1.0, 1.35, step(1.5, 4, t));
    const loop = [r * Math.cos(a), mix(-1.5, 2.1, rise) + 0.1 * Math.sin(t * 5), r * Math.sin(a)];
    const start = [-2.6, -0.7, 0.6];
    let p = mix3(start, loop, step(0, 1.4, t));
    p = mix3(p, [1.5 + 0.25 * Math.sin(t * 1.3), 2.5 + 0.12 * Math.sin(t * 4), 0.2], step(7.4, 9, t));
    return p;
  }
  const spin = (t) => TAU * step(3.4, 9.6, t) * 1 + 0.22 * Math.sin((t - 9.6) * 0.55) * step(9.6, 11, t);
  function butterflyAt(t) {
    const s = spin(t), [x, y, z] = PERCH;
    const perch = [x * Math.cos(s) + z * Math.sin(s), y, -x * Math.sin(s) + z * Math.cos(s)];
    return mix3(path(t), perch, step(12.2, 14.2, t));
  }

  const VERT = `
    attribute vec3 aFrom, aNormal, aColor; attribute vec3 aInfo; // birth, two-sided, random
    uniform float uT, uSpin, uSize, uScale; varying vec3 vC;
    void main() {
      float k = clamp((uT - aInfo.x) / 1.1, 0., 1.);
      float e = 1. - pow(1. - k, 3.);
      float c = cos(uSpin), s = sin(uSpin); mat3 r = mat3(c,0.,-s, 0.,1.,0., s,0.,c);
      vec3 home = r * position, n = normalize(mat3(viewMatrix) * (r * aNormal));
      vec3 p = mix(aFrom, home, e);
      p += (1. - e) * k * .5 * vec3(sin(aInfo.z * 40. + uT * 4.), cos(aInfo.z * 57. + uT * 3.), sin(aInfo.z * 91.));
      vec4 mv = viewMatrix * vec4(p, 1.);
      float face = n.z;
      if (aInfo.y > .5) { face = abs(face); }
      float light = .84 + .26 * dot(aInfo.y > .5 && n.z < 0. ? -n : n, normalize(vec3(-.45, .75, .6)));
      light *= mix(.66, 1., smoothstep(0., .5, face)); // darker rim keeps the cream bunny off the cream page
      vC = mix(vec3(.09, .07, .06), aColor * light, smoothstep(.25, .9, k));
      float show = step(.0001, k) * (e > .95 && face < -.05 ? 0. : 1.);
      gl_PointSize = show * uSize * uScale * mix(.45, 1., e) * (.85 + .3 * aInfo.z) / -mv.z;
      gl_Position = show > 0. ? projectionMatrix * mv : vec4(2., 2., 2., 1.);
    }`;
  const FRAG = `varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); }`;
  const TRAIL = `
    attribute vec3 aDrift; attribute vec2 aInfo; uniform float uT, uScale; varying vec3 vC;
    void main() {
      float age = uT - aInfo.x, k = age / aInfo.y; vC = vec3(.09, .07, .06);
      vec4 mv = viewMatrix * vec4(position + aDrift * sqrt(max(age, 0.)) - vec3(0., .12 * age * age, 0.), 1.);
      bool on = k > 0. && k < 1.;
      gl_PointSize = on ? uScale * .034 * (1. - k) / -mv.z + .6 : 0.;
      gl_Position = on ? projectionMatrix * mv : vec4(2., 2., 2., 1.);
    }`;
  const WING = `
    attribute vec3 aColor; uniform float uFlap, uScale, uYaw, uTilt; uniform vec3 uAt; varying vec3 vC;
    void main() {
      float f = uFlap * sign(position.x), c = cos(f), s = sin(f); vC = aColor;
      vec3 p = vec3(position.x * c, position.x * s, position.z);
      float a = cos(uTilt), b = sin(uTilt); p = vec3(p.x, p.y * a - p.z * b, p.y * b + p.z * a);
      float y = cos(uYaw), z = sin(uYaw); p = vec3(p.x * y + p.z * z, p.y, -p.x * z + p.z * y);
      vec4 mv = viewMatrix * vec4(p + uAt, 1.); gl_PointSize = uScale * .026 / -mv.z; gl_Position = projectionMatrix * mv;
    }`;

  async function start(canvas, onDone) {
    alive = true;
    const T = await load();
    if (!alive) return;
    seed = 7;
    const small = Math.min(innerWidth, innerHeight) < 700;
    const total = small ? PHONE : DESKTOP;
    T.ColorManagement.enabled = false; // use colours exactly as written
    const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false });
    renderer.setClearColor(0xf7edd8);
    renderer.outputColorSpace = T.LinearSRGBColorSpace; // colours above are already screen colours
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, 0.1, 60);

    const geo = (attrs) => {
      const g = new T.BufferGeometry();
      for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new T.BufferAttribute(new Float32Array(a), n));
      return g;
    };
    const U = { uT: { value: 0 }, uSpin: { value: 0 }, uSize: { value: small ? 0.045 : 0.039 }, uScale: { value: 1 } };
    const points = (g, vertexShader, uniforms) => {
      const m = new T.Points(g, new T.ShaderMaterial({ vertexShader, fragmentShader: FRAG, uniforms }));
      m.frustumCulled = false;
      scene.add(m);
      return g;
    };

    // Bouquet
    const all = [], pos = [], from = [], nor = [], col = [], info = [];
    const list = parts(), sum = list.reduce((s, p) => s + p.share, 0);
    for (const part of list) {
      const n = Math.max(12, Math.round((total * part.share) / sum));
      const got = Array.from({ length: n }, part.fn);
      let lo = Infinity, hi = -Infinity;
      if (part.up) for (const g of got) { lo = Math.min(lo, g.p[1]); hi = Math.max(hi, g.p[1]); }
      for (const g of got) {
        const k = part.up ? 0.85 * ((g.p[1] - lo) / (hi - lo || 1)) + 0.15 * rnd() : rnd();
        const birth = mix(part.t0, part.t1, k);
        all.push([g, birth]);
      }
    }
    // Shuffled, so drawing only the first half still shows the whole bouquet.
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    for (const [g, birth] of all) {
      pos.push(...g.p); nor.push(...g.n); col.push(...g.c);
      from.push(...add(butterflyAt(birth), sphere(), 0.22 * rnd()));
      info.push(birth, g.two ? 1 : 0, rnd());
    }
    const bouquet = points(geo({ position: [pos, 3], aFrom: [from, 3], aNormal: [nor, 3], aColor: [col, 3], aInfo: [info, 3] }), VERT, U);

    // Trail
    const tp = [], td = [], ti = [];
    for (let i = 0; i < 2600; i++) {
      const t = 14 * Math.pow(rnd(), 1.35);
      tp.push(...add(butterflyAt(t), sphere(), 0.06)); td.push(...sphere().map((v) => v * 0.3 * rnd())); ti.push(t, R(0.5, 2.1));
    }
    points(geo({ position: [tp, 3], aDrift: [td, 3], aInfo: [ti, 2] }), TRAIL, U);

    // Butterfly
    const wp = [], wc = [];
    for (let i = 0; i < 1500; i++) {
      const s = i % 2 ? 1 : -1, hind = rnd() < 0.4, u = Math.sqrt(rnd()), a = R(0, TAU);
      const x = (hind ? 0.12 : 0.17) + (hind ? 0.12 : 0.17) * u * Math.cos(a), z = (hind ? 0.1 : -0.1) + (hind ? 0.11 : 0.13) * u * Math.sin(a) - (hind ? 0 : x * 0.35);
      wp.push(s * x, 0, z); wc.push(...(u > 0.86 ? hex(0x17120f) : mix3(hex(0x1d4fb8), hex(0x54a4f0), rnd() * (1.1 - u))));
    }
    for (let i = 0; i < 120; i++) { wp.push(R(-0.014, 0.014), R(-0.01, 0.01), R(-0.17, 0.15)); wc.push(...hex(0x17120f)); }
    const B = { uFlap: { value: 0 }, uYaw: { value: 0 }, uTilt: { value: 0.6 }, uAt: { value: new T.Vector3() }, uScale: U.uScale };
    points(geo({ position: [wp, 3], aColor: [wc, 3] }), WING, B);

    let far = 10;
    let aside = () => {}, moved = 0;
    resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.max(0.75, Math.sqrt(2.6e6 / (w * h)))));
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      const tan = Math.tan((cam.fov * Math.PI) / 360);
      // On tall screens the words go under the bouquet: keep that strip free and lift the bouquet above it.
      const strip = w < h ? (Math.min(w * 0.56, 240) * 0.41 + 34) / h : 0;
      const high = 4.6 / (1 - strip), across = 2.95 / cam.aspect, spare = (1 - strip) * Math.max(0, 1 - high / across);
      far = Math.max(high, across) / (2 * tan) + 0.8;
      const lift = (Math.max(0, strip - spare) / 2) * h;
      // On wide screens the bouquet moves left to make room as the words are written.
      aside = (k) => cam.setViewOffset(w, h, w < h ? 0 : 0.15 * w * k, lift, w, h);
      aside(moved);
      U.uScale.value = renderer.domElement.height / (2 * tan);
    };
    resize();
    addEventListener("resize", resize);

    const draw = (t) => {
      const move = step(END - 0.1, END + 1.1, t);
      if (move !== moved) aside((moved = move));
      const zoom = step(9.4, 11.4, t) * (1 - step(11.7, 13.7, t));
      const at = butterflyAt(t), ahead = butterflyAt(t + 0.05), land = step(13.2, 14.3, t);
      cam.position.set(0, mix(0.75, 1.35, zoom), far * mix(1, 0.5, zoom));
      cam.lookAt(0, mix(0.2, 0.75, zoom), 0);
      U.uT.value = t;
      U.uSpin.value = spin(t);
      B.uAt.value.set(...at);
      B.uYaw.value = mix(Math.atan2(-(ahead[0] - at[0]), -(ahead[2] - at[2]) || 1e-6), 0.35, step(12.6, 13.6, t));
      B.uTilt.value = mix(0.75, 1.05, land);
      B.uFlap.value = mix(0.15 + 0.95 * Math.sin(t * 21), 0.45 + 0.35 * Math.sin(t * 2.4), land);
      renderer.render(scene, cam);
    };

    // If this phone is slow, draw half as many, slightly larger, particles.
    const lighten = () => {
      bouquet.setDrawRange(0, Math.round(all.length / 2));
      U.uSize.value *= 1.36;
    };

    let t = 0, last = 0, told = false, frames = 0, spent = 0;
    const tick = (ms) => {
      if (!alive) return;
      raf = requestAnimationFrame(tick);
      t += last ? Math.min(0.05, (ms - last) / 1000) : 0; // pauses if she switches app
      if (last && ms - last < 500 && frames < 60) { // ignore gaps from switching app
        spent += ms - last;
        if (++frames === 60 && spent / 60 > 42) lighten();
      }
      last = ms;
      draw(t);
      if (t > END && !told) { told = true; onDone(); }
    };
    raf = requestAnimationFrame(tick);
    view = { renderer, scene, lighten, seek: (s) => { t = s; draw(s); } };
  }

  function stop() {
    alive = false;
    cancelAnimationFrame(raf);
    if (resize) removeEventListener("resize", resize);
    view?.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    view?.renderer.dispose();
    view = null;
  }

  return { load, start, stop, seek: (s) => view?.seek(s), lighten: () => view?.lighten() };
})();
