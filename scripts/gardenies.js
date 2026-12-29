// Our gardenies: pets that wander, chase a ball and give rocks. Rocks pay for training.
// Behaviour is modelled on VS Code Pets (github.com/tonybaloney/vscode-pets).
(() => {
  const $ = (s) => document.querySelector(s);
  const stage = $("#stage"), lawn = $("#lawn"), pile = $("#pile"), ballBtn = $("#ball"), trainBtn = $("#train"), training = $("#training"), thrower = $("#thrower");
  const rand = (a, b) => a + Math.random() * (b - a);
  const INK = "#000", BALL = "#1fc42e";

  // --- Rocks, kept on her phone ---
  const KEY = "gardenies";
  let saved = { rocks: 0, petted: {} };
  const read = () => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s) saved = { rocks: Math.max(0, Math.floor(s.rocks) || 0), petted: s.petted || {} };
    } catch { /* storage blocked: rocks last until the page closes */ }
  };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* same */ } };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  read();

  // --- Pixel drawing ---
  function pixels(w, h, paint) {
    const c = document.createElement("canvas"), g = c.getContext("2d"), cells = new Map();
    c.width = w; c.height = h; c.className = "px";
    const dot = (x, y, col) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) cells.set(y * w + x, col); };
    const box = (x, y, bw, bh, col) => { for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) dot(x + i, y + j, col); };
    const oval = (cx, cy, rx, ry, col) => {
      for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) dot(x, y, col);
    };
    // Black line around everything painted so far.
    const line = () => {
      const add = [];
      for (const k of cells.keys()) {
        if (cells.get(k) === INK) continue;
        const x = k % w, y = (k - x) / w;
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + i >= 0 && x + i < w && y + j >= 0 && y + j < h && !cells.has((y + j) * w + x + i)) add.push([x + i, y + j]);
      }
      for (const [x, y] of add) dot(x, y, INK);
    };
    paint({ dot, box, oval, line });
    for (const [k, col] of cells) { g.fillStyle = col; g.fillRect(k % w, Math.floor(k / w), 1, 1); }
    return c;
  }

  // Steps for four legs: forward or back, and lifted or not.
  const STEP = [[0, 0], [1, 1], [0, 0], [-1, 0]];
  const leg = (i, f, go) => (go ? STEP[(f + (i % 2) * 2) % 4] : [0, 0]);

  // Her lamb: pale curly wool, plain face, floppy ear, pink stitches, pale pink bow.
  function lamb(f, s) {
    const go = s === "walk" || s === "run", lie = s === "lie", glad = s === "swipe";
    const up = s === "run" ? [0, 2, 3, 1][f] : glad ? [0, 2, 2, 0][f] : 0, y = 3 - up + (lie ? 4 : 0), nod = s === "idle" && f > 1 ? 1 : 0;
    return pixels(27, 23, ({ dot, box, oval, line }) => {
      const wool = "#e9e4ea", dark = "#c3bbc9", face = "#fbf6f4";
      if (!lie) [5, 8, 13, 16].forEach((x, i) => { const [dx, lift] = leg(i, f, go); box(x + dx, y + 15, 2, 4 - lift, i % 2 ? face : dark); });
      oval(10.5, y + 11.5, 7.5, 4.6, wool);
      for (const [x, v] of [[4, 9], [7, 7], [11, 7], [15, 8], [3, 12], [5, 15], [9, 16], [13, 16], [17, 14]]) oval(x, y + v, 1.9, 1.9, wool);
      oval(2, y + 10, 1.2, 1.2, wool);
      const h = y + nod;
      for (const [x, v] of [[16, 4], [18, 2.6], [21, 2.8], [22.6, 5], [15.5, 7]]) oval(x, h + v, 2, 2, wool);
      oval(20, h + 7, 4, 4, face);
      line();
      for (const [x, v] of [[6, 10], [7, 11], [8, 10], [11, 12], [12, 13], [13, 12], [6, 14], [7, 15], [8, 14]]) dot(x, y + v, dark);
      for (const [x, v] of [[17, 3], [18, 4], [19, 3], [21, 4]]) dot(x, h + v, dark);
      box(14, h + 7, 4, 1, INK); box(12, h + 8, 5, 2, "#d8d0d6"); box(12, h + 10, 4, 1, INK); box(11, h + 8, 1, 2, INK); box(17, h + 8, 1, 1, INK);
      glad ? box(20, h + 7, 2, 1, INK) : box(20, h + 6, 1, 2, INK);
      dot(23, h + 7, "#e08a98"); dot(22, h + 9, "#e08a98"); dot(23, h + 8, "#e08a98");
      box(16, h + 12, 2, 2, "#e6b9bd"); dot(18, h + 13, "#b9868d"); box(19, h + 12, 2, 2, "#e6b9bd");
      if (s === "with_ball") { oval(24, h + 10, 1.5, 1.5, BALL); }
    });
  }

  // Her bunny: cream fur, long droopy ears, peach nose, and its red flower.
  function bunny(f, s) {
    const go = s === "walk" || s === "run", lie = s === "lie", glad = s === "swipe";
    const hop = go ? [0, 2, 3, 1][f] * (s === "run" ? 1.4 : 0.7) : glad ? [0, 2, 2, 0][f] : 0, y = 4 - Math.round(hop) + (lie ? 2 : 0), nod = s === "idle" && f > 1 ? 1 : 0, air = go && (f === 1 || f === 2);
    return pixels(27, 24, ({ dot, box, oval, line }) => {
      const fur = "#fbf1e4", dark = "#d9c6b2", pink = "#eda48f";
      if (!lie) { box(air ? 2 : 5, y + 17, 6, 2, dark); box(air ? 17 : 15, y + 15, 2, 4, dark); }
      oval(9, y + 12.5, 6, 5, fur); oval(13, y + 12.5, 4, 4, fur); oval(2.5, y + 12, 1.7, 1.7, "#fffdf8");
      const h = y + nod;
      oval(17.5, h + 6, 4.6, 4.2, fur);
      line();
      for (const [x, v] of [[6, 14], [7, 15], [8, 15], [9, 14], [5, 11], [8, 10]]) dot(x, y + v, dark);
      if (!lie) { box(12, y + 16, 4, 1, dark); }
      // near ear, hanging behind the cheek
      const swing = air ? -2 : 0;
      for (let i = 0; i < 10; i++) { const x = 14 - Math.sin(i / 4) * 2.4 + (i > 4 ? swing : 0); box(x - 2, h + 2 + i, 5, 1, INK); }
      box(13, h + 1, 3, 1, INK);
      for (let i = 0; i < 9; i++) { const x = 14 - Math.sin(i / 4) * 2.4 + (i > 4 ? swing : 0); box(x - 1, h + 2 + i, 3, 1, i > 2 && i < 8 ? "#fffaf2" : fur); if (i > 2 && i < 7) dot(x, h + 2 + i, "#f3cdbf"); }
      glad ? box(18, h + 6, 2, 1, INK) : box(18, h + 5, 1, 2, INK);
      box(21, h + 6, 2, 1, pink); dot(21, h + 7, pink);
      if (s === "with_ball") oval(22, h + 10, 1.5, 1.5, BALL);
      else {
        // the flower, held at the chest
        box(21, y + 15, 1, 4, "#35573c"); box(19, y + 16, 2, 1, "#4c7a50"); box(22, y + 17, 2, 1, "#4c7a50");
        box(19, y + 12, 5, 3, "#a3141d"); box(20, y + 12, 3, 2, "#d9262f"); dot(19, y + 11, "#d9262f"); dot(21, y + 11, "#d9262f"); dot(23, y + 11, "#d9262f");
      }
    });
  }

  // Two more dogs. Yangzhies: brown curls in a white knit sweater. Snuggles: pink, with hot pink ears and feet and a white muzzle.
  const pup = (c) => (f, s) => {
    const go = s === "walk" || s === "run", lie = s === "lie", glad = s === "swipe";
    const up = s === "run" ? [0, 2, 3, 1][f] : glad ? [0, 2, 2, 0][f] : 0, y = 3 - up + (lie ? 4 : 0), nod = s === "idle" && f > 1 ? 1 : 0, wag = f % 2 && !lie ? 1 : 0;
    return pixels(28, 23, ({ dot, box, oval, line }) => {
      const h = y + nod;
      if (!lie) [5, 8, 14, 17].forEach((x, i) => { const [dx, lift] = leg(i, f, go); box(x + dx, y + 14, 2, 5 - lift, i % 2 ? c.fur : c.dark); box(x + dx, y + 17 - lift, 2, 2, c.feet); });
      box(2 - wag, y + 6, 2, 3, c.fur); box(3, y + 8, 2, 3, c.fur);
      oval(11, y + 11.6, 7.4, 4.3, c.fur);
      if (c.knit) { oval(11.5, y + 11.6, 5.6, 4.6, c.knit); box(9, y + 7, 7, 9, c.knit); }
      oval(19, h + 6, 4.6, 4.3, c.fur);
      if (c.curls) for (const [x, v] of [[15.5, 3], [18, 1.8], [21, 2]]) oval(x, h + v, 1.6, 1.4, c.fur);
      oval(23, h + 7.6, 2.8, 2.2, c.muzzle);
      line();
      if (c.knit) {
        for (const x of [8, 10, 12, 14]) for (const v of [9, 11, 13]) dot(x, y + v + (x % 4 ? 0 : 1), c.rib);
        box(6, y + 15, 10, 1, c.rib); box(15, h + 10, 4, 2, c.knit); box(15, h + 12, 4, 1, c.rib);
      } else for (const [x, v] of [[6, 11], [8, 13], [10, 10], [12, 12], [7, 14], [14, 14]]) dot(x, y + v, c.dark);
      box(14, h + 3, 4, 7, INK); box(15, h + 2, 2, 9, INK); box(15, h + 3, 2, 7, c.ear); // ear
      glad ? box(20, h + 5, 2, 1, INK) : box(20, h + 4, 1, 2, INK);
      box(24, h + 6, 2, 2, "#17120f"); dot(23, h + 9, "#17120f"); dot(22, h + 8, "#17120f");
      if (s === "with_ball") oval(24, h + 11, 1.5, 1.5, BALL);
    });
  };
  const yangzhies = pup({ fur: "#a8764a", dark: "#80552f", feet: "#a8764a", ear: "#80552f", muzzle: "#c79a6c", knit: "#f8f3e8", rib: "#d5cbb8", curls: true });
  const snuggles = pup({ fur: "#f7b7c4", dark: "#e893a8", feet: "#ec3d8f", ear: "#ec3d8f", muzzle: "#fff8f6" });

  const ROCK = ["#a9a29a", "#8f8a86", "#b7aa98"].map((col, i) => pixels(10, 8, ({ box, oval, line, dot }) => {
    oval(4.5, 4.2, 3.4 + (i === 1 ? 0.4 : 0), 2.7, col); line();
    box(3, 2, 2, 1, "#d8d1c6"); dot(6, 5, "#6d6864"); dot(5, 6, "#6d6864");
  }).toDataURL());
  const HEART = pixels(9, 8, ({ box, line }) => { box(2, 1, 2, 1, "#d9262f"); box(5, 1, 2, 1, "#d9262f"); box(1, 2, 7, 2, "#d9262f"); box(2, 4, 5, 1, "#d9262f"); box(3, 5, 3, 1, "#d9262f"); box(4, 6, 1, 1, "#d9262f"); line(); }).toDataURL();
  const BALLPIC = pixels(7, 7, ({ oval, line, dot }) => { oval(3, 3, 2, 2, BALL); line(); dot(2, 2, "#b6f5a0"); }).toDataURL();
  const FLOWER = pixels(7, 9, ({ box, dot }) => { box(3, 4, 1, 5, "#4c6a2c"); dot(4, 7, "#4c6a2c"); box(2, 1, 3, 3, "#c8202b"); dot(3, 0, "#c8202b"); dot(1, 2, "#c8202b"); dot(5, 2, "#c8202b"); dot(3, 4, "#c8202b"); dot(3, 2, "#f7d36b"); }).toDataURL();
  const TUFT = pixels(7, 4, ({ box, dot }) => { box(1, 1, 1, 3, "#5f7d36"); box(3, 0, 1, 4, "#5f7d36"); box(5, 1, 1, 3, "#5f7d36"); dot(0, 0, "#5f7d36"); dot(6, 0, "#5f7d36"); }).toDataURL();

  // --- Sprites. Size is in pixel-art pixels; "u" is how big one of those is on screen. ---
  let u = 4;
  const measure = () => { u = stage.clientHeight < 480 ? 3 : Math.min(stage.clientWidth, stage.clientHeight) < 620 ? 4 : 5; };
  measure();

  const gifs = (colour, states) => () => {
    const el = document.createElement("div"), pics = {};
    for (const s of states) {
      const i = new Image();
      i.alt = ""; i.draggable = false; i.hidden = s !== "idle"; i.src = `art/pets/${colour}_${s}_8fps.gif`;
      i.onload = () => { i.style.width = `${(i.naturalWidth / 5) * u}px`; i.style.height = `${(i.naturalHeight / 5) * u}px`; };
      pics[s] = i; el.append(i);
    }
    return { el, tick() {}, fit() { for (const i of Object.values(pics)) if (i.naturalWidth) i.onload(); }, set(s) { for (const k in pics) pics[k].hidden = k !== (pics[s] ? s : "idle"); } };
  };
  const drawn = (paint) => {
    const cache = {};
    const frames = (s) => (cache[s] ||= [0, 1, 2, 3].map((f) => paint(f, s)));
    return () => {
      const a = frames("idle")[0], el = document.createElement("canvas"), g = el.getContext("2d");
      el.className = "px"; el.width = a.width; el.height = a.height;
      let state = "idle", last = -1;
      const show = (f) => { g.clearRect(0, 0, el.width, el.height); g.drawImage(frames(state)[f], 0, 0); last = f; };
      show(0);
      const fit = () => { el.style.width = `${el.width * u}px`; el.style.height = `${el.height * u}px`; };
      fit();
      return { el, fit, set(s) { state = s; last = -1; }, tick(t) { const f = Math.floor(t * (state === "run" ? 10 : state === "idle" ? 3 : 7)) % 4; if (f !== last) show(f); } };
    };
  };
  const PETS = {
    dog: { label: "shortbreadies", make: gifs("brown", ["idle", "walk", "run", "swipe", "with_ball", "lie"]), speed: 1.1 },
    duck: { label: "duckies", make: gifs("yellow", ["idle", "walk", "run", "swipe", "with_ball"]), speed: 1.25 },
    lamb: { label: "lambies", make: drawn(lamb), speed: 0.9 },
    bunny: { label: "bunchies", make: drawn(bunny), speed: 1.05 },
    yangzhies: { label: "yangzhies", make: drawn(yangzhies), speed: 1.1 },
    snuggles: { label: "snuggles", make: drawn(snuggles), speed: 0.95 },
  };

  // --- Garden ---
  const size = () => ({ w: lawn.clientWidth, h: lawn.clientHeight });
  const half = () => 13 * u;
  const spot = () => { const { w, h } = size(); return [rand(half(), w - half()), rand(Math.min(20 * u, h * 0.6), h - 4)]; };
  const put = (el, x, y, z = y) => { el.style.transform = `translate(${x}px, ${y}px)`; el.style.zIndex = Math.round(z) + 10; };
  const pic = (src, w, cls) => { const i = new Image(); i.src = src; i.alt = ""; i.className = cls; i.style.width = `${w}px`; return i; };

  const decor = Array.from({ length: 18 }, (_, i) => ({ fx: ((i * 0.618) % 1) * 0.94 + 0.01, fy: ((i * i * 0.271 + 0.1) % 1) * 0.86 + 0.06, el: pic(i % 3 ? TUFT : FLOWER, 1, "decor") }));
  lawn.append(...decor.map((d) => d.el));

  const pets = Object.entries(PETS).map(([name, def]) => {
    const el = document.createElement("button"), sprite = def.make();
    el.className = "pet"; el.setAttribute("aria-label", def.label);
    const tag = document.createElement("span");
    tag.className = "tag"; tag.textContent = def.label;
    el.append(sprite.el, tag);
    lawn.append(el);
    const [x, y] = spot(), p = { name, def, el, sprite, x, y, tx: x, ty: y, state: "", until: 0, left: false };
    el.addEventListener("pointerdown", (e) => { e.preventDefault(); pet(p); });
    el.addEventListener("click", (e) => { if (e.detail === 0) pet(p); });
    return p;
  });

  let clock = 0, ball = null;
  function set(p, state, secs = 0) {
    p.until = clock + secs;
    if (p.state !== state) { p.state = state; p.sprite.set(state); }
  }
  function wander(p) {
    const r = Math.random();
    if (r < 0.55) { [p.tx, p.ty] = spot(); set(p, "walk", 60); }
    else if (r < 0.67) { [p.tx, p.ty] = spot(); set(p, "run", 60); }
    else if (r < 0.8) set(p, "lie", rand(3, 6));
    else set(p, "idle", rand(1.5, 4));
  }
  pets.forEach((p) => set(p, "idle", rand(0.5, 2.5)));

  // Petting: a heart every time, a rock once a day from each.
  function pet(p) {
    p.el.classList.add("named"); // phones have no hover, so a tap shows the name too
    clearTimeout(p.naming);
    p.naming = setTimeout(() => p.el.classList.remove("named"), 1800);
    if (p.state === "with_ball") return;
    set(p, "swipe", 1.1);
    const heart = pic(HEART, 9 * u * 0.8, "love");
    lawn.append(heart);
    heart.style.left = `${p.x - 3.6 * u}px`; heart.style.top = `${p.y - p.el.offsetHeight - 26 - 8 * u}px`; heart.style.zIndex = 5000;
    setTimeout(() => heart.remove(), 900);
    read();
    if (saved.petted[p.name] === today()) return;
    saved.petted[p.name] = today();
    saved.rocks++;
    save();
    const rock = pic(ROCK[saved.rocks % 3], 10 * u * 0.8, "fly"), { h } = size();
    lawn.append(rock);
    rock.style.zIndex = 4000;
    const x = p.x, y = p.y - 14 * u, ex = 30, ey = h - 60;
    rock.animate([
      { transform: `translate(${x}px, ${y}px)` },
      { transform: `translate(${(x + ex) / 2}px, ${Math.min(y, ey) - 70}px) rotate(180deg)`, offset: 0.5 },
      { transform: `translate(${ex}px, ${ey}px) rotate(360deg)` },
    ], { duration: 700, easing: "linear" }).onfinish = () => { rock.remove(); showRocks(); };
  }

  // The pile grows to 36 rocks; the number keeps the real total.
  function showRocks() {
    pile.querySelectorAll("img").forEach((i) => i.remove());
    const n = Math.min(36, saved.rocks), k = u * 0.75, rw = 8 * k, rh = 5 * k;
    let base = 1;
    while ((base * (base + 1)) / 2 < n) base++;
    for (let i = 0, row = 0, col = 0; i < n; i++) {
      const r = pic(ROCK[(i * 7) % 3], 10 * k, "");
      r.style.left = `${col * rw + (row * rw) / 2}px`; r.style.bottom = `${row * rh + 42}px`;
      pile.append(r);
      if (++col >= base - row) { col = 0; row++; }
    }
    $("#count").textContent = saved.rocks;
    trainBtn.disabled = saved.rocks < 1;
    pile.style.zIndex = Math.round(size().h) - 20;
  }

  // Ball: everyone runs for it, the first one there gets it.
  ballBtn.addEventListener("click", () => {
    if (ball) return;
    const { w, h } = size(), [x, y] = spot(), el = pic(BALLPIC, 7 * u * 0.8, "ball");
    lawn.append(el);
    ball = { el, sx: w / 2, sy: h + 40, x, y, t: 0, held: false };
    ballBtn.disabled = true;
    for (const p of pets) { p.tx = x; p.ty = y; set(p, "run", 60); }
  });
  function moveBall(dt) {
    if (!ball || ball.held) return;
    const b = ball;
    b.t += dt;
    const FLY = 0.9, n = Math.min(1, b.t / FLY), after = b.t - FLY;
    const up = after < 0 ? Math.sin(n * Math.PI) * 130 : Math.abs(Math.sin(after * 7)) * 34 * Math.exp(-after * 2.4);
    const gx = b.sx + (b.x - b.sx) * n, gy = b.sy + (b.y - b.sy) * n;
    put(b.el, gx - 2.8 * u, gy - up - 5.6 * u, gy);
    if (n < 1) return;
    const near = pets.filter((p) => p.state === "run" && Math.hypot(p.x - b.x, p.y - b.y) < 9 * u);
    if (!near.length) {
      // Petting stops a pet mid-chase; send it back after the ball.
      for (const p of pets) if (p.state !== "swipe") { p.tx = b.x; p.ty = b.y; set(p, "run", 60); }
      return;
    }
    b.held = true; b.el.remove();
    for (const p of pets) set(p, p === near[0] ? "with_ball" : "idle", p === near[0] ? 2.6 : rand(1, 3));
    setTimeout(() => { ball = null; ballBtn.disabled = false; }, 2600);
  }

  function movePet(p, dt) {
    if (p.state === "walk" || p.state === "run") {
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy), v = (p.state === "run" ? 32 : 11) * u * p.def.speed * dt;
      if (Math.abs(dx) > 2) p.left = dx < 0;
      if (d <= v) { p.x = p.tx; p.y = p.ty; if (!ball || ball.held) set(p, "idle", rand(0.8, 3)); }
      else { p.x += (dx / d) * v; p.y += (dy / d) * v; }
    } else if (clock > p.until) wander(p);
    p.sprite.tick(clock);
    p.sprite.el.style.transform = p.left ? "scaleX(-1)" : "";
    put(p.el, p.x - p.el.offsetWidth / 2, p.y - p.el.offsetHeight, p.y);
  }

  function layout() {
    const old = u, { w, h } = size();
    measure();
    if (old !== u) for (const p of pets) p.sprite.fit();
    for (const d of decor) { d.el.style.width = `${7 * u * 0.8}px`; put(d.el, d.fx * w, d.fy * h, -5); }
    for (const p of pets) { p.x = Math.max(half(), Math.min(w - half(), p.x)); p.y = Math.max(Math.min(20 * u, h * 0.6), Math.min(h - 4, p.y)); if (!ball) { p.tx = Math.min(p.tx, w - half()); p.ty = Math.min(p.ty, h - 4); } }
    if (ball && !ball.held) { ball.x = Math.min(ball.x, w - half()); ball.y = Math.min(ball.y, h - 4); for (const p of pets) { p.tx = ball.x; p.ty = ball.y; } }
    showRocks();
  }
  addEventListener("resize", layout);

  // --- Training: one rock, one throw. A pet throws, Qoobee gets hit. ---
  let busy = false;
  trainBtn.addEventListener("click", async () => {
    read();
    if (busy || saved.rocks < 1) return showRocks();
    busy = true;
    const sprite = pets[Math.floor(Math.random() * pets.length)].def.make();
    sprite.el.style.transform = "scaleX(-1)";
    const holder = document.createElement("div");
    holder.append(sprite.el);
    holder.style.cssText = "position: static";
    thrower.replaceChildren(holder);
    training.hidden = false;
    const timers = [];
    const done = () => { timers.forEach(clearTimeout); Flyin.stop(); training.hidden = true; thrower.className = ""; busy = false; showRocks(); };
    let t = 0;
    const beat = setInterval(() => sprite.tick((t += 0.1)), 100);
    timers.push(beat);
    try {
      await Flyin.play($("#throw"), { loop: false, onDone: done });
      saved.rocks--; // only once the pictures are there
      save();
      timers.push(setTimeout(() => { thrower.className = "hop"; sprite.set("swipe"); }, 2150), setTimeout(() => sprite.set("idle"), 3000));
    } catch (e) { console.warn("Training could not load:", e); done(); }
  });

  // --- Stinki Mystery: a short film with the garden pets. ---
  // Training with rocks, a green smell drifts in, everyone follows it to a bush. HUH? To be continued.
  const story = $("#mystery"), air = $("#air"), cast = $("#cast"), huh = $(".huh"), slates = [$(".slate.title"), $(".slate.end")];
  for (const b of story.querySelectorAll(".kin, .typed")) {
    const word = b.textContent;
    b.setAttribute("aria-label", word);
    b.replaceChildren(...[...word].map((c, i) => { const s = document.createElement("i"); s.textContent = c; s.style.setProperty("--i", i); if (c === " ") s.style.whiteSpace = "pre"; return s; }));
  }
  // Seconds at which each scene starts.
  const AT = { train: 3.1, smell: 6, sniff: 7.6, follow: 9.6, bush: 14.4, huh: 15.2, eyes: 16.3, end: 18.3, out: 22.5 };
  const STINK = ["#a6e34b", "#7fbf35", "#c9f27a"];
  const rockPic = new Image(), bushPics = [];
  rockPic.src = ROCK[0];
  for (const open of [0, 1]) bushPics.push(pixels(34, 26, ({ oval, line, dot, box }) => {
    for (const [x, y, r] of [[8, 18, 6], [16, 11, 8], [25, 17, 7], [17, 19, 7], [10, 12, 5], [23, 10, 5]]) oval(x, y, r, r * 0.95, "#2f5a33");
    box(3, 21, 27, 4, "#2f5a33"); line();
    for (const [x, y] of [[9, 9], [13, 6], [19, 5], [24, 8], [6, 16], [28, 16], [21, 21], [9, 21], [14, 22], [26, 22]]) { dot(x, y, "#4f8a4a"); dot(x + 1, y, "#4f8a4a"); dot(x, y + 1, "#4f8a4a"); }
    box(12, 12, 10, 6, INK);
    if (open) { box(13, 13, 3, 4, "#fffdf3"); box(18, 13, 3, 4, "#fffdf3"); box(13, 14, 1, 2, INK); box(18, 14, 1, 2, INK); }
  }));

  const tune = new Audio("audio/mystery.mp3");
  tune.preload = "none";
  tune.volume = 0.7;
  const quiet = () => { try { return localStorage.getItem("music") === "off"; } catch { return false; } }; // she muted the music
  // Background music, kept low. It starts on her first tap, stops for the film, and the button turns it off and on.
  const LOW = 0.15;
  const music = (() => {
    const button = $("#sound"), song = new Audio("audio/bgmusic.mp3");
    let on = !quiet(), begun = false, sound = null;
    song.loop = true; song.preload = "none";
    // iPhones ignore a page's volume setting, so the sound goes through a volume knob of our own.
    const wire = () => {
      if (sound) return;
      try {
        sound = new (window.AudioContext || window.webkitAudioContext)();
        const knob = sound.createGain();
        knob.gain.value = LOW;
        sound.createMediaElementSource(song).connect(knob).connect(sound.destination);
      } catch { song.volume = LOW; }
    };
    const sync = () => {
      button.setAttribute("aria-pressed", on);
      if (begun && on && story.hidden && !document.hidden) { wire(); sound?.resume?.().catch(() => {}); song.play().catch(() => {}); }
      else song.pause();
    };
    button.addEventListener("click", () => {
      on = !on; begun = true;
      try { localStorage.setItem("music", on ? "on" : "off"); } catch { /* storage blocked */ }
      sync();
    });
    // The music button decides for itself; any other tap starts the music, or restarts it if the phone stopped it.
    stage.addEventListener("click", (e) => { if (!button.contains(e.target)) { begun = true; if (on) wire(); sync(); } });
    document.addEventListener("visibilitychange", sync);
    sync();
    return { sync };
  })();

  let film = 0;
  function play() {
    if (busy) return;
    busy = true;
    if (!quiet()) { tune.currentTime = 0; tune.play().catch(() => {}); }
    const my = ++film, g = air.getContext("2d");
    const actors = pets.map((p) => { const s = p.def.make(), el = document.createElement("div"); el.append(s.el); cast.append(el); return { s, el, state: "", x: 0, y: 0, left: false }; });
    const act = (a, state) => { if (a.state !== state) { a.state = state; a.s.set(state); } };
    slates[0].hidden = false; slates[1].hidden = true; huh.hidden = true;
    story.hidden = false;
    music.sync();
    let t = 0, before = 0, roll = 0;
    const ease = (a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

    const frame = (ms) => {
      if (my !== film) return;
      const dt = before ? Math.min(0.05, (ms - before) / 1000) : 0;
      before = ms; t += dt;
      if (t > AT.out) return stopFilm();
      slates[0].hidden = t > AT.train;
      slates[1].hidden = t < AT.end;
      huh.hidden = t < AT.huh || t > AT.end;

      // "s" is the size of one pixel-art pixel; everything below is counted in those.
      const W = story.clientWidth, H = story.clientHeight, s = Math.max(1.8, Math.min(6, W / 100, H / 104)), cw = Math.ceil(W / s), ch = Math.ceil(H / s);
      if (air.width !== cw || air.height !== ch) { air.width = cw; air.height = ch; air.style.width = `${cw * s}px`; air.style.height = `${ch * s}px`; }
      g.clearRect(0, 0, cw, ch);
      const ground = (H * 0.46) / s + 17, side = Math.max(0, (cw - 100) / 2);
      const walking = t > AT.follow && t < AT.bush;
      if (walking) roll += dt * 20;
      story.querySelector(".fence").style.backgroundPositionX = `${-roll * s}px`;
      for (let i = 0; i < 9; i++) { // grass going by
        const x = Math.round((((i * 47 - roll) % 230) + 230) % 230) * (cw > 200 ? cw / 200 : 1) - 12, y = Math.round(ground + 30 + ((i * 13) % 11));
        g.fillStyle = "#334a2b"; for (const [dx, h] of [[0, 2], [2, 4], [4, 2]]) g.fillRect(Math.round(x) + dx, y - h, 1, h);
      }

      actors.forEach((a, i) => {
        const row = i % 3, team = i < 3 ? -1 : 1;
        const tx = cw / 2 + team * (25 + (row === 1 ? 11 : 0)), ty = ground - 2 + row * 13; // two teams, throwing rocks
        const fx = side + 13 + (i % 3) * 19 + (i > 2 ? 9 : 0), fy = ground + (i > 2 ? 19 : 1); // one group, following
        const k = ease(AT.follow, AT.follow + 1.3);
        a.x = tx + (fx - tx) * k; a.y = ty + (fy - ty) * k;
        a.left = t < AT.sniff - 0.6 + i * 0.12 && team > 0;
        let hop = 0;
        if (t < AT.sniff - 0.6) act(a, (t * 1.1 + (team > 0 ? 0.5 : 0) + row * 0.17) % 1 < 0.3 ? "swipe" : "idle");
        else if (t < AT.follow) { act(a, "idle"); hop = Math.max(0, Math.sin(t * 17 + i)) * 1.3; } // sniffing
        else if (t < AT.bush) act(a, "walk");
        else if (t < AT.huh) act(a, "idle");
        else { act(a, t < AT.huh + 0.9 ? "swipe" : "idle"); hop = Math.max(0, Math.sin(Math.min(1, (t - AT.huh) / 0.4) * Math.PI)) * 9; }
        a.s.tick(t + i);
        const r = s / u, w = a.s.el.offsetWidth || 1, h = a.el.offsetHeight || 1;
        a.s.el.style.transform = a.left ? "scaleX(-1)" : "";
        a.el.style.transform = `translate(${a.x * s - (a.el.firstChild.offsetWidth || w) * r / 2}px, ${(a.y - hop) * s - h * r}px) scale(${r})`;
        a.el.style.zIndex = Math.round(a.y);
      });

      // Rocks going back and forth, until the smell arrives.
      if (t < AT.sniff) for (let i = 0; i < 3; i++) {
        const q = t * 1.1 + i * 0.17 + 0.2, there = Math.floor(q) % 2, n = q % 1, reach = 15 + (i === 1 ? 9 : 0), fall = Math.max(0, t - (AT.sniff - 0.6));
        const from = there ? -1 : 1, x = cw / 2 + from * reach * (1 - 2 * n), y = ground - 11 + i * 13 - Math.sin(n * Math.PI) * 13 + fall * fall * 60;
        if (y < ground - 2 + i * 13) g.drawImage(rockPic, Math.round(x - 5), Math.round(y - 4));
      }

      // The bush at the end of the trail.
      const bushX = side + 84 + Math.max(0, AT.bush - t) * 20, shake = t > AT.bush ? Math.round(Math.sin(t * 38)) * (t % 1.1 < 0.55 ? 1 : 0) : 0;
      if (t > AT.follow && bushX < cw + 40) {
        const blink = t > AT.eyes && (t - AT.eyes) % 1.3 < 1.1 ? 1 : 0;
        g.drawImage(bushPics[blink], Math.round(bushX - 17 + shake), Math.round(ground - 6));
      }

      // The smell: green ribbons of air.
      if (t > AT.smell) {
        const right = Math.min(cw + 4, t > AT.follow ? bushX : cw + 4), head = right - (right + 4) * ease(AT.smell, AT.sniff + 0.2);
        const left = t > AT.bush ? head + (side + 60 - head) * ease(AT.bush, AT.bush + 1) : head;
        for (let n = 0; n < 3; n++) {
          g.fillStyle = STINK[n];
          for (let x = Math.max(0, Math.floor(left)); x < Math.min(cw, right); x++) {
            const w = x + roll + t * 14;
            if ((w + n * 23) % 46 > 33) continue; // gaps, so it reads as wisps
            const y = ground - 15 + n * 7 + Math.sin(w * 0.16 + n * 1.9) * 3.4 + Math.sin(w * 0.05 + n) * 2.5;
            g.fillRect(x, Math.round(y), 1, n === 1 ? 2 : 1);
          }
        }
        if (t > AT.bush) for (let n = 0; n < 4; n++) { // rising off the bush
          const k = (t * 0.6 + n / 4) % 1;
          g.fillStyle = STINK[n % 3];
          for (let q = 0; q < 9; q++) g.fillRect(Math.round(bushX - 10 + n * 7 + Math.sin((q + t * 9) * 0.7) * 2), Math.round(ground - 7 - k * 20 - q), 1, 1);
        }
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  function stopFilm() { film++; tune.pause(); story.hidden = true; music.sync(); cast.replaceChildren(); busy = false; showRocks(); }
  document.addEventListener("visibilitychange", () => { // the film waits while she is in another app, so the music does too
    if (story.hidden) return;
    if (document.hidden) tune.pause(); else if (!quiet()) tune.play().catch(() => {});
  });
  $("#case").addEventListener("click", play);
  $("#leave").addEventListener("click", stopFilm);
  slates[1].addEventListener("click", stopFilm);

  addEventListener("storage", () => { read(); showRocks(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { read(); if (!busy) showRocks(); } });

  layout();
  let last = 0;
  const tick = (ms) => {
    const dt = last ? Math.min(0.05, (ms - last) / 1000) : 0;
    last = ms;
    clock += dt;
    if (training.hidden && story.hidden) { moveBall(dt); for (const p of pets) movePet(p, dt); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();
