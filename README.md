# rex-edge

Bot- and crawler-first Cloudflare Workers site for [fitzyracing1/rex](https://github.com/fitzyracing1/rex), Joshua Almeida's 8.053-trillion-parameter 1-bit memory-mapped sparse Mixture-of-Experts Transformer. It serves verified public knowledge about Rex as structured JSON, Markdown, and plain text, classifies each incoming crawler, negotiates the response format, and optionally logs aggregate crawler demand in Workers KV.

All specs, numbers, commands, and commits served here were copied from [fitzyracing1/rex](https://github.com/fitzyracing1/rex) at `main` commit `e646ba2240c193dc6d4779fb62b385e382de4e88` and from the companion server [fitzyracing1/rex-lemonade](https://github.com/fitzyracing1/rex-lemonade) (v0.1.1, commit `7c1e762299ae6f5bdbeba9d25441a2ae23026406`).

Rex is a capacity and systems demo: its 1-bit expert weights are randomly initialized and were never trained on a corpus, so generated text is random bytes. The site repeats that caveat wherever it describes the model.

## Routes

| Route | Format | Description |
|---|---|---|
| `/` | negotiated | Dynamic crawler-negotiated entry point (`?format=json\|md\|txt\|html`) |
| `/llms.txt` | text/plain | Concise LLM-ready index following the llms.txt convention |
| `/llms-full.txt` | text/plain | Full knowledge dump: specs, architecture, benchmarks, presets, CLI flags, quickstart, rex-lemonade |
| `/robots.txt` | text/plain | Welcomes search and AI crawlers; advertises `Sitemap:` and `/llms.txt` |
| `/sitemap.xml` | application/xml | Sitemap of all public endpoints |
| `/manifest.json` | application/json | Site, endpoint, content-negotiation, and crawler-routing manifest |
| `/rex.json` | application/json | Full verified JSON specification of fitzyracing1/rex |
| `/specs.md` | text/markdown | Verified Markdown specification and quickstart (`?format=json` returns the same data as JSON) |
| `/commits`, `/commits.json` | negotiated / JSON | Verified commit slices from fitzyracing1/rex; `?limit=N` and `?sha=PREFIX` |
| `/presets`, `/presets.json` | negotiated / JSON | `small`, `medium`, and `8t` presets and offline training options; `?name=small\|medium\|8t` |
| `/stats`, `/crawler-stats.json` | JSON by default / JSON | Aggregate crawler demand stats and predicted next routes; reports `kv_bound` |
| `/health` | application/json | `ok`, worker version, source repo commit SHA, `kv_bound` |

Unknown paths return 404 with the list of endpoints. Only `GET` and `HEAD` are served; other methods return 405.

## Crawler classification

`src/crawler.js` inspects the `User-Agent` and assigns a class and a name:

| Class | Recognized User-Agent tokens |
|---|---|
| `ai-crawler` | GPTBot, OAI-SearchBot, ChatGPT-User, ClaudeBot, Claude-Web, anthropic-ai, PerplexityBot, Google-Extended, Applebot-Extended, Bytespider, CCBot, Meta-ExternalAgent, Amazonbot, Grok, xAI |
| `search-crawler` | Googlebot, Bingbot, Applebot, DuckDuckBot, YandexBot |
| `http-client` | curl, wget, python-requests, node-fetch/undici, go-http-client, other HTTP libraries |
| `generic-bot` | other User-Agents containing bot, crawler, spider, or similar |
| `browser` | ordinary browser User-Agents |
| `unknown` | empty or unrecognized User-Agents |

## Content negotiation

On negotiated routes (`/`, `/commits`, `/presets`, `/stats`), the format is chosen in this order:

1. `?format=json|md|markdown|txt|text|html` overrides everything.
2. `Accept: text/markdown` gives Markdown; `Accept: application/json` gives JSON; `Accept: text/html` gives a minimal HTML page; `Accept: text/plain` gives plain text.
3. Otherwise the crawler class decides: AI crawlers and generic bots get Markdown, curl and other HTTP clients get plain text, and browsers and search crawlers get minimal HTML with discovery `<link>` tags.
- Browsers that receive HTML on `/` get a full responsive visual website (hero, verified metrics, architecture and benchmarks, offline training presets, live crawler activity from KV, endpoint directory, and verified commits). Other routes requested as HTML keep a simple rendered page.

Routes ending in `.json`, `.md`, `.txt`, or `.xml` always return their fixed format. `/stats` defaults to JSON unless another format is requested.

## Response headers

Every response includes:

- `X-Rex-Crawler-Class` and `X-Rex-Crawler-Name`
- `X-Rex-Format`
- `X-Rex-Suggested-Next` (and `X-Rex-Next-Routes`): predicted next routes
- `X-Rex-Source-Commit`: the fitzyracing1/rex commit the knowledge was taken from
- `Link` pointing to `/llms.txt`, `/rex.json`, and `/manifest.json`
- `Vary: User-Agent, Accept`
- `Cache-Control` (`no-store` for `/stats` and `/health`)

## Demand logging and prediction (optional KV)

If a Workers KV namespace is bound as `REX_DEMAND`, each successful `GET` of a known route records aggregate counts by crawler class, crawler name, route, format, and UTC day, plus per-class route transitions (which route that crawler class requested after the previous one). Writes run in `ctx.waitUntil(...)` so they do not delay the response. Only aggregate counters are stored; no IP addresses or full request logs are kept.

Predicted next routes (`next_routes` in JSON bodies and `X-Rex-Suggested-Next`) use the observed transitions for the requesting crawler class when available (`prediction_source: "demand-transitions"`), and otherwise a static route graph (`prediction_source: "static"`).

When `REX_DEMAND` is not bound, nothing is logged, every route still works, and `/stats` reports `kv_bound: false` and `mode: "fallback"`. KV errors are caught and never fail a response.

KV is eventually consistent, and concurrent writes to the single aggregate key can race, so counts are approximate under heavy simultaneous traffic.

## Local development and tests

Requires Node.js 20 or newer. There are no runtime or test dependencies.

~~~bash
npm test          # node --test, unit + Worker fetch tests with an in-memory mock KV
npx wrangler dev  # optional local Worker server
~~~

## Deploy to Cloudflare Workers

~~~bash
npx wrangler kv namespace create REX_DEMAND   # already created: id 67451fc0d5be4ddea3362d9be1e005e2
# the id is already in wrangler.toml under [[kv_namespaces]]
npx wrangler deploy
~~~

The Worker can also be uploaded with the Cloudflare API as a multi-module ES module Worker (`main_module: "index.js"` plus `knowledge.js`, `crawler.js`, and `demand.js`), with a `kv_namespace` binding named `REX_DEMAND`.

## Layout

~~~
src/index.js      Worker fetch handler and routes
src/knowledge.js  verified Rex and rex-lemonade knowledge and renderers
src/crawler.js    crawler classification, content negotiation, static next-route graph
src/demand.js     optional KV demand logging and demand-informed prediction
src/site.js       visual HTML website served to browsers on /
test/             node --test suite
wrangler.toml     Worker configuration
~~~

## License

MIT (c) 2026 Joshua Almeida
