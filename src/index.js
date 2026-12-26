import {
  SOURCE, COMPANION, MODEL, PRESETS, TRAINING, COMMITS, COMPANION_COMMITS, ROUTES,
  WORKER_NAME, WORKER_VERSION, rexSpec, specsMarkdown, llmsTxt, llmsFullTxt, robotsTxt,
  sitemapXml, htmlPage, markdownToText,
} from "./knowledge.js";
import { classifyCrawler, negotiateFormat, normalizeFormat, staticNext } from "./crawler.js";
import { kvBound, recordHit, statsPayload, predictNext, readDemand } from "./demand.js";
import { renderSite } from "./site.js";

const CONTENT_TYPES = {
  json: "application/json; charset=utf-8",
  markdown: "text/markdown; charset=utf-8",
  text: "text/plain; charset=utf-8",
  html: "text/html; charset=utf-8",
  xml: "application/xml; charset=utf-8",
};

const ALIASES = {
  "/index.html": "/",
  "/commits.json": "/commits",
  "/presets.json": "/presets",
  "/crawler-stats.json": "/stats",
  "/stats.json": "/stats",
};

function normalizePath(pathname) {
  let p = pathname.replace(/\/{2,}/g, "/");
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  return p;
}

function jsonBody(obj) {
  return JSON.stringify(obj, null, 2) + "\n";
}

function baseHeaders(crawler, format, suggested, cacheControl) {
  return {
    "Content-Type": CONTENT_TYPES[format] || CONTENT_TYPES.text,
    "X-Rex-Crawler-Class": crawler.class,
    "X-Rex-Crawler-Name": crawler.name,
    "X-Rex-Format": format,
    "X-Rex-Suggested-Next": suggested.join(", "),
    "X-Rex-Source-Commit": SOURCE.commit,
    "X-Rex-Worker-Version": WORKER_VERSION,
    Link: '</llms.txt>; rel="describedby"; type="text/plain", </rex.json>; rel="alternate"; type="application/json", </manifest.json>; rel="service-desc"; type="application/json"',
    Vary: "User-Agent, Accept",
    "Cache-Control": cacheControl,
    "Access-Control-Allow-Origin": "*",
    "X-Content-Type-Options": "nosniff",
  };
}

function render(format, { json, markdown, origin, title }) {
  if (format === "json") return jsonBody(json);
  if (format === "html") return htmlPage(title, markdown, origin);
  if (format === "text") return markdownToText(markdown);
  return markdown;
}

function filterCommits(url) {
  let list = COMMITS;
  const sha = (url.searchParams.get("sha") || "").trim().toLowerCase();
  let error = null;
  if (sha) {
    if (!/^[0-9a-f]{4,40}$/.test(sha)) error = "sha must be 4-40 hex characters";
    else list = list.filter((c) => c.sha.startsWith(sha));
  }
  const limitRaw = url.searchParams.get("limit");
  let limit = null;
  if (limitRaw !== null) {
    limit = Number.parseInt(limitRaw, 10);
    if (!Number.isFinite(limit) || limit < 0 || String(limit) !== limitRaw.trim()) error = error || "limit must be a non-negative integer";
    else list = list.slice(0, limit);
  }
  return { list, sha: sha || null, limit, error };
}

function filterPresets(url) {
  const name = (url.searchParams.get("name") || "").trim().toLowerCase();
  if (!name) return { list: PRESETS, name: null, error: null };
  const list = PRESETS.filter((p) => p.name === name);
  return { list, name, error: list.length ? null : "unknown preset; use small, medium, or 8t" };
}

function commitsMarkdown(f) {
  const lines = [`# Rex commits (${SOURCE.repo}, main)`, ""];
  if (f.error) lines.push(`Error: ${f.error}`, "");
  if (!f.list.length && !f.error) lines.push("No commits match the filter.", "");
  for (const c of f.list) {
    lines.push(`## \`${c.short}\` — ${c.message}`, "", `- SHA: \`${c.sha}\``, `- Date: ${c.date}`, `- URL: ${c.url}`, "- Files:");
    for (const file of c.files) lines.push(`  - \`${file.filename}\` (${file.status}, +${file.additions} / -${file.deletions})`);
    lines.push("");
  }
  return lines.join("\n");
}

