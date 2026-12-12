import test from 'node:test';
import assert from 'node:assert/strict';
import { createMonitor } from './monitor.mjs';

const capability = 'llm-completion';
const spread = { slug: capability, min: 1, status: 'ok', ratio: 5 };
const snapshot = { macro: { score: 20 }, spreads: [spread] };
const live = { resource: 'https://a.example/', is_live: true, price_usdc: 3 };
const cheap = { ...live, resource: 'https://b.example/', price_usdc: 2 };
const dead = { ...live, is_live: false, price_usdc: 1 };
const metadata = { capability: { slug: capability }, truncated: false, stale: false,
  catalog_read_at: new Date().toISOString() };
const single = { ...metadata, stats: { offers: 1 }, offers: [live] };
function monitor(feed, directory, ranking) {
  return createMonitor({ capability, read: async url => {
    if (String(url).endsWith('/situation')) return feed;
    if (url.pathname.endsWith('/recommend')) return ranking;
    return directory;
  } });
}

test('high or missing scores block directory access including ambiguous Worker zeroes', async () => {
  for (const macro of [{ score: 70 }, { score: 100 }, { score: null }, { score: -1 },
    { score: 0, source: 'computed', components: { fear_greed_headwind: null } },
    { score: 0, source: 'coinmarketcap', components: {} }]) {
    let calls = 0;
    const poll = createMonitor({ capability, read: async () => {
      calls++;
      return { macro };
    } });
    assert.equal((await poll()).action, 'hold');
    assert.equal(calls, 1);
  }
});

test('computed zero from known components permits routing', async () => {
  const macro = { score: 0, source: 'computed', components: { fear_greed_headwind: 0 } };
  assert.equal((await monitor({ macro }, single)()).action, 'route');
});

test('preserve observed floor separately from cheapest live price', async () => {
  const result = await monitor(snapshot, { ...metadata, stats: { offers: 3 },
    offers: [dead, live, cheap] })();
  assert.deepEqual([result.action, result.provider, result.price, result.cheapestPriced,
    result.observedSpot], ['route', cheap.resource, 2, 1, null]);
});

for (const [name, patch] of Object.entries({
  truncated: { truncated: true },
  incomplete: { stats: { offers: 2 } },
  error: { error: 'unavailable' },
  aggregate: { offers: undefined },
  stale: { stale: true },
  mismatch: { capability: { slug: 'other' } },
  missingCount: { stats: {} },
  unknownUSDC: { offers: [{ ...live, price_usdc: null, price: 1 }] },
  unknownLiveness: { offers: [{ ...live, is_live: 'true' }] },
  ambiguousUnit: { offers: [{ resource: live.resource, is_live: true, price: 1 }] },
})) test('hold on ' + name, async () => {
  assert.equal((await monitor(snapshot, { ...single, ...patch })()).action, 'hold');
});

test('reprice once per current unsuppressed alert and ignore resolved or old alerts', async () => {
  const directory = { ...single };
  const feed = { ...snapshot, alerts: [] };
  const poll = monitor(feed, directory);
  assert.equal((await poll()).price, 3);
  const alert = { rule: 'spread_compressed', title: 'x402 spread compressed on llm-completion: 5x',
    ts: new Date().toISOString(), suppressed: 0 };
  feed.alerts.push(alert);
  directory.offers = [{ ...live, price_usdc: 0 }];
  const fresh = await poll();
  assert.equal(fresh.trigger, 'spread_compressed');
  assert.equal(fresh.price, 0);
  assert.equal((await poll()).trigger, 'poll');
  for (const ratio of [10, 11, null]) {
    const cleared = { ...feed, spreads: [{ ...spread, ratio }] };
    assert.equal((await monitor(cleared, directory)()).trigger, 'poll');
  }
  alert.ts = '2020-01-01T00:00:00Z';
  assert.equal((await monitor(feed, directory)()).trigger, 'poll');
});

const capped = { ...metadata, stats: { offers: 742, live: 680 }, offers: [
  ...Array.from({ length: 199 }, (_, i) => ({ ...live, resource: 'https://a.example/' + i })), cheap,
] };
const ranking = { ...metadata, criteria: { prefer: 'price', live_only: true,
  max_price_usdc: null, model: null }, considered: 742, excluded: { not_live: 62 }, candidates: [cheap, live] };

test('a capped directory needs a matching full-catalog price ranking', async () => {
  const result = await monitor(snapshot, capped, ranking)();
  assert.equal(result.provider, cheap.resource);
  assert.equal(result.price, 2);
  for (const patch of [{ stale: true }, { truncated: true }, { considered: 200 },
    { criteria: { prefer: 'balanced', live_only: true } }, { candidates: [dead] },
    { candidates: [live] }, { catalog_read_at: '2020-01-01T00:00:00Z' },
    { excluded: { not_live: 64 } }, { candidates: [] }]) {
    assert.equal((await monitor(snapshot, capped, { ...ranking, ...patch })()).action, 'hold');
  }
});

test('directory failure holds without losing the observed floor', async () => {
  const poll = createMonitor({ capability, read: async url => {
    if (String(url).endsWith('/situation')) return snapshot;
    throw new Error('offline');
  } });
  const result = await poll();
  assert.equal(result.action, 'hold');
  assert.equal(result.cheapestPriced, 1);
});
