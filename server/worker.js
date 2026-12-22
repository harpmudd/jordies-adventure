/* Family high scores: a small relay that keeps scores.json on the repository's "scores" branch.
   The GitHub token is a Cloudflare secret (GITHUB_TOKEN); it never reaches the game or the repository. */
const FILE = 'https://api.github.com/repos/harpmudd/jordies-adventure/contents/scores.json';
const BRANCH = 'scores';
const ORIGIN = 'https://harpmudd.github.io';
const KEEP = 10;

const reply = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json', 'access-control-allow-origin': ORIGIN, 'cache-control': 'no-store' }
});

const github = (env, url, init = {}) => fetch(url, Object.assign({}, init, {
  headers: { authorization: 'Bearer ' + env.GITHUB_TOKEN, accept: 'application/vnd.github+json', 'user-agent': 'jordies-adventure-scores' }
}));

async function read(env) {
  const res = await github(env, FILE + '?ref=' + BRANCH);
  if (!res.ok) throw new Error('read ' + res.status);
  const file = await res.json();
  const bytes = Uint8Array.from(atob(file.content.replace(/\n/g, '')), (c) => c.charCodeAt(0));
  return { sha: file.sha, scores: JSON.parse(new TextDecoder().decode(bytes)) };
}

function write(env, sha, scores) {
  const bytes = new TextEncoder().encode(JSON.stringify(scores, null, 1) + '\n');
  return github(env, FILE, {
    method: 'PUT',
    body: JSON.stringify({ message: 'New high score', branch: BRANCH, sha, content: btoa(String.fromCharCode(...bytes)) })
  });
}

/* accept only the shape the game sends */
function clean(body) {
  if (!body || typeof body !== 'object') return null;
  const name = String(body.name || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 12) || 'Player';
  const { score, skill } = body;
  if (!Number.isInteger(score) || score <= 0 || score > 999999) return null;
  if (![1, 2, 3, 4].includes(skill)) return null;
  const entry = { name, score, skill };
  if (Number.isInteger(body.journey) && body.journey >= 1 && body.journey <= 999) entry.journey = body.journey;   // older phones send none
  return entry;
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/scores') return reply({ error: 'not found' }, 404);
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: { 'access-control-allow-origin': ORIGIN, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' } });
    }
    try {
      if (request.method === 'GET') return reply((await read(env)).scores);
      if (request.method !== 'POST') return reply({ error: 'method' }, 405);
      // stops other web pages from posting; it cannot stop someone writing their own script
      if (request.headers.get('origin') !== ORIGIN) return reply({ error: 'origin' }, 403);
      const entry = clean(await request.json().catch(() => null));
      if (!entry) return reply({ error: 'bad score' }, 400);
      entry.date = new Date().toISOString().slice(0, 10);
      for (let attempt = 0; attempt < 3; attempt++) {
        const { sha, scores } = await read(env);
        const next = scores.concat(entry).sort((a, b) => b.score - a.score).slice(0, KEEP);
        if (!next.includes(entry)) return reply(scores);          // not a top ten: no commit
        const res = await write(env, sha, next);
        if (res.ok) return reply(next);
        if (res.status !== 409) throw new Error('write ' + res.status);   // 409: someone else saved first
      }
      return reply({ error: 'busy' }, 503);
    } catch (e) {
      console.log(e.message);
      return reply({ error: 'unavailable' }, 502);
    }
  }
};