function presetsMarkdown(f) {
  const lines = ["# Rex presets", ""];
  if (f.error) lines.push(`Error: ${f.error}`, "");
  lines.push("| Preset | Architecture | Parameters | Shard storage | Notes |", "|---|---|---|---|---|");
  for (const p of f.list) {
    lines.push(`| \`${p.name}\`${p.default ? " (default)" : ""} | ${p.architecture_text} | ${p.parameters_text} | ${p.shards} shards, ${p.shard_storage} | ${p.notes} |`);
  }
  lines.push("", "## Offline training", "", TRAINING.offline, "", "```bash", ...TRAINING.commands, "```", "");
  lines.push("Training options:", "");
  for (const [k, v] of Object.entries(TRAINING.options)) lines.push(`- \`${k}\`: ${v}`);
  lines.push("", `Checkpoint folder: ${TRAINING.checkpoint_files.map((x) => "\`" + x + "\`").join(", ")}.`, "");
  return lines.join("\n");
}

function statsMarkdown(s) {
  const table = (title, obj) => {
    const rows = Object.entries(obj).sort((a, b) => b[1] - a[1]);
    return [`## ${title}`, "", ...(rows.length ? rows.map(([k, v]) => `- ${k}: ${v}`) : ["- (none)"]), ""];
  };
  return [
    "# Rex crawler demand stats",
    "",
    `- kv_bound: ${s.kv_bound}`,
    `- mode: ${s.mode}`,
    `- total_hits: ${s.total_hits}`,
    `- ${s.note}`,
    "",
    ...table("By crawler class", s.by_class),
    ...table("By crawler", s.by_crawler),
    ...table("By route", s.by_route),
    ...table("By format", s.by_format),
    ...table("By day (UTC)", s.by_day),
    "## Predicted next routes",
    "",
    `- crawler_class: ${s.crawler_class}`,
    `- prediction_source: ${s.prediction_source}`,
    ...s.next_routes.map((r) => `- ${r}`),
    "",
  ].join("\n");
}

function homeJson(origin, crawler, negotiation, prediction) {
  return {
    site: WORKER_NAME,
    worker_version: WORKER_VERSION,
    purpose: "Bot- and crawler-first structured public knowledge for fitzyracing1/rex",
    source: SOURCE,
    model: {
      name: MODEL.name,
      summary: MODEL.summary,
      caveat: MODEL.caveat,
      total_parameters: MODEL.parameters.total,
      active_parameters_per_token: MODEL.parameters.active_per_token,
      architecture: MODEL.architecture,
      shard_storage_bytes: MODEL.shards.total_shard_bytes,
    },
    presets: PRESETS.map((p) => ({ name: p.name, parameters: p.parameters, default: p.default })),
    companion: { repo: COMPANION.repo, url: COMPANION.url, version: COMPANION.version },
    endpoints: ROUTES.map((r) => ({ ...r, url: origin + r.path })),
    request: {
      crawler_class: crawler.class,
      crawler_name: crawler.name,
      format: negotiation.format,
      format_source: negotiation.source,
    },
    ...prediction,
  };
}

function homeMarkdown(origin, crawler, negotiation, prediction) {
  return `# Rex — bot- and crawler-first knowledge

> ${MODEL.summary}

${MODEL.caveat}

- Source: ${SOURCE.url} (main @ ${SOURCE.commit_short}, \`${SOURCE.commit}\`)
- Total parameters: ${MODEL.parameters.total_human}
- Active parameters per token: ${MODEL.parameters.active_per_token.toLocaleString("en-US")}
- Companion server: ${COMPANION.url} (${COMPANION.version})

## Endpoints

${ROUTES.map((r) => `- [${r.path}](${origin}${r.path}) — ${r.description}`).join("\n")}

## Content negotiation

- \`?format=json|md|txt|html\` overrides everything.
- \`Accept: application/json\` -> JSON, \`Accept: text/markdown\` -> Markdown, \`Accept: text/plain\` -> plain text, \`Accept: text/html\` -> HTML.
- Otherwise AI crawlers and generic bots get Markdown, curl/HTTP clients get plain text, and browsers and search crawlers get HTML.

## This request

- crawler: ${crawler.name} (${crawler.class})
- format: ${negotiation.format} (via ${negotiation.source})
- suggested next (${prediction.prediction_source}): ${prediction.next_routes.join(", ")}
`;
}

