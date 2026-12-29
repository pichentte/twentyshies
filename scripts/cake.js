// Red velvet cake in 3D.
// 1. Blow into the mic, or tap a candle, to put it out.
// 2. Ten seconds for a wish.
// 3. Swipe, or hold the left mouse button and drag, and the knife slices along with it.
// 4. Tap a slice to put it on the small plate. Then the arrow shows.
const Cake = (() => {
  let root, done, stream, ctx, raf, clear, running = false, finished = false;

  // ---- The cake itself, in 3D ----
  const RAD = 1.5, TALL = 1.8, CREAM = 0.1; // cake size and frosting thickness
  const WISH = 10; // seconds between the last candle and the knife
  const TAU = Math.PI * 2;

  // Smooth 3D noise, used for spatula marks and crumb.
  const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function noise(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), m = (a, b, k) => a + (b - a) * k;
    const e = (k) => m(m(hash(X, Y, Z + k), hash(X + 1, Y, Z + k), u), m(hash(X, Y + 1, Z + k), hash(X + 1, Y + 1, Z + k), u), v);
    return m(e(0), e(1), w);
  }

  // The inside: three sponge layers with cream between them and on top.
  function crumbMaps(T) {
    const w = 512, h = 614, make = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    const a = make(), b = make(), ga = a.getContext("2d"), gb = b.getContext("2d");
    const ia = ga.createImageData(w, h), ib = gb.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const r = (x / w) * RAD, up = (1 - y / h) * TALL;
      const wob = (noise(r * 7, up * 7, 3) - 0.5) * 0.045 + (noise(r * 30, up * 30, 5) - 0.5) * 0.02;
      const cream = up + wob > TALL - 0.11 || Math.abs(up + wob - 0.55) < 0.036 || Math.abs(up + wob - 1.12) < 0.036;
      const n = noise(x / 13, y / 11, 1) * 0.35 + noise(x / 5, y / 4.5, 2) * 0.4 + noise(x / 1.9, y / 1.9, 4) * 0.25;
      const k = (y * w + x) * 4;
      let c, bump;
      if (cream) { const l = 0.95 + 0.07 * n; c = [252 * l, 243 * l, 228 * l]; bump = 190 + 30 * n; }
      else {
        const hole = Math.max(0, (0.42 - n) * 4.5), l = Math.max(0.3, 0.55 + 0.85 * n - hole * 0.7);
        c = [172 * l, 20 * l + 5 * n, 27 * l + 5 * n]; bump = 40 + 190 * n - 90 * hole;
      }
      ia.data.set([...c, 255], k); ib.data.set([bump, bump, bump, 255], k);
    }
    ga.putImageData(ia, 0, 0); gb.putImageData(ib, 0, 0);
    const map = new T.CanvasTexture(a), bumpMap = new T.CanvasTexture(b);
    map.wrapS = bumpMap.wrapS = T.MirroredRepeatWrapping;
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = bumpMap.anisotropy = 4;
    return { map, bumpMap };
  }

  // ---- Cutting ----
  // Shapes are flat lists of triangles, `w` numbers per corner: position, normal, then uv.
  // Splits one along the upright plane x*nx + z*nz = d. `edge` collects the cut outline.
  function split(src, w, nx, nz, d, edge) {
    const A = [], B = [], step = w * 3;
    const put = (out, poly) => { for (let i = 1; i + 1 < poly.length; i++) out.push(...poly[0], ...poly[i], ...poly[i + 1]); };
    for (let i = 0; i < src.length; i += step) {
      const h = [0, 1, 2].map((k) => src[i + k * w] * nx + src[i + k * w + 2] * nz - d);
      if (h[0] >= 0 && h[1] >= 0 && h[2] >= 0) { for (let k = 0; k < step; k++) A.push(src[i + k]); continue; }
      if (h[0] < 0 && h[1] < 0 && h[2] < 0) { for (let k = 0; k < step; k++) B.push(src[i + k]); continue; }
      const a = [], b = [];
      for (let k = 0; k < 3; k++) {
        const m = (k + 1) % 3, P = src.slice(i + k * w, i + k * w + w), Q = src.slice(i + m * w, i + m * w + w);
        (h[k] >= 0 ? a : b).push(P);
        if ((h[k] >= 0) !== (h[m] >= 0)) {
          const t = h[k] / (h[k] - h[m]), X = Array.from(P, (v, q) => v + (Q[q] - v) * t);
          a.push(X); b.push(X); edge?.push(X);
        }
      }
      put(A, a); put(B, b);
    }
    return [new Float32Array(A), new Float32Array(B)];
  }

  // Fill the hole a cut leaves in a piped swirl.
  function cap(edge, nx, nz, sign) {
    if (edge.length < 4) return [];
    let x = 0, z = 0, y = Infinity;
    for (const e of edge) { x += e[0] / edge.length; z += e[2] / edge.length; y = Math.min(y, e[1]); }
    const n = [-nx * sign, 0, -nz * sign], out = [];
    for (let i = 0; i + 1 < edge.length; i += 2) {
      let [p, q] = [edge[i], edge[i + 1]];
      const u = [p[0] - x, p[1] - y, p[2] - z], v = [q[0] - x, q[1] - y, q[2] - z];
      if ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0) [p, q] = [q, p];
      out.push(x, y, z, ...n, p[0], p[1], p[2], ...n, q[0], q[1], q[2], ...n);
    }
    return out;
  }

  const join = (list) => {
    const out = new Float32Array(list.reduce((n, a) => n + a.length, 0));
    let at = 0;
    for (const a of list) { out.set(a, at); at += a.length; }
    return out;
  };

  // How far the frosting bulges in or out at a point on the side.
  const ridge = (x, y, z) => {
    const n = noise(x * 1.5 + 9, y * 2 + 9, z * 1.5 + 9);
    return 0.0065 * Math.sin(y * 34 + n * 3.5) + 0.03 * (n - 0.5) + 0.01 * (noise(x * 6 + 30, y * 14 + 30, z * 6 + 30) - 0.5);
  };
  // Cake radius at height y: straight sides, rounded top edge.
  const edgeAt = (y) => (y > TALL - 0.12 ? RAD - 0.12 + Math.sqrt(Math.max(0, 0.0144 - (y - TALL + 0.12) ** 2)) : RAD);

  // The part of a cut line that lies inside a piece. A piece is a list of sides {nx, nz, d}, inside where >= d.
  function reach(sides, nx, nz, d) {
    const tx = -nz, tz = nx;
    let lo = -Infinity, hi = Infinity;
    for (const s of sides) {
      const at = s.nx * nx * d + s.nz * nz * d - s.d, k = s.nx * tx + s.nz * tz;
      if (Math.abs(k) < 1e-6) { if (at < 0) return null; } else if (k > 0) lo = Math.max(lo, -at / k); else hi = Math.min(hi, -at / k);
    }
    return { lo, hi };
  }

  // The fresh sponge face along a cut.
  function face(T, sides, nx, nz, d, sign) {
    const { lo, hi } = reach(sides, nx, nz, d), tx = -nz, tz = nx, rows = 40, side = 2, mid = 48;
    const pos = [], uv = [], idx = [], cols = side * 2 + mid + 2;
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    for (let j = 0; j <= rows; j++) {
      const y = (j / rows) * TALL, R = edgeAt(y) - 0.004;
      const end = (dir) => { const e = Math.sqrt(Math.max(0, R * R - d * d)), x = nx * d + tx * e * dir, z = nz * d + tz * e * dir; return dir * Math.sqrt(Math.max(0, (R + ridge(x, y, z)) ** 2 - d * d)); };
      const L = Math.max(lo, end(-1)), H = Math.max(L, Math.min(hi, end(1)));
      const inner = (dir) => dir * Math.sqrt(Math.max(0, (RAD - CREAM + 0.05 * (noise(y * 8, dir * 3 + 9, d * 5 + 9) - 0.5)) ** 2 - d * d));
      const a = clamp(inner(-1), L, H), b = clamp(inner(1), a, H);
      const add = (s, u, v, rough) => {
        const o = rough * (noise(s * 13 + 40, y * 13, d * 9 + 40) - 0.5);
        pos.push(nx * (d + o) + tx * s, y, nz * (d + o) + tz * s); uv.push(u, v);
      };
      const cream = 0.955 + 0.04 * (y / TALL);
      for (let i = 0; i <= side; i++) add(L + ((a - L) * i) / side, y * 0.3, cream, 0.006);
      for (let i = 0; i <= mid; i++) { const s = a + ((b - a) * i) / mid; add(s, s / RAD + d * 3.7, y / TALL, 0.028); }
      for (let i = 0; i <= side; i++) add(b + ((H - b) * i) / side, y * 0.3, cream, 0.006);
      if (j < rows) for (let i = 0; i < cols; i++) {
        const k = j * (cols + 1) + i, m = k + cols + 1;
        if (sign > 0) idx.push(k, k + 1, m, m, k + 1, m + 1); else idx.push(k, m, k + 1, k + 1, m, m + 1);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return soup(g, true);
  }

  // Geometry to flat triangle list, optionally moved into place.
  function soup(g, uvs, matrix) {
    if (matrix) g = g.clone().applyMatrix4(matrix);
    const { position: P, normal: N, uv: U } = g.attributes, I = g.index, count = I ? I.count : P.count, w = uvs ? 8 : 6;
    const out = new Float32Array(count * w);
    for (let i = 0; i < count; i++) {
      const k = I ? I.getX(i) : i;
      out.set([P.getX(k), P.getY(k), P.getZ(k), N.getX(k), N.getY(k), N.getZ(k)], i * w);
      if (uvs) out.set([U.getX(k), U.getY(k)], i * w + 6);
    }
    return out;
  }

  // Digits as thick wax rope.
  const DIGIT = {
    2: { lines: [[[-0.2, 0.55], [-0.15, 0.69], [0, 0.76], [0.16, 0.7], [0.2, 0.54], [0.12, 0.37], [-0.04, 0.2], [-0.2, 0.05]], [[-0.2, 0.05], [0.22, 0.05]]], top: [0, 0.8] },
    5: { lines: [[[0.18, 0.75], [-0.15, 0.75]], [[-0.15, 0.75], [-0.18, 0.44]], [[-0.18, 0.44], [-0.03, 0.5], [0.13, 0.45], [0.21, 0.28], [0.15, 0.11], [0, 0.03], [-0.19, 0.1]]], top: [0, 0.79] },
  };

  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  const FLAME_V = `
    uniform float uLean, uLife, uT; varying vec2 v;
    void main() {
      v = uv; vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.);
      vec2 q = position.xy * vec2(1., uLife); float up = uv.y * uv.y;
      q.x += up * (.05 * sin(uT * 7.) + .025 * sin(uT * 17.) - uLean * .34);
      c.xy += q; gl_Position = projectionMatrix * c;
    }`;
  const FLAME_F = `
    varying vec2 v;
    float drop(vec2 p, float w, float top) { float y = p.y / top; float r = w * sqrt(max(y, 0.)) * pow(max(1. - y, 0.), .85) * 2.1; return smoothstep(0., .07, r - abs(p.x)); }
    void main() {
      vec2 p = vec2(v.x - .5, v.y);
      float a = drop(p, .25, 1.), b = drop(p - vec2(0., .05), .17, .72), c = drop(p - vec2(0., .1), .09, .42);
      vec3 col = mix(vec3(1., .42, .05), vec3(1., .78, .25), b); col = mix(col, vec3(1., .97, .82), max(c, b * .55));
      col = mix(vec3(.25, .4, 1.), col, smoothstep(.0, .16, p.y));
      gl_FragColor = vec4(col, a * mix(.5, .97, max(b, smoothstep(.1, .4, p.y))));
    }`;
  const SMOKE_V = `
    attribute float aK; uniform float uAge, uPx; varying float vA;
    void main() {
      float t = uAge - aK * .7, k = clamp(t / 1.5, 0., 1.);
      vec3 p = position + vec3(.07 * sin(k * 7. + aK * 2.) * k, k * .95, 0.);
      vA = t > 0. ? .2 * (1. - k) * smoothstep(0., .1, k) : 0.;
      vec4 m = modelViewMatrix * vec4(p, 1.); gl_PointSize = uPx * (.06 + .2 * k) / -m.z; gl_Position = projectionMatrix * m;
    }`;
  const SMOKE_F = `varying float vA; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.96, .93, .9), vA * pow(max(1. - d, 0.), 1.4)); }`;

  function build(T, canvas, onReady) {
    T.ColorManagement.enabled = true; // the flower turns this off
    let renderer, lostAt = 0, lite = false, dirty = 30; // dirty: frames left in which shadows need redrawing
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 0.1, 60), cake = new T.Group();
    scene.add(cake);

    // A small lit room for soft reflections.
    const room = new T.Scene();
    const panel = (c, i, x, y, z, w, h) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
    room.background = new T.Color(0x7a6a62);
    panel(0xffffff, 7, -5, 5, 3, 5, 4); panel(0xffe3c4, 3, 6, 2, 1, 3, 5); panel(0xffffff, 2.5, 0, 7, -2, 6, 4);
    scene.environmentIntensity = 0.72;
    const reflections = () => {
      const pm = new T.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(room, 0.03).texture;
      pm.dispose();
      dirty = 30;
    };
    const begin = () => {
      renderer = new T.WebGLRenderer({ canvas, antialias: !lite, alpha: true });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = lite ? T.PCFShadowMap : T.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false; // redrawn only when something moves
      renderer.toneMapping = T.NeutralToneMapping;
      reflections();
      // Browsers can drop the graphics at any time. Pick up where we were.
      canvas.addEventListener("webglcontextlost", () => { lostAt = performance.now(); });
      canvas.addEventListener("webglcontextrestored", () => { lostAt = 0; reflections(); });
    };
    // It did not come back: start again on a fresh canvas, with lighter settings.
    const again = () => {
      lostAt = 0; lite = true;
      const fresh = canvas.cloneNode();
      canvas.replaceWith(fresh);
      canvas = fresh;
      renderer.dispose();
      sun.shadow.map?.dispose(); sun.shadow.map = null;
      sun.shadow.mapSize.set(768, 768);
      begin();
      size();
    };

    const sun = new T.DirectionalLight(0xfffaf2, 2.1);
    sun.position.set(-3.6, 5.6, 3.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -4.8, right: 4.8, top: 4.8, bottom: -4.8, near: 0.5, far: 16 });
    sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
    scene.add(sun);
    const fill = new T.DirectionalLight(0xfff8f0, 1.35); // softens the front
    fill.position.set(1.5, 2, 6);
    scene.add(fill);

    const mesh = (geo, mat, parent = cake) => { const m = new T.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
    const frosting = new T.MeshStandardMaterial({ color: 0xfffcf6, roughness: 0.52, side: T.DoubleSide });

    // Frosting shell, with spatula ridges.
    const prof = [];
    for (let i = 0; i <= 26; i++) prof.push(new T.Vector2(((RAD - 0.12) * i) / 26, TALL));
    for (let i = 1; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; prof.push(new T.Vector2(RAD - 0.12 + 0.12 * Math.sin(a), TALL - 0.12 + 0.12 * Math.cos(a))); }
    for (let i = 1; i <= 44; i++) prof.push(new T.Vector2(RAD, (TALL - 0.12) * (1 - i / 44)));
    const shell = new T.LatheGeometry(prof, 200), P = shell.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = Math.hypot(x, z);
      const side = Math.min(1, Math.max(0, (r - RAD + 0.12) / 0.12)), n = noise(x * 1.5 + 9, y * 2 + 9, z * 1.5 + 9);
      const k = 1 + (ridge(x, y, z) * side) / (r || 1);
      const swirl = 0.014 * Math.sin(r * 20 + n * 3) + 0.02 * (n - 0.5);
      P.setXYZ(i, x * k, y + swirl * (1 - side), z * k);
    }
    shell.computeVertexNormals();
    // Hide the seam where the shell meets itself.
    const SN = shell.attributes.normal, row = prof.length;
    for (let i = 0; i < row; i++) {
      const b = 200 * row + i, m = new T.Vector3().fromBufferAttribute(SN, i).add(new T.Vector3().fromBufferAttribute(SN, b)).normalize();
      SN.setXYZ(i, m.x, m.y, m.z); SN.setXYZ(b, m.x, m.y, m.z);
    }
    const sponge = new T.MeshStandardMaterial({ ...crumbMaps(T), bumpScale: 2.4, roughness: 0.93, side: T.DoubleSide });

    // Piped swirls: a twisted star shape that closes to a point.
    const swirlGeo = (() => {
      const nu = 56, nv = 18, pos = [], idx = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const h = j / nv, a = (i / nu) * TAU, body = Math.pow(1 - h, 0.62) * (1 + 0.13 * Math.sin(h * Math.PI * 5));
        const star = 1 - 0.2 * Math.pow(Math.abs(Math.sin(a * 3.5 + h * 4.6)), 1.6), r = 0.2 * body * star;
        pos.push(r * Math.cos(a) + 0.018 * h * h, 0.3 * Math.pow(h, 0.9), r * Math.sin(a));
        if (i < nu && j < nv) { const k = j * (nu + 1) + i; idx.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      return g;
    })();
    const place = (d) => new T.Matrix4().compose(new T.Vector3(...d.p), new T.Quaternion().setFromEuler(new T.Euler(...d.r)), new T.Vector3(...d.s));
    const ring = (count, r, y, s) => Array.from({ length: count }, (_, i) => {
      const a = (TAU * i) / count, k = s * (0.95 + 0.1 * hash(i, count, 1));
      return { p: [Math.sin(a) * r, y, Math.cos(a) * r], r: [0, hash(i, 2, count) * 6, 0], s: [k, k, k] };
    });
    const swirls = [...ring(18, RAD - 0.24, TALL - 0.02, 1.08), ...ring(40, RAD + 0.03, -0.01, 0.56)].map((d) => soup(swirlGeo, false, place(d)));

    // Red velvet crumbs on top and around the base.
    const bit = new T.IcosahedronGeometry(1, 0), rnd = (i, k) => hash(i, k, 77);
    const crumbs = Array.from({ length: 560 }, (_, i) => {
      const s = 0.009 + 0.026 * Math.pow(rnd(i, 1), 3), a = rnd(i, 2) * TAU, r = i < 330 ? 1.03 * Math.sqrt(rnd(i, 3)) : RAD + 0.008;
      const p = [Math.sin(a) * r, i < 330 ? TALL + 0.006 : 0.1 + 0.42 * Math.pow(rnd(i, 3), 2.2), Math.cos(a) * r];
      return { x: p[0], z: p[2], tri: soup(bit, false, place({ p, r: [a, a * 3, a * 7], s: [s, s * 0.75, s * 1.15] })) };
    });
    const crumbMat = new T.MeshStandardMaterial({ color: 0x9c1119, roughness: 0.95, flatShading: true });

    // White china
    const china = new T.MeshStandardMaterial({ color: 0xfffdf8, roughness: 0.2, side: T.DoubleSide });

    // The cake is a list of pieces. It starts as one.
    const dots = [];
    for (let x = -RAD; x <= RAD; x += 0.06) for (let z = -RAD; z <= RAD; z += 0.06) if (Math.hypot(x, z) < RAD - 0.03) dots.push([x, z]);
    const pieces = [];
    function piece(p) {
      const g = (p.group = new T.Group());
      const part = (tri, w, mat) => {
        if (!tri.length) return;
        const b = new T.InterleavedBuffer(tri, w), geo = new T.BufferGeometry();
        geo.setAttribute("position", new T.InterleavedBufferAttribute(b, 3, 0));
        geo.setAttribute("normal", new T.InterleavedBufferAttribute(b, 3, 3));
        if (w === 8) geo.setAttribute("uv", new T.InterleavedBufferAttribute(b, 2, 6));
        mesh(geo, mat, g);
      };
      part(join([p.shell, ...p.swirls]), 6, frosting);
      part(join(p.crumbs.map((c) => c.tri)), 6, crumbMat);
      part(p.inside, 8, sponge);
      g.position.set(p.at[0], 0, p.at[1]);
      cake.add(g);
      pieces.push(p);
    }
    piece({ sides: [], dots, off: [0, 0], at: [0, 0], shell: soup(shell), swirls, crumbs, inside: new Float32Array(0) });

    // One knife cut along x*nx + z*nz = d, right across the cake.
    let cuts = 0;
    function cut(nx, nz, d) {
      const gap = 0.2 / (1 + 0.35 * cuts);
      let any = false;
      for (const p of pieces.slice()) {
        const e = d - (p.off[0] * nx + p.off[1] * nz); // the piece may have moved already
        const near = [], far = [];
        for (const q of p.dots) (q[0] * nx + q[1] * nz >= e ? near : far).push(q);
        const move = (o, k) => {
          const v = [p.off[0] + nx * gap * k, p.off[1] + nz * gap * k], l = Math.hypot(...v), m = l > 0.28 ? 0.28 / l : 1; // stay on the plate
          o.off = [v[0] * m, v[1] * m];
        };
        if (near.length < 4 || far.length < 4 || pieces.length >= 60) { move(p, near.length > far.length ? 1 : -1); continue; }
        any = true;
        const sh = split(p.shell, 6, nx, nz, e), ins = split(p.inside, 8, nx, nz, e), sw = [[], []];
        for (const t of p.swirls) {
          const edge = [], two = split(t, 6, nx, nz, e, edge);
          if (two[0].length) sw[0].push(two[0], Float32Array.from(cap(edge, nx, nz, 1)));
          if (two[1].length) sw[1].push(two[1], Float32Array.from(cap(edge, nx, nz, -1)));
        }
        pieces.splice(pieces.indexOf(p), 1);
        p.group.traverse((o) => o.geometry?.dispose());
        cake.remove(p.group);
        [1, -1].forEach((k, i) => {
          const o = {
            sides: [...p.sides, { nx: nx * k, nz: nz * k, d: e * k }], dots: i ? far : near, at: p.at.slice(),
            shell: sh[i], swirls: sw[i], crumbs: p.crumbs.filter((c) => (c.x * nx + c.z * nz >= e) === (k > 0)),
            inside: join([ins[i], face(T, p.sides, nx, nz, e, k)]),
          };
          move(o, k);
          piece(o);
        });
      }
      if (any) cuts++;
      dirty = 60;
      return any;
    }

    // The small plate. It slides in after the first cut.
    const SPOT = new T.Vector3(), DISH = 1.12;
    const dish = mesh(new T.LatheGeometry([[0, 0.05], [0.72, 0.05], [0.82, 0.07], [1.08, 0.14], [DISH, 0.16], [1.1, 0.12], [0.84, 0.03], [0.7, 0], [0, 0]].map((q) => new T.Vector2(...q)), 80), china, scene);
    dish.visible = false;
    let come = 0, served = null; // come: 0 plate away, 1 plate in place

    // Lift a piece over to the plate, turned so its widest cut side faces us.
    function serve(p) {
      if (served || !cuts || !pieces.includes(p)) return;
      let x0 = 9, x1 = -9, z0 = 9, z1 = -9;
      for (const [x, z] of p.dots) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, wide = Math.max(...p.dots.map(([x, z]) => Math.hypot(x - cx, z - cz)));
      let best = null, long = -1;
      for (const f of p.sides) {
        const e = reach(p.sides.filter((o) => o !== f), f.nx, f.nz, f.d), half = Math.sqrt(Math.max(0, RAD * RAD - f.d * f.d));
        const l = e ? Math.min(e.hi, half) - Math.max(e.lo, -half) : 0;
        if (l > long) { long = l; best = f; }
      }
      let turn = -Math.atan2(-best.nx, -best.nz) - 0.42;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn)); // the short way round
      const holder = new T.Group();
      holder.position.set(cx + p.group.position.x, 0, cz + p.group.position.z);
      holder.applyMatrix4(cake.matrixWorld);
      scene.add(holder);
      p.group.position.set(-cx, 0, -cz);
      holder.add(p.group);
      pieces.splice(pieces.indexOf(p), 1);
      served = { holder, a: holder.position.clone(), yaw: holder.rotation.y, turn, size: Math.min(1, 1.0 / wide), k: 0 };
    }

    // The knife. Its edge is at y = 0 and its tip points along +x.
    const knife = new T.Group();
    const steel = new T.MeshStandardMaterial({ color: 0xf4f6f7, metalness: 0.45, roughness: 0.25, side: T.DoubleSide });
    const blade = new T.Shape();
    blade.moveTo(0, 0); blade.lineTo(1.8, 0); blade.quadraticCurveTo(2.1, 0.06, 2.2, 0.27); blade.lineTo(0, 0.32);
    mesh(new T.ExtrudeGeometry(blade, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 1 }), steel, knife).position.z = -0.006;
    const grip = mesh(new T.CapsuleGeometry(0.095, 0.62, 6, 16), new T.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.35 }), knife);
    grip.rotation.z = Math.PI / 2; grip.position.set(-0.38, 0.17, 0); grip.scale.z = 0.95;
    knife.visible = false;
    scene.add(knife);

    // The open slit the blade leaves behind it, one strip per piece it crosses.
    const slit = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0x5e070d, roughness: 1 }), 64);
    slit.count = 0; slit.frustumCulled = false;
    scene.add(slit);

    // Screen point to a point on top of the cake.
    const ray = new T.Raycaster(), topPlane = new T.Plane(new T.Vector3(0, 1, 0), -TALL);
    const aim = (e) => {
      const b = canvas.getBoundingClientRect();
      ray.setFromCamera(new T.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), cam);
    };
    const onTop = (e) => { aim(e); return ray.ray.intersectPlane(topPlane, new T.Vector3()); };
    const pieceAt = (e) => { // which piece is under the finger
      aim(e);
      const hit = ray.intersectObjects(pieces.map((p) => p.group), true)[0];
      return hit && pieces.find((p) => p.group === hit.object.parent);
    };

    let phase = "candles", wait = 0, from = null, to = null, touched = false;
    // One slice in progress: direction (dx, dz), line x*nx + z*nz = d, strips to open, and the blade's place `s` along it.
    let stroke = null;
    function lay(a, b) {
      const l = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / l, dz = (b.z - a.z) / l;
      const nx = dz, nz = -dx, d = a.x * nx + a.z * nz, strips = [];
      for (const p of pieces) {
        const e = d - (p.off[0] * nx + p.off[1] * nz), k = p.off[0] * dx + p.off[1] * dz;
        const c = Math.abs(e) < RAD && reach(p.sides, nx, nz, e);
        if (!c) continue;
        const half = Math.sqrt(RAD * RAD - e * e) + 0.035, lo = Math.max(c.lo, -half) + k, hi = Math.min(c.hi, half) + k;
        if (hi - lo > 0.05) strips.push([lo, hi]);
      }
      if (!strips.length) return null;
      return { dx, dz, nx, nz, d, strips, start: Math.min(...strips.map((q) => q[0])), end: Math.max(...strips.map((q) => q[1])) };
    }
    function slice(dt) {
      if (from && to && !(stroke && stroke.locked)) { // the first bit of the swipe sets the direction
        const l = Math.hypot(to.x - from.x, to.z - from.z), line = l > 0.22 && lay(from, to);
        if (line) stroke = { ...line, s: stroke ? stroke.s : line.start - 0.15, high: stroke ? stroke.high : 1, locked: l > 0.5 };
      }
      if (!stroke) return;
      const q = stroke;
      dirty = 3;
      q.high = Math.max(0, q.high - dt * 7); // blade goes down first
      if (!q.gone) {
        const goal = from ? Math.min(q.end, to.x * q.dx + to.z * q.dz) : q.end; // let go early and it finishes the slice
        if (q.high < 0.3 && goal > q.s) q.s = Math.min(goal, q.s + Math.max((goal - q.s) * Math.min(1, dt * 16), dt * (from ? 0.6 : 4)));
        if (q.s >= q.end - 0.01) {
          cut(q.nx, q.nz, q.d);
          touched = true; from = to = null; q.gone = 0.001; q.locked = true;
        }
      } else { q.gone += dt; q.s += dt * 1.2; }
      const up = q.gone ? step(0.08, 0.5, q.gone) * 1.6 : q.high * 1.2;
      knife.visible = true;
      knife.matrixAutoUpdate = false;
      knife.matrix.makeBasis(new T.Vector3(0, -1, 0), new T.Vector3(-q.dx, 0, -q.dz), new T.Vector3(q.dz, 0, -q.dx));
      knife.matrix.setPosition(q.nx * q.d + q.dx * q.s, TALL + 0.42 + up, q.nz * q.d + q.dz * q.s);
      slit.count = 0;
      if (!q.gone) {
        const o = new T.Object3D();
        for (const [lo, hi] of q.strips) {
          const e = Math.min(hi, q.s), w = e - lo;
          if (w <= 0.01 || slit.count >= 64) continue;
          o.position.set(q.nx * q.d + q.dx * (lo + w / 2), (TALL + 0.024) / 2, q.nz * q.d + q.dz * (lo + w / 2));
          o.rotation.y = Math.atan2(-q.dz, q.dx);
          o.scale.set(w, TALL + 0.024, 0.03);
          o.updateMatrix();
          slit.setMatrixAt(slit.count++, o.matrix);
        }
        slit.instanceMatrix.needsUpdate = true;
      }
      if (q.gone > 0.5) { stroke = null; knife.visible = false; knife.matrixAutoUpdate = true; }
    }

    let pressed = null;
    const down = (e) => {
      if (phase !== "cut" || !e.isPrimary || e.button || stroke) return;
      e.preventDefault();
      pressed = e;
      from = to = onTop(e);
      try { root.setPointerCapture(e.pointerId); } catch {}
    };
    const drag = (e) => { if (from && e.isPrimary) to = onTop(e) || to; };
    const up = (e) => {
      if (!e.isPrimary || !pressed) return;
      const tap = !stroke && Math.hypot(e.clientX - pressed.clientX, e.clientY - pressed.clientY) < 12;
      const hit = tap && cuts && !served && pieceAt(pressed);
      from = to = pressed = null;
      if (hit) serve(hit);
    };
    const on = { pointerdown: down, pointermove: drag, pointerup: up, pointercancel: up };
    for (const k in on) root.addEventListener(k, on[k]);

    // Cake stand
    mesh(new T.LatheGeometry([[0, 0], [1.75, 0], [1.86, 0.035], [1.92, 0.085], [1.95, 0.085], [1.93, 0.02], [1.84, -0.05], [1.5, -0.09], [0.4, -0.13], [0.27, -0.24], [0.21, -0.42], [0.25, -0.6], [0.5, -0.72], [0.78, -0.78], [0.8, -0.82], [0, -0.82]].map((q) => new T.Vector2(...q)), 96), china).position.y = -0.005;
    const floor = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: 0.34 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.82; floor.receiveShadow = true;
    scene.add(floor);

    // Candles
    const wax = new T.MeshStandardMaterial({ color: 0xfff1d6, roughness: 0.36 });
    const black = new T.MeshStandardMaterial({ color: 0x1b1512, roughness: 1 });
    const candles = [[2, -0.36, 0.06], [5, 0.36, -0.06]].map(([d, x, turn], n) => {
      const g = new T.Group();
      g.position.set(x, TALL - 0.04, -0.3); g.rotation.y = turn; g.scale.setScalar(1.16);
      cake.add(g);
      const V = (q) => new T.Vector3(q[0], q[1], 0);
      for (const line of DIGIT[d].lines) {
        const c = line.length === 2 ? new T.LineCurve3(V(line[0]), V(line[1])) : new T.CatmullRomCurve3(line.map(V));
        mesh(new T.TubeGeometry(c, 48, 0.066, 18), wax, g);
        for (const e of [line[0], line[line.length - 1]]) mesh(new T.SphereGeometry(0.066, 18, 14), wax, g).position.copy(V(e));
      }
      const [tx, ty] = DIGIT[d].top;
      mesh(new T.CylinderGeometry(0.009, 0.011, 0.12, 8), black, g).position.set(tx, ty + 0.06, 0);
      const fu = { uLean: { value: 0 }, uLife: { value: 1 }, uT: { value: n * 5 } };
      const fg = new T.PlaneGeometry(0.3, 0.42); fg.translate(0, 0.21, 0);
      const flame = new T.Mesh(fg, new T.ShaderMaterial({ vertexShader: FLAME_V, fragmentShader: FLAME_F, uniforms: fu, transparent: true, depthWrite: false }));
      flame.position.set(tx, ty + 0.075, 0); flame.renderOrder = 2; flame.frustumCulled = false; g.add(flame);
      const light = new T.PointLight(0xffa24a, 1, 3.2, 1.8);
      light.position.set(tx, ty + 0.26, 0.1); g.add(light);
      const sg = new T.BufferGeometry(), N = 46;
      sg.setAttribute("position", new T.Float32BufferAttribute(new Float32Array(N * 3), 3));
      sg.setAttribute("aK", new T.Float32BufferAttribute(Array.from({ length: N }, (_, i) => i / N), 1));
      const su = { uAge: { value: -1 }, uPx: { value: 1 } };
      const smoke = new T.Points(sg, new T.ShaderMaterial({ vertexShader: SMOKE_V, fragmentShader: SMOKE_F, uniforms: su, transparent: true, depthWrite: false }));
      smoke.position.set(tx, ty + 0.12, 0); smoke.frustumCulled = false; smoke.renderOrder = 3; g.add(smoke);
      return { g, fu, su, light, flame, mid: new T.Vector3(0, 0.62, 0) };
    });

    const buttons = [...root.querySelectorAll(".candle")];
    const digits = root.querySelector(".count"), card = root.querySelector(".wishcard");
    let wide = false;
    // Frame the cake; once the plate arrives, make room for both.
    const frameUp = (turn = 0) => {
      const k = step(0, 1, come), tan = Math.tan((cam.fov * Math.PI) / 360), side = wide ? k : 0, low = wide ? 0 : k;
      const far = Math.max((4.1 + 3.4 * side) / (2 * tan * cam.aspect), (5.3 + 1.3 * low + 0.3 * side) / (2 * tan)) + 1.2 + 0.9 * low;
      const x = 1.15 * side, a = far * 0.94;
      cam.position.set(x + a * Math.sin(turn), 0.9 + far * 0.36, a * Math.cos(turn));
      cam.lookAt(x, 1.2 - 0.85 * low - 0.1 * side, 0.5 * low);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    };
    const size = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      // Sharp, but never more than about 2 million pixels.
      renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1 : 2, Math.max(0.75, Math.sqrt((lite ? 0.9e6 : 2e6) / (w * h)))));
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      wide = cam.aspect > 1.15;
      // The small plate goes beside the cake on wide screens, in front on tall ones.
      if (wide) SPOT.set(3.25, -0.82, 0.9); else SPOT.set(-0.15, -0.82, 3.05);
      if (come === 1) dish.position.copy(SPOT);
      if (served && served.k === 1) { served.holder.position.x = SPOT.x; served.holder.position.z = SPOT.z; }
      frameUp();
      dirty = 5;
      const tan = Math.tan((cam.fov * Math.PI) / 360), unit = h / (2 * tan * cam.position.length());
      for (const c of candles) c.su.uPx.value = renderer.domElement.height / (2 * tan);
      for (const b of buttons) { b.style.width = `${unit * 0.72}px`; b.style.height = `${unit * 1.6}px`; }
    };
    begin();
    size();
    addEventListener("resize", size);

    // Every few seconds wind blows in from the right and bends the flames, until she puts them out.
    const wind = root.querySelector(".wind");
    let gustAt = 0.9;

    let frame, t = 0, last = 0, sway = 1;
    const v = new T.Vector3();
    const tick = (ms) => {
      frame = requestAnimationFrame(tick);
      const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0;
      last = ms; t += dt;
      if (lostAt && performance.now() - lostAt > 1200) again();
      if (phase === "candles" && finished) { phase = "wish"; card.hidden = false; }
      if (phase === "wish" && (wait += dt) >= WISH) { phase = "cut"; wait = 0; card.hidden = true; }
      if (phase === "wish") digits.textContent = Math.max(1, Math.ceil(WISH - wait));
      if (phase === "cut") {
        wait += dt;
        if (wait > 60) onReady(); // never leave her stuck here
        for (const c of candles) { // lift the candles out of the way
          const k = Math.min(1, wait / 0.7);
          c.g.position.y = TALL - 0.04 + 1.6 * k * k; c.g.scale.setScalar(Math.max(0.001, 1.16 * (1 - k * k))); c.g.visible = k < 1;
        }
        if (wait < 0.9) dirty = 2;
        slice(dt);
        if (!stroke && !touched && !from && wait > 0.8) { // show what to do until the first cut
          const k = (wait * 0.45) % 1, s = step(0.05, 0.8, k);
          knife.visible = true;
          knife.position.set(-1.0 + 1.1 * s, TALL + 0.5 - 0.12 * Math.sin(Math.PI * s), 0.75 - 0.5 * s);
          knife.rotation.set(0, 0.42, 0);
          dirty = 2;
        } else if (!stroke) knife.visible = false;
      }
      for (const p of pieces) {
        for (const i of [0, 1]) p.at[i] += (p.off[i] - p.at[i]) * Math.min(1, dt * 7);
        p.group.position.set(p.at[0], 0, p.at[1]);
      }
      if (cuts && come < 1) {
        come = Math.min(1, come + dt / 0.9); dirty = 3;
        dish.visible = true;
        const far = 3.5 * (1 - step(0, 1, come));
        dish.position.set(SPOT.x + (wide ? far : 0), SPOT.y, SPOT.z + (wide ? 0 : far));
      }
      if (cuts && !served && !stroke && pieces.length) { // the smallest slice hops: tap me
        const small = pieces.reduce((a, b) => (b.dots.length < a.dots.length ? b : a)), h = (t % 2.6) / 0.5;
        small.group.position.y = h < 1 ? 0.16 * Math.sin(Math.PI * h) : 0;
        if (h < 1.2) dirty = 2;
      }
      if (served && served.k < 1) {
        dirty = 3;
        const v = served, k = (v.k = Math.min(1, v.k + dt / 1.5)), across = step(0.25, 0.8, k);
        v.holder.position.set(v.a.x + (SPOT.x - v.a.x) * across, 2.1 * step(0, 0.35, k) * (1 - step(0.62, 1, k)) + (SPOT.y + 0.055) * step(0.62, 1, k), v.a.z + (SPOT.z - v.a.z) * across);
        v.holder.rotation.y = v.yaw + (v.turn - v.yaw) * across;
        v.holder.scale.setScalar(1 + (v.size - 1) * across);
        if (k === 1) onReady();
      }
      sway += ((phase === "cut" ? 0 : 1) - sway) * Math.min(1, dt * 2);
      frameUp(0.09 * Math.sin(t * 0.5) * sway); // the camera sways, so the shadows can stay put
      cake.updateMatrixWorld();
      const real = root.classList.contains("blowing");
      if (phase === "candles" && t > gustAt) {
        gustAt = t + 4.4;
        wind.classList.remove("gust"); wind.getBoundingClientRect(); wind.classList.add("gust");
      }
      if (phase !== "candles" && !wind.hasAttribute("hidden")) wind.setAttribute("hidden", "");
      const since = t - (gustAt - 4.4), puff = phase === "candles" && since > 0.45 && since < 1.7;
      const lean = real ? 1 : puff ? 0.8 + 0.2 * Math.sin(t * 26) : 0;
      candles.forEach((c, i) => {
        const out = buttons[i].classList.contains("out");
        c.fu.uT.value += dt;
        c.fu.uLean.value += (lean - c.fu.uLean.value) * Math.min(1, dt * 14);
        c.fu.uLife.value = Math.max(0, out ? c.fu.uLife.value - dt * 7 : (1 - 0.35 * c.fu.uLean.value) * (1 + 0.06 * Math.sin(t * 9 + i * 2)));
        c.flame.visible = c.fu.uLife.value > 0.02;
        c.light.intensity = 0.9 * c.fu.uLife.value * (1 + 0.12 * Math.sin(t * 13 + i * 4) + 0.08 * Math.sin(t * 23));
        if (out) c.su.uAge.value = Math.max(0, c.su.uAge.value) + dt;
        v.copy(c.mid).applyMatrix4(c.g.matrixWorld).project(cam); // keep the tap area on the candle
        buttons[i].style.left = `${(v.x * 0.5 + 0.5) * 100}%`;
        buttons[i].style.top = `${(0.5 - v.y * 0.5) * 100}%`;
      });
      if (lostAt) return;
      if (dirty > 0) { dirty--; renderer.shadowMap.needsUpdate = true; }
      renderer.render(scene, cam);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("resize", size);
      for (const k in on) root.removeEventListener(k, on[k]);
      for (const sc of [scene, room]) sc.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.bumpMap?.dispose(); o.material?.dispose(); });
      scene.environment.dispose();
      renderer.dispose();
    };
  }

  const lit = () => [...root.querySelectorAll(".candle:not(.out)")];

  function putOut(c) {
    c.classList.add("out");
    if (finished || lit().length) return;
    finished = true;
    closeMic(); // the wish, then the knife, are timed in build()
  }

  function closeMic() {
    cancelAnimationFrame(raf);
    root?.classList.remove("blowing");
    stream?.getTracks().forEach((t) => t.stop());
    ctx?.close().catch(() => {});
    stream = ctx = null;
  }

  // The sound part has to be opened inside her tap. The question waits until she has seen the wind.
  async function openMic(seen) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!navigator.mediaDevices?.getUserMedia || !AC) return;
    const mine = (ctx = new AC());
    let s;
    await seen;
    if (!running || finished || ctx !== mine) return;
    try {
      // Phone voice filters remove blowing noise, so ask for them to be off.
      s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch {
      if (ctx === mine) closeMic();
      return; // tapping the candles still works
    }
    // She may have moved on, or tapped the candles out, while the question was up.
    if (!running || finished || ctx !== mine) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s;
    mine.resume().catch(() => {});
    const an = mine.createAnalyser();
    an.fftSize = 1024;
    mine.createMediaStreamSource(s).connect(an);
    listen(an);
  }

  // Blowing is a steady loud noise. Speech and taps are shorter bursts.
  function listen(an) {
    const buf = new Uint8Array(an.fftSize);
    let room = 0.01, blow = 0, last = performance.now();
    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      an.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      const loud = Math.sqrt(sum / buf.length);
      const blowing = loud > Math.max(0.09, room * 3.5);
      if (!blowing) room += (loud - room) * 0.03;
      blow = blowing ? blow + dt : Math.max(0, blow - dt * 2);
      root.classList.toggle("blowing", blowing);
      if (blow > 0.45) {
        blow = 0.1; // the second candle needs a little more breath
        putOut(lit()[0]);
      }
    };
    raf = requestAnimationFrame(tick);
  }

  return {
    start(el, onDone) {
      root = el;
      done = onDone;
      running = true;
      finished = false;
      root.innerHTML = `<canvas draggable="false" aria-label="Red velvet cake"></canvas>
        <button class="candle" aria-label="First candle"></button><button class="candle" aria-label="Second candle"></button>
        <svg class="wind" viewBox="0 0 320 130" aria-hidden="true">
          <path pathLength="100" style="--d:0s" d="M316 42 C250 26 170 58 84 42 C52 36 44 8 66 6 C84 5 86 26 70 28"/>
          <path pathLength="100" style="--d:.12s" d="M300 70 C230 56 140 86 14 66"/>
          <path pathLength="100" style="--d:.26s" d="M318 98 C250 84 180 112 104 96 C78 91 66 112 82 121 C96 127 106 114 96 106"/>
        </svg>
        <div class="wishcard" role="status" hidden><p>Make your wishes poopii</p><b class="count">10</b></div>`;
      for (const c of root.querySelectorAll(".candle")) {
        const out = () => { if (!c.classList.contains("out")) putOut(c); };
        c.addEventListener("click", out);
      }
      let shown;
      openMic(new Promise((ok) => { shown = ok; }));
      let told = false; // the arrow comes once a slice is on the plate
      const canvas = root.querySelector("canvas");
      return Flower.load().then((T) => { if (running && canvas.isConnected) { clear = build(T, canvas, () => { if (!told) { told = true; done(); } }); setTimeout(shown, 3000); } });
    },
    stop() { running = false; closeMic(); clear?.(); clear = null; },
  };
})();
