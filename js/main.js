/* Loop, rendering of the moving scene, menus, touch / keyboard / gamepad input. */
(function () {
  'use strict';
  const { Core: C, Art: A, Sound: S } = window;
  const W = C.W, H = C.H, GY = C.GY;
  const $ = (id) => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const back = document.createElement('canvas');

  const store = {
    get(k, d) { try { const v = localStorage.getItem('thistle.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('thistle.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };

  let scale = 3, g = null, mode = 'title', painted = '', best = store.get('best', 0);
  let table = store.get('table', best ? [{ name: 'Player', score: best, skill: 2 }] : []), entry = null;
  let skill = store.get('skill', 2), muted = store.get('muted', false);
  let parts = [], floats = [], banner = null, squash = 0, shake = 0, time = 0, lastBeep = 0, deadAt = null;

  /* ---------- sizing: portrait stacks the controls under the picture, landscape floats them ---------- */
  function resize() {
    const stage = $('stage');
    const vw = stage.clientWidth, vh = stage.clientHeight;
    if (!vw || !vh) return;
    const fit = Math.min(vw / W, vh / H);
    const cw = Math.floor(W * fit), ch = Math.floor(H * fit);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = back.width = Math.round(cw * dpr);
    canvas.height = back.height = Math.round(ch * dpr);
    scale = canvas.width / W;
    painted = '';
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('stage'));

  /* ---------- input ---------- */
  const keys = {};
  const touch = { left: false, right: false, down: false, jump: false };
  let jumpQueued = false;
  const pointers = new Map();

  function zone(el, x, y) {
    const r = el.getBoundingClientRect();
    if (el.id === 'pad') {
      // thumbs can roll between directions without lifting
      const dx = (x - (r.left + r.width / 2)) / r.width, dy = (y - (r.top + r.height / 2)) / r.height;
      if (dy > 0.12 && Math.abs(dx) < 0.22) return 'down';
      if (dy > 0.34 && Math.abs(dx) < 0.34) return 'down';
      return dx < 0 ? 'left' : 'right';
    }
    return 'jump';
  }
  function refreshTouch() {
    touch.left = touch.right = touch.down = touch.jump = false;
    pointers.forEach((p) => { touch[p.zone] = true; });
    ['left', 'right', 'down', 'jump'].forEach((k) => $('b-' + k).classList.toggle('on', touch[k]));
  }
  ['pad', 'jumpzone'].forEach((id) => {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      S.init();
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
      const z = zone(el, e.clientX, e.clientY);
      pointers.set(e.pointerId, { el, zone: z });
      if (z === 'jump') jumpQueued = true;
      refreshTouch();
    });
    el.addEventListener('pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      p.zone = zone(p.el, e.clientX, e.clientY);
      refreshTouch();
    });
    const up = (e) => { pointers.delete(e.pointerId); refreshTouch(); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (!e.target.closest('.panel')) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault());

  const JUMPKEYS = ['ArrowUp', 'KeyW', 'Space', 'KeyZ'];
  window.addEventListener('keydown', (e) => {
    if (e.target.id === 'name') { if (e.key === 'Enter') e.target.blur(); return; }
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    S.init();
    if (!e.repeat && JUMPKEYS.includes(e.code) && mode === 'play') jumpQueued = true;
    if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) togglePause();
    if (!e.repeat && (e.code === 'Enter' || e.code === 'Space') && mode !== 'play') {
      const b = document.querySelector('.panel.show button.primary');
      if (b) b.click();
    }
    keys[e.code] = true;
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  let padJumpWas = false, padStartWas = false;
  function readInput() {
    const p = (navigator.getGamepads ? [...navigator.getGamepads()] : []).find(Boolean);
    let pl = false, pr = false, pd = false;
    if (p) {
      pl = p.axes[0] < -0.4 || !!(p.buttons[14] && p.buttons[14].pressed);
      pr = p.axes[0] > 0.4 || !!(p.buttons[15] && p.buttons[15].pressed);
      pd = p.axes[1] > 0.5 || !!(p.buttons[13] && p.buttons[13].pressed);
      const pj = [0, 1, 12].some((i) => p.buttons[i] && p.buttons[i].pressed);
      const ps = !!(p.buttons[9] && p.buttons[9].pressed);
      if (pj && !padJumpWas) jumpQueued = true;
      if (ps && !padStartWas) togglePause();
      padJumpWas = pj;
      padStartWas = ps;
    }
    const input = {
      left: touch.left || keys.ArrowLeft || keys.KeyA || pl,
      right: touch.right || keys.ArrowRight || keys.KeyD || pr,
      down: touch.down || keys.ArrowDown || keys.KeyS || pd,
      jumpPressed: jumpQueued
    };
    jumpQueued = false;
    return input;
  }

  /* ---------- menus ---------- */
  function show(id) {
    document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('show', p.id === id));
    document.body.classList.toggle('playing', !id);
  }
  function start() {
    send();
    S.init();
    S.sfx('blip');
    g = C.newGame(skill);
    mode = 'play';
    parts = [];
    floats = [];
    painted = '';
    deadAt = null;
    iris = 0;
    announce(g.route[0].land.name, 'Clover is locked in the Magpie Keep. Head east!');
    show(null);
  }
  function toTitle() {
    send();
    shared();
    mode = 'title';
    g = null;
    painted = '';
    entry = null;
    showScores();
    S.setHurry(false);
    S.play('title');
    show('title');
  }
  function togglePause() {
    if (mode === 'play') { mode = 'paused'; show('paused'); S.suspend(); }
    else if (mode === 'paused') { mode = 'play'; show(null); S.resume(); }
  }
  function saveBest() { if (g && g.score > best) { best = g.score; store.set('best', best); return true; } return false; }

  /* top ten on this device; one entry per game, placed when the game ends or is quit */
  function record() {
    saveBest();
    entry = null;
    if (!g || g.score <= 0) return;
    const e = { name: store.get('name', 'Player'), score: g.score, skill: g.skill };
    pending = e;
    const next = table.concat(e).sort((a, b) => b.score - a.score).slice(0, 10);
    if (!next.includes(e)) return;
    table = next;
    entry = e;
    store.set('table', table);
  }
  /* shared family table: set SHARED to the relay's /scores address to switch it on (see server/) */
  const SHARED = 'https://thistlefoot-scores.harpmudd.workers.dev/scores';
  let family = null, pending = null;
  function shared(body) {
    if (!SHARED) return;
    fetch(SHARED, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true } : {})
      .then((r) => (r.ok ? r.json() : null))
      .then((list) => { if (Array.isArray(list)) { family = list; showScores(); } })
      .catch(() => {});                       // offline: this phone's own table stays
  }
  /* sent once, after the player has had the chance to type a name */
  function send() { if (pending) { shared(pending); pending = null; } }

  function showScores() {
    const rows = family || table;
    const mine = (e) => e === entry || (family && entry && e.name === entry.name && e.score === entry.score);
    document.querySelectorAll('.scores').forEach((list) => {
      list.textContent = '';
      rows.forEach((e) => {
        const li = document.createElement('li'), pts = document.createElement('span');
        li.textContent = e.name + ' · ' + (C.SKILLS[e.skill] || C.SKILLS[2]).name;
        pts.textContent = e.score;
        li.append(pts);
        li.classList.toggle('new', !!mine(e));
        list.append(li);
      });
    });
    $('scorebox').hidden = !rows.length;
    $('scorebox').querySelector('summary').textContent = family ? 'Family high scores' : 'High scores';
  }
  $('name').addEventListener('input', () => {
    const name = $('name').value.trim() || 'Player';
    if (pending) pending.name = name;
    store.set('name', name);
    if (!entry) return;
    entry.name = name;
    store.set('table', table);
    showScores();
  });

  document.querySelectorAll('[data-skill]').forEach((b) => {
    b.addEventListener('click', () => {
      skill = +b.dataset.skill;
      store.set('skill', skill);
      markSkill();
      S.init();
      S.sfx('blip');
    });
  });
  function markSkill() { document.querySelectorAll('[data-skill]').forEach((b) => b.classList.toggle('sel', +b.dataset.skill === skill)); }
  $('start').addEventListener('click', start);
  $('again').addEventListener('click', start);
  $('menu').addEventListener('click', toTitle);
  $('quit').addEventListener('click', () => { record(); S.resume(); toTitle(); });
  $('resume').addEventListener('click', togglePause);
  $('pause').addEventListener('click', togglePause);
  $('onward').addEventListener('click', () => {
    C.nextJourney(g);
    iris = 0;
    mode = 'play';
    painted = '';
    announce('Journey ' + g.journey, 'The Baron has stolen Clover again. The way is longer now.');
    show(null);
  });
  function setMute(m) {
    muted = m;
    store.set('muted', m);
    S.setMuted(m);
    $('mute').classList.toggle('off', m);
    $('mute').setAttribute('aria-label', m ? 'Sound off' : 'Sound on');
  }
  $('mute').addEventListener('click', () => { S.init(); setMute(!muted); });
  const fsEl = document.documentElement;
  if (!fsEl.requestFullscreen) $('full').hidden = true;
  $('full').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else fsEl.requestFullscreen().catch(() => {});
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) send();
    pointers.clear();
    refreshTouch();
    for (const k in keys) keys[k] = false;
    if (document.hidden) { if (mode === 'play') togglePause(); S.suspend(); }
    else if (mode !== 'paused') S.resume();
  });
  window.addEventListener('pointerdown', () => S.init(), { capture: true });

  /* ---------- effects ---------- */
  function announce(title, sub) { banner = { title, sub, t: 0 }; }
  function burst(x, y, n, color, speed, up) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up || 0), life: 0.3 + Math.random() * 0.5, color, size: 0.6 + Math.random() * 1.4, grav: 140 });
    }
  }
  function handle(events) {
    for (const e of events) {
      if (e.e === 'jump') { S.sfx('jump'); burst(e.x, e.y, 5, '#e8dcc0', 25); }
      else if (e.e === 'leap') { S.sfx('leap'); burst(e.x, e.y, 16, '#fff3a8', 50); }
      else if (e.e === 'land') { S.sfx('land'); squash = 1; burst(e.x, e.y, 6, '#d8cbb0', 28); }
      else if (e.e === 'points') { S.sfx('points'); floats.push({ x: e.x, y: e.y, text: '+' + e.pts, t: 0, color: '#ffffff' }); }
      else if (e.e === 'die') {
        S.sfx('die');
        shake = 1;
        deadAt = { x: e.x, y: Math.min(e.y, H - 4), why: e.why };
        burst(e.x, Math.min(e.y - 10, H - 8), 26, '#ffe9a0', 80, 30);
        const WHY = { tired: 'Out of energy!', fall: 'A long way down!', hawk: 'Snatched by a hawk!', bat: 'Bowled over by a bat!', spider: 'Caught by a spider!' };
        announce(WHY[e.why] || 'Ouch!', g.lives === 1 ? 'Last life' : g.lives > 0 ? g.lives + ' lives left' : '');
      } else if (e.e === 'newland') {
        S.sfx('newland');
        iris = 0;
        announce(e.name, 'Energy restored  ·  speed bonus ' + e.bonus);
      } else if (e.e === 'screen') { painted = ''; parts = []; floats = []; }
      else if (e.e === 'respawn') { S.sfx('respawn'); deadAt = null; burst(g.hero.x, g.hero.y - 10, 14, '#bfffd0', 40); }
      else if (e.e === 'over') {
        mode = 'over';
        const isBest = g.score > best;
        record();
        $('overscore').textContent = 'Score ' + g.score + (isBest ? '  ·  new best!' : '');
        $('namerow').hidden = !(entry || (SHARED && pending));
        $('name').value = pending && pending.name !== 'Player' ? pending.name : '';
        $('name').placeholder = 'Player';
        showScores();
        S.stop();
        S.sfx('over');
        show('over');
      } else if (e.e === 'rescue') {
        S.stop();
        S.sfx('rescue');
        announce('Clover is free!', 'Rescue 10000  ·  energy bonus ' + e.bonus);
      }
    }
  }

  /* ---------- drawing ---------- */
  function ambient(land, dt) {
    const want = { village: 14, woods: 26, fields: 18, cavern: 14, castle: 16 }[land];
    let n = 0;
    for (const p of parts) if (p.amb) n++;
    if (n < want && Math.random() < 0.3) {
      const x = Math.random() * W;
      const p = { amb: true, x, life: 3 + Math.random() * 3, size: 0.7 + Math.random(), grav: 0 };
      if (land === 'cavern') Object.assign(p, { y: 20 + Math.random() * 20, vx: 0, vy: 10, grav: 110, color: '#9fe8ff', size: 0.8 });
      else if (land === 'woods') Object.assign(p, { y: 60 + Math.random() * 100, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 8, color: '#e8ff8a', fly: true });
      else if (land === 'fields') Object.assign(p, { y: 40 + Math.random() * 120, vx: -28 - Math.random() * 20, vy: 2, color: '#fff6d8' });
      else if (land === 'castle') Object.assign(p, { y: 30 + Math.random() * 130, vx: 2, vy: -5, color: '#c9b8ff', size: 0.5 });
      else Object.assign(p, { y: 10 + Math.random() * 100, vx: -8, vy: 9 + Math.random() * 6, color: '#ffb46a', size: 1.2 });
      parts.push(p);
    }
    for (const p of parts) {
      p.life -= dt;
      p.vy += p.grav * dt;
      if (p.fly) { p.vx += (Math.random() - 0.5) * 30 * dt; p.vy += (Math.random() - 0.5) * 30 * dt; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    parts = parts.filter((p) => p.life > 0 && p.y < H);
  }

  function liveScenery(land, screen) {
    if (land === 'fields') {
      // clouds and windmill sails
      ctx.globalAlpha = 0.75;
      [[30, 28, 1], [150, 16, 0.7], [260, 46, 0.85]].forEach(([x, y, s]) => {
        const cx = (x + time * 4 * s) % (W + 80) - 40;
        A.oval(ctx, cx, y, 22 * s, 6 * s, '#ffffff');
        A.oval(ctx, cx - 8 * s, y - 4 * s, 11 * s, 7 * s, '#ffffff');
        A.oval(ctx, cx + 8 * s, y - 3 * s, 9 * s, 6 * s, '#ffffff');
      });
      ctx.globalAlpha = 1;
      for (let i = 0; i < 4; i++) {
        const a = time * 0.8 + i * Math.PI / 2;
        A.line(ctx, [232, 102, 232 + Math.cos(a) * 24, 102 + Math.sin(a) * 24], '#7a5a3c', 1.4);
        A.line(ctx, [232 + Math.cos(a + 0.12) * 9, 102 + Math.sin(a + 0.12) * 9, 232 + Math.cos(a + 0.12) * 23, 102 + Math.sin(a + 0.12) * 23], '#efe4c6', 3.5);
      }
    }
    for (const p of screen.pits) {
      if (p.kind === 'stream') {
        ctx.fillStyle = '#2a86b8';
        ctx.fillRect(p.x, GY + 9, p.w, H - GY - 9);
        for (let i = 0; i < 5; i++) {
          const y = GY + 11 + i * 4.5, off = (time * (14 + i * 5)) % 16;
          for (let x = p.x - 16 + off; x < p.x + p.w; x += 16) {
            const a = Math.max(p.x + 1, x), b = Math.min(p.x + p.w - 1, x + 7);
            if (b > a) A.line(ctx, [a, y, b, y], 'rgba(210,245,255,.6)', 1);
          }
        }
      }
    }
    for (const z of screen.haz) {
      if (z.kind === 'candles') {
        for (let i = 0; i < 3; i++) {
          const x = z.x + 2 + i * (z.w - 4) / 2, y = GY - (i === 1 ? z.h - 5 : z.h - 8) - 2;
          const f = Math.sin(time * 17 + i * 2) * 0.6;
          A.glow(ctx, x, y, 11, 'rgba(255,170,60,.45)');
          A.oval(ctx, x, y - f, 1.5, 3 + f, '#ffb13d');
          A.oval(ctx, x, y + 0.6, 0.7, 1.4, '#fff6c0');
        }
      }
    }
    if (land === 'castle') {
      [22, 190, 306].forEach((x, i) => {
        const f = Math.sin(time * 13 + i * 3);
        ctx.globalCompositeOperation = 'lighter';
        A.glow(ctx, x, 104, 34 + f * 2, 'rgba(255,140,50,.24)');
        ctx.globalCompositeOperation = 'source-over';
        A.box(ctx, x - 1.5, 106, 3, 12, 1, '#3a2a22');
        A.oval(ctx, x + f * 0.5, 102 - f * 0.5, 3, 6 + f, '#ff8a2a');
        A.oval(ctx, x, 104, 1.5, 3, '#ffe28a');
      });
    }
  }

  function drawHero() {
    const h = g.hero;
    if (g.state === 'dying') {
      const t = g.stateT;
      if (deadAt.why !== 'fall') {
        const y = deadAt.y - Math.sin(Math.min(1, t) * Math.PI) * 26 + Math.max(0, t - 1) * 30;
        A.inked(ctx, scale, deadAt.x - 30, y - 45, 60, 60, (k) => A.folk(k, deadAt.x, y, { face: h.face, t: time, pose: 'air', spin: -h.face * t * 9, dead: true }));
      }
      for (let i = 0; i < 3; i++) {
        const a = time * 6 + i * 2.1;
        A.circle(ctx, deadAt.x + Math.cos(a) * 9, deadAt.y - 30 + Math.sin(a) * 3, 1.5, '#ffe27a');
      }
      return;
    }
    A.oval(ctx, h.x, shadowY(h), Math.max(3, 10 - (shadowY(h) - h.y) * 0.1), 2.5, 'rgba(0,0,0,.28)');
    const pose = !h.ground ? 'air' : h.duck ? 'duck' : Math.abs(h.vx) > 1 ? 'run' : 'idle';
    A.inked(ctx, scale, h.x - 24, h.y - 40, 48, 46, (k) => A.folk(k, h.x, h.y, { face: h.face, t: pose === 'run' ? h.walkT : time, pose, vy: h.vy, squash }));
  }
  function shadowY(h) {
    let y = H + 20;
    for (const r of g.solids) if (h.x > r.x - 2 && h.x < r.x + r.w + 2 && r.y >= h.y - 0.5) y = Math.min(y, r.y);
    return y;
  }

  const FONT = '"Grandstander", "Trebuchet MS", sans-serif';
  function text(str, x, y, size, color, align) {
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.textAlign = align || 'left';
    ctx.lineWidth = size * 0.3;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2a1526';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  /* a little wooden sign for the score display */
  function plank(x, y, w, h) {
    A.box(ctx, x - 0.8, y - 0.8, w + 1.6, h + 2.6, 5, '#2a1526');
    A.box(ctx, x, y, w, h, 4.4, '#8a5432');
    A.box(ctx, x + 1, y + 1, w - 2, h * 0.42, 3, 'rgba(255,214,150,.22)');
    A.line(ctx, [x + 5, y + h - 3, x + w * 0.45, y + h - 3.6], 'rgba(60,30,15,.45)', 0.8);
    A.circle(ctx, x + 3.4, y + 3.4, 0.9, '#f1c66a');
    A.circle(ctx, x + w - 3.4, y + 3.4, 0.9, '#f1c66a');
  }
  function leaf(x, y, ang, len, fill) {
    A.oval(ctx, x, y, len + 0.7, len * 0.55 + 0.7, '#2a1526', ang);
    A.oval(ctx, x, y, len, len * 0.55, fill, ang);
  }

  function hud() {
    plank(5, 4, 60, 17);
    for (let i = 0; i < Math.min(5, g.lives); i++) {
      const x = 13 + i * 11;
      A.oval(ctx, x, 14, 4.3, 5, '#2a1526');
      A.oval(ctx, x, 14, 3.5, 4.2, '#e9ad5e');
      A.oval(ctx, x, 10.8, 4.6, 2.9, '#2a1526');
      A.oval(ctx, x, 10.8, 3.9, 2.2, '#96582a');
    }
    // energy is a vine that loses a leaf for every unit spent
    const low = g.energy <= 3;
    const col = low ? (time % 0.4 < 0.2 ? '#ff5a4d' : '#ffb39c') : g.energy <= C.ENERGY / 2 ? '#f6c844' : '#8fe05f';
    const x0 = 78, step = 8.4;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) ctx.lineTo(x0 - 5 + i * (C.ENERGY * step) / 60, 12.5 + Math.sin(i * 0.55) * 1.6);
    ctx.lineWidth = 3; ctx.strokeStyle = '#2a1526'; ctx.stroke();
    ctx.lineWidth = 1.4; ctx.strokeStyle = '#6d8f3a'; ctx.stroke();
    for (let i = 0; i < C.ENERGY; i++) {
      const up = i % 2 ? 1 : -1, x = x0 + i * step, y = 12.5 + up * 3.6 + Math.sin(time * 2 + i) * 0.35;
      if (i < g.energy) leaf(x, y, up * 0.75, 4, col);
      else A.circle(ctx, x, y - up * 1.6, 1, '#4d5b33');
    }
    plank(W - 94, 4, 62, 17);
    text(String(g.score).padStart(6, '0'), W - 63, 16.3, 10.5, '#ffeeb8', 'center');
  }

  function ribbon(title, sub, a, t) {
    ctx.globalAlpha = a;
    ctx.font = `800 15px ${FONT}`;
    const half = Math.max(62, ctx.measureText(title).width / 2 + 18), y = 36 - Math.max(0, 1 - t * 4) * 10, cx = W / 2;
    [-1, 1].forEach((d) => A.poly(ctx, [cx + d * (half - 6), y + 5, cx + d * (half + 18), y + 5, cx + d * (half + 11), y + 14, cx + d * (half + 18), y + 23, cx + d * (half - 6), y + 23], '#8e2b3e'));
    A.box(ctx, cx - half - 1, y - 1, half * 2 + 2, 23, 3, '#2a1526');
    A.box(ctx, cx - half, y, half * 2, 21, 2.4, '#d0454a');
    A.line(ctx, [cx - half + 4, y + 2.8, cx + half - 4, y + 2.8], '#f6c86a', 0.8);
    A.line(ctx, [cx - half + 4, y + 18.2, cx + half - 4, y + 18.2], '#f6c86a', 0.8);
    text(title, cx, y + 15.8, 15, '#fff0c2', 'center');
    if (sub) text(sub, cx, y + 34, 7.5, '#ffffff', 'center');
    ctx.globalAlpha = 1;
  }

  /* a storybook iris that opens on the hero when a new land begins; drawing only, the game keeps running */
  let iris = 1;
  function drawIris(dt) {
    if (iris >= 1) return;
    iris = Math.min(1, iris + dt / 0.55);
    ctx.beginPath();
    ctx.rect(-10, -10, W + 20, H + 20);
    ctx.arc(g.hero.x, g.hero.y - 16, 8 + iris * iris * 380, 0, Math.PI * 2, true);
    ctx.fillStyle = '#1a0e1f';
    ctx.fill();
  }

  function draw(dt) {
    const s = scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const route = g ? g.route : C.journeyScreens(1);
    const idx = g ? g.idx : 0;
    const { land, screen } = route[idx];
    const key = land.id + idx + ':' + (g ? g.journey : 0);
    if (painted !== key) { A.paintScreen(back, s, route, idx, C.solidsOf(screen)); painted = key; }
    ctx.drawImage(back, 0, 0);
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 6 : 0;
    if (sx) ctx.drawImage(back, sx * s, 0);
    ctx.setTransform(s, 0, 0, s, sx * s, 0);

    liveScenery(land.id, screen);
    A.tufts(ctx, land.id, C.solidsOf(screen), time, g ? g.hero.x : 70, g ? g.hero.y : GY);
    ambient(land.id, dt);

    if (screen.goal) {
      const q = screen.goal;
      const free = g && g.state === 'rescue';
      A.glow(ctx, q.x + 8, q.y - 12, 26, 'rgba(190,255,170,.4)');
      const cx = free ? Math.max(g.hero.x + 14, q.x + 6 - g.stateT * 20) : q.x + 8;
      A.inked(ctx, s, cx - 22, q.y - 42, 44, 46, (k) => A.folk(k, cx, q.y, {
        face: -1, t: time + 1, pose: free ? 'idle' : time % 2 < 1 ? 'idle' : 'air',
        tunic: '#d96aa8', tunicDark: '#a94b81', cap: '#c99a3e', scarf: '#ffe27a', flower: true
      }));
      if (!free) {                    // golden cage
        for (let i = -1; i <= 2; i++) A.line(ctx, [q.x + 4 + i * 8, q.y - 38, q.x + 4 + i * 8, q.y], 'rgba(255,210,90,.85)', 1);
        A.line(ctx, [q.x - 6, q.y - 38, q.x + 22, q.y - 38], '#ffd25a', 2);
      }
      const my = free ? 52 - g.stateT * 14 : 52;
      A.inked(ctx, s, 126, my - 34, 52, 46, (k) => A.magpie(k, 150, my, time, 0.85));
    }

    if (g) {
      for (const c of C.creatures(g)) {
        if (c.type === 'hawk') A.inked(ctx, s, c.x - 14, c.y - 12, 28, 24, (k) => A.hawk(k, c.x, c.y, time));
        else if (c.type === 'bat') A.inked(ctx, s, c.x - 13, c.y - 10, 26, 18, (k) => A.bat(k, c.x, c.y, time));
        else {
          A.line(ctx, [c.x, 0, c.x, c.y - 6], 'rgba(235,235,255,.55)', 0.6);
          A.inked(ctx, s, c.x - 11, c.y - 8, 22, 18, (k) => A.spider(k, c.x, c.y, time));
        }
      }
      drawHero();
    } else {                          // title backdrop
      A.inked(ctx, s, 48, GY - 42, 44, 46, (k) => A.folk(k, 70, GY, { face: 1, t: time, pose: 'idle' }));
      const my = 70 + Math.sin(time * 1.6) * 6;
      A.inked(ctx, s, 202, my - 48, 74, 64, (k) => A.magpie(k, 236, my, time, 1.2));
    }

    for (const p of parts) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      if (p.fly) A.glow(ctx, p.x, p.y, 4 + Math.sin(time * 5 + p.x) * 1.5, 'rgba(230,255,120,.7)');
      A.circle(ctx, p.x, p.y, p.size, p.color);
    }
    ctx.globalAlpha = 1;
    for (const f of floats) {
      f.t += dt;
      ctx.globalAlpha = Math.max(0, 1 - f.t);
      text(f.text, f.x, f.y - f.t * 18, 8, f.color, 'center');
    }
    floats = floats.filter((f) => f.t < 1);
    ctx.globalAlpha = 1;
    A.foreground(ctx, land.id, time);

    if (g) {
      drawIris(dt);
      hud();
      if (banner && mode !== 'over' && mode !== 'won') {
        banner.t += dt;
        const a = Math.min(1, banner.t * 5, (2.6 - banner.t) * 2);
        if (a > 0) ribbon(banner.title, banner.sub, a, banner.t);
        else banner = null;
      }
    }
  }

  /* ---------- loop ---------- */
  let last = 0, acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    last = now;
    if (mode !== 'paused') {
      time += dt;
      squash = Math.max(0, squash - dt * 7);
      shake = Math.max(0, shake - dt * 3);
    }
    if (mode === 'play') {
      acc += dt;
      while (acc >= C.DT) {
        acc -= C.DT;
        C.step(g, readInput());
        handle(g.events);
        if (mode !== 'play') break;
        if (g.state === 'rescue' && g.stateT > 4) {
          mode = 'won';
          saveBest();
          $('wonscore').textContent = 'Score ' + g.score;
          show('won');
          break;
        }
      }
      if (g && mode === 'play') {
        const low = g.energy <= 3 && g.state === 'play';
        S.setHurry(low);
        if (low && time - lastBeep > 0.8) { lastBeep = time; S.sfx('low'); }
        if (g.state === 'play') S.play(g.route[g.idx].land.id);
        else if (g.state === 'dying') S.stop();
      }
    } else {
      acc = 0;
      readInput();
    }
    draw(mode === 'paused' ? 0 : dt);
    requestAnimationFrame(frame);
  }

  // ?touch shows the on-screen controls on a computer too
  document.body.classList.toggle('desktop', matchMedia('(hover: hover) and (pointer: fine)').matches && !location.search.includes('touch'));
  setMute(muted);
  markSkill();
  resize();
  toTitle();
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  // used by the automated browser check
  window.__game = () => ({ g, mode });
})();
