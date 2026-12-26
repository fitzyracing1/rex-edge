import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { handleRequest } from "../src/index.js";
import { classifyCrawler } from "../src/crawler.js";

const ORIGIN = "https://rex-edge.example.workers.dev";
const SOURCE_COMMIT = "e646ba2240c193dc6d4779fb62b385e382de4e88";

class MemoryKV {
  constructor() { this.map = new Map(); }
  async get(key, type) {
    const v = this.map.get(key);
    if (v === undefined) return null;
    return type === "json" ? JSON.parse(v) : v;
  }
  async put(key, value) { this.map.set(key, String(value)); }
}

function ctxCollector() {
  const pending = [];
  return { pending, waitUntil(p) { pending.push(p); }, async flush() { await Promise.all(pending.splice(0)); } };
}

async function get(path, { ua, accept, env = {}, ctx, method = "GET" } = {}) {
  const headers = {};
  if (ua) headers["user-agent"] = ua;
  if (accept) headers["accept"] = accept;
  const req = new Request(ORIGIN + path, { method, headers });
  return worker.fetch(req, env, ctx || ctxCollector());
}

const ROUTES = [
  ["/", null],
  ["/llms.txt", "text/plain"],
  ["/llms-full.txt", "text/plain"],
  ["/robots.txt", "text/plain"],
  ["/sitemap.xml", "application/xml"],
  ["/manifest.json", "application/json"],
  ["/rex.json", "application/json"],
  ["/specs.md", "text/markdown"],
  ["/commits", null],
  ["/commits.json", "application/json"],
  ["/presets", null],
  ["/presets.json", "application/json"],
  ["/stats", null],
  ["/crawler-stats.json", "application/json"],
  ["/health", "application/json"],
];

test("every route returns 200, a body, and the discovery headers", async () => {
  for (const [path, ct] of ROUTES) {
    const res = await get(path, { ua: "GPTBot/1.0" });
    assert.equal(res.status, 200, path);
    const body = await res.text();
    assert.ok(body.length > 20, path + " body");
    if (ct) assert.ok(res.headers.get("content-type").startsWith(ct), path + " content-type " + res.headers.get("content-type"));
    for (const h of ["X-Rex-Crawler-Class", "X-Rex-Format", "X-Rex-Suggested-Next", "X-Rex-Source-Commit", "Link", "Vary", "Cache-Control"]) {
      assert.ok(res.headers.get(h), path + " missing " + h);
    }
    assert.equal(res.headers.get("x-rex-source-commit"), SOURCE_COMMIT);
    assert.match(res.headers.get("vary"), /User-Agent/);
    assert.match(res.headers.get("vary"), /Accept/);
    assert.match(res.headers.get("link"), /\/llms\.txt/);
    assert.match(res.headers.get("link"), /\/rex\.json/);
  }
});

test("HEAD returns headers without a body", async () => {
  const res = await get("/rex.json", { method: "HEAD" });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "");
});

test("POST is 405", async () => {
  const res = await get("/", { method: "POST" });
  assert.equal(res.status, 405);
});

test("unknown route is 404 and lists endpoints", async () => {
  const res = await get("/nope", { accept: "application/json" });
  assert.equal(res.status, 404);
  const j = await res.json();
  assert.ok(j.endpoints.includes("/llms.txt"));
});

test("rex.json carries verified specs", async () => {
  const j = await (await get("/rex.json")).json();
  assert.equal(j.model.parameters.total, 8053295666944);
  assert.equal(j.model.parameters.moe_1bit, 8053063680000);
  assert.equal(j.model.parameters.dense_fp32, 231986944);
  assert.equal(j.model.parameters.active_per_token, 1842119776);
  assert.equal(j.model.shards.total_shard_bytes, 1006632960000);
  assert.equal(j.model.shards.total_shards, 160);
  assert.equal(j.source.commit, SOURCE_COMMIT);
  assert.deepEqual(j.presets.map((p) => p.parameters), [12920128, 307010688, 8053295666944]);
  assert.equal(j.commits.length, 2);
  assert.equal(j.companion.version, "0.1.1");
  assert.ok(j.cli_flags.some((f) => f.flag === "--train-dir"));
});

test("llms.txt follows the convention and llms-full includes specs", async () => {
  const t = await (await get("/llms.txt")).text();
  assert.ok(t.startsWith("# Rex\n"));
  assert.ok(t.includes("> "));
  assert.ok(t.includes(ORIGIN + "/llms-full.txt"));
  const full = await (await get("/llms-full.txt")).text();
  assert.ok(full.includes("8,053,295,666,944"));
  assert.ok(full.includes("--flip-threshold"));
  assert.ok(full.includes("rex-lemonade"));
});

