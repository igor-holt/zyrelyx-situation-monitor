const situationUrl = 'https://crosswalk-bridge.invariantx.workers.dev/situation';
const roundhouseBase = 'https://api.roundhouseai.io/v0/unified/';

export const POLICY_ID = 'SM-POLICY-001';
export const DEFAULT_THRESHOLD = 70;

export function decide(score, offers, threshold = DEFAULT_THRESHOLD) {
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
    return { action: 'hold', reason: 'invalid threshold' };
  }
  if (!Number.isFinite(score) || score < 0 || score > 100 || score >= threshold) {
    return { action: 'hold', reason: 'headwind high or unavailable', score: score ?? null };
  }
  if (!Array.isArray(offers)) return { action: 'hold', reason: 'invalid offer collection' };
  const cheapest = offers
    .filter(offer => offer?.live === true && typeof offer.provider === 'string' &&
      offer.provider.trim() && Number.isFinite(offer.price) && offer.price >= 0)
    .sort((left, right) => left.price - right.price ||
      (left.provider < right.provider ? -1 : left.provider > right.provider ? 1 : 0))[0];
  return cheapest
    ? { action: 'route', provider: cheapest.provider, price: cheapest.price }
    : { action: 'hold', reason: 'no explicitly live priced offer' };
}

async function readJson(url, feed) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const request = new Request(String(url), {
      method: 'GET', redirect: 'manual', signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    const response = feed && String(url) === situationUrl
      ? await feed.fetch(request)
      : await fetch(request);
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

const pageLimit = 200;
const hour = 60 * 60 * 1000;

function headwind(macro) {
  const score = macro?.score;
  if (!Number.isFinite(score) || score < 0 || score > 100) return null;
  // The recovered Worker also writes zero when there is no usable score.
  if (score === 0 && (macro.source !== 'computed' || !macro.components ||
      typeof macro.components !== 'object' || Array.isArray(macro.components) ||
      !Object.values(macro.components).some(Number.isFinite))) return null;
  return score;
}

function currentAlert(snapshot, spread, capability, now) {
  if (spread?.status !== 'ok' || !Number.isFinite(spread.ratio) || spread.ratio >= 10) return null;
  // /situation returns history newest first. Never look past a suppressed match.
  const alert = snapshot.alerts?.find(row => row.rule === 'spread_compressed' &&
    (row.fingerprint === 'spread_compressed:' + capability ||
      row.title?.startsWith('x402 spread compressed on ' + capability + ':')));
  if (!alert || alert.suppressed) return null;
  const age = now - Date.parse(alert.ts);
  return age >= 0 && age <= hour ? alert.ts : null;
}

function validCatalog(data, capability, now) {
  const age = now - Date.parse(data?.catalog_read_at);
  return !data?.error && data?.capability?.slug === capability && data.stale === false &&
    data.truncated === false && age >= -60_000 && age <= hour;
}

function asOffer(row) {
  return { live: row?.is_live, provider: row?.resource, price: row?.price_usdc };
}

async function selectRoute(capability, read, now, score, threshold) {
  const directory = await read(new URL(capability + '?limit=' + pageLimit, roundhouseBase));
  const count = directory?.stats?.offers;
  const invalid = { action: 'hold', reason: 'fresh complete offer data unavailable' };
  if (!validCatalog(directory, capability, now()) || !Array.isArray(directory.offers) ||
      !Number.isSafeInteger(count) || directory.offers.length !== Math.min(count, pageLimit)) {
    return invalid;
  }
  const page = decide(score, directory.offers.map(asOffer), threshold);
  const evidence = { catalogReadAt: directory.catalog_read_at, offersConsidered: count };
  if (count <= pageLimit) return { ...page, ...evidence, basis: 'complete directory' };

  // A false truncated flag does not guarantee that a capped page covers the catalog.
  const ranked = await read(new URL(capability + '/recommend?prefer=price&live=1&limit=5', roundhouseBase));
  const criteria = ranked?.criteria;
  if (!validCatalog(ranked, capability, now()) || ranked.catalog_read_at !== directory.catalog_read_at ||
      ranked.considered !== count || criteria?.prefer !== 'price' || criteria.live_only !== true ||
      criteria.max_price_usdc != null || criteria.model != null || !Array.isArray(ranked.candidates) ||
      !Number.isSafeInteger(directory.stats.live) || directory.stats.live < 1 ||
      directory.stats.live > count || (ranked.excluded?.not_live ?? 0) !== count - directory.stats.live) {
    return invalid;
  }
  const choice = decide(score, ranked.candidates.map(asOffer), threshold);
  if (choice.action !== 'route' || (page.action === 'route' && page.price < choice.price)) {
    return { action: 'hold', reason: 'live ranking missing or inconsistent' };
  }
  return { ...choice, ...evidence, basis: 'catalog-wide live price ranking' };
}

export function createMonitor({ capability, threshold = DEFAULT_THRESHOLD, read = readJson, now = Date.now }) {
  if (typeof capability !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(capability)) {
    throw new Error('Invalid capability');
  }
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
    throw new Error('Threshold must be between 0 and 100');
  }
  let previousAlert;
  return async function poll(feed) {
    let context = { capability, policyId: POLICY_ID, threshold };
    let phase = 'situation';
    try {
      const snapshot = await read(situationUrl, feed);
      const score = headwind(snapshot?.macro);
      const spread = snapshot?.spreads?.find(row => row.slug === capability);
      const alertId = currentAlert(snapshot, spread, capability, now());
      const trigger = alertId && alertId !== previousAlert ? 'spread_compressed' : 'poll';
      context = { ...context, trigger, score, cheapestPriced: spread?.min ?? null,
        observedSpot: spread?.spot ?? null };
      if (score === null || score >= threshold) return { ...context, ...decide(score, [], threshold) };
      phase = 'offer directory';
      const result = await selectRoute(capability, read, now, score, threshold);
      if (result.action === 'route') {
        previousAlert = alertId;
        return { ...context, ...result, currency: 'USDC',
          observedSpotToLive: Number.isFinite(context.observedSpot) && result.price > 0
            ? context.observedSpot / result.price : null };
      }
      return { ...context, ...result };
    } catch (error) {
      return { ...context, action: 'hold', reason: phase + ' unavailable', error: error?.message ?? 'upstream read failed', failure: error?.name ?? 'Error' };
    }
  };
}
