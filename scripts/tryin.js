// Page order, taps, and the picnic photos.
(() => {
  // Her photos. "at" is how far down the photo the square crop sits; "zoom" crops into the round one.
  // tall and wide: left %, top %, tilt on the blanket, for phones and for laptops.
  const PHOTOS = [
    { src: "art/her/image2.jpeg", text: "my snotties poopi :(", at: "0%", tall: [3, 4, -6], wide: [3, 6, -5] },
    { src: "art/her/image0.png", text: "poopi hot", zoom: 1.44, tall: [28, 35, -2], wide: [40, 5, -3] },
    { src: "art/her/image3.jpeg", text: "nyom nyom", tall: [50, 7, 4], wide: [77, 7, 4] },
    { src: "art/her/image1.jpeg", text: "YO POOPI", at: "22%", tall: [3, 64, 4], wide: [21.5, 44, 4] },
    { src: "art/her/image5.jpeg", text: "mmwah poopi", at: "8%", tall: [44, 65, -4], wide: [59, 43, -4] },
  ];

  // The music file's path. While this is empty there is no music and no button.
  const MUSIC = "audio/bgmusic.mp3";

  const ORDER = ["box", "peek", "flower", "cake", "picnic", "letter"];
  const $ = (s) => document.querySelector(s);
  const page = (n) => $(`[data-page="${n}"]`);
  const next = $("#next");
  const big = $("#big");
  let now = "box";
  let ready = false;
  let timer;

  function setReady(name = now) {
    if (name !== now) return;
    ready = true;
    next.hidden = now === "letter";
  }

  // Hard cut: one page off, the next one on.
  function go(name) {
    leave[now]?.();
    clearTimeout(timer);
    page(now).hidden = true;
    now = name;
    ready = false;
    next.hidden = true;
    page(now).hidden = false;
    music.follow();
    enter[now]?.();
  }
  const forward = () => {
    const i = ORDER.indexOf(now);
    if (ready && i < ORDER.length - 1) go(ORDER[i + 1]);
  };

  // If the 3D cannot load, move on instead of leaving her on an empty page.
  const skip = (name) => { if (name === now) { ready = true; forward(); } };

  const enter = {
    peek() { timer = setTimeout(setReady, 6900); },
    flower() { lights.hang(); },
    // Runs inside her tap, which phones need before they allow the mic.
    cake() {
      Cake.start($("#cake"), () => setReady("cake")).catch((e) => {
        console.warn("Cake could not run, skipping it:", e);
        skip("cake");
      });
    },
    picnic() { setReady(); },
    letter() { setReady(); },
  };
  const leave = {
    flower() { lights.down(); Flower.stop(); },
    cake() { Cake.stop(); },
  };

  // Music: starts when she taps the box, stops on the cake page so the mic only hears her, loops.
  const music = (() => {
    const button = $("#sound"), tune = MUSIC ? new Audio(MUSIC) : null;
    let on = true, begun = false;
    try { on = localStorage.getItem("music") !== "off"; } catch { /* storage blocked */ }
    if (tune) { tune.loop = true; tune.volume = 0.55; }
    const sync = () => {
      if (!tune) return;
      if (begun && on && now !== "cake" && !document.hidden) tune.play().catch(() => {});
      else tune.pause();
      button.setAttribute("aria-pressed", on);
    };
    button.addEventListener("click", (e) => {
      e.stopPropagation(); // the page under it also listens for taps
      on = !on; begun = true;
      try { localStorage.setItem("music", on ? "on" : "off"); } catch { /* same */ }
      sync();
    });
    document.addEventListener("visibilitychange", sync);
    return {
      begin() { begun = true; sync(); },
      // The button sits inside the page, so on the letter it scrolls away with it.
      follow() { page(now).append(button); button.hidden = !tune || now === "cake" || now === "box"; sync(); },
    };
  })();

  // 3. Before the flower: a dark page hung with bulbs. She taps, they light up one by one, and the flower page opens out from them.
  const lights = (() => {
    const back = $("#lights"), top = $("#lights-top"), view = page("flower");
    const GLASS = ["#f6b21b", "#fffaf0", "#e8343c"];
    let state = "off", timers = [];

    // Strings of bulbs; the first row stays up over the flower.
    function draw() {
      const w = view.clientWidth, h = view.clientHeight, swags = Math.max(2, 2 * Math.round(w / 700)), rows = 4;
      const r = Math.max(9, Math.min(15, h / 62)), out = ["", ""];
      let n = 0;
      for (let row = 0; row < rows; row++) {
        const y = row ? h * (0.04 + row * 0.235) : h * 0.012, span = w / swags, shift = row % 2 ? span / 2 : 0, dip = Math.min(h * 0.085, span * 0.3);
        let part = "";
        for (let k = row % 2 ? -1 : 0; k < swags; k++) {
          const x = k * span + shift;
          part += `<path d="M${x} ${y} Q${x + span / 2} ${y + dip * 2} ${x + span} ${y}" fill="none" stroke="#6d584a" stroke-width="2.5"/>`;
          for (let b = 1; b <= 4; b++) {
            const q = b / 5, bx = x + span * q, by = y + dip * 4 * q * (1 - q);
            if (bx < -r || bx > w + r) continue;
            part += `<g class="bulb" style="--n:${n};--c:${GLASS[n % 3]}" transform="translate(${bx} ${by}) rotate(${(q - 0.5) * -16}) scale(${r / 10})">
              <circle class="halo" cy="17" r="24"/><rect x="-4" y="-2" width="8" height="8" fill="#6d584a"/>
              <path class="glass" d="M-4 6 C-12 13 -10 28 0 29 C10 28 12 13 4 6 Z"/></g>`;
            n++;
          }
        }
        out[row ? 0 : 1] += part;
      }
      back.innerHTML = out[0];
      top.innerHTML = out[1];
      gap = Math.min(55, 1700 / n); // all lit within about two seconds
      view.style.setProperty("--gap", `${gap}ms`);
      return n;
    }
    let count = 0, gap = 45;
    addEventListener("resize", () => { if (now === "flower") count = draw(); });

    function open() {
      state = "open";
      view.classList.add("open");
      Flower.start($("#flower"), () => { view.classList.add("said"); setReady("flower"); }).catch((e) => {
        console.warn("Flower could not run, skipping it:", e);
        skip("flower");
      });
    }
    view.addEventListener("click", () => {
      if (state !== "dark") return;
      state = "lighting";
      view.classList.add("lit");
      timers.push(setTimeout(open, count * gap + 800));
    });
    return {
      hang() { state = "dark"; view.classList.remove("lit", "open", "said"); count = draw(); },
      down() { state = "off"; timers.forEach(clearTimeout); timers = []; },
    };
  })();

  // The film credits: one element per letter, so each can fly in by itself.
  for (const b of document.querySelectorAll(".kin")) {
    const word = b.textContent;
    b.setAttribute("aria-label", word);
    b.replaceChildren(...[...word].map((c, i) => { const s = document.createElement("i"); s.textContent = c; s.style.setProperty("--i", i); return s; }));
  }

  // 1. Box
  const box = $(".box");
  let opening = false;
  box.addEventListener("click", (e) => {
    if (ready) return;
    e.stopPropagation();
    if (opening) return;
    opening = true;
    music.begin();
    box.classList.add("shake");
    setTimeout(() => {
      box.classList.replace("shake", "open");
      setTimeout(() => setReady("box"), 1000);
    }, 400);
  });

  // Pages 1 to 3 continue on a tap anywhere. Later pages use the arrow,
  // because taps there blow out candles or open photos.
  for (const n of ["box", "peek", "flower"]) page(n).addEventListener("click", forward);
  next.addEventListener("click", forward);

  // 4. Picnic
  function polaroid({ src, text, at, zoom }) {
    const b = document.createElement("button"), shot = document.createElement("span"), img = new Image(), caption = document.createElement("span");
    b.className = "polaroid";
    shot.className = zoom ? "shot" : "shot whole";
    img.src = src;
    img.alt = "";
    if (at) img.style.setProperty("--at", at);
    if (zoom) img.style.setProperty("--zoom", zoom);
    shot.append(img);
    caption.className = "caption";
    caption.textContent = text;
    b.append(shot, caption);
    return b;
  }
  for (const photo of PHOTOS) {
    const [x, y, r] = photo.tall, [wx, wy, wr] = photo.wide, p = polaroid(photo);
    p.style.cssText = `--x:${x}%;--y:${y}%;--r:${r}deg;--wx:${wx}%;--wy:${wy}%;--wr:${wr}deg`;
    p.addEventListener("click", () => {
      big.replaceChildren(polaroid(photo));
      big.hidden = false;
    });
    $("#polaroids").append(p);
  }
  big.addEventListener("click", () => { big.hidden = true; });

  // Her name: stretch each line to the full width.
  function fitName() {
    const h = $(".name");
    for (const s of h.children) {
      s.style.fontSize = "100px";
      s.style.fontSize = `${(100 * h.clientWidth) / s.offsetWidth}px`;
    }
    // Keep it clear of the box on tall screens, and on the page on wide ones.
    const stage = $("#stage"), wide = stage.clientWidth > stage.clientHeight;
    const tall = [...h.children].reduce((n, s) => n + s.offsetHeight, 0);
    const room = wide ? Math.min(stage.clientHeight * 0.9, stage.clientHeight - 84) : stage.clientHeight - box.offsetHeight * 0.98 - h.offsetTop;
    const k = Math.min(1, room / tall);
    if (k < 1) for (const s of h.children) s.style.fontSize = `${parseFloat(s.style.fontSize) * k}px`;
  }
  fitName();
  document.fonts?.ready.then(fitName);
  document.fonts?.load('100px "Anton"').then(fitName, () => {});
  addEventListener("resize", fitName);

  // Get the 3D library while she is still on the box.
  Flower.load().catch(() => {});

  // index.html#cake opens straight on that page, for checking.
  const jump = location.hash.slice(1);
  if (ORDER.includes(jump) && jump !== "box") go(jump);
})();
