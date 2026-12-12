import { createMonitor } from '../agent/monitor.mjs';
import { page } from './page.mjs';

export const capabilities = [
  'llm-completion', 'wallet-risk', 'transcription', 'sec-filings',
  'company-enrich', 'web-scrape', 'web-search', 'crypto-spot-price',
];

const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

function json(body, status = 200) {
  return Response.json(body, { status, headers: { ...headers, 'Cache-Control': 'no-store' } });
}

// Keep only completed decisions. Never share an in-flight fetch between requests.
export function createApp({ read, now = Date.now } = {}) {
  const monitors = new Map(capabilities.map(capability => [
    capability, createMonitor({ capability, read, now }),
  ]));
  const recent = new Map();
  return {
    async fetch(request, env = {}) {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
      }
      const { pathname, searchParams } = new URL(request.url);
      const head = request.method === 'HEAD';
      if (pathname === '/') {
        return new Response(head ? null : page, { headers: {
          ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=60',
        } });
      }
      if (pathname === '/health') return head ? new Response(null) : json({ status: 'ok' });
      if (pathname !== '/api/decision') return json({ error: 'Unknown route' }, 404);
      const capability = searchParams.get('capability') ?? 'llm-completion';
      const poll = monitors.get(capability);
      if (!poll || searchParams.size > (searchParams.has('capability') ? 1 : 0)) {
        return json({ error: 'Choose a single supported capability', capabilities }, 400);
      }
      if (head) return new Response(null, { headers });
      const cached = recent.get(capability);
      if (cached && now() < cached.expires) return json(cached.body);

      const result = await poll(env.SITUATION_FEED);
      // Keep exception details out of the public API.
      const { error, failure, ...decision } = result;
      if (error && /^HTTP [1-5][0-9]{2}$/.test(error)) decision.upstreamStatus = Number(error.slice(5));
      if (error && !decision.upstreamStatus) {
        decision.issue = ({
          SyntaxError: 'invalid JSON', TypeError: 'request failed', AbortError: 'timeout',
          ReferenceError: 'runtime', RangeError: 'invalid range',
        })[failure] ?? 'upstream read failed';
      }
      const checked = now();
      const body = { ...decision, checkedAt: new Date(checked).toISOString() };
      const expires = Math.min(checked + (error ? 10_000 : 60_000),
        result.catalogReadAt ? Date.parse(result.catalogReadAt) + 3_600_000 : Infinity);
      recent.set(capability, { body, expires });
      return json(body);
    },
  };
}

export default createApp();
