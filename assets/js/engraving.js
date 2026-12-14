/*
 * Guilloche engraving for the hero data page: a fine wave field, an engraved
 * border band, and a rosette seal whose inner pass slowly drifts.
 *
 * Adapted from the "Engraved Certificate" component of ThreeUI Community
 * (https://github.com/MengTo/threeui), MIT License, Copyright (c) 2026 Meng To.
 * Changes: recoloured to the dossier palette, split from the certificate DOM,
 * sized to the hero above the MRZ strip, and cam cycling removed.
 */
(() => {
  "use strict";

  const page = document.querySelector(".datapage");
  const cPlate = page && page.querySelector(".plate");
  const seal = page && page.querySelector(".rosette");
  if (!page || !cPlate || !seal) return;

  const cRose = seal.querySelector(".rosette-base");
  const cDrift = seal.querySelector(".rosette-drift");
  const ctxP = cPlate.getContext("2d");
  const ctxR = cRose && cRose.getContext("2d");
  const ctxD = cDrift && cDrift.getContext("2d");
  if (!ctxP || !ctxR || !ctxD) return;

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;
  const tint = (rgb) => (a) => "rgba(" + rgb + "," + a + ")";
  const ink = tint("27,36,48");      /* --ink */
  const violet = tint("75,59,168");  /* --violet */
  const paper = tint("237,242,238"); /* --paper-hi */

  /* Cam ratios from the original component's "C" setting. */
  const CAM = { m: 11, m2: 19, m3: 14 };

  function fit(canvas, ctx, w, h) {
    const S = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.max(2, Math.round(w * S));
    const H = Math.max(2, Math.round(h * S));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(0, 0, w, h);
  }

  function circleOutline(cx, cy, r, samples) {
    const pts = new Array(samples);
    for (let i = 0; i < samples; i++) {
      const th = (i / samples) * TAU;
      pts[i] = [cx + Math.cos(th) * r, cy + Math.sin(th) * r];
    }
    return pts;
  }

  function rectOutline(x, y, w, h, r) {
    const pts = [];
    const push = (px, py) => {
      const l = pts[pts.length - 1];
      if (l && Math.abs(l[0] - px) < 1e-4 && Math.abs(l[1] - py) < 1e-4) return;
      pts.push([px, py]);
    };
    const seg = (x0, y0, xe, ye) => {
      const n = Math.max(2, Math.round(Math.hypot(xe - x0, ye - y0) / 4));
      for (let i = 0; i <= n; i++) push(x0 + ((xe - x0) * i) / n, y0 + ((ye - y0) * i) / n);
    };
    const arc = (cx, cy, a0, a1) => {
      const n = Math.max(7, Math.round((Math.abs(a1 - a0) * r) / 1.6));
      for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
    };
    const x1 = x + w;
    const y1 = y + h;
    const HP = Math.PI / 2;
    seg(x + r, y, x1 - r, y);
    arc(x1 - r, y + r, -HP, 0);
    seg(x1, y + r, x1, y1 - r);
    arc(x1 - r, y1 - r, 0, HP);
    seg(x1 - r, y1, x + r, y1);
    arc(x + r, y1 - r, HP, Math.PI);
    seg(x, y1 - r, x, y + r);
    arc(x + r, y + r, Math.PI, Math.PI * 1.5);
    return pts;
  }

  /* Resample an outline into M evenly spaced points with unit normals. */
  function rail(pts, M) {
    const nP = pts.length;
    const cum = new Float64Array(nP + 1);
    for (let i = 1; i <= nP; i++) {
      const p = pts[i % nP];
      const q = pts[i - 1];
      cum[i] = cum[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1]);
    }
    const L = cum[nP];
    const out = new Array(M);
    let j = 0;
    for (let i = 0; i < M; i++) {
      const target = (i / M) * L;
      while (j < nP - 1 && cum[j + 1] < target) j++;
      const seg = cum[j + 1] - cum[j] || 1;
      const u = (target - cum[j]) / seg;
      const p = pts[j];
      const q = pts[(j + 1) % nP];
      out[i] = [
        p[0] + (q[0] - p[0]) * u,
        p[1] + (q[1] - p[1]) * u,
        (q[1] - p[1]) / seg,
        -(q[0] - p[0]) / seg,
      ];
    }
    return out;
  }

  function band(ctx, r, o) {
    const M = r.length;
    ctx.lineWidth = o.lw;
    ctx.strokeStyle = o.color(o.alpha);
    ctx.beginPath();
    for (let k = 0; k < o.K; k++) {
      const ph = (k / o.K) * TAU;
      for (let i = 0; i <= M; i++) {
        const p = r[i % M];
        const u = (i % M) / M;
        const off = o.amp * Math.sin(o.waves * u * TAU + ph);
        const x = p[0] + p[2] * off;
        const y = p[1] + p[3] * off;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }

  function railLine(ctx, r, off, color, lw) {
    const M = r.length;
    ctx.lineWidth = lw;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i = 0; i <= M; i++) {
      const p = r[i % M];
      const x = p[0] + p[2] * off;
      const y = p[1] + p[3] * off;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.stroke();
  }

  /* Epitrochoid family: n copies of a circle-plus-cam curve, phase shifted. */
  function rosette(ctx, cx, cy, o) {
    const dir = o.dir || 1;
    ctx.lineWidth = o.lw;
    ctx.strokeStyle = violet(o.alpha);
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let k = 0; k < o.n; k++) {
      const f = k / o.n;
      const phi = (o.phase || 0) + dir * f * TAU;
      const a = o.A * (1 - o.shrink * f);
      for (let i = 0; i <= o.pts; i++) {
        const t = (i / o.pts) * TAU;
        const x = cx + a * Math.cos(t) + o.d * Math.cos(o.m * t + phi);
        const y = cy + a * Math.sin(t) - o.d * Math.sin(o.m * t + phi);
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }

  function waveField(ctx, w, h) {
    ctx.lineWidth = 0.5;
    ctx.strokeStyle = ink(0.07);
    const pitch = 6.2;
    const N = Math.ceil(h / pitch) + 2;
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const y0 = i * pitch - 3;
      const ph = i * 0.44;
      for (let x = 0; x <= w; x += 7) {
        const y =
          y0 +
          3.3 * Math.sin(x * 0.0139 + ph) +
          1.9 * Math.sin(x * 0.0327 - ph * 1.7) +
          0.9 * Math.sin(x * 0.0715 + ph * 0.6);
        if (x) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }

  function rand32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* The plate covers the data page above the MRZ strip. */
  function drawPlate() {
    const mrz = page.querySelector(".mrz");
    const w = page.clientWidth;
    const h = mrz ? mrz.offsetTop : page.clientHeight;
    if (!w || !h) return;
    cPlate.style.height = h + "px";
    fit(cPlate, ctxP, w, h);

    const rnd = rand32(4409);
    for (let i = 0; i < Math.round((w * h) / 300); i++) {
      ctxP.fillStyle = ink(0.015 + rnd() * 0.04);
      ctxP.fillRect(rnd() * w, rnd() * h, 1, rnd() < 0.12 ? 2 : 1);
    }

    waveField(ctxP, w, h);

    const narrow = w < 520;
    const inset = narrow ? 7 : 10;
    const half = narrow ? 3.1 : 3.8;
    const br = rail(
      rectOutline(inset + half, inset + half, w - 2 * (inset + half), h - 2 * (inset + half), narrow ? 5 : 8),
      narrow ? 760 : 1240,
    );
    band(ctxP, br, { amp: half, waves: narrow ? 54 : 116, K: 9, alpha: 0.32, lw: 0.5, color: violet });
    railLine(ctxP, br, -half - 1.9, violet(0.36), 0.6);
    railLine(ctxP, br, half + 1.9, violet(0.3), 0.5);
    railLine(ctxP, br, half + 4.4, violet(0.13), 0.5);
  }

  function drawRosette() {
    const w = seal.clientWidth;
    const h = seal.clientHeight;
    if (!w || !h) return;
    fit(cRose, ctxR, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) / 2;
    const small = R < 130;

    const g = ctxR.createRadialGradient(cx, cy, R * 0.06, cx, cy, R);
    g.addColorStop(0, paper(0.6));
    g.addColorStop(0.76, paper(0.5));
    g.addColorStop(1, paper(0));
    ctxR.fillStyle = g;
    ctxR.beginPath();
    ctxR.arc(cx, cy, R, 0, TAU);
    ctxR.fill();

    const ring = rail(circleOutline(cx, cy, R * 0.93, 640), small ? 460 : 620);
    band(ctxR, ring, { amp: R * 0.036, waves: (CAM.m + 1) * 5, K: 7, alpha: 0.32, lw: 0.5, color: violet });
    railLine(ctxR, ring, -R * 0.036 - 1.8, violet(0.36), 0.6);
    railLine(ctxR, ring, R * 0.036 + 1.8, violet(0.3), 0.5);

    rosette(ctxR, cx, cy, {
      A: R * 0.655, d: R * 0.215, m: CAM.m,
      n: small ? 44 : 58, pts: small ? 340 : 470,
      alpha: 0.4, lw: 0.5, shrink: 0.035, phase: 0.2,
    });
    rosette(ctxR, cx, cy, {
      A: R * 0.335, d: R * 0.115, m: CAM.m2,
      n: small ? 34 : 44, pts: small ? 280 : 380,
      alpha: 0.36, lw: 0.5, dir: -1, shrink: 0.05, phase: 0.9,
    });

    ctxR.beginPath();
    ctxR.arc(cx, cy, R * 0.07, 0, TAU);
    ctxR.fillStyle = paper(0.9);
    ctxR.fill();
    ctxR.lineWidth = 0.6;
    ctxR.strokeStyle = violet(0.34);
    ctxR.stroke();
    ctxR.beginPath();
    ctxR.arc(cx, cy, R * 0.04, 0, TAU);
    ctxR.lineWidth = 0.5;
    ctxR.strokeStyle = violet(0.26);
    ctxR.stroke();
  }

  let phase = 0;
  function drawDrift() {
    const w = seal.clientWidth;
    const h = seal.clientHeight;
    if (!w || !h) return;
    fit(cDrift, ctxD, w, h);
    const R = Math.min(w, h) / 2;
    const small = R < 130;
    rosette(ctxD, w / 2, h / 2, {
      A: R * 0.515, d: R * 0.165, m: CAM.m3,
      n: small ? 26 : 34, pts: small ? 240 : 320,
      alpha: 0.28, lw: 0.5, shrink: 0.03, phase,
    });
  }

  function drawAll() {
    drawPlate();
    drawRosette();
    drawDrift();
  }

  page.classList.add("engraved");
  drawAll();

  /* The drift steps at ~7 fps like a lathe, and only while visible. */
  let timer = 0;
  let onScreen = true;

  function tick() {
    timer = 0;
    phase = (phase + 0.019) % TAU;
    drawDrift();
    schedule();
  }
  function schedule() {
    if (timer || reduce || !onScreen || document.hidden) return;
    timer = setTimeout(tick, 140);
  }
  function halt() {
    clearTimeout(timer);
    timer = 0;
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries[0].isIntersecting;
      if (onScreen) schedule();
      else halt();
    }, { threshold: 0.02 }).observe(page);
  }
  document.addEventListener("visibilitychange", () => (document.hidden ? halt() : schedule()));
  window.addEventListener("pagehide", halt);

  let rt = 0;
  const redraw = () => {
    clearTimeout(rt);
    rt = setTimeout(drawAll, 120);
  };
  if ("ResizeObserver" in window) new ResizeObserver(redraw).observe(page);
  else window.addEventListener("resize", redraw);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawAll).catch(() => {});

  schedule();
})();
