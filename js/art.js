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
  const SNOW = '#f4f8ff';
  const OUTDOOR = { village: 1, woods: 1, fields: 1 };

  function rng(seed) {
    let s = seed % 2147483647 || 1;
    return () => (s = s * 16807 % 2147483647) / 2147483647;
  }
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
  let scene = { lights: [], smoke: [], windmill: null, falls: null, birds: [] };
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

  /* ---------- backgrounds (painted once per screen, then cached) ---------- */
  /* a wavy skyline; returns the height of its top edge at any x so things can stand on it */
  function ridge(c, r, base, amp, step, color) {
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
    return (x) => {
      for (let i = 2; i < pts.length; i += 2) {
        if (pts[i] >= x) { const k = (x - pts[i - 2]) / (pts[i] - pts[i - 2]); return pts[i - 1] + (pts[i + 1] - pts[i - 1]) * k - 1.5; }
      }
      return base;
    };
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
  function pine(c, x, base, h, color) {
    for (let i = 0; i < 3; i++) {
      const y = base - h * 0.28 * i, w = h * (0.34 - i * 0.07);
      poly(c, [x - w, y, x, y - h * 0.52, x + w, y], color);
      if (XMAS) poly(c, [x - w * 0.55, y - h * 0.2, x, y - h * 0.52, x + w * 0.55, y - h * 0.2, x + w * 0.2, y - h * 0.26, x, y - h * 0.22, x - w * 0.2, y - h * 0.26], 'rgba(244,248,255,.75)');
    }
  }
  function broadTree(c, r, x, base, h, trunk, leaves) {
    poly(c, [x - h * 0.07, base, x - h * 0.035, base - h * 0.6, x + h * 0.035, base - h * 0.6, x + h * 0.08, base], trunk);
    line(c, [x, base - h * 0.45, x - h * 0.16, base - h * 0.66], trunk, h * 0.035);
    line(c, [x + h * 0.01, base - h * 0.5, x + h * 0.18, base - h * 0.7], trunk, h * 0.03);
    canopy(c, r, x + (r() - 0.5) * h * 0.08, base - h * 0.76, h * 0.42, h * 0.28, [leaves[0], leaves[1] || leaves[0], 'rgba(25,45,35,.28)']);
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
  function treeHouse(c, x, base, s) {
    const k = (v) => v * s;
    box(c, x - k(14), base - k(46), k(28), k(46), k(8), lin(c, x - k(14), 0, x + k(14), 0, ['#9a6446', '#5d3626']));
    for (let i = 1; i < 5; i++) line(c, [x - k(12), base - k(i * 9), x + k(12), base - k(i * 9)], 'rgba(50,25,12,.16)', 0.6);
    // chimney, with smoke drawn live
    box(c, x + k(7), base - k(64), k(5), k(12), k(1), '#7a5a50');
    box(c, x + k(6.2), base - k(65), k(6.6), k(2.4), k(1), '#5d4038');
    scene.smoke.push({ x: x + k(9.5), y: base - k(66), s });
    // acorn-cap roof with a scaled pattern
    c.beginPath();
    c.ellipse(x, base - k(44), k(21), k(17), 0, Math.PI, TAU);
    c.fillStyle = lin(c, 0, base - k(62), 0, base - k(44), ['#d8995a', '#8d5229']);
    c.fill();
    c.strokeStyle = 'rgba(80,40,15,.32)';
    c.lineWidth = 0.6;
    for (let row = 0; row < 4; row++) {
      const dy = 3 + row * 3.6, half = 20 * Math.sqrt(Math.max(0, 1 - (dy / 17) * (dy / 17)));
      for (let xx = -half + 2 + (row % 2) * 2; xx < half - 1; xx += 4) { c.beginPath(); c.arc(x + k(xx), base - k(44 + dy), k(2), 0.2, Math.PI - 0.2); c.stroke(); }
    }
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
    line(c, [x, base - k(60), x - k(3), base - k(68)], '#5d3626', k(2));
    // window with a flower box
    halo(c, x, base - k(28), k(15), 'rgba(255,200,90,.55)');
    circle(c, x, base - k(28), k(5.2), '#ffd77a');
    line(c, [x - k(5), base - k(28), x + k(5), base - k(28)], '#6b3d24', k(0.9));
    line(c, [x, base - k(33), x, base - k(23)], '#6b3d24', k(0.9));
    box(c, x - k(7), base - k(22.5), k(14), k(3), k(1), '#6b3d24');
    [['#ff8aa8', -4.5], ['#ffe27a', 0], ['#ff8aa8', 4.5]].forEach(([col, dx]) => circle(c, x + k(dx), base - k(23.5), k(1.5), col));
    // round door
    box(c, x - k(5), base - k(14), k(10), k(14), [k(5), k(5), 0, 0], '#3b2119');
    line(c, [x, base - k(13), x, base], 'rgba(0,0,0,.3)', 0.5);
    circle(c, x + k(2.6), base - k(6.5), k(0.9), '#f1c66a');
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

  function crystals(c, x, y, s, pal) {
    halo(c, x, y - 6 * s, 22 * s, pal.glow);
    [[-5, 0.65, -0.35], [5, 0.75, 0.3], [0, 1, 0]].forEach(([dx, h, lean]) => {
      // gem columns with short blunt tips, so they never read as the floor spikes
      const bx = x + dx * s, top = y - 17 * s * h, tx = bx + lean * 7 * s, sh = 3 * s, mid = top + 5 * s;
      poly(c, [bx - sh, y, tx - sh, mid, tx, top, tx + sh, mid, bx + sh, y], pal.dark);
      poly(c, [bx - sh, y, tx - sh, mid, tx, top, tx, mid + 1 * s, bx, y], pal.light);
    });
  }
  const GEMS = XMAS
    ? [{ glow: 'rgba(255,90,110,.32)', light: '#ff9aa6', dark: '#c23a52' }, { glow: 'rgba(110,255,150,.3)', light: '#a8ffc0', dark: '#2f9a58' }, { glow: 'rgba(255,215,90,.3)', light: '#fff0a8', dark: '#c99a2e' }]
    : [{ glow: 'rgba(90,230,255,.3)', light: '#b8f4ff', dark: '#3aa6c8' }, { glow: 'rgba(255,130,230,.3)', light: '#ffc4f2', dark: '#b8549e' }];

  const BACKDROP = {
    village(c, r, n) {
      sky(c, ['#3d5a8f', '#8d78ab', '#eaa08c', '#ffdca2']);
      if (XMAS) for (let i = 0; i < 26; i++) circle(c, r() * W, r() * 60, 0.35 + r() * 0.5, 'rgba(255,250,230,.8)');
      halo(c, 250, 116, 110, 'rgba(255,226,160,.8)');
      circle(c, 250, 116, 15, '#fff1c0');
      cloud(c, 58, 44, 1.25, 'rgba(255,222,205,.8)', 'rgba(150,105,160,.5)');
      cloud(c, 176, 26, 0.8, 'rgba(255,222,205,.7)', 'rgba(150,105,160,.45)');
      const far = ridge(c, r, 124, 24, 40, XMAS ? '#b9b2d2' : '#a08cb4');
      keepSil(c, 302, far(302) + 3, 0.36, XMAS ? '#9d93bd' : '#8a77a8', 'rgba(255,220,140,.9)');
      ridge(c, r, 144, 16, 30, XMAS ? '#a9b9b6' : '#7b9281');
      for (let i = 0; i < 10; i++) broadTree(c, r, r() * W, GY, 34 + r() * 28, '#6a6060', ['#6f8f74', '#7f9c7d', '#65846c']);
      treeHouse(c, 226, GY - 8, 0.55);
      c.fillStyle = lin(c, 0, 110, 0, GY, ['rgba(255,214,180,0)', 'rgba(255,214,180,.35)']);
      c.fillRect(0, 110, W, GY - 110);
      treeHouse(c, 42, GY, 1.15);
      treeHouse(c, 106, GY, 0.8);
      treeHouse(c, 282, GY, 0.95);
      // cardinals perched on the rooftops (no hawks fly in Acorn Hollow)
      scene.birds.push({ x: 33, y: GY - 68.6, dir: 1 }, n === 0 ? { x: 157, y: GY - 26.4, dir: -1 } : { x: 290, y: GY - 56.5, dir: -1 });
    },

    woods(c, r, n) {
      sky(c, XMAS ? ['#16303f', '#3a6b6a', '#a9cdb8', '#e8f2e4'] : ['#0e2a33', '#245a50', '#8fc07c', '#d9eb9a']);
      halo(c, 170, 60, 150, 'rgba(230,255,190,.4)');
      // far trunks fading into mist
      for (let i = 0; i < 20; i++) {
        const x = r() * W, w = 2 + r() * 3;
        poly(c, [x - w / 2, -5, x + w / 2, -5, x + w / 2 + 1, GY, x - w / 2 - 1, GY], 'rgba(90,150,128,.55)');
      }
      c.fillStyle = lin(c, 0, 70, 0, GY, ['rgba(210,245,205,0)', 'rgba(210,245,205,.45)']);
      c.fillRect(0, 70, W, GY - 70);
      const mark = n % 4;
      for (let i = 0; i < 15; i++) pine(c, r() * W, GY - 6, 54 + r() * 46, XMAS ? '#3f6f66' : '#356a5a');
      if (mark === 1) {
        // a waterfall far back, tumbling off a mossy cliff
        poly(c, [96, GY, 104, 70, 124, 52, 150, 48, 176, 54, 196, 72, 204, GY], '#5f8f80');
        poly(c, [104, 70, 124, 52, 150, 48, 176, 54, 196, 72, 180, 66, 150, 60, 122, 64], '#7fb39a');
        box(c, 140, 50, 22, GY - 50, 4, 'rgba(225,250,255,.75)');
        scene.falls = { x: 140, w: 22, y0: 52, y1: GY - 8 };
        oval(c, 151, GY - 10, 30, 8, 'rgba(240,255,255,.55)');
      } else if (mark === 2) {
        // old standing stones, carved with glowing spirals
        [[128, 22, 9], [152, 30, 10], [178, 26, 9], [202, 20, 8]].forEach(([x, h, w]) => {
          box(c, x - w / 2, 150 - h, w, h + 8, 3, '#7d9a92');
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
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const x = 50 + r() * 250;
        poly(c, [x, -5, x + 16, -5, x - 28, GY, x - 74, GY], 'rgba(160,200,120,.07)');
      }
      c.globalCompositeOperation = 'source-over';
      // near trunks with flared roots
      const trunks = mark === 0 ? [24, 120] : mark === 1 ? [30, 280] : [40, 250, 300];
      trunks.forEach((x) => {
        const w = 8 + r() * 6;
        poly(c, [x - w / 2, -5, x + w / 2, -5, x + w / 2 + 1, GY - 12, x + w / 2 + 8, GY + 1, x - w / 2 - 8, GY + 1, x - w / 2 - 1, GY - 12],
          lin(c, x - w / 2, 0, x + w / 2, 0, ['#3a2c24', '#1d1612']));
        for (let i = 0; i < 4; i++) { const bx = x - w / 2 + 2 + r() * (w - 4); line(c, [bx, 10 + r() * 30, bx + (r() - 0.5) * 2, 70 + r() * 70], 'rgba(0,0,0,.25)', 0.7); }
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
          lin(c, x - w / 2, 0, x + w / 2, 0, ['#4a382d', '#241b16']));
        for (let i = 0; i < 6; i++) { const bx = x - w / 2 + 3 + i * 6; line(c, [bx, 0, bx + 1, 90 + i * 6], 'rgba(0,0,0,.22)', 0.8); }
        halo(c, x, GY - 12, 26, 'rgba(255,190,90,.45)');
        box(c, x - 7, GY - 22, 14, 22, [7, 7, 0, 0], '#ffcf7a');
        box(c, x - 5, GY - 20, 10, 20, [5, 5, 0, 0], '#ffe6a6');
        halo(c, x + 2, GY - 58, 12, 'rgba(255,200,100,.45)');
        circle(c, x + 2, GY - 58, 5.8, '#3a2a20');
        circle(c, x + 2, GY - 58, 4.4, '#ffd77a');
        line(c, [x - 2.4, GY - 58, x + 6.4, GY - 58], '#3a2a20', 0.9);
        line(c, [x + 2, GY - 62.4, x + 2, GY - 53.6], '#3a2a20', 0.9);
        if (XMAS) stringLights(c, x - 13, GY - 24, x + 13, GY - 24, -9, 7);
      }
      // canopy overhead
      // three layers of leaves hanging in a ragged edge, darkest nearest
      [['#1d4a3e', 30, 12], ['#15392f', 22, 10], ['#0d2a25', 14, 9]].forEach(([col, base, amp], layer) => {
        c.beginPath();
        c.moveTo(-12, -10);
        let px = -12, py = base;
        c.lineTo(px, py);
        for (let x = -12; x <= W + 24; x += 12 + layer * 3) {
          const ny = base - r() * amp, tip = base + 3 + r() * amp * 0.6;
          c.quadraticCurveTo(x + 3, tip, x + 6, ny + 4);   // a hanging point of leaves
          c.quadraticCurveTo(x + 9, ny, x + 12 + layer * 3, ny + 2);
          px = x; py = ny;
        }
        c.lineTo(W + 24, -10);
        c.closePath();
        c.fillStyle = col;
        c.fill();
      });
    },

    fields(c, r, n, total) {
      sky(c, XMAS ? ['#4f86bf', '#a9cbe6', '#f3f0de'] : ['#2c79c0', '#86c3e6', '#f7ecc0']);
      halo(c, 60, 40, 70, 'rgba(255,245,200,.9)');
      circle(c, 60, 40, 11, '#fffbe2');
      cloud(c, 200, 70, 0.6, 'rgba(255,255,255,.55)', 'rgba(150,170,210,.35)');
      const far = ridge(c, r, 122, 28, 60, XMAS ? '#cbd8e6' : '#8daec6');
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
      // patchwork fields with hedgerows
      ridge(c, r, 142, 20, 46, XMAS ? '#e3eaee' : '#a3c165');
      c.save();
      c.clip();
      const patch = XMAS ? ['#eef3f6', '#dbe5e6', '#e6edf1', '#d3dfe0'] : ['#b5cd6c', '#93b257', '#c8c46a', '#a7bd5c'];
      for (let i = 0; i < 9; i++) {
        const x0 = -30 + i * 42, sl = 14 + (i % 3) * 6;
        poly(c, [x0, 96, x0 + 42, 96, x0 + 42 - sl, GY, x0 - sl, GY], patch[i % patch.length]);
        if (!XMAS) for (let k = 1; k < 6; k++) line(c, [x0 + k * 7, 96, x0 + k * 7 - sl, GY], 'rgba(60,80,20,.08)', 0.6);
      }
      // hedgerows between the fields
      for (let i = 0; i < 9; i++) {
        const x0 = -30 + i * 42, sl = 14 + (i % 3) * 6;
        line(c, [x0, 96, x0 - sl * 0.5, 96 + (GY - 96) * 0.5, x0 - sl, GY], XMAS ? '#8fa486' : '#5d7a35', 2.6);
        line(c, [x0 + 0.6, 96, x0 - sl * 0.5 + 0.6, 96 + (GY - 96) * 0.5], XMAS ? 'rgba(244,248,255,.7)' : 'rgba(150,190,90,.6)', 0.8);
      }
      c.restore();
      if (mark === 0) {
        // a windmill; its sails turn live
        const mx = 232, my = 106;
        poly(c, [mx - 11, 148, mx - 6, my, mx + 6, my, mx + 11, 148], '#e3d5b0');
        line(c, [mx - 2, 116, mx + 2, 116], '#9a7f5a', 2);
        box(c, mx - 3, 138, 6, 10, [3, 3, 0, 0], '#7a5a3c');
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
      ridge(c, r, 160, 12, 38, XMAS ? '#e7d79a' : '#c9b548');
      for (let i = 0; i < 200; i++) {
        const x = r() * W, y = 152 + r() * 16;
        line(c, [x, y, x + (r() - 0.3) * 3, y - 3 - r() * 4], r() < 0.5 ? '#e3cd62' : '#a99234', 0.8);
      }
    },

    cavern(c, r, n) {
      c.fillStyle = lin(c, 0, 0, 0, H, ['#100d26', '#272152', '#15112e']);
      c.fillRect(0, 0, W, H);
      const wall = ridge(c, r, 100, 40, 30, '#1f1a44');
      const mark = n % 4;
      if (mark === 0) {
        // a still underground lake with the crystals' light on it
        box(c, -5, 120, W + 10, 14, 0, '#2a2f6a');
        for (let i = 0; i < 14; i++) line(c, [r() * W, 124 + r() * 8, r() * W, 124 + r() * 8], 'rgba(170,220,255,.18)', 0.6);
        halo(c, 200, 126, 60, 'rgba(120,200,255,.18)');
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
        line(c, [x - w * 0.3, 0, x - w * 0.2, 150], 'rgba(160,150,255,.12)', 2);
        crystals(c, x + w * 0.4, 76 + i * 10, 0.55, GEMS[i % GEMS.length]);
      });
      const floor = ridge(c, r, 150, 18, 22, '#2d2559');
      // gems near the path are kept faint, so nothing pointed in the scenery looks like the floor spikes
      c.globalAlpha = 0.5;
      for (let i = 0; i < 5; i++) {
        const x = 20 + i * 70 + r() * 30;
        crystals(c, x, floor(x) + 2, 0.55 + r() * 0.3, GEMS[i % GEMS.length]);
      }
      c.globalAlpha = 1;
      for (let i = 0; i < 22; i++) {
        const x = i * 16 + r() * 10, h = 12 + r() * 30;
        poly(c, [x - 8 - r() * 5, -4, x, h, x + 8 + r() * 5, -4], i % 2 ? '#0d0a20' : '#171231');
        line(c, [x - 3, 2, x - 0.5, h - 4], 'rgba(150,140,255,.12)', 1);
      }
    },

    castle(c, r, n, total, hall) {
      c.fillStyle = lin(c, 0, 0, 0, H, ['#1d1830', '#453a58', '#2b2339']);
      c.fillRect(0, 0, W, H);
      for (let y = 0; y < GY; y += 14) {
        for (let x = (y / 14 % 2) * -14; x < W; x += 28) box(c, x + 1, y + 1, 26, 12, 2, `rgba(${170 + r() * 50},150,200,${0.05 + r() * 0.08})`);
      }
      const pillars = hall ? [110, 220] : [100, 220];
      pillars.forEach((x) => {
        c.fillStyle = lin(c, x - 8, 0, x + 8, 0, ['#5a4d70', '#3c3150']);
        c.fillRect(x - 8, 0, 16, GY);
        box(c, x - 11, 6, 22, 5, 1.5, '#6a5c80');
        line(c, [x - 4, 12, x - 4, GY], 'rgba(255,255,255,.07)', 1.5);
      });
      // the torches' warm pools of light are painted once here; only their flames move
      c.globalCompositeOperation = 'lighter';
      [22, 190, 306].forEach((x) => halo(c, x, 104, 35, 'rgba(255,140,50,.24)'));
      c.globalCompositeOperation = 'source-over';
      const windows = hall ? [50, 170, 270] : [40, 280];
      windows.forEach((x) => {
        c.beginPath();
        c.moveTo(x - 15, 96);
        c.lineTo(x - 15, 52);
        c.arc(x, 52, 15, Math.PI, TAU);
        c.lineTo(x + 15, 96);
        c.fillStyle = lin(c, 0, 36, 0, 96, ['#0c1440', '#3b5c9c']);
        c.fill();
        c.strokeStyle = '#6d5f86';
        c.lineWidth = 3;
        c.stroke();
        circle(c, x + 4, 52, 6, '#eef2ff');
        circle(c, x + 7, 50, 5, '#14204e');
        for (let i = 0; i < 7; i++) circle(c, x - 11 + r() * 22, 58 + r() * 30, 0.6, '#cfd8ff');
        if (XMAS) for (let i = 0; i < 9; i++) circle(c, x - 12 + r() * 24, 40 + r() * 54, 0.7, '#ffffff');
        line(c, [x, 38, x, 96], '#6d5f86', 1.5);
        // curtains tied back
        poly(c, [x - 19, 34, x - 9, 34, x - 13, 70, x - 11, 98, x - 19, 98], '#8e2b3e');
        poly(c, [x + 19, 34, x + 9, 34, x + 13, 70, x + 11, 98, x + 19, 98], '#8e2b3e');
        line(c, [x - 17, 70, x - 12, 70], '#f6c86a', 1.4);
        line(c, [x + 17, 70, x + 12, 70], '#f6c86a', 1.4);
        line(c, [x - 21, 34, x + 21, 34], '#c9a24a', 1.6);
        c.globalCompositeOperation = 'lighter';
        poly(c, [x - 13, 96, x + 13, 96, x - 10, GY, x - 62, GY], 'rgba(90,120,210,.07)');
        c.globalCompositeOperation = 'source-over';
      });
      pillars.forEach((x) => {
        poly(c, [x - 9, 14, x + 9, 14, x + 9, 58, x, 51, x - 9, 58], '#7c2745');
        line(c, [x - 9, 15, x + 9, 15], '#f6c86a', 1);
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
        for (let i = 0; i < 9; i++) line(c, [x - 20 + i * 5, 89, x - 20 + i * 5, 93], '#f6c86a', 1);
        squirrel(c, x - 4, 72, 0, 0.88);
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

  /* ground, pits and ledges: [grass lip, soil top, soil deep] */
  const GROUND = {
    village: ['#7a9a4a', '#6d4a33', '#3d281e'],
    woods: ['#4f8a46', '#4a3528', '#241a15'],
    fields: ['#c6b03e', '#8a6236', '#4a3320'],
    cavern: ['#6a5fa8', '#342d5e', '#17132e'],
    castle: ['#8d81a6', '#4b4162', '#241e34']
  };

  function paintSolid(c, r, land, s) {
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
            box(c, x + 0.8, y + 0.8, 24.4, 7.4, 1.5, row % 2 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.08)');
            line(c, [x + 2, y + 1.6, x + 22, y + 1.6], 'rgba(255,255,255,.08)', 0.6);
          }
        }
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
          for (let i = 0; i < s.w / 70; i++) {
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
      c.restore();
      if (land === 'castle') {
        box(c, s.x - 1, s.y - 1, s.w + 2, 4.5, 1, col[0]);
        line(c, [s.x + 1, s.y, s.x + s.w - 1, s.y], 'rgba(255,255,255,.3)', 0.6);
      } else {
        box(c, s.x - 1, s.y - 1, s.w + 2, 4.5, 2, col[0]);
        for (let x = s.x + 2; x < s.x + s.w - 1; x += 4.5) oval(c, x, s.y + 3.2, 2.2, 1 + ((x * 7) % 3) * 0.35, col[0]);
        if (land !== 'cavern' && land !== 'fields') {
          for (let i = 0; i < s.w / 40; i++) circle(c, s.x + 5 + r() * (s.w - 10), s.y, 1.3, ['#ffe27a', '#ffffff', '#ff9bb8'][i % 3]);
        }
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
      box(c, s.x, s.y, s.w, 5, 1.5, lin(c, 0, s.y, 0, s.y + 5, ['#b98352', '#6e4527']));
      [s.x + 6, s.x + s.w - 6].forEach((x) => poly(c, [x - 2, s.y + 5, x + 2, s.y + 5, x - 2, s.y + 13], '#54341f'));
      for (let i = 0; i < 2; i++) {
        const x = s.x + 11 + r() * (s.w - 24);
        c.globalAlpha = 0.45;       // bottles hang under the shelf line so they never read as obstacles
        box(c, x, s.y + 6, 4, 7, 1.5, ['#6fd6b0', '#d77ac8', '#e8c25a'][Math.floor(r() * 3)]);
        c.globalAlpha = 1;
      }
    } else {                        // table, bench, stool
      const top = k === 'table' ? '#a96c3f' : '#8f5c38';
      box(c, s.x, s.y, s.w, 5, 2, top);
      line(c, [s.x + 3, s.y + 1.5, s.x + s.w - 3, s.y + 1.5], 'rgba(255,230,180,.4)', 1);
      [s.x + 4, s.x + s.w - 7].forEach((x) => box(c, x, s.y + 5, 3, GY - s.y - 5, 1, '#5b3822'));
      box(c, s.x + 4, s.y + (GY - s.y) * 0.6, s.w - 8, 2, 1, '#4a2d1b');
    }
  }

  function paintHazard(c, r, land, z) {
    const x = z.x, w = z.w, h = z.h, cx = x + w / 2;
    oval(c, cx, GY + 1, w * 0.65, 2.4, 'rgba(0,0,0,.28)');
    if (z.kind === 'fence') {
      [x, x + w - 2.6].forEach((px) => {
        poly(c, [px, GY + 2, px, GY - h + 2, px + 1.3, GY - h, px + 2.6, GY - h + 2, px + 2.6, GY + 2], '#c89a63');
        line(c, [px + 0.6, GY - h + 3, px + 0.6, GY], '#e7c694', 0.7);
      });
      [GY - h + 5, GY - 5].forEach((y) => box(c, x - 1, y, w + 2, 2.4, 1, '#9c6f43'));
    } else if (z.kind === 'mound') {
      c.beginPath();
      c.ellipse(cx, GY + 1, w / 2, h + 1, 0, Math.PI, TAU);
      c.fillStyle = lin(c, 0, GY - h, 0, GY, ['#b47a45', '#69442a']);
      c.fill();
      for (let i = 0; i < 6; i++) oval(c, cx + (r() - 0.5) * w * 0.55, GY - 3 - r() * h * 0.55, 1.4, 0.9, 'rgba(255,220,170,.35)');
      for (let i = 0; i < 6; i++) circle(c, cx + (r() - 0.5) * w * 0.6, GY - 2 - r() * h * 0.6, 0.7, '#3f2818');
    } else if (z.kind === 'bramble') {
      // a dark tangle of thorny canes, with pale thorns and red berries: plainly prickly on any ground
      for (let i = 0; i < w / 3.5; i++) {
        const bx = x + 2 + r() * (w - 4);
        line(c, [bx, GY + 1, bx + (r() - 0.5) * 10, GY - h * (0.55 + r() * 0.45), bx + (r() - 0.5) * 12, GY - h * 0.35], i % 2 ? '#3e1a30' : '#5a2442', 1.9);
      }
      for (let i = 0; i < w / 2; i++) {
        const bx = x + 1.5 + r() * (w - 3), by = GY - 1 - r() * (h - 1), a = r() * TAU;
        poly(c, [bx - Math.sin(a) * 1.1, by + Math.cos(a) * 1.1, bx + Math.cos(a) * 3, by + Math.sin(a) * 3, bx + Math.sin(a) * 1.1, by - Math.cos(a) * 1.1], '#fff0dc');
      }
      for (let i = 0; i < w / 7; i++) circle(c, x + 3 + r() * (w - 6), GY - 2 - r() * (h - 4), 1.2, '#e0283c');
    } else if (z.kind === 'spikes') {
      [[-0.5, 0.6], [w * 0.55, 0.7], [w * 0.1, 1]].forEach(([dx, s]) => {
        const bx = x + dx, bw = w * 0.62;
        poly(c, [bx, GY + 1, bx + bw / 2, GY - h * s, bx + bw, GY + 1], lin(c, bx, 0, bx + bw, 0, ['#ffffff', '#c6bdff', '#6a5cb8']));
        line(c, [bx + bw * 0.38, GY - 1, bx + bw / 2 - 0.3, GY - h * s + 3], 'rgba(255,255,255,.9)', 0.6);
      });
    } else if (z.kind === 'candles') {
      box(c, x, GY - 3, w, 3, 1, '#b99335');
      for (let i = 0; i < 3; i++) {
        const px = x + 2 + i * (w - 4) / 2, top = GY - (i === 1 ? h - 5 : h - 8);
        box(c, px - 1.4, top, 2.8, GY - 3 - top, 1, '#f1e8d0');
      }
    } else if (z.kind === 'skull') {
      // a prickly thistle in a pot: plainly not for stepping on
      box(c, cx - 4.5, GY - 6, 9, 6, [0, 0, 2.5, 2.5], '#c4643c');
      box(c, cx - 5.5, GY - 7.5, 11, 2.5, 1, '#d97a4a');
      line(c, [cx - 2, GY - 7.5, cx - 3.5, GY - 10.5], '#5f8a3a', 1.2);
      line(c, [cx + 2, GY - 7.5, cx + 3, GY - 10], '#5f8a3a', 1.2);
      oval(c, cx, GY - 10, 3.4, 2.4, '#7aa548');
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + 0.25 + i * 0.45;
        line(c, [cx + Math.cos(a) * 2, GY - 12 + Math.sin(a) * 1.5, cx + Math.cos(a) * 4.5, GY - 12 + Math.sin(a) * 2.6], '#b678e0', 1);
      }
      oval(c, cx, GY - 12, 2.4, 1.6, '#c58cf0');
    }
  }

  function paintScreen(canvas, scale, route, idx, solids) {
    const c = canvas.getContext('2d');
    const { land, screen } = route[idx];
    const r = rng(idx * 977 + 31 + land.id.length * 57);
    let n = 0, total = 0;
    route.forEach((e, i) => { if (e.land === land) { total++; if (i < idx) n++; } });
    scene = { lights: [], smoke: [], windmill: null, falls: null, birds: [] };
    c.setTransform(scale, 0, 0, scale, 0, 0);
    BACKDROP[land.id](c, r, n, total, !!screen.goal);
    if (screen.sign) {
      // the signpost stands back in the scenery, softer than the fence ahead, so it never reads as a hurdle
      inked(c, scale, 132, GY - 32, 44, 34, (k) => {
        box(k, 150, GY - 17, 2.5, 17, 1, '#6b4428');
        poly(k, [138, GY - 25, 162, GY - 25, 169, GY - 20, 162, GY - 15, 138, GY - 15], '#c49258');
        if (XMAS) box(k, 137.5, GY - 26.6, 25, 2.4, 1.2, SNOW);
        k.fillStyle = '#43291a';
        k.font = 'bold 6px Georgia, serif';
        k.textAlign = 'center';
        k.fillText('KEEP', 151, GY - 17.7);
      }, { width: 0.4, shade: 0.5, ink: 'rgba(36,20,42,.5)' });
    }
    soften(c, r, land.id);
    screen.pits.forEach((p) => {
      c.fillStyle = lin(c, 0, GY, 0, H, ['rgba(10,6,20,.7)', '#05030a']);
      c.fillRect(p.x, GY, p.w, H - GY);
    });
    solids.forEach((s) => {
      // the outline box stops at the picture edge so long ground pieces stay cheap
      const x0 = Math.max(-4, s.x), x1 = Math.min(W + 4, s.x + s.w);
      inked(c, scale, x0 - 3, s.y - 6, x1 - x0 + 6, (s.thin ? 22 : H + 4 - s.y) + 6, (k) => paintSolid(k, r, land.id, s), { width: 0.85, shade: 0.35 });
    });
    // hazards: a heavy ink line and a pale rim, so they stand clear on light snow and dark caves alike
    screen.haz.forEach((z) => inked(c, scale, z.x - 8, GY - z.h - 6, z.w + 16, z.h + 12, (k) => paintHazard(k, r, land.id, z), { width: 1, rim: 'rgba(255,246,222,.75)', rimWidth: 0.7 }));
    finish(c, scale, land.id);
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
    scene.lights.forEach((b, i) => {
      const a = 0.55 + 0.45 * Math.sin(t * 2.6 + i * 1.9);
      c.globalAlpha = a;
      halo(c, b.x, b.y, 3.4, b.b[1]);
      c.globalAlpha = 1;
      circle(c, b.x, b.y, 0.75, b.b[0]);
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
    line(c, [x - w * 0.2, top - w * 0.9, x - w * 0.9 - sway, top - w * 0.85], 'rgba(255,255,255,.25)', w * 0.18);
    oval(c, x, top + 1, w * 1.05, w * 0.34, '#ffffff');
    circle(c, x - w * 1.35 - sway, top - w * 0.9 + sway * 0.3, w * 0.32, '#ffffff');
  }

  /* Jordie (and Dusty): acorn-folk with a cap, leaf tunic and trailing scarf. (x,y) = feet. */
  function folk(c, x, y, o) {
    const face = o.face || 1, t = o.t || 0, vy = o.vy || 0;
    const duck = o.pose === 'duck', air = o.pose === 'air', run = o.pose === 'run', idle = !duck && !air && !run;
    const rising = air && vy < 0;
    c.save();
    c.translate(x, y);
    c.scale(1.45, 1.45);
    if (o.spin) { c.translate(0, -10); c.rotate(o.spin); c.translate(0, 10); }
    c.scale(face, 1);
    const squash = o.squash || 0;
    const breathe = idle ? Math.sin(t * 2.6) * 0.03 : 0;
    c.scale(1 + squash * 0.28 - breathe * 0.5, 1 - squash * 0.28 + breathe);
    const ph = t * 15;
    if (run) c.rotate(0.12);
    else if (air) c.rotate(rising ? 0.07 : -0.04);
    const bob = run ? Math.abs(Math.sin(ph)) * 1.3 - 0.4 : 0;
    const drop = duck ? 6 : 0;
    const boot = o.boot || '#6a3c22';
    const hipY = -6 + drop * 0.6 - bob * 0.5;
    const leg = (hx, fx, fy, knee, col) => {
      const kx = (hx + fx) / 2 + knee, ky = (hipY + fy) / 2;
      line(c, [hx, hipY, kx, ky, fx, fy - 1.5], '#4d3a2c', 2.3);
      oval(c, fx + 1.2, fy - 1.2, 2.9, 1.7, col);
    };
    if (run) {
      [Math.PI, 0].forEach((k) => {
        const p = ph + k, fx = Math.sin(p) * 4.2, lift = Math.max(0, Math.cos(p)) * 3.2;
        leg(k ? -0.6 : 0.6, fx, -lift, 1 + lift * 0.3, k ? '#4f2c19' : boot);
      });
    } else if (air) {
      if (rising) { leg(-0.6, -2.8, -3.5, 2, '#4f2c19'); leg(0.6, 3, -5.5, 2.5, boot); }
      else { leg(-0.6, -2.6, -0.5, 1, '#4f2c19'); leg(0.6, 2.8, -1.5, 1.5, boot); }
    } else if (duck) { leg(-0.6, -3.8, 0, 2.5, '#4f2c19'); leg(0.6, 3.8, 0, 2.5, boot); }
    else { leg(-0.6, -2, 0, 0.3, '#4f2c19'); leg(0.6, 2.2, 0, 0.3, boot); }

    const by = -9.5 + drop - bob;
    const arm = (a, col) => {
      const sx = 0.2, sy = by - 2.4, hx = sx + Math.sin(a) * 4.4, hy = sy + Math.cos(a) * 4.4;
      line(c, [sx, sy, (sx + hx) / 2 + 0.4, (sy + hy) / 2, hx, hy], col, 1.9);
      circle(c, hx, hy, 1.35, '#f0c097');
    };
    const dark = o.tunicDark || '#3b7f39';
    arm(o.wave ? -2.5 + Math.sin(t * 9) * 0.45 : run ? Math.sin(ph) * 0.95 : air ? (rising ? -2.3 : -1.5) : duck ? 0.7 : 0.2 + breathe * 3, dark);

    // scarf: a little chain that trails and ripples with the motion
    const scarf = o.scarf || '#e2483d';
    const base = run ? 0.18 : air ? Math.max(-0.5, Math.min(1.1, 0.3 - vy / 220)) : duck ? 0.9 : 1.2;
    const fq = run ? 15 : air ? 12 : 2.6, amp = run ? 0.55 : air ? 0.45 : 0.18;
    const pts = [-0.5, by - 3.8];
    let px = -0.5, py = by - 3.8, a = base;
    for (let i = 1; i <= 5; i++) {
      a = base + Math.sin(t * fq - i * 0.85) * amp * (i / 5);
      px -= Math.cos(a) * 2.3;
      py += Math.sin(a) * 2.3;
      pts.push(px, py);
    }
    line(c, pts, scarf, 2.5);
    const ex = px - Math.cos(a) * 2.2, ey = py + Math.sin(a) * 2.2, nx = Math.sin(a) * 1.4, ny = Math.cos(a) * 1.4;
    poly(c, [px + nx, py + ny, ex + nx * 1.3, ey + ny * 1.3, px - Math.cos(a) * 1.1, py + Math.sin(a) * 1.1, ex - nx * 1.3, ey - ny * 1.3, px - nx, py - ny], scarf);

    // leaf tunic with a belt
    poly(c, [-3, by - 4, 3, by - 4, 5, by + 4.5, 2, by + 3, 0, by + 5, -2, by + 3, -5, by + 4.5], o.tunic || '#4fa64a');
    line(c, [0, by - 3, 0, by + 3.5], 'rgba(255,255,220,.4)', 0.6);
    line(c, [-3.9, by + 1.2, 3.9, by + 1.2], '#6b3d24', 0.9);
    oval(c, 0, by - 3.7, 3.7, 1.6, scarf);
    arm(run ? -Math.sin(ph) * 0.95 : air ? (rising ? 2.5 : 1.7) : duck ? 1 : -0.1 - breathe * 3, o.tunic || '#4fa64a');

    // head
    const hy = by - 7 + (run ? Math.sin(ph * 2) * 0.25 : 0);
    circle(c, 0.5, hy, 4.8, '#f4c79c');
    circle(c, -3.6, hy + 0.5, 1.4, '#e8b184');
    circle(c, 3.4, hy + 1.8, 1.1, 'rgba(230,110,90,.55)');
    const glance = idle && (t % 6) > 4.6 && (t % 6) < 5.4 ? -0.9 : 0;
    const blink = (t % 3.7) < 0.12 || o.dead;
    if (blink) { line(c, [1, hy, 2.4, hy], '#2b1a14', 0.8); line(c, [3.6, hy, 4.6, hy], '#2b1a14', 0.8); }
    else {
      oval(c, 1.8 + glance, hy - 0.2, 0.85, 1.25, '#2b1a14');
      oval(c, 4.2 + glance, hy - 0.2, 0.7, 1.15, '#2b1a14');
      circle(c, 2.1 + glance, hy - 0.7, 0.3, '#fff');
    }
    if (rising || o.dead) oval(c, 3.2, hy + 2.7, 0.8, 0.9, '#8a4a3a');
    else line(c, [2, hy + 2.6, 3, hy + 3, 4, hy + 2.5], '#8a4a3a', 0.6);
    // cap
    c.beginPath();
    c.ellipse(0, hy - 2.4, 6, 4.8, -0.08, Math.PI, TAU);
    c.quadraticCurveTo(0, hy - 0.8, -6, hy - 1.9);
    c.fillStyle = o.cap || '#a86b32';
    c.fill();
    line(c, [-4, hy - 4.2, 0, hy - 3, 4.5, hy - 4.6], 'rgba(60,30,10,.45)', 0.6);
    line(c, [-2.5, hy - 6, 1, hy - 4.8, 3, hy - 6.2], 'rgba(60,30,10,.35)', 0.6);
    if (o.hat) santaHat(c, -0.3, hy - 6.4, 4.6, t, run ? 1.2 : air ? (rising ? -1 : 1) : 0);
    else line(c, [0, hy - 7, -1.5, hy - 9.5], '#6d4420', 1.3);
    if (o.flower) for (let i = 0; i < 4; i++) circle(c, -4 + Math.cos(i * TAU / 4) * 1.5, hy - 4.5 + Math.sin(i * TAU / 4) * 1.5, 1.5, '#8fe07c');
    c.restore();
  }

  /* creatures are round and friendly-looking: they bump, they don't bite */
  function hawk(c, x, y, t) {
    const f = Math.sin(t * 9);
    c.save();
    c.translate(x, y);
    poly(c, [1, -1, 6, -3 - f * 7, 10, -2 - f * 8, 5, 1], '#6a4430');
    poly(c, [5, -0.5, 12, -2.6, 12.6, 0, 12, 2.6, 5, 1.5], '#7a4a30');
    oval(c, 0, 0, 7, 3.6, '#a8704a');
    oval(c, -1.2, 1.2, 5, 2, '#f0d8a8');
    circle(c, -6, -1, 3.1, '#f2e6d4');
    poly(c, [-8.6, -1.8, -11.2, -0.4, -8.6, 0.4], '#f0b23a');
    circle(c, -6.8, -1.6, 1, '#1b0f0a');
    circle(c, -7.1, -2, 0.35, '#ffffff');
    circle(c, -5, 0.2, 0.7, 'rgba(255,140,140,.6)');
    poly(c, [-2, 0, 3, -2 - f * 6, 8, -1 - f * 10, 9.5, 0.5 - f * 9, 4, 2], '#c48858');
    c.restore();
  }

  function bat(c, x, y, t) {
    const f = Math.sin(t * 16);
    c.save();
    c.translate(x, y);
    [-1, 1].forEach((s) => poly(c, [s * 2, -1, s * 7, -4 - f * 4, s * 10, -f * 3, s * 7, 0.5 - f, s * 5.5, 2, s * 2, 2], '#8a6ab8'));
    oval(c, 0, 0.5, 3.8, 3.9, '#5e4590');
    poly(c, [-3, -1.5, -2.6, -6, -0.6, -3], '#5e4590');
    poly(c, [3, -1.5, 2.6, -6, 0.6, -3], '#5e4590');
    circle(c, -1.4, -0.4, 1.2, '#ffffff');
    circle(c, 1.4, -0.4, 1.2, '#ffffff');
    circle(c, -1.2, -0.2, 0.6, '#1b1226');
    circle(c, 1.2, -0.2, 0.6, '#1b1226');
    circle(c, -2.4, 1.3, 0.6, 'rgba(255,150,190,.7)');
    circle(c, 2.4, 1.3, 0.6, 'rgba(255,150,190,.7)');
    line(c, [-0.8, 1.7, 0, 2.2, 0.8, 1.7], '#2a1a3a', 0.4);
    c.restore();
  }

  function spider(c, x, y, t) {
    for (let i = 0; i < 4; i++) {
      const w = Math.sin(t * 7 + i * 1.7) * 1.2;
      [-1, 1].forEach((s) => line(c, [x + s * 2, y - 1 + i * 1.2, x + s * (6 + i % 2), y - 4 + i * 2.2 + w, x + s * (7.5 - i % 2), y + i * 2.4 + w], '#3a2a4a', 1));
    }
    oval(c, x, y - 1, 4.8, 4.4, '#4a3466');
    oval(c, x, y - 3, 2.4, 1.4, 'rgba(255,255,255,.18)');
    circle(c, x - 1.7, y + 0.2, 1.3, '#ffffff');
    circle(c, x + 1.7, y + 0.2, 1.3, '#ffffff');
    circle(c, x - 1.5, y + 0.5, 0.65, '#1b1226');
    circle(c, x + 1.5, y + 0.5, 0.65, '#1b1226');
    line(c, [x - 0.9, y + 2.3, x, y + 2.8, x + 0.9, y + 2.3], '#1b1226', 0.45);
  }

  /* the Squirrel King: round, vain, enormous tail, crown and a royal cape that spreads when he leaps */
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
    line(c, [-0.6, -11.6, 3.6, -12.2], '#2a160c', 0.45);   // face stripe through the eye
    line(c, [0, -10.4, 3.8, -10.6], pale, 0.6);
    circle(c, 2.4, -11.6, 0.6, '#140a06');
    circle(c, 5.3, -10.4, 0.45, '#2a1526');
    // little arm: waving or clasped
    const wave = o.wave ? Math.sin(t * 10) * 0.6 : 0;
    line(c, [1.4, -6.6, 3.4 + wave, o.wave ? -10.4 : -5.2], brown, 1.1);
    c.restore();
  }

  /* ---------- the storybook finish: inked, shaded foreground over soft painted distance ---------- */
  const INK = '#24142a';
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
    if (o.rim) {
      // a light rim outside the ink line, so dark figures still stand clear of dark scenery
      ink.fillStyle = o.rim;
      ink.fillRect(0, 0, w, h);
      const rr = r + (o.rimWidth || 0.8);
      for (let i = 0; i < 4; i++) dst.drawImage(ink.canvas, 0, 0, w, h, dx + Math.cos(i * TAU / 4 + 0.4) * rr, dy + Math.sin(i * TAU / 4 + 0.4) * rr, dw, dh);   // four stamps are plenty under the ink
    }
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
    c.fillStyle = 'rgba(128,128,128,.32)';
    c.fillRect(0, 0, W, GY);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = lin(c, 0, 80, 0, GY, ['rgba(' + m.haze + ',0)', 'rgba(' + m.haze + ',.24)', 'rgba(' + m.haze + ',.42)']);
    c.fillRect(0, 80, W, GY - 80);
  }

  function finish(c, scale, land) {
    const m = MOOD[land];
    const v = c.createRadialGradient(W / 2, H * 0.42, H * 0.45, W / 2, H * 0.5, W * 0.68);
    v.addColorStop(0, 'rgba(' + m.vignette + ',0)');
    v.addColorStop(1, 'rgba(' + m.vignette + ',.34)');
    c.fillStyle = v;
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

  root.Art = { xmas: XMAS, birds: () => scene.birds, inked, tufts, foreground, paintScreen, live, folk, hawk, bat, spider, squirrel, cardinal, chipmunk, cloud, glow, halo, circle, oval, box, poly, line, rng };
})(this);