function manifest(origin) {
  return {
    site: WORKER_NAME,
    worker_version: WORKER_VERSION,
    origin,
    source: SOURCE,
    companion: { repo: COMPANION.repo, url: COMPANION.url, version: COMPANION.version, head_commit: COMPANION.head_commit },
    endpoints: ROUTES.map((r) => ({ ...r, url: origin + r.path })),
    content_negotiation: {
      query_override: "?format=json|md|markdown|txt|text|html",
      accept: {
        "application/json": "json",
        "text/markdown": "markdown",
        "text/plain": "text",
        "text/html": "html",
      },
      by_crawler_class: {
        "ai-crawler": "markdown",
        "generic-bot": "markdown",
        "http-client": "text",
        "search-crawler": "html",
        browser: "html",
        unknown: "markdown",
      },
      fixed_format_routes: "Routes whose path ends in .json, .md, .txt, or .xml always return that format.",
    },
    crawler_classification: {
      classes: ["ai-crawler", "search-crawler", "http-client", "generic-bot", "browser", "unknown"],
      recognized: [
        "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-Web", "anthropic-ai", "PerplexityBot",
        "Google-Extended", "Googlebot", "Bingbot", "Applebot-Extended", "Bytespider", "CCBot", "Meta-ExternalAgent",
        "Amazonbot", "Grok", "xAI", "curl", "wget", "python-requests", "node-fetch", "go-http-client",
      ],
      response_headers: ["X-Rex-Crawler-Class", "X-Rex-Crawler-Name", "X-Rex-Format", "X-Rex-Suggested-Next", "X-Rex-Source-Commit"],
    },
    demand_logging: {
      binding: "REX_DEMAND",
      aggregates: ["by_class", "by_crawler", "by_route", "by_format", "by_day"],
      stats_endpoints: [origin + "/stats", origin + "/crawler-stats.json"],
    },
    discovery: {
      llms_txt: origin + "/llms.txt",
      llms_full_txt: origin + "/llms-full.txt",
      robots_txt: origin + "/robots.txt",
      sitemap_xml: origin + "/sitemap.xml",
    },
  };
}

