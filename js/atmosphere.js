/* Ramadan Journey 2027 — Living Sky, Horizon Trees, Astronomical Moon & Fanous Lanterns (Plain JS) */
(function () {
  const { HZ_NIGHT, HZ_DAWN } = window.RJ_CONSTANTS;
  const { weekForDay } = window.RJ_HELPERS;

  const TREE_H = 285;
  const MOON_RES = 300;

  function seeded(seed) {
    let s = seed;
    return function () {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  }

  function makeWispyCloudSprite(w, h, seed, dark) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return c;
    const rnd = seeded(seed);
    const streaks = 8 + Math.floor(rnd() * 6);
    for (let i = 0; i < streaks; i++) {
      const cx = w * (0.16 + rnd() * 0.68);
      const cy = h * (0.28 + rnd() * 0.44);
      const rx = w * (0.14 + rnd() * 0.26);
      const ry = h * (0.08 + rnd() * 0.18);
      const gr = ctx.createRadialGradient(cx, cy, rx * 0.04, cx, cy, rx);
      if (dark) {
        const top = rnd() > 0.45;
        gr.addColorStop(0, top ? 'rgba(164,174,218,0.22)' : 'rgba(92,98,142,0.18)');
        gr.addColorStop(0.55, 'rgba(84,92,138,0.09)');
        gr.addColorStop(1, 'rgba(64,72,118,0)');
      } else {
        const warm = rnd() > 0.4;
        gr.addColorStop(0, warm ? 'rgba(218,128,96,0.28)' : 'rgba(255,212,172,0.22)');
        gr.addColorStop(0.55, 'rgba(176,102,84,0.11)');
        gr.addColorStop(1, 'rgba(148,84,74,0)');
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return c;
  }

  function buildOliveSkeleton(seed) {
    const rnd = seeded(seed);
    const branches = [];
    const tufts = [];
    function grow(x, y, ang, len, thick, depth) {
      const bend = (rnd() - 0.5) * 0.34;
      const ex = x + Math.cos(ang) * len;
      const ey = y + Math.sin(ang) * len;
      const cx = x + Math.cos(ang + bend) * len * 0.52;
      const cy = y + Math.sin(ang + bend) * len * 0.52;
      branches.push({ x, y, cx, cy, ex, ey, w: thick });
      if (depth === 0) {
        const n = 5 + Math.floor(rnd() * 4);
        for (let i = 0; i < n; i++) {
          const a = rnd() * Math.PI * 2;
          const d = rnd() * 11;
          tufts.push({
            x: ex + Math.cos(a) * d,
            y: ey + Math.sin(a) * d * 0.72,
            rx: 5.5 + rnd() * 6.5,
            ry: 3.2 + rnd() * 4,
            rot: (rnd() - 0.5) * 0.9,
            ph: rnd() * Math.PI * 2,
          });
        }
        return;
      }
      const count = depth === 2 ? 3 : 2;
      for (let c = 0; c < count; c++) {
        grow(
          ex, ey,
          ang + (c - (count - 1) / 2) * (depth === 2 ? 0.62 : 0.56) + (rnd() - 0.5) * 0.22,
          len * (0.66 + rnd() * 0.18),
          thick * 0.6,
          depth - 1
        );
      }
      if (depth === 1) {
        tufts.push({ x: ex, y: ey - 2, rx: 8 + rnd() * 5, ry: 4.5 + rnd() * 3, rot: (rnd() - 0.5) * 0.5, ph: rnd() * Math.PI * 2 });
      }
    }
    grow(0, 0, -Math.PI / 2 + (rnd() - 0.5) * 0.1, 44, 9.5, 2);
    return { branches, tufts };
  }

  function buildCypressTufts(seed) {
    const rnd = seeded(seed);
    const items = [];
    for (let i = 0; i < 30; i++) {
      const u = i / 29;
      const env = Math.sin(Math.pow(u, 0.62) * Math.PI) * 0.92 + (1 - u) * 0.18;
      const side = i % 2 === 0 ? 1 : -1;
      items.push({ u, ox: side * env * (0.38 + rnd() * 0.48), rx: 0.32 + env * 0.42 + rnd() * 0.12, ry: 0.045 + rnd() * 0.032, rot: side * (-0.35 - rnd() * 0.35) });
    }
    return items;
  }

  const OLIVE_SKELS = [buildOliveSkeleton(412), buildOliveSkeleton(889)];
  const CYP_TUFTS = [buildCypressTufts(17), buildCypressTufts(63)];

  function drawHillCurve(ctx, W, H, baseY, amp1, amp2, phase, col) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W + 20; x += 24) {
      const u = x / W;
      ctx.lineTo(x, baseY + Math.sin(u * Math.PI * 2.2 + phase) * amp1 + Math.cos(u * Math.PI * 4.1 - phase * 0.5) * amp2);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }

  function drawDetailedPalm(ctx, baseX, baseY, height, lean, t, ph, col) {
    const gust = Math.sin(t * 0.72 + ph) * 0.075 + Math.sin(t * 1.55 + ph * 1.8) * 0.025;
    const topX = baseX + (lean + gust * 1.15) * height * 0.4;
    const topY = baseY - height;
    const cpX = baseX + lean * height * 0.16;
    const cpY = baseY - height * 0.5;
    ctx.save();
    ctx.fillStyle = col; ctx.strokeStyle = col;
    const segs = 16;
    const leftPts = [], rightPts = [];
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const cx = (1 - u) * (1 - u) * baseX + 2 * (1 - u) * u * cpX + u * u * topX;
      const cy = (1 - u) * (1 - u) * baseY + 2 * (1 - u) * u * cpY + u * u * topY;
      const dx = 2 * (1 - u) * (cpX - baseX) + 2 * u * (topX - cpX);
      const dy = 2 * (1 - u) * (cpY - baseY) + 2 * u * (topY - cpY);
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = -dy / len, ny = dx / len;
      const w = (u < 0.12 ? (1 - u * 3.2) * 9.5 : 4.8 * (1 - u * 0.25)) + (u > 0.86 ? 2.4 : 0);
      leftPts.push([cx - nx * w, cy - ny * w]);
      rightPts.push([cx + nx * w, cy + ny * w]);
    }
    ctx.beginPath();
    ctx.moveTo(leftPts[0][0], leftPts[0][1]);
    for (let i = 1; i <= segs; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
    for (let j = segs; j >= 0; j--) ctx.lineTo(rightPts[j][0], rightPts[j][1]);
    ctx.closePath();
    ctx.fill();

    const fronds = [
      { a: -2.85, l: 0.42, d: 0.56 }, { a: -2.48, l: 0.46, d: 0.48 }, { a: -2.1, l: 0.44, d: 0.34 },
      { a: -1.78, l: 0.38, d: 0.16 }, { a: -1.52, l: 0.34, d: 0.08 }, { a: -1.28, l: 0.38, d: 0.16 },
      { a: -0.98, l: 0.44, d: 0.34 }, { a: -0.62, l: 0.46, d: 0.48 }, { a: -0.26, l: 0.42, d: 0.56 },
      { a: 0.12, l: 0.39, d: 0.62 }, { a: -3.12, l: 0.39, d: 0.62 },
    ];
    fronds.forEach((fr, idx) => {
      const fLen = height * fr.l;
      const ang = fr.a + Math.sin(t * 1.35 + ph + idx * 0.58) * 0.075 + gust * 1.1;
      const mx = topX + Math.cos(ang) * fLen * 0.52;
      const my = topY + Math.sin(ang) * fLen * 0.52 - fLen * 0.08;
      const ex = topX + Math.cos(ang) * fLen;
      const ey = topY + Math.sin(ang) * fLen + fLen * fr.d;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(topX, topY); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
      for (let lf = 1; lf <= 12; lf++) {
        const u = lf / 12.6;
        const lx = (1 - u) * (1 - u) * topX + 2 * (1 - u) * u * mx + u * u * ex;
        const ly = (1 - u) * (1 - u) * topY + 2 * (1 - u) * u * my + u * u * ey;
        const blade = (1 - Math.abs(u - 0.38) * 1.3) * (height * 0.14);
        const flut = Math.sin(t * 2.1 + ph + idx + lf * 0.35) * 1.4;
        ctx.beginPath();
        ctx.moveTo(lx - 1.1, ly);
        ctx.quadraticCurveTo(lx + blade * 0.22 + flut * 0.4, ly + blade * 0.52, lx + flut, ly + blade);
        ctx.quadraticCurveTo(lx + 0.6, ly + blade * 0.42, lx + 1.1, ly);
        ctx.fill();
      }
    });
    ctx.restore();
  }

  function drawDetailedOlive(ctx, baseX, baseY, scale, skel, t, ph, col) {
    const gust = Math.sin(t * 0.64 + ph) * 0.11 + Math.sin(t * 1.38 + ph * 1.5) * 0.035;
    ctx.save();
    ctx.translate(baseX, baseY); ctx.scale(scale, scale);
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round';
    const wx = (x, y) => x + gust * Math.pow(Math.min(1, Math.max(0, -y / 100)), 2) * 38;
    skel.branches.forEach((br) => {
      ctx.lineWidth = br.w;
      ctx.beginPath();
      ctx.moveTo(wx(br.x, br.y), br.y);
      ctx.quadraticCurveTo(wx(br.cx, br.cy), br.cy, wx(br.ex, br.ey), br.ey);
      ctx.stroke();
    });
    skel.tufts.forEach((tf) => {
      const rust = Math.sin(t * 1.95 + ph + tf.ph) * 1.6;
      ctx.save();
      ctx.translate(wx(tf.x, tf.y) + rust, tf.y);
      ctx.rotate(tf.rot + gust * 0.22);
      ctx.beginPath(); ctx.ellipse(0, 0, tf.rx, tf.ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  }

  function drawDetailedCypress(ctx, baseX, baseY, height, maxW, tufts, t, ph, col) {
    const gust = Math.sin(t * 0.78 + ph) * (height * 0.068) + Math.sin(t * 1.6 + ph * 1.2) * (height * 0.018);
    ctx.save();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(baseX - maxW * 0.18, baseY);
    ctx.lineTo(baseX + maxW * 0.18, baseY);
    ctx.lineTo(baseX + gust, baseY - height);
    ctx.closePath();
    ctx.fill();
    tufts.forEach((tf) => {
      const y = baseY - tf.u * height;
      const sw = gust * tf.u * tf.u;
      ctx.save();
      ctx.translate(baseX + tf.ox * maxW + sw, y);
      ctx.rotate(tf.rot + gust * 0.008 * tf.u);
      ctx.beginPath(); ctx.ellipse(0, 0, tf.rx * maxW, tf.ry * height, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    });
    ctx.restore();
  }

  // Soft lunar surface texture
  const moonSoftTex = new Float32Array(MOON_RES * MOON_RES);
  (function initMoonTex() {
    function hash2(ix, iy) {
      const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
      return n - Math.floor(n);
    }
    function smoothNoise(x, y) {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      return hash2(ix, iy) + (hash2(ix + 1, iy) - hash2(ix, iy)) * ux +
        (hash2(ix, iy + 1) - hash2(ix, iy) + (hash2(ix, iy) - hash2(ix + 1, iy) - hash2(ix, iy + 1) + hash2(ix + 1, iy + 1)) * ux) * uy;
    }
    const R = MOON_RES / 2 - 12;
    for (let py = 0; py < MOON_RES; py++) {
      for (let px = 0; px < MOON_RES; px++) {
        const dx = (px - MOON_RES / 2) / R;
        const dy = (py - MOON_RES / 2) / R;
        if (dx * dx + dy * dy > 1) { moonSoftTex[py * MOON_RES + px] = 0; continue; }
        const v = smoothNoise(dx * 2.4 + 4.1, dy * 2.4 + 1.9) * 0.65 + smoothNoise(dx * 5.2 + 7.3, dy * 5.2 + 3.1) * 0.35;
        moonSoftTex[py * MOON_RES + px] = 0.94 + (v - 0.5) * 0.12;
      }
    }
  })();

  window.RJ_ATMOSPHERE = {
    lanternMarkup() {
      const svg =
        '<svg viewBox="0 0 64 102" aria-hidden="true">' +
        '<circle cx="32" cy="5" r="4" fill="none" stroke="url(#brassGrad)" stroke-width="2.4"/>' +
        '<path d="M22 20 Q32 6 42 20 Z" fill="url(#brassGrad)"/>' +
        '<circle cx="32" cy="9" r="2.2" fill="#FFE69A"/>' +
        '<path d="M16 23 H48 L45 19 H19 Z" fill="url(#brassGrad)"/>' +
        '<path d="M13 27 H51 L48 23 H16 Z" fill="#9E6816"/>' +
        '<path d="M16 27 L48 27 L52 56 Q52 70 32 79 Q12 70 12 56 Z" fill="url(#glassWarm)" stroke="url(#brassGrad)" stroke-width="2.2"/>' +
        '<path d="M22 27 Q24 52 26 74 M42 27 Q40 52 38 74" fill="none" stroke="url(#brassGrad)" stroke-width="1.6" opacity=".88"/>' +
        '<path d="M15 42 Q32 29 49 42" fill="none" stroke="url(#brassGrad)" stroke-width="1.7" opacity=".85"/>' +
        '<path d="M13 57 Q32 47 51 57" fill="none" stroke="url(#brassGrad)" stroke-width="1.3" opacity=".7"/>' +
        '<g class="flame-core"><ellipse cx="32" cy="53" rx="7" ry="13" fill="#FFCE58" opacity=".48"/>' +
        '<path d="M32 38 Q38 48 36 56 Q32 60 28 56 Q26 48 32 38 Z" fill="#FFF5C2"/>' +
        '<path d="M32 44 Q35 50 34 55 Q32 57 30 55 Q29 50 32 44 Z" fill="#FFFFFF"/></g>' +
        '<path d="M22 77 H42 L38 83 H26 Z" fill="url(#brassGrad)"/>' +
        '<path d="M28 83 Q32 94 36 83 Z" fill="url(#brassGrad)"/>' +
        '<circle cx="32" cy="95" r="2.2" fill="url(#brassGrad)"/></svg>';
      let html = '<div class="top-beam"></div>';
      for (let i = 0; i < 5; i++) {
        html += '<div class="lan" data-lan-idx="' + i + '"><div class="rope"></div><div class="fanous"><div class="lan-halo"></div>' + svg + '</div></div>';
      }
      return html;
    },

    drawMoon(canvas, auraEl, day, isDark) {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const isThin = day <= 3 || day >= 28;
      const isBadr = day >= 13 && day <= 16;
      if (auraEl) {
        auraEl.classList.toggle('thin', isThin);
        auraEl.classList.toggle('badr', isBadr);
      }
      const buf = document.createElement('canvas');
      buf.width = MOON_RES; buf.height = MOON_RES;
      const mbCtx = buf.getContext('2d');
      const img = mbCtx.createImageData(MOON_RES, MOON_RES);
      const data = img.data;
      const phase = 0.068 + ((day - 1) / 29) * (0.932 - 0.068);
      const theta = phase * Math.PI * 2;
      const lx = Math.sin(theta), lz = -Math.cos(theta);
      const R = MOON_RES / 2 - 12;
      const earthAmt = isThin ? (isDark ? 0.022 : 0) : (isDark ? 0.085 : 0.02);

      for (let py = 0; py < MOON_RES; py++) {
        for (let px = 0; px < MOON_RES; px++) {
          const idx = py * MOON_RES + px, p = idx * 4;
          const dx = (px - MOON_RES / 2) / R;
          const dy = (py - MOON_RES / 2) / R;
          const rr = dx * dx + dy * dy;
          if (rr >= 1) { data[p + 3] = 0; continue; }
          const nz = Math.sqrt(1 - rr);
          const ndotl = dx * lx + nz * lz;
          const soft = moonSoftTex[idx];
          const sharpLit = Math.max(0, Math.min(1, (ndotl + 0.008) / 0.055));
          const rimFall = Math.max(0, Math.min(1, ndotl));
          const glowPower = isThin ? Math.pow(sharpLit, 0.45) : Math.pow(Math.max(0, (ndotl + 0.02) / 1.02), 0.36);
          const outerAA = Math.min(1, (1 - Math.sqrt(rr)) * 40);
          const goldMix = isThin ? (1 - rimFall) * 0.55 : Math.sqrt(rr) * 0.32;
          const outAlpha = Math.max(glowPower, earthAmt) * outerAA;
          if (glowPower > 0.02) {
            data[p] = Math.min(255, (255 * (1 - goldMix) + 248 * goldMix) * (isBadr ? soft : 1));
            data[p + 1] = Math.min(255, (249 * (1 - goldMix) + 216 * goldMix) * (isBadr ? soft : 1));
            data[p + 2] = Math.min(255, (226 * (1 - goldMix) + 148 * goldMix) * (isBadr ? soft : 1));
          } else {
            data[p] = isDark ? 152 : 215;
            data[p + 1] = isDark ? 164 : 182;
            data[p + 2] = isDark ? 206 : 162;
          }
          data[p + 3] = Math.max(0, Math.min(255, outAlpha * 255));
        }
      }
      mbCtx.putImageData(img, 0, 0);
      const cw = canvas.width, ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);
      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate((phase < 0.5 ? 0.56 : -0.56) * (1 - Math.abs(phase - 0.5) * 0.22));
      ctx.save();
      ctx.shadowColor = isThin ? 'rgba(255,226,158,0.85)' : isBadr ? 'rgba(255,238,186,0.72)' : 'rgba(255,234,178,0.58)';
      ctx.shadowBlur = isThin ? 22 : isBadr ? 42 : 26;
      ctx.drawImage(buf, -cw * 0.42, -ch * 0.42, cw * 0.84, ch * 0.84);
      ctx.restore();
      ctx.drawImage(buf, -cw * 0.42, -ch * 0.42, cw * 0.84, ch * 0.84);
      ctx.restore();
    },

    start(getState) {
      const atmoC = document.getElementById('atmoCanvas');
      const treeC = document.getElementById('treeCanvas');
      if (!atmoC || !treeC) return;
      const aCtx = atmoC.getContext('2d');
      const tCtx = treeC.getContext('2d');
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const cloudNight = [], cloudDawn = [];
      for (let i = 0; i < 6; i++) {
        const sd = 1234 + i * 971;
        cloudNight.push(makeWispyCloudSprite(520, 110, sd, true));
        cloudDawn.push(makeWispyCloudSprite(520, 110, sd, false));
      }

      let stars = [], clouds = [], birds = [], motes = [], shootStar = null;
      let nextShoot = performance.now() + 4500;

      function spawnBirdFlock(startX, init) {
        const dir = Math.random() > 0.3 ? 1 : -1;
        const x = init ? startX : (dir > 0 ? -90 : window.innerWidth + 90);
        const y = window.innerHeight * (0.28 + Math.random() * 0.3);
        const count = 3 + Math.floor(Math.random() * 4);
        const items = [];
        for (let i = 0; i < count; i++) {
          items.push({ ox: -i * (16 + Math.random() * 8) * dir, oy: (i % 2 === 0 ? 1 : -1) * (4 + Math.random() * 8) * Math.ceil(i / 2), ph: Math.random() * Math.PI * 2, sz: 0.8 + Math.random() * 0.35 });
        }
        birds.push({ x, y, vx: dir * (0.42 + Math.random() * 0.28), vy: -0.04 + Math.random() * 0.08, items, dir });
      }

      function init() {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        atmoC.width = window.innerWidth * dpr; atmoC.height = window.innerHeight * dpr;
        aCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        treeC.width = window.innerWidth * dpr; treeC.height = TREE_H * dpr;
        tCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

        stars = Array.from({ length: 120 }, () => ({
          x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight * 0.76,
          r: Math.random() * 1.4 + 0.4, sp: Math.random() * 1.3 + 0.45, ph: Math.random() * Math.PI * 2, gold: Math.random() > 0.82,
        }));
        clouds = Array.from({ length: 6 }, (_, c) => {
          const low = c >= 2;
          return { x: Math.random() * (window.innerWidth + 420) - 210, y: low ? window.innerHeight * (0.36 + Math.random() * 0.38) : window.innerHeight * (0.08 + Math.random() * 0.26), w: (low ? 320 : 210) + Math.random() * 260, h: (low ? 62 : 38) + Math.random() * 40, vx: (0.06 + Math.random() * 0.14) * (Math.random() > 0.2 ? 1 : -1), sp: c % 6, op: (low ? 0.48 : 0.32) + Math.random() * 0.2 };
        });
        birds = [];
        for (let b = 0; b < 2; b++) spawnBirdFlock(Math.random() * window.innerWidth, true);
        motes = Array.from({ length: 28 }, () => ({ x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight, r: Math.random() * 2.1 + 0.9, vy: Math.random() * 0.26 + 0.12, vx: (Math.random() - 0.5) * 0.18, ph: Math.random() * Math.PI * 2 }));
      }

      function render(ts) {
        const t = ts * 0.001;
        const { day, isDark } = getState();
        const odd = day >= 21 && day <= 29 && day % 2 === 1;
        const W = window.innerWidth, H = window.innerHeight;
        aCtx.clearRect(0, 0, W, H);

        if (isDark) {
          stars.forEach((st) => {
            const tw = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(t * (odd ? st.sp * 0.55 : st.sp) + st.ph));
            aCtx.beginPath(); aCtx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
            aCtx.fillStyle = st.gold ? `rgba(255,224,148,${tw * 0.9})` : `rgba(244,246,255,${tw * 0.84})`;
            aCtx.fill();
          });
        }
        const sprites = isDark ? cloudNight : cloudDawn;
        clouds.forEach((cl) => {
          if (!reducedMotion) {
            cl.x += cl.vx;
            if (cl.x > W + 160) cl.x = -cl.w - 80;
            if (cl.x < -cl.w - 160) cl.x = W + 80;
          }
          aCtx.save(); aCtx.globalAlpha = cl.op; aCtx.drawImage(sprites[cl.sp], cl.x, cl.y, cl.w, cl.h); aCtx.restore();
        });
        if (isDark && !reducedMotion) {
          if (!shootStar && ts > nextShoot) {
            const ang = 0.34 + Math.random() * 0.25;
            shootStar = { x: Math.random() * W * 0.65 + W * 0.1, y: Math.random() * H * 0.24 + 20, vx: Math.cos(ang) * 8.6, vy: Math.sin(ang) * 8.6, life: 0, max: 42 };
            nextShoot = ts + 8000 + Math.random() * 7500;
          }
          if (shootStar) {
            shootStar.x += shootStar.vx; shootStar.y += shootStar.vy; shootStar.life++;
            const fade = Math.sin((shootStar.life / shootStar.max) * Math.PI);
            const sg = aCtx.createLinearGradient(shootStar.x, shootStar.y, shootStar.x - shootStar.vx * 10, shootStar.y - shootStar.vy * 10);
            sg.addColorStop(0, `rgba(255,250,224,${fade * 0.95})`); sg.addColorStop(1, 'rgba(244,206,111,0)');
            aCtx.strokeStyle = sg; aCtx.lineWidth = 2; aCtx.beginPath();
            aCtx.moveTo(shootStar.x, shootStar.y); aCtx.lineTo(shootStar.x - shootStar.vx * 10, shootStar.y - shootStar.vy * 10); aCtx.stroke();
            if (shootStar.life >= shootStar.max) shootStar = null;
          }
        }
        aCtx.strokeStyle = isDark ? 'rgba(8,12,28,0.48)' : 'rgba(68,36,24,0.42)';
        aCtx.lineCap = 'round';
        for (let b = birds.length - 1; b >= 0; b--) {
          const fl = birds[b];
          if (!reducedMotion) { fl.x += fl.vx; fl.y += fl.vy + Math.sin(t * 0.6 + b) * 0.05; }
          fl.items.forEach((it) => {
            const bx = fl.x + it.ox, by = fl.y + it.oy, flap = Math.sin(t * 5.4 + it.ph) * 5.5 * it.sz, span = 9.5 * it.sz;
            aCtx.lineWidth = 1.45 * it.sz; aCtx.beginPath();
            aCtx.moveTo(bx - span, by + flap * 0.6);
            aCtx.quadraticCurveTo(bx - span * 0.45, by - 3.5 + flap * 0.2, bx, by);
            aCtx.quadraticCurveTo(bx + span * 0.45, by - 3.5 + flap * 0.2, bx + span, by + flap * 0.6);
            aCtx.stroke();
          });
          if ((fl.dir > 0 && fl.x > W + 160) || (fl.dir < 0 && fl.x < -160)) {
            birds.splice(b, 1); if (birds.length < 2) spawnBirdFlock(0, false);
          }
        }
        if (odd) {
          motes.forEach((mo) => {
            if (!reducedMotion) { mo.y -= mo.vy; mo.x += mo.vx + Math.sin(t * 0.7 + mo.ph) * 0.12; }
            if (mo.y < -10) { mo.y = H + 10; mo.x = Math.random() * W; }
            const a = (isDark ? 0.24 : 0.16) + 0.38 * (0.5 + 0.5 * Math.sin(t * 1.1 + mo.ph));
            const mg = aCtx.createRadialGradient(mo.x, mo.y, 0, mo.x, mo.y, mo.r * 3.8);
            mg.addColorStop(0, `rgba(248,218,136,${a})`); mg.addColorStop(1, 'rgba(248,218,136,0)');
            aCtx.fillStyle = mg; aCtx.beginPath(); aCtx.arc(mo.x, mo.y, mo.r * 3.8, 0, Math.PI * 2); aCtx.fill();
          });
        }

        const hz = (isDark ? HZ_NIGHT : HZ_DAWN)[weekForDay(day)];
        const narrow = W < 540;
        tCtx.clearRect(0, 0, W, TREE_H);
        drawHillCurve(tCtx, W, TREE_H, 184, 14, 7, 0.4, hz[0]);
        drawDetailedCypress(tCtx, W * 0.19, 198, 52, 12, CYP_TUFTS[0], t, 0.7, hz[0]);
        drawDetailedCypress(tCtx, W * 0.78, 196, 54, 12, CYP_TUFTS[1], t, 2.4, hz[0]);
        drawHillCurve(tCtx, W, TREE_H, 214, 14, 6, 2.1, hz[1]);
        drawDetailedOlive(tCtx, W * (narrow ? 0.09 : 0.115), 230, narrow ? 0.88 : 1.14, OLIVE_SKELS[0], t, 0.3, hz[1]);
        drawDetailedPalm(tCtx, W * (narrow ? 0.23 : 0.2), 232, narrow ? 132 : 168, 0.2, t, 1.2, hz[1]);
        if (!narrow) drawDetailedCypress(tCtx, W * 0.04, 228, 96, 17, CYP_TUFTS[0], t, 0.9, hz[1]);
        drawDetailedPalm(tCtx, W * (narrow ? 0.84 : 0.805), 228, narrow ? 142 : 178, -0.22, t, 2.4, hz[1]);
        drawDetailedOlive(tCtx, W * (narrow ? 0.94 : 0.905), 232, narrow ? 0.82 : 1.08, OLIVE_SKELS[1], t, 3.8, hz[1]);
        if (!narrow) drawDetailedCypress(tCtx, W * 0.96, 228, 88, 16, CYP_TUFTS[0], t, 1.7, hz[1]);
        drawHillCurve(tCtx, W, TREE_H, 240, 10, 5, 3.8, hz[2]);

        if (!reducedMotion) requestAnimationFrame(render);
      }

      init();
      window.addEventListener('resize', init);
      if (reducedMotion) render(1000);
      else requestAnimationFrame(render);
    },
  };
})();
