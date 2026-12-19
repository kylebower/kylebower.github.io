(() => {
  "use strict";

  // ---------- Examples ----------
  const PRESETS = [
    { name: "Identity", m: [1, 0, 0, 1], note: "Every nonzero vector is an eigenvector with λ = 1." },
    { name: "Scaling by 2", m: [2, 0, 0, 2], note: "A = 2I. Every nonzero vector is an eigenvector with λ = 2." },
    { name: "Stretch (diagonal)", m: [3, 0, 0, 2], note: "A diagonal matrix: the eigenvectors are e₁ and e₂, and the eigenvalues are the diagonal entries." },
    { name: "Rotation by 90°", m: [0, -1, 1, 0], note: "No real eigenvectors: every vector is turned. The eigenvalues are ±i." },
    { name: "Rotation by 30°", m: [0.866, -0.5, 0.5, 0.866], note: "A rotation keeps lengths and area (det = 1) but has no real eigenvectors." },
    { name: "Reflection across y = x", m: [0, 1, 1, 0], note: "det = −1, so orientation flips. Eigenvalue 1 on the mirror line, −1 perpendicular to it." },
    { name: "Reflection across the x-axis", m: [1, 0, 0, -1], note: "det = −1. Watch the letter F flip." },
    { name: "Horizontal shear", m: [1, 1, 0, 1], note: "Only one line of eigenvectors (λ = 1, repeated). The matrix is not diagonalizable." },
    { name: "Vertical shear", m: [1, 0, 1, 1], note: "Only one line of eigenvectors (λ = 1, repeated). The matrix is not diagonalizable." },
    { name: "Projection onto the x-axis", m: [1, 0, 0, 0], note: "det = 0: the plane is squashed onto a line. λ = 0 on the kernel (the y-axis)." },
    { name: "Projection onto y = x", m: [0.5, 0.5, 0.5, 0.5], note: "det = 0. λ = 1 on the line y = x and λ = 0 on y = −x." },
    { name: "Two real eigenvalues", m: [2, 1, 1, 2], note: "Symmetric, so the eigenvectors are perpendicular: λ = 3 along (1, 1) and λ = 1 along (1, −1)." },
    { name: "Non-perpendicular eigenvectors", m: [1, 1, 0, 2], note: "λ = 1 along (1, 0) and λ = 2 along (1, 1). The eigenvectors need not be perpendicular." },
    { name: "Negative eigenvalue", m: [1, 2, 2, 1], note: "λ = 3 along (1, 1) and λ = −1 along (1, −1): vectors on that line flip direction." },
    { name: "Rotation and scaling", m: [1, -1, 1, 1], note: "Rotates by 45° and scales by √2. The eigenvalues are 1 ± i." },
    { name: "Singular, rank 1", m: [1, 2, 2, 4], note: "The columns are parallel, so det = 0 and the image is a line." },
  ];

  // ---------- State ----------
  const S = {
    A: [2, 1, 1, 2],         // [a, b, c, d] for [[a, b], [c, d]]
    t: 1,                    // animation progress
    x: [1, 0.5],             // test vector
    half: 5,                 // half of the shorter side of the view, in plane units
    snap: 0.5,
    present: false,
    drag: null,
  };

  const $ = (id) => document.getElementById(id);
  const canvas = $("plane");
  const ctx = canvas.getContext("2d");
  const inputs = ["a", "b", "c", "d"].map($);
  const show = {};
  ["showGrid0", "showGrid", "showSquare", "showEigen", "showX", "showShape"].forEach((k) => (show[k] = $(k)));

  // ---------- Small math helpers ----------
  const EPS = 1e-9;
  const near = (u, v, tol = 1e-7) => Math.abs(u - v) <= tol * Math.max(1, Math.abs(u), Math.abs(v));
  const mul = (M, v) => [M[0] * v[0] + M[1] * v[1], M[2] * v[0] + M[3] * v[1]];
  // A = [[a, −b], [b, a]] with (a, b) ≠ (0, 0) is a rotation by θ scaled by r = √(a² + b²).
  // Returns { r, th } for such a matrix, or null.
  function rotationOf(A) {
    const [a, b, c, d] = A;
    if (!near(a, d) || !near(b, -c)) return null;
    const r = Math.hypot(a, c);
    if (r < EPS || Math.abs(c) < EPS * r) return null; // a scalar matrix: the straight path already works
    return { r, th: Math.atan2(c, a) };
  }
  // The matrix at animation stage t: I at t = 0 and A at t = 1. A rotation (possibly scaled)
  // turns through tθ while its scale goes from 1 to r; anything else follows (1 − t)I + tA.
  function lerpM(t) {
    const A = S.A;
    if (t >= 1) return A.slice();
    const rot = rotationOf(A);
    if (rot) {
      const k = 1 - t + t * rot.r, ct = k * Math.cos(t * rot.th), st = k * Math.sin(t * rot.th);
      return [ct, -st, st, ct];
    }
    return [1 - t + t * A[0], t * A[1], t * A[2], 1 - t + t * A[3]];
  }
  const norm = (v) => Math.hypot(v[0], v[1]);
  const unit = (v) => { const n = norm(v); return n < EPS ? [1, 0] : [v[0] / n, v[1] / n]; };

  function fmt(v, digits = 3) {
    if (!isFinite(v)) return "—";
    let s = (+v.toFixed(digits)).toString();
    if (s === "-0") s = "0";
    return s.replace("-", "−");
  }
  const fmtVec = (v) => `(${fmt(v[0])}, ${fmt(v[1])})`;

  // Scale an eigenvector to a tidy representative, e.g. (1, -1) rather than (0.707, -0.707).
  function tidy(v) {
    const u = unit(v);
    const nz = [u[0], u[1]].filter((t) => Math.abs(t) > 1e-9);
    let w = null;
    // Try small integer multiples first, e.g. (1, 2) rather than (0.447, 0.894)
    const small = Math.min(...nz.map(Math.abs));
    for (let k = 1; k <= 6 && !w; k++) {
      const c = [u[0] / small * k, u[1] / small * k];
      if (c.every((t) => Math.abs(t - Math.round(t)) < 1e-6 && Math.abs(t) <= 12)) w = c.map(Math.round);
    }
    if (!w) {
      const big = Math.abs(u[0]) >= Math.abs(u[1]) ? u[0] : u[1];
      w = [u[0] / big, u[1] / big];
    }
    const first = Math.abs(w[0]) > 1e-9 ? w[0] : w[1];
    if (first < 0) w = [-w[0], -w[1]];
    return w;
  }

  function eigen(A) {
    const [a, b, c, d] = A;
    const tr = a + d, det = a * d - b * c;
    const disc = tr * tr - 4 * det;
    const scale = Math.max(1, tr * tr, Math.abs(det));
    const tol = 1e-9 * scale;
    const vecFor = (l) => {
      if (Math.abs(b) > 1e-12 || Math.abs(l - a) > 1e-12) {
        const v1 = [b, l - a];
        const v2 = [l - d, c];
        return norm(v1) >= norm(v2) ? v1 : v2;
      }
      return Math.abs(c) > 1e-12 || Math.abs(l - d) > 1e-12 ? [l - d, c] : [1, 0];
    };
    if (disc > tol) {
      const r = Math.sqrt(disc);
      const l1 = (tr + r) / 2, l2 = (tr - r) / 2;
      return { kind: "real", tr, det, vals: [l1, l2], vecs: [unit(vecFor(l1)), unit(vecFor(l2))] };
    }
    if (disc >= -tol) {
      const l = tr / 2;
      if (Math.abs(b) < 1e-12 && Math.abs(c) < 1e-12 && near(a, d)) return { kind: "scalar", tr, det, vals: [l] };
      return { kind: "repeated", tr, det, vals: [l], vecs: [unit(vecFor(l))] };
    }
    return { kind: "complex", tr, det, re: tr / 2, im: Math.sqrt(-disc) / 2 };
  }

  // ---------- Colors (resolved from CSS so light/dark both work) ----------
  let C = {};
  function readColors() {
    const probe = document.createElement("span");
    document.body.appendChild(probe);
    const get = (expr) => { probe.style.color = expr; return getComputedStyle(probe).color; };
    C = {
      bg: get("var(--bg)"), ink: get("var(--ink)"), muted: get("var(--muted)"), rule: get("var(--rule)"),
      e1: get("var(--e1)"), e2: get("var(--e2)"), x: get("var(--x)"), ax: get("var(--ax)"),
      eig: [get("var(--eig1)"), get("var(--eig2)")], accent: get("var(--accent)"),
    };
    probe.remove();
    C.dark = matchMedia("(prefers-color-scheme: dark)").matches;
  }
  const alpha = (rgb, a) => {
    const n = rgb.match(/[\d.]+/g) || [0, 0, 0];
    return `rgba(${n[0]}, ${n[1]}, ${n[2]}, ${a})`;
  };

  // ---------- View ----------
  let W = 0, H = 0, DPR = 1, unitPx = 50;
  function resize() {
    const r = canvas.getBoundingClientRect();
    DPR = window.devicePixelRatio || 1;
    W = r.width; H = r.height;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    draw();
  }
  const toScreen = (p) => [W / 2 + p[0] * unitPx, H / 2 - p[1] * unitPx];
  const toPlane = (sx, sy) => [(sx - W / 2) / unitPx, (H / 2 - sy) / unitPx];
  const lw = (w) => w * (S.present ? 1.6 : 1);

  // ---------- Drawing ----------
  function line(p, q, color, width, dash) {
    const a = toScreen(p), b = toScreen(q);
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function arrow(v, color, width, label, opts = {}) {
    const from = opts.from || [0, 0];
    const a = toScreen(from), b = toScreen([from[0] + v[0], from[1] + v[1]]);
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    const head = Math.min(lw(14), len * 0.45);
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width;
    ctx.setLineDash(opts.dash || []);
    if (len > 0.5) {
      const ux = dx / len, uy = dy / len;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0] - ux * head * 0.8, b[1] - uy * head * 0.8);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(b[0], b[1]);
      ctx.lineTo(b[0] - ux * head - uy * head * 0.45, b[1] - uy * head + ux * head * 0.45);
      ctx.lineTo(b[0] - ux * head + uy * head * 0.45, b[1] - uy * head - ux * head * 0.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.setLineDash([]);
    if (opts.handle) {
      ctx.beginPath();
      ctx.arc(b[0], b[1], lw(S.drag === opts.handle ? 9 : 7), 0, 2 * Math.PI);
      ctx.fillStyle = alpha(color, 0.22);
      ctx.fill();
      ctx.lineWidth = lw(1.5);
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    if (label) {
      const off = len > 0.5 ? [dx / len, dy / len] : [1, 0];
      text(label, b[0] + off[0] * lw(16) + 4, b[1] + off[1] * lw(16) - 4, color, lw(15), "600");
    }
  }

  function text(s, x, y, color, size, weight = "400", align = "center") {
    ctx.font = `${weight} ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif`;
    ctx.textAlign = align; ctx.textBaseline = "middle";
    ctx.lineWidth = 4; ctx.strokeStyle = alpha(C.bg, 0.85); ctx.lineJoin = "round";
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }

  function polygon(pts, M, fill, stroke, width) {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const s = toScreen(mul(M, p));
      i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]);
    });
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  const F_SHAPE = [[0.2, 0.2], [0.45, 0.2], [0.45, 0.55], [0.7, 0.55], [0.7, 0.72], [0.45, 0.72], [0.45, 0.95], [0.85, 0.95], [0.85, 1.12], [0.2, 1.12]];

  function draw() {
    if (!W || !H) return;
    unitPx = Math.min(W, H) / (2 * S.half);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    const M = lerpM(S.t);
    const ex = Math.ceil(W / 2 / unitPx) + 1, ey = Math.ceil(H / 2 / unitPx) + 1;
    const R = Math.max(ex, ey);

    // Original grid and axes
    if (show.showGrid0.checked) {
      for (let k = -R; k <= R; k++) {
        if (k === 0) continue;
        line([k, -R], [k, R], C.rule, 1);
        line([-R, k], [R, k], C.rule, 1);
      }
    }
    line([-R, 0], [R, 0], alpha(C.muted, 0.7), lw(1.2));
    line([0, -R], [0, R], alpha(C.muted, 0.7), lw(1.2));

    // Transformed grid: images of the lines x = k and y = k. Lines that collapse are drawn once.
    if (show.showGrid.checked) {
      const span = R * 4 + 20;
      const shrink = Math.max(0.05, Math.min(norm([M[0], M[2]]), norm([M[1], M[3]])));
      const N = Math.min(60, Math.ceil(R / shrink) + 1);
      ctx.globalAlpha = 0.9;
      for (let k = -N; k <= N; k++) {
        const w = k === 0 ? lw(1.6) : lw(1);
        line(mul(M, [k, -span]), mul(M, [k, span]), k === 0 ? alpha(C.e2, 0.75) : alpha(C.e2, 0.28), w);
        line(mul(M, [-span, k]), mul(M, [span, k]), k === 0 ? alpha(C.e1, 0.75) : alpha(C.e1, 0.28), w);
      }
      ctx.globalAlpha = 1;
    }

    const e = eigen(S.A);

    // Unit square and its image; signed area = det
    if (show.showSquare.checked) {
      const detT = M[0] * M[3] - M[1] * M[2];
      const fill = detT >= 0 ? alpha(C.accent, 0.16) : alpha(C.e1, 0.18);
      polygon([[0, 0], [1, 0], [1, 1], [0, 1]], M, fill, alpha(detT >= 0 ? C.accent : C.e1, 0.8), lw(1.5));
      const cen = toScreen(mul(M, [0.5, 0.5]));
      if (Math.abs(detT) > 0.02 || S.t < 1) text(`det = ${fmt(detT, 2)}`, cen[0], cen[1], C.ink, lw(13), "600");
    }

    if (show.showShape.checked) {
      polygon(F_SHAPE, [1, 0, 0, 1], null, alpha(C.muted, 0.55), lw(1.2));
      polygon(F_SHAPE, M, alpha(C.ax, 0.25), C.ax, lw(2));
    }

    // Eigenvectors: invariant lines of A (independent of t), with A applied to a unit vector on each
    if (show.showEigen.checked) {
      const span = R * 3;
      if (e.kind === "real" || e.kind === "repeated") {
        e.vecs.forEach((v, i) => {
          const col = C.eig[i];
          line([-v[0] * span, -v[1] * span], [v[0] * span, v[1] * span], alpha(col, 0.85), lw(3), [lw(10), lw(6)]);
          const lam = e.vals[i];
          // Show v and the image of v (which is λv) at the current animation stage
          const Mv = mul(M, v);
          arrow(v, alpha(col, 0.55), lw(2));
          arrow(Mv, col, lw(3.5));
          // Label at the edge of the view
          // Put the label near where the line leaves the view, on the upper (or right) side
          const sgn = v[1] < -1e-9 || (Math.abs(v[1]) < 1e-9 && v[0] < 0) ? -1 : 1;
          const dir = [sgn * v[0], sgn * v[1]];
          const m = lw(48);
          const sx = Math.abs(dir[0]) > 1e-9 ? (W / 2 - m) / (Math.abs(dir[0]) * unitPx) : Infinity;
          const sy = Math.abs(dir[1]) > 1e-9 ? (H / 2 - m) / (Math.abs(dir[1]) * unitPx) : Infinity;
          const far = Math.min(sx, sy);
          const p = toScreen([dir[0] * far, dir[1] * far]);
          text(`λ${e.kind === "real" ? (i ? "₂" : "₁") : ""} = ${fmt(lam)}`, p[0] + (dir[0] >= 0 ? -1 : 1) * lw(14), p[1] - lw(14), col, lw(15), "700");
        });
      }
    }

    // Basis vectors and their images (columns of the matrix)
    const Me1 = [M[0], M[2]], Me2 = [M[1], M[3]];
    if (S.t < 1) {
      arrow([1, 0], alpha(C.e1, 0.35), lw(2));
      arrow([0, 1], alpha(C.e2, 0.35), lw(2));
    }
    arrow(Me1, C.e1, lw(4), S.t === 1 ? "Ae₁" : "", { handle: "e1" });
    arrow(Me2, C.e2, lw(4), S.t === 1 ? "Ae₂" : "", { handle: "e2" });

    // Test vector
    if (show.showX.checked) {
      const Mx = mul(M, S.x);
      arrow(Mx, C.ax, lw(3.5), "Ax");
      arrow(S.x, C.x, lw(3), "x", { handle: "x" });
    }

    updateCallout(e);
  }

  // ---------- Readout ----------
  function charPoly(tr, det) {
    let s = "λ²";
    if (Math.abs(tr) > 1e-12) s += ` ${tr > 0 ? "−" : "+"} ${near(Math.abs(tr), 1) ? "" : fmt(Math.abs(tr))}λ`;
    if (Math.abs(det) > 1e-12) s += ` ${det > 0 ? "+" : "−"} ${fmt(Math.abs(det))}`;
    return s;
  }
  function complexStr(re, im) {
    const imS = near(im, 1) ? "i" : `${fmt(im)}i`;
    return Math.abs(re) < 1e-12 ? `±${imS}` : `${fmt(re)} ± ${imS}`;
  }

  function updateReadout() {
    const e = eigen(S.A);
    const [a, b, c, d] = S.A;
    const rows = [];
    const sw = (col) => `<span class="sw" style="background:${col}"></span>`;
    rows.push(["det A", fmt(e.det)]);
    rows.push(["trace A", fmt(e.tr)]);
    rows.push(["char. poly", charPoly(e.tr, e.det)]);
    if (e.kind === "real") {
      e.vals.forEach((l, i) => rows.push([`${sw(C.eig[i])}λ${i ? "₂" : "₁"}`, `${fmt(l)}, v = ${fmtVec(tidy(e.vecs[i]))}`]));
    } else if (e.kind === "repeated") {
      rows.push([`${sw(C.eig[0])}λ`, `${fmt(e.vals[0])} (repeated), v = ${fmtVec(tidy(e.vecs[0]))}`]);
      rows.push(["", `<span class="wide">Only one line of eigenvectors, so A is not diagonalizable.</span>`]);
    } else if (e.kind === "scalar") {
      rows.push(["λ", `${fmt(e.vals[0])} (repeated)`]);
      rows.push(["", `<span class="wide">A = ${fmt(e.vals[0])}I, so every nonzero vector is an eigenvector.</span>`]);
    } else {
      rows.push(["λ", complexStr(e.re, e.im)]);
      const r = Math.hypot(e.re, e.im), th = Math.atan2(e.im, e.re) * 180 / Math.PI;
      rows.push(["", `<span class="wide">No real eigenvectors. |λ| = ${fmt(r)}, angle ${fmt(th, 1)}°.</span>`]);
    }
    if (Math.abs(e.det) < 1e-9) rows.push(["", `<span class="wide">det A = 0: A is not invertible, and the plane collapses onto ${Math.abs(a) + Math.abs(b) + Math.abs(c) + Math.abs(d) < 1e-9 ? "the origin" : "a line"}.</span>`]);
    else if (e.det < 0) rows.push(["", `<span class="wide">det A &lt; 0: A reverses orientation.</span>`]);
    const Ax = mul(S.A, S.x);
    rows.push([`${sw(C.x)}x`, fmtVec(S.x)]);
    rows.push([`${sw(C.ax)}Ax`, fmtVec(Ax)]);
    $("readout").innerHTML = rows.map(([k, v]) => k === "" ? `<dd class="wide" style="grid-column:1/-1">${v}</dd>` : `<dt>${k}</dt><dd>${v}</dd>`).join("");
  }

  function updateCallout(e) {
    const el = $("callout");
    if (!show.showX.checked || S.t !== 1) { el.hidden = true; return; }
    const x = S.x, Ax = mul(S.A, x);
    const nx = norm(x);
    if (nx < 1e-9) { el.hidden = true; return; }
    const cross = x[0] * Ax[1] - x[1] * Ax[0];
    if (Math.abs(cross) <= 1e-6 * Math.max(1, nx * norm(Ax))) {
      const lam = (Ax[0] * x[0] + Ax[1] * x[1]) / (nx * nx);
      el.innerHTML = `<b>x is an eigenvector:</b> Ax = ${fmt(lam)}x`;
      el.hidden = false;
    } else {
      el.hidden = true;
    }
  }

  // ---------- Sync ----------
  function setA(A, opts = {}) {
    S.A = A.map((v) => (Math.abs(v) < 1e-12 ? 0 : v));
    if (!opts.fromInput) inputs.forEach((inp, i) => { if (document.activeElement !== inp || opts.force) inp.value = fmt(S.A[i], 4).replace("−", "-"); });
    if (!opts.keepPreset) { $("preset").value = ""; $("presetNote").textContent = ""; }
    updateReadout();
    updateAnimNote();
    updateURL();
    draw();
  }

  function updateAnimNote() {
    const rot = rotationOf(S.A);
    if (!rot) { $("animNote").textContent = "Slides the plane from the identity I to A, through (1−t)I + tA."; return; }
    const deg = fmt(rot.th * 180 / Math.PI, 1);
    const tdeg = rot.th < 0 ? `t·(${deg}°)` : `t·${deg}°`;
    const scaled = !near(rot.r, 1, 1e-4);
    $("animNote").textContent = scaled
      ? `A rotates by ${deg}° and scales by ${fmt(rot.r)}, so the plane turns through ${tdeg} while its scale goes from 1 to ${fmt(rot.r)}.`
      : `A is a rotation by ${deg}°, so the plane turns through ${tdeg} and keeps its size.`;
  }

  let urlTimer = 0;
  function updateURL() {
    clearTimeout(urlTimer);
    urlTimer = setTimeout(() => {
      const p = new URLSearchParams(location.search);
      p.set("m", S.A.map((v) => +v.toFixed(4)).join(","));
      if (S.present) p.set("present", "1"); else p.delete("present");
      history.replaceState(null, "", `${location.pathname}?${p.toString().replace(/%2C/g, ",")}${location.hash}`);
    }, 150);
  }

  // ---------- Interaction ----------
  function snapV(v) {
    if (!S.snap) return v.map((t) => Math.round(t * 100) / 100);
    return v.map((t) => Math.round(t / S.snap) * S.snap);
  }

  function hit(sx, sy) {
    const M = lerpM(S.t);
    const targets = [];
    if (show.showX.checked) targets.push(["x", S.x]);
    targets.push(["e1", [M[0], M[2]]], ["e2", [M[1], M[3]]]);
    let best = null, bestD = lw(22);
    for (const [name, p] of targets) {
      const s = toScreen(p);
      const dd = Math.hypot(s[0] - sx, s[1] - sy);
      if (dd < bestD) { best = name; bestD = dd; }
    }
    return best;
  }

  function pointerPos(ev) {
    const r = canvas.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  }

  canvas.addEventListener("pointerdown", (ev) => {
    const [sx, sy] = pointerPos(ev);
    const h = hit(sx, sy);
    if (!h) return;
    ev.preventDefault();
    if (h !== "x" && S.t !== 1) { S.t = 1; $("t").value = 1; }
    S.drag = h;
    canvas.setPointerCapture(ev.pointerId);
    draw();
  });
  canvas.addEventListener("pointermove", (ev) => {
    const [sx, sy] = pointerPos(ev);
    if (!S.drag) { canvas.style.cursor = hit(sx, sy) ? "grab" : "default"; return; }
    canvas.style.cursor = "grabbing";
    const p = snapV(toPlane(sx, sy));
    if (S.drag === "x") { S.x = p; updateReadout(); draw(); return; }
    const A = S.A.slice();
    if (S.drag === "e1") { A[0] = p[0]; A[2] = p[1]; } else { A[1] = p[0]; A[3] = p[1]; }
    setA(A, { force: true });
  });
  const endDrag = () => { if (S.drag) { S.drag = null; draw(); } };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  canvas.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    zoom(ev.deltaY > 0 ? 1.12 : 1 / 1.12);
  }, { passive: false });
  function zoom(f) { S.half = Math.min(40, Math.max(1.5, S.half * f)); draw(); }
  $("zoomIn").onclick = () => zoom(1 / 1.25);
  $("zoomOut").onclick = () => zoom(1.25);
  $("zoomReset").onclick = () => { S.half = S.present ? 3.5 : 5; draw(); };

  inputs.forEach((inp, i) => {
    inp.addEventListener("input", () => {
      const v = parseFloat(inp.value);
      if (!isFinite(v)) return;
      const A = S.A.slice(); A[i] = v;
      setA(A, { fromInput: true });
    });
    inp.addEventListener("blur", () => { inp.value = fmt(S.A[i], 4).replace("−", "-"); });
  });

  const sel = $("preset");
  PRESETS.forEach((p, i) => {
    const o = document.createElement("option");
    o.value = i; o.textContent = p.name;
    sel.appendChild(o);
  });
  sel.addEventListener("change", () => {
    if (sel.value === "") return;
    const p = PRESETS[+sel.value];
    setA(p.m, { keepPreset: true, force: true });
    $("presetNote").textContent = p.note;
    if (p.name.startsWith("Reflection across the x")) { show.showShape.checked = true; }
    play();
  });

  Object.values(show).forEach((cb) => cb.addEventListener("change", () => { updateReadout(); draw(); }));
  $("snap").addEventListener("change", (ev) => { S.snap = parseFloat(ev.target.value); });

  // Animation
  let anim = 0;
  function play() {
    cancelAnimationFrame(anim);
    const start = performance.now(), dur = 1400;
    const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
    const step = (now) => {
      const u = Math.min(1, (now - start) / dur);
      S.t = ease(u); $("t").value = S.t;
      if (u === 1) S.t = 1;
      draw();
      if (u < 1) anim = requestAnimationFrame(step);
    };
    S.t = 0;
    anim = requestAnimationFrame(step);
  }
  $("play").onclick = play;
  $("t").addEventListener("input", (ev) => { cancelAnimationFrame(anim); S.t = parseFloat(ev.target.value); draw(); });

  // Presentation mode
  function setPresent(on) {
    if (on !== S.present) S.half = on ? 3.5 : 5;
    S.present = on;
    document.body.classList.toggle("present", on);
    $("present").setAttribute("aria-pressed", on ? "true" : "false");
    updateURL();
    requestAnimationFrame(resize);
  }
  $("present").onclick = () => setPresent(!S.present);

  $("copyLink").onclick = async () => {
    const p = new URLSearchParams();
    p.set("m", S.A.map((v) => +v.toFixed(4)).join(","));
    if (S.present) p.set("present", "1");
    const base = new URLSearchParams(location.search).get("embed") ? location.href.split("?")[0] : location.origin + location.pathname;
    const url = `${base}?${p.toString().replace(/%2C/g, ",")}`;
    try { await navigator.clipboard.writeText(url); $("copied").textContent = "Copied."; }
    catch { $("copied").textContent = url; }
    setTimeout(() => ($("copied").textContent = ""), 4000);
  };

  // ---------- Start ----------
  readColors();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { readColors(); updateReadout(); draw(); });
  const params = new URLSearchParams(location.search);
  if (params.get("embed") === "1") document.body.classList.add("embed");
  const m = (params.get("m") || "").split(",").map(Number);
  if (m.length === 4 && m.every(isFinite)) S.A = m;
  if (params.get("present") === "1") setPresent(true);
  new ResizeObserver(resize).observe(canvas);
  setA(S.A, { force: true });
})();
