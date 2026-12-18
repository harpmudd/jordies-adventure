/* Runs the relay against a pretend GitHub: node server/test.mjs */
import assert from 'node:assert';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
const { default: worker } = await import('data:text/javascript,' + encodeURIComponent(source));

let stored = [], sha = 1, writes = 0, clash = false;
globalThis.fetch = async (url, init = {}) => {
  if (init.method !== 'PUT') return Response.json({ sha: String(sha), content: Buffer.from(JSON.stringify(stored)).toString('base64') });
  if (clash) { clash = false; return new Response('', { status: 409 }); }
  const body = JSON.parse(init.body);
  stored = JSON.parse(Buffer.from(body.content, 'base64').toString());
  sha++; writes++;
  return Response.json({});
};

const call = (method, body, origin = 'https://harpmudd.github.io') => worker.fetch(new Request('https://x.dev/scores', {
  method, headers: { origin }, body: body === undefined ? undefined : JSON.stringify(body)
}), { GITHUB_TOKEN: 'pretend' });

assert.deepEqual(await (await call('GET')).json(), []);
assert.equal((await call('POST', { name: 'Zoë <b>', score: 500, skill: 2 })).status, 200);
assert.equal(stored[0].name, 'Zoë b');
assert.equal((await call('POST', { name: 'x', score: 1.5, skill: 2 })).status, 400);
assert.equal((await call('POST', { name: 'x', score: 100, skill: 9 })).status, 400);
assert.equal((await call('POST', null)).status, 400);
assert.equal((await call('POST', { name: 'x', score: 100, skill: 1 }, 'https://elsewhere.example')).status, 403);
for (let i = 1; i <= 12; i++) await call('POST', { name: 'n' + i, score: 1000 + i, skill: 1 });
assert.equal(stored.length, 10);
const before = writes;
await call('POST', { name: 'low', score: 1, skill: 1 });
assert.equal(writes, before, 'a score outside the top ten must not commit');
clash = true;
assert.equal((await call('POST', { name: 'top', score: 9999, skill: 4 })).status, 200);
assert.equal(stored[0].name, 'top');
console.log('relay tests passed');

