/* Loop, rendering of the moving scene, menus, touch / keyboard / gamepad input. */
(function () {
  'use strict';
  const { Core: C, Art: A, Sound: S } = window;
  const W = C.W, H = C.H, GY = C.GY;
  const Story = window.Story;
  const landName = (land) => (land.id === 'castle' ? Story.keep : land.name);
  const $ = (id) => document.getElementById(id);
  const canvas = $('game'), ctx = canvas.getContext('2d');
  const back = document.createElement('canvas');

  const store = {
    get(k, d) { try { const v = localStorage.getItem('thistle.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('thistle.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };

  let scale = 3, g = null, mode = 'title', painted = '', best = store.get('best2', 0);
  let table = store.get('table2', []).filter((e) => e.name && e.name.trim().toLowerCase() !== 'player'), entry = null;
  let skill = Math.max(2, store.get('skill', 3));
  const wasMuted = store.get('muted', false);
  const prefs = Object.assign({ music: wasMuted ? 0 : 1, sfx: wasMuted ? 0 : 1, size: 1, lefty: 0, outfit: 0 }, store.get('prefs', {}));
  let saves = store.get('saves2', {}), leftFrom = null, wake = null;
  const OUTFITS = [
    {},
    { tunic: '#c8485a', tunicDark: '#93303f', cap: '#8e2b3e', scarf: '#ffe27a' },
    { tunic: '#4f8fd0', tunicDark: '#35679d', cap: '#2f5f94', scarf: '#ffffff' },
    { tunic: '#e6a92f', tunicDark: '#b17c18', cap: '#8a5a22', scarf: '#4f8fd0' }
  ];
  let parts = [], rings = [], floats = [], banner = null, squash = 0, bump = 0, leapt = false, lastPraise = 0, shake = 0, time = 0, lastBeep = 0, deadAt = null;

  /* ---------- sizing: portrait stacks the controls under the picture, landscape floats them ---------- */
  let V = W, cam = 0, camSnap = true;
  /* the left edge of the view, snapped to whole device pixels so nothing shimmers */
  function camera(dt) {
    let want = 0;
    if (V < W) {
      if (mode === 'intro') want = HOME - V * 0.6;
      else if (g) want = g.hero.x - V * (g.hero.face > 0 ? 0.3 : 0.7);
      want = Math.max(0, Math.min(W - V, want));
    }
    cam = camSnap ? want : cam + (want - cam) * Math.min(1, dt * 3);
    camSnap = false;
    return Math.round(cam * scale) / scale;
  }
  function resize() {
    const stage = $('stage');
    const vw = stage.clientWidth, vh = stage.clientHeight;
    if (!vw || !vh) return;
    // an upright phone gets a closer view that follows Jordie; everything else sees the whole screen
    V = !document.body.classList.contains('desktop') && vw / vh < 1.6 ? Math.round(Math.max(200, Math.min(W, H * vw / vh))) : W;
    const fit = Math.min(vw / V, vh / H);
    const cw = Math.floor(V * fit), ch = Math.floor(H * fit);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    scale = canvas.width / V;
    back.width = Math.round(W * scale);
    back.height = canvas.height;
    painted = '';
    camSnap = true;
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
    if (e.target.id === 'name') { if (e.key === 'Enter') { e.preventDefault(); addScore(); } return; }
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    S.init();
    if (!e.repeat && JUMPKEYS.includes(e.code) && mode === 'play') jumpQueued = true;
    if (!e.repeat && e.code === 'KeyP') togglePause();
    // Esc leaves only from the title screen (and comes back from the goodbye card); in a game it pauses
    if (!e.repeat && e.code === 'Escape') {
      if (document.body.classList.contains('leaving')) stay();
      else if ($('title').classList.contains('show')) leave();
      else togglePause();
    }
    if (!e.repeat && (e.code === 'Enter' || e.code === 'Space') && mode !== 'play') {
      const b = document.querySelector('.panel.show button.primary:not([hidden])');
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
  function start(from) {
    send();
    unstash();
    S.init();
    S.sfx('blip');
    const at = from && saves[skill] && Object.assign({}, saves[skill], { idx: spotOf(saves[skill]) });
    g = C.newGame(skill, at ? { journey: at.journey, route: C.journeyScreens(at.journey), idx: at.idx, farthest: at.idx, score: at.score } : undefined);
    keepAwake();
    mode = 'play';
    parts = [];
    floats = [];
    painted = '';
    camSnap = true;
    pendingMap = 0;
    deadAt = null;
    iris = 0;
    turn = 1;
    flyby = 9;
    banner = null;
    if (at) announce(landName(g.route[g.idx].land), '');
    else { mode = 'intro'; opening = 0; document.body.classList.add('story'); }
    show(null);
  }
  function toTitle() {
    send();
    document.body.classList.remove('story');
    shared();
    mode = 'title';
    g = null;
    painted = '';
    camSnap = true;
    entry = null;
    showScores();
    showResume();
    S.setHurry(false);
    S.play('title');
    show('title');
  }
  /* the farthest land reached on each difficulty can be picked up again */
  function keepPlace(journey, idx, score) {
    const old = saves[g.skill];
    if (old && (old.journey > journey || (old.journey === journey && spotOf(old) > idx))) return;
    saves[g.skill] = { journey, idx, score, land: g.route[idx].land.id };
    store.set('saves2', saves);
  }
  /* older saves held only a screen number, counted before screens were added */
  function spotOf(at) {
    const land = at.land || (at.journey > 1 ? { 0: 'village', 1: 'woods', 5: 'fields', 9: 'cavern', 13: 'castle' } : { 0: 'village', 1: 'woods', 4: 'fields', 7: 'cavern', 10: 'castle' })[at.idx];
    return Math.max(0, C.journeyScreens(at.journey).findIndex((r) => r.land.id === land));
  }
  function showResume() {
    const at = saves[skill], b = $('resumeland');
    const spot = at && C.journeyScreens(at.journey)[spotOf(at)];
    b.hidden = !spot || (at.journey === 1 && spotOf(at) === 0);
    if (!b.hidden) b.textContent = 'Carry on: ' + landName(spot.land);
    $('start').textContent = b.hidden ? 'Play' : 'Start over';
    $('start').className = b.hidden ? 'primary' : 'plain';
  }
  /* a real name is something typed that is not the placeholder 'Player' */
  function realName(n) { return !!n && n.trim() !== '' && n.trim().toLowerCase() !== 'player'; }
  function savedName() { const n = store.get('name', ''); return realName(n) ? n.trim() : ''; }
  /* a run that is swiped away mid-game still reaches the score table next time */
  function stash() { if (g && !g.practice && g.score > 0 && mode !== 'title' && mode !== 'over') store.set('unsent2', { name: savedName() || 'Player', score: g.score, skill: g.skill, journey: g.journey }); }
  function unstash() { store.set('unsent2', null); }
  function keepAwake() {
    if (!navigator.wakeLock || wake) return;
    navigator.wakeLock.request('screen').then((w) => { wake = w; w.addEventListener('release', () => { wake = null; }); }).catch(() => {});
  }
  function leave() {
    if (document.body.classList.contains('leaving')) return;
    endOpening();
    endMap();                       // skip these first, so Keep playing returns to the game and not to a frozen story
    leftFrom = { mode, panel: (document.querySelector('.panel.show') || {}).id || null };
    stash();
    send();
    if (mode === 'play') mode = 'paused';
    show('bye');
    $('byetitle').hidden = leftFrom.mode === 'title';       // already at the title: nothing to go back to
    document.body.classList.add('leaving');
    S.suspend();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (wake) wake.release().catch(() => {});
    window.close();                 // only works where the phone allows it; otherwise the goodbye card stays
  }
  function stay() {
    document.body.classList.remove('leaving');
    unstash();
    if (leftFrom.mode !== 'paused') S.resume();
    if (leftFrom.mode === 'play') { mode = 'play'; show(null); keepAwake(); } else show(leftFrom.panel);
  }
  function applyPrefs() {
    S.setMusic(!!prefs.music);
    S.setSfx(!!prefs.sfx);
    document.documentElement.style.setProperty('--k', prefs.size);
    document.body.classList.toggle('lefty', !!prefs.lefty);
    document.querySelectorAll('[data-set]').forEach((b) => b.classList.toggle('sel', +b.dataset.v === +prefs[b.dataset.set]));
    $('mute').classList.toggle('off', !prefs.music);
    $('mute').setAttribute('aria-label', prefs.music ? 'Music on' : 'Music off');
  }
  function setPref(k, v) { prefs[k] = v; store.set('prefs', prefs); applyPrefs(); }

  function togglePause() {
    if (document.body.classList.contains('leaving')) return;
    endOpening();
    endMap();
    if (mode === 'play') { mode = 'paused'; show('paused'); S.suspend(); }
    else if (mode === 'paused') { mode = 'play'; show(null); S.resume(); }
  }
  function saveBest() { if (g && !g.practice && g.score > best) { best = g.score; store.set('best2', best); return true; } return false; }

  /* top ten on this device; one entry per game, placed when the game ends or is quit */
  function record() {
    if (g && g.practice) return;
    saveBest();
    unstash();
    entry = null;
    if (!g || g.score <= 0) return;
    const e = { name: savedName() || 'Player', score: g.score, skill: g.skill, journey: g.journey };
    pending = e;
    latest = e;
    if (realName(e.name)) keepScore(e);          // an unnamed score is not kept until it has a name
  }
  function keepScore(e) {
    const next = table.concat(e).sort((a, b) => b.score - a.score).slice(0, 10);
    if (!next.includes(e)) return;
    table = next;
    entry = e;
    store.set('table2', table);
  }
  /* shared family table: set SHARED to the relay's /scores address to switch it on (see server/) */
  const SHARED = 'https://jordies-adventure-scores.harpmudd.workers.dev/scores';
  let family = null, pending = null;
  let latest = null, flash = null;      // the run just finished, and the score to flash on the High scores screen
  function shared(body) {
    if (!SHARED) return;
    if (body && !realName(body.name)) return;   // never post an unnamed score
    fetch(SHARED, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive: true } : {})
      .then((r) => (r.ok ? r.json() : null))
      .then((list) => { if (Array.isArray(list)) { family = list; showScores(); } })
      .catch(() => {});                       // offline: this phone's own table stays
  }
  /* sent once, after the player has had the chance to type a name */
  function send() { if (pending) { shared(pending); pending = null; } }

  const same = (a, b) => a === b || (a.name === b.name && a.score === b.score && a.skill === b.skill);
  const topTen = (rows, e) => rows.some((r) => same(r, e)) || rows.length < 10 || e.score > rows[9].score;
  function showScores() {
    let rows = family || table;
    // the family list may not have caught up with a score only just sent, so put it in its place meanwhile
    if (flash && !rows.some((r) => same(r, flash))) rows = rows.concat(flash).sort((a, b) => b.score - a.score).slice(0, 10);
    const flashing = flash && rows.find((r) => same(r, flash));
    const mine = (e) => e === entry || (family && entry && e.name === entry.name && e.score === entry.score);
    document.querySelectorAll('.scores').forEach((list) => {
      list.textContent = '';
      rows.forEach((e) => {
        const li = document.createElement('li'), row = document.createElement('div');
        row.className = 'row';
        const part = (cls, text) => { const el = document.createElement('span'); el.className = cls; el.textContent = text; row.append(el); };
        part('who', e.name);
        part('tag', (C.SKILLS[e.skill] || C.SKILLS[3]).name + (e.journey ? ' · J' + e.journey : ''));
        part('pts', e.score);
        li.append(row);
        li.classList.toggle('new', !!mine(e) || e === flashing);
        li.classList.toggle('flash', e === flashing);
        list.append(li);
      });
    });
    $('noscores').hidden = !!rows.length;
    $('scorehead').textContent = family ? 'Family high scores' : 'High scores';
  }
  $('name').addEventListener('input', () => {
    const typed = $('name').value.trim(), name = typed || 'Player';
    $('nameerr').hidden = true;
    if (pending) pending.name = name;
    if (realName(typed)) store.set('name', typed);
    if (!entry && pending && realName(typed)) keepScore(pending);
    else if (entry && !realName(typed)) { table = table.filter((e) => e !== entry); entry = null; store.set('table2', table); }
    if (!entry) { showScores(); return; }
    entry.name = name;
    store.set('table2', table);
    showScores();
  });

  document.querySelectorAll('[data-skill]').forEach((b) => {
    b.addEventListener('click', () => {
      skill = +b.dataset.skill;
      store.set('skill', skill);
      markSkill();
      showResume();
      S.init();
      S.sfx('blip');
    });
  });
  function markSkill() { document.querySelectorAll('[data-skill]').forEach((b) => b.classList.toggle('sel', +b.dataset.skill === skill)); }
  $('start').addEventListener('click', () => start(false));
  $('resumeland').addEventListener('click', () => start(true));
  $('again').addEventListener('click', () => start(false));
  $('exit').addEventListener('click', leave);
  $('stay').addEventListener('click', stay);
  /* from the goodbye card back to the title: a game in progress is kept like Quit to title does, a finished one is already kept */
  $('byetitle').addEventListener('click', () => {
    const from = leftFrom.mode;
    document.body.classList.remove('leaving');
    S.resume();
    if (from === 'won') { mode = 'won'; endGame(true); return; }       // a rescue not yet put on the table: name it first
    if (from !== 'over' && from !== 'title') record();
    toTitle();
  });
  document.querySelectorAll('[data-set]').forEach((b) => b.addEventListener('click', () => { S.init(); setPref(b.dataset.set, +b.dataset.v); S.sfx('blip'); }));
  $('menu').addEventListener('click', toTitle);
  /* the game is finished, out of tries or after a rescue: keep the score and offer to put a name to it */
  let wonBest = false;
  function endGame(won) {
    delete saves[g.skill];                 // the next game starts from the beginning
    store.set('saves2', saves);
    mode = 'over';
    const isBest = won ? wonBest : g.score > best;
    record();
    $('overscore').textContent = 'Score ' + g.score + (isBest ? '  ·  new best!' : '');
    // a name is only asked for when the score beats tenth place
    const rows = family || table.filter((r) => r !== entry);
    if (pending && !(rows.length < 10 || pending.score > rows[9].score)) pending = null;
    $('namerow').hidden = !(pending && (entry || SHARED));
    // when there is a score to keep, putting a name to it is the thing to do next
    $('addscore').hidden = $('namerow').hidden;
    $('again').textContent = won ? 'Play again' : 'Try again';
    $('again').className = $('namerow').hidden ? 'primary' : 'plain';
    const known = savedName();
    $('name').value = known || (pending && realName(pending.name) ? pending.name : '');
    if (pending && known) pending.name = known;
    if (entry && known) entry.name = known;
    $('name').placeholder = 'Your name';
    $('nameerr').hidden = true;
    showScores();
    S.stop();
    if (!won) S.sfx('over');
    show('over');
  }
  /* the name goes on the table (and to the family list, once) and it is back to the title;
     a score good enough for the top ten is then shown there, flashing */
  function addScore() {
    if (mode !== 'over') return;
    if (!$('namerow').hidden && !realName($('name').value)) {
      $('nameerr').hidden = false;
      $('name').focus();
      return;
    }
    $('name').blur();
    S.sfx('blip');
    const mine = latest && topTen(family || table, latest) ? latest : null;
    toTitle();
    if (!mine) return;
    flash = mine;
    showScores();
    show('scores');
  }
  /* settings open from the title or from pause, and Done goes back to whichever it was */
  let settingsFrom = 'title';
  function openSettings() {
    settingsFrom = mode === 'paused' ? 'paused' : 'title';
    S.init();
    S.sfx('blip');
    show('settings');
  }
  document.querySelectorAll('.settings').forEach((b) => b.addEventListener('click', openSettings));
  $('scorebtn').addEventListener('click', () => { S.init(); S.sfx('blip'); flash = null; showScores(); shared(); show('scores'); });
  $('scoresdone').addEventListener('click', () => { S.sfx('blip'); flash = null; showScores(); show('title'); });
  $('done').addEventListener('click', () => { S.sfx('blip'); show(settingsFrom); });
  $('howbtn').addEventListener('click', () => { S.sfx('blip'); show('howto'); });
  $('howdone').addEventListener('click', () => { S.sfx('blip'); show('settings'); });
  $('addscore').addEventListener('click', addScore);
  $('finish').addEventListener('click', () => { S.sfx('blip'); endGame(true); });
  $('quit').addEventListener('click', () => { record(); S.resume(); toTitle(); });
  $('resume').addEventListener('click', togglePause);
  $('pause').addEventListener('click', togglePause);
  $('onward').addEventListener('click', () => {
    C.nextJourney(g);
    keepPlace(g.journey, 0, g.score);
    iris = 0;
    mode = 'play';
    painted = '';
    announce('Journey ' + g.journey, Story.again);
    show(null);
  });
  let wasSilent = false;   // was the sound still asleep when this press began?
  $('mute').addEventListener('click', () => {
    S.init();
    if (prefs.music && wasSilent) { wasSilent = false; return; }   // nothing was playing yet: this tap starts it, not stops it
    setPref('music', prefs.music ? 0 : 1);
  });
  /* share: phones get their own share sheet, computers get the link copied */
  const LINK = 'https://harpmudd.github.io/jordies-adventure/';
  let shareTimer = 0;
  $('share').addEventListener('click', () => {
    const label = $('share').querySelector('span');
    const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(LINK) : Promise.reject()).then(() => {
      label.textContent = 'Copied!';
      clearTimeout(shareTimer);
      shareTimer = setTimeout(() => { label.textContent = 'Share'; }, 2000);
    }).catch(() => window.prompt('Copy this link to share the game:', LINK));
    if (navigator.share && !document.body.classList.contains('desktop')) {
      navigator.share({ title: 'Jordie’s Adventure', text: 'Come play Jordie’s Adventure!', url: LINK })
        .catch((e) => { if (e.name !== 'AbortError') copy(); });   // closing the sheet is not an error
    } else copy();
  });
  const fsEl = document.documentElement;
  if (!fsEl.requestFullscreen) $('full').hidden = true;
  $('full').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else fsEl.requestFullscreen().catch(() => {});
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stash(); send(); }
    pointers.clear();
    refreshTouch();
    for (const k in keys) keys[k] = false;
    if (document.hidden) { if (mode === 'play' || mode === 'map') togglePause(); S.suspend(); }
    else if (!document.body.classList.contains('leaving')) {
      if (mode !== 'paused') S.resume();
      if (mode === 'play' || mode === 'paused') { unstash(); keepAwake(); }
    }
  });
  /* browsers keep sound asleep until a touch, click or key; phones count the finger lifting, not landing */
  ['pointerdown', 'keydown'].forEach((type) => window.addEventListener(type, () => { wasSilent = !S.running(); }, { capture: true }));
  ['pointerup', 'touchend', 'click', 'keydown'].forEach((type) => window.addEventListener(type, () => S.init(), { capture: true }));
  window.addEventListener('pointerdown', (e) => {
    S.init();
    if (e.target.closest && e.target.closest('#tools')) return;
    if (mode === 'intro' && opening > 0.4) endOpening();
    else if (mode === 'map' && mapT > 0.6) endMap();
  }, { capture: true });
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (mode === 'intro' && opening > 0.4) endOpening();
    else if (mode === 'map' && mapT > 0.6) endMap();
  });

  /* ---------- effects ---------- */
  /* footsteps, and a call from each creature as it arrives */
  let nextStep = 0, cackle = 3, heard = [];
  function voices(dt) {
    const h = g.hero;
    if (g.state !== 'play') return;
    if (h.ground && Math.abs(h.vx) > 1 && time > nextStep) { nextStep = time + 0.2; S.sfx('step'); dust(h.x - h.face * 3, h.y); }
    C.creatures(g).forEach((c, i) => {
      const near = c.type === 'spider' ? c.y > 80 : c.x < cam + V - 4 && c.x > cam;
      if (near && !heard[i]) S.sfx(c.type);
      heard[i] = near;
    });
    if (g.route[g.idx].screen.goal && (cackle -= dt) <= 0) { cackle = 5 + Math.random() * 3; S.sfx('squirrel'); }
  }

  /* ---------- story moments and page turns: drawing only, the rules never see them ---------- */
  let opening = 0, turn = 1, turnDir = 1, flyby = 9, still = 0;
  const oldPage = document.createElement('canvas'), newPage = document.createElement('canvas');
  const LEAD = 5.6, OPENING = 9.6 + LEAD, HOME = 172, GRAB = 4.4;   // LEAD: a chat between the two before the King comes
  const DUSTY = { tunic: '#c9a06a', tunicDark: '#9a7444', cap: '#7a5a3a', scarf: '#3fb0a0' };
  /* the neighbours who turn up to celebrate, each their own person; x is where they stop */
  const NEIGHBOURS = [
    { x: 30, tunic: '#c8485a', tunicDark: '#93303f', cap: '#6d3b1f', scarf: '#ffe27a', look: { girl: true, hairStyle: 'puffs', skin: '#8a5434', skinDark: '#6c3d24', hair: '#231512' } },
    { x: 62, tunic: '#4f8fd0', tunicDark: '#35679d', cap: '#4f5a68', scarf: '#c8485a', look: { hairStyle: 'elder', skin: '#f6d3bb', skinDark: '#dda88c', hair: '#d9dde6' } },
    { x: 96, tunic: '#e6a92f', tunicDark: '#a8761c', cap: '#8e4a24', scarf: '#2f8a6a', look: { hairStyle: 'curls', skin: '#c58a5c', skinDark: '#a06a42', hair: '#2a1a14' } },
    { x: 128, tunic: '#7a58c0', tunicDark: '#543a8a', cap: '#a86b32', scarf: '#ff8fb0', look: { girl: true, hairStyle: 'braid', skin: '#e3ac78', skinDark: '#bd8354', hair: '#1c1117' } }
  ];
  function pageTurn(dir) {
    oldPage.width = newPage.width = canvas.width;
    oldPage.height = newPage.height = canvas.height;
    oldPage.getContext('2d').drawImage(canvas, 0, 0);
    turn = 0;
    turnDir = dir;
  }
  function drawTurn(dt) {
    if (turn >= 1) return;
    turn = Math.min(1, turn + dt / 0.4);
    const k = turn * turn * (3 - 2 * turn), w = canvas.width;
    newPage.getContext('2d').drawImage(canvas, 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(oldPage, -turnDir * k * w, 0);
    ctx.drawImage(newPage, turnDir * (1 - k) * w, 0);
    ctx.fillStyle = 'rgba(40,20,30,.35)';
    ctx.fillRect(turnDir > 0 ? (1 - k) * w - 6 : k * w, 0, 6, canvas.height);
  }
  function endOpening() {
    if (mode !== 'intro') return;
    mode = 'play';
    jumpQueued = false;
    iris = 0;
    camSnap = true;
    document.body.classList.remove('story');
    announce(landName(g.route[0].land), '');
  }

  /* split a line of speech so it fits in max world units */
  function wrap(str, size, max) {
    ctx.font = `800 ${size}px ${FONT}`;
    const lines = [''];
    str.split(' ').forEach((word) => {
      const last = lines[lines.length - 1], next = last ? last + ' ' + word : word;
      if (last && ctx.measureText(next).width > max) lines.push(word);
      else lines[lines.length - 1] = next;
    });
    return lines;
  }
  /* where each character is, as [left, top, right, bottom], so speech bubbles can stay off them */
  const folkBox = (x, y) => [x - 12, y - 40, x + 12, y];
  const kingBox = (x, y, s) => [x - 27 * s, y - 38 * s, x + 29 * s, y + 14 * s];
  const spots = {};
  /* a speech bubble beside its speaker: the first place clear of everyone, between the edges lo and hi */
  function bubble(who, str, lo, hi, top, others, under) {
    const lines = wrap(str, 11, Math.min(132, hi - lo - 24));
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 18, h = lines.length * 13 + 9;
    const [l, t, r, b] = who, cx = (l + r) / 2, above = t - h - 10, beside = t - h / 2;
    const places = [[cx - w / 2, above], [cx + 8 - w, above], [cx - 8, above], [l - w - 11, beside], [r + 11, beside],
      [cx - w - 18, above - 22], [cx + 18, above - 22], [cx - w / 2, above - 40]];
    // someone with a character right on top of them speaks from underneath, so the words are plainly theirs
    if (under) places.unshift([cx - w / 2, b + 11], [cx + 10 - w, b + 8], [cx - 10, b + 8]);
    const boxes = [who].concat(others || []);
    const fit = places.map(([px, py]) => {
      const bx = Math.max(lo + 4, Math.min(hi - 4 - w, px)), by = Math.max(top || 3, Math.min(H - 4 - h, py));
      const over = boxes.reduce((sum, o) => sum + Math.max(0, Math.min(bx + w, o[2]) - Math.max(bx, o[0])) * Math.max(0, Math.min(by + h, o[3]) - Math.max(by, o[1])), 0);
      return { bx, by, over };
    });
    // stay where it is while that is still clear, so it does not hop about
    let n = spots[str];
    if (n === undefined || fit[n].over > 0) n = fit.reduce((best, f, i) => (f.over < fit[best].over ? i : best), 0);
    spots[str] = n;
    const { bx, by } = fit[n];
    // the tail leaves the nearest edge and points at the speaker
    const sx = Math.max(l, Math.min(r, bx + w / 2)), sy = Math.max(t, Math.min(t + 12, by + h / 2));
    let px = Math.max(bx + 10, Math.min(bx + w - 10, sx)), py = Math.max(by + 8, Math.min(by + h - 8, sy));
    if (sy > by + h) py = by + h - 1;
    else if (sy < by) py = by + 1;
    else px = sx < bx ? bx + 1 : bx + w - 1;
    const d = Math.hypot(sx - px, sy - py) || 1, ux = (sx - px) / d, uy = (sy - py) / d, len = Math.max(7, Math.min(13, d - 1));
    const tail = (half, extra) => [px - uy * half, py + ux * half, px + uy * half, py - ux * half, px + ux * (len + extra), py + uy * (len + extra)];
    A.poly(ctx, tail(7, 2.4), '#2a1526');
    A.box(ctx, bx - 1.6, by - 1.6, w + 3.2, h + 3.2, 10, '#2a1526');
    A.box(ctx, bx, by, w, h, 8.6, '#fffaec');
    A.poly(ctx, tail(4.8, 0), '#fffaec');
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2a1526';
    lines.forEach((line, i) => ctx.fillText(line, bx + w / 2, by + 15 + i * 13));
  }

  /* Dusty and Jordie are out in the evening; the King swoops in and carries Dusty off */
  function drawOpening(t) {
    const fly = Math.max(0, t - GRAB);
    const k = Math.max(0, Math.min(1, (t - 1.8) / (GRAB - 1.8)));
    const bx = t < GRAB ? 390 - (390 - HOME) * k * k : HOME + fly * fly * 7 + fly * 7;
    const by = t < GRAB ? 46 + (GY - 72) * k * k - 24 * k : GY - 50 - fly * 20;
    const dx = t < GRAB ? HOME : bx, dy = t < GRAB ? GY : by + 49;   // slung low enough that the King never hides her face
    const run = Math.max(0, t - 8.4), jx = HOME - 52 + run * 55;
    A.inked(ctx, scale, jx - 24, GY - 48, 48, 54, (c) => A.folk(c, jx, GY, Object.assign({ face: 1, t: time, pose: run ? 'run' : 'idle', hat: A.hat, scared: t > GRAB && t < 7.4 }, OUTFITS[prefs.outfit])), HERO_INK);
    A.inked(ctx, scale, dx - 24, dy - 50, 48, 54, (c) => A.folk(c, dx, dy, Object.assign({
      face: -1, t: time, pose: t < GRAB ? 'idle' : 'air', vy: -50, hat: A.hat, wave: t < 1.8, scared: t > GRAB
    }, DUSTY)));
    A.inked(ctx, scale, bx - 30, by - 42, 66, 56, (c) => A.squirrel(c, bx, by, time, 1.05, { flap: true }));
    const says = Story.says, lo = cam, hi = cam + V;
    const jordie = folkBox(jx, GY), dusty = folkBox(dx, dy), king = kingBox(bx, by, 1.05);
    if (opening > 0.5 && opening < 2.7) bubble(dusty, says.hello, lo, hi, 48, [jordie, king]);
    else if (opening > 2.8 && opening < 5) bubble(jordie, says.reply, lo, hi, 48, [dusty, king]);
    else if (opening > 5.1 && opening < 7.5) bubble(dusty, says.hark, lo, hi, 48, [jordie, king]);
    else if (t > GRAB && t < 6) bubble(king, says.mine, lo, hi, 48, [jordie, dusty]);
    else if (t > 6 && t < 7.2) bubble([dx - 12, dy - 28, dx + 12, dy], says.help, lo, hi, 48, [jordie, king], true);
    else if (t > 7.4) bubble(jordie, says.coming, lo, hi, 48);
  }
  /* the line of narration across the top, in view units */
  function narrate(t) {
    const line = Story.opening[t < GRAB - 0.4 ? 0 : t < 7.3 ? 1 : 2], lines = wrap(line, 11.5, V - 34);
    A.box(ctx, 8, 8, V - 16, lines.length * 14 + 10, 8, 'rgba(36,16,34,.9)');
    lines.forEach((l, i) => text(l, V / 2, 23 + i * 14, 11.5, '#fff0c2', 'center'));
  }

  /* between lands: a map shows how much closer Jordie has come to the Keep */
  const STOPS = ['village', 'woods', 'fields', 'cavern', 'castle'], MAP = 3.6;
  let mapT = 0, pendingMap = 0;
  function showMap() {
    mode = 'map';
    mapT = 0;
    banner = null;
    floats = [];
    turn = 1;
  }
  function endMap() {
    if (mode !== 'map') return;
    mode = 'play';
    jumpQueued = false;
    iris = 0;
    camSnap = true;
    announce(landName(g.route[g.idx].land), '');
    floats.push({ x: null, y: 100, text: 'Energy restored  +' + pendingMap, t: -0.8, color: '#c8ffae' });
    pendingMap = 0;
    flyby = 0;
  }
  function place(c, kind, x, y) {
    if (kind === 'village') {
      A.box(c, x - 9, y - 14, 18, 14, 1, '#c98a52');
      A.poly(c, [x - 13, y - 13, x, y - 26, x + 13, y - 13], '#b02f40');
      A.box(c, x - 3, y - 8, 6, 8, 2, '#5a3018');
    } else if (kind === 'woods') {
      [[-10, 0.8], [10, 0.9], [0, 1.2]].forEach(([dx, s]) => {
        A.box(c, x + dx - 1.5, y - 7, 3, 7, 1, '#6b4428');
        A.poly(c, [x + dx - 8 * s, y - 6, x + dx, y - 6 - 20 * s, x + dx + 8 * s, y - 6], s > 1 ? '#3f8a46' : '#2f6b3a');
      });
    } else if (kind === 'fields') {
      A.oval(c, x - 7, y - 1, 15, 11, '#c9a93a');
      A.oval(c, x + 9, y - 1, 13, 15, '#e3c350');
      A.line(c, [x - 18, y - 1, x + 20, y - 1], '#8a6236', 2);
      [-13, -7, -1].forEach((dx) => A.line(c, [x + dx, y - 3, x + dx + 3, y - 10], '#f6e08a', 1.4));
      [10, 16].forEach((dx) => A.box(c, x + dx - 1, y - 14, 2.4, 13, 1, '#7a4628'));
      A.line(c, [x + 8, y - 10, x + 18, y - 10], '#7a4628', 1.8);
    } else if (kind === 'cavern') {
      A.oval(c, x, y - 6, 17, 13, '#4a4278');
      [[-7, 10], [1, 17], [9, 11]].forEach(([dx, h]) => A.poly(c, [x + dx - 4, y - 1, x + dx, y - 1 - h, x + dx + 4, y - 1], '#8fe4f4'));
    } else {
      A.box(c, x - 13, y - 22, 26, 22, 1, '#8d81a6');
      [-18, 10].forEach((dx) => { A.box(c, x + dx, y - 30, 8, 30, 1, '#6f6390'); A.poly(c, [x + dx - 2, y - 30, x + dx + 4, y - 42, x + dx + 10, y - 30], '#b02f40'); });
      A.box(c, x - 4, y - 11, 8, 11, 4, '#3a2a40');
    }
  }
  function drawMap() {
    const to = STOPS.indexOf(g.route[g.idx].land.id), from = Math.max(0, to - 1);
    const stop = (i) => ({ x: 26 + i * (V - 52) / 4, y: [146, 122, 148, 124, 140][i] });
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    A.box(ctx, -2, -2, V + 4, H + 4, 0, '#8a5432');
    A.box(ctx, 5, 5, V - 10, H - 10, 9, '#f3ddae');
    for (let i = 0; i < 26; i++) A.oval(ctx, 12 + (i * 67) % (V - 24), 84 + (i * 41) % 100, 5, 1.6, 'rgba(150,110,60,.18)');
    for (let i = 0; i < 4; i++) {
      const a = stop(i), b = stop(i + 1);
      for (let k = 0.08; k < 1; k += 0.14) A.circle(ctx, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + 3, 2, i < to ? '#b02f40' : '#b59a6c');
    }
    STOPS.forEach((id, i) => {
      const p = stop(i);
      A.oval(ctx, p.x, p.y + 2, 19, 6, i === to ? '#ffd25e' : '#d9bd86');
      A.inked(ctx, scale, p.x - 24, p.y - 46, 48, 50, (c) => place(c, id, p.x, p.y));
    });
    const a = stop(from), b = stop(to), k = Math.max(0, Math.min(1, (mapT - 0.4) / 2)), going = k > 0 && k < 1;
    const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k + 12;
    A.halo(ctx, x, y - 15, 24, HERO_GLOW);
    A.inked(ctx, scale, x - 24, y - 48, 48, 54, (c) => A.folk(c, x, y, Object.assign({ face: 1, t: time, pose: going ? 'run' : 'idle', hat: A.hat }, OUTFITS[prefs.outfit])), HERO_INK);
    // the King watches from the corner, and gets crosser the closer Jordie comes
    const kx = V - 30, ky = 62 + Math.sin(time * 2) * 2 + (to === 4 ? Math.sin(time * 30) : 0);
    A.inked(ctx, scale, kx - 30, ky - 42, 66, 56, (c) => A.squirrel(c, kx, ky, time, 0.95, { flap: false }));
    const taunt = Story.taunts[g.route[g.idx].land.id];
    const lands = STOPS.map((id, i) => { const p = stop(i); return [p.x - 20, p.y - 40, p.x + 20, p.y + 8]; });
    if (taunt && mapT > 0.5) bubble(kingBox(kx, 62, 0.95), taunt.replace(/"/g, ''), 0, V, 3, lands.concat([folkBox(x, y)]));
    ribbon(landName(g.route[g.idx].land), '', 1, 1, 172);
  }

  function announce(title, sub) { banner = { title, sub, t: 0 }; }
  function burst(x, y, n, color, speed, up) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up || 0), life: 0.3 + Math.random() * 0.5, color, size: 0.6 + Math.random() * 1.4, grav: 140 });
    }
  }
  /* a little kicked-up puff behind running feet */
  function dust(x, y) {
    const col = A.xmas && g && { village: 1, woods: 1, fields: 1 }[g.route[g.idx].land.id] ? '#ffffff' : '#e3d6bc';
    for (let i = 0; i < 2; i++) parts.push({ x: x + (Math.random() - 0.5) * 3, y: y - 1, vx: -g.hero.face * (8 + Math.random() * 10), vy: -6 - Math.random() * 8, life: 0.35, color: col, size: 0.9 + Math.random() * 0.8, grav: 30 });
  }
  /* rings that open out from a big leap or a treat */
  function drawRings(dt) {
    for (const r of rings) {
      r.t += dt;
      const k = r.t / 0.45;
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.beginPath();
      ctx.arc(r.x, r.y, 3 + k * 14, 0, Math.PI * 2);
      ctx.strokeStyle = r.c;
      ctx.lineWidth = 1.6 * (1 - k) + 0.3;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    rings = rings.filter((r) => r.t < 0.45);
  }
  /* little four-point stars for anything worth cheering */
  function sparkle(x, y, n, colors, speed, up) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.6);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (up || 0), life: 0.6 + Math.random() * 0.4, color: colors[i % colors.length], size: 2.2 + Math.random() * 1.8, grav: 70, star: true });
    }
  }
  const PRAISE = ['Hooray!', 'Lovely!', 'Nice jump!', 'Super!', 'Wheee!', 'Well done!'];
  function praise() {
    if (time - lastPraise < 2.5) return;
    lastPraise = time;
    floats.push({ x: g.hero.x, y: g.hero.y - 46, text: PRAISE[Math.floor(Math.random() * PRAISE.length)], t: -0.25, color: '#ffd25e', big: true });
  }
  function handle(events) {
    for (const e of events) {
      if (e.e === 'jump') { S.sfx('jump'); leapt = false; burst(e.x, e.y, 5, '#e8dcc0', 25); }
      else if (e.e === 'leap') { S.sfx('leap'); leapt = true; burst(e.x, e.y, 10, '#fff3a8', 50); sparkle(e.x, e.y - 8, 7, ['#fff3a8', '#ffffff'], 46); rings.push({ x: e.x, y: e.y - 6, t: 0, c: '#fff3a8' }); }
      else if (e.e === 'land') { S.sfx('land'); squash = 1; if (leapt) { bump = 1; leapt = false; } burst(e.x, e.y, 9, '#d8cbb0', 34); }
      else if (e.e === 'treat') { S.sfx('treat'); sparkle(e.x, e.y, 12, ['#ffd25e', '#ffffff', '#ff8fb0'], 62, 20); rings.push({ x: e.x, y: e.y, t: 0, c: '#ffd25e' }); floats.push({ x: e.x, y: e.y - 4, text: '+' + e.pts, t: 0, color: '#ffe27a' }); }
      else if (e.e === 'points') {
        S.sfx('points');
        if (!g.practice) floats.push({ x: e.x, y: e.y, text: '+' + e.pts, t: 0, color: '#ffffff' });
        sparkle(g.hero.x, g.hero.y - 30, 6, ['#ffd25e', '#8fe05f', '#7ac8ff'], 50, 30);
        praise();
      }
      else if (e.e === 'bump') { S.sfx('bump'); shake = 0.4; burst(e.x, Math.min(e.y - 12, H - 8), 14, '#ffe9a0', 60, 20); floats.push({ x: e.x, y: e.y - 40, text: 'Boing!', t: 0, color: '#ffffff', big: true }); }
      else if (e.e === 'done') {
        S.sfx('newland');
        announce('Well done!', '');
        sparkle(g.hero.x - 30, GY - 50, 26, ['#ffd25e', '#ff8fb0', '#8fe05f', '#7ac8ff'], 80, 40);
        const mine = g;
        setTimeout(() => { if (g === mine) toTitle(); }, 1900);
      }
      else if (e.e === 'die') {
        S.sfx('die');
        shake = 1;
        deadAt = { x: e.x, y: Math.min(e.y, H - 4), why: e.why };
        burst(e.x, Math.min(e.y - 10, H - 8), 26, '#ffe9a0', 80, 30);
        const WHY = { tired: 'Time for a rest!', fall: 'Whoops-a-daisy!', hawk: 'Bumped by a hawk!', bat: 'Bumped by a bat!', spider: 'Tickled by a spider!' };
        announce(WHY[e.why] || 'Oopsy!', g.lives === 1 ? 'One more try left' : g.lives > 0 ? g.lives + ' tries left' : '');
      } else if (e.e === 'newland') {
        S.sfx('newland');
        pendingMap = e.bonus || 1;
      } else if (e.e === 'screen') {
        if (pendingMap) showMap(); else pageTurn(g.hero.face);
        camSnap = true; painted = ''; parts = []; rings = []; floats = floats.filter((f) => f.t < 0); heard = []; cackle = 1.2;
        if (g.route[g.idx].first && g.idx === g.farthest) keepPlace(g.journey, g.idx, g.score);
      }
      else if (e.e === 'respawn') { S.sfx('respawn'); deadAt = null; burst(g.hero.x, g.hero.y - 10, 14, '#bfffd0', 40); }
      else if (e.e === 'over') {
        endGame();
      } else if (e.e === 'rescue') {
        party = 0;
        S.stop();
        S.sfx('rescue');
        setTimeout(() => S.sfx('giggle'), 1700);
        setTimeout(() => S.sfx('squirrel'), 700);
        const q = g.route[g.idx].screen.goal;
        burst(q.x + 8, q.y - 20, 30, '#ffd25a', 70, 30);
        burst(q.x + 8, q.y - 20, 18, A.xmas ? '#ffffff' : '#ff9bb8', 55, 30);
        announce(Story.free, 'Rescue 10000  ·  energy bonus ' + e.bonus);
        sparkle(q.x + 8, q.y - 24, 30, ['#ffd25e', '#ff8fb0', '#ffffff'], 90, 30);
      }
    }
  }

  /* ---------- drawing ---------- */
  function ambient(land, dt) {
    const want = { village: A.xmas ? 3 : 14, woods: 26, fields: A.xmas ? 6 : 18, cavern: 14, castle: 16 }[land];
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

  /* friendly neighbours: cardinals perched up high, and they flutter off when Jordie (or the King) comes close.
     They are scenery only; the rules never see them. */
  const BIRD_INK = { width: 0.75, shade: 0.4 };
  /* small friends in a still pose are inked once and stamped, so they cost almost nothing per frame */
  const stamps = new Map();
  let stampScale = 0;
  function stamp(key, bw, bh, paint, x, y) {
    if (stampScale !== scale) { stamps.clear(); stampScale = scale; }
    let c = stamps.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = Math.ceil((bw + 4) * scale);
      c.height = Math.ceil((bh + 4) * scale);
      const k = c.getContext('2d');
      k.setTransform(scale, 0, 0, scale, 2 * scale, 2 * scale);
      A.inked(k, scale, 0, 0, bw, bh, paint, BIRD_INK);
      stamps.set(key, c);
    }
    ctx.drawImage(c, x - 2, y - 2, bw + 4, bh + 4);
  }
  function cardinals(dt) {
    const scare = mode === 'intro' ? opening > LEAD + 1.5 : g ? null : false;
    A.birds().forEach((b) => {
      if (!b.f) b.f = 0;
      const near = scare === null ? Math.abs(g.hero.x - b.x) < 30 && g.state === 'play' : scare;
      if (near && !b.f) { b.f = 0.001; S.sfx('cardinal'); }
      if (b.f) b.f += dt;
      if (b.f > 3) return;
      const f = b.f, x = b.x + f * f * 60 * b.dir, y = b.y - f * 46 - Math.sin(f * 9) * 2;
      const t = time + b.x * 0.37;
      const hop = !f && (t % 5) > 4.4 ? Math.abs(Math.sin(((t % 5) - 4.4) * 10)) * 1.6 : 0;
      if (!f && hop < 0.3) stamp('card' + b.dir + (b.hen ? 'h' : ''), 20, 18, (k) => A.cardinal(k, 10, 16, 0, 0.8, { dir: b.dir, hen: b.hen }), x - 10, y - 16);
      else A.inked(ctx, scale, x - 10, y - 16, 20, 18, (k) => A.cardinal(k, x, y - hop, t, 0.8, { dir: b.dir, hen: b.hen, fly: true }), BIRD_INK);
    });
  }
  /* a chipmunk peeks out of the soil below the path on the screens the mole does not visit */
  let chip = 0, chipX = 0, chipFor = -1;
  function chipmunkPeek(land, screen, dt) {
    if (g.idx % 2 === 0 || land.id === 'castle') { chip = 0; return; }
    if (chipFor !== g.idx) {
      chipFor = g.idx;
      chip = 0;
      chipX = [150, 112, 238, 44, 80, 280].find((x) => !screen.pits.some((p) => x > p.x - 14 && x < p.x + p.w + 14) && !screen.haz.some((z) => x > z.x - 18 && x < z.x + z.w + 18)) || 150;
    }
    const near = Math.abs(g.hero.x - chipX) < 64 ? 1 : 0, was = chip;
    chip += (near - chip) * Math.min(1, dt * 5);
    if (was < 0.5 && chip >= 0.5) S.sfx('chipmunk');
    if (chip < 0.05) return;
    const y = H + 5 - chip * 16;
    ctx.save();
    ctx.beginPath(); ctx.rect(chipX - 16, 0, 32, H - 9); ctx.clip();
    const dir = g.hero.x < chipX ? -1 : 1, wave = chip > 0.8, fr = wave ? Math.floor(time * 4) % 2 : 0;
    stamp('chip' + dir + wave + fr, 20, 22, (k) => A.chipmunk(k, 10, 18, fr ? 0.157 : 0, 1, { dir, wave }), chipX - 10, y - 18);
    ctx.restore();
  }

  function liveScenery(land, screen) {
    if (land === 'fields') {
      // drifting clouds
      ctx.globalAlpha = 0.8;
      [[30, 28, 0.9], [150, 16, 0.6], [260, 46, 0.75]].forEach(([x, y, s]) => {
        const cx = (x + time * 4 * s) % (W + 80) - 40;
        A.cloud(ctx, cx, y, s, '#ffffff', 'rgba(205,215,235,1)');
      });
      ctx.globalAlpha = 1;
    }
    A.live(ctx, time);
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
          A.halo(ctx, x, y, 11, 'rgba(255,170,60,.45)');
          A.oval(ctx, x, y - f, 1.5, 3 + f, '#ffb13d');
          A.oval(ctx, x, y + 0.6, 0.7, 1.4, '#fff6c0');
        }
      }
    }
    if (land === 'castle') {
      [22, 190, 306].forEach((x, i) => {
        const f = Math.sin(time * 13 + i * 3);
        A.box(ctx, x - 1.5, 106, 3, 12, 1, '#3a2a22');
        A.oval(ctx, x + f * 0.5, 102 - f * 0.5, 3, 6 + f, '#ff8a2a');
        A.oval(ctx, x, 104, 1.5, 3, '#ffe28a');
      });
    }
  }

  /* The rules move a jump in steps (every second or third frame). For drawing only, glide between the last two
     steps and take the speed from the whole arc, so the pose and scarf don't flicker. */
  function jumpView(h) {
    const a = !h.ground && h.jump && C.ARC[h.jump];
    const i = a ? Math.floor(h.k / a.hold) : 0;
    if (!a || i >= a.rise.length) return { x: h.x, y: h.y, vy: h.ground ? 0 : Math.abs(h.vy) };
    const j = Math.max(0, i - 1), left = 1 - (h.k % a.hold + 1) / a.hold, next = Math.min(a.rise.length - 1, i + 1);
    const up = (a.rise[i] - a.rise[j]) * 1.25;              // 1.25: the same world scale the rules use
    return {
      x: h.x - (i ? a.dx * 1.25 * h.face * left : 0),
      y: h.y + up * left,
      vy: -(a.rise[next] - a.rise[j]) * 1.25 * 60 / ((next - j || 1) * a.hold)
    };
  }

  function drawHero() {
    const h = g.hero;
    if (g.state === 'dying') {
      const t = g.stateT;
      if (deadAt.why !== 'fall') {
        const y = deadAt.y - Math.sin(Math.min(1, t) * Math.PI) * 26 + Math.max(0, t - 1) * 30;
        A.inked(ctx, scale, deadAt.x - 34, y - 52, 68, 68, (k) => A.folk(k, deadAt.x, y, Object.assign({ face: h.face, t: time, pose: 'air', spin: -h.face * t * 9, dead: true, hat: A.hat }, OUTFITS[prefs.outfit])), HERO_INK);
      }
      for (let i = 0; i < 3; i++) {
        const a = time * 6 + i * 2.1;
        A.circle(ctx, deadAt.x + Math.cos(a) * 9, deadAt.y - 30 + Math.sin(a) * 3, 1.5, '#ffe27a');
      }
      return;
    }
    const at = jumpView(h), x = at.x;
    A.oval(ctx, x, shadowY(h), Math.max(3, 10 - (shadowY(h) - at.y) * 0.1), 2.5, 'rgba(0,0,0,.28)');
    let pose = !h.ground ? 'air' : h.duck ? 'duck' : Math.abs(h.vx) > 1 ? 'run' : 'idle';
    let y = at.y;
    still = pose === 'idle' && g.state === 'play' ? still + 1 / 60 : 0;
    const wave = still % 7 > 5.5;
    const kiss = g.state === 'rescue' ? kissing(g.stateT) : 0;
    if (kiss) pose = 'idle';
    else if (g.state === 'rescue' && g.stateT > 1.6) {     // a happy little hop with Dusty; drawing only
      const k = Math.abs(Math.sin((g.stateT - 1.6) * 6));
      y -= k * 5;
      if (k > 0.2) pose = 'air';
    }
    // a soft light behind Jordie and an outline: easy to find on every screen
    A.halo(ctx, x, y - 15, 24, HERO_GLOW);
    A.inked(ctx, scale, x - 24, y - 48, 48, 54, (k) => A.folk(k, x, y, Object.assign({ face: h.face, t: pose === 'run' ? h.walkT : time, pose, vy: pose === 'air' && g.state === 'rescue' ? -50 : at.vy, squash, wave: wave && !kiss, kiss, hat: A.hat }, OUTFITS[prefs.outfit])), HERO_INK);
  }
  const HERO_GLOW = 'rgba(255,246,214,.42)';
  const HERO_INK = { width: 0.75 };
  const CRITTER_INK = { width: 0.75 };
  /* the rescue: after "You came!" the two lean in for a kiss. Returns how far in they are, 0..1 */
  const KISS = 5.7, KISS_END = 7.9;
  function kissing(t) { const k = Math.max(0, Math.min(1, Math.min((t - KISS) / 0.7, (KISS_END - t) / 0.3))); return k * k * (3 - 2 * k); }
  function heart(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y + r * 1.1);
    ctx.bezierCurveTo(x - r * 2.2, y - r * 0.4, x - r, y - r * 1.8, x, y - r * 0.6);
    ctx.bezierCurveTo(x + r, y - r * 1.8, x + r * 2.2, y - r * 0.4, x, y + r * 1.1);
    ctx.fillStyle = '#ff6f8e';
    ctx.fill();
  }

  /* Christmas snowfall: one path per frame, no gradients */
  const flakes = [];
  for (let i = 0; i < 70; i++) flakes.push({ x: Math.random() * W, y: Math.random() * GY, s: 0.35 + Math.random() * 0.75, v: 7 + Math.random() * 13, p: Math.random() * 6 });
  function snow(dt) {
    ctx.beginPath();
    for (const f of flakes) {
      f.y += f.v * dt;
      f.x += (Math.sin(time * 1.2 + f.p) * 6 - 3) * dt;
      if (f.y > GY + 4) { f.y = -3; f.x = Math.random() * (W + 20); }
      if (f.x < -4) f.x += W + 8;
      ctx.moveTo(f.x + f.s, f.y);
      ctx.arc(f.x, f.y, f.s, 0, Math.PI * 2);
    }
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.fill();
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
    const narrow = V < 300;
    const x0 = narrow ? 13 : 78, vy = narrow ? 30 : 12.5, step = 8.4;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) ctx.lineTo(x0 - 5 + i * (C.ENERGY * step) / 60, vy + Math.sin(i * 0.55) * 1.6);
    ctx.lineWidth = 3; ctx.strokeStyle = '#2a1526'; ctx.stroke();
    ctx.lineWidth = 1.4; ctx.strokeStyle = '#6d8f3a'; ctx.stroke();
    for (let i = 0; i < C.ENERGY; i++) {
      const up = i % 2 ? 1 : -1, x = x0 + i * step, y = vy + up * 3.6 + Math.sin(time * 2 + i) * 0.35;
      if (i < g.energy) leaf(x, y, up * 0.75, 4, col);
      else A.circle(ctx, x, y - up * 1.6, 1, '#4d5b33');
    }
    const sx = narrow ? V - 67 : W - 94;
    plank(sx, 4, 62, 17);
    text(String(g.score).padStart(6, '0'), sx + 31, 16.3, 12.5, '#ffeeb8', 'center');
  }

  /* a little trail along the bottom: one dot a screen, gaps between lands */
  function trail() {
    const n = g.route.length, gaps = g.route.filter((r, i) => i && r.first).length;
    let x = V / 2 - (n * 7 + gaps * 6) / 2 + 3.5;
    g.route.forEach((r, i) => {
      if (i && r.first) x += 6;
      const here = i === g.idx;
      A.circle(ctx, x, H - 6, here ? 3.4 : 2.3, '#2a1526');
      A.circle(ctx, x, H - 6, here ? 2.4 : 1.4, here ? '#ffd25e' : i <= g.farthest ? '#f4e6c4' : '#8a7788');
      x += 7;
    });
  }
  /* presents at Christmas, berries the rest of the year */
  function treats(screen) {
    C.treatsOf(screen).forEach((t, i) => {
      if (g.scored[g.idx + ':treat' + i]) return;
      const y = t.y + Math.sin(time * 3 + i * 1.7) * 1.6;
      A.halo(ctx, t.x, y, 9, 'rgba(255,240,170,.35)');
      if (A.xmas) {
        const c = ['#d0353f', '#2f8a3e', '#3a6fd0'][i % 3];
        A.box(ctx, t.x - 4.6, y - 3.6, 9.2, 8.2, 1.5, '#2a1526');
        A.box(ctx, t.x - 3.8, y - 2.8, 7.6, 6.6, 1, c);
        A.line(ctx, [t.x, y - 2.8, t.x, y + 3.8], '#ffe27a', 1.4);
        A.line(ctx, [t.x - 3.6, y - 5.6, t.x, y - 3.2, t.x + 3.6, y - 5.6], '#ffe27a', 1.4);
      } else {
        A.oval(ctx, t.x + 1.5, y - 4, 3.4, 1.8, '#4f9a3e', -0.5);
        [[-2.4, 0], [2.4, 0], [0, 2.6]].forEach(([dx, dy]) => {
          A.circle(ctx, t.x + dx, y + dy, 3.2, '#2a1526');
          A.circle(ctx, t.x + dx, y + dy, 2.4, '#d0355a');
          A.circle(ctx, t.x + dx - 0.7, y + dy - 0.8, 0.7, '#ffc0d0');
        });
      }
    });
  }

  function extras(land, screen, dt) {
    // evening draws in the further Jordie travels
    const dusk = g.idx / Math.max(1, g.route.length - 1);
    if (land.id !== 'castle' && land.id !== 'cavern' && dusk > 0.05) {
      ctx.fillStyle = 'rgba(70,30,110,' + (dusk * 0.2).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, GY - 70);
    }
    // a mole pops out of the soil to wave as you pass: well below the path, so never mistaken for danger
    if (g.idx % 2 === 0 && land.id !== 'castle') {
      const x = 210, near = Math.abs(g.hero.x - x) < 60 ? 1 : 0;
      mole += (near - mole) * Math.min(1, dt * 6);
      if (mole > 0.05) {
        const y = H + 6 - mole * 18;
        ctx.save();
        ctx.beginPath(); ctx.rect(x - 16, 0, 32, H - 9); ctx.clip();
        A.oval(ctx, x, y + 4, 8, 10, '#2a1526');
        A.oval(ctx, x, y + 4, 7, 9, '#7a5a55');
        A.circle(ctx, x - 2.5, y, 1, '#1a0e16'); A.circle(ctx, x + 2.5, y, 1, '#1a0e16');
        A.oval(ctx, x, y + 3, 2.6, 2, '#ff9aa6');
        A.line(ctx, [x + 6, y + 6, x + 11, y + 1 + Math.sin(time * 9) * 3], '#7a5a55', 2.6);
        if (A.xmas) { A.poly(ctx, [x - 6, y - 4, x + 1, y - 13, x + 6, y - 4], '#d0353f'); A.circle(ctx, x + 1, y - 13, 1.8, '#ffffff'); A.line(ctx, [x - 6, y - 4, x + 6, y - 4], '#ffffff', 2); }
        ctx.restore();
      }
    }
    chipmunkPeek(land, screen, dt);
    // the King flaps past to jeer at each new land
    if (flyby < 2.6) {
      if (mode === 'play') flyby += dt;
      const x = cam + V + 30 - flyby * 150, y = 70 + Math.sin(flyby * 7) * 6;
      A.inked(ctx, scale, x - 30, y - 42, 66, 56, (k) => A.squirrel(k, x, y, time, 0.7, { flap: true }));
    }
    // the whole neighbourhood turns up to celebrate
    if (g.state === 'rescue' && g.stateT > 1.2) {
      const t = g.stateT - 1.2;
      NEIGHBOURS.forEach(({ x: x0, tunic, tunicDark, cap, scarf, look }, i) => {
        const x = cam + Math.min(x0, -20 + t * 90 - i * 6), hop = x >= x0 ? Math.abs(Math.sin(t * 6 + i * 1.3)) * 7 : 0;
        A.inked(ctx, scale, x - 22, GY - hop - 48, 44, 54, (k) => A.folk(k, x, GY - hop, { face: 1, t: time + i, pose: x < cam + x0 ? 'run' : hop > 2 ? 'air' : 'idle', vy: -50, wave: x >= cam + x0, hat: A.hat, tunic, tunicDark, cap, scarf, look }));
      });
      // chipmunks scamper in to cheer, and cardinals flutter round overhead
      [46, 112].forEach((x0, i) => {
        const x = cam + Math.min(x0, -14 + t * 110 - i * 20), hop = x >= cam + x0 ? Math.abs(Math.sin(t * 8 + i * 2)) * 5 : Math.abs(Math.sin(t * 16)) * 1.5;
        A.inked(ctx, scale, x - 10, GY - hop - 18, 20, 22, (k) => A.chipmunk(k, x, GY - hop, time + i, 1, { wave: x >= cam + x0 }), BIRD_INK);
      });
      for (let i = 0; i < 3; i++) {
        const a = t * (1.3 + i * 0.25) + i * 2.1, x = cam + 60 + i * 50 + Math.cos(a) * 26, y = 30 + i * 7 + Math.sin(a * 1.7) * 8;
        A.inked(ctx, scale, x - 10, y - 16, 20, 18, (k) => A.cardinal(k, x, y, time + i, 0.8, { dir: Math.sin(a) > 0 ? -1 : 1, fly: true, hen: i === 1 }), BIRD_INK);
      }
      if (party === 0 && t > 0.2) { party = 1; S.sfx('cardinal'); }
      if (party === 1 && t > 0.6) { party = 2; S.sfx('chipmunk'); }
      for (let i = 0; i < 34; i++) {
        const x = cam + (i * 47 + Math.sin(t * 2 + i) * 8) % V, y = (t * (30 + (i % 5) * 9) + i * 23) % (GY + 10);
        A.box(ctx, x, y, 2.6, 2.6, 0.6, ['#ff6f8e', '#ffd25e', '#8fe05f', '#7ac8ff'][i % 4]);
      }
    }
  }
  let mole = 0, party = 0;

  function ribbon(title, sub, a, t, top) {
    ctx.globalAlpha = a;
    ctx.font = `800 15px ${FONT}`;
    const half = Math.max(62, ctx.measureText(title).width / 2 + 18), y = (top || (V < 300 && !(g && g.practice) ? 48 : 36)) - Math.max(0, 1 - t * 4) * 10, cx = V / 2;
    [-1, 1].forEach((d) => A.poly(ctx, [cx + d * (half - 6), y + 5, cx + d * (half + 18), y + 5, cx + d * (half + 11), y + 14, cx + d * (half + 18), y + 23, cx + d * (half - 6), y + 23], '#8e2b3e'));
    A.box(ctx, cx - half - 1, y - 1, half * 2 + 2, 23, 3, '#2a1526');
    A.box(ctx, cx - half, y, half * 2, 21, 2.4, '#d0454a');
    A.line(ctx, [cx - half + 4, y + 2.8, cx + half - 4, y + 2.8], '#f6c86a', 0.8);
    A.line(ctx, [cx - half + 4, y + 18.2, cx + half - 4, y + 18.2], '#f6c86a', 0.8);
    text(title, cx, y + 15.8, 15, '#fff0c2', 'center');
    if (sub) {
      const lines = wrap(sub, 10, V - 28), sw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16;
      A.box(ctx, cx - sw / 2, y + 26, sw, lines.length * 12 + 4, 7, 'rgba(36,16,34,.85)');
      lines.forEach((l, i) => text(l, cx, y + 37 + i * 12, 10, '#ffffff', 'center'));
    }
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
    if (mode === 'map') { drawMap(); return; }
    const route = g ? g.route : C.journeyScreens(1);
    const idx = g ? g.idx : 0;
    const { land, screen } = route[idx];
    const key = land.id + idx + ':' + (g ? g.journey : 0);
    if (painted !== key) { A.paintScreen(back, s, route, idx, C.solidsOf(screen)); painted = key; soil(land.id); }
    const ox = -camera(dt) * s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(back, ox, 0);
    // a shake after a knock, and a small dip when a big leap comes down
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 6 : 0;
    const sy = bump > 0 ? Math.sin(bump * Math.PI) * 2.4 : 0;
    if (sx || sy) ctx.drawImage(back, ox + sx * s, sy * s);
    ctx.setTransform(s, 0, 0, s, ox + sx * s, sy * s);

    liveScenery(land.id, screen);
    if (A.newyear && !LITE && (!g || mode === 'intro')) A.fireworks(ctx, cam, V, time, (name) => { if (S.running()) S.sfx(name); });   // never queue them up while sound is asleep
    A.tufts(ctx, land.id, C.solidsOf(screen), time, g ? g.hero.x : 70, g ? g.hero.y : GY);
    cardinals(dt);
    ambient(land.id, dt);
    // snow falls behind every character, so it never hides a hazard's edge
    if (A.xmas && !LITE && (land.id === 'village' || land.id === 'woods' || land.id === 'fields')) snow(dt);

    if (screen.goal) {
      const q = screen.goal;
      const free = g && g.state === 'rescue', ft = free ? g.stateT : 0;
      A.halo(ctx, q.x + 8, q.y - 14, 28 + (free ? Math.min(1, ft) * 16 : 0), 'rgba(200,255,170,.45)');
      // Dusty waits in the cage, then runs to Jordie and they hop together
      const reach = free ? g.hero.x + 21 : 0, kiss = free ? kissing(ft) : 0;   // a clear step apart, so neither covers the other
      const cx = free ? Math.max(reach, q.x + 8 - Math.max(0, ft - 0.6) * 26) : q.x + 8;
      const walking = free && ft > 0.6 && cx > reach;
      const hop = free && !walking && !kiss && ft > 1.6 ? Math.abs(Math.sin((ft - 1.6) * 6 + 0.8)) * 5 : 0;
      const cpose = walking ? 'run' : hop > 1 ? 'air' : free ? 'idle' : time % 2 < 1 ? 'idle' : 'air';
      const dx = cx - 1.4 * kiss;   // that last little step in, so the faces meet
      A.inked(ctx, s, dx - 22, q.y - hop - 50, 44, 54, (k) => A.folk(k, dx, q.y - hop, {
        face: -1, t: walking ? ft : time + 1, pose: cpose, vy: -50, kiss, hat: A.hat, wave: !free && time % 4 < 1.6,
        tunic: '#c9a06a', tunicDark: '#9a7444', cap: '#7a5a3a', scarf: '#3fb0a0'
      }));
      // golden cage: it lifts away and fades when Dusty is free
      const lift = free ? ft * ft * 40 : 0, cageA = free ? Math.max(0, 1 - ft / 1.2) : 1;
      if (cageA > 0) {
        ctx.globalAlpha = cageA;
        for (let i = -1; i <= 2; i++) A.line(ctx, [q.x + 4 + i * 8, q.y - 38 - lift, q.x + 4 + i * 8, q.y - lift], 'rgba(255,210,90,.85)', 1);
        A.line(ctx, [q.x - 6, q.y - 38 - lift, q.x + 22, q.y - 38 - lift], '#ffd25a', 2);
        A.line(ctx, [q.x - 6, q.y - lift, q.x + 22, q.y - lift], '#ffd25a', 1.4);
        ctx.globalAlpha = 1;
      }
      if (free && ft > 1.6) {          // little hearts float up between them
        for (let i = 0; i < 3; i++) {
          const k = ((ft - 1.6) * 0.6 + i / 3) % 1;
          ctx.globalAlpha = Math.sin(k * Math.PI);
          heart((g.hero.x + cx) / 2 + Math.sin(k * 7 + i) * 4, q.y - 30 - k * 24, 2.6 + i * 0.4);
        }
        ctx.globalAlpha = 1;
      }
      if (free && ft > KISS + 0.6) {   // and a big one for the kiss, with a ring of little ones
        const a = ft - KISS - 0.6, x = (g.hero.x + cx) / 2;
        ctx.globalAlpha = Math.max(0, Math.min(1, 2.4 - a));
        heart(x, q.y - 40 - a * 6, 6.5 * Math.min(1, a * 4) * (1 + Math.sin(a * 9) * 0.08));
        for (let i = 0; i < 6; i++) {
          const ang = Math.PI * (1.05 + i * 0.18), d = 8 + Math.min(1.6, a) * 18;
          heart(x + Math.cos(ang) * d, q.y - 34 + Math.sin(ang) * d, 2.4);
        }
        ctx.globalAlpha = 1;
      }
      // the King grumbles, then flaps off in a huff
      const off = Math.max(0, ft - 4), bx = 150 + off * off * 60, my = 62 - off * 30;
      A.inked(ctx, s, bx - 26, my - 36, 58, 50, (k) => A.squirrel(k, bx, my, time, 0.85, { flap: off > 0 }));
    }

    if (g) {
      if (mode !== 'intro') treats(screen);
      for (const c of C.creatures(g)) {
        if (c.type === 'hawk') A.inked(ctx, s, c.x - 14, c.y - 14, 28, 26, (k) => A.hawk(k, c.x, c.y, time), CRITTER_INK);
        else if (c.type === 'bat') A.inked(ctx, s, c.x - 13, c.y - 10, 26, 18, (k) => A.bat(k, c.x, c.y, time), CRITTER_INK);
        else {
          A.line(ctx, [c.x, 0, c.x, c.y - 6], 'rgba(245,245,255,.8)', 0.8);
          A.inked(ctx, s, c.x - 11, c.y - 8, 22, 18, (k) => A.spider(k, c.x, c.y, time), CRITTER_INK);
        }
      }
      if (mode === 'intro') drawOpening(Math.max(0, opening - LEAD));
      else drawHero();
    } else {                          // title backdrop: Jordie sets out, the King hovers, low enough to clear the logo
      A.oval(ctx, 70, GY + 1, 9, 2.4, 'rgba(0,0,0,.25)');
      A.halo(ctx, 70, GY - 15, 24, HERO_GLOW);
      A.inked(ctx, s, 46, GY - 50, 48, 54, (k) => A.folk(k, 70, GY, Object.assign({ face: 1, t: time, pose: 'idle', hat: A.hat }, OUTFITS[prefs.outfit])), HERO_INK);
      const mx = Math.min(252, V - 44) + Math.sin(time * 0.8) * 6, my = 118 + Math.sin(time * 1.6) * 4;
      A.inked(ctx, s, mx - 30, my - 42, 66, 56, (k) => A.squirrel(k, mx, my, time, 1.05, { flap: true }));
    }

    for (const p of parts) {
      ctx.globalAlpha = Math.min(1, p.life * 2);
      if (p.star) {
        const r = p.size * (0.7 + Math.sin(time * 14 + p.x) * 0.3);
        A.poly(ctx, [p.x, p.y - r * 1.5, p.x + r * 0.4, p.y - r * 0.4, p.x + r * 1.5, p.y, p.x + r * 0.4, p.y + r * 0.4, p.x, p.y + r * 1.5, p.x - r * 0.4, p.y + r * 0.4, p.x - r * 1.5, p.y, p.x - r * 0.4, p.y - r * 0.4], p.color);
        continue;
      }
      if (p.fly) A.halo(ctx, p.x, p.y, 4 + Math.sin(time * 5 + p.x) * 1.5, 'rgba(230,255,120,.7)');
      A.circle(ctx, p.x, p.y, p.size, p.color);
    }
    ctx.globalAlpha = 1;
    drawRings(dt);
    for (const f of floats) {
      f.t += dt;
      ctx.globalAlpha = Math.max(0, Math.min(1, 1 - f.t));
      const size = f.big ? 14 : 10.5;
      ctx.font = `800 ${size}px ${FONT}`;
      const half = ctx.measureText(f.text).width / 2 + 3;
      const fx = f.x === null ? cam + V / 2 : Math.max(cam + half, Math.min(cam + V - half, f.x));
      text(f.text, fx, f.y - Math.max(0, f.t) * 18, size, f.color, 'center');
    }
    floats = floats.filter((f) => f.t < 1);
    ctx.globalAlpha = 1;
    A.foreground(ctx, land.id, time);

    if (g) {
      if (mode === 'intro') {
        drawIris(dt);
        ctx.setTransform(s, 0, 0, s, 0, 0);
        narrate(Math.max(0, opening - LEAD));
        return;
      }
      extras(land, screen, dt);
      if (g.state === 'rescue' && screen.goal) {       // a few words all round
        const q = screen.goal, t = g.stateT, says = Story.says;
        // everyone on screen, so the words land in clear sky
        const off = Math.max(0, t - 4), king = kingBox(150 + off * off * 60, 62 - off * 30, 0.85);
        const dusty = folkBox(Math.max(g.hero.x + 21, q.x + 8 - Math.max(0, t - 0.6) * 26), q.y), jordie = folkBox(g.hero.x, g.hero.y);
        const crowd = NEIGHBOURS.map((nb, i) => folkBox(cam + Math.min(nb.x, -20 + (t - 1.2) * 90 - i * 6), GY));
        if (t > 2.8 && t < 4.1) bubble(king, says.bah, cam, cam + V, 3, crowd.concat([jordie, dusty]));
        else if (t > 4.2 && t < 5.6) bubble(dusty, says.came, cam, cam + V, 3, crowd.concat([jordie, king]));
        else if (t > KISS_END + 0.1) bubble(jordie, says.home, cam, cam + V, 3, crowd.concat([dusty, king]));
      }
      drawIris(dt);
      drawTurn(mode === 'paused' ? 0 : dt);
      ctx.setTransform(s, 0, 0, s, 0, 0);
      if (!g.practice && !(g.state === 'rescue' && g.stateT > 2.6)) { hud(); trail(); }
      if (banner && mode !== 'over' && mode !== 'won') {
        banner.t += dt;
        const a = Math.min(1, banner.t * 5, (2.6 - banner.t) * 2);
        if (a > 0) ribbon(banner.title, banner.sub, a, banner.t);
        else banner = null;
      }
    }
  }

  /* ---------- How to play: three little moving pictures ---------- */
  function drawHow() {
    document.querySelectorAll('.how canvas').forEach((cv) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5), s = cv.clientWidth * dpr / 150;
      if (!s) return;
      if (cv.width !== Math.round(150 * s)) { cv.width = Math.round(150 * s); cv.height = Math.round(70 * s); }
      const c = cv.getContext('2d'), kind = cv.dataset.how, k = (time % 2.8) / 2.8, ground = 60;
      const span = (a, b) => Math.max(0, Math.min(1, (k - a) / (b - a)));
      c.setTransform(s, 0, 0, s, 0, 0);
      A.box(c, -2, -2, 154, 74, 0, '#bfe0f2');
      A.oval(c, 40, ground + 6, 60, 22, '#a9c97c');
      A.oval(c, 130, ground + 8, 55, 30, '#97bd6e');
      A.box(c, -2, ground, 154, 12, 0, '#6d4a33');
      A.box(c, -2, ground, 154, 3, 0, '#6f9a3e');
      let x = 62, y = ground, pose = 'idle', press = false, count = 0;
      if (kind === 'jump') {
        [80, 86].forEach((px) => A.box(c, px, ground - 14, 3.5, 14, 1, '#7a4628'));
        A.box(c, 77, ground - 11, 16, 2.6, 1, '#a96d43');
        const u = span(0.28, 0.7);
        x = 36 + 100 * span(0.05, 0.92);
        y = ground - Math.sin(u * Math.PI) * 19;
        pose = u > 0 && u < 1 ? 'air' : k > 0.05 && k < 0.92 ? 'run' : 'idle';
        press = k > 0.25 && k < 0.37;
        count = k >= 0.25 ? 1 : 0;
      } else if (kind === 'leap') {
        A.box(c, 62, ground, 52, 12, 0, '#2a86b8');
        A.line(c, [68, ground + 5, 80, ground + 5], '#d2f5ff', 1.2);
        A.line(c, [92, ground + 8, 106, ground + 8], '#d2f5ff', 1.2);
        const u = span(0.25, 0.75);
        x = 30 + 24 * span(0.05, 0.25) + 74 * u + 14 * span(0.75, 0.92);
        y = ground - (u < 0.25 ? u * 32 : 8 + Math.sin((u - 0.25) / 0.75 * Math.PI) * 13 - 8 * Math.max(0, (u - 0.7) / 0.3));
        pose = u > 0 && u < 1 ? 'air' : k > 0.05 && k < 0.92 ? 'run' : 'idle';
        press = (k > 0.22 && k < 0.3) || (k > 0.37 && k < 0.47);
        count = k >= 0.37 ? 2 : k >= 0.22 ? 1 : 0;
      } else {
        const bx = 175 - 200 * span(0.1, 0.9);
        press = k > 0.3 && k < 0.72;
        pose = press ? 'duck' : 'idle';
        x = 80;
        A.inked(c, s, bx - 13, ground - 36, 26, 18, (d) => A.bat(d, bx, ground - 26, time), CRITTER_INK);
      }
      A.inked(c, s, x - 24, y - 48, 48, 54, (d) => A.folk(d, x, y, Object.assign({ face: 1, t: time, pose, vy: k < 0.5 ? -50 : 50, hat: A.hat }, OUTFITS[prefs.outfit])), HERO_INK);
      // the button, lit while it is pressed, with one dot for each press
      const r = press ? 10 : 11.5, bx = 16, by = 17;
      if (press) A.circle(c, bx, by, 15, 'rgba(255,226,130,.85)');
      A.circle(c, bx, by, r + 1.6, '#2a1526');
      A.circle(c, bx, by, r, kind === 'duck' ? '#7a4628' : '#d0454a');
      if (kind === 'duck') A.line(c, [bx - 5, by - 2, bx, by + 4, bx + 5, by - 2], '#fff3d0', 2.6);
      else {
        A.line(c, [bx - 5, by, bx, by - 6, bx + 5, by], '#fff3d0', 2.4);
        A.line(c, [bx - 5, by + 6, bx, by, bx + 5, by + 6], '#fff3d0', 2.4);
        for (let i = 0; i < (kind === 'leap' ? 2 : 1); i++) {
          const dx = kind === 'leap' ? bx - 5.5 + i * 11 : bx;
          A.circle(c, dx, by + 20, 4.4, '#2a1526');
          A.circle(c, dx, by + 20, 3.1, i < count ? '#ffd25e' : '#8a7788');
        }
      }
    });
  }

  /* ---------- the soil behind the portrait controls continues the land's own ground ---------- */
  const SOIL = {
    village: ['#7a9a4a', '#6d4a33', '#3d281e'],
    woods: ['#4f8a46', '#4a3528', '#241a15'],
    fields: ['#c6b03e', '#8a6236', '#4a3320'],
    cavern: ['#6a5fa8', '#342d5e', '#17132e'],
    castle: ['#8d81a6', '#4b4162', '#241e34']
  };
  const svgURL = (w, h, body) => 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`) + '")';
  let soilLand = '';
  function soil(land) {
    if (land === soilLand) return;
    soilLand = land;
    const [lip, top, deep] = SOIL[land], r = A.rng(land.length * 31 + 7);
    const outdoor = land !== 'cavern' && land !== 'castle';
    const wave = (y, d) => `M-20 ${y} q30 ${d} 60 0 t60 0 t60 0 t60 0 t60 0`;
    let tile = '', crown = '';
    if (land === 'castle') {
      for (let y = 0; y < 260; y += 26) {
        for (let x = (y / 26 % 2) * -40; x < 240; x += 80) tile += `<rect x="${x + 2}" y="${y + 2}" width="76" height="22" rx="4" fill="${(x + y) % 3 ? '#fff' : '#000'}" opacity=".06"/><path d="M${x + 6} ${y + 5}h68" stroke="#fff" stroke-opacity=".08" stroke-width="2"/>`;
      }
    } else {
      [50, 130, 210].forEach((y, i) => { tile += `<path d="${wave(y, 10 + i * 3)}" fill="none" stroke="#000" stroke-opacity=".2" stroke-width="3"/>`; });
      for (let i = 0; i < 9; i++) {
        const x = r() * 240, y = r() * 260, rx = 4 + r() * 7, ry = 3 + r() * 4;
        tile += `<ellipse cx="${x}" cy="${y + 2}" rx="${rx}" ry="${ry}" fill="#000" opacity=".2"/><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".09"/>`;
      }
      if (land === 'fields') {
        tile += `<path d="${wave(86, 8)} v16 q-30 8 -60 0 t-60 0 t-60 0 t-60 0 t-60 0z" fill="#efe2b8" opacity=".3"/>`;
        for (let i = 0; i < 4; i++) tile += `<ellipse cx="${r() * 240}" cy="${92 + r() * 8}" rx="5" ry="3" fill="#2a2228" opacity=".45"/>`;
      }
      if (land === 'cavern') {
        const gem = A.xmas ? ['#ff9aa6', '#a8ffc0', '#fff0a8'] : ['#b8f4ff', '#ffc4f2'];
        for (let i = 0; i < 5; i++) {
          const x = r() * 240, y = r() * 260, c = gem[i % gem.length];
          tile += `<path d="M${x - 24} ${y - 8} l14 8 l18 -5 l16 9" fill="none" stroke="${c}" stroke-opacity=".3" stroke-width="2"/><path d="M${x - 4} ${y + 4} l4 -12 l4 12z" fill="${c}" opacity=".55"/>`;
        }
      }
    }
    if (outdoor) {
      // roots hanging down from the grass line
      for (let i = 0; i < 6; i++) {
        const x = 15 + i * 40 + r() * 16;
        crown += `<path d="M${x} 8 q${6 - r() * 12} 14 ${2 - r() * 4} 26 t${4 - r() * 8} 24" fill="none" stroke="#2a160c" stroke-opacity=".45" stroke-width="${1.5 + r() * 2}" stroke-linecap="round"/>`;
      }
      if (A.xmas) crown += '<path d="M0 0h240v7q-10 7-20 0t-20 0t-20 0t-20 0t-20 0t-20 0t-20 0t-20 0t-20 0t-20 0t-20 0t-20 0z" fill="#f4f8ff"/>';
    } else if (land === 'cavern') {
      for (let i = 0; i < 6; i++) { const x = 10 + i * 40 + r() * 20, h = 12 + r() * 22; crown += `<path d="M${x - 8} 6 L${x} ${6 + h} L${x + 8} 6z" fill="#0d0a20" opacity=".55"/>`; }
    }
    const st = document.body.style;
    st.setProperty('--lip', A.xmas && outdoor ? '#f4f8ff' : lip);
    st.setProperty('--soil1', top);
    st.setProperty('--soil2', deep);
    st.setProperty('--soil-tile', svgURL(240, 260, tile));
    st.setProperty('--soil-crown', crown ? svgURL(240, 70, crown) : 'none');
  }

  /* ?lite=1 (a test switch): Christmas without the falling snow and twinkling lights, to find out whether they slow a phone */
  const LITE = /[?&]lite=1/.test(location.search);
  A.lite = LITE;
  if (LITE) document.body.classList.add('lite');
  /* ---------- Christmas trim for the menus ---------- */
  if (A.xmas) {
    document.body.classList.add('xmas');
    document.querySelectorAll('.card').forEach((c) => c.insertAdjacentHTML('afterbegin', '<i class="garland" aria-hidden="true"></i>'));
  }

  /* ---------- New Year: a greeting on the title and in the opening chat ---------- */
  if (A.newyear) {
    document.body.classList.add('newyear');
    document.querySelector('.greet').textContent = 'Happy New Year!';
    Story.opening[0] = 'New Year\u2019s night in Acorn Hollow\u2026';
    Story.says.hello = 'Happy New Year, Jordie!';
    Story.says.reply = 'Happy New Year, Dusty!';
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
      bump = Math.max(0, bump - dt * 5);
    }
    // the music darkens when the King arrives and stays dark for the rest of the opening
    S.setDark(mode === 'intro' && opening >= LEAD + 1.8);
    if (mode === 'intro') {
      acc = 0;
      opening += dt;
      readInput();
      S.play('title');
      if (opening >= OPENING) endOpening();
    } else if (mode === 'map') {
      acc = 0;
      mapT += dt;
      readInput();
      if (mapT >= MAP) endMap();
    } else if (mode === 'play') {
      if (turn >= 1) acc += dt;                 // the page finishes turning before anything moves
      while (acc >= C.DT) {
        acc -= C.DT;
        C.step(g, readInput());
        handle(g.events);
        if (turn < 1) { acc = 0; break; }
        if (mode !== 'play') break;
        if (g.state === 'rescue' && g.stateT > KISS_END + 1.6) {
          mode = 'won';
          wonBest = saveBest();
          $('wonscore').textContent = 'Score ' + g.score;
          show('won');
          break;
        }
      }
      if (g && mode === 'play') {
        const low = g.energy <= 3 && g.state === 'play';
        S.setHurry(low);
        voices(dt);
        if (low && time - lastBeep > 0.8) { lastBeep = time; S.sfx('low'); }
        if (g.state === 'play') S.play(g.route[g.idx].land.id);
        else if (g.state === 'dying') S.stop();
      }
    } else {
      acc = 0;
      readInput();
    }
    const scene = g ? g.route[g.idx] : C.journeyScreens(1)[0];
    S.ambience(scene.land.id, scene.screen.pits.some((p) => p.kind === 'stream'));
    draw(mode === 'paused' ? 0 : dt);
    if ($('howto').classList.contains('show')) drawHow();
    requestAnimationFrame(frame);
  }

  // ?touch shows the on-screen controls on a computer too
  document.body.classList.toggle('desktop', matchMedia('(hover: hover) and (pointer: fine)').matches && !location.search.includes('touch'));
  /* put the story's words on the page */
  document.title = Story.page;
  document.querySelectorAll('[data-story]').forEach((el) => { el.textContent = Story[el.dataset.story]; });
  document.querySelector('.logo h1').dataset.text = Story.title;
  applyPrefs();
  markSkill();
  const lost = store.get('unsent2', null);
  if (lost) {
    unstash();
    table = table.concat(lost).sort((a, b) => b.score - a.score).slice(0, 10);
    store.set('table2', table);
    shared(lost);
  }
  resize();
  toTitle();
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});

  /* ---------- keeping phones up to date (see tools/stamp.py) ---------- */
  const VERSION = document.querySelector('meta[name="version"]').content;
  const reloadAs = (v) => { const u = new URL(location.href); u.searchParams.set('fresh', v); location.replace(u); };
  /* saved places, settings and scores live in localStorage and are not touched */
  async function freshen(v) {
    try {
      if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
      if (window.caches) for (const k of await caches.keys()) await caches.delete(k);
    } catch (e) { /* reload anyway */ }
    reloadAs(v);
  }
  function lookForUpdate() {
    if (location.protocol !== 'https:') return;
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.json()).then(({ version }) => {
      // only from the title screen, and only once for each version
      if (version === VERSION || mode !== 'title' || sessionStorage.getItem('updated') === version) return;
      sessionStorage.setItem('updated', version);
      freshen(version);
    }).catch(() => {});
  }
  document.querySelectorAll('.update').forEach((b) => b.addEventListener('click', () => {
    b.textContent = 'Updating\u2026';
    if (navigator.onLine === false) { b.textContent = 'No internet right now'; return; }
    stash();
    // asking for the latest version starts clean: the saved places go, and the reload lands on the title
    Object.keys(saves).forEach((k) => delete saves[k]);
    store.set('saves2', saves);
    freshen(Date.now());
  }));
  document.querySelectorAll('.version').forEach((el) => { el.textContent = 'Version ' + VERSION; });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lookForUpdate(); });
  lookForUpdate();
  S.init();   // try for music straight away; where the browser says no, the first tap or key starts it
  // used by the automated browser check
  window.__game = () => ({ g, mode, prefs, saves, turn, opening, cam, V });
})();

