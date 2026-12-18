/* All artwork is drawn in code, in a 320x200 world, at the device's real resolution. */
(function (root) {
  'use strict';
  const C = root.Core;
  const W = C.W, H = C.H, GY = C.GY;
  const TAU = Math.PI * 2;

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

  /* ---------- backgrounds (painted once per screen, then cached) ---------- */
  function ridge(c, r, base, amp, step, color) {
    c.beginPath();
    c.moveTo(-10, H);
    let y = base - r() * amp;
    c.lineTo(-10, y);
    for (let x = -10; x <= W + step; x += step) {
      const ny = base - r() * amp;
      c.quadraticCurveTo(x + step / 2, y - 4, x + step, ny);
      y = ny;
    }
    c.lineTo(W + 10, H);
    c.fillStyle = color;
    c.fill();
  }

  function pine(c, x, base, h, color) {
    for (let i = 0; i < 3; i++) {
      const y = base - h * 0.28 * i, w = h * (0.34 - i * 0.07);
      poly(c, [x - w, y, x, y - h * 0.52, x + w, y], color);
    }
  }

  function broadTree(c, r, x, base, h, trunk, leaves) {
    poly(c, [x - h * 0.07, base, x - h * 0.035, base - h * 0.6, x + h * 0.035, base - h * 0.6, x + h * 0.08, base], trunk);
    for (let i = 0; i < 9; i++) circle(c, x + (r() - 0.5) * h * 0.7, base - h * 0.65 - r() * h * 0.3, h * (0.13 + r() * 0.1), leaves[i % leaves.length]);
  }

  function treeHouse(c, x, base, s) {
    box(c, x - 14 * s, base - 46 * s, 28 * s, 46 * s, 8 * s, lin(c, x - 14 * s, 0, x + 14 * s, 0, ['#8a5638', '#5d3626']));
    // acorn-cap roof
    c.beginPath();
    c.ellipse(x, base - 44 * s, 21 * s, 17 * s, 0, Math.PI, TAU);
    c.fillStyle = lin(c, 0, base - 62 * s, 0, base - 44 * s, ['#c9874a', '#8d5229']);
    c.fill();
    for (let i = -3; i <= 3; i++) line(c, [x + i * 5 * s, base - 45 * s, x + i * 3 * s, base - 58 * s], 'rgba(70,35,15,.35)', 1);
    line(c, [x, base - 60 * s, x + 3 * s, base - 68 * s], '#5d3626', 2 * s);
    glow(c, x, base - 28 * s, 16 * s, 'rgba(255,200,90,.55)');
    circle(c, x, base - 28 * s, 5 * s, '#ffd77a');
    line(c, [x - 5 * s, base - 28 * s, x + 5 * s, base - 28 * s], '#6b3d24', 1);
    line(c, [x, base - 33 * s, x, base - 23 * s], '#6b3d24', 1);
    box(c, x - 4 * s, base - 14 * s, 8 * s, 14 * s, 4 * s, '#3b2119');
  }

  const BACKDROP = {
    village(c, r) {
      c.fillStyle = lin(c, 0, 0, 0, GY, ['#4b6f9e', '#e9a98a', '#ffe3ae']);
      c.fillRect(0, 0, W, H);
      glow(c, 250, 112, 90, 'rgba(255,236,170,.85)');
      circle(c, 250, 112, 14, '#fff3c4');
      ridge(c, r, 128, 30, 40, '#9a8fae');
      ridge(c, r, 148, 22, 32, '#6f8a78');
      for (let i = 0; i < 9; i++) broadTree(c, r, r() * W, GY, 40 + r() * 34, '#4a3a30', ['#557a55', '#6d9160', '#4b6c50']);
      treeHouse(c, 46, GY, 1.15);
      treeHouse(c, 106, GY, 0.8);
      treeHouse(c, 282, GY, 0.95);
    },
    woods(c, r) {
      c.fillStyle = lin(c, 0, 0, 0, GY, ['#0f2b33', '#2f6a57', '#b6d98c']);
      c.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) pine(c, r() * W, GY - 14, 60 + r() * 45, '#3f7462');
      c.fillStyle = 'rgba(200,235,170,.16)';
      c.fillRect(0, 60, W, GY - 60);
      for (let i = 0; i < 16; i++) pine(c, r() * W, GY - 4, 50 + r() * 50, '#27534a');
      for (let i = 0; i < 4; i++) {
        const x = 20 + i * 85 + r() * 40, w = 7 + r() * 7;
        poly(c, [x, -5, x + w, -5, x + w + 3, GY, x - 4, GY], lin(c, x, 0, x + w, 0, ['#2e241f', '#1a1512']));
      }
      for (let i = 0; i < 70; i++) circle(c, r() * W, r() * 34 - 8, 8 + r() * 14, ['#10342c', '#17443a', '#0d2a25'][i % 3]);
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const x = 40 + r() * 260;
        poly(c, [x, 10, x + 14, 10, x - 26, GY, x - 70, GY], 'rgba(150,190,110,.07)');
      }
      c.globalCompositeOperation = 'source-over';
    },
    fields(c, r) {
      c.fillStyle = lin(c, 0, 0, 0, GY, ['#2f7fc4', '#8ec8e8', '#fdeeb8']);
      c.fillRect(0, 0, W, H);
      glow(c, 60, 40, 60, 'rgba(255,245,200,.9)');
      circle(c, 60, 40, 11, '#fffbe2');
      ridge(c, r, 126, 40, 54, '#7fa6bd');
      ridge(c, r, 146, 26, 46, '#a7bd5c');
      // windmill
      const mx = 232, my = 106;
      poly(c, [mx - 10, 146, mx - 6, my, mx + 6, my, mx + 10, 146], '#d8c9a5');
      poly(c, [mx - 8, my, mx, my - 9, mx + 8, my], '#a4553c');
      ridge(c, r, 160, 16, 38, '#c9b548');
      for (let i = 0; i < 260; i++) {
        const x = r() * W, y = 150 + r() * 18;
        line(c, [x, y, x + (r() - 0.3) * 3, y - 3 - r() * 4], r() < 0.5 ? '#e3cd62' : '#a99234', 0.8);
      }
    },
    cavern(c, r) {
      c.fillStyle = lin(c, 0, 0, 0, H, ['#120f2b', '#2a2455', '#171233']);
      c.fillRect(0, 0, W, H);
      ridge(c, r, 104, 46, 26, '#221d48');
      ridge(c, r, 140, 40, 22, '#2d2559');
      for (let i = 0; i < 9; i++) {
        const x = r() * W, y = 70 + r() * 80, col = r() < 0.5 ? '90,230,255' : '255,130,230';
        glow(c, x, y, 24 + r() * 16, `rgba(${col},.28)`);
        for (let k = -1; k <= 1; k++) {
          const h = 8 + r() * 10 - Math.abs(k) * 3;
          poly(c, [x + k * 5 - 2.5, y, x + k * 7, y - h, x + k * 5 + 2.5, y], `rgba(${col},.75)`);
        }
      }
      for (let i = 0; i < 22; i++) {
        const x = i * 16 + r() * 10, h = 14 + r() * 34;
        poly(c, [x - 8 - r() * 5, -4, x, h, x + 8 + r() * 5, -4], i % 2 ? '#0d0a20' : '#171231');
      }
    },
    castle(c, r, hall) {
      c.fillStyle = lin(c, 0, 0, 0, H, ['#1d1830', '#453a58', '#2b2339']);
      c.fillRect(0, 0, W, H);
      for (let y = 0; y < GY; y += 14) {
        for (let x = (y / 14 % 2) * -14; x < W; x += 28) box(c, x + 1, y + 1, 26, 12, 2, `rgba(${170 + r() * 50},150,200,${0.05 + r() * 0.08})`);
      }
      const windows = hall ? [50, 170, 270] : [40, 148];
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
        line(c, [x, 38, x, 96], '#6d5f86', 1.5);
        c.globalCompositeOperation = 'lighter';
        poly(c, [x - 13, 96, x + 13, 96, x - 10, GY, x - 62, GY], 'rgba(90,120,210,.07)');
        c.globalCompositeOperation = 'source-over';
      });
      [104, 226].forEach((x) => {
        poly(c, [x - 10, 8, x + 10, 8, x + 10, 62, x, 54, x - 10, 62], '#7c2745');
        circle(c, x, 28, 5, '#e8d9a0');
        poly(c, [x - 7, 24, x, 28, x + 7, 24, x + 1, 34, x - 1, 34], '#22182e');
      });
    }
  };

  /* ground, pits and ledges */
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
      c.fillStyle = lin(c, 0, s.y, 0, H, [col[1], col[2]]);
      c.fillRect(s.x, s.y, s.w, Math.max(s.h, H - s.y));
      for (let i = 0; i < s.w * 0.12; i++) oval(c, s.x + 3 + r() * (s.w - 6), s.y + 7 + r() * (H - s.y - 9), 1.5 + r() * 2.5, 1 + r() * 1.5, 'rgba(255,255,255,.07)');
      box(c, s.x - 1, s.y - 1, s.w + 2, 5, 2, col[0]);
      if (land !== 'cavern' && land !== 'castle') {
        if (land !== 'fields') for (let i = 0; i < s.w / 40; i++) circle(c, s.x + 5 + r() * (s.w - 10), s.y, 1.3, ['#ffe27a', '#ffffff', '#ff9bb8'][i % 3]);
      }
      if (land === 'castle') for (let x = s.x + 20; x < s.x + s.w; x += 26) line(c, [x, s.y + 4, x, H], 'rgba(0,0,0,.28)', 1);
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
      for (let i = 0; i < 9; i++) circle(c, cx + (r() - 0.5) * w * 0.6, GY - 2 - r() * h * 0.6, 0.8, '#3f2818');
    } else if (z.kind === 'bramble') {
      for (let i = 0; i < w / 4; i++) {
        const bx = x + 2 + r() * (w - 4);
        line(c, [bx, GY, bx + (r() - 0.5) * 10, GY - h * (0.5 + r() * 0.5), bx + (r() - 0.5) * 12, GY - h * 0.4], '#4b2a3b', 1.4);
      }
      for (let i = 0; i < w / 2.2; i++) {
        const bx = x + 1 + r() * (w - 2), by = GY - r() * h;
        poly(c, [bx - 1.4, by + 1, bx + (r() - 0.5) * 3, by - 3, bx + 1.4, by + 1], '#d9b7a0');
      }
    } else if (z.kind === 'spikes') {
      [[-0.5, 0.6], [w * 0.55, 0.7], [w * 0.1, 1]].forEach(([dx, s]) => {
        const bx = x + dx, bw = w * 0.62;
        poly(c, [bx, GY + 1, bx + bw / 2, GY - h * s, bx + bw, GY + 1], lin(c, bx, 0, bx + bw, 0, ['#d6d0ff', '#8177b8', '#453c74']));
      });
    } else if (z.kind === 'candles') {
      box(c, x, GY - 3, w, 3, 1, '#b99335');
      for (let i = 0; i < 3; i++) {
        const px = x + 2 + i * (w - 4) / 2, top = GY - (i === 1 ? h - 5 : h - 8);
        box(c, px - 1.4, top, 2.8, GY - 3 - top, 1, '#f1e8d0');
      }
    } else if (z.kind === 'skull') {
      oval(c, cx, GY - 6.5, 6.5, 6, '#e9e2cd');
      box(c, cx - 4, GY - 4, 8, 5, 2, '#d5ccb2');
      circle(c, cx - 2.6, GY - 6, 1.9, '#2a2136');
      circle(c, cx + 2.6, GY - 6, 1.9, '#2a2136');
      for (let i = -2; i <= 2; i += 2) line(c, [cx + i, GY - 2, cx + i, GY], '#6b6172', 0.7);
    }
  }

  function paintScreen(canvas, scale, route, idx, solids) {
    const c = canvas.getContext('2d');
    const { land, screen } = route[idx];
    const r = rng(idx * 977 + 31 + land.id.length * 57);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    BACKDROP[land.id](c, r, !!screen.goal);
    soften(c, r, land.id);
    screen.pits.forEach((p) => {
      c.fillStyle = lin(c, 0, GY, 0, H, ['rgba(10,6,20,.55)', '#05030a']);
      c.fillRect(p.x, GY, p.w, H - GY);
    });
    solids.forEach((s) => {
      // the outline box stops at the picture edge so long ground pieces stay cheap
      const x0 = Math.max(-4, s.x), x1 = Math.min(W + 4, s.x + s.w);
      inked(c, scale, x0 - 3, s.y - 6, x1 - x0 + 6, (s.thin ? 22 : H + 4 - s.y) + 6, (k) => paintSolid(k, r, land.id, s), { width: 0.6, shade: 0.35 });
    });
    screen.haz.forEach((z) => inked(c, scale, z.x - 8, GY - z.h - 6, z.w + 16, z.h + 12, (k) => paintHazard(k, r, land.id, z)));
    if (screen.sign) {
      box(c, 150, GY - 17, 2.5, 17, 1, '#6b4428');
      poly(c, [138, GY - 25, 162, GY - 25, 169, GY - 20, 162, GY - 15, 138, GY - 15], '#c49258');
      c.fillStyle = '#43291a';
      c.font = 'bold 6px Georgia, serif';
      c.textAlign = 'center';
      c.fillText('KEEP', 151, GY - 17.7);
    }
    finish(c, scale, land.id);
  }

  /* ---------- living things ---------- */
  /* Thistlefoot (and Clover): acorn-folk with a cap, leaf tunic and trailing scarf. (x,y) = feet. */
  function folk(c, x, y, o) {
    const face = o.face || 1, t = o.t || 0;
    const duck = o.pose === 'duck', air = o.pose === 'air', run = o.pose === 'run';
    c.save();
    c.translate(x, y);
    c.scale(1.45, 1.45);
    if (o.spin) { c.translate(0, -10); c.rotate(o.spin); c.translate(0, 10); }
    c.scale(face, 1);
    const squash = o.squash || 0;
    c.scale(1 + squash * 0.25, 1 - squash * 0.25);
    const sw = run ? Math.sin(t * 15) : 0;
    const bob = run ? Math.abs(Math.cos(t * 15)) * 1.2 : Math.sin(t * 3) * 0.35;
    const drop = duck ? 6 : 0;
    const boot = o.boot || '#6a3c22';
    const leg = (dx, lift, col) => {
      const fx = dx, fy = -lift;
      line(c, [dx * 0.3, -6 + drop * 0.6, fx, fy - 1.5], '#4d3a2c', 2.4);
      oval(c, fx + 1.2, fy - 1.2, 2.8, 1.7, col);
    };
    if (air) { leg(-4, 4, '#4f2c19'); leg(3.5, 6, boot); }
    else if (duck) { leg(-3.5, 0, '#4f2c19'); leg(3.5, 0, boot); }
    else { leg(-1.5 - sw * 4, Math.max(0, -Math.cos(t * 15)) * (run ? 2.5 : 0), '#4f2c19'); leg(1.5 + sw * 4, Math.max(0, Math.cos(t * 15)) * (run ? 2.5 : 0), boot); }

    const by = -9.5 + drop - bob;
    // scarf tail
    const flap = Math.sin(t * (run || air ? 14 : 3)) * (run || air ? 1.8 : 0.6);
    const lift = air ? Math.max(-4, Math.min(5, -(o.vy || 0) / 40)) : run ? -1 : 3;
    c.beginPath();
    c.moveTo(-1, by - 3.5);
    c.quadraticCurveTo(-6, by - 4 + flap, -10, by - 2 + lift + flap);
    c.lineTo(-9, by + 1 + lift + flap);
    c.quadraticCurveTo(-5, by - 1 - flap * 0.5, -1, by - 1);
    c.fillStyle = o.scarf || '#e2483d';
    c.fill();
    // tunic
    poly(c, [-3, by - 4, 3, by - 4, 5, by + 4.5, 2, by + 3, 0, by + 5, -2, by + 3, -5, by + 4.5], o.tunic || '#4fa64a');
    line(c, [0, by - 3, 0, by + 2.5], 'rgba(255,255,220,.45)', 0.7);
    // arm
    const ax = air ? 5 : run ? -sw * 4 : 1.5, ay = air ? by - 5 : by + 2.5;
    line(c, [0, by - 2, ax, ay], o.tunicDark || '#3b7f39', 2);
    circle(c, ax, ay, 1.4, '#f0c097');
    // head
    const hy = by - 7;
    circle(c, 0.5, hy, 4.8, '#f4c79c');
    circle(c, -3.6, hy + 0.5, 1.4, '#e8b184');
    circle(c, 3.4, hy + 1.8, 1.1, 'rgba(230,110,90,.55)');
    const blink = (t % 3.7) < 0.12 || o.dead;
    if (blink) { line(c, [1, hy, 2.4, hy], '#2b1a14', 0.8); line(c, [3.6, hy, 4.6, hy], '#2b1a14', 0.8); }
    else { oval(c, 1.8, hy - 0.2, 0.85, 1.25, '#2b1a14'); oval(c, 4.2, hy - 0.2, 0.7, 1.15, '#2b1a14'); circle(c, 2.1, hy - 0.7, 0.3, '#fff'); }
    line(c, [2, hy + 2.6, 3, hy + 3, 4, hy + 2.5], '#8a4a3a', 0.6);
    // cap
    c.beginPath();
    c.ellipse(0, hy - 2.4, 6, 4.8, -0.08, Math.PI, TAU);
    c.quadraticCurveTo(0, hy - 0.8, -6, hy - 1.9);
    c.fillStyle = o.cap || '#a86b32';
    c.fill();
    line(c, [-4, hy - 4.2, 0, hy - 3, 4.5, hy - 4.6], 'rgba(60,30,10,.45)', 0.6);
    line(c, [-2.5, hy - 6, 1, hy - 4.8, 3, hy - 6.2], 'rgba(60,30,10,.35)', 0.6);
    line(c, [0, hy - 7, -1.5, hy - 9.5], '#6d4420', 1.3);
    if (o.flower) for (let i = 0; i < 4; i++) circle(c, -3.5 + Math.cos(i * TAU / 4) * 1.5, hy - 5.5 + Math.sin(i * TAU / 4) * 1.5, 1.5, '#8fe07c');
    c.restore();
  }

  function hawk(c, x, y, t) {
    const f = Math.sin(t * 9);
    c.save();
    c.translate(x, y);
    poly(c, [1, -1, 8, -2 - f * 8, 5, 1], '#4a2c22');
    oval(c, 0, 0, 7, 3.2, '#7a4a30');
    poly(c, [5, 0, 11, -2.5, 10, 2.5], '#4a2c22');
    circle(c, -6, -1, 2.7, '#e8dccb');
    poly(c, [-8, -2, -11.5, 0, -8, 0.6], '#f0b23a');
    circle(c, -6.6, -1.6, 0.7, '#1b0f0a');
    poly(c, [-2, 0, 6, -1 - f * 9, 4, 2], '#9a6240');
    c.restore();
  }

  function bat(c, x, y, t) {
    const f = Math.sin(t * 16);
    c.save();
    c.translate(x, y);
    [-1, 1].forEach((s) => poly(c, [s * 2, -1, s * 7, -4 - f * 4, s * 10, -f * 3, s * 7, 0.5 - f, s * 5.5, 2, s * 2, 2], '#6a4a96'));
    oval(c, 0, 0.5, 3.4, 3.8, '#3d2a5e');
    poly(c, [-3, -1.5, -2.6, -6, -0.6, -3], '#3d2a5e');
    poly(c, [3, -1.5, 2.6, -6, 0.6, -3], '#3d2a5e');
    glow(c, -1.4, -0.5, 3, 'rgba(255,90,90,.8)');
    glow(c, 1.4, -0.5, 3, 'rgba(255,90,90,.8)');
    circle(c, -1.4, -0.5, 0.8, '#ffd0c0');
    circle(c, 1.4, -0.5, 0.8, '#ffd0c0');
    c.restore();
  }

  function spider(c, x, y, t) {
    for (let i = 0; i < 4; i++) {
      const w = Math.sin(t * 7 + i * 1.7) * 1.2;
      [-1, 1].forEach((s) => line(c, [x + s * 2, y - 1 + i * 1.2, x + s * (6 + i % 2), y - 4 + i * 2.2 + w, x + s * (7.5 - i % 2), y + i * 2.4 + w], '#1b1226', 1));
    }
    oval(c, x, y - 1, 4.8, 4.4, '#2c1d3d');
    oval(c, x, y - 2.5, 2.4, 1.8, '#d1456a');
    circle(c, x - 1.6, y + 2, 1, '#fff2a8');
    circle(c, x + 1.6, y + 2, 1, '#fff2a8');
  }

  /* the Magpie Baron */
  function magpie(c, x, y, t, s) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    const b = Math.sin(t * 2.4);
    poly(c, [6, -8, 24, -2 + b, 22, 4 + b, 6, 0], '#16213d');
    line(c, [-3, 2, -4, 10], '#d99a2b', 1.6);
    line(c, [4, 2, 5, 10], '#d99a2b', 1.6);
    oval(c, 0, -6, 11, 10, '#141a2e');
    oval(c, -3, -3, 6, 6.5, '#f4f1ea');
    circle(c, -7, -18 + b, 7, '#141a2e');
    poly(c, [-12, -20 + b, -22, -16 + b, -12, -15 + b], '#e6a62e');
    circle(c, -9, -19 + b, 2, '#ffe37a');
    circle(c, -9.3, -19 + b, 0.9, '#140c08');
    box(c, -11, -28 + b, 10, 3, 1, '#7c2745');
    box(c, -9, -36 + b, 6, 9, 1, '#7c2745');
    poly(c, [2, -12, 14, -10 - b * 3, 12, -2, 3, -2], '#23345e');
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
    ink.fillStyle = o.ink || INK;
    ink.fillRect(0, 0, w, h);
    const r = (o.width || 0.75), dx = bx - pad, dy = by - pad, dw = w / scale, dh = h / scale;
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
    c.fillStyle = lin(c, 0, 80, 0, GY, ['rgba(' + m.haze + ',0)', 'rgba(' + m.haze + ',.30)']);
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
    for (const s of solids) {
      if (s.thin) continue;
      for (let x = Math.ceil(Math.max(0, s.x + 2) / 9) * 9; x < Math.min(W, s.x + s.w - 2); x += 9) {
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

  root.Art = { inked, tufts, foreground, paintScreen, folk, hawk, bat, spider, magpie, glow, circle, oval, box, poly, line, rng };
})(this);
