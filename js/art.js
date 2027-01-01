/* All artwork is drawn in code, in a 320x200 world, at the device's real resolution. */
(function (root) {
  'use strict';
  const C = root.Core;
  const W = C.W, H = C.H, GY = C.GY;
  const TAU = Math.PI * 2;

  /* Christmas trim from the 1st of December through Christmas Day. ?xmas=1 or ?xmas=0 forces it for testing. */
  const XMAS = (() => {
    const q = /[?&]xmas=([01])/.exec((root.location && root.location.search) || '');
    if (q) return q[1] === '1';
    const d = new Date();
    return d.getMonth() === 11 && d.getDate() <= 25;
  })();
  /* New Year trim on the 1st and 2nd of January. ?ny=1 or ?ny=0 forces it for testing. */
  const NEWYEAR = (() => {
    const q = /[?&]ny=([01])/.exec((root.location && root.location.search) || '');
    if (q) return q[1] === '1';
    const d = new Date();
    return !XMAS && d.getMonth() === 0 && d.getDate() <= 2;
  })();
  const SNOW = '#f4f8ff';
  const OUTDOOR = { village: 1, woods: 1, fields: 1 };

  function rng(seed) {
    let s = seed % 2147483647 || 1;
    return () => (s = s * 16807 % 2147483647) / 2147483647;
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = (k) => k * k * (3 - 2 * k);
  const lin = (c, x0, y0, x1, y1, stops) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  };
  const circle = (c, x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); };
  const oval = (c, x, y, rx, ry, fill, rot) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fillStyle = fill; c.fill(); };
  const poly = (c, pts, fill) => {
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
  const box = (c, x, y, w, h, r, fill) => {
    c.beginPath();
    if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
    c.fillStyle = fill;
    c.fill();
  };
  const glow = (c, x, y, r, color) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const line = (c, pts, color, width) => {
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.stroke();
  };
  /* a darker shade of a #rrggbb colour, for folds and undersides */
  const shades = {};
  function shade(hex, k) {
    k = k || 0.72;
    const key = hex + k;
    if (shades[key]) return shades[key];
    const n = parseInt(hex.slice(1), 16);
    return (shades[key] = 'rgb(' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.min(255, Math.round(v * k))).join(',') + ')');
  }
  /* a soft round light painted once and stamped, so twinkling lights cost no gradients per frame */
  const sprites = {};
  function halo(c, x, y, r, color) {
    let s = sprites[color];
    if (!s) {
      s = sprites[color] = document.createElement('canvas');
      s.width = s.height = 64;
      const k = s.getContext('2d'), g = k.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      k.fillStyle = g;
      k.fillRect(0, 0, 64, 64);
    }
    c.drawImage(s, x - r, y - r, r * 2, r * 2);
  }

  /* things on the cached backdrop that move: filled in while a screen is painted, drawn each frame by live() */
  let scene = { lights: [], smoke: [], windmill: null, falls: null, birds: [], glints: [] };
  const BULBS = [['#ff6b6b', 'rgba(255,90,90,.9)'], ['#ffd65a', 'rgba(255,210,90,.9)'], ['#7dff9a', 'rgba(110,255,150,.9)'], ['#7cc8ff', 'rgba(110,190,255,.9)']];
  /* a string of Christmas lights hanging in a gentle sag from (x0,y0) to (x1,y1) */
  function stringLights(c, x0, y0, x1, y1, sag, n) {
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const k = i / 16;
      pts.push(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag);
    }
    line(c, pts, '#24321f', 0.5);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      scene.lights.push({ x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag + 1, b: BULBS[(i + scene.lights.length) % 4] });
    }
  }
  /* a line of little bunting flags */
  function bunting(c, x0, y0, x1, y1, sag, cols) {
    const n = Math.max(3, Math.round(Math.abs(x1 - x0) / 7));
    const at = (k) => [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag];
    const pts = [];
    for (let i = 0; i <= 12; i++) pts.push(...at(i / 12));
    line(c, pts, 'rgba(60,40,40,.7)', 0.45);
    for (let i = 0; i < n; i++) {
      const [ax, ay] = at((i + 0.15) / n), [bx, by] = at((i + 0.85) / n);
      poly(c, [ax, ay, bx, by, (ax + bx) / 2, (ay + by) / 2 + 4.2], cols[i % cols.length]);
    }
  }

  /* ---------- backgrounds (painted once per screen, then cached) ---------- */
  /* a wavy skyline; returns the height of its top edge at any x so things can stand on it. An optional rim lights its top. */
  function ridge(c, r, base, amp, step, color, rim) {
    const pts = [];
    c.beginPath();
    c.moveTo(-10, H);
    let y = base - r() * amp;
    c.lineTo(-10, y);
    pts.push(-10, y);
    for (let x = -10; x <= W + step; x += step) {
      const ny = base - r() * amp;
      c.quadraticCurveTo(x + step / 2, y - 4, x + step, ny);
      y = ny;
      pts.push(x + step, ny);
    }
    c.lineTo(W + 10, H);
    c.fillStyle = color;
    c.fill();
    const at = (x) => {
      for (let i = 2; i < pts.length; i += 2) {
        if (pts[i] >= x) { const k = (x - pts[i - 2]) / (pts[i] - pts[i - 2]); return pts[i - 1] + (pts[i + 1] - pts[i - 1]) * k - 1.5; }
      }
      return base;
    };
    if (rim) {
      c.save();
      c.clip();
      c.beginPath();
      for (let x = -10; x <= W + 10; x += 4) c.lineTo(x, at(x) + 1.9);
      c.strokeStyle = rim;
      c.lineWidth = 1.1;
      c.stroke();
      c.restore();
    }
    return at;
  }
  function sky(c, stops) { c.fillStyle = lin(c, 0, 0, 0, GY, stops); c.fillRect(0, 0, W, H); }
  /* a smooth closed curve through the midpoints of a ring of points: an organic shape with no seams */
  function smooth(c, pts) {
    const n = pts.length / 2, mx = (i) => (pts[(i % n) * 2] + pts[((i + 1) % n) * 2]) / 2, my = (i) => (pts[(i % n) * 2 + 1] + pts[((i + 1) % n) * 2 + 1]) / 2;
    c.beginPath();
    c.moveTo(mx(0), my(0));
    for (let i = 1; i <= n; i++) c.quadraticCurveTo(pts[(i % n) * 2], pts[(i % n) * 2 + 1], mx(i), my(i));
    c.closePath();
  }
  /* a lumpy ring of points around an ellipse */
  function lumps(r, cx, cy, rx, ry, n, jag) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU - Math.PI / 2, k = 1 - jag * r();
      pts.push(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k);
    }
    return pts;
  }
  /* a painted cloud: one long flat-bottomed shape, a lit top over a shaded belly */
  function cloud(c, x, y, s, top, belly) {
    const shape = (dy) => {
      c.beginPath();
      c.moveTo(x - 22 * s, y + 4 * s + dy);
      c.bezierCurveTo(x - 24 * s, y - 1 * s + dy, x - 17 * s, y - 4 * s + dy, x - 11 * s, y - 2.5 * s + dy);
      c.bezierCurveTo(x - 9 * s, y - 9 * s + dy, x + 1 * s, y - 11 * s + dy, x + 5 * s, y - 5 * s + dy);
      c.bezierCurveTo(x + 9 * s, y - 9 * s + dy, x + 18 * s, y - 6 * s + dy, x + 17 * s, y - 0.5 * s + dy);
      c.bezierCurveTo(x + 23 * s, y - 0.5 * s + dy, x + 25 * s, y + 4 * s + dy, x + 21 * s, y + 4 * s + dy);
      c.closePath();
    };
    shape(0);
    c.fillStyle = belly;
    c.fill();
    c.save();
    c.clip();
    shape(-2.2 * s);
    c.fillStyle = top;
    c.fill();
    c.restore();
  }
  /* a towering heap of cloud: round puffs, lit from the upper left, with a flat shaded base */
  function puff(c, r, x, y, s, lit, mid, dark) {
    const balls = [];
    const n = 5 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1) - 0.5, br = (5 + (1 - Math.abs(k) * 1.6) * 8 + r() * 2.5) * s;
      balls.push([x + k * 44 * s + (r() - 0.5) * 4 * s, y - br * 0.75 - (1 - Math.abs(k) * 2) * 3 * s, br]);
    }
    c.save();
    box(c, x - 27 * s, y - 5 * s, 54 * s, 6 * s, 3 * s, dark);
    c.beginPath();
    balls.forEach(([bx, by, br]) => { c.moveTo(bx + br, by); c.arc(bx, by, br, 0, TAU); });
    c.fillStyle = dark;
    c.fill();
    c.beginPath();
    balls.forEach(([bx, by, br]) => { c.moveTo(bx - br * 0.12 + br * 0.86, by - br * 0.14); c.arc(bx - br * 0.12, by - br * 0.14, br * 0.86, 0, TAU); });
    c.fillStyle = mid;
    c.fill();
    c.beginPath();
    balls.forEach(([bx, by, br]) => { c.moveTo(bx - br * 0.3 + br * 0.6, by - br * 0.34); c.arc(bx - br * 0.3, by - br * 0.34, br * 0.6, 0, TAU); });
    c.fillStyle = lit;
    c.fill();
    box(c, x - 26 * s, y - 2.5 * s, 52 * s, 3.5 * s, 1.75 * s, dark);
    c.restore();
  }
  /* a leafy crown: one shape, a shaded underside, light catching the upper left, a few leaf marks */
  function canopy(c, r, cx, cy, rx, ry, cols) {
    const pts = lumps(r, cx, cy, rx, ry, 9, 0.22);
    smooth(c, pts);
    c.fillStyle = cols[0];
    c.fill();
    c.save();
    c.clip();
    smooth(c, lumps(r, cx + rx * 0.25, cy + ry * 0.55, rx * 1.05, ry * 0.75, 8, 0.2));
    c.fillStyle = cols[2] || 'rgba(30,50,40,.3)';
    c.fill();
    smooth(c, lumps(r, cx - rx * 0.3, cy - ry * 0.35, rx * 0.55, ry * 0.45, 7, 0.25));
    c.fillStyle = cols[1];
    c.fill();
    if (XMAS) {
      smooth(c, lumps(r, cx, cy - ry * 1.1, rx * 1.1, ry * 0.55, 9, 0.15));
      c.fillStyle = 'rgba(244,248,255,.85)';
      c.fill();
    }
    c.restore();
    for (let i = 0; i < 5; i++) {
      const lx = cx + (r() - 0.5) * rx * 1.2, ly = cy + (r() - 0.3) * ry;
      line(c, [lx - 1.4, ly - 1, lx, ly + 0.4, lx + 1.4, ly - 1], 'rgba(20,40,25,.22)', 0.5);
    }
  }
  function pine(c, x, base, h, color, lit) {
    for (let i = 0; i < 3; i++) {
      const y = base - h * 0.28 * i, w = h * (0.34 - i * 0.07);
      poly(c, [x - w, y, x - w * 0.5, y - h * 0.08, x - w * 0.62, y - h * 0.1, x, y - h * 0.52, x + w * 0.62, y - h * 0.1, x + w * 0.5, y - h * 0.08, x + w, y], color);
      if (lit) poly(c, [x - w * 0.8, y - h * 0.02, x, y - h * 0.5, x - w * 0.1, y - h * 0.12], lit);
      if (XMAS) poly(c, [x - w * 0.55, y - h * 0.2, x, y - h * 0.52, x + w * 0.55, y - h * 0.2, x + w * 0.2, y - h * 0.26, x, y - h * 0.22, x - w * 0.2, y - h * 0.26], 'rgba(244,248,255,.75)');
    }
  }
  function broadTree(c, r, x, base, h, trunk, leaves) {
    poly(c, [x - h * 0.07, base, x - h * 0.035, base - h * 0.6, x + h * 0.035, base - h * 0.6, x + h * 0.08, base], trunk);
    line(c, [x, base - h * 0.45, x - h * 0.16, base - h * 0.66], trunk, h * 0.035);
    line(c, [x + h * 0.01, base - h * 0.5, x + h * 0.18, base - h * 0.7], trunk, h * 0.03);
    canopy(c, r, x + (r() - 0.5) * h * 0.08, base - h * 0.76, h * 0.42, h * 0.28, [leaves[0], leaves[1] || leaves[0], leaves[2] || 'rgba(25,45,35,.28)']);
  }
  /* a round bush, lit on top */
  function bush(c, r, x, base, w, h, cols) {
    smooth(c, lumps(r, x, base - h * 0.5, w / 2, h / 2 + 1, 8, 0.2));
    c.fillStyle = cols[0];
    c.fill();
    smooth(c, lumps(r, x - w * 0.12, base - h * 0.68, w * 0.32, h * 0.3, 7, 0.25));
    c.fillStyle = cols[1];
    c.fill();
    if (cols[2]) for (let i = 0; i < 4; i++) circle(c, x + (r() - 0.5) * w * 0.7, base - h * (0.25 + r() * 0.5), 0.8, cols[2]);
    if (XMAS) { smooth(c, lumps(r, x - w * 0.05, base - h * 0.9, w * 0.4, h * 0.16, 7, 0.2)); c.fillStyle = 'rgba(244,248,255,.85)'; c.fill(); }
  }
  function fern(c, x, base, s, col, dir) {
    dir = dir || 1;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.42 * dir, len = (9 - Math.abs(i - 2) * 1.6) * s;
      const ex = x + Math.cos(a) * len, ey = base + Math.sin(a) * len * 0.9;
      const mx = x + Math.cos(a) * len * 0.5 + (i - 2) * 1.5 * s, my = base + Math.sin(a) * len * 0.55 - 1.5 * s;
      c.beginPath(); c.moveTo(x, base); c.quadraticCurveTo(mx, my, ex, ey);
      c.strokeStyle = col; c.lineWidth = 0.5 * s; c.stroke();
      for (let k = 0.25; k < 1; k += 0.14) {
        const px = mix(mix(x, mx, k), mix(mx, ex, k), k), py = mix(mix(base, my, k), mix(my, ey, k), k), l = (1 - k) * 2.2 * s;
        line(c, [px - l * 0.8, py - l * 0.3, px, py, px + l * 0.8, py - l * 0.3], col, 0.7 * s);
      }
    }
  }
  function mushroom(c, x, base, s, cap, spot) {
    box(c, x - 1 * s, base - 4.5 * s, 2 * s, 4.5 * s, 0.8 * s, '#efe4cc');
    c.beginPath(); c.ellipse(x, base - 4.4 * s, 3.6 * s, 3 * s, 0, Math.PI, TAU); c.closePath(); c.fillStyle = cap; c.fill();
    oval(c, x, base - 4.4 * s, 3.6 * s, 0.6 * s, 'rgba(0,0,0,.18)');
    if (spot) { circle(c, x - 1.4 * s, base - 6 * s, 0.6 * s, spot); circle(c, x + 1 * s, base - 6.6 * s, 0.5 * s, spot); circle(c, x + 2.2 * s, base - 5.2 * s, 0.4 * s, spot); }
  }
  function flowers(c, r, x0, x1, y0, y1, n, cols) {
    for (let i = 0; i < n; i++) {
      const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0);
      line(c, [x, y + 2.5, x, y], 'rgba(60,100,40,.8)', 0.4);
      circle(c, x, y, 0.75 + r() * 0.45, cols[i % cols.length]);
    }
  }

  /* the Squirrel Keep on the skyline: it grows as the journey nears it */
  function keepSil(c, x, base, s, col, lit) {
    const tower = (cx, w, h, roof) => {
      c.fillStyle = col;
      c.fillRect(cx - w / 2, base - h, w, h);
      poly(c, [cx - w / 2 - 1.6 * s, base - h, cx, base - h - roof, cx + w / 2 + 1.6 * s, base - h], col);
    };
    tower(x - 11 * s, 7 * s, 27 * s, 11 * s);
    tower(x + 12 * s, 6 * s, 23 * s, 10 * s);
    tower(x, 11 * s, 42 * s, 17 * s);
    c.fillStyle = col;
    c.fillRect(x - 14 * s, base - 16 * s, 28 * s, 16 * s);
    for (let i = -14; i < 14; i += 4) c.fillRect(x + i * s, base - 18 * s, 2 * s, 2.2 * s);
    line(c, [x, base - 58 * s, x, base - 66 * s], col, 0.7 * s);
    poly(c, [x, base - 66 * s, x + 8 * s, base - 64 * s, x, base - 61.5 * s], col);
    [[x, base - 32 * s], [x - 11 * s, base - 20 * s], [x + 12 * s, base - 17 * s], [x - 4 * s, base - 9 * s], [x + 5 * s, base - 9 * s]]
      .forEach(([wx, wy]) => box(c, wx - 0.9 * s, wy, 1.8 * s, 2.8 * s, 0.8 * s, lit));
    if (XMAS) for (let i = 0; i < 10; i++) circle(c, x - 13.5 * s + i * 3 * s, base - 15 * s + Math.sin(i * 1.3) * 0.7 * s, 0.35 * s + 0.2, BULBS[i % 4][0]);
  }

  /* a house in an acorn, the kind they build in Acorn Hollow */
  function treeHouse(c, x, base, s, r) {
    const k = (v) => v * s;
    // the acorn body, with a lit left side and soft planks
    box(c, x - k(14), base - k(46), k(28), k(46), k(8), '#8d5a3e');
    c.save();
    c.beginPath(); if (c.roundRect) c.roundRect(x - k(14), base - k(46), k(28), k(46), k(8)); else c.rect(x - k(14), base - k(46), k(28), k(46));
    c.clip();
    c.fillStyle = '#a9714c'; c.fillRect(x - k(14), base - k(46), k(9), k(46));
    c.fillStyle = '#6a3f2a'; c.fillRect(x + k(7), base - k(46), k(8), k(46));
    for (let i = 1; i < 5; i++) line(c, [x - k(13), base - k(i * 9), x + k(13), base - k(i * 9 + 0.6)], 'rgba(50,25,12,.2)', 0.6);
    for (let i = 0; i < 4; i++) oval(c, x - k(8) + k(i * 5.5), base - k(10 + (i % 2) * 18), k(1.2), k(0.7), 'rgba(50,25,12,.22)');
    // moss at the foot
    for (let i = 0; i < 6; i++) oval(c, x - k(13) + k(i * 5), base - k(1), k(3.4), k(2.2), i % 2 ? '#6f8f45' : '#5f7f3c');
    c.restore();
    // chimney, with smoke drawn live
    box(c, x + k(7), base - k(64), k(5), k(12), k(1), '#7a5a50');
    for (let i = 0; i < 3; i++) line(c, [x + k(7.4), base - k(61 - i * 3.4), x + k(11.6), base - k(61 - i * 3.4)], 'rgba(40,20,20,.3)', 0.4);
    box(c, x + k(6.2), base - k(65), k(6.6), k(2.4), k(1), '#5d4038');
    scene.smoke.push({ x: x + k(9.5), y: base - k(66), s });
    // acorn-cap roof with a scaled pattern
    c.beginPath();
    c.ellipse(x, base - k(44), k(21), k(17), 0, Math.PI, TAU);
    c.fillStyle = lin(c, 0, base - k(62), 0, base - k(44), ['#e0a464', '#8d5229']);
    c.fill();
    c.save();
    c.clip();
    c.strokeStyle = 'rgba(80,40,15,.36)';
    c.lineWidth = 0.6;
    for (let row = 0; row < 5; row++) {
      const dy = 2 + row * 3.2;
      for (let xx = -22 + (row % 2) * 2; xx < 22; xx += 4) { c.beginPath(); c.arc(x + k(xx), base - k(44 + dy), k(2), 0.2, Math.PI - 0.2); c.stroke(); }
    }
    c.beginPath(); c.ellipse(x - k(8), base - k(55), k(7), k(3.2), -0.4, 0, TAU); c.fillStyle = 'rgba(255,230,180,.22)'; c.fill();
    c.restore();
    if (XMAS) {
      c.save();
      c.beginPath();
      c.ellipse(x, base - k(44), k(21), k(17), 0, Math.PI, TAU);
      c.clip();
      c.beginPath();
      c.moveTo(x - k(24), base - k(70));
      c.lineTo(x + k(24), base - k(70));
      c.lineTo(x + k(24), base - k(52));
      for (let xx = 24; xx >= -24; xx -= 6) c.quadraticCurveTo(x + k(xx + 3), base - k(xx % 12 ? 48 : 51), x + k(xx - 3), base - k(52));
      c.fillStyle = SNOW;
      c.fill();
      c.restore();
    }
    oval(c, x, base - k(44), k(22), k(2.6), '#7a4524');
    line(c, [x - k(20), base - k(44.8), x + k(20), base - k(44.8)], 'rgba(255,220,170,.35)', 0.5);
    line(c, [x, base - k(60), x - k(3), base - k(68)], '#5d3626', k(2));
    // window with shutters and a flower box
    halo(c, x, base - k(28), k(15), 'rgba(255,200,90,.55)');
    circle(c, x, base - k(28), k(6.2), '#5d3626');
    circle(c, x, base - k(28), k(5.2), '#ffd77a');
    circle(c, x - k(1.6), base - k(29.6), k(2.2), '#fff0b8');
    line(c, [x - k(5), base - k(28), x + k(5), base - k(28)], '#6b3d24', k(0.9));
    line(c, [x, base - k(33), x, base - k(23)], '#6b3d24', k(0.9));
    box(c, x - k(7.5), base - k(22.5), k(15), k(3), k(1), '#6b3d24');
    [['#ff8aa8', -5], ['#ffe27a', -1.6], ['#ff8aa8', 1.8], ['#b8e0ff', 5]].forEach(([col, dx]) => { circle(c, x + k(dx), base - k(23.6), k(1.5), col); circle(c, x + k(dx), base - k(23.6), k(0.5), '#fff6d8'); });
    // round door with a step and a lamp
    box(c, x - k(6), base - k(15), k(12), k(15), [k(6), k(6), 0, 0], '#4a2a1c');
    box(c, x - k(5), base - k(14), k(10), k(14), [k(5), k(5), 0, 0], '#6b3a22');
    line(c, [x - k(1.7), base - k(13), x - k(1.7), base], 'rgba(0,0,0,.25)', 0.5);
    line(c, [x + k(1.7), base - k(13), x + k(1.7), base], 'rgba(0,0,0,.25)', 0.5);
    circle(c, x + k(2.8), base - k(6.5), k(0.9), '#f1c66a');
    box(c, x - k(8), base - k(1.2), k(16), k(1.6), k(0.6), '#8a7a6a');
    if (s > 0.7) {
      halo(c, x - k(9.5), base - k(17), k(7), 'rgba(255,210,110,.6)');
      box(c, x - k(10.5), base - k(18.5), k(2), k(3), k(0.6), '#ffe08a');
      line(c, [x - k(9.5), base - k(18.5), x - k(9.5), base - k(20.5), x - k(7.5), base - k(20.5)], '#3a2418', 0.5);
    }
    if (XMAS) {
      // a wreath on the door and lights along the roof rim
      c.beginPath();
      c.arc(x, base - k(8.5), k(3.2), 0, TAU);
      c.strokeStyle = '#2f7a3c';
      c.lineWidth = k(1.8);
      c.stroke();
      circle(c, x - k(1.6), base - k(11.2), k(0.7), '#e2333f');
      circle(c, x + k(1.5), base - k(6), k(0.6), '#e2333f');
      poly(c, [x, base - k(5.6), x - k(1.8), base - k(4), x + k(1.8), base - k(4)], '#d8343f');
      stringLights(c, x - k(21), base - k(43), x + k(21), base - k(43), k(4), Math.max(5, Math.round(9 * s)));
    }
  }
  /* a toadstool cottage, smaller and rounder than the acorn houses */
  function toadHouse(c, x, base, s) {
    const k = (v) => v * s;
    box(c, x - k(9), base - k(20), k(18), k(20), k(6), '#efe0c4');
    box(c, x + k(3), base - k(20), k(6), k(20), [0, k(6), k(6), 0], '#d6c3a2');
    c.beginPath(); c.ellipse(x, base - k(19), k(17), k(12), 0, Math.PI, TAU); c.closePath(); c.fillStyle = XMAS ? '#c84452' : '#d24a4a'; c.fill();
    [[-9, -24, 2.4], [-1, -28, 2.8], [8, -24, 2.2], [-4, -21.5, 1.4], [12, -20.5, 1.3]].forEach(([dx, dy, rr]) => oval(c, x + k(dx), base + k(dy), k(rr), k(rr * 0.7), '#fff4e8'));
    if (XMAS) { c.save(); c.beginPath(); c.ellipse(x, base - k(19), k(17), k(12), 0, Math.PI, TAU); c.clip(); oval(c, x, base - k(31), k(18), k(6), SNOW); c.restore(); }
    oval(c, x, base - k(19), k(17), k(1.6), '#9a3a3a');
    box(c, x - k(3), base - k(10), k(6), k(10), [k(3), k(3), 0, 0], '#6b3a22');
    halo(c, x + k(5.4), base - k(12.5), k(6), 'rgba(255,200,90,.5)');
    circle(c, x + k(5.4), base - k(12.5), k(2), '#ffd77a');
  }

  function crystals(c, x, y, s, pal) {
    halo(c, x, y - 6 * s, 22 * s, pal.glow);
    [[-5, 0.65, -0.35], [5, 0.75, 0.3], [0, 1, 0]].forEach(([dx, h, lean]) => {
      // gem columns with short blunt tips, so they never read as the floor spikes
      const bx = x + dx * s, top = y - 17 * s * h, tx = bx + lean * 7 * s, sh = 3 * s, mid = top + 5 * s;
      poly(c, [bx - sh, y, tx - sh, mid, tx, top, tx + sh, mid, bx + sh, y], pal.dark);
      poly(c, [bx - sh, y, tx - sh, mid, tx, top, tx, mid + 1 * s, bx, y], pal.light);
      line(c, [tx - sh * 0.5, mid + 1 * s, bx - sh * 0.5, y - 2 * s], 'rgba(255,255,255,.55)', 0.5 * s);
    });
  }
  const GEMS = XMAS
    ? [{ glow: 'rgba(255,90,110,.32)', light: '#ff9aa6', dark: '#c23a52' }, { glow: 'rgba(110,255,150,.3)', light: '#a8ffc0', dark: '#2f9a58' }, { glow: 'rgba(255,215,90,.3)', light: '#fff0a8', dark: '#c99a2e' }]
    : [{ glow: 'rgba(90,230,255,.3)', light: '#b8f4ff', dark: '#3aa6c8' }, { glow: 'rgba(255,130,230,.3)', light: '#ffc4f2', dark: '#b8549e' }];

  const BACKDROP = {
    village(c, r, n) {
      sky(c, ['#2f4a86', '#6f6aa8', '#c98aa0', '#f5aa88', '#ffd99e']);
      // stars come out at the top of the evening sky
      for (let i = 0; i < (XMAS ? 34 : 18); i++) circle(c, r() * W, r() * 50, 0.3 + r() * 0.45, 'rgba(255,250,230,' + (0.5 + r() * 0.4).toFixed(2) + ')');
      // long sunset streaks, lit from underneath
      for (let i = 0; i < 4; i++) {
        const y = 66 + i * 11 + r() * 4, x = 30 + r() * 260, w = 30 + r() * 40;
        oval(c, x, y, w, 1.8 + r(), 'rgba(255,190,170,.28)');
        oval(c, x + 4, y + 1.2, w * 0.7, 0.7, 'rgba(255,236,200,.35)');
      }
      halo(c, 250, 112, 120, 'rgba(255,226,160,.8)');
      circle(c, 250, 112, 16, '#fff1c0');
      circle(c, 250, 112, 12.5, '#fff8e0');
      puff(c, r, 52, 52, 0.95, '#ffe2d2', '#dcaabe', '#9a74a6');
      puff(c, r, 168, 34, 0.7, '#ffe2d2', '#dcaabe', '#9a74a6');
      puff(c, r, 300, 62, 0.6, '#ffe2d2', '#dcaabe', '#9a74a6');
      // far blue hills with the Keep on the skyline, then the near downs with tiny lit homes
      const far = ridge(c, r, 112, 26, 40, XMAS ? '#b9b2d2' : '#9d8cb6', 'rgba(255,220,200,.45)');
      keepSil(c, 302, far(302) + 3, 0.36, XMAS ? '#9d93bd' : '#8574a6', 'rgba(255,220,140,.9)');
      const mid = ridge(c, r, 132, 14, 34, XMAS ? '#b4c2c4' : '#8a9f86', 'rgba(255,225,190,.5)');
      for (let i = 0; i < 9; i++) {
        const x = 10 + i * 36 + r() * 16, y = mid(x) + 4 + r() * 4;
        box(c, x - 2.2, y - 3, 4.4, 3.4, 1, XMAS ? '#9a8f9e' : '#7b6a6a');
        circle(c, x, y - 3.2, 2.6, XMAS ? '#e8eef4' : '#a07a5a');
        circle(c, x + 0.6, y - 1.4, 0.55, '#ffd77a');
      }
      for (let i = 0; i < 12; i++) broadTree(c, r, r() * W, GY - 2, 30 + r() * 26, '#6a5c5c', XMAS ? ['#8fa89a', '#a9c0b0', 'rgba(60,80,80,.3)'] : ['#6f9474', '#88a982', 'rgba(40,60,50,.3)']);
      // a lane of lanterns and bunting between the houses
      treeHouse(c, 226, GY - 8, 0.55, r);
      toadHouse(c, 168, GY - 4, 0.7);
      c.fillStyle = lin(c, 0, 100, 0, GY, ['rgba(255,214,180,0)', 'rgba(255,214,180,.35)']);
      c.fillRect(0, 100, W, GY - 100);
      if (XMAS) stringLights(c, 52, GY - 52, 98, GY - 38, 6, 7);
      else bunting(c, 52, GY - 52, 98, GY - 38, 6, ['#e2483d', '#ffd25e', '#4fa64a', '#4f8fd0']);
      if (XMAS) stringLights(c, 114, GY - 40, 160, GY - 22, 4, 6);
      else bunting(c, 114, GY - 40, 160, GY - 22, 4, ['#ff8aa8', '#ffd25e', '#7ac8ff']);
      treeHouse(c, 42, GY, 1.15, r);
      treeHouse(c, 106, GY, 0.8, r);
      treeHouse(c, 282, GY, 0.95, r);
      // garden beds along the lane, kept soft so the path stays clear
      for (let i = 0; i < 6; i++) bush(c, r, 14 + i * 58 + r() * 20, GY + 1, 12 + r() * 8, 7 + r() * 3, XMAS ? ['#6f8f7a', '#8fae98'] : ['#5e8a4a', '#7ea85a', i % 2 ? '#ff9bb8' : '#ffe27a']);
      // cardinals perched on the rooftops (no hawks fly in Acorn Hollow)
      scene.birds.push({ x: 33, y: GY - 68.6, dir: 1 }, n === 0 ? { x: 157, y: GY - 26.4, dir: -1 } : { x: 290, y: GY - 56.5, dir: -1 });
    },

    woods(c, r, n) {
      sky(c, XMAS ? ['#16303f', '#3a6b6a', '#a9cdb8', '#e8f2e4'] : ['#0e2a33', '#245a50', '#8fc07c', '#e3f0a4']);
      halo(c, 170, 62, 160, 'rgba(240,255,200,.5)');
      // three rows of trunks, each nearer one darker and wider, all fading into mist
      [['rgba(120,170,145,.5)', 22, 2, 3], ['rgba(70,120,100,.62)', 12, 4, 5]].forEach(([col, count, w0, wv]) => {
        for (let i = 0; i < count; i++) {
          const x = r() * W, w = w0 + r() * wv;
          poly(c, [x - w / 2, -5, x + w / 2, -5, x + w / 2 + 1, GY, x - w / 2 - 1, GY], col);
          if (w > 5 && r() < 0.6) line(c, [x + w / 2, 40 + r() * 40, x + w / 2 + 8 + r() * 6, 30 + r() * 30], col, 1.4);
        }
        c.fillStyle = lin(c, 0, 50, 0, GY, ['rgba(210,245,205,0)', 'rgba(210,245,205,.32)']);
        c.fillRect(0, 50, W, GY - 50);
      });
      const mark = n % 4;
      for (let i = 0; i < 14; i++) pine(c, r() * W, GY - 6, 54 + r() * 46, XMAS ? '#3f6f66' : '#2f6656', XMAS ? null : 'rgba(150,210,140,.18)');
      if (mark === 1) {
        // a waterfall far back, tumbling off a mossy cliff
        poly(c, [96, GY, 104, 70, 124, 52, 150, 48, 176, 54, 196, 72, 204, GY], '#3f6a5e');
        poly(c, [96, GY, 104, 70, 124, 52, 128, 60, 116, 90, 112, GY], 'rgba(255,255,255,.08)');
        for (let i = 0; i < 10; i++) { const x = 104 + r() * 90, y = 70 + r() * 80; line(c, [x - 6, y, x + 6, y + 1], 'rgba(20,40,35,.35)', 1); }
        poly(c, [104, 70, 124, 52, 150, 48, 176, 54, 196, 72, 180, 66, 150, 60, 122, 64], XMAS ? SNOW : '#6fa86a');
        box(c, 140, 50, 22, GY - 50, 4, 'rgba(225,250,255,.85)');
        line(c, [145, 52, 145, GY - 10], 'rgba(255,255,255,.7)', 1.2);
        line(c, [156, 52, 156, GY - 10], 'rgba(160,210,230,.6)', 1);
        scene.falls = { x: 140, w: 22, y0: 52, y1: GY - 8 };
        oval(c, 151, GY - 10, 30, 8, 'rgba(240,255,255,.55)');
      } else if (mark === 2) {
        // old standing stones, carved with glowing spirals
        [[128, 22, 9], [152, 30, 10], [178, 26, 9], [202, 20, 8]].forEach(([x, h, w]) => {
          box(c, x - w / 2, 150 - h, w, h + 8, 3, '#7d9a92');
          box(c, x - w / 2, 150 - h, w * 0.35, h + 8, [3, 0, 0, 3], 'rgba(255,255,255,.12)');
          oval(c, x, 150 - h + 1, w * 0.45, 1.6, '#7aa060');
          c.beginPath();
          c.arc(x, 150 - h * 0.6, w * 0.22, 0, Math.PI * 1.6);
          c.strokeStyle = 'rgba(160,255,220,.8)';
          c.lineWidth = 0.7;
          c.stroke();
          halo(c, x, 150 - h * 0.6, 7, 'rgba(160,255,220,.35)');
        });
      } else if (mark === 3) {
        // a ring of glowing toadstools, far off
        for (let i = 0; i < 7; i++) {
          const x = 120 + i * 13, y = 150 + Math.sin(i * 1.3) * 2;
          line(c, [x, y, x, y - 4], '#e8e0c8', 1.4);
          oval(c, x, y - 5, 3.6, 2.2, i % 2 ? '#ff8a7a' : '#ffb27a');
          halo(c, x, y - 5, 7, 'rgba(255,190,120,.3)');
        }
      }
      // sunbeams through the leaves
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 5; i++) {
        const x = 40 + r() * 260, w = 10 + r() * 14;
        poly(c, [x, -5, x + w, -5, x - 30, GY, x - 30 - w * 3, GY], 'rgba(200,230,140,.07)');
      }
      c.globalCompositeOperation = 'source-over';
      // undergrowth: ferns, bushes and toadstools, softened later
      for (let i = 0; i < 9; i++) fern(c, 8 + i * 37 + r() * 12, GY + 1, 1 + r() * 0.5, XMAS ? '#5f8a7a' : '#3f7a48', r() < 0.5 ? 1 : -1);
      for (let i = 0; i < 6; i++) bush(c, r, 30 + i * 54 + r() * 20, GY + 1, 14 + r() * 10, 8 + r() * 4, XMAS ? ['#4f7a6a', '#6f9a88'] : ['#2f6a40', '#4f8a50']);
      for (let i = 0; i < 4; i++) mushroom(c, 20 + i * 80 + r() * 30, GY + 0.5, 0.8 + r() * 0.4, ['#d24a4a', '#e88a3a', '#c86a9a'][i % 3], '#fff4e8');
      // near trunks with flared roots, moss and shelf fungus
      const trunks = mark === 0 ? [24, 120] : mark === 1 ? [30, 280] : [40, 250, 300];
      trunks.forEach((x) => {
        const w = 9 + r() * 6;
        poly(c, [x - w / 2, -5, x + w / 2, -5, x + w / 2 + 1, GY - 12, x + w / 2 + 9, GY + 1, x - w / 2 - 9, GY + 1, x - w / 2 - 1, GY - 12],
          lin(c, x - w / 2, 0, x + w / 2, 0, ['#4a382c', '#2a1f19', '#1a1310']));
        for (let i = 0; i < 5; i++) { const bx = x - w / 2 + 2 + r() * (w - 4); line(c, [bx, 10 + r() * 30, bx + (r() - 0.5) * 2, 70 + r() * 70], 'rgba(0,0,0,.28)', 0.7); }
        line(c, [x - w / 2 + 1, 0, x - w / 2 + 1.4, GY - 14], 'rgba(170,220,150,.25)', 1.2);
        for (let i = 0; i < 4; i++) oval(c, x - w / 2 + 1, 90 + i * 16 + r() * 6, 2.2, 3.4, 'rgba(110,160,70,.55)');
        const fy = 96 + r() * 20;
        [0, 5].forEach((d) => { c.beginPath(); c.ellipse(x + w / 2, fy + d, 4.2 - d * 0.3, 1.8, 0, -Math.PI * 0.5, Math.PI * 0.5); c.fillStyle = '#d8b070'; c.fill(); });
        if (XMAS) line(c, [x - w / 2 + 0.5, 20, x - w / 2 + 0.5, 150], 'rgba(244,248,255,.4)', 1);
        if (x === trunks[0]) {
          // a bare branch high up, well above where the hawks fly, with a cardinal on it
          line(c, [x + w / 2 - 1, 50, x + w / 2 + 9, 45, x + w / 2 + 16, 44], '#2a201a', 1.6);
          if (XMAS) line(c, [x + w / 2, 48.6, x + w / 2 + 15, 42.8], SNOW, 0.8);
          scene.birds.push({ x: x + w / 2 + 11, y: 44.6, dir: 1 });
        }
      });
      if (mark === 0) {
        // the hollow oak, someone's home: a lit door and a round window
        const x = 262, w = 36;
        poly(c, [x - w / 2, -5, x + w / 2, -5, x + w / 2 + 2, GY - 14, x + w / 2 + 12, GY + 1, x - w / 2 - 12, GY + 1, x - w / 2 - 2, GY - 14],
          lin(c, x - w / 2, 0, x + w / 2, 0, ['#5a4434', '#2e221b', '#1d1612']));
        for (let i = 0; i < 6; i++) { const bx = x - w / 2 + 3 + i * 6; line(c, [bx, 0, bx + 1, 90 + i * 6], 'rgba(0,0,0,.22)', 0.8); }
        halo(c, x, GY - 12, 26, 'rgba(255,190,90,.45)');
        box(c, x - 7, GY - 22, 14, 22, [7, 7, 0, 0], '#ffcf7a');
        box(c, x - 5, GY - 20, 10, 20, [5, 5, 0, 0], '#ffe6a6');
        halo(c, x + 2, GY - 58, 12, 'rgba(255,200,100,.45)');
        circle(c, x + 2, GY - 58, 5.8, '#3a2a20');
        circle(c, x + 2, GY - 58, 4.4, '#ffd77a');
        line(c, [x - 2.4, GY - 58, x + 6.4, GY - 58], '#3a2a20', 0.9);
        line(c, [x + 2, GY - 62.4, x + 2, GY - 53.6], '#3a2a20', 0.9);
        // a tiny mailbox and a sign
        box(c, x - 16, GY - 12, 1.4, 12, 0.5, '#4a3020');
        box(c, x - 19, GY - 16, 7.5, 4.6, 1.5, '#d24a4a');
        if (XMAS) stringLights(c, x - 13, GY - 24, x + 13, GY - 24, -9, 7);
      }
      // hanging vines and the canopy overhead, three ragged layers, darkest nearest; well above the hawks
      for (let i = 0; i < 7; i++) {
        const x = 10 + i * 46 + r() * 20, len = 22 + r() * 26;
        c.beginPath(); c.moveTo(x, 10); c.quadraticCurveTo(x + 4, 10 + len * 0.5, x - 1, 10 + len);
        c.strokeStyle = '#1d4a30'; c.lineWidth = 0.8; c.stroke();
        for (let k = 0.2; k < 1; k += 0.18) oval(c, x + Math.sin(k * 3) * 2, 10 + len * k, 1.5, 0.9, '#3f7a44', 0.6 * (k * 10 % 2 ? 1 : -1));
      }
      [['#1d4a3e', 30, 12], ['#15392f', 22, 10], ['#0d2a25', 14, 9]].forEach(([col, base, amp], layer) => {
        c.beginPath();
        c.moveTo(-12, -10);
        c.lineTo(-12, base);
        for (let x = -12; x <= W + 24; x += 12 + layer * 3) {
          const ny = base - r() * amp, tip = base + 3 + r() * amp * 0.6;
          c.quadraticCurveTo(x + 3, tip, x + 6, ny + 4);   // a hanging point of leaves
          c.quadraticCurveTo(x + 9, ny, x + 12 + layer * 3, ny + 2);
        }
        c.lineTo(W + 24, -10);
        c.closePath();
        c.fillStyle = col;
        c.fill();
        if (layer === 0) for (let i = 0; i < 30; i++) oval(c, r() * W, base - 4 - r() * 14, 2.4, 1.2, 'rgba(120,180,110,.3)', r() - 0.5);
      });
    },

    fields(c, r, n, total) {
      sky(c, XMAS ? ['#4f86bf', '#a9cbe6', '#f3f0de'] : ['#2a6fb8', '#6fb2e2', '#bfe2f2', '#f7ecc0']);
      halo(c, 60, 36, 80, 'rgba(255,245,200,.9)');
      circle(c, 60, 36, 11, '#fffbe2');
      // big summer clouds across the whole sky, so the upright view always has some
      puff(c, r, 150, 46, 1.1, '#ffffff', '#e4ebf6', '#a9bad8');
      puff(c, r, 262, 34, 0.8, '#ffffff', '#e4ebf6', '#a9bad8');
      puff(c, r, 24, 80, 0.6, '#ffffff', '#e4ebf6', '#b2c2dc');
      cloud(c, 210, 82, 0.6, 'rgba(255,255,255,.65)', 'rgba(170,190,220,.45)');
      // a few far-off birds
      for (let i = 0; i < 4; i++) { const x = 190 + i * 9 + r() * 6, y = 58 + r() * 8; line(c, [x - 2, y - 0.8, x, y, x + 2, y - 0.8], 'rgba(60,70,100,.55)', 0.45); }
      const far = ridge(c, r, 122, 28, 60, XMAS ? '#cbd8e6' : '#8fb0c8', 'rgba(255,255,255,.35)');
      const mark = n % 4;
      if (mark === 3) {
        // a great chalk acorn cut into the far down
        c.lineWidth = 1.4;
        c.strokeStyle = 'rgba(255,255,250,.85)';
        c.beginPath();
        c.ellipse(116, far(116) + 14, 7, 9, 0, 0, Math.PI);
        c.moveTo(108, far(116) + 14);
        c.lineTo(124, far(116) + 14);
        c.stroke();
        c.beginPath();
        c.ellipse(116, far(116) + 14, 9, 5, 0, Math.PI, TAU);
        c.stroke();
      }
      // the keep, nearer on every screen of the downs
      const ks = 0.3 + 0.55 * (total > 1 ? n / (total - 1) : 1), kx = 272;
      poly(c, [kx - 34 * ks, far(kx - 34 * ks) + 4, kx - 16 * ks, far(kx) - 2, kx + 16 * ks, far(kx) - 2, kx + 34 * ks, far(kx + 34 * ks) + 4], XMAS ? '#b6c4d6' : '#7c9cb6');
      keepSil(c, kx, far(kx), ks, XMAS ? '#8e9ab8' : '#6f86a8', 'rgba(255,225,150,.95)');
      // patchwork fields with hedgerows, little trees and sheep
      ridge(c, r, 142, 20, 46, XMAS ? '#e3eaee' : '#a3c165', 'rgba(255,255,220,.4)');
      c.save();
      c.clip();
      const patch = XMAS ? ['#eef3f6', '#dbe5e6', '#e6edf1', '#d3dfe0'] : ['#b5cd6c', '#93b257', '#d4c66a', '#a7bd5c', '#c2b45a'];
      for (let i = 0; i < 9; i++) {
        const x0 = -30 + i * 42, sl = 14 + (i % 3) * 6;
        poly(c, [x0, 96, x0 + 42, 96, x0 + 42 - sl, GY, x0 - sl, GY], patch[i % patch.length]);
        if (!XMAS) for (let k = 1; k < 6; k++) line(c, [x0 + k * 7, 96, x0 + k * 7 - sl, GY], 'rgba(60,80,20,.08)', 0.6);
      }
      for (let i = 0; i < 9; i++) {
        const x0 = -30 + i * 42, sl = 14 + (i % 3) * 6;
        line(c, [x0, 96, x0 - sl * 0.5, 96 + (GY - 96) * 0.5, x0 - sl, GY], XMAS ? '#8fa486' : '#5d7a35', 2.6);
        line(c, [x0 + 0.6, 96, x0 - sl * 0.5 + 0.6, 96 + (GY - 96) * 0.5], XMAS ? 'rgba(244,248,255,.7)' : 'rgba(150,190,90,.6)', 0.8);
        if (i % 2) { const tx = x0 - sl * 0.3, ty = 96 + (GY - 96) * 0.28; line(c, [tx, ty, tx, ty - 5], '#5a4a3a', 0.9); circle(c, tx, ty - 6.5, 3.4, XMAS ? '#9ab0a0' : '#4f7a35'); circle(c, tx - 1, ty - 7.4, 1.8, XMAS ? SNOW : '#6f9a45'); }
      }
      if (!XMAS) for (let i = 0; i < 7; i++) {
        const x = 20 + r() * 280, y = 128 + r() * 14;
        oval(c, x, y, 2.4, 1.6, '#fbf8ee');
        circle(c, x + 2.2, y - 0.4, 0.9, '#3a3436');
      }
      c.restore();
      if (mark === 0) {
        // a windmill; its sails turn live
        const mx = 232, my = 106;
        poly(c, [mx - 11, 148, mx - 6, my, mx + 6, my, mx + 11, 148], '#e3d5b0');
        poly(c, [mx + 2, 148, mx + 4, my, mx + 6, my, mx + 11, 148], 'rgba(120,100,70,.25)');
        line(c, [mx - 2, 116, mx + 2, 116], '#9a7f5a', 2);
        box(c, mx - 3, 138, 6, 10, [3, 3, 0, 0], '#7a5a3c');
        box(c, mx - 1.5, 124, 3, 4, 1, '#ffe7a8');
        poly(c, [mx - 8, my, mx, my - 10, mx + 8, my], XMAS ? SNOW : '#a4553c');
        scene.windmill = { x: mx, y: my - 4 };
      } else if (mark === 1) {
        // a lone oak on the hill and a cottage with its chimney going
        broadTree(c, r, 250, 142, 52, '#6a4e3a', XMAS ? ['#8aa58c', '#9db69e'] : ['#5f8f4a', '#77a35a', '#4f7c40']);
        box(c, 30, 130, 22, 12, 1, '#efe3c6');
        poly(c, [27, 131, 41, 120, 55, 131], XMAS ? SNOW : '#8f5a3a');
        box(c, 46, 118, 3, 6, 0.5, '#7a5a50');
        scene.smoke.push({ x: 47.5, y: 117, s: 0.5 });
        box(c, 38, 134, 4, 4, 0.5, '#ffd77a');
      } else if (mark === 2) {
        // the road winds up toward the keep
        c.beginPath();
        c.moveTo(150, GY);
        c.bezierCurveTo(190, 150, 160, 138, 230, 130);
        c.bezierCurveTo(250, 127, 255, 124, kx - 6, far(kx) + 2);
        c.strokeStyle = XMAS ? 'rgba(170,160,150,.6)' : 'rgba(240,225,170,.8)';
        c.lineWidth = 2.2;
        c.stroke();
      }
      // the near meadow: tall grass and wildflowers, below the hero's knees and softened
      ridge(c, r, 158, 12, 38, XMAS ? '#e7d79a' : '#c9b548', 'rgba(255,250,200,.4)');
      for (let i = 0; i < 220; i++) {
        const x = r() * W, y = 150 + r() * 18;
        line(c, [x, y, x + (r() - 0.3) * 3, y - 3 - r() * 4], r() < 0.5 ? '#e3cd62' : '#a99234', 0.8);
      }
      if (!XMAS) flowers(c, r, 0, W, 150, 164, 40, ['#e2483d', '#ffffff', '#f6d044', '#b678e0']);
    },

    cavern(c, r, n) {
      c.fillStyle = lin(c, 0, 0, 0, H, ['#100d26', '#272152', '#15112e']);
      c.fillRect(0, 0, W, H);
      // tiny glow-worms on the far roof
      for (let i = 0; i < 60; i++) {
        const x = r() * W, y = 8 + r() * 70;
        circle(c, x, y, 0.35 + r() * 0.35, r() < 0.5 ? 'rgba(170,240,255,.85)' : 'rgba(210,255,190,.7)');
        if (i % 5 === 0) halo(c, x, y, 3, 'rgba(150,230,255,.35)');
      }
      // great soft glows deep in the cave, then three walls of rock, each nearer one darker
      [[60, 70, '#3fd0ff'], [180, 50, '#ff7ae0'], [290, 80, '#7affc8']].forEach(([gx, gy, col], i) => halo(c, gx, gy, 70, XMAS ? ['rgba(255,110,130,.22)', 'rgba(120,255,160,.2)', 'rgba(255,220,110,.2)'][i] : col + '33'));
      ridge(c, r, 70, 30, 26, '#2a2460', 'rgba(170,160,255,.3)');
      for (let i = 0; i < 8; i++) { const x = r() * W; crystals(c, x, 78 + r() * 20, 0.35, GEMS[i % GEMS.length]); }
      const wall = ridge(c, r, 100, 36, 30, '#1f1a44', 'rgba(150,140,255,.32)');
      for (let i = 0; i < 18; i++) {
        const x = r() * W, y = wall(x) + 6 + r() * 30;
        line(c, [x - 6, y, x + 7, y + 1.5], 'rgba(0,0,0,.22)', 0.8);
        line(c, [x - 6, y - 0.8, x + 7, y + 0.7], 'rgba(150,140,255,.1)', 0.5);
      }
      const mark = n % 4;
      if (mark === 0) {
        // a still underground lake with the crystals' light on it
        box(c, -5, 120, W + 10, 14, 0, '#2a2f6a');
        for (let i = 0; i < 14; i++) line(c, [r() * W, 124 + r() * 8, r() * W, 124 + r() * 8], 'rgba(170,220,255,.18)', 0.6);
        halo(c, 200, 126, 60, 'rgba(120,200,255,.18)');
        crystals(c, 236, 121, 0.7, GEMS[0]);
        c.globalAlpha = 0.3; c.save(); c.translate(0, 242); c.scale(1, -1); crystals(c, 236, 121, 0.7, GEMS[0]); c.restore(); c.globalAlpha = 1;
      } else if (mark === 1) {
        // a big friendly cluster of crystals on a rocky knoll
        poly(c, [118, 140, 136, 112, 160, 104, 186, 110, 204, 140], '#2c2560');
        crystals(c, 160, 110, 1.5, GEMS[0]);
        crystals(c, 140, 116, 0.8, GEMS[GEMS.length - 1]);
        crystals(c, 182, 116, 0.7, GEMS[1 % GEMS.length]);
      } else if (mark === 2) {
        // an old round door in the rock, with lantern glow inside
        oval(c, 168, 96, 20, 24, '#332b66');
        oval(c, 168, 98, 14, 18, '#ffcf7a');
        halo(c, 168, 98, 30, 'rgba(255,190,100,.35)');
        line(c, [168, 80, 168, 116], '#8a6a3a', 0.8);
        circle(c, 172, 100, 1, '#8a6a3a');
        for (let i = 0; i < 4; i++) box(c, 150 + i * 10, 118 + (i % 2), 9, 3, 1, '#3d3576');
      } else {
        // a grove of glowing mushrooms on a far shelf of rock
        for (let i = 0; i < 6; i++) {
          const x = 110 + i * 18, y = wall(x) + 20;
          line(c, [x, y, x, y - 6], '#cfc6ee', 1.4);
          oval(c, x, y - 7, 5, 2.6, GEMS[i % GEMS.length].light);
          halo(c, x, y - 6, 10, GEMS[i % GEMS.length].glow);
        }
      }
      // columns where stalactite met stalagmite long ago
      [40 + r() * 30, 250 + r() * 40].forEach((x, i) => {
        const w = 12 + r() * 6;
        poly(c, [x - w, -5, x + w, -5, x + w * 0.45, 70, x + w * 0.5, 100, x + w, 152, x - w, 152, x - w * 0.5, 100, x - w * 0.45, 70], '#2a2358');
        poly(c, [x - w, -5, x - w * 0.4, -5, x - w * 0.15, 70, x - w * 0.2, 100, x - w * 0.5, 152, x - w, 152, x - w * 0.5, 100, x - w * 0.45, 70], 'rgba(160,150,255,.08)');
        for (let k = 0; k < 6; k++) line(c, [x - w * 0.4, 20 + k * 22, x + w * 0.3, 24 + k * 22], 'rgba(0,0,0,.18)', 0.8);
        crystals(c, x + w * 0.4, 76 + i * 10, 0.55, GEMS[i % GEMS.length]);
      });
      const floor = ridge(c, r, 150, 18, 22, '#2d2559', 'rgba(160,150,255,.2)');
      // glowing toadstools and gems near the path are kept faint, so nothing pointed reads as the floor spikes
      c.globalAlpha = 0.5;
      for (let i = 0; i < 5; i++) {
        const x = 20 + i * 70 + r() * 30;
        crystals(c, x, floor(x) + 2, 0.55 + r() * 0.3, GEMS[i % GEMS.length]);
      }
      c.globalAlpha = 1;
      for (let i = 0; i < 5; i++) {
        const x = 50 + i * 64 + r() * 20, y = floor(x) + 4;
        mushroom(c, x, y, 0.7, '#7a6ad0', 'rgba(200,240,255,.9)');
        halo(c, x, y - 4, 6, 'rgba(150,200,255,.3)');
      }
      // stalactites overhead, two depths
      for (let i = 0; i < 22; i++) {
        const x = i * 16 + r() * 10, h = 12 + r() * 30;
        poly(c, [x - 8 - r() * 5, -4, x, h, x + 8 + r() * 5, -4], i % 2 ? '#0d0a20' : '#171231');
        line(c, [x - 3, 2, x - 0.5, h - 4], 'rgba(150,140,255,.14)', 1);
        if (r() < 0.3) { circle(c, x, h + 2, 0.7, 'rgba(170,230,255,.8)'); scene.glints.push({ x, y: h + 2 }); }
      }
    },

    castle(c, r, n, total, hall) {
      c.fillStyle = lin(c, 0, 0, 0, H, ['#1d1830', '#453a58', '#2b2339']);
      c.fillRect(0, 0, W, H);
      // dressed stone: each block a little different, lit along its top edge
      for (let y = 0, row = 0; y < GY; y += 14, row++) {
        for (let x = (row % 2) * -14; x < W; x += 28) {
          const v = r();
          box(c, x + 1, y + 1, 26, 12, 2, `rgba(${170 + v * 50},150,200,${0.06 + v * 0.08})`);
          line(c, [x + 2.5, y + 1.8, x + 25, y + 1.8], 'rgba(255,240,255,.06)', 0.6);
          line(c, [x + 2.5, y + 12.4, x + 25, y + 12.4], 'rgba(0,0,0,.14)', 0.6);
          if (v < 0.12) oval(c, x + 6 + v * 100, y + 8, 3, 1.2, 'rgba(120,160,110,.18)');
        }
      }
      // panelled wainscot behind the play line, quiet and warm
      box(c, -2, GY - 36, W + 4, 36, 0, '#3e2c34');
      for (let x = 4; x < W; x += 30) { box(c, x, GY - 32, 24, 28, 2, '#46323a'); line(c, [x + 1, GY - 31, x + 23, GY - 31], 'rgba(255,220,200,.08)', 0.6); }
      box(c, -2, GY - 38, W + 4, 3, 1, '#5a4048');
      const pillars = hall ? [110, 220] : [100, 220];
      pillars.forEach((x) => {
        c.fillStyle = lin(c, x - 8, 0, x + 8, 0, ['#6a5c80', '#4c4062', '#352b47']);
        c.fillRect(x - 8, 0, 16, GY);
        box(c, x - 11, 6, 22, 5, 1.5, '#6a5c80');
        box(c, x - 11, GY - 8, 22, 8, 1.5, '#5a4d70');
        line(c, [x - 4, 12, x - 4, GY - 8], 'rgba(255,255,255,.08)', 1.5);
        line(c, [x + 3, 12, x + 3, GY - 8], 'rgba(0,0,0,.12)', 1);
      });
      // the torches' warm pools of light are painted once here; only their flames move. Iron brackets under them.
      c.globalCompositeOperation = 'lighter';
      [22, 190, 306].forEach((x) => halo(c, x, 104, 38, 'rgba(255,140,50,.26)'));
      c.globalCompositeOperation = 'source-over';
      [22, 190, 306].forEach((x) => {
        box(c, x - 3.5, 117, 7, 2, 0.8, '#2a2030');
        line(c, [x, 119, x - 2, 124, x - 4, 125], '#2a2030', 1);
        box(c, x - 2.5, 104.5, 5, 2, 0.6, '#3a2e40');
      });
      const windows = hall ? [50, 170, 270] : [40, 280];
      windows.forEach((x) => {
        c.beginPath();
        c.moveTo(x - 15, 96);
        c.lineTo(x - 15, 52);
        c.arc(x, 52, 15, Math.PI, TAU);
        c.lineTo(x + 15, 96);
        c.closePath();
        c.fillStyle = lin(c, 0, 36, 0, 96, ['#0c1440', '#2b4a8c', '#6a7ab0']);
        c.fill();
        c.save();
        c.clip();
        circle(c, x + 4, 52, 6, '#eef2ff');
        circle(c, x + 7, 50, 5, '#14204e');
        for (let i = 0; i < 7; i++) circle(c, x - 11 + r() * 22, 46 + r() * 30, 0.6, '#cfd8ff');
        // moonlit hills and a far forest outside
        poly(c, [x - 16, 96, x - 16, 84, x - 6, 78, x + 4, 82, x + 16, 76, x + 16, 96], '#3a4a7c');
        for (let i = 0; i < 6; i++) poly(c, [x - 14 + i * 6, 92, x - 11 + i * 6, 84 - (i % 2) * 2, x - 8 + i * 6, 92], '#22305a');
        if (XMAS) for (let i = 0; i < 9; i++) circle(c, x - 12 + r() * 24, 40 + r() * 54, 0.7, '#ffffff');
        c.restore();
        c.strokeStyle = '#6d5f86';
        c.lineWidth = 3;
        c.stroke();
        line(c, [x, 38, x, 96], '#6d5f86', 1.5);
        line(c, [x - 15, 70, x + 15, 70], '#6d5f86', 1.2);
        box(c, x - 18, 95, 36, 3.5, 1, '#6d5f86');
        // curtains tied back
        poly(c, [x - 19, 34, x - 9, 34, x - 13, 70, x - 11, 98, x - 19, 98], '#8e2b3e');
        poly(c, [x + 19, 34, x + 9, 34, x + 13, 70, x + 11, 98, x + 19, 98], '#8e2b3e');
        line(c, [x - 17, 36, x - 16, 96], 'rgba(0,0,0,.2)', 1);
        line(c, [x + 17, 36, x + 16, 96], 'rgba(0,0,0,.2)', 1);
        line(c, [x - 17, 70, x - 12, 70], '#f6c86a', 1.4);
        line(c, [x + 17, 70, x + 12, 70], '#f6c86a', 1.4);
        line(c, [x - 21, 34, x + 21, 34], '#c9a24a', 1.6);
        c.globalCompositeOperation = 'lighter';
        poly(c, [x - 13, 96, x + 13, 96, x - 10, GY, x - 62, GY], 'rgba(90,120,210,.07)');
        c.globalCompositeOperation = 'source-over';
      });
      pillars.forEach((x) => {
        poly(c, [x - 9, 14, x + 9, 14, x + 9, 58, x, 51, x - 9, 58], '#7c2745');
        poly(c, [x + 3, 14, x + 9, 14, x + 9, 58, x + 3, 53], 'rgba(0,0,0,.18)');
        line(c, [x - 9, 15, x + 9, 15], '#f6c86a', 1);
        line(c, [x - 9, 56.5, x, 49.5, x + 9, 56.5], '#f6c86a', 0.6);
        // the King's crest: a little squirrel on the banner
        squirrel(c, x - 1.6, 40, 0, 0.34);
        if (XMAS) {
          c.beginPath();
          c.arc(x, 74, 6.5, 0, TAU);
          c.strokeStyle = '#2f7a3c';
          c.lineWidth = 3.2;
          c.stroke();
          for (let i = 0; i < 8; i++) circle(c, x + Math.cos(i * 0.8) * 6.5, 74 + Math.sin(i * 0.8) * 6.5, 0.8, i % 2 ? '#e2333f' : '#4fa65a');
          poly(c, [x, 80, x - 3, 83.5, x + 3, 83.5], '#d8343f');
        }
      });
      if (!hall) {
        // a tapestry of the Squirrel King, very pleased with himself
        const x = 160;
        line(c, [x - 26, 24, x + 26, 24], '#c9a24a', 1.6);
        box(c, x - 22, 25, 44, 64, 1, '#3f5a8a');
        box(c, x - 19, 28, 38, 58, 1, '#5274a8');
        for (let i = 0; i < 5; i++) circle(c, x - 14 + i * 7, 31, 0.9, '#f6c86a');
        for (let i = 0; i < 9; i++) line(c, [x - 20 + i * 5, 89, x - 20 + i * 5, 93], '#f6c86a', 1);
        squirrel(c, x - 4, 72, 0, 0.88);
      } else {
        // the throne room: the King's hoard of acorns heaped by the cage, every one polished
        const rows = [[9, 0], [7, 1], [5, 2], [3, 3], [1, 4]];
        rows.forEach(([count, row]) => {
          for (let i = 0; i < count; i++) {
            const ax = 278 - (count - 1) * 3.6 + i * 7.2, ay = GY - 3.4 - row * 5.6;
            oval(c, ax, ay, 3, 3.3, '#d0924e');
            oval(c, ax - 0.9, ay - 0.6, 1, 1.4, 'rgba(255,230,180,.5)');
            c.beginPath(); c.ellipse(ax, ay - 2.1, 3.4, 2.2, 0, Math.PI, TAU); c.closePath(); c.fillStyle = '#7a4a22'; c.fill();
            line(c, [ax, ay - 4.2, ax + 0.6, ay - 5.4], '#5a3416', 0.7);
          }
        });
        halo(c, 278, GY - 14, 30, 'rgba(255,210,120,.18)');
      }
      if (XMAS) {
        // garland swags with lights, high on the wall
        for (let x = 0; x < W; x += 54) {
          const pts = [];
          for (let k = 0; k <= 12; k++) pts.push(x + k * 4.5, 26 + Math.sin(k / 12 * Math.PI) * 9);
          line(c, pts, '#24522c', 3.6);
          for (let k = 0; k <= 12; k += 2) circle(c, pts[k * 2], pts[k * 2 + 1] - 0.6, 1.2, '#3c8a48');
          poly(c, [x, 26, x - 3, 22, x - 3, 30], '#d8343f');
          poly(c, [x, 26, x + 3, 22, x + 3, 30], '#d8343f');
          stringLights(c, x + 3, 27.5, x + 51, 27.5, 9, 5);
        }
      }
    }
  };

  /* ground, pits and ledges: [grass lip, soil top, soil deep, lip light] */
  const GROUND = {
    village: ['#7a9a4a', '#6d4a33', '#3d281e', '#a8c86a'],
    woods: ['#4f8a46', '#4a3528', '#241a15', '#7ab860'],
    fields: ['#c6b03e', '#8a6236', '#4a3320', '#eedc70'],
    cavern: ['#6a5fa8', '#342d5e', '#17132e', '#9a90dc'],
    castle: ['#8d81a6', '#4b4162', '#241e34', '#b8aed0']
  };

  function paintSolid(c, r, land, s, pits) {
    const col = GROUND[land];
    const k = s.kind;
    if (k === 'ground' || k === 'ledge') {
      const bot = H + 4;
      c.save();
      c.beginPath();
      c.rect(s.x, s.y, s.w, bot - s.y);
      c.clip();
      c.fillStyle = lin(c, 0, s.y, 0, H, [col[1], col[2]]);
      c.fillRect(s.x, s.y, s.w, bot - s.y);
      if (land === 'castle') {
        // flagstones
        for (let y = s.y + 4, row = 0; y < bot; y += 9, row++) {
          for (let x = s.x - (row % 2) * 13; x < s.x + s.w; x += 26) {
            box(c, x + 0.8, y + 0.8, 24.4, 7.4, 1.5, row % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.1)');
            line(c, [x + 2, y + 1.6, x + 22, y + 1.6], 'rgba(255,255,255,.09)', 0.6);
            line(c, [x + 2, y + 7.6, x + 22, y + 7.6], 'rgba(0,0,0,.14)', 0.6);
          }
        }
        // a red carpet runner along the top of the floor
        if (k === 'ground') { box(c, s.x - 2, s.y + 3.6, s.w + 4, 4.2, 0, '#8e2b3e'); line(c, [s.x, s.y + 4.4, s.x + s.w, s.y + 4.4], '#f6c86a', 0.5); line(c, [s.x, s.y + 7, s.x + s.w, s.y + 7], '#f6c86a', 0.5); }
      } else {
        // soft layers of earth
        for (let i = 0; i < 3; i++) {
          const y0 = s.y + 9 + i * 7 + r() * 2;
          c.beginPath();
          c.moveTo(s.x - 2, y0);
          for (let x = s.x; x <= s.x + s.w + 8; x += 8) c.lineTo(x, y0 + Math.sin(x * 0.07 + i * 2) * 1.6);
          c.lineTo(s.x + s.w + 8, bot);
          c.lineTo(s.x - 2, bot);
          c.closePath();
          c.fillStyle = i % 2 ? 'rgba(255,235,210,.05)' : 'rgba(0,0,0,.11)';
          c.fill();
        }
        if (land === 'fields') {
          // the downs are chalk underneath, with flints
          c.beginPath();
          c.moveTo(s.x - 2, s.y + 14);
          for (let x = s.x; x <= s.x + s.w + 8; x += 8) c.lineTo(x, s.y + 14 + Math.sin(x * 0.05) * 1.5);
          for (let x = s.x + s.w + 8; x >= s.x - 2; x -= 8) c.lineTo(x, s.y + 20 + Math.sin(x * 0.06 + 1) * 1.5);
          c.closePath();
          c.fillStyle = 'rgba(240,228,190,.45)';
          c.fill();
          for (let i = 0; i < s.w / 22; i++) oval(c, s.x + r() * s.w, s.y + 15 + r() * 4, 1.6, 1, 'rgba(50,40,45,.6)');
        }
        if (land === 'cavern') {
          for (let i = 0; i < s.w / 50; i++) {
            const x = s.x + r() * s.w, y = s.y + 10 + r() * 16, g = GEMS[i % GEMS.length];
            poly(c, [x - 1.5, y + 1, x, y - 3, x + 1.5, y + 1], g.light);
          }
        }
        if (land === 'village' || land === 'woods') {
          // roots reaching down from the grass
          c.strokeStyle = 'rgba(40,22,12,.4)';
          c.lineCap = 'round';
          for (let i = 0; i < s.w / 34; i++) {
            const x = s.x + 4 + r() * (s.w - 8), len = 7 + r() * 8, bend = (r() - 0.5) * 6;
            c.lineWidth = 0.9;
            c.beginPath();
            c.moveTo(x, s.y + 3);
            c.quadraticCurveTo(x + bend, s.y + 3 + len * 0.5, x - bend * 0.4, s.y + 3 + len);
            c.moveTo(x + bend * 0.45, s.y + 3 + len * 0.45);
            c.quadraticCurveTo(x + bend + 2, s.y + 4 + len * 0.6, x + bend * 1.2 + 3, s.y + 4 + len * 0.8);
            c.stroke();
          }
        }
      }
      // pebbles, lit from above
      for (let i = 0; i < s.w * 0.06; i++) {
        const x = s.x + 3 + r() * (s.w - 6), y = s.y + 8 + r() * (H - s.y - 9), rx = 1.4 + r() * 2.2, ry = 0.9 + r() * 1.3;
        oval(c, x, y + 0.5, rx, ry, 'rgba(0,0,0,.16)');
        oval(c, x, y, rx, ry, land === 'cavern' ? 'rgba(150,140,230,.22)' : 'rgba(255,240,220,.12)');
      }
      // the faces of a cliff over a pit: stacked rock, darker as they go down
      (pits || []).forEach((p) => {
        const edge = Math.abs(p.x - (s.x + s.w)) < 0.5 ? s.x + s.w : Math.abs(p.x + p.w - s.x) < 0.5 ? s.x : null;
        if (edge === null || s.y !== GY) return;
        const dir = edge === s.x ? 1 : -1;
        for (let y = s.y + 5, i = 0; y < bot; y += 5.5, i++) {
          const w = 3 + r() * 3;
          box(c, edge + (dir > 0 ? 0 : -w), y, w, 5, 1.4, land === 'castle' ? 'rgba(0,0,0,.2)' : 'rgba(0,0,0,' + (0.12 + i * 0.03).toFixed(2) + ')');
          line(c, [edge + (dir > 0 ? 0.6 : -w + 0.6), y + 0.6, edge + (dir > 0 ? w - 0.6 : -0.6), y + 0.6], 'rgba(255,240,220,.12)', 0.5);
        }
      });
      c.restore();
      if (land === 'castle') {
        box(c, s.x - 1, s.y - 1, s.w + 2, 4.5, 1, col[0]);
        line(c, [s.x + 1, s.y, s.x + s.w - 1, s.y], 'rgba(255,255,255,.3)', 0.6);
      } else {
        box(c, s.x - 1, s.y - 1, s.w + 2, 4.5, 2, col[0]);
        for (let x = s.x + 2; x < s.x + s.w - 1; x += 4.5) oval(c, x, s.y + 3.2, 2.2, 1 + ((x * 7) % 3) * 0.35, col[0]);
        line(c, [s.x + 0.5, s.y - 0.2, s.x + s.w - 0.5, s.y - 0.2], col[3], 0.7);
        if (land !== 'cavern' && land !== 'fields') {
          for (let i = 0; i < s.w / 40; i++) circle(c, s.x + 5 + r() * (s.w - 10), s.y, 1.3, ['#ffe27a', '#ffffff', '#ff9bb8'][i % 3]);
        }
        // a lip of grass hangs over a cliff edge
        (pits || []).forEach((p) => {
          if (s.y !== GY) return;
          if (Math.abs(p.x - (s.x + s.w)) < 0.5) poly(c, [s.x + s.w - 3, s.y + 2, s.x + s.w + 1.6, s.y + 1.5, s.x + s.w + 0.6, s.y + 4.5, s.x + s.w - 0.6, s.y + 3.4, s.x + s.w - 1.6, s.y + 6], col[0]);
          if (Math.abs(p.x + p.w - s.x) < 0.5) poly(c, [s.x + 3, s.y + 2, s.x - 1.6, s.y + 1.5, s.x - 0.6, s.y + 4.5, s.x + 0.6, s.y + 3.4, s.x + 1.6, s.y + 6], col[0]);
        });
      }
      if (XMAS && OUTDOOR[land]) {
        // a blanket of snow along the top
        box(c, s.x - 1.2, s.y - 1.8, s.w + 2.4, 3.2, 1.6, SNOW);
        for (let x = s.x + 2; x < s.x + s.w - 1; x += 5) oval(c, x + r() * 2, s.y + 1.6, 2.2 + r() * 1.6, 1.3 + r() * 1.1, SNOW);
        line(c, [s.x + 1, s.y - 1, s.x + s.w - 1, s.y - 1], '#ffffff', 0.6);
      }
      c.fillStyle = 'rgba(0,0,0,.25)';
      c.fillRect(s.x, s.y + 4, 1.5, H);
      c.fillRect(s.x + s.w - 1.5, s.y + 4, 1.5, H);
    } else if (k === 'shelf') {
      // a wall shelf on carved brackets, with a lip of brass along the front
      box(c, s.x, s.y, s.w, 5, 1.5, lin(c, 0, s.y, 0, s.y + 5, ['#c48c58', '#6e4527']));
      line(c, [s.x + 1.5, s.y + 1, s.x + s.w - 1.5, s.y + 1], 'rgba(255,230,180,.5)', 0.7);
      line(c, [s.x + 1, s.y + 4.4, s.x + s.w - 1, s.y + 4.4], '#c9a24a', 0.6);
      [s.x + 6, s.x + s.w - 6].forEach((x) => {
        c.beginPath(); c.moveTo(x - 2.4, s.y + 5); c.lineTo(x + 2.4, s.y + 5); c.quadraticCurveTo(x + 1, s.y + 7, x - 2, s.y + 14); c.quadraticCurveTo(x - 1.2, s.y + 9, x - 2.4, s.y + 5);
        c.fillStyle = '#54341f'; c.fill();
      });
      for (let i = 0; i < 2; i++) {
        const x = s.x + 11 + r() * (s.w - 24);
        c.globalAlpha = 0.45;       // bottles hang under the shelf line so they never read as obstacles
        box(c, x, s.y + 6, 4, 7, 1.5, ['#6fd6b0', '#d77ac8', '#e8c25a'][Math.floor(r() * 3)]);
        c.globalAlpha = 1;
      }
    } else {                        // table, bench, stool
      const top = k === 'table' ? '#b07444' : '#93603a';
      if (k === 'table') {
        // a cloth over the table, with a scalloped hem
        box(c, s.x - 1, s.y, s.w + 2, 5, 2, top);
        poly(c, [s.x + 1, s.y + 4, s.x + s.w - 1, s.y + 4, s.x + s.w - 3, s.y + 9, s.x + 3, s.y + 9], '#e9e0cc');
        for (let x = s.x + 3; x < s.x + s.w - 3; x += 4) circle(c, x + 2, s.y + 9, 2, '#e9e0cc');
        line(c, [s.x + 3, s.y + 6, s.x + s.w - 3, s.y + 6], '#c8485a', 0.7);
      } else box(c, s.x, s.y, s.w, 5, 2, top);
      line(c, [s.x + 3, s.y + 1.5, s.x + s.w - 3, s.y + 1.5], 'rgba(255,230,180,.45)', 1);
      line(c, [s.x + 3, s.y + 3.8, s.x + s.w - 3, s.y + 3.8], 'rgba(60,30,10,.3)', 0.5);
      [s.x + 4, s.x + s.w - 7].forEach((x) => {
        box(c, x, s.y + 5, 3, GY - s.y - 5, 1, '#5b3822');
        line(c, [x + 0.8, s.y + 6, x + 0.8, GY - 1], 'rgba(255,220,170,.25)', 0.6);
        box(c, x - 0.6, GY - 2.2, 4.2, 2.2, 0.8, '#4a2d1b');
      });
      box(c, s.x + 4, s.y + (GY - s.y) * 0.6, s.w - 8, 2, 1, '#4a2d1b');
    }
  }

  function paintHazard(c, r, land, z) {
    const x = z.x, w = z.w, h = z.h, cx = x + w / 2;
    oval(c, cx, GY + 1, w * 0.65, 2.4, 'rgba(0,0,0,.28)');
    if (z.kind === 'fence') {
      // two pointed posts with grain and nails, two rails
      [GY - h + 5, GY - 5.5].forEach((y) => {
        box(c, x - 1.5, y, w + 3, 2.8, 1, '#a8774a');
        line(c, [x - 1, y + 0.7, x + w + 1, y + 0.7], 'rgba(255,225,170,.5)', 0.5);
      });
      [x, x + w - 2.8].forEach((px) => {
        poly(c, [px, GY + 2, px, GY - h + 2.2, px + 1.4, GY - h, px + 2.8, GY - h + 2.2, px + 2.8, GY + 2], '#d4a46a');
        poly(c, [px + 1.6, GY + 2, px + 1.6, GY - h + 1, px + 2.8, GY - h + 2.2, px + 2.8, GY + 2], '#a8774a');
        line(c, [px + 0.6, GY - h + 3, px + 0.6, GY], '#f0d4a4', 0.55);
        [GY - h + 6.4, GY - 4.1].forEach((y) => circle(c, px + 1.4, y, 0.4, '#4a3426'));
      });
      if (XMAS) [x, x + w - 2.8].forEach((px) => oval(c, px + 1.4, GY - h + 1.4, 2, 1.1, SNOW));
      if (land !== 'castle') [x - 1, x + w + 1].forEach((gx) => line(c, [gx - 1, GY + 1, gx - 1.6, GY - 2.4, gx, GY + 1, gx + 0.6, GY - 3, gx + 1, GY + 1], '#5f8a3a', 0.6));
    } else if (z.kind === 'mound') {
      // a molehill: a lumpy heap of fresh earth with clods and pebbles
      c.beginPath();
      c.moveTo(x - 1, GY + 1);
      c.bezierCurveTo(x + 0.5, GY - h * 0.5, x + 2, GY - h - 0.5, cx, GY - h);
      c.bezierCurveTo(x + w - 2, GY - h - 0.5, x + w - 0.5, GY - h * 0.5, x + w + 1, GY + 1);
      c.closePath();
      c.fillStyle = lin(c, 0, GY - h, 0, GY, ['#b77c48', '#6a432a']);
      c.fill();
      c.save();
      c.clip();
      c.beginPath(); c.ellipse(x + w * 0.85, GY - h * 0.35, w * 0.4, h * 0.9, 0, 0, TAU); c.fillStyle = 'rgba(40,20,10,.25)'; c.fill();
      c.restore();
      for (let i = 0; i < 7; i++) {
        const ox = cx + (r() - 0.5) * w * 0.7, oy = GY - 2 - r() * h * 0.75;
        oval(c, ox, oy + 0.4, 1.6, 1.1, 'rgba(40,20,10,.4)');
        oval(c, ox, oy, 1.5, 1, '#c99062');
      }
      for (let i = 0; i < 4; i++) circle(c, cx + (r() - 0.5) * w * 0.7, GY - 2 - r() * h * 0.6, 0.6, '#d8d0c0');
      line(c, [cx, GY - h + 0.4, cx - 0.6, GY - h - 2.4], '#5f8a3a', 0.6);
      oval(c, cx - 1.4, GY - h - 2.4, 1.2, 0.6, '#7aac4a', -0.4);
      oval(c, cx + 0.6, GY - h - 2.2, 1.1, 0.55, '#7aac4a', 0.4);
      if (XMAS) { c.beginPath(); c.ellipse(cx, GY - h + 1.6, w * 0.34, 2.2, 0, Math.PI, TAU); c.fillStyle = SNOW; c.fill(); }
    } else if (z.kind === 'bramble') {
      // a dark tangle of thorny canes, with leaves, pale thorns and red berries: plainly prickly on any ground
      for (let i = 0; i < w / 3; i++) {
        const bx = x + 2 + r() * (w - 4);
        const tx = bx + (r() - 0.5) * 10, ty = GY - h * (0.6 + r() * 0.45);
        c.beginPath(); c.moveTo(bx, GY + 1); c.quadraticCurveTo(bx + (r() - 0.5) * 6, ty - 2, tx, ty); c.quadraticCurveTo(tx + (r() - 0.5) * 8, ty + 2, bx + (r() - 0.5) * 12, GY - h * 0.3);
        c.strokeStyle = i % 2 ? '#3e1a30' : '#5a2442'; c.lineWidth = 1.9; c.lineCap = 'round'; c.stroke();
      }
      for (let i = 0; i < w / 5; i++) oval(c, x + 2 + r() * (w - 4), GY - 2 - r() * (h - 3), 2, 1.1, i % 2 ? '#2f5a2a' : '#3f7a34', r() * 3);
      for (let i = 0; i < w / 1.8; i++) {
        const bx = x + 1.5 + r() * (w - 3), by = GY - 1 - r() * (h - 1), a = r() * TAU;
        poly(c, [bx - Math.sin(a) * 1.1, by + Math.cos(a) * 1.1, bx + Math.cos(a) * 3, by + Math.sin(a) * 3, bx + Math.sin(a) * 1.1, by - Math.cos(a) * 1.1], '#fff0dc');
      }
      for (let i = 0; i < w / 6; i++) {
        const bx = x + 3 + r() * (w - 6), by = GY - 2 - r() * (h - 4);
        circle(c, bx, by, 1.35, '#d0203a');
        circle(c, bx - 0.4, by - 0.45, 0.45, '#ffb0b8');
      }
      if (XMAS) for (let i = 0; i < w / 6; i++) oval(c, x + 2 + r() * (w - 4), GY - h * (0.7 + r() * 0.3), 1.8, 0.8, SNOW);
    } else if (z.kind === 'spikes') {
      // three sharp, icy crystal shards
      [[-0.5, 0.6], [w * 0.55, 0.7], [w * 0.1, 1]].forEach(([dx, s]) => {
        const bx = x + dx, bw = w * 0.62;
        poly(c, [bx, GY + 1, bx + bw / 2, GY - h * s, bx + bw, GY + 1], lin(c, bx, 0, bx + bw, 0, ['#ffffff', '#c6bdff', '#6a5cb8']));
        poly(c, [bx + bw / 2, GY - h * s, bx + bw, GY + 1, bx + bw * 0.62, GY + 1], 'rgba(60,40,140,.35)');
        line(c, [bx + bw * 0.38, GY - 1, bx + bw / 2 - 0.3, GY - h * s + 3], 'rgba(255,255,255,.9)', 0.6);
      });
      circle(c, x + w * 0.41, GY - h + 1.5, 0.7, '#ffffff');
    } else if (z.kind === 'candles') {
      // a brass tray with three wax candles, drips running down
      box(c, x - 1, GY - 3.2, w + 2, 3.2, 1.2, '#c9a03c');
      line(c, [x, GY - 2.6, x + w, GY - 2.6], 'rgba(255,240,180,.6)', 0.5);
      for (let i = 0; i < 3; i++) {
        const px = x + 2 + i * (w - 4) / 2, top = GY - (i === 1 ? h - 5 : h - 8);
        box(c, px - 1.5, top, 3, GY - 3 - top, 1, '#f6ecd6');
        line(c, [px - 0.6, top + 1, px - 0.6, GY - 4], 'rgba(255,255,255,.8)', 0.5);
        line(c, [px + 1, top + 0.5, px + 1.1, top + 3 + i], '#efe0c0', 0.8);
        line(c, [px, top, px, top - 1.6], '#3a2a22', 0.45);
      }
    } else if (z.kind === 'skull') {
      // a prickly thistle in a pot: plainly not for stepping on
      c.beginPath(); c.moveTo(cx - 4.8, GY - 6.5); c.lineTo(cx + 4.8, GY - 6.5); c.lineTo(cx + 3.8, GY); c.lineTo(cx - 3.8, GY); c.closePath();
      c.fillStyle = '#c4643c'; c.fill();
      box(c, cx - 5.8, GY - 8, 11.6, 2.6, 1, '#de7e4c');
      line(c, [cx - 3.4, GY - 5.5, cx - 2.8, GY - 1], 'rgba(255,220,190,.4)', 0.6);
      [[-1, -3.2, -9.6], [1, 3.4, -9.2]].forEach(([d, lx, ly]) => {
        poly(c, [cx + d * 0.5, GY - 8, cx + lx, GY + ly + 1, cx + lx + d * 1.8, GY + ly - 0.2, cx + lx + d * 0.6, GY + ly + 1.8, cx + d * 1.4, GY - 8], '#5f8a3a');
      });
      line(c, [cx, GY - 8, cx, GY - 11], '#5f8a3a', 1.2);
      oval(c, cx, GY - 10.4, 3.4, 2.5, '#7aa548');
      for (let i = 0; i < 6; i++) line(c, [cx - 2.6 + i, GY - 11.6, cx - 2.2 + i, GY - 9.2], '#4f7a2a', 0.35);
      for (let i = 0; i < 9; i++) {
        const a = Math.PI + 0.15 + i * 0.36;
        line(c, [cx + Math.cos(a) * 2, GY - 12 + Math.sin(a) * 1.5, cx + Math.cos(a) * 4.8, GY - 12 + Math.sin(a) * 2.9], '#b678e0', 1);
      }
      oval(c, cx, GY - 12, 2.5, 1.6, '#d29af6');
    }
  }

  function paintScreen(canvas, scale, route, idx, solids) {
    const c = canvas.getContext('2d');
    const { land, screen } = route[idx];
    const r = rng(idx * 977 + 31 + land.id.length * 57);
    let n = 0, total = 0;
    route.forEach((e, i) => { if (e.land === land) { total++; if (i < idx) n++; } });
    scene = { lights: [], smoke: [], windmill: null, falls: null, birds: [], glints: [] };
    c.setTransform(scale, 0, 0, scale, 0, 0);
    BACKDROP[land.id](c, r, n, total, !!screen.goal);
    if (screen.sign) {
      // the signpost stands back in the scenery, softer than the fence ahead, so it never reads as a hurdle
      inked(c, scale, 132, GY - 32, 44, 34, (k) => {
        box(k, 150, GY - 17, 2.5, 17, 1, '#6b4428');
        poly(k, [138, GY - 25, 162, GY - 25, 169, GY - 20, 162, GY - 15, 138, GY - 15], '#c49258');
        line(k, [139, GY - 23.6, 162, GY - 23.6], 'rgba(255,235,200,.4)', 0.6);
        if (XMAS) box(k, 137.5, GY - 26.6, 25, 2.4, 1.2, SNOW);
        k.fillStyle = '#43291a';
        k.font = 'bold 6px Georgia, serif';
        k.textAlign = 'center';
        k.fillText('KEEP', 151, GY - 17.7);
      }, { width: 0.4, shade: 0.5, ink: 'rgba(36,20,42,.5)' });
    }
    soften(c, r, land.id);
    screen.pits.forEach((p) => paintPit(c, r, land.id, p));
    solids.forEach((s) => {
      // the outline box stops at the picture edge so long ground pieces stay cheap
      const x0 = Math.max(-4, s.x), x1 = Math.min(W + 4, s.x + s.w);
      inked(c, scale, x0 - 3, s.y - 6, x1 - x0 + 6, (s.thin ? 22 : H + 4 - s.y) + 6, (k) => paintSolid(k, r, land.id, s, screen.pits), { width: 0.75, shade: 0.35 });
    });
    // hazards: the same ink line as everything else, so they stand clear of the scenery
    screen.haz.forEach((z) => inked(c, scale, z.x - 8, GY - z.h - 6, z.w + 16, z.h + 12, (k) => paintHazard(k, r, land.id, z), { width: 0.75 }));
    finish(c, scale, land.id);
  }

  /* a gap in the ground: rock walls falling away into the dark; a stream's banks are wet stone */
  function paintPit(c, r, land, p) {
    c.fillStyle = lin(c, 0, GY, 0, H, ['rgba(10,6,20,.75)', '#05030a']);
    c.fillRect(p.x, GY, p.w, H - GY);
    const rock = land === 'cavern' ? '#231d48' : land === 'castle' ? '#2a2236' : '#2e2018';
    for (let y = GY + 2, i = 0; y < H; y += 6, i++) {
      const a = (0.5 - i * 0.08).toFixed(2);
      c.globalAlpha = Math.max(0.1, +a);
      box(c, p.x - 1, y, 4 + r() * 4, 5, 1.5, rock);
      box(c, p.x + p.w - 7 + r() * 3, y, 8, 5, 1.5, rock);
    }
    c.globalAlpha = 1;
    if (p.kind === 'stream') {
      for (let i = 0; i < 5; i++) {
        oval(c, p.x + 3 + r() * 3, GY + 9 + i * 1.2, 2.6, 1.4, '#6a7a88');
        oval(c, p.x + p.w - 4 - r() * 3, GY + 9 + i * 1.2, 2.6, 1.4, '#5a6a78');
      }
    }
  }

  /* the moving parts of the backdrop: windmill sails, chimney smoke, falling water, twinkling lights */
  function live(c, t) {
    const m = scene.windmill;
    if (m) {
      for (let i = 0; i < 4; i++) {
        const a = t * 0.8 + i * Math.PI / 2;
        line(c, [m.x, m.y, m.x + Math.cos(a) * 24, m.y + Math.sin(a) * 24], '#7a5a3c', 1.4);
        line(c, [m.x + Math.cos(a + 0.12) * 9, m.y + Math.sin(a + 0.12) * 9, m.x + Math.cos(a + 0.12) * 23, m.y + Math.sin(a + 0.12) * 23], '#efe4c6', 3.5);
      }
      circle(c, m.x, m.y, 1.6, '#5a3d28');
    }
    for (const s of scene.smoke) {
      for (let i = 0; i < 4; i++) {
        const k = (t * 0.22 + i / 4) % 1;
        c.globalAlpha = (1 - k) * 0.4;
        circle(c, s.x + Math.sin(k * 5 + i) * 2 * s.s - k * 8 * s.s, s.y - k * 24 * s.s, (1.4 + k * 3.4) * s.s, '#f2ece6');
      }
    }
    c.globalAlpha = 1;
    const f = scene.falls;
    if (f) {
      for (let i = 0; i < 6; i++) {
        const x = f.x + 2 + i * (f.w - 4) / 5, y = f.y0 + ((t * 40 + i * 37) % (f.y1 - f.y0 - 10));
        line(c, [x, y, x, y + 10], 'rgba(255,255,255,.8)', 0.8);
      }
    }
    // each bulb swells and fades at its own pace
    scene.lights.forEach((b, i) => {
      const k = root.Art && root.Art.lite ? 0.8 : 0.5 + 0.5 * Math.sin(t * (1.7 + (i * 7 % 5) * 0.34) + i * 2.4);
      c.globalAlpha = 0.25 + 0.75 * k;
      halo(c, b.x, b.y, 2.6 + 2.2 * k, b.b[1]);
      c.globalAlpha = 1;
      circle(c, b.x, b.y, 0.75, b.b[0]);
      c.globalAlpha = k * k * k * 0.85;
      circle(c, b.x - 0.15, b.y - 0.15, 0.42, '#ffffff');
      c.globalAlpha = 1;
    });
    // drips glinting on the cavern's stalactites
    scene.glints.forEach((g, i) => {
      const a = Math.max(0, Math.sin(t * 1.3 + i * 2.7));
      if (a < 0.2) return;
      c.globalAlpha = a * 0.8;
      halo(c, g.x, g.y, 2.6, 'rgba(170,230,255,.9)');
      c.globalAlpha = 1;
    });
  }

  /* ---------- living things ---------- */
  /* a santa hat over an acorn cap, flopping back. (0, top) = crown of the cap */
  function santaHat(c, x, top, w, t, flop) {
    const sway = Math.sin(t * 3) * 0.5 + (flop || 0);
    c.beginPath();
    c.moveTo(x - w, top + 1);
    c.quadraticCurveTo(x - w * 0.2, top - w * 1.5, x - w * 1.35 - sway, top - w * 0.9 + sway * 0.3);
    c.quadraticCurveTo(x + w * 0.4, top - w * 1.1, x + w, top + 1);
    c.closePath();
    c.fillStyle = '#d8343f';
    c.fill();
    oval(c, x, top + 1, w * 1.05, w * 0.34, '#ffffff');
    circle(c, x - w * 1.35 - sway, top - w * 0.9 + sway * 0.3, w * 0.32, '#ffffff');
  }

  /* a striped paper party hat perched on the cap, with a gold bobble */
  function partyHat(c, x, top, w, t, flop, color) {
    const tipX = x - w * 0.35 - Math.sin(t * 3) * 0.35 - (flop || 0), tipY = top - w * 2.1;
    poly(c, [x - w * 0.8, top + 1.2, tipX, tipY, x + w * 0.8, top + 1.2], color);
    [0.3, 0.64].forEach((k) => {
      const half = w * 0.8 * (1 - k), mx = x + (tipX - x) * k, my = top + 1.2 + (tipY - top - 1.2) * k;
      line(c, [mx - half, my + 0.3, mx + half, my - 0.9], '#fff3c4', 1);
    });
    oval(c, x, top + 1.2, w * 0.86, w * 0.2, '#ffd25a');
    circle(c, tipX, tipY, w * 0.3, '#ffd25a');
  }

  /* slow, soft fireworks across the sky from x0, w wide: a rising spark, then a ring that drifts down and fades */
  const fired = [];   // the last thing each rocket did, so each sound is asked for once
  function fireworks(c, x0, w, t, on) {
    const colors = ['#ffd25a', '#ff8fb0', '#8fe4f4', '#b8f59a', '#d6b4ff'];
    const alpha = c.globalAlpha;
    for (let i = 0; i < 4; i++) {
      const T = t / 3.6 + i * 0.27, n = Math.floor(T), p = T - n;
      const stage = n + ':' + (p < 0.22 ? 'whistle' : 'pop');
      if (fired[i] !== stage) {
        // not on the very first frame, which would sound all four at once
        if (on && fired[i] !== undefined) on(p < 0.22 ? 'whistle' : 'pop');
        fired[i] = stage;
      }
      const r = rng(n * 131 + i * 977 + 7);
      r(); r();
      const x = x0 + w * (0.08 + 0.84 * r()), y = 22 + 58 * r(), color = colors[(n + i * 2) % colors.length];
      if (p < 0.22) {
        const k = p / 0.22;
        c.globalAlpha = 0.9;
        line(c, [x, y + (1 - k) * 60 + 7, x, y + (1 - k) * 60], '#fff3c4', 1.1);
        continue;
      }
      const k = (p - 0.22) / 0.78, grow = 1 - Math.pow(1 - k, 3);
      c.globalAlpha = Math.max(0, 1 - k * k);
      for (let j = 0; j < 14; j++) {
        const a = j / 14 * TAU, d = 27 * grow * (j % 2 ? 0.68 : 1);
        const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d + k * k * 12;
        line(c, [x + (px - x) * 0.72, y + (py - y) * 0.72, px, py], color, 0.9);
        circle(c, px, py, 1.35 * (1 - k * 0.5), color);
      }
    }
    c.globalAlpha = alpha;
  }

  /* ---------- Jordie and Dusty ----------
     Acorn folk: a big round face under an acorn cap, a leaf tunic with a belt, a long knitted scarf and boots.
     Drawn in world units with the feet at (x,y): about 30 tall standing and 18 ducking, the body 12 wide, facing right
     unless o.face = -1. Every pose is a blend of a few numbers, so nothing snaps from one frame to the next. */
  /* the knee for a hip and a foot, bending forward like a real one */
  function knee(hx, hy, fx, fy, a, b) {
    const dx = fx - hx, dy = fy - hy, d = clamp(Math.hypot(dx, dy), 0.01, a + b - 0.02);
    const base = Math.atan2(dy, dx), k = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
    const ang = base - k;
    return [hx + Math.cos(ang) * a, hy + Math.sin(ang) * a];
  }
  /* a limb as a tapered tube through three points */
  function limb(c, pts, w0, w1, color) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.strokeStyle = color;
    c.lineWidth = w0;
    c.beginPath(); c.moveTo(pts[0], pts[1]); c.lineTo(pts[2], pts[3]); c.stroke();
    c.lineWidth = w1;
    c.beginPath(); c.moveTo(pts[2], pts[3]); c.lineTo(pts[4], pts[5]); c.stroke();
  }
  /* a boot: rounded toe forward, a turned-down cuff, a sole. (x,y) = the bottom of the heel */
  function boot(c, x, y, rot, col, dark) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.beginPath();
    c.moveTo(-1.7, 0);
    c.lineTo(-1.6, -3.3);
    c.lineTo(1.3, -3.3);
    c.quadraticCurveTo(1.5, -2, 2.7, -1.9);
    c.quadraticCurveTo(4.6, -1.8, 4.5, 0);
    c.closePath();
    c.fillStyle = col;
    c.fill();
    box(c, -1.7, -0.8, 6.2, 1, 0.45, dark);
    box(c, -2, -4, 3.7, 1.3, 0.6, dark);
    line(c, [1.7, -2, 3.4, -1.8], 'rgba(255,230,200,.4)', 0.45);
    c.restore();
  }
  const SKIN = '#f8cfa6', SKIN_DK = '#e6a982', HAIR = '#7a4526', FACE_INK = '#2b1712';

  function folk(c, x, y, o) {
    const face = o.face || 1, t = o.t || 0, vy = o.vy || 0, pose = o.pose || 'idle';
    const duck = pose === 'duck', air = pose === 'air', run = pose === 'run', idle = !duck && !air && !run;
    // Dusty is a girl: main.js draws her with this palette, or pass o.girl
    const dusty = !!o.girl || o.who === 'dusty' || o.scarf === '#3fb0a0' || o.tunic === '#c9a06a';
    const HAIR_G = '#a24a26', HAIR_GD = '#7a3218';
    // neighbours bring their own skin, hair and style in o.look
    const lk = o.look || {}, style = lk.hairStyle, girl = dusty || !!lk.girl;
    const skin = lk.skin || SKIN, skinDk = lk.skinDark || SKIN_DK, hair = lk.hair || HAIR;
    const tunic = o.tunic || '#4fae4c', tunicDk = o.tunicDark || '#357f39', capCol = o.cap || '#a86b32', scarf = o.scarf || '#e2483d';
    const bootCol = o.boot || '#7a4424', bootDk = '#4a2614', legCol = '#4a3226', legBack = '#33221a';
    c.save();
    c.translate(x, y);
    if (o.spin) { c.translate(0, -15); c.rotate(o.spin); c.translate(0, 15); }
    c.scale(face, 1);
    const sq = o.squash || 0;
    c.scale(1 + sq * 0.2, 1 - sq * 0.2);

    /* ---- the pose, as numbers ---- */
    // fall: 0 going up, 1 coming down, blended through the top of the jump
    const fall = air ? ease(clamp((vy + 70) / 170, 0, 1)) : 0;
    const life = (t + (dusty ? 3 : 0)) % 9;                // idle life: a look back, then a little bounce on the toes
    const kiss = o.kiss || 0;                               // 0..1: leaning in for a kiss
    const look = idle && !o.wave && !kiss && life > 5 && life < 6.4 ? Math.sin((life - 5) / 1.4 * Math.PI) : 0;
    const bounce = idle && !o.wave && !kiss && life > 7 && life < 7.9 ? Math.abs(Math.sin((life - 7) / 0.9 * Math.PI * 2)) : 0;
    const breathe = idle ? Math.sin(t * 2.4) : 0;
    let hipY, lean, torsoK = 1, headTilt = 0, feet, arms, neck = 0;
    const L = 5.1;                                         // thigh; the shin is a little shorter
    if (run) {
      const u = ((t * 18 / TAU) % 1 + 1) % 1;
      const foot = (p) => {
        p = (p % 1 + 1) % 1;
        if (p < 0.5) return [5 - 20 * p, 0, 0];             // planted, sweeping back
        const s = (p - 0.5) / 0.5;
        return [-5 + 10 * ease(s), -Math.sin(s * Math.PI) * 4.4, -0.35 * Math.sin(s * Math.PI)];
      };
      feet = [foot(u + 0.5), foot(u)];                       // [back leg, front leg]
      hipY = -8.9 - 0.9 * (0.5 + 0.5 * Math.cos(u * TAU * 2));
      lean = 0.2;
      const sw = Math.sin(u * TAU);
      arms = [[1.25 * sw - 0.1, 1.5], [-1.25 * sw - 0.1, 1.5]];   // [back arm, front arm]: shoulder angle (0 down, + forward), elbow bend
      headTilt = -0.05;
    } else if (air) {
      hipY = mix(-10.6, -10, fall);
      lean = mix(0.12, -0.04, fall);
      feet = [[mix(-3.4, -2.6, fall), mix(-1.6, -0.6, fall), mix(0.45, 0.15, fall)], [mix(3.2, 3.0, fall), mix(-6.0, -1.8, fall), mix(-0.25, -0.15, fall)]];
      arms = [[mix(-1.2, -2.2, fall), mix(0.7, 0.4, fall)], [mix(1.75, 1.5, fall), mix(0.85, 0.5, fall)]];
      headTilt = mix(-0.1, 0.06, fall);
    } else if (duck) {
      hipY = -3.6; lean = 0.4; torsoK = 0.62; neck = 2.2; headTilt = 0.18;
      feet = [[-3.6, 0, 0], [3.2, 0, 0]];
      arms = [[0.6, 1.9], [1.0, 2.1]];
    } else {
      hipY = -9.7 + bounce * 0.6 - breathe * 0.1;
      lean = 0.02;
      feet = [[-2.1, -bounce * 0.5, 0], [2.3, 0, 0]];
      arms = [[-0.16 - breathe * 0.05, 0.3], [0.14 + breathe * 0.05, 0.35]];
      if (o.wave) arms[1] = [1.6 + Math.sin(t * 9) * 0.12, 0.85 + Math.sin(t * 9) * 0.35];
      headTilt = look * -0.12;
    }
    if (kiss) { lean += 0.2 * kiss; headTilt += 0.06 * kiss; arms = [[-0.16 - 0.5 * kiss, 0.3], [0.14 + 0.75 * kiss, 0.35 + 0.3 * kiss]]; }
    if (o.dead) { arms = [[-2.6, 0.3], [2.6, -0.3]]; headTilt = 0.1; }

    const cs = Math.cos(lean), sn = Math.sin(lean);
    const toWorld = (px, py) => [px * cs - py * sn, hipY + px * sn + py * cs];
    const shoulder = -7.6 * torsoK;

    /* ---- legs (behind the tunic) ---- */
    const leg = (i) => {
      const [fx, fy, rot] = feet[i];
      const [hx, hy] = toWorld(i ? 1.4 : -1.3, 0);
      const fyy = fy - 1.3;
      const [kx, ky] = knee(hx, hy, fx, fyy, L, L - 0.5);
      limb(c, [hx, hy, kx, ky, fx, fyy], 3, 2.6, i ? legCol : legBack);
      boot(c, fx - 0.4, fy, rot, i ? bootCol : '#5e3219', bootDk);
    };
    /* ---- arms: sleeve, then a round hand ---- */
    const arm = (i, part) => {
      const [a, bend] = arms[i];
      const up = i && (o.wave || air) ? 0.6 : 0;
      const [sx, sy] = toWorld(i ? 1.4 : -1.1, shoulder + 1.2);
      const ex = sx + Math.sin(a) * (3.3 + up), ey = sy + Math.cos(a) * (3.3 + up);
      const b = a + bend;
      const hx = ex + Math.sin(b) * (3.1 + up), hy = ey + Math.cos(b) * (3.1 + up);
      if (part !== 2) limb(c, [sx, sy, ex, ey, hx, hy], 2.8, 2.3, i ? tunic : tunicDk);
      if (part !== 1) { circle(c, hx, hy, 1.55, i ? skin : skinDk); if (i) circle(c, hx - 0.4, hy - 0.5, 0.5, 'rgba(255,255,255,.35)'); }
    };
    /* ---- the scarf: two knitted tails that trail and ripple ---- */
    const scarfTails = () => {
      const [nx, ny] = toWorld(-1.2, shoulder + 0.2);
      const base = run ? 0.16 : air ? clamp(0.5 - vy / 260, -0.4, 1.15) : duck ? 0.6 : 0.95;
      const fq = run ? 16 : air ? 11 : 2.4, amp = run ? 0.5 : air ? 0.4 : 0.16;
      const long = run || air ? 1 : 0;
      [[0.9, 3 + long, 2.2], [0, 4 + long, 2.6]].forEach(([off, n, wid]) => {
        const left = [], right = [];
        let px = nx, py = ny + off * 0.5, a = base + off * 0.3;
        for (let i = 0; i <= n; i++) {
          if (i) {
            a = base + off * 0.3 + Math.sin(t * fq - i * 0.9 - off * 2) * amp * (i / n);
            px -= Math.cos(a) * 2.2; py += Math.sin(a) * 2.2;
          }
          const w = wid * (1 - i / (n + 6)) / 2, qx = Math.sin(a) * w, qy = Math.cos(a) * w;
          left.push(px + qx, py + qy); right.unshift(px - qx, py - qy);
        }
        const col = off ? shade(scarf) : scarf;
        poly(c, left.concat(right), col);
        // knitted ribs, and a pale stripe near the end
        for (let i = 1; i < n; i++) line(c, [left[i * 2], left[i * 2 + 1], right[(n - i) * 2], right[(n - i) * 2 + 1]], 'rgba(0,0,0,.14)', 0.4);
        const j = n - 1;
        line(c, [mix(left[j * 2], left[j * 2 + 2], 0.5), mix(left[j * 2 + 1], left[j * 2 + 3], 0.5), mix(right[(n - j) * 2], right[(n - j - 1) * 2], 0.5), mix(right[(n - j) * 2 + 1], right[(n - j - 1) * 2 + 1], 0.5)], 'rgba(255,255,240,.55)', 0.8);
      });
    };

    // back arm, back leg, scarf tails, front leg, tunic, front arm, head
    arm(0);
    leg(0);
    scarfTails();
    leg(1);
    c.save();
    c.translate(0, hipY);
    c.rotate(lean);
    c.scale(1, torsoK);
    // the leaf tunic: wide at the hem, pointed leaf tips, veins, and a belt with a buckle
    c.beginPath();
    c.moveTo(-3.3, -7.4);
    c.quadraticCurveTo(0, -8.4, 3.3, -7.4);
    if (girl) {
      // a flared leaf dress with a scalloped hem
      c.quadraticCurveTo(5.4, -3, 6.8, 3.2);
      for (let i = 0; i < 5; i++) c.quadraticCurveTo(6.8 - i * 2.7 - 1.35, 5.2, 6.8 - (i + 1) * 2.7, 3.2);
      c.quadraticCurveTo(-5.4, -3, -3.3, -7.4);
    } else {
      c.quadraticCurveTo(5.2, -3, 5.6, 1.6);
      c.lineTo(3.9, 0.7); c.lineTo(2.6, 2.7); c.lineTo(1.1, 1.0); c.lineTo(-0.4, 2.9); c.lineTo(-1.9, 1.0); c.lineTo(-3.3, 2.6); c.lineTo(-4.4, 0.6); c.lineTo(-5.4, 1.6);
      c.quadraticCurveTo(-5.1, -3, -3.3, -7.4);
    }
    c.closePath();
    c.fillStyle = tunic;
    c.fill();
    c.save();
    c.clip();
    c.beginPath(); c.moveTo(-6, -8); c.quadraticCurveTo(-2.4, -2, -2.8, 3.5); c.lineTo(-6, 3.5); c.closePath();
    c.fillStyle = 'rgba(20,40,20,.24)'; c.fill();
    c.restore();
    line(c, [0.6, -6.6, 0.8, -2, 0.4, 2.2], 'rgba(255,255,210,.6)', 0.5);
    [-2.6, -0.6, 1.2].forEach((yy) => { line(c, [0.7, yy - 2.2, 3, yy - 3.4], 'rgba(255,255,210,.38)', 0.4); line(c, [0.6, yy - 2.2, -1.6, yy - 3.3], 'rgba(255,255,210,.26)', 0.4); });
    box(c, -5.1, -2.6, 10.6, 1.5, 0.6, '#5e3520');
    box(c, 1.6, -2.95, 2.2, 2.2, 0.5, '#f1c45a');
    box(c, 2.15, -2.4, 1.1, 1.1, 0.3, '#5e3520');
    c.restore();
    // a raised arm goes behind the chin, and its hand comes out in front: a wave, never a hand over the mouth
    const armOver = o.wave || air || o.dead;
    arm(1, armOver ? 1 : 0);

    /* ---- head ---- */
    const [hcx, hcy0] = toWorld(0.9, shoulder - 5.3 + neck);
    const hcy = hcy0 + (run ? Math.sin(t * 36) * 0.2 : 0) + bounce * 0.2;
    // the scarf round the neck, with its knot in front
    const [nbx, nby] = toWorld(0.3, shoulder - 0.2);
    oval(c, nbx, nby, 3.9, 1.75, scarf);
    line(c, [nbx - 3, nby + 0.6, nbx + 3, nby + 0.6], shade(scarf), 0.5);
    oval(c, nbx + 2.5, nby + 0.6, 1.4, 1.3, shade(scarf));
    c.save();
    c.translate(hcx, hcy);
    c.rotate(headTilt);
    // hair at the back of the head, under the cap
    if (dusty) {
      const swing = run ? 0.5 + Math.sin(t * 36) * 0.12 : air ? mix(-0.3, 0.6, fall) : duck ? 0.3 : Math.sin(t * 2.4) * 0.06;
      c.save();
      c.translate(-5.6, -2.2);
      c.rotate(swing + 0.35);
      c.beginPath(); c.moveTo(-0.6, -1); c.quadraticCurveTo(-5.4, 2, -4.2, 9); c.quadraticCurveTo(-2.4, 11.2, -0.8, 9); c.quadraticCurveTo(0.6, 4, 1.6, 0.4); c.closePath();
      c.fillStyle = HAIR_G; c.fill();
      line(c, [-3, 2.6, -2.8, 8.2], HAIR_GD, 0.45);
      // a teal bow where the ponytail is tied
      poly(c, [-0.8, 0.6, -3.4, -1.2, -3.2, 2.2], scarf);
      poly(c, [-0.8, 0.6, 1.6, -1.4, 1.8, 2], scarf);
      circle(c, -0.8, 0.6, 0.85, shade(scarf));
      c.restore();
      // hair framing the face behind the ear, down to the jaw
      c.beginPath(); c.moveTo(-5.8, -3); c.quadraticCurveTo(-7.4, 2, -5.6, 5.6); c.quadraticCurveTo(-3.6, 5.4, -2.4, 3); c.quadraticCurveTo(-3.4, -1, -1.6, -3.4); c.closePath();
      c.fillStyle = HAIR_G; c.fill();
    } else if (style === 'puffs') {
      circle(c, -7, -1.6, 3.6, hair); circle(c, -6.2, -4.4, 2.2, hair); circle(c, -8.2, -3.4, 1.1, 'rgba(255,255,255,.12)');
      circle(c, -5.4, 2, 1.7, hair);
    } else if (style === 'braid') {
      c.beginPath(); c.moveTo(-5.6, -3.2); c.quadraticCurveTo(-7.8, 2, -5.4, 5); c.lineTo(-2.6, 3); c.lineTo(-2, -3.4); c.closePath();
      c.fillStyle = hair; c.fill();
      for (let i = 0; i < 4; i++) { oval(c, -5.8 - (i % 2) * 0.7, 4.4 + i * 2.1, 1.8 - i * 0.2, 1.5, hair); line(c, [-7 - (i % 2) * 0.5, 4.4 + i * 2.1, -4.8, 5.2 + i * 2.1], 'rgba(255,255,255,.18)', 0.4); }
      circle(c, -6.2, 12.6, 1.2, scarf);
    } else if (style === 'curls' || style === 'elder') {
      [[-5.6, -2.2, 2], [-5.9, 0.2, 1.6], [-4.8, -3.6, 1.8]].forEach(([hx, hy, r]) => circle(c, hx, hy, r, hair));
    } else poly(c, [-5.4, -2.8, -7.2, -0.4, -5.4, -0.6, -6.2, 1.4, -4, 0.2], hair);
    // ear
    if (!girl) { oval(c, -3.9, 0.9, 1.6, 2, skinDk); oval(c, -3.8, 1, 0.75, 1.1, lk.skin ? 'rgba(90,35,15,.3)' : '#d88f6c'); }
    // face: a soft round shape, fuller at the cheeks
    oval(c, 0.5, 0.4, 6, 5.8, skin);
    oval(c, -1.4, 3, 2.8, 1.9, 'rgba(220,140,110,.16)');
    // cheeks and a button nose
    oval(c, 4.5, 2.6, 1.55, 1, 'rgba(240,105,95,.5)');
    oval(c, -0.4, 2.7, 1.1, 0.75, 'rgba(240,105,95,.35)');
    circle(c, 6.2, 1.1, 1.05, skinDk);
    circle(c, 5.9, 0.8, 0.36, 'rgba(255,255,255,.6)');
    if (dusty) {
      [[3.3, 1.9], [4.2, 1.3], [5.2, 2.2], [0, 2.0]].forEach(([fx, fy]) => circle(c, fx, fy, 0.24, '#b8683e'));
      // a soft fringe peeking out under the cap
      c.beginPath(); c.moveTo(-4.6, -3.6); c.quadraticCurveTo(-3, -1.2, -1.4, -2.6); c.quadraticCurveTo(0, -1.4, 1.4, -2.9); c.quadraticCurveTo(2.8, -1.9, 4.2, -3.3); c.lineTo(4.4, -4); c.lineTo(-4.6, -4.2); c.closePath();
      c.fillStyle = HAIR_G; c.fill();
    } else if (style === 'curls' || style === 'puffs') {
      // curls peeking out under the cap
      [-3.6, -1.7, 0.2, 2.1, 4].forEach((hx, i) => circle(c, hx, -3.3 + (i % 2) * 0.35, 1.15, hair));
    } else if (style === 'braid') {
      c.beginPath(); c.moveTo(-4.6, -3.4); c.quadraticCurveTo(-1, -1.4, 1.6, -3.4); c.quadraticCurveTo(3, -1.8, 4.8, -2.8); c.lineTo(4.4, -4); c.lineTo(-4.6, -4.2); c.closePath();
      c.fillStyle = hair; c.fill();
    }
    // eyes: big, with a white, a dark iris and a catch-light, looking where the moment says
    const blink = !o.dead && !o.scared && ((t + (dusty ? 3 : 1.7)) % 3.9) < 0.13;
    const lx = clamp(look * -1.4 + (run ? 0.4 : air ? 0.3 : 0), -1, 0.5), ly = air ? mix(-0.4, 0.5, fall) : duck ? 0.25 : 0;
    const eyes = [[1.4, 1.0], [4.25, 1.15]];
    eyes.forEach(([ex, rx]) => {
      if (o.dead) {
        c.beginPath();
        for (let k = 0; k <= 16; k++) { const a = k * 0.75, rr = 0.15 + k * 0.065; c.lineTo(ex + Math.cos(a) * rr, -0.3 + Math.sin(a) * rr); }
        c.strokeStyle = FACE_INK; c.lineWidth = 0.4; c.stroke();
        return;
      }
      if (blink || kiss > 0.6) { line(c, [ex - rx, -0.1, ex, 0.35, ex + rx, -0.1], FACE_INK, 0.55); return; }
      oval(c, ex, -0.3, rx, 1.6, '#ffffff');
      oval(c, ex + lx * 0.55 + 0.15, -0.15 + ly * 0.5, rx * 0.78, 1.15, '#3a2418');
      oval(c, ex + lx * 0.55 + 0.15, -0.05 + ly * 0.5, rx * 0.45, 0.7, '#120806');
      circle(c, ex + lx * 0.55 - 0.15, -0.65 + ly * 0.5, 0.36, '#ffffff');
      c.beginPath(); c.ellipse(ex, -0.3, rx + 0.12, 1.72, 0, Math.PI * 1.08, Math.PI * 1.92); c.strokeStyle = FACE_INK; c.lineWidth = 0.42; c.stroke();
      if (girl) { line(c, [ex + rx * 0.7, -1.4, ex + rx + 0.7, -2.1], FACE_INK, 0.4); line(c, [ex + rx * 0.95, -0.9, ex + rx + 0.85, -1.2], FACE_INK, 0.4); }
    });
    // brows: up in the air, low and set when ducking
    const brow = (air ? -0.6 : duck ? 0.45 : o.wave ? -0.4 : 0) + (girl ? 0.35 : 0);
    eyes.forEach(([ex], i) => line(c, o.scared ? [ex - 0.9, i ? -3.4 : -2.7, ex, -3.1, ex + 0.9, i ? -2.7 : -3.4] : [ex - 0.9, -2.5 + brow + (duck ? (i ? 0.35 : -0.1) : 0), ex, -2.95 + brow, ex + 0.9, -2.6 + brow + (duck ? (i ? -0.2 : 0.3) : 0)], style === 'elder' ? '#eef0f5' : lk.skin ? '#2a160f' : '#5a3020', style === 'elder' ? 0.85 : 0.5));
    // mouth
    const mx = 3.4, my = 3.6;
    if (o.dead) oval(c, mx, my + 0.2, 0.75, 0.9, '#7a2e26');
    else if (o.scared) oval(c, mx, my + 0.3, 0.6, 0.75, '#7a2e26');   // a small worried "oh"
    else if ((air && fall < 0.55) || o.wave) {
      // a big open smile
      c.beginPath(); c.moveTo(mx - 1.5, my - 0.3); c.quadraticCurveTo(mx, my - 0.6, mx + 1.6, my - 0.4); c.quadraticCurveTo(mx + 0.4, my + 2.4, mx - 1.5, my - 0.3);
      c.fillStyle = '#7a2e26'; c.fill();
      oval(c, mx + 0.1, my + 0.95, 0.65, 0.4, '#f07a78');
    } else if (air) oval(c, mx + 0.1, my + 0.1, 0.65, 0.8, '#7a2e26');       // "ooh"
    else if (duck) line(c, [mx - 1.1, my + 0.1, mx + 1.2, my - 0.15], '#7a2e26', 0.5);
    else {
      c.beginPath(); c.moveTo(mx - 1.4, my - 0.4); c.quadraticCurveTo(mx - 0.1, my + 1.5, mx + 1.4, my - 0.5); c.quadraticCurveTo(mx - 0.1, my + 0.6, mx - 1.4, my - 0.4);
      c.fillStyle = '#7a2e26'; c.fill();
    }
    if (style === 'elder') {
      // a white beard under the smile, a moustache over it, and round spectacles
      c.beginPath(); c.moveTo(-1.8, 2.6); c.quadraticCurveTo(-1.4, 8.6, 2.8, 8.4); c.quadraticCurveTo(6.6, 7.8, 6.4, 2.6); c.quadraticCurveTo(5.4, 5.6, 3.4, 5.4); c.quadraticCurveTo(0.6, 5.6, -1.8, 2.6); c.closePath();
      c.fillStyle = hair; c.fill();
      oval(c, 2.2, 2.9, 1.5, 0.7, hair); oval(c, 4.8, 2.8, 1.4, 0.65, hair);
      c.strokeStyle = '#5a4630'; c.lineWidth = 0.45;
      [[1.4, 1.75], [4.6, 1.5]].forEach(([ex, rx]) => { c.beginPath(); c.ellipse(ex, -0.2, rx, 2, 0, 0, TAU); c.stroke(); });
      line(c, [-0.35, -0.5, -3.4, 0], '#5a4630', 0.45);
    }
    // the acorn cap: a scaly dome with a rolled brim and a stalk
    const cd = (duck ? 0.4 : 0) - 1.5;
    c.beginPath();
    c.ellipse(0.4, -2.0 + cd, 6.9, 5.0, 0, Math.PI, TAU);
    c.quadraticCurveTo(0.4, -1.0 + cd, -6.5, -2.0 + cd);
    c.fillStyle = capCol;
    c.fill();
    c.save();
    c.clip();
    c.strokeStyle = 'rgba(50,25,8,.38)';
    c.lineWidth = 0.42;
    for (let row = 0; row < 4; row++) {
      const yy = -3.1 - row * 1.35 + cd;
      for (let xx = -6.4 + (row % 2) * 1.2; xx < 7.4; xx += 2.4) { c.beginPath(); c.arc(xx, yy, 1.15, 0.15, Math.PI - 0.15); c.stroke(); }
    }
    oval(c, -1.6, -5.4 + cd, 3.2, 1.6, 'rgba(255,235,190,.24)', -0.35);
    c.restore();
    oval(c, 0.4, -1.95 + cd, 7.1, 1.4, shade(capCol), 0.02);
    line(c, [-5.4, -2.35 + cd, 6, -2.35 + cd], 'rgba(255,230,190,.32)', 0.4);
    if (o.hat === 'party') partyHat(c, 0.2, -6.2 + cd, 5, t, run ? 1.4 : air ? mix(-1, 1, fall) : 0, o.scarf || '#d0353f');
    else if (o.hat) santaHat(c, 0.2, -6.2 + cd, 5, t, run ? 1.4 : air ? mix(-1, 1, fall) : 0);
    else {
      c.beginPath(); c.moveTo(0.2, -6.6 + cd); c.quadraticCurveTo(-0.2, -8.6 + cd, duck ? -2.8 : -1.7, (duck ? -8 : -9.3) + cd);
      c.strokeStyle = '#5a3416'; c.lineWidth = 1.25; c.lineCap = 'round'; c.stroke();
      if (dusty) {
        for (let i = 0; i < 5; i++) circle(c, 3.2 + Math.cos(i * TAU / 5) * 1.25, -6.4 + cd + Math.sin(i * TAU / 5) * 1.25, 1.05, '#ff8fb4');
        circle(c, 3.2, -6.4 + cd, 0.75, '#ffe27a');
      }
    }
    if (o.flower) for (let i = 0; i < 4; i++) circle(c, -3.6 + Math.cos(i * TAU / 4) * 1.3, -5.6 + Math.sin(i * TAU / 4) * 1.3, 1.25, '#8fe07c');
    c.restore();
    if (armOver) arm(1, 2);
    c.restore();
  }

  /* creatures are round and friendly-looking: they bump, they don't bite */
  /* a hawk gliding left: broad flapping wings with fingered tips, a barred fan tail, a big bright eye */
  function hawk(c, x, y, t) {
    const f = Math.sin(t * 9);
    c.save();
    c.translate(x, y);
    const wing = (dx, dy, k, col, band) => {
      const u = -f * k;
      c.beginPath();
      c.moveTo(dx - 3, dy);
      c.quadraticCurveTo(dx - 1.5, dy + u * 4.5, dx + 0.5, dy + u * 7);
      c.lineTo(dx + 5, dy + u * 10);
      c.lineTo(dx + 7.6, dy + u * 9.2);
      c.lineTo(dx + 6, dy + u * 7.6);
      c.lineTo(dx + 8.4, dy + u * 7);
      c.lineTo(dx + 6.6, dy + u * 5.4);
      c.lineTo(dx + 8.4, dy + u * 4.4);
      c.quadraticCurveTo(dx + 6, dy + u * 1.5, dx + 5, dy + 0.8);
      c.closePath();
      c.fillStyle = col;
      c.fill();
      if (band) line(c, [dx - 1.6, dy + u * 2.6, dx + 1.6, dy + u * 5.6, dx + 5.6, dy + u * 4.8], band, 1.1);
    };
    wing(1.5, -1.6, 0.9, '#6a4028', null);
    // tail fan with bars
    poly(c, [6.5, -1.2, 13.5, -3.6, 14.6, -0.6, 13.6, 2.8, 6.5, 1.6], '#9a6440');
    line(c, [10.4, -2.4, 11, 2.2], '#5a3420', 0.7);
    line(c, [12.6, -3, 13.2, 2.6], '#5a3420', 0.7);
    // body and cream breast with little chevrons
    oval(c, 0.8, 0.2, 7.8, 4.1, '#9a6440');
    oval(c, -1, 1.5, 5.6, 2.5, '#f4e2c0');
    for (let i = 0; i < 3; i++) line(c, [-3 + i * 2.2, 1.2, -2.4 + i * 2.2, 2, -1.8 + i * 2.2, 1.2], 'rgba(120,70,40,.6)', 0.4);
    // feet tucked up
    oval(c, 2.4, 3.8, 1.6, 0.8, '#f0b23a');
    // head: brown cap, cream face, hooked yellow beak, big friendly eye
    circle(c, -6.6, -1.6, 3.8, '#9a6440');
    oval(c, -7.4, -0.6, 2.9, 2.5, '#f6ead6');
    c.beginPath(); c.moveTo(-9.8, -2.6); c.quadraticCurveTo(-13.4, -2.4, -12.6, 0.4); c.quadraticCurveTo(-11.6, -0.6, -9.8, -0.2); c.closePath();
    c.fillStyle = '#f0b23a'; c.fill();
    circle(c, -12.5, 0.2, 0.45, '#8a5a1a');
    circle(c, -8, -2.1, 1.5, '#ffffff');
    circle(c, -8.3, -2.0, 0.95, '#1b0f0a');
    circle(c, -8.6, -2.4, 0.38, '#ffffff');
    line(c, [-9.8, -3.8, -8, -4.2, -6.6, -3.6], '#5a3420', 0.6);
    circle(c, -6.2, 0.4, 0.8, 'rgba(255,140,140,.55)');
    // near wing, lighter, with a dark band of coverts
    wing(0.5, -0.8, 1, '#c48a58', 'rgba(110,60,30,.55)');
    c.restore();
  }

  /* a round, fuzzy little bat with big ears and bigger eyes */
  function bat(c, x, y, t) {
    const f = Math.sin(t * 16);
    c.save();
    c.translate(x, y);
    [-1, 1].forEach((s) => {
      const wy = -3.6 - f * 3.6, ty = -1 - f * 4.2;
      const pts = [s * 2, -1, s * 6, wy, s * 11.2, ty, s * 9.4, 1.4 - f * 1.4, s * 8.2, 0.4 - f * 0.9, s * 6.6, 2.4 - f * 0.6, s * 5, 1.2 - f * 0.3, s * 3.4, 2.6, s * 2, 2.2];
      poly(c, pts, '#8a6ac0');
      [[9.4, 1.4 - f * 1.4], [6.6, 2.4 - f * 0.6], [11.2, ty]].forEach(([px, py]) => line(c, [s * 6, wy, s * px, py], 'rgba(60,35,100,.6)', 0.45));
      line(c, [s * 2, -1, s * 6, wy], '#5e4590', 0.9);
    });
    // ears with pink insides
    poly(c, [-3.2, -1.4, -3, -6.6, -0.6, -3], '#5e4590');
    poly(c, [3.2, -1.4, 3, -6.6, 0.6, -3], '#5e4590');
    poly(c, [-2.6, -2, -2.6, -5.4, -1.2, -3], '#ff9fc0');
    poly(c, [2.6, -2, 2.6, -5.4, 1.2, -3], '#ff9fc0');
    oval(c, 0, 0.6, 4, 4.1, '#5e4590');
    oval(c, 0, 2.2, 2.5, 2, '#9a84c8');
    for (let i = 0; i < 5; i++) line(c, [-1.6 + i * 0.8, 1.4, -1.8 + i * 0.8, 3.2], 'rgba(255,255,255,.18)', 0.3);
    circle(c, -1.5, -0.4, 1.4, '#ffffff');
    circle(c, 1.5, -0.4, 1.4, '#ffffff');
    circle(c, -1.3, -0.1, 0.75, '#1b1226');
    circle(c, 1.3, -0.1, 0.75, '#1b1226');
    circle(c, -1.6, -0.6, 0.3, '#ffffff');
    circle(c, 1.0, -0.6, 0.3, '#ffffff');
    circle(c, -2.6, 1.4, 0.65, 'rgba(255,150,190,.75)');
    circle(c, 2.6, 1.4, 0.65, 'rgba(255,150,190,.75)');
    line(c, [-0.9, 1.6, 0, 2.2, 0.9, 1.6], '#2a1a3a', 0.4);
    poly(c, [-0.6, 1.85, -0.35, 2.6, -0.1, 1.95], '#ffffff');
    poly(c, [0.6, 1.85, 0.35, 2.6, 0.1, 1.95], '#ffffff');
    line(c, [-1, 4.4, -1.2, 5.4], '#3a2a5a', 0.5);
    line(c, [1, 4.4, 1.2, 5.4], '#3a2a5a', 0.5);
    c.restore();
  }

  /* a round little spider on its thread: jointed legs, a striped back, two big eyes and two small */
  function spider(c, x, y, t) {
    for (let i = 0; i < 4; i++) {
      const w = Math.sin(t * 7 + i * 1.7) * 1.1;
      [-1, 1].forEach((s) => {
        const hx = x + s * 2.2, hy = y - 1.4 + i * 1.1;
        const kx = x + s * (6 + (i % 2) * 0.6), ky = y - 5 + i * 1.8 + w * 0.5;
        const fx = x + s * (8.2 - i * 0.3), fy = y + 0.6 + i * 2.4 + w;
        line(c, [hx, hy, kx, ky, fx, fy], '#2e2440', 1.15);
        circle(c, fx, fy, 0.45, '#2e2440');
      });
    }
    oval(c, x, y - 3, 4.6, 4, '#5a3f7e');
    line(c, [x - 3.2, y - 4.4, x + 3.2, y - 4.4], 'rgba(255,200,240,.35)', 0.7);
    line(c, [x - 3.8, y - 2.6, x + 3.8, y - 2.6], 'rgba(255,200,240,.3)', 0.7);
    oval(c, x - 1.4, y - 5.2, 1.8, 1, 'rgba(255,255,255,.22)');
    oval(c, x, y + 1.1, 3.8, 3.1, '#6c4e94');
    circle(c, x - 1.75, y + 0.6, 1.45, '#ffffff');
    circle(c, x + 1.75, y + 0.6, 1.45, '#ffffff');
    circle(c, x - 1.6, y + 0.95, 0.75, '#1b1226');
    circle(c, x + 1.6, y + 0.95, 0.75, '#1b1226');
    circle(c, x - 1.9, y + 0.5, 0.3, '#ffffff');
    circle(c, x + 1.3, y + 0.5, 0.3, '#ffffff');
    circle(c, x - 0.6, y - 1.1, 0.45, '#1b1226');
    circle(c, x + 0.6, y - 1.1, 0.45, '#1b1226');
    circle(c, x - 2.9, y + 2.4, 0.55, 'rgba(255,150,190,.7)');
    circle(c, x + 2.9, y + 2.4, 0.55, 'rgba(255,150,190,.7)');
    line(c, [x - 0.9, y + 2.7, x, y + 3.3, x + 0.9, y + 2.7], '#1b1226', 0.45);
  }

  /* an edge of fur: concave arcs meeting in little points, so a shape reads as tufted, not puffy.
     pts run with the shape's inside on their left. */
  function furEdge(c, pts, depth) {
    for (let i = 2; i < pts.length; i += 2) {
      const x0 = pts[i - 2], y0 = pts[i - 1], x1 = pts[i], y1 = pts[i + 1];
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      c.quadraticCurveTo((x0 + x1) / 2 + dy / l * depth, (y0 + y1) / 2 - dx / l * depth, x1, y1);
    }
  }
  /* the Squirrel King: vain, a great plumed tail, crown and an ermine-trimmed cape that spreads when he leaps.
     Faces left; (x,y) is his middle, feet at about +10. */
  function squirrel(c, x, y, t, s, o) {
    o = o || {};
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    const b = Math.sin(t * 2.4), sw = Math.sin(t * 3.1) * 1.6;
    const flap = o.flap ? Math.sin(t * 14) : b * 0.25;
    const fur = '#b65f2a', dark = '#73351a', light = '#e7a15c', cream = '#f8e4c0', brow = '#3a1a10';
    // tail: one plume rising behind him and curling forward at the tip, edged with tufts
    c.beginPath();
    c.moveTo(3, 7);
    furEdge(c, [3, 7, 9, 9, 15, 9, 20, 7, 25, 3, 29, -3, 31 + sw * 0.2, -9, 32 + sw * 0.3, -15, 31 + sw * 0.5, -21, 29 + sw * 0.6, -27, 26 + sw * 0.8, -32, 21 + sw, -35.5, 15 + sw, -37, 9 + sw, -35.5, 4 + sw, -31], 1.6);
    c.quadraticCurveTo(2 + sw, -27, 6 + sw, -25);
    c.bezierCurveTo(12 + sw, -24, 15 + sw * 0.6, -29, 19 + sw * 0.6, -23);
    c.bezierCurveTo(22, -16, 21, -6, 15, -1);
    c.bezierCurveTo(11, 2, 7, 1, 3, 7);
    c.fillStyle = fur;
    c.fill();
    // the plume's shaded underside, as one flat shape (no gradients: he is drawn every frame)
    c.beginPath(); c.moveTo(5, 5); c.bezierCurveTo(14, 8, 24, 2, 27, -8); c.bezierCurveTo(24, -2, 16, 3, 7, 1); c.closePath(); c.fillStyle = dark; c.fill();
    c.beginPath(); c.moveTo(12 + sw, -34); c.bezierCurveTo(20 + sw, -35, 27 + sw * 0.7, -28, 28 + sw * 0.5, -18); c.bezierCurveTo(25 + sw * 0.6, -25, 20 + sw, -31, 12 + sw, -34); c.fillStyle = light; c.fill();
    // fur strokes following the plume
    c.lineCap = 'round';
    [[17, 4, 23, -2, 25, -9], [23, -12, 25, -20, 23, -27], [18, -31, 13, -33, 8, -31], [26, -2, 28, -9, 28, -16]].forEach((p, i) => {
      c.beginPath(); c.moveTo(p[0] + (i ? sw * 0.5 : 0), p[1]); c.quadraticCurveTo(p[2] + sw * 0.6, p[3], p[4] + sw * 0.8, p[5]);
      c.strokeStyle = i === 3 ? 'rgba(255,214,160,.7)' : 'rgba(80,32,12,.55)'; c.lineWidth = 0.9; c.stroke();
    });
    line(c, [20 + sw * 0.6, -14, 22 + sw * 0.7, -22, 18 + sw * 0.9, -28], 'rgba(255,214,160,.55)', 1.2);
    // royal cape behind the body: flows back, and spreads out like wings when he leaps
    const out = o.flap ? 9 + flap * 3 : 3 + b * 0.6;
    c.beginPath();
    c.moveTo(-6, -12);
    c.quadraticCurveTo(1, -16, 5, -12);
    c.bezierCurveTo(9 + out * 0.6, -6 - out * 0.4, 13 + out, 2 - out * 0.7, 13 + out, 8 - out * 0.5);
    c.quadraticCurveTo(10 + out * 0.6, 6 - out * 0.3, 8 + out * 0.4, 10 - out * 0.2);
    c.quadraticCurveTo(5, 7.5, 1, 10);
    c.lineTo(-3, 5);
    c.closePath();
    c.fillStyle = '#b02f40';
    c.fill();
    line(c, [2, -10, 6 + out * 0.4, -2, 8 + out * 0.5, 6], 'rgba(60,10,20,.45)', 0.8);
    // ermine hem with its little black tails
    c.beginPath();
    c.moveTo(13 + out, 8 - out * 0.5);
    c.quadraticCurveTo(10 + out * 0.6, 6 - out * 0.3, 8 + out * 0.4, 10 - out * 0.2);
    c.quadraticCurveTo(5, 7.5, 1, 10);
    c.strokeStyle = '#fbf6ec'; c.lineWidth = 2.4; c.stroke();
    [[10.5 + out * 0.7, 8 - out * 0.3], [5, 8.6]].forEach(([ex, ey]) => line(c, [ex, ey - 0.4, ex, ey + 0.8], '#2a1526', 0.7));
    // feet and haunch
    oval(c, -5, 9.6, 3.8, 1.6, dark, -0.1);
    oval(c, 5.5, 9.6, 4.2, 1.7, dark, 0.05);
    // body: a pear with a cream front
    c.beginPath();
    c.moveTo(-4, -14);
    c.bezierCurveTo(-11, -10, -11, 4, -6, 8.5);
    c.bezierCurveTo(-1, 10.5, 8, 10, 9, 3);
    c.bezierCurveTo(10, -4, 6, -12, 0, -15);
    c.closePath();
    c.fillStyle = fur;
    c.fill();
    c.beginPath();
    c.moveTo(-5, -11);
    c.bezierCurveTo(-10, -6, -9.5, 4, -4.5, 7.5);
    c.bezierCurveTo(-1.5, 8.5, 0.5, 4, -0.5, -2);
    c.bezierCurveTo(-1, -7, -2.5, -10, -5, -11);
    c.fillStyle = cream;
    c.fill();
    c.beginPath(); c.arc(4.5, 3.5, 5, -2.2, 0.9); c.strokeStyle = 'rgba(70,28,10,.5)'; c.lineWidth = 0.8; c.stroke();
    // paws clutching his acorn
    line(c, [-1, -9, -4, -5.5, -7.5, -4.5], dark, 2.4);
    c.beginPath();
    c.moveTo(-11.5, -4.8); c.bezierCurveTo(-11.8, -1, -9.6, 1.6, -8, 1.9); c.bezierCurveTo(-6.4, 1.6, -4.4, -1, -4.6, -4.8); c.closePath();
    c.fillStyle = '#e8ad62'; c.fill();
    c.beginPath();
    c.moveTo(-12.2, -4.4); c.quadraticCurveTo(-8, -9.4, -3.8, -4.4); c.closePath();
    c.fillStyle = '#6a3c1c'; c.fill();
    line(c, [-8, -7.6, -7.4, -9.6], '#4a2610', 0.9);
    oval(c, -6.4, -4.4, 1.5, 1.2, light);
    // head, bobbing with his pride
    c.translate(0, b);
    // far ear, then near ear with a tuft
    poly(c, [-2.4, -24, 1.2, -31.5, 2.4, -22], dark);
    c.beginPath();
    c.moveTo(-8.5, -25); c.quadraticCurveTo(-8, -31, -5.6, -34.5); c.lineTo(-4.6, -32); c.lineTo(-3.4, -34);
    c.quadraticCurveTo(-2.6, -28, -3, -24.5); c.closePath();
    c.fillStyle = fur; c.fill();
    poly(c, [-7, -26, -5.4, -31.4, -4.2, -26.4], '#e88a7c');
    c.beginPath();
    c.moveTo(1, -18);
    c.bezierCurveTo(1.5, -24, -3, -27.5, -8, -26.5);
    c.bezierCurveTo(-12, -25.5, -14.5, -21.5, -17, -18.2);
    c.bezierCurveTo(-18.8, -16, -17.4, -12.6, -14.2, -12.6);
    c.bezierCurveTo(-11, -12.2, -9, -10.2, -6, -10.2);
    c.bezierCurveTo(-2, -10.2, 0.6, -13, 1, -18);
    c.closePath();
    c.fillStyle = fur;
    c.fill();
    // cream muzzle and cheek
    c.beginPath();
    c.moveTo(-17, -17.4);
    c.bezierCurveTo(-13, -17.6, -9.5, -15.6, -6.8, -11);
    c.bezierCurveTo(-9.6, -11.4, -12.6, -12.2, -14.4, -12.7);
    c.bezierCurveTo(-17, -13, -18.3, -15.4, -17, -17.4);
    c.fillStyle = cream; c.fill();
    oval(c, -4.4, -14.6, 1.8, 1.1, 'rgba(255,120,130,.45)');
    // nose, buck teeth and a smug little smile
    oval(c, -17.6, -17.2, 1.2, 0.95, '#2a1526');
    box(c, -15.6, -12.9, 1.8, 2.1, 0.4, '#ffffff');
    line(c, [-15.8, -13.1, -13.6, -12.6, -11.6, -13.6], brow, 0.6);
    // whiskers
    [[-1.6], [0], [1.6]].forEach(([d]) => line(c, [-16, -15.6 + d * 0.4, -20.5, -16.4 + d * 1.2], 'rgba(60,30,20,.55)', 0.35));
    // a proud, half-lidded eye and a high arched brow
    c.beginPath();
    c.moveTo(-12.2, -19.3); c.quadraticCurveTo(-9.6, -22.6, -6.6, -19.8); c.quadraticCurveTo(-9.4, -17.4, -12.2, -19.3);
    c.fillStyle = '#ffffff'; c.fill();
    circle(c, -10, -19.6, 1.35, '#1a0e0a');
    circle(c, -10.4, -20.1, 0.4, '#ffffff');
    c.beginPath();
    c.moveTo(-12.6, -19.6); c.quadraticCurveTo(-9.6, -22.9, -6.2, -20.2); c.quadraticCurveTo(-9.4, -20.8, -12.6, -19.6);
    c.fillStyle = fur; c.fill();
    line(c, [-12.6, -19.6, -9.6, -20.6, -6.4, -20.1], brow, 0.7);
    line(c, [-13, -22.6, -10, -24.6, -6.6, -23.4], brow, 0.9);
    // crown: tilted at a rakish angle, with jewels
    c.save();
    c.translate(-5.5, -26.4);
    c.rotate(-0.12);
    c.beginPath();
    c.moveTo(-5.8, 0.6); c.lineTo(-6.4, -6.4); c.lineTo(-3.4, -3.4); c.lineTo(-0.2, -8.4); c.lineTo(3, -3.4); c.lineTo(6, -6.4); c.lineTo(5.6, 0.6); c.closePath();
    c.fillStyle = '#ffcf4a';
    c.fill();
    line(c, [-5.8, -0.8, 5.6, -0.8], '#b8781a', 0.6);
    line(c, [-5.2, -1.6, -5.6, -5.2], '#fff4c0', 0.6);
    [[-6.4, -6.4], [-0.2, -8.4], [6, -6.4]].forEach(([px, py]) => circle(c, px, py, 0.8, '#fff3c0'));
    oval(c, -0.1, -2.6, 1.2, 1.5, '#d8343f');
    circle(c, -3.6, -1.9, 0.7, '#3a7ad8');
    circle(c, 3.4, -1.9, 0.7, '#3a9a58');
    if (XMAS) { box(c, -6.6, -0.2, 12.8, 2.2, 1.1, '#ffffff'); circle(c, -0.2, -9.4, 1.3, '#ffffff'); }
    c.restore();
    c.restore();
  }

  /* a cardinal: a crested red songbird, perched, hopping or fluttering. Faces right unless dir = -1. (x,y) = feet */
  function cardinal(c, x, y, t, s, o) {
    o = o || {};
    c.save();
    c.translate(x, y);
    c.scale(s * (o.dir || 1), s);
    const fly = !!o.fly, peck = !fly && (t % 3.2) > 2.7 ? Math.sin(((t % 3.2) - 2.7) * 12) * 0.35 : 0;
    const red = o.hen ? '#c98a5a' : '#d8262f', deep = o.hen ? '#8e5a36' : '#93141f';
    if (!fly) { line(c, [-0.8, 0, -1.2, -2.6], '#6a4a3a', 0.6); line(c, [1, 0, 0.8, -2.6], '#6a4a3a', 0.6); }
    c.rotate(fly ? -0.15 : peck);
    // tail
    poly(c, [-3, -4.6, -8.6, -2.6, -8.8, -1.2, -3.4, -3.2], deep);
    // body: a teardrop with a pointed tail end
    c.beginPath();
    c.moveTo(-4.4, -4); c.bezierCurveTo(-2.6, -1.4, 2.6, -1.4, 3.6, -4.4);
    c.bezierCurveTo(4.6, -7.6, 3.2, -9.8, 1.4, -9.8);
    c.bezierCurveTo(-0.8, -9.8, -2.4, -7.2, -4.4, -4);
    c.fillStyle = red; c.fill();
    // crest
    poly(c, [0.4, -9.4, -1.4, -12.6, 2, -10, 2.4, -9.2], red);
    // black mask and a stout orange beak
    poly(c, [2.1, -8.8, 4.4, -7.4, 3, -6, 1.6, -7.2], o.hen ? '#5a3a2a' : '#1c0e10');
    poly(c, [3.6, -8.4, 6, -7.4, 3.8, -6.3], '#ff9a2e');
    circle(c, 2.5, -8.2, 0.45, o.hen ? '#1c0e10' : '#ffffff');
    // wing: folded, or beating
    if (fly) {
      const f = Math.sin(t * 22);
      poly(c, [-2.2, -6.4, 1.6, -6.6, -1.2 - f, -11 - f * 3.4, -4 - f, -9.4 - f * 3], deep);
    } else {
      c.beginPath(); c.moveTo(-2.8, -6.4); c.quadraticCurveTo(0.6, -7.4, 2.2, -5.6); c.quadraticCurveTo(-0.6, -3.4, -4, -3.8); c.closePath();
      c.fillStyle = deep; c.fill();
    }
    c.restore();
  }

  /* a chipmunk: small, striped, no crown and no cape, peeking up and waving. Faces right unless dir = -1. (x,y) = feet */
  function chipmunk(c, x, y, t, s, o) {
    o = o || {};
    c.save();
    c.translate(x, y);
    c.scale(s * (o.dir || 1), s);
    const brown = '#a8693a', back = '#6a3a1e', pale = '#f6dcb4';
    // a thin upright tail, not the King's great plume
    c.beginPath();
    c.moveTo(-3, -1); c.quadraticCurveTo(-8.5, -3, -7.4, -10.5 + Math.sin(t * 6) * 0.6); c.quadraticCurveTo(-6.4, -12.6, -5.4, -10.6);
    c.quadraticCurveTo(-6, -4.6, -1.6, -2.2); c.closePath();
    c.fillStyle = back; c.fill();
    // body sitting up
    c.beginPath();
    c.moveTo(-3.6, 0); c.bezierCurveTo(-4.6, -5, -2.6, -9, 0.4, -9); c.bezierCurveTo(3.4, -9, 4.2, -4, 3.2, 0); c.closePath();
    c.fillStyle = brown; c.fill();
    c.beginPath(); c.moveTo(-0.6, -0.2); c.bezierCurveTo(-1.2, -4, 0.2, -7, 1.8, -7); c.bezierCurveTo(3.2, -6, 3.2, -2.5, 2.6, -0.2); c.closePath();
    c.fillStyle = pale; c.fill();
    // the stripes down the back: what makes him a chipmunk
    line(c, [-1.2, -8.6, -3, -4.6, -3.2, -1], '#2a160c', 0.7);
    line(c, [-2.3, -8, -3.9, -4.6], pale, 0.5);
    // head
    c.beginPath();
    c.moveTo(-2.6, -9.4); c.bezierCurveTo(-3, -13, 0.8, -14.6, 3, -13.2); c.bezierCurveTo(4.6, -12.4, 5.6, -11, 5.2, -10);
    c.bezierCurveTo(4.6, -8.6, 2, -8, -2.6, -9.4); c.fillStyle = brown; c.fill();
    poly(c, [-1.6, -13.2, -1.2, -15.6, 0.4, -13.8], brown);
    // a happy face, with no stripe on it: across the eye it read as a frown
    circle(c, 3.3, -9.8, 1.25, pale);                       // muzzle
    circle(c, 2.3, -11.8, 0.95, '#fff8ea');
    circle(c, 2.5, -11.75, 0.68, '#140a06');
    circle(c, 2.72, -12.02, 0.26, '#ffffff');
    circle(c, 1.2, -10.1, 0.7, 'rgba(255,110,120,.6)');     // rosy cheek
    c.beginPath(); c.moveTo(2.6, -10); c.quadraticCurveTo(3.6, -8.1, 4.9, -9.8); c.closePath();   // smile
    c.fillStyle = '#6a2030'; c.fill();
    circle(c, 5.3, -10.4, 0.45, '#2a1526');
    // little arm: waving or clasped
    const wave = o.wave ? Math.sin(t * 10) * 0.6 : 0;
    line(c, [1.4, -6.6, 3.4 + wave, o.wave ? -10.4 : -5.2], brown, 1.1);
    c.restore();
  }

  /* ---------- the storybook finish: inked, shaded foreground over soft painted distance ---------- */
  const INK = '#2a1526';
  const pool = [];
  function scratch(i, w, h) {
    const c = pool[i] || (pool[i] = document.createElement('canvas'));
    if (c.width < w || c.height < h) { c.width = Math.max(c.width, w); c.height = Math.max(c.height, h); }
    const x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, c.width, c.height);
    return x;
  }
  /* Draws `paint` (in world units, inside the box bx,by,bw,bh) with top light, bottom shade and an ink outline. */
  function inked(dst, scale, bx, by, bw, bh, paint, o) {
    o = o || {};
    const pad = 2, w = Math.ceil((bw + pad * 2) * scale), h = Math.ceil((bh + pad * 2) * scale);
    const art = scratch(0, w, h);
    art.setTransform(scale, 0, 0, scale, (pad - bx) * scale, (pad - by) * scale);
    paint(art);
    art.setTransform(1, 0, 0, 1, 0, 0);
    art.globalCompositeOperation = 'source-atop';
    const g = art.createLinearGradient(0, 0, w * 0.35, h);
    const k = o.shade === undefined ? 1 : o.shade;
    g.addColorStop(0, `rgba(255,244,205,${0.34 * k})`);
    g.addColorStop(0.45, 'rgba(255,244,205,0)');
    g.addColorStop(1, `rgba(40,10,60,${0.34 * k})`);
    art.fillStyle = g;
    art.fillRect(0, 0, w, h);
    const ink = scratch(1, w, h);
    ink.drawImage(art.canvas, 0, 0, w, h, 0, 0, w, h);
    ink.globalCompositeOperation = 'source-in';
    const r = (o.width || 0.75), dx = Math.round((bx - pad) * scale) / scale, dy = Math.round((by - pad) * scale) / scale, dw = w / scale, dh = h / scale;
    ink.fillStyle = o.ink || INK;
    ink.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) dst.drawImage(ink.canvas, 0, 0, w, h, dx + Math.cos(i * TAU / 8) * r, dy + Math.sin(i * TAU / 8) * r, dw, dh);
    dst.drawImage(art.canvas, 0, 0, w, h, dx, dy, dw, dh);
  }

  const MOOD = {
    village: { haze: '255,205,170', vignette: '70,30,60', leaf: '#2c3a2a' },
    woods:   { haze: '150,215,175', vignette: '5,30,30', leaf: '#0b231d' },
    fields:  { haze: '215,235,255', vignette: '40,40,90', leaf: '#5d5418' },
    cavern:  { haze: '110,110,220', vignette: '4,2,20', leaf: '#0d0a22' },
    castle:  { haze: '120,110,190', vignette: '10,4,24', leaf: '#181026' }
  };

  let grain = null;
  function paperGrain() {
    if (grain) return grain;
    grain = document.createElement('canvas');
    grain.width = grain.height = 160;
    const x = grain.getContext('2d'), img = x.createImageData(160, 160), r = rng(99);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = r() < 0.5 ? 0 : 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = r() * 16;
    }
    x.putImageData(img, 0, 0);
    return grain;
  }

  /* loose brush dabs and haze push the distance back */
  function soften(c, r, land) {
    const m = MOOD[land];
    for (let i = 0; i < 240; i++) {
      oval(c, r() * W, r() * GY, 5 + r() * 16, 1.2 + r() * 3, r() < 0.5 ? 'rgba(255,250,230,.028)' : 'rgba(30,10,50,.028)', -0.35 + r() * 0.2);
    }
    // the scenery is quieter than anything you can touch: a little less colour, and more haze near the path
    c.globalCompositeOperation = 'saturation';
    c.fillStyle = 'rgba(128,128,128,.3)';
    c.fillRect(0, 0, W, GY);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = lin(c, 0, 80, 0, GY, ['rgba(' + m.haze + ',0)', 'rgba(' + m.haze + ',.18)', 'rgba(' + m.haze + ',.34)']);
    c.fillRect(0, 80, W, GY - 80);
  }

  /* darkening at the top and bottom only, so the picture looks right however the upright view crops it */
  function finish(c, scale, land) {
    const m = MOOD[land];
    c.fillStyle = lin(c, 0, 0, 0, H, ['rgba(' + m.vignette + ',.3)', 'rgba(' + m.vignette + ',0)', 'rgba(' + m.vignette + ',0)', 'rgba(' + m.vignette + ',.3)']);
    c.fillRect(0, 0, W, H);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = c.createPattern(paperGrain(), 'repeat');
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.restore();
  }

  /* grass lip along solid ground, bending away from the hero */
  function tufts(c, land, solids, t, hx, hy) {
    if (land === 'cavern' || land === 'castle') return;
    const col = land === 'fields' ? ['#e8cf58', '#b79a2c'] : ['#86b84c', '#4f7f34'];
    const gap = XMAS ? 18 : 9;
    for (const s of solids) {
      if (s.thin) continue;
      for (let x = Math.ceil(Math.max(0, s.x + 2) / gap) * gap; x < Math.min(W, s.x + s.w - 2); x += gap) {
        const k = (x * 37) % 11;
        const near = Math.abs(hy - s.y) < 4 ? Math.max(0, 1 - Math.abs(x - hx) / 14) : 0;
        const lean = Math.sin(t * 1.7 + x * 0.09) * 1.1 + (x < hx ? -1 : 1) * near * 3;
        for (let i = -1; i <= 1; i++) line(c, [x + i * 1.6, s.y + 1.5, x + i * 2.4 + lean, s.y - 1.6 - (k % 3) * 0.7 + Math.abs(i)], col[(k + i + 3) % 2], 0.9);
      }
    }
  }

  /* dark leaves or stones framing the bottom corners, always below the ground line */
  function foreground(c, land, t) {
    const col = MOOD[land].leaf, rock = land === 'cavern' || land === 'castle';
    [[2, 1], [W - 2, -1]].forEach(([x, dir], n) => {
      if (rock) {
        poly(c, [x - dir * 4, H + 4, x, H - 17, x + dir * 13, H - 11, x + dir * 21, H - 15, x + dir * 34, H + 4], col);
        return;
      }
      for (let i = 0; i < 6; i++) {
        const sway = Math.sin(t * 1.3 + i + n * 2) * 0.05;
        const ang = -1.45 + i * 0.27 + sway, len = 20 + (i % 3) * 5;
        const ex = x + dir * Math.cos(ang) * len, ey = H + 3 + Math.sin(ang) * len;
        c.beginPath();
        c.moveTo(x - dir * 2, H + 4);
        c.quadraticCurveTo((x + ex) / 2 - dir * 5, (H + ey) / 2 - 4, ex, ey);
        c.quadraticCurveTo((x + ex) / 2 + dir * 5, (H + ey) / 2 + 3, x + dir * 5, H + 4);
        c.fillStyle = col;
        c.fill();
      }
    });
  }

  root.Art = { xmas: XMAS, newyear: NEWYEAR, hat: XMAS ? true : NEWYEAR ? 'party' : false, fireworks, birds: () => scene.birds, inked, tufts, foreground, paintScreen, live, folk, hawk, bat, spider, squirrel, cardinal, chipmunk, cloud, glow, halo, circle, oval, box, poly, line, rng };
})(this);