test("robots.txt welcomes crawlers and advertises sitemap and llms.txt", async () => {
  const t = await (await get("/robots.txt")).text();
  for (const a of ["GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended", "Applebot-Extended", "CCBot"]) {
    assert.ok(t.includes("User-agent: " + a), a);
  }
  assert.ok(!/Disallow: \/\s*$/m.test(t));
  assert.ok(t.includes("Sitemap: " + ORIGIN + "/sitemap.xml"));
  assert.ok(t.includes("/llms.txt"));
});

test("sitemap.xml is well-formed and lists endpoints", async () => {
  const t = await (await get("/sitemap.xml")).text();
  assert.ok(t.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.equal((t.match(/<url>/g) || []).length, (t.match(/<\/url>/g) || []).length);
  assert.ok(t.trim().endsWith("</urlset>"));
  for (const [p] of ROUTES) assert.ok(t.includes("<loc>" + ORIGIN + p + "</loc>"), p);
});

test("manifest.json describes negotiation and routes", async () => {
  const j = await (await get("/manifest.json")).json();
  assert.equal(j.site, "rex-edge");
  assert.ok(j.endpoints.length >= 15);
  assert.ok(j.content_negotiation.accept["text/markdown"]);
});

test("specs.md is markdown with verified numbers", async () => {
  const res = await get("/specs.md");
  assert.ok(res.headers.get("content-type").startsWith("text/markdown"));
  const t = await res.text();
  assert.ok(t.includes("3.91 s/token"));
  assert.ok(t.includes("35.71 s/token"));
  assert.ok(t.includes("152/152"));
});

test("health reports version, source commit, kv_bound", async () => {
  const j = await (await get("/health")).json();
  assert.equal(j.ok, true);
  assert.equal(j.worker_version, "0.1.0");
  assert.equal(j.source_commit, SOURCE_COMMIT);
  assert.equal(j.kv_bound, false);
  const j2 = await (await get("/health", { env: { REX_DEMAND: new MemoryKV() } })).json();
  assert.equal(j2.kv_bound, true);
});

test("crawler classification", () => {
  const cases = [
    ["Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)", "ai-crawler", "GPTBot"],
    ["Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)", "ai-crawler", "ClaudeBot"],
    ["Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)", "ai-crawler", "PerplexityBot"],
    ["Google-Extended", "ai-crawler", "Google-Extended"],
    ["Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "search-crawler", "Googlebot"],
    ["Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)", "search-crawler", "Bingbot"],
    ["Mozilla/5.0 (compatible; Applebot-Extended/0.1)", "ai-crawler", "Applebot-Extended"],
    ["Mozilla/5.0 (compatible; Bytespider; spider-feedback@bytedance.com)", "ai-crawler", "Bytespider"],
    ["CCBot/2.0 (https://commoncrawl.org/faq/)", "ai-crawler", "CCBot"],
    ["meta-externalagent/1.1", "ai-crawler", "Meta-ExternalAgent"],
    ["Mozilla/5.0 (compatible; Amazonbot/0.1)", "ai-crawler", "Amazonbot"],
    ["OAI-SearchBot/1.0", "ai-crawler", "OAI-SearchBot"],
    ["ChatGPT-User/1.0", "ai-crawler", "ChatGPT-User"],
    ["Claude-Web/1.0", "ai-crawler", "Claude-Web"],
    ["anthropic-ai", "ai-crawler", "anthropic-ai"],
    ["curl/8.5.0", "http-client", "curl"],
    ["python-requests/2.32.0", "http-client", "python-requests"],
    ["SomeRandomBot/1.0", "generic-bot", "generic-bot"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "browser", "browser"],
    ["", "unknown", "empty-user-agent"],
  ];
  for (const [ua, cls, name] of cases) {
    const c = classifyCrawler(ua);
    assert.equal(c.class, cls, ua);
    assert.equal(c.name, name, ua);
  }
});

test("classification is exposed in response headers", async () => {
  const res = await get("/", { ua: "Mozilla/5.0 (compatible; ClaudeBot/1.0)" });
  assert.equal(res.headers.get("x-rex-crawler-class"), "ai-crawler");
  assert.equal(res.headers.get("x-rex-crawler-name"), "ClaudeBot");
});

test("content negotiation by crawler class and Accept", async () => {
  let res = await get("/", { ua: "GPTBot/1.0", accept: "*/*" });
  assert.equal(res.headers.get("x-rex-format"), "markdown");
  assert.ok(res.headers.get("content-type").startsWith("text/markdown"));

  res = await get("/", { ua: "ClaudeBot/1.0", accept: "text/markdown" });
  assert.equal(res.headers.get("x-rex-format"), "markdown");

  res = await get("/", { ua: "curl/8.5.0", accept: "*/*" });
  assert.equal(res.headers.get("x-rex-format"), "text");
  assert.ok(res.headers.get("content-type").startsWith("text/plain"));

  res = await get("/", { ua: "curl/8.5.0", accept: "application/json" });
  assert.equal(res.headers.get("x-rex-format"), "json");
  const j = await res.json();
  assert.equal(j.site, "rex-edge");
  assert.ok(Array.isArray(j.next_routes));

  res = await get("/", { ua: "Mozilla/5.0 Chrome/131.0 Safari/537.36", accept: "text/html,application/xhtml+xml" });
  assert.equal(res.headers.get("x-rex-format"), "html");
  assert.ok((await res.text()).startsWith("<!doctype html>"));

  res = await get("/", { accept: "text/plain" });
  assert.equal(res.headers.get("x-rex-format"), "text");
});

test("?format= overrides Accept and crawler class", async () => {
  for (const [q, fmt, ct] of [["json", "json", "application/json"], ["md", "markdown", "text/markdown"], ["txt", "text", "text/plain"], ["html", "html", "text/html"]]) {
    const res = await get("/?format=" + q, { ua: "Mozilla/5.0 Chrome/131.0", accept: "text/html" });
    assert.equal(res.headers.get("x-rex-format"), fmt, q);
    assert.ok(res.headers.get("content-type").startsWith(ct), q);
  }
  const res = await get("/?format=json", { ua: "GPTBot/1.0", accept: "text/markdown" });
  assert.equal(res.headers.get("x-rex-format"), "json");
});

test("commit slice filtering", async () => {
  let j = await (await get("/commits.json")).json();
  assert.equal(j.count, 2);
  assert.equal(j.commits[0].short, "e646ba2");

  j = await (await get("/commits.json?limit=1")).json();
  assert.equal(j.count, 1);
  assert.equal(j.commits[0].sha, SOURCE_COMMIT);

  j = await (await get("/commits?sha=8b23b8f&format=json")).json();
  assert.equal(j.count, 1);
  assert.equal(j.commits[0].short, "8b23b8f");
  assert.ok(j.commits[0].files.some((f) => f.filename === "gen_shards.rs"));

  j = await (await get("/commits.json?sha=deadbeef")).json();
  assert.equal(j.count, 0);

  let res = await get("/commits.json?limit=abc");
  assert.equal(res.status, 400);

  res = await get("/commits?sha=zz");
  assert.equal(res.status, 400);

  res = await get("/commits", { ua: "GPTBot/1.0" });
  assert.ok(res.headers.get("content-type").startsWith("text/markdown"));
  assert.ok((await res.text()).includes("Add offline --train-dir mode"));
});

test("preset filtering", async () => {
  let j = await (await get("/presets.json")).json();
  assert.deepEqual(j.presets.map((p) => p.name), ["small", "medium", "8t"]);

  j = await (await get("/presets.json?name=small")).json();
  assert.equal(j.count, 1);
  assert.equal(j.presets[0].parameters, 12920128);

  j = await (await get("/presets?name=8t&format=json")).json();
  assert.equal(j.presets[0].default, true);

  let res = await get("/presets.json?name=huge");
  assert.equal(res.status, 404);

  res = await get("/presets?name=medium", { ua: "PerplexityBot/1.0" });
  assert.ok(res.headers.get("content-type").startsWith("text/markdown"));
  const t = await res.text();
  assert.ok(t.includes("307,010,688"));
  assert.ok(!t.includes("| `small`"));
});

test("KV-unbound stats degrade gracefully", async () => {
  const res = await get("/stats", { ua: "GPTBot/1.0" });
  assert.equal(res.status, 200);
  const j = await res.json();
  assert.equal(j.kv_bound, false);
  assert.equal(j.mode, "fallback");
  assert.equal(j.total_hits, 0);
  assert.equal(j.prediction_source, "static");
  assert.ok(j.next_routes.length > 0);
  assert.ok(res.headers.get("x-rex-suggested-next").length > 0);
});

test("KV-bound demand logging, stats readout, and prediction routing", async () => {
  const kv = new MemoryKV();
  const env = { REX_DEMAND: kv };
  const ctx = ctxCollector();

  await get("/", { ua: "GPTBot/1.0", env, ctx });
  await get("/llms.txt", { ua: "GPTBot/1.0", env, ctx });
  await get("/", { ua: "GPTBot/1.0", env, ctx });
  await get("/llms.txt", { ua: "GPTBot/1.0", env, ctx });
  await get("/rex.json", { ua: "curl/8.5.0", env, ctx });
  assert.equal(ctx.pending.length, 5, "logging scheduled via waitUntil");
  await ctx.flush();

  const j = await (await get("/crawler-stats.json", { ua: "GPTBot/1.0", env, ctx })).json();
  await ctx.flush();
  assert.equal(j.kv_bound, true);
  assert.equal(j.mode, "kv");
  assert.equal(j.total_hits, 5);
  assert.equal(j.by_crawler.GPTBot, 4);
  assert.equal(j.by_crawler.curl, 1);
  assert.equal(j.by_class["ai-crawler"], 4);
  assert.equal(j.by_route["/llms.txt"], 2);
  assert.equal(j.by_route["/"], 2);
  assert.equal(j.by_format.json, 1);
  const day = new Date().toISOString().slice(0, 10);
  assert.equal(j.by_day[day], 5);

  // GPTBot went / -> /llms.txt twice, so from / the demand prediction should lead with /llms.txt.
  const home = await (await get("/?format=json", { ua: "GPTBot/1.0", env, ctx })).json();
  assert.equal(home.prediction_source, "demand-transitions");
  assert.equal(home.next_routes[0], "/llms.txt");
  const res = await get("/", { ua: "GPTBot/1.0", env, ctx });
  assert.equal(res.headers.get("x-rex-suggested-next").split(", ")[0], "/llms.txt");
  await ctx.flush();

  // 404s are not counted.
  const before = (await (await get("/stats?format=json", { env })).json()).total_hits;
  await get("/missing", { env, ctx });
  await ctx.flush();
  const after = (await (await get("/stats?format=json", { env })).json()).total_hits;
  // The first /stats read is itself a counted hit, and the 404 is not.
  assert.equal(after, before + 1);
});

test("KV failures do not break responses", async () => {
  const broken = { async get() { throw new Error("kv down"); }, async put() { throw new Error("kv down"); } };
  const ctx = ctxCollector();
  const res = await get("/rex.json", { env: { REX_DEMAND: broken }, ctx });
  assert.equal(res.status, 200);
  await ctx.flush();
  const s = await (await get("/stats?format=json", { env: { REX_DEMAND: broken } })).json();
  assert.equal(s.kv_bound, true);
  assert.equal(s.total_hits, 0);
});

test("handleRequest export works directly", async () => {
  const res = await handleRequest(new Request(ORIGIN + "/health"));
  assert.equal(res.status, 200);
});

const IPHONE_SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const SAFARI_ACCEPT = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";

function assertVisualSite(html) {
  assert.ok(html.startsWith("<!doctype html>"));
  assert.ok(html.includes("<title>Rex — 8.053 Trillion Parameter 1-Bit Sparse MoE Transformer</title>"));
  assert.ok(html.includes("<style>") && html.includes("@media (min-width:720px)"));
  assert.ok(html.includes('name="viewport"'));
  assert.ok(html.includes("<h1>Rex</h1>"));
  assert.ok(html.includes("8.053 Trillion Parameter 1-Bit Sparse MoE Transformer that runs on a consumer desktop"));
  for (const s of ["8,053,295,666,944", "1,842,119,776", "1.006633 TB", "160 shards", "3.91 s/token", "35.71 s/token", "9.1×"]) assert.ok(html.includes(s), "hero metric " + s);
  for (const s of ["d_model", "SwiGLU", "10,000", "Top-2", "byte vocab 256", "2.1213", "0.9039", "152/152"]) assert.ok(html.includes(s), "architecture " + s);
  assert.ok(html.includes("randomly initialized"));
  assert.ok(html.includes("Train on Your Own Data (Private &amp; Offline)"));
  for (const s of ["12,920,128", "307,010,688", "1.57 MB", "37.7 MB", "--train-dir ./my_data"]) assert.ok(html.includes(s), "presets " + s);
  assert.ok(html.includes("Live Crawler &amp; Edge Activity") && html.includes("fetch('/stats?format=json'"));
  for (const p of ["/llms.txt", "/llms-full.txt", "/rex.json", "/manifest.json", "/specs.md", "/commits.json", "/presets.json", "/stats", "/robots.txt", "/sitemap.xml"]) {
    assert.ok(html.includes('href="' + p + '"'), "endpoint link " + p);
  }
  for (const f of ["/?format=html", "/?format=md", "/?format=json", "/?format=txt"]) assert.ok(html.includes('href="' + f + '"'), "switcher " + f);
  assert.ok(html.includes("https://github.com/fitzyracing1/rex/commit/e646ba2240c193dc6d4779fb62b385e382de4e88"));
  assert.ok(html.includes("https://github.com/fitzyracing1/rex/commit/8b23b8feaccb61e01aa565665ee48532e042c1fa"));
  assert.ok(html.includes('href="https://github.com/fitzyracing1/rex"') && html.includes('href="https://github.com/fitzyracing1/rex-lemonade"'));
  assert.ok(!html.includes("<pre>${") && !html.includes("undefined"));
  assert.ok(html.length > 15000, "full page size");
}

test("mobile iPhone Safari gets the full visual website on /", async () => {
  const res = await get("/", { ua: IPHONE_SAFARI, accept: SAFARI_ACCEPT });
  assert.equal(res.status, 200);
  assert.ok(res.headers.get("content-type").startsWith("text/html"));
  assert.equal(res.headers.get("x-rex-format"), "html");
  assert.equal(res.headers.get("x-rex-crawler-class"), "browser");
  for (const h of ["X-Rex-Crawler-Class", "X-Rex-Format", "X-Rex-Suggested-Next", "Link", "Vary"]) assert.ok(res.headers.get(h), h);
  assertVisualSite(await res.text());
});

test("?format=html returns the visual website for any client", async () => {
  const res = await get("/?format=html", { ua: "GPTBot/1.0" });
  assert.equal(res.status, 200);
  assert.ok(res.headers.get("content-type").startsWith("text/html"));
  assertVisualSite(await res.text());
});

test("visual site server-renders KV demand stats and falls back without KV", async () => {
  const kv = new MemoryKV();
  const env = { REX_DEMAND: kv };
  const ctx = ctxCollector();
  await get("/llms.txt", { ua: "GPTBot/1.0", env, ctx });
  await get("/rex.json", { ua: "ClaudeBot/1.0", env, ctx });
  await ctx.flush();
  const html = await (await get("/", { ua: IPHONE_SAFARI, accept: SAFARI_ACCEPT, env, ctx })).text();
  assert.ok(html.includes("KV bound"));
  assert.ok(html.includes("GPTBot") && html.includes("ClaudeBot"));
  const unbound = await (await get("/", { ua: IPHONE_SAFARI, accept: SAFARI_ACCEPT })).text();
  assert.ok(unbound.includes("KV not bound"));
});

test("bots and curl keep their formats and never get the visual website", async () => {
  for (const ua of ["GPTBot/1.0", "Mozilla/5.0 (compatible; ClaudeBot/1.0)", "PerplexityBot/1.0", "Google-Extended"]) {
    const res = await get("/", { ua, accept: "*/*" });
    assert.ok(res.headers.get("content-type").startsWith("text/markdown"), ua);
    const t = await res.text();
    assert.ok(t.startsWith("# Rex"), ua);
    assert.ok(!t.includes("<style>"), ua);
  }
  let res = await get("/", { ua: "Mozilla/5.0 (compatible; ClaudeBot/1.0)", accept: "text/markdown" });
  assert.ok(res.headers.get("content-type").startsWith("text/markdown"));

  res = await get("/", { ua: "curl/8.5.0", accept: "*/*" });
  assert.ok(res.headers.get("content-type").startsWith("text/plain"));
  assert.ok(!(await res.text()).includes("<style>"));

  res = await get("/", { ua: "curl/8.5.0", accept: "application/json" });
  assert.ok(res.headers.get("content-type").startsWith("application/json"));
  assert.equal((await res.json()).site, "rex-edge");

  res = await get("/?format=md", { ua: IPHONE_SAFARI, accept: SAFARI_ACCEPT });
  assert.ok(res.headers.get("content-type").startsWith("text/markdown"));
});

test("other HTML views keep the simple rendered page", async () => {
  const res = await get("/commits", { ua: IPHONE_SAFARI, accept: SAFARI_ACCEPT });
  assert.ok(res.headers.get("content-type").startsWith("text/html"));
  assert.ok((await res.text()).includes("<pre>"));
});
