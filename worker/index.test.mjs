import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, capabilities } from './app.mjs';

const request = (url, method = 'GET') => new Request('https://demo.example' + url, { method });

test('the dashboard and health check require no upstream traffic', async () => {
  let calls = 0;
  const app = createApp({ read: () => { calls++; } });
  const home = await app.fetch(request('/'));
  assert.match(home.headers.get('content-type'), /text\/html/);
  const html = await home.text();
  assert.match(html, /api\/decision/);
  for (const slug of capabilities) assert.ok(html.includes(slug), slug);
  assert.equal((await app.fetch(request('/health'))).status, 200);
  assert.equal(calls, 0);
});

test('reject writes, unexpected paths, duplicate parameters and unknown capabilities', async () => {
  let calls = 0;
  const app = createApp({ read: () => { calls++; } });
  for (const [url, status] of [['/api/decision?capability=other', 400],
    ['/api/decision?capability=wallet-risk&capability=web-search', 400],
    ['/api/decision?url=https://example.org', 400], ['/situation/run', 404]]) {
    assert.equal((await app.fetch(request(url))).status, status);
  }
  assert.equal((await app.fetch(request('/api/decision', 'POST'))).status, 405);
  assert.equal((await app.fetch(request('/api/decision', 'HEAD'))).status, 200);
  assert.equal(calls, 0);
});

test('only the fixed feed and directory are polled and a route expires after a minute', async () => {
  const urls = [];
  let time = Date.now();
  const app = createApp({ now: () => time, read: async url => {
    urls.push(String(url));
    if (String(url).endsWith('/situation')) return { macro: { score: 55 } };
    return { capability: { slug: 'llm-completion' }, stats: { offers: 1, live: 1 },
      catalog_read_at: new Date(time).toISOString(), stale: false, truncated: false,
      offers: [{ is_live: true, resource: 'https://example.org', price_usdc: 0.002 }] };
  } });
  const poll = async () => (await app.fetch(request('/api/decision'))).json();
  const first = await poll();
  assert.equal(first.action, 'route');
  time += 59000;
  assert.deepEqual(await poll(), first);
  assert.deepEqual(urls, ['https://crosswalk-bridge.invariantx.workers.dev/situation',
    'https://api.roundhouseai.io/v0/unified/llm-completion?limit=200']);
  time += 1000;
  assert.notEqual((await poll()).checkedAt, first.checkedAt);
  assert.equal(urls.length, 4);
});

test('an upstream error returns a hold without private exception details', async () => {
  const app = createApp({ read: async () => { throw new Error('do not display'); } });
  const result = await (await app.fetch(request('/api/decision'))).json();
  assert.equal(result.action, 'hold');
  assert.equal(result.reason, 'situation unavailable');
  assert.ok(!('error' in result));
});

test('service binding receives only the fixed public feed GET without caller credentials', async () => {
  const seen = [];
  const env = { SITUATION_FEED: { async fetch(req) {
    seen.push([req.url, req.method, req.headers.get('authorization'), req.headers.get('cookie')]);
    return Response.json({ macro: { score: 90 } });
  } } };
  const req = new Request('https://demo.example/api/decision?capability=web-search', {
    headers: { authorization: 'example', cookie: 'test=123' },
  });
  const result = await (await createApp().fetch(req, env)).json();
  assert.deepEqual(seen, [['https://crosswalk-bridge.invariantx.workers.dev/situation', 'GET', null, null]]);
  assert.equal(result.action, 'hold');
  assert.equal(result.score, 90);
});

test('redirects from the feed are never followed', async () => {
  const env = { SITUATION_FEED: { async fetch(req) {
    assert.equal(req.redirect, 'manual');
    return Response.redirect('https://example.org/login', 302);
  } } };
  const result = await (await createApp().fetch(request('/api/decision'), env)).json();
  assert.equal(result.action, 'hold');
  assert.equal(result.upstreamStatus, 302);
  assert.equal(result.reason, 'situation unavailable');
});
