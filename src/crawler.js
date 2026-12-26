// Dynamic bot/crawler classification and content negotiation.

// Ordered: more specific tokens first (e.g. Google-Extended before Googlebot).
const RULES = [
  { cls: "ai-crawler", name: "OAI-SearchBot", re: /oai-searchbot/i },
  { cls: "ai-crawler", name: "ChatGPT-User", re: /chatgpt-user/i },
  { cls: "ai-crawler", name: "GPTBot", re: /gptbot/i },
  { cls: "ai-crawler", name: "ClaudeBot", re: /claudebot/i },
  { cls: "ai-crawler", name: "Claude-Web", re: /claude-web/i },
  { cls: "ai-crawler", name: "anthropic-ai", re: /anthropic-ai|anthropic/i },
  { cls: "ai-crawler", name: "PerplexityBot", re: /perplexitybot|perplexity-user|perplexity/i },
  { cls: "ai-crawler", name: "Google-Extended", re: /google-extended/i },
  { cls: "ai-crawler", name: "Applebot-Extended", re: /applebot-extended/i },
  { cls: "ai-crawler", name: "Bytespider", re: /bytespider/i },
  { cls: "ai-crawler", name: "CCBot", re: /ccbot/i },
  { cls: "ai-crawler", name: "Meta-ExternalAgent", re: /meta-externalagent|meta-externalfetcher/i },
  { cls: "ai-crawler", name: "Amazonbot", re: /amazonbot/i },
  { cls: "ai-crawler", name: "Grok", re: /grok/i },
  { cls: "ai-crawler", name: "xAI", re: /xai[-_ ]?(bot|crawler)|\bxai\b/i },
  { cls: "search-crawler", name: "Googlebot", re: /googlebot|google-inspectiontool|storebot-google/i },
  { cls: "search-crawler", name: "Bingbot", re: /bingbot|bingpreview|msnbot/i },
  { cls: "search-crawler", name: "Applebot", re: /applebot/i },
  { cls: "search-crawler", name: "DuckDuckBot", re: /duckduckbot/i },
  { cls: "search-crawler", name: "YandexBot", re: /yandex/i },
  { cls: "http-client", name: "curl", re: /^curl\//i },
  { cls: "http-client", name: "wget", re: /^wget|\bwget\//i },
  { cls: "http-client", name: "python-requests", re: /python-requests|python-urllib|aiohttp|httpx/i },
  { cls: "http-client", name: "node-fetch", re: /node-fetch|undici|axios|node\.js/i },
  { cls: "http-client", name: "go-http-client", re: /go-http-client/i },
  { cls: "http-client", name: "http-client", re: /okhttp|libwww|java\/|http-client|postman/i },
];

const GENERIC_BOT = /bot\b|bot\/|bot;|crawler|spider|crawl|slurp|feed|preview|scraper|archiver/i;
const BROWSER = /mozilla\/|chrome\/|safari\/|firefox\/|edg\//i;

export function classifyCrawler(userAgent) {
  const ua = (userAgent || "").trim();
  if (!ua) return { class: "unknown", name: "empty-user-agent" };
  for (const r of RULES) {
    if (r.re.test(ua)) return { class: r.cls, name: r.name };
  }
  if (GENERIC_BOT.test(ua)) return { class: "generic-bot", name: "generic-bot" };
  if (BROWSER.test(ua)) return { class: "browser", name: "browser" };
  return { class: "unknown", name: "unknown" };
}

export const FORMATS = ["json", "markdown", "text", "html"];

const FORMAT_ALIASES = {
  json: "json",
  md: "markdown",
  markdown: "markdown",
  txt: "text",
  text: "text",
  plain: "text",
  html: "html",
};

export function normalizeFormat(value) {
  if (!value) return null;
  return FORMAT_ALIASES[String(value).toLowerCase()] || null;
}

// Returns { format, source } where source explains the decision.
export function negotiateFormat(request, url, crawler) {
  const q = normalizeFormat(url.searchParams.get("format"));
  if (q) return { format: q, source: "query" };

  const accept = (request.headers.get("accept") || "").toLowerCase();
  if (accept.includes("text/markdown") || accept.includes("text/x-markdown")) {
    return { format: "markdown", source: "accept" };
  }
  if (accept.includes("application/json") || accept.includes("application/ld+json")) {
    // Browsers send application/json only via fetch/XHR with explicit Accept; honor it.
    const htmlFirst = accept.indexOf("text/html");
    const jsonFirst = accept.indexOf("application/json");
    if (htmlFirst === -1 || jsonFirst < htmlFirst) return { format: "json", source: "accept" };
  }
  if (accept.includes("text/html")) return { format: "html", source: "accept" };
  if (accept.trim() === "text/plain") return { format: "text", source: "accept" };

  switch (crawler.class) {
    case "ai-crawler":
      return { format: "markdown", source: "crawler-class" };
    case "http-client":
      return { format: accept.includes("text/plain") || accept === "" || accept === "*/*" ? "text" : "markdown", source: "crawler-class" };
    case "search-crawler":
    case "browser":
      return { format: "html", source: "crawler-class" };
    case "generic-bot":
      return { format: "markdown", source: "crawler-class" };
    default:
      return { format: "markdown", source: "default" };
  }
}

// Static next-route graph used when no demand data exists.
export const STATIC_NEXT = {
  "/": ["/llms.txt", "/rex.json", "/specs.md"],
  "/llms.txt": ["/llms-full.txt", "/rex.json", "/specs.md"],
  "/llms-full.txt": ["/rex.json", "/presets.json", "/commits.json"],
  "/robots.txt": ["/sitemap.xml", "/llms.txt"],
  "/sitemap.xml": ["/llms.txt", "/manifest.json"],
  "/manifest.json": ["/rex.json", "/llms.txt", "/specs.md"],
  "/rex.json": ["/specs.md", "/presets.json", "/commits.json"],
  "/specs.md": ["/presets", "/commits", "/llms-full.txt"],
  "/commits": ["/rex.json", "/presets"],
  "/commits.json": ["/rex.json", "/presets.json"],
  "/presets": ["/specs.md", "/commits"],
  "/presets.json": ["/rex.json", "/commits.json"],
  "/stats": ["/manifest.json", "/health"],
  "/crawler-stats.json": ["/manifest.json", "/health"],
  "/health": ["/", "/llms.txt"],
};

export function staticNext(path) {
  return STATIC_NEXT[path] || ["/llms.txt", "/rex.json", "/"];
}
