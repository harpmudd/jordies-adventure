/* Proves every screen can be crossed, using the real simulation: node tools/solve.js
   Best-first search over short button presses. */
const C = require('../js/core.js');

const ACTIONS = [];
const press = (name, o, frames, jump, again) => ACTIONS.push({ name, o, frames, jump, again });   // again: frame of the second tap
press('right', { right: true }, 4);
press('right+', { right: true }, 12);
press('left', { left: true }, 6);
press('tick', {}, 3);
press('wait', {}, 6);
press('wait+', {}, 20);
press('duck', { down: true }, 12);
press('jumpR', { right: true }, 2, true);
press('jump', {}, 2, true);
press('jumpL', { left: true }, 2, true);
for (const [n, o] of [['R', { right: true }], ['', {}], ['L', { left: true }]]) {
  for (const again of [6, 18, 30]) press('double' + n + again, o, 2, true, again);
}

const clone = (g) => Object.assign({}, g, { hero: Object.assign({}, g.hero), scored: Object.assign({}, g.scored), events: [] });

function solve(skill, journey, idx) {
  const route = C.journeyScreens(journey);
  const start = C.newGame(skill, { journey, route, idx, farthest: idx });
  const goal = !!route[idx].screen.goal;
  const seen = new Set();
  const sc = route[idx].screen;
  const moving = C.SKILLS[skill].creatures && sc.flyers.concat(sc.spiders).some((e) => skill >= e.min);
  const queue = new Heap();
  queue.push(start);
  let n = 0;
  while (queue.a.length && n < 150000) {
    const g = queue.pop();
    n++;
    for (const a of ACTIONS) {
      const c = clone(g);
      let ok = true;
      let t = 0;
      for (let f = 0; f < a.frames; f++, t++) {
        C.step(c, Object.assign({ jumpPressed: a.jump && (t === 0 || t === a.again) }, a.o));
        if (c.state === 'rescue' || c.idx > idx) return { ok: true, t: c.t.toFixed(1), n };
        if (c.state !== 'play' || c.idx !== idx) { ok = false; break; }
      }
      // nothing can be steered in mid-air, so play each jump or fall through to the landing
      for (let f = 0; ok && !c.hero.ground && f < 200; f++, t++) {
        C.step(c, { jumpPressed: a.jump && t === a.again });
        if (c.state === 'rescue' || c.idx > idx) return { ok: true, t: c.t.toFixed(1), n };
        if (c.state !== 'play' || c.idx !== idx) ok = false;
      }
      if (!ok || c.screenT > 45) continue;
      const h = c.hero;
      const key = [h.x >> 1, h.y >> 1, h.ground ? 1 : 0, h.face, h.jump, h.k >> 1, h.boosted ? 1 : 0, Math.ceil(h.chain / 3), h.ran <= 11 ? 1 : 0, moving ? phase(c, sc, skill, journey, route[idx].land) : 0].join();
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push(c);
    }
  }
  return { ok: false, n, goal };
}
// where each creature on the screen is in its own cycle
function phase(g, sc, skill, journey, land) {
  const sp = C.pace(skill, journey, land);
  const part = (t, period) => Math.floor((t % period) / period * 12);
  return sc.spiders.filter((e) => skill >= e.min).map((e) => part(g.screenT * sp + e.offset, e.period))
    .concat(sc.flyers.filter((e) => skill >= e.min).map((e) => part(g.screenT + e.offset, Math.max(e.period / sp, 360 / (e.speed * sp) + 0.8)))).join('.');
}
function Heap() { this.a = []; }
Heap.prototype.push = function (g) {
  const a = this.a, e = { g, v: value(g) };
  let i = a.push(e) - 1;
  while (i && a[(i - 1) >> 1].v < e.v) { a[i] = a[(i - 1) >> 1]; i = (i - 1) >> 1; }
  a[i] = e;
};
Heap.prototype.pop = function () {
  const a = this.a, top = a[0], e = a.pop();
  if (a.length) {
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= a.length) break;
      if (c + 1 < a.length && a[c + 1].v > a[c].v) c++;
      if (a[c].v <= e.v) break;
      a[i] = a[c]; i = c;
    }
    a[i] = e;
  }
  return top.g;
};
function value(g) {
  const h = g.hero, base = h.ground ? h.y : h.y0;           // only height actually stood on counts
  return h.x + (168 - Math.min(168, base)) * (g.route[g.idx].screen.goal ? 30 : 0.3) - g.screenT * 3;
}

let failed = 0;
const JOURNEYS = process.argv[2] ? [+process.argv[2]] : [1, 2, 3, 4];
const LEVELS = process.argv[3] ? [+process.argv[3]] : [2, 3, 4];
const ONLY = process.argv[4] !== undefined ? +process.argv[4] : null;
for (const journey of JOURNEYS) {
  for (const skill of LEVELS) {
    const route = C.journeyScreens(journey);
    route.forEach((r, i) => {
      if (ONLY !== null && i !== ONLY) return;
      const res = solve(skill, journey, i);
      if (!res.ok) failed++;
      console.log(`j${journey} s${skill} screen ${i}: ${res.ok ? res.t + 's' : 'FAIL'}`);
    });
  }
}
console.log(failed ? `${failed} screen(s) could not be solved` : 'all screens solvable');
process.exit(failed ? 1 : 0);

