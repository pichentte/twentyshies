// Frisbee: he waits (fb1), looks up (fb2), it flies in, it hits him (fb3).
const Flyin = (() => {
  const W = 800, H = 786;      // size of the cut-out pictures
  const MARK = 753;            // the watermark sits below this line and never moves
  const FOOT = [360, 750];     // he sways and squashes around this point
  const HIT = [543, 210];      // where the frisbee is in fb3
  const LOOK = 1.9, THROW = 2.35, BONK = 3.0, LOOP = 5.4;
  let raf, turn = 0;

  const image = (src) => new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });

  async function play(canvas, { art = "art/", loop = true, onDone } = {}) {
    stop();
    const mine = turn;
    const [a, b, c, disc] = await Promise.all(["fbco1", "fbco2", "fbco3", "onlyfrisbee"].map((n) => image(`${art}${n}.webp`)));
    if (mine !== turn) return; // stopped while the pictures were loading
    const g = canvas.getContext("2d");

    function pose(img, turn, sx, sy) {
      g.drawImage(img, 0, MARK, W, img.height - MARK, 0, MARK, W, img.height - MARK);
      g.save();
      g.translate(...FOOT);
      g.rotate(turn);
      g.scale(sx, sy);
      g.drawImage(img, 0, 0, W, MARK, -FOOT[0], -FOOT[1], W, MARK);
      g.restore();
    }

    function draw(t) {
      const dpr = Math.min(devicePixelRatio, 2), w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const k = (Math.min(w / W, h / H)) * dpr;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      const since = t - BONK, jolt = since > 0 ? Math.exp(-since * 6) : 0;
      g.setTransform(k, 0, 0, k,
        (canvas.width - W * k) / 2 + Math.sin(since * 70) * 26 * jolt * k,
        (canvas.height - H * k) / 2 + Math.cos(since * 57) * 16 * jolt * k);

      if (t < LOOK) {
        const s = Math.sin(t * 5.2);
        pose(a, s * 0.028, 1 - Math.abs(s) * 0.006, 1 + Math.abs(s) * 0.012);
      } else if (t < BONK) {
        const n = t - LOOK, hop = Math.exp(-n * 7) * Math.cos(n * 24);
        pose(b, -0.012 * n, 1 - hop * 0.05, 1 + hop * 0.07);
      } else {
        const wob = Math.exp(-since * 3.2) * Math.cos(since * 17);
        pose(c, -0.1 * wob, 1 + 0.05 * wob, 1 - 0.04 * wob);
      }

      if (t > THROW && t < BONK) {
        const n = (t - THROW) / (BONK - THROW);
        const x = HIT[0] + (1 - n) * 760, y = HIT[1] - Math.sin(n * Math.PI) * 95 - (1 - n) * 60;
        g.save();
        g.translate(x, y);
        g.rotate(0.16 * Math.sin(n * 15) + 0.12 * (1 - n));
        g.scale(1, 1 + 0.35 * Math.sin(n * 22));
        g.drawImage(disc, -disc.width / 2, -disc.height / 2);
        g.restore();
      }
    }

    let t = 0, last = 0;
    const tick = (ms) => {
      t += last ? Math.min(0.05, (ms - last) / 1000) : 0;
      last = ms;
      if (t >= LOOP) {
        onDone?.();
        if (!loop) return mine === turn ? draw(LOOP) : undefined;
        t = 0;
      }
      draw(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return { seek(s) { t = s; draw(s); } };
  }
  const stop = () => { turn++; cancelAnimationFrame(raf); };
  return { play, stop };
})();