export async function handleRequest(request, env = {}, ctx = {}) {
  const url = new URL(request.url);
  const origin = url.origin;
  const crawler = classifyCrawler(request.headers.get("user-agent"));

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response(jsonBody({ error: "method not allowed", allow: ["GET", "HEAD"] }), {
      status: 405,
      headers: { ...baseHeaders(crawler, "json", ["/"], "no-store"), Allow: "GET, HEAD" },
    });
  }

  const rawPath = normalizePath(url.pathname);
  const path = ALIASES[rawPath] || rawPath;
  const known = ROUTES.some((r) => r.path === path);
  const negotiation = negotiateFormat(request, url, crawler);
  let format = negotiation.format;

  // Fixed-format routes.
  const fixed = {
    "/llms.txt": "text",
    "/llms-full.txt": "text",
    "/robots.txt": "text",
    "/sitemap.xml": "xml",
    "/manifest.json": "json",
    "/rex.json": "json",
    "/specs.md": "markdown",
    "/health": "json",
  };
  if (fixed[path]) format = fixed[path];
  if (rawPath.endsWith(".json")) format = "json";
  // /stats defaults to JSON unless the client asks for another format.
  if (path === "/stats" && rawPath === "/stats" && !url.searchParams.get("format")) {
    const accept = (request.headers.get("accept") || "").toLowerCase();
    if (!accept.includes("text/markdown") && !accept.includes("text/html") && accept.trim() !== "text/plain") format = "json";
  }
  if (path === "/specs.md" && normalizeFormat(url.searchParams.get("format")) === "json") format = "json";

  const day = new Date().toISOString().slice(0, 10);
  const bound = kvBound(env);
  const state = bound && known ? await readDemand(env) : null;
  const prediction = predictNext(state, crawler.class, path, staticNext(path));
  const suggested = prediction.next_routes;
  const dynamic = path === "/" || path === "/commits" || path === "/presets" || path === "/stats";
  const cacheControl = path === "/stats" || path === "/health" ? "no-store" : dynamic ? "public, max-age=60" : "public, max-age=300";

  let status = 200;
  let body;

  switch (path) {
    case "/":
      if (format === "html") {
        // Human browsers get the full visual website; bots never reach this branch
        // unless they explicitly request ?format=html.
        body = renderSite(origin, await statsPayload(env, crawler.class, path, staticNext(path)));
        break;
      }
      body = render(format, {
        json: homeJson(origin, crawler, { ...negotiation, format }, prediction),
        markdown: homeMarkdown(origin, crawler, { ...negotiation, format }, prediction),
        origin,
        title: "Rex edge",
      });
      break;
    case "/llms.txt":
      body = llmsTxt(origin);
      break;
    case "/llms-full.txt":
      body = llmsFullTxt(origin);
      break;
    case "/robots.txt":
      body = robotsTxt(origin);
      break;
    case "/sitemap.xml":
      body = sitemapXml(origin);
      break;
    case "/manifest.json":
      body = jsonBody(manifest(origin));
      break;
    case "/rex.json":
      body = jsonBody({ worker: { name: WORKER_NAME, version: WORKER_VERSION }, ...rexSpec() });
      break;
    case "/specs.md":
      body = format === "json" ? jsonBody(rexSpec()) : specsMarkdown();
      break;
    case "/commits": {
      const f = filterCommits(url);
      if (f.error) status = 400;
      body = render(format, {
        json: {
          source: SOURCE,
          filter: { sha: f.sha, limit: f.limit },
          error: f.error,
          count: f.list.length,
          commits: f.list,
        },
        markdown: commitsMarkdown(f),
        origin,
        title: "Rex commits",
      });
      break;
    }
    case "/presets": {
      const f = filterPresets(url);
      if (f.error) status = 404;
      body = render(format, {
        json: {
          source: SOURCE,
          filter: { name: f.name },
          error: f.error,
          count: f.list.length,
          presets: f.list,
          training: TRAINING,
        },
        markdown: presetsMarkdown(f),
        origin,
        title: "Rex presets",
      });
      break;
    }
    case "/stats": {
      const s = await statsPayload(env, crawler.class, path, staticNext(path));
      body = render(format, { json: s, markdown: statsMarkdown(s), origin, title: "Rex crawler stats" });
      break;
    }
    case "/health":
      body = jsonBody({
        ok: true,
        worker: WORKER_NAME,
        worker_version: WORKER_VERSION,
        source_repo: SOURCE.repo,
        source_commit: SOURCE.commit,
        kv_bound: bound,
      });
      break;
    default:
      status = 404;
      format = negotiation.format === "html" ? "html" : negotiation.format;
      body = render(format, {
        json: { error: "not found", path: rawPath, endpoints: ROUTES.map((r) => r.path) },
        markdown: `# 404 Not Found\n\nNo route \`${rawPath}\`.\n\n${ROUTES.map((r) => "- " + r.path).join("\n")}\n`,
        origin,
        title: "Not found",
      });
  }

  if (known && status === 200) {
    const p = recordHit(env, { class: crawler.class, crawler: crawler.name, route: path, format, day });
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
    else await p;
  }

  const headers = baseHeaders(crawler, format, suggested, cacheControl);
  headers["X-Rex-Next-Routes"] = suggested.join(", ");
  return new Response(request.method === "HEAD" ? null : body, { status, headers });
}

export default {
  fetch(request, env, ctx) {
    return handleRequest(request, env, ctx);
  },
};
