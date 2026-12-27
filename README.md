# Situation Monitor

[Open the dashboard](https://zyrelyx-situation-monitor.invariantx.workers.dev/) · [Read a JSON decision](https://zyrelyx-situation-monitor.invariantx.workers.dev/api/decision?capability=llm-completion)

A read-only agent that decides whether to hold or recommend a listed x402
service. It checks a macro headwind score before comparing live offers.
The Cloudflare Worker and the Node CLI use the same decision code.
Neither sends a prompt to a provider, uses a wallet or makes payments.

## Try it

Choose a capability on the dashboard, or run these commands with Node 22
or newer. No credentials or npm packages are required for the CLI or tests.

```sh
node agent/cli.mjs llm-completion 0
node agent/cli.mjs wallet-risk 60000
node --test agent/*.test.mjs worker/*.test.mjs
```

The second argument is the time between polls in milliseconds. Zero runs
once. The CLI defaults to 60 seconds. Set `HEADWIND_THRESHOLD` to override
the CLI cutoff. A failed fetch yields a hold, so inspect the JSON action.

## Read the decision

1. The agent reads the [situation feed](https://crosswalk-bridge.invariantx.workers.dev/situation).
   A score at or above 70 on the 0–100 scale, a missing score or a zero
   without supporting computed inputs produces a hold. The owner-ratified SM-POLICY-001 numeric cutoff
   is a policy choice independent of the feed's regime label. The public
   feed does not timestamp its macro score, so its age is unknown.
2. For an eligible score, the agent looks for the lowest nonnegative
   numeric USDC price with a resource and an explicit live flag. A directory
   probe cannot guarantee that a provider will execute a request. Equal-price
   candidates use lexicographic resource order within the available candidate
   set; a capped ranking cannot prove global tie determinism.
3. [Roundhouse](https://roundhouseai.io/docs/api/openapi.json) caps a
   directory page at 200 offers. If more exist, the agent checks a
   [live-only ranking](https://roundhouseai.io/docs/guides/price-and-pick-a-service)
   ordered by price. Catalog timestamps, filters and counts must agree.
   An incomplete page, stale catalog, failed lookup or conflicting lower
   price produces a hold. Catalog reads older than one hour are rejected.
4. The agent fetches fresh prices on each eligible poll. For a spread
   still below 10×, the newest matching alert marks repricing once if it
   is unsuppressed and no more than an hour old. Deduplication lasts for
   the CLI process or the current Worker isolate.

The Worker feed's `cheapestPriced` includes inactive listings. A route's
`price` is a directory-live listing in USDC. `observedSpotToLive` divides
the feed's observed spot by that live price. The two observations can
have different timestamps. Missing spot or a zero divisor yields null.

For example, in a December 12, 2026 capture at 11:56 UTC, the LLM directory
returned 200 of 742 offers. The live-only ranking excluded 62 inactive
offers. An inactive listing cost 0.00006 USDC and the lowest live listing
was 0.00041 USDC. The observed spot of 0.002291859 USDC was 5.59× that
live price. This comparison does not establish a trading profit.

## HTTP interface

| Request | Response |
| --- | --- |
| `GET /` | Interactive dashboard |
| `GET /api/decision?capability=wallet-risk` | Route or hold, reason or evidence, and UTC check time |
| `GET /health` | Worker availability only |

The API defaults to `llm-completion`. It also supports `wallet-risk`,
`transcription`, `sec-filings`, `company-enrich`, `web-scrape`, `web-search`
and `crypto-spot-price`. Only GET and HEAD are accepted. The Worker runs
on demand and reuses completed decisions for up to 60 seconds within an
isolate. It has no database, credentials or scheduled background jobs.

## Reconciliation and provenance

SM-POLICY-001 ratifies this standalone engine as the authoritative read-only
recommendation implementation. The separate Python observer evaluates macro
eligibility only. The original standalone monitor blob was present at
December 12 commit `9cf0b18cee65940da2b71fa45087a0f3956b5464`; the original
Python entry was committed December 24 as
`c249aa92458753d0d613534f3b762f9d236537bd`. Corrective changes are subsequent
revisions, not claims of functionality in the original Python submission.

## Build and credits

The [Worker](worker/app.mjs) serves the [dashboard](worker/page.mjs)
and wraps the [decision engine](agent/monitor.mjs). To test packaging
with Wrangler 4, run `wrangler deploy --dry-run`. Use a unique Worker
name in `wrangler.toml` before deploying your own instance.

The hosted demo uses a [Cloudflare service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/http/)
to read the public feed. The code builds a fresh GET request for the fixed
`/situation` path and forwards no visitor headers. When deploying in another
account, remove the `[[services]]` block to use the public HTTPS endpoint.

The public situation feed is an external dependency. Its underlying
Worker infrastructure, D1 storage, spread collection and settlement
tracking predate December 2026. Project records date CoinMarketCap
integration, headwind scoring, the unified response and compression
alerts to December 1–9. The consumer, tests and standalone dashboard
were built December 11–12 for the Zyrelyx project.

Data and infrastructure credits include Cloudflare Workers, Roundhouse,
CoinMarketCap, Alternative.me and OKX/Rubik.
