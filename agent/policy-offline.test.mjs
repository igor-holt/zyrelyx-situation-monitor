import test from 'node:test';
import assert from 'node:assert/strict';
import { createMonitor, decide, POLICY_ID, DEFAULT_THRESHOLD } from './monitor.mjs';

const now = Date.parse('2026-12-26T21:00:00Z');
const capability = 'web-scrape';
const ts = offset => new Date(now + offset).toISOString();
const offer = (resource, price_usdc, is_live = true) => ({ resource, price_usdc, is_live });
const live = offer('https://a.example/', 2);
const meta = { capability: { slug: capability }, stale: false, truncated: false, catalog_read_at: ts(0) };
const directory = { ...meta, stats: { offers: 1, live: 1 }, offers: [live] };
const spread = { slug: capability, status: 'ok', ratio: 5, spot: 8, min: 1 };
const snapshot = { macro: { score: 66 }, spreads: [spread] };
function harness(feed = snapshot, catalog = directory, ranking) {
  const calls = [];
  const poll = createMonitor({ capability, now: () => now, read: async url => {
    calls.push(String(url));
    if (String(url).endsWith('/situation')) return feed;
    if (String(url).endsWith('?limit=200')) return catalog;
    if (String(url).includes('/recommend?')) return ranking;
    assert.fail('unexpected request: ' + url);
  } });
  return { poll, calls };
}
for (const [score, expected] of [[65,'route'],[66,'route'],[69.999,'route'],[70,'hold'],[70.001,'hold'],[100,'hold'],[null,'hold'],[-1,'hold'],[101,'hold'],[true,'hold'],['65','hold'],[NaN,'hold'],[Infinity,'hold']]) {
  test('macro boundary: ' + String(score) + ' (' + typeof score + ')', async () => {
    const { poll, calls } = harness({ macro: { score } });
    const d = await poll();
    assert.equal(d.action, expected);
    assert.equal(d.policyId, POLICY_ID);
    assert.equal(d.threshold, DEFAULT_THRESHOLD);
    assert.equal(calls.length, expected === 'route' ? 2 : 1);
  });
}
test('zero requires computed numeric component object', async () => {
  for (const [components, expected] of [[{},'hold'],[{a:null},'hold'],[{a:true},'hold'],[[0],'hold'],[{a:0},'route']]) {
    assert.equal((await harness({ macro:{score:0,source:'computed',components} }).poll()).action, expected);
  }
});
test('threshold override invalid and malformed offer collection', () => {
  for (const threshold of [null,NaN,Infinity,-1,101,true,'70']) {
    assert.throws(() => createMonitor({ capability, threshold }));
    assert.equal(decide(65, [], threshold).action, 'hold');
  }
  assert.equal(decide(65, null).action, 'hold');
});
for (const [offset,expected] of [[-3600000,'route'],[-3600001,'hold'],[60000,'route'],[60001,'hold']]) {
  test('catalog timestamp offset ' + offset, async () => {
    assert.equal((await harness(snapshot,{...directory,catalog_read_at:ts(offset)}).poll()).action,expected);
  });
}
test('200 total uses complete directory; 201 requires ranked fallback', async () => {
  const offers = Array.from({length:200}, (_,i)=>offer('https://offers.example/'+i, 2+i));
  const page = {...meta,stats:{offers:200,live:200},offers};
  const a = harness(snapshot,page);
  assert.equal((await a.poll()).basis,'complete directory');
  assert.equal(a.calls.length,2);
  const capped = {...page,stats:{offers:201,live:201}};
  const ranked = {...meta,criteria:{prefer:'price',live_only:true},considered:201,excluded:{not_live:0},candidates:[offer('https://ranked.example/',1)]};
  const b = harness(snapshot,capped,ranked);
  assert.equal((await b.poll()).basis,'catalog-wide live price ranking');
  assert.equal(b.calls.length,3);
  for (const patch of [{catalog_read_at:ts(-1)}, {candidates:[offer('https://bad.example/',3)]}, {considered:200}]) {
    assert.equal((await harness(snapshot,capped,{...ranked,...patch}).poll()).action,'hold');
  }
});
test('tie permutation stable and invalid offers excluded', async () => {
  const a = offer('https://a.example/',1), b=offer('https://b.example/',1);
  const bad = [offer('https://dead.example/',0,false),offer(' ',0),offer('https://bad.example/',-1),offer('https://string.example/','0')];
  for (const offers of [[a,b,...bad],[...bad,b,a]]) {
    const d = await harness(snapshot,{...directory,stats:{offers:offers.length},offers}).poll();
    assert.equal(d.provider,a.resource);
  }
});
test('zero price legitimate, no execution or external URL read',async()=>{
  const h=harness(snapshot,{...directory,offers:[offer('https://provider.example/',0)]});
  const d=await h.poll();
  assert.equal(d.action,'route');
  assert.equal(d.price,0);
  assert.equal(d.observedSpotToLive,null);
  assert.deepEqual(h.calls,['https://crosswalk-bridge.invariantx.workers.dev/situation','https://api.roundhouseai.io/v0/unified/web-scrape?limit=200']);
});
test('alerts boundary, freshness, suppression and repeated poll',async()=>{
  const alert={rule:'spread_compressed',fingerprint:'spread_compressed:'+capability,ts:ts(-3600000),suppressed:0};
  const h=harness({...snapshot,alerts:[alert]});
  assert.equal((await h.poll()).trigger,'spread_compressed');
  assert.equal((await h.poll()).trigger,'poll');
  for (const feed of [{...snapshot,alerts:[{...alert,suppressed:1},alert]}, {...snapshot,alerts:[{...alert,ts:ts(-3600001)}]}, {...snapshot,alerts:[{...alert,ts:ts(1)}]}, {...snapshot,spreads:[{...spread,ratio:10}],alerts:[alert]}]) {
    assert.equal((await harness(feed).poll()).trigger,'poll');
  }
});
test('negative count, malformed response, transport exception are holds',async()=>{
  assert.equal((await harness(snapshot,{...directory,stats:{offers:-1}}).poll()).action,'hold');
  assert.equal((await harness(null).poll()).action,'hold');
  assert.equal((await harness({...snapshot,spreads:{}}).poll()).action,'hold');
  for (const err of [new Error('offline'),null]) {
    const poll=createMonitor({capability,now:()=>now,read:async()=>{throw err;}});
    assert.equal((await poll()).action,'hold');
  }
});
