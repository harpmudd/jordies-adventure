/* Jordie's Adventure - deterministic game simulation. No DOM, no audio: also runs in node (tools/solve.js). */
(function (root) {
  'use strict';

  const W = 320, H = 200, GY = 168;          // world size and ground line
  const DT = 1 / 60;
  /* Movement follows values measured frame by frame from the 1982 console game (60 frames a second,
     256-wide screen), scaled by S to this 320-wide world. */
  const S = 1.25;
  const WALK = 1 * S;                        // per frame
  const HALF = 6;                            // half width of the hero's hitbox
  const TALL = 30, LOW = 18;                 // standing / ducking height
  // height above take-off; each entry lasts `hold` frames and moves `dx` forward
  const ARC = {
    hop:   { hold: 3, dx: 0, rise: [0, 7, 13, 18, 22, 26, 29, 31, 32, 32, 31, 29, 26, 22, 18, 13, 7, 0] },
    small: { hold: 2, dx: 2, rise: [0, 7, 12, 15, 18, 20, 22, 23, 23, 23, 22, 20, 18, 15, 12, 7, 0] },
    leap:  { hold: 2, dx: 2, rise: [0, 5, 10, 15, 19, 23, 27, 30, 33, 36, 38, 40, 41, 42, 41, 40, 38, 36, 33, 30, 27, 23, 19, 15, 10, 5, 0, 0] }
  };
  const FALL = 2.5 * S;                      // per frame, once past the end of an arc or off an edge
  const BUFFER = 8;                          // a press this soon before landing still counts
  const CHAIN = 14;                          // a press this soon after landing is the big leap, as in the original
  const RAN = 11;                            // frames after letting go that still count as running
  const ENERGY = 15, DRAIN_FRAMES = 150;     // one unit every two and a half seconds

  const SKILLS = [
    null,
    null,                                    // 1 was a no-creature level, now retired; the numbers below stay put
    { name: 'Easy',   creatures: true, speed: 0.75, drain: DRAIN_FRAMES * 1.5 },   // fewer, slower creatures and longer energy
    { name: 'Normal', creatures: true, speed: 1.0,  drain: DRAIN_FRAMES },
    { name: 'Hard',   creatures: true, speed: 1.3,  drain: DRAIN_FRAMES }
  ];

  /* ---------- screen building blocks ---------- */
  const haz = (kind, x, w, h, pts) => ({ kind, x, w, h, pts: pts === undefined ? 200 : pts });
  const fence   = (x) => haz('fence', x, 8, 18, 200);
  const mound   = (x) => haz('mound', x, 14, 16, 200);
  const bramble = (x, w) => haz('bramble', x, w, 11, 300);
  const spikes  = (x, w) => haz('spikes', x, w || 8, 20, 200);
  const pit     = (x, w, kind) => ({ x, w, kind: kind || 'chasm' });
  const ledge   = (x, w, h, kind) => ({ x, y: GY - h, w, h, kind: kind || 'ledge' });
  const shelf   = (x, w, h, kind) => ({ x, y: GY - h, w, h: 5, kind: kind || 'shelf', thin: true });
  const hawk = (h, speed, period, offset, min) => ({ type: 'hawk', h, speed: speed * S, period, offset, min: min || 2 });
  const bat  = (h, speed, period, offset, min) => ({ type: 'bat', h, speed: speed * S, period, offset, min: min || 2 });
  const spider = (x, lo, period, offset, min) => ({ x, lo, period, offset, min: min || 2 });
  const scr = (o) => Object.assign({ haz: [], pits: [], solids: [], flyers: [], spiders: [] }, o);

  /* `extra` screens are added from the second journey on. */
  const LANDS = [
    { id: 'village', name: 'Acorn Hollow', screens: [
      scr({ haz: [fence(200)], sign: true }),
      scr({ haz: [fence(104), mound(210)] })
    ] },
    { id: 'woods', pace: 0.9, name: 'The Whisperwood', screens: [
      scr({ haz: [fence(108), fence(214)] }),
      scr({ haz: [mound(92), bramble(196, 30)] }),
      scr({ pits: [pit(132, 44, 'stream')], haz: [fence(250)], flyers: [hawk(46, 56, 5, 1.2)] }),
      scr({ haz: [fence(70), bramble(150, 34), fence(256)], flyers: [hawk(46, 62, 5.5, 3, 3)] })
    ], extra: [
      scr({ pits: [pit(70, 40, 'stream'), pit(196, 56, 'stream')], flyers: [hawk(46, 62, 4.5, 0.5)] })
    ] },
    { id: 'fields', pace: 0.95, name: 'Windy Downs', screens: [
      scr({ haz: [mound(84), mound(172), bramble(244, 30)] }),
      scr({ haz: [bramble(96, 32), fence(214)], pits: [pit(150, 42)] }),
      scr({ solids: [ledge(96, 40, 22), ledge(136, 48, 44)], haz: [mound(266)], flyers: [hawk(84, 56, 6, 2, 3)] }),
      scr({ pits: [pit(78, 48), pit(200, 60)], flyers: [hawk(46, 58, 5, 2.5)] })
    ], extra: [
      scr({ haz: [bramble(64, 32), mound(160), bramble(228, 36)], flyers: [hawk(46, 66, 4, 1, 2)] })
    ] },
    { id: 'cavern', pace: 1, name: 'Glimmer Deep', screens: [
      scr({ haz: [spikes(96), spikes(180), spikes(262)], flyers: [bat(26, 50, 4.5, 2)] }),
      scr({ haz: [spikes(80, 12), mound(176), spikes(258)] }),
      scr({ pits: [pit(128, 58, 'chasm')], haz: [spikes(72), spikes(250, 14)], flyers: [bat(26, 56, 5, 0.6, 3)] }),
      scr({ solids: [ledge(64, 36, 20), ledge(220, 40, 20)], pits: [pit(132, 52)], haz: [spikes(292)], flyers: [bat(46, 52, 5, 1, 2)] })
    ], extra: [
      scr({ haz: [spikes(62), spikes(130, 14), spikes(204), spikes(270, 12)], flyers: [bat(26, 60, 3.6, 0)] })
    ] },
    { id: 'castle', pace: 1.08, name: 'The Squirrel Keep', screens: [
      scr({ solids: [ledge(88, 34, 18, 'bench'), ledge(208, 44, 26, 'table')], haz: [haz('candles', 160, 12, 16, 200)],
            spiders: [spider(146, 8, 3.2, 0), spider(280, 8, 3.6, 1.4, 3)] }),
      scr({ haz: [haz('candles', 92, 12, 16, 200), fence(178), haz('skull', 252, 12, 13, 300)] }),
      scr({ solids: [ledge(72, 30, 22, 'stool'), shelf(122, 46, 46), shelf(188, 44, 70), shelf(250, 58, 94)],
            haz: [haz('skull', 34, 12, 13, 300)], spiders: [spider(112, 6, 3.4, 0.8, 3)],
            flyers: [bat(44, 48, 6, 3, 4)], goal: { x: 292, y: GY - 94 } })
    ] }
  ];

  /* a treat hangs over every hurdle and gap, so a good jump picks it up; they never block or change a move */
  const TREAT = 100;
  const treatsOf = (screen) => screen.goal ? [] : screen.haz.map((z) => ({ x: z.x + z.w / 2, y: GY - z.h - 26 }))
    .concat(screen.pits.map((p) => ({ x: p.x + p.w / 2, y: GY - 42 })));

  /* a gentle screen for trying the buttons: nothing here can cost a try, and it is never scored */
  const PRACTICE = {
    land: { id: 'village', name: 'Practice' }, first: true,
    screen: scr({ haz: [fence(84)], pits: [pit(150, 56, 'stream')], flyers: [bat(26, 40, 7, 3)] })
  };
  const newPractice = () => newGame(3, { route: [PRACTICE], practice: true });
  /* in practice a knock just sets Jordie back before whatever it was */
  function bump(g, why) {
    if (why === 'bat') {                      // a bat just boings off, once a second at most
      if (g.t - (g.bumped || -9) < 1) return;
      g.bumped = g.t;
    }
    g.events.push({ e: 'bump', why, x: g.hero.x, y: Math.min(g.hero.y, GY) });
    if (why === 'bat') return;
    const s = g.route[g.idx].screen, at = g.hero.x + 20;
    const back = s.haz.concat(s.pits).filter((o) => o.x < at).reduce((m, o) => Math.max(m, o.x), 44);
    g.hero = newHero(Math.max(14, back - 30), GY);
  }

  function journeyScreens(journey) {
    const list = [];
    LANDS.forEach((land) => {
      let s = land.screens;
      if (journey > 1 && land.extra) s = s.slice(0, 2).concat(land.extra, s.slice(2));
      s.forEach((screen, i) => list.push({ land, screen, first: i === 0 }));
    });
    return list;
  }

  /* solid rectangles for a screen: ground pieces between pits, plus ledges */
  function solidsOf(screen) {
    const out = [];
    let x = -40;
    screen.pits.slice().sort((a, b) => a.x - b.x).forEach((p) => {
      out.push({ x, y: GY, w: p.x - x, h: H - GY, kind: 'ground' });
      x = p.x + p.w;
    });
    out.push({ x, y: GY, w: W + 40 - x, h: H - GY, kind: 'ground' });
    return out.concat(screen.solids);
  }

  function newHero(x, y) {
    return { x, y, vx: 0, vy: 0, face: 1, ground: true, duck: false, jump: null, k: 0, y0: y, ran: 999, boosted: false, buffer: 0, chain: 0, walkT: 0 };
  }

  function newGame(skill, opts) {
    const g = {
      skill, journey: 1, lives: 5, score: 0, energy: ENERGY, tick: 0, idx: 0, farthest: 0, scored: {},
      t: 0, screenT: 0, state: 'play', stateT: 0, events: []
    };
    g.route = journeyScreens(1);
    Object.assign(g, opts || {});
    enter(g, g.idx, 1);
    return g;
  }

  function enter(g, idx, dir) {
    g.idx = idx;
    const s = g.route[idx].screen;
    g.solids = solidsOf(s);
    g.screenT = 0;
    let x = dir > 0 ? 14 : W - 14;
    let y = GY;
    if (dir < 0) g.solids.forEach((r) => { if (x + HALF > r.x && x - HALF < r.x + r.w) y = Math.min(y, r.y); });
    g.spawn = { x, y, face: dir };
    g.hero = newHero(x, y);
    g.hero.face = dir;
  }

  /* how briskly creatures move: the level, how far into the journey, and how many rescues so far (no faster after the fourth) */
  const pace = (skill, journey, land) => SKILLS[skill].speed * (land.pace || 1) * (1 + 0.12 * (Math.min(journey, 4) - 1));

  /* creature positions are pure functions of time on this screen, so they are fair and learnable */
  function creatures(g) {
    const sk = SKILLS[g.skill];
    const out = [];
    if (!sk.creatures) return out;
    const s = g.route[g.idx].screen;
    const sp = pace(g.skill, g.journey, g.route[g.idx].land);
    s.flyers.forEach((f) => {
      if (g.skill < f.min) return;
      const speed = f.speed * sp;
      const period = Math.max(f.period / sp, (W + 40) / speed + 0.8);
      const t = (g.screenT + f.offset) % period;
      const x = W + 20 - t * speed;
      if (x < -20) return;
      const bob = f.type === 'bat' ? Math.sin(g.screenT * 9) * 2 : Math.sin(g.screenT * 4) * 1.5;
      // flyers pass at h px above the ground: h 16 = duck under, h 32 = stay low, don't jump
      out.push({ type: f.type, x, y: GY - f.h + bob, w: 14, h: 8 });
    });
    s.spiders.forEach((p) => {
      if (g.skill < p.min) return;
      const t = ((g.screenT * sp + p.offset) % p.period) / p.period;
      const k = Math.min(1, Math.max(0, Math.sin(t * Math.PI * 2) * 1.6));   // hangs high, drops, climbs
      const y = 34 + (GY - p.lo - 34) * k;
      out.push({ type: 'spider', x: p.x, y, w: 11, h: 9, top: 0 });
    });
    return out;
  }

  const overlap = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

  function die(g, why) {
    if (g.practice) { bump(g, why); return; }
    g.state = 'dying';
    g.stateT = 0;
    g.lives--;
    g.events.push({ e: 'die', why, x: g.hero.x, y: g.hero.y });
  }

  function startJump(g, kind) {
    const h = g.hero;
    h.jump = kind;
    h.k = 0;
    h.y0 = h.y;
    h.ground = false;
    h.duck = false;
    h.buffer = 0;
    h.chain = 0;
    g.events.push({ e: kind === 'leap' ? 'leap' : 'jump', x: h.x, y: h.y });
  }

  /* One button, two presses. On the ground: straight up when still, a short jump forward when running.
     Once more while in the air, at any moment, or just as you land: the big leap forward. */
  function press(g) {
    const h = g.hero;
    if (h.ground) {
      if (h.chain > 0) { h.boosted = true; startJump(g, 'leap'); }
      else startJump(g, h.ran <= RAN ? 'small' : 'hop');
      return;
    }
    if (!h.boosted) { h.boosted = true; startJump(g, 'leap'); }
    else h.buffer = BUFFER;
  }

  /* input: {left,right,down, jumpPressed (this frame)} */
  function step(g, input) {
    g.events.length = 0;
    g.t += DT;
    g.stateT += DT;

    if (g.state === 'dying') {
      if (g.stateT > 1.5) {
        if (g.lives <= 0) { g.state = 'over'; g.stateT = 0; g.events.push({ e: 'over' }); }
        else {
          g.state = 'play';
          g.energy = ENERGY;
          g.tick = 0;
          g.screenT = 0;
          g.hero = newHero(g.spawn.x, g.spawn.y);
          g.hero.face = g.spawn.face;
          g.events.push({ e: 'respawn' });
        }
      }
      return;
    }
    if (g.state !== 'play') return;

    g.screenT += DT;
    const h = g.hero;
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

    if (!g.practice && ++g.tick >= SKILLS[g.skill].drain) {
      g.tick = 0;
      if (--g.energy <= 0) { g.energy = 0; die(g, 'tired'); return; }
    }

    let dx = 0;
    if (h.ground) {
      h.ran++;
      h.duck = !!input.down;
      if ((input.jumpPressed || h.buffer > 0) && !h.duck) press(g);
      else if (dir && !h.duck) {
        h.face = dir;
        dx = dir * WALK;
        h.ran = 0;
        h.walkT += DT;
      }
      h.buffer = 0;
      if (h.chain > 0) h.chain--;
      h.vx = dx * 60;
    } else {
      if (h.buffer > 0) h.buffer--;
      if (input.jumpPressed) press(g);
    }

    // where the arc wants to be this frame
    const py = h.y;
    if (!h.ground) {
      const a = h.jump && ARC[h.jump];
      let ny = py + FALL;
      if (a) {
        h.k++;
        const i = Math.floor(h.k / a.hold), before = Math.floor((h.k - 1) / a.hold);
        if (i < a.rise.length) {
          ny = h.y0 - a.rise[i] * S;
          dx = (i - before) * a.dx * S * h.face;
        } else dx = (a.dx / a.hold) * S * h.face;
      } else dx = h.vx / 60;
      h.vy = (ny - py) * 60;
      h.y = ny;
    }

    // horizontal
    const tall = h.duck ? LOW : TALL;
    let nx = h.x + dx;
    for (const r of g.solids) {
      if (r.thin) continue;
      if (overlap(nx - HALF, py - tall, HALF * 2, tall, r.x, r.y + 0.5, r.w, r.h)) {
        nx = h.x < r.x + r.w / 2 ? r.x - HALF : r.x + r.w + HALF;   // back out the side we came from
        if (!h.ground) h.vx = 0;
      }
    }
    h.x = nx;

    // vertical: land on anything whose top we passed on the way down
    let floor = null;
    if (h.ground || h.y > py) {
      for (const r of g.solids) {
        if (h.x + HALF > r.x && h.x - HALF < r.x + r.w && py <= r.y + 0.01 && h.y >= r.y - 0.01) {
          if (floor === null || r.y < floor) floor = r.y;
        }
      }
    }
    if (floor !== null) {
      h.y = floor;
      h.vy = 0;
      if (!h.ground) {
        h.ground = true;
        h.boosted = false;
        h.chain = h.jump ? CHAIN : 0;
        h.jump = null;
        h.vx = 0;
        g.events.push({ e: 'land', x: h.x, y: h.y });
      }
    } else if (h.ground) {                   // walked off an edge
      h.ground = false;
      h.jump = null;
      h.vx *= 0.6;
    }

    if (h.y > H + 10) { die(g, 'fall'); return; }

    const s = g.route[g.idx].screen;
    const hh = h.duck ? LOW : TALL;
    for (const z of s.haz) {
      // hazard hitboxes are a little smaller than the art, to be fair
      if (overlap(h.x - HALF, h.y - hh, HALF * 2, hh, z.x + 2, GY - z.h + 4, z.w - 4, z.h - 4)) { die(g, z.kind); return; }
    }
    for (const c of creatures(g)) {
      if (overlap(h.x - HALF, h.y - hh, HALF * 2, hh, c.x - c.w / 2 + 2, c.y - c.h / 2 + 1, c.w - 4, c.h - 2)) { die(g, c.type); return; }
    }

    treatsOf(s).forEach((t, i) => {
      const k = g.idx + ':treat' + i;
      if (g.scored[k] || !overlap(h.x - HALF - 3, h.y - hh - 4, HALF * 2 + 6, hh + 4, t.x - 4, t.y - 4, 8, 8)) return;
      g.scored[k] = true;
      g.score += TREAT;
      g.events.push({ e: 'treat', pts: TREAT, x: t.x, y: t.y });
    });

    // scoring: only new ground, only once, only going forward
    if (h.ground && g.idx >= g.farthest) {
      s.haz.forEach((z, i) => score(g, z.kind + i, h.x - HALF > z.x + z.w, z.pts, z.x + z.w / 2));
      s.pits.forEach((p, i) => score(g, 'pit' + i, h.x - HALF > p.x + p.w, 300, p.x + p.w / 2));
    }

    if (s.goal && h.ground && h.y <= s.goal.y + 0.5 && h.x > s.goal.x - 24) {
      g.state = 'rescue';
      g.stateT = 0;
      h.vx = 0;
      h.face = 1;
      const bonus = g.energy * 100;
      g.score += 10000 + bonus;
      g.events.push({ e: 'rescue', bonus });
      return;
    }

    if (g.practice && h.x > W + 2) { g.state = 'done'; g.events.push({ e: 'done' }); return; }
    if (h.x > W + 2) {
      if (g.idx + 1 < g.route.length) {
        const nextIdx = g.idx + 1;
        if (nextIdx > g.farthest) {
          g.farthest = nextIdx;
          if (g.route[nextIdx].first) {
            const bonus = g.energy * 100;
            g.score += bonus;
            g.energy = ENERGY;
            g.events.push({ e: 'newland', bonus, name: g.route[nextIdx].land.name });
          }
        }
        enter(g, nextIdx, 1);
        g.events.push({ e: 'screen' });
      } else h.x = W + 2;
    } else if (h.x < -2) {
      if (g.idx > 0) { enter(g, g.idx - 1, -1); g.events.push({ e: 'screen' }); }
      else h.x = -2;
    }
  }

  function score(g, key, passed, pts, x) {
    if (!passed || !pts) return;
    const k = g.idx + ':' + key;
    if (g.scored[k]) return;
    g.scored[k] = true;
    g.score += pts;
    g.events.push({ e: 'points', pts, x, y: GY - 34 });
  }

  function nextJourney(g) {
    g.journey++;
    g.route = journeyScreens(g.journey);
    g.farthest = 0;
    g.scored = {};
    g.energy = ENERGY;
    g.tick = 0;
    g.state = 'play';
    g.stateT = 0;
    enter(g, 0, 1);
  }

  const api = { W, H, GY, DT, pace, HALF, TALL, LOW, ENERGY, ARC, SKILLS, LANDS, newGame, newPractice, step, enter, creatures, treatsOf, nextJourney, journeyScreens, solidsOf };
  if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);

