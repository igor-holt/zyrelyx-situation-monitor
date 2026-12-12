export const page = String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Situation Monitor · Capability routing</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f5f0;color:#132f2b;font:16px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{width:min(1060px,92%);margin:auto;padding:26px 0 38px}
header,.toolbar,.controls,.row,footer,.brand,.links,button{display:flex;align-items:center;gap:14px}
header,.toolbar,.row,footer{justify-content:space-between}
header{border-bottom:1px solid #ced8cf;padding-bottom:22px}
.brand{font-weight:730;letter-spacing:-.04em;font-size:21px;gap:10px}
.links,footer,.note{font-size:13px;color:#50655e}
a{color:inherit;text-underline-offset:4px}
.toolbar{margin:36px 0 20px;align-items:end}
h1,h2,p{margin:0}h1{font-size:clamp(30px,4vw,48px);line-height:1.16;letter-spacing:-.055em;font-weight:620}
.eyebrow,label,th{font:600 11px/1.35 ui-monospace,monospace;letter-spacing:.09em;text-transform:uppercase}
.eyebrow,label{display:block;color:#526a62;margin-bottom:8px}
.controls{align-items:end;gap:8px}
select,button{font:600 14px system-ui,sans-serif;border:1px solid #b6c8bd;height:44px;border-radius:8px;padding:0 15px;cursor:pointer}
select{background:#fff;color:#12342f;width:220px}
button{background:#164e43;color:white;border:0;gap:8px}button:hover{background:#25685b}button:disabled{opacity:.65;cursor:wait}
:focus-visible{outline:3px solid #3b8de4;outline-offset:3px}
.decision{background:#103a33;color:#fff;display:grid;grid-template-columns:1.25fr 1fr;padding:34px 36px;gap:32px;border-radius:18px}
.decision .eyebrow,.decision .note{color:#b7d2c7}
h2{font-size:26px;letter-spacing:-.04em;font-weight:620}
#action{color:#aaf3bc;font-size:clamp(32px,4.5vw,48px);line-height:1.2}
#action[data-state=hold]{color:#ffcf87}
#detail{margin:12px 0 8px;overflow-wrap:anywhere}
.gauge{border-left:1px solid #3e6258;padding-left:32px}
.gauge strong{font-size:40px;letter-spacing:-.06em;font-weight:550}
.track{height:12px;position:relative;margin:19px 0 10px;background:linear-gradient(to right,#a5edc1 70%,#f49d75 70%);border-radius:4px}
#marker{position:absolute;background:white;height:24px;width:5px;top:-6px;transform:translateX(-50%);border-radius:3px;box-shadow:0 0 0 2px #103a33}
.scale{position:relative;font:12px ui-monospace,monospace;color:#c0d8cd}
.scale b{position:absolute;left:70%;transform:translateX(-50%);white-space:nowrap;color:#ffceae;font-weight:500}
.prices{margin:18px 0;background:#fff;border:1px solid #d8e0d8;border-radius:18px;padding:26px 36px}
#ratio{font-size:29px;letter-spacing:-.05em;font-weight:650;text-align:right;line-height:1.2}
table{border-collapse:collapse;width:100%;margin:15px 0 8px}
th,td{padding:13px 0;border-top:1px solid #e5eae5;text-align:left}
th{width:170px;letter-spacing:.04em}
td:last-child{width:165px;font:16px ui-monospace,monospace;text-align:right}
.bar{display:block;height:10px;background:#eef2ef;border-radius:5px;overflow:hidden}
.bar i{display:block;height:100%;background:#76928d;border-radius:5px}
#liveBar{background:#05845d}#floorBar{background:#b69c79}
tr:nth-child(2){color:#067955}
footer{align-items:start;padding:0 4px;flex-wrap:wrap;gap:7px}
@media(max-width:760px){
.toolbar{align-items:stretch;flex-direction:column;margin-top:23px}.controls>div{flex:1;min-width:0}select{width:100%}
.decision{grid-template-columns:1fr;gap:20px;padding:24px}
.gauge{border:0;border-top:1px solid #3e6258;padding:15px 0 0}
.prices{padding:20px}.links span{display:none}th{width:120px;font-size:10px}td:last-child{width:133px;font-size:14px}
}
@media(max-width:490px){
.brand{font-size:17px;gap:6px}.links{font-size:12px}button svg{display:none}
tr{display:grid;grid-template-columns:auto 1fr;align-items:center;border-top:1px solid #e5eae5;padding:12px 0;gap:8px}
th,td,td:last-child{border:0;width:auto;padding:0}td:nth-child(2){grid-column:1/-1;grid-row:2}.prices h2{font-size:21px}
}
</style>
</head>
<body>
<main>
<header>
<div class="brand"><svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#103a33"/><path d="M5 17h6l3-9 4 16 3-9h6" fill="none" stroke="#aaf3bc" stroke-width="2.3" stroke-linejoin="round"/></svg>Situation Monitor</div>
<div class="links"><span>Read-only demo</span><a href="https://github.com/igor-holt/zyrelyx-situation-monitor">GitHub ↗</a></div>
</header>
<div class="toolbar">
<div><span class="eyebrow">Zyrelyx / x402</span><h1>Capability routing</h1></div>
<div class="controls"><div><label for="capability">Capability</label>
<select id="capability">
<option value="llm-completion">LLM completion</option>
<option value="wallet-risk">Wallet risk</option>
<option value="transcription">Transcription</option>
<option value="sec-filings">SEC filings</option>
<option value="company-enrich">Company enrichment</option>
<option value="web-scrape">Web scraping</option>
<option value="web-search">Web search</option>
<option value="crypto-spot-price">Crypto spot price</option>
</select></div>
<button id="refresh"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M14 7a6 6 0 1 0 0 3M14 2v5H9"/></svg>Refresh</button>
</div></div>
<section class="decision">
<div role="status"><span class="eyebrow">Recommendation</span><h2 id="action">Checking…</h2><p id="detail"></p><p class="note" id="basis"></p></div>
<div class="gauge">
<div class="row"><span class="eyebrow">Headwind score</span><div><strong id="score">—</strong> / 100</div></div>
<div class="track" aria-hidden="true"><i id="marker" hidden></i></div>
<div class="row scale"><span>0</span><b>Hold ≥ 70</b><span>100</span></div>
</div>
</section>
<section class="prices">
<div class="row"><div><h2>Price comparison</h2><p class="note">USDC per listed unit</p></div>
<div><div id="ratio">—</div><p class="note">Spot / live</p></div></div>
<table aria-label="Observed prices in USDC">
<tr><th scope="row">Observed spot</th><td><span class="bar"><i id="spotBar"></i></span></td><td id="spot">—</td></tr>
<tr><th scope="row">Lowest live</th><td><span class="bar"><i id="liveBar"></i></span></td><td id="live">—</td></tr>
<tr><th scope="row">Listed floor</th><td><span class="bar"><i id="floorBar"></i></span></td><td id="floor">—</td></tr>
</table>
<p class="note">The listed floor can include inactive offers. Live status reflects the directory’s last check. No provider is called or paid.</p>
</section>
<footer><span id="checked">Checking the feed…</span><span id="catalog"></span></footer>
<noscript>Enable JavaScript to request a routing decision.</noscript>
</main>
<script>
const el = id => document.getElementById(id);
const put = (id, value) => { el(id).textContent = value; };
const known = value => Number.isFinite(value) && value >= 0;
const stamp = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toUTCString() : '—';
const money = new Intl.NumberFormat('en-US', {maximumSignificantDigits: 7});
function display(data, state) {
  const route = state === 'route';
  const pending = state === 'pending';
  el('action').dataset.state = state;
  put('action', pending ? 'Checking…' : route ? 'Route available' : state === 'error' ? 'Feed unavailable' : 'Hold');
  let host = '';
  if (route) {
    try { host = new URL(data.provider).hostname; } catch {}
  }
  put('detail', pending ? '' : route ? host || 'Live listing' : data.reason || 'No verified live offer');
  put('basis', [data.trigger === 'spread_compressed' ? 'Spread compressed' : '', data.basis,
    known(data.offersConsidered) ? data.offersConsidered + ' offers considered' : ''].filter(Boolean).join(' · '));
  const scored = known(data.score) && data.score <= 100;
  put('score', scored ? data.score : '—');
  el('marker').hidden = !scored;
  if (scored) el('marker').style.left = data.score + '%';
  put('ratio', route && known(data.observedSpotToLive) ? data.observedSpotToLive.toFixed(2) + '×' : '—');
  const prices = {spot:data.observedSpot,live:route ? data.price : null,floor:data.cheapestPriced};
  const max = Math.max(0, ...Object.values(prices).filter(known));
  for (const [key, value] of Object.entries(prices)) {
    put(key, known(value) ? money.format(value) : '—');
    el(key + 'Bar').style.width = (known(value) && max ? 100 * value / max : 0) + '%';
  }
  put('checked', pending ? 'Checking the feed…' : 'Checked ' + stamp(data.checkedAt));
  put('catalog', data.catalogReadAt ? 'Catalog ' + stamp(data.catalogReadAt) : '');
}
let request;
async function refresh() {
  if (request) request.abort();
  const current = request = new AbortController();
  const timeout = setTimeout(() => current.abort(), 35000);
  el('refresh').disabled = true;
  display({}, 'pending');
  try {
    const response = await fetch('/api/decision?capability=' + encodeURIComponent(el('capability').value), {signal:current.signal});
    const data = await response.json();
    if (!response.ok || !['route','hold'].includes(data.action)) throw new Error();
    if (current === request) display(data, data.action);
  } catch {
    if (current === request) display({reason:'Could not retrieve a decision. Try refreshing.'}, 'error');
  } finally {
    clearTimeout(timeout);
    if (current === request) el('refresh').disabled = false;
  }
}
el('capability').addEventListener('change', refresh);
el('refresh').addEventListener('click', refresh);
refresh();
</script>
</body>
</html>`;
