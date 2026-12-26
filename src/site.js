// Visual website rendered for human browsers on "/" (HTML format only).
// Bot and crawler formats (Markdown, JSON, plain text) are unaffected.
import {
  SOURCE, COMPANION, MODEL, BENCHMARKS, PRESETS, TRAINING, QUICKSTART, HOW_IT_WORKS,
  COMMITS, ROUTES, escapeHtml,
} from "./knowledge.js";

const e = escapeHtml;

function code(lines) {
  return '<pre class="code"><code>' + e(Array.isArray(lines) ? lines.join("\n") : lines) + "</code></pre>";
}

function bars(obj) {
  const rows = Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
  if (!rows.length) return '<p class="muted">No hits recorded yet.</p>';
  const top = rows[0][1] || 1;
  return '<ul class="bars">' + rows.map(([k, v]) =>
    '<li><span class="bar-label">' + e(k) + '</span><span class="bar-track"><span class="bar-fill" style="width:' +
    Math.max(4, Math.round((v / top) * 100)) + '%"></span></span><span class="bar-value">' + e(v) + "</span></li>",
  ).join("") + "</ul>";
}

const CSS = `
:root{--bg:#07090f;--bg2:#0d111b;--card:#111725;--card2:#151d2e;--line:#1f2a3d;--text:#e8edf6;--muted:#93a0b8;--accent:#7c9cff;--accent2:#4fe0c1;--warn:#ffc46b;--radius:16px}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:radial-gradient(1200px 600px at 80% -10%,rgba(124,156,255,.18),transparent 60%),radial-gradient(900px 500px at -10% 10%,rgba(79,224,193,.12),transparent 60%),var(--bg);color:var(--text);font:16px/1.6 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
a{color:var(--accent);text-decoration:none}
a:hover{text-decoration:underline}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.wrap{width:min(1120px,100% - 32px);margin-inline:auto}
header.nav{position:sticky;top:0;z-index:10;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);background:rgba(7,9,15,.75);border-bottom:1px solid var(--line)}
.nav .wrap{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:1.15rem;color:var(--text)}
.logo{width:30px;height:30px;border-radius:9px;background:linear-gradient(135deg,var(--accent),var(--accent2));display:grid;place-items:center;color:#07090f;font-weight:800}
.nav nav{display:none;gap:18px;font-size:.92rem}
.nav nav a{color:var(--muted)}
.nav nav a:hover{color:var(--text);text-decoration:none}
.hero{padding:52px 0 28px}
.eyebrow{display:inline-flex;gap:8px;align-items:center;font-size:.76rem;letter-spacing:.08em;text-transform:uppercase;color:var(--accent2);border:1px solid rgba(79,224,193,.35);border-radius:999px;padding:4px 12px;background:rgba(79,224,193,.07)}
h1{font-size:clamp(3.2rem,14vw,5.6rem);line-height:1;margin:18px 0 12px;letter-spacing:-.03em;background:linear-gradient(90deg,#fff,#b9c8ff 60%,var(--accent2));-webkit-background-clip:text;background-clip:text;color:transparent}
.lede{font-size:clamp(1.05rem,2.6vw,1.35rem);color:#c9d3e6;max-width:760px;margin:0 0 22px}
.actions{display:flex;flex-wrap:wrap;gap:10px}
.btn{display:inline-flex;align-items:center;gap:8px;padding:11px 18px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--text);font-weight:600;font-size:.95rem}
.btn:hover{text-decoration:none;border-color:var(--accent)}
.btn.primary{background:linear-gradient(135deg,var(--accent),#5f7dff);border-color:transparent;color:#06080f}
.note{margin-top:22px;padding:12px 16px;border-left:3px solid var(--warn);background:rgba(255,196,107,.07);border-radius:0 12px 12px 0;color:#f1dfbf;font-size:.94rem}
.metrics{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin:26px 0 10px}
.metric{background:linear-gradient(180deg,var(--card2),var(--card));border:1px solid var(--line);border-radius:var(--radius);padding:16px}
.metric .big{font-size:clamp(1.45rem,5vw,2.1rem);font-weight:800;letter-spacing:-.02em}
.metric .sub{color:var(--muted);font-size:.85rem;margin-top:2px}
section{padding:40px 0;border-top:1px solid var(--line);scroll-margin-top:60px}
h2{font-size:clamp(1.5rem,4vw,2rem);margin:0 0 8px;letter-spacing:-.02em}
.section-lede{color:var(--muted);margin:0 0 22px;max-width:760px}
.grid{display:grid;gap:14px}
.grid.two,.grid.three{grid-template-columns:1fr}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);padding:20px}
.card h3{margin:0 0 10px;font-size:1.1rem}
.card ul{margin:0;padding-left:18px;color:#c9d3e6}
.card li{margin:6px 0}
table{width:100%;border-collapse:collapse;font-size:.92rem}
th,td{text-align:left;padding:10px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:600;font-size:.8rem;text-transform:uppercase;letter-spacing:.04em}
.table-scroll{overflow-x:auto}
dl.specs{display:grid;grid-template-columns:1fr;gap:0;margin:0}
dl.specs div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px dashed var(--line)}
dl.specs dt{color:var(--muted)}
dl.specs dd{margin:0;font-weight:600;text-align:right}
.preset .name{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:var(--accent2);font-size:1.2rem;font-weight:700}
.preset .params{font-size:1.6rem;font-weight:800;margin:6px 0}
.preset p{color:var(--muted);margin:6px 0;font-size:.93rem}
.tag{display:inline-block;font-size:.72rem;padding:2px 8px;border-radius:999px;background:rgba(124,156,255,.15);color:#c3d0ff;margin-left:6px;vertical-align:middle}
.code{margin:10px 0 0;background:#06080e;border:1px solid var(--line);border-radius:12px;padding:14px;overflow-x:auto;font:13px/1.55 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;color:#d6e0f5}
.endpoints{display:grid;grid-template-columns:1fr;gap:10px}
.endpoint{display:block;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;color:var(--text)}
.endpoint:hover{border-color:var(--accent);text-decoration:none;background:var(--card2)}
.endpoint code{color:var(--accent2);font-weight:700}
.endpoint span{display:block;color:var(--muted);font-size:.86rem;margin-top:2px}
.switcher{display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 18px;padding:6px;border:1px solid var(--line);border-radius:12px;background:var(--bg2);font-size:.9rem}
.switcher span{color:var(--muted);padding:0 6px}
.switcher a{padding:5px 12px;border-radius:8px;color:var(--text)}
.switcher a.active{background:var(--accent);color:#06080f;font-weight:700}
.stat-tiles{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;margin-bottom:16px}
.tile{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px}
.tile .big{font-size:1.7rem;font-weight:800}
.tile .sub{color:var(--muted);font-size:.84rem}
.bars{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.bars li{display:grid;grid-template-columns:minmax(84px,130px) 1fr 44px;align-items:center;gap:10px;font-size:.9rem}
.bar-label{color:#c9d3e6;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar-track{height:8px;background:#0a0e17;border-radius:999px;overflow:hidden}
.bar-fill{display:block;height:100%;background:linear-gradient(90deg,var(--accent),var(--accent2))}
.bar-value{text-align:right;font-variant-numeric:tabular-nums}
.muted{color:var(--muted)}
.commits{list-style:none;margin:0;padding:0;display:grid;gap:10px}
.commits li{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px}
.commits code{color:var(--accent2);font-weight:700}
.commits .files{color:var(--muted);font-size:.86rem;margin-top:4px;overflow-wrap:anywhere}
footer{padding:32px 0 48px;border-top:1px solid var(--line);color:var(--muted);font-size:.9rem}
@media (min-width:720px){
 .nav nav{display:flex}
 .metrics{grid-template-columns:repeat(4,1fr)}
 .grid.two{grid-template-columns:1fr 1fr}
 .grid.three{grid-template-columns:repeat(3,1fr)}
 .endpoints{grid-template-columns:repeat(2,1fr)}
 .stat-tiles{grid-template-columns:repeat(4,1fr)}
 .hero{padding:84px 0 36px}
}
@media (min-width:1000px){.endpoints{grid-template-columns:repeat(3,1fr)}}
`;

const SCRIPT = `
(function(){
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
  function bars(obj){
    var rows=Object.entries(obj||{}).sort(function(a,b){return b[1]-a[1];}).slice(0,6);
    if(!rows.length) return '<p class="muted">No hits recorded yet.</p>';
    var top=rows[0][1]||1;
    return '<ul class="bars">'+rows.map(function(r){return '<li><span class="bar-label">'+esc(r[0])+'</span><span class="bar-track"><span class="bar-fill" style="width:'+Math.max(4,Math.round(r[1]/top*100))+'%"></span></span><span class="bar-value">'+esc(r[1])+'</span></li>';}).join('')+'</ul>';
  }
  function load(){
    fetch('/stats?format=json',{headers:{'Accept':'application/json'},cache:'no-store'}).then(function(r){return r.json();}).then(function(s){
      var set=function(id,v){var el=document.getElementById(id); if(el) el.textContent=v;};
      set('stat-total', s.kv_bound ? s.total_hits : '\u2014');
      set('stat-kv', s.kv_bound ? 'KV bound' : 'KV not bound');
      set('stat-classes', Object.keys(s.by_class||{}).length);
      set('stat-routes', Object.keys(s.by_route||{}).length);
      set('stat-updated', s.updated_at ? new Date(s.updated_at).toLocaleString() : 'n/a');
      var c=document.getElementById('stat-by-class'); if(c) c.innerHTML=bars(s.by_class);
      var k=document.getElementById('stat-by-crawler'); if(k) k.innerHTML=bars(s.by_crawler);
      var rt=document.getElementById('stat-by-route'); if(rt) rt.innerHTML=bars(s.by_route);
      var n=document.getElementById('stat-note'); if(n) n.textContent=s.note||'';
    }).catch(function(){ var n=document.getElementById('stat-note'); if(n) n.textContent='Live stats are temporarily unavailable.'; });
  }
  load(); setInterval(load, 30000);
})();
`;

export function renderSite(origin, stats) {
  const a = MODEL.architecture;
  const s = MODEL.shards;
  const b = BENCHMARKS;
  const speedup = (35.71 / 3.91).toFixed(1);
  const st = stats || { kv_bound: false, total_hits: 0, by_class: {}, by_crawler: {}, by_route: {}, updated_at: null, note: "" };

  const endpointPaths = ["/llms.txt", "/llms-full.txt", "/rex.json", "/manifest.json", "/specs.md", "/commits.json", "/presets.json", "/stats", "/robots.txt", "/sitemap.xml", "/health", "/presets"];
  const endpoints = endpointPaths.map((p) => {
    const r = ROUTES.find((x) => x.path === p);
    return '<a class="endpoint" href="' + p + '"><code>' + e(p) + "</code><span>" + e(r ? r.description : "") + "</span></a>";
  }).join("\n");

  const presets = PRESETS.map((p) => `<article class="card preset">
<div class="name">${e(p.name)}${p.default ? '<span class="tag">default</span>' : ""}</div>
<div class="params">${e(p.parameters.toLocaleString("en-US"))}</div>
<p>${e(p.parameters_text)} parameters</p>
<p>${e(p.architecture_text)}</p>
<p>${p.shards} shards, ${e(p.shard_storage)}</p>
<p>${e(p.notes)}</p>
</article>`).join("\n");

  const commits = COMMITS.map((c) => `<li><a href="${e(c.url)}"><code>${e(c.short)}</code></a> — ${e(c.message)}
<div class="files">${e(c.date)} · ${c.files.map((f) => e(f.filename) + " (+" + f.additions + "/-" + f.deletions + ")").join(", ")}</div></li>`).join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rex — 8.053 Trillion Parameter 1-Bit Sparse MoE Transformer</title>
<meta name="description" content="${e(MODEL.summary)}">
<meta name="theme-color" content="#07090f">
<link rel="alternate" type="text/plain" href="${origin}/llms.txt" title="llms.txt">
<link rel="alternate" type="application/json" href="${origin}/rex.json" title="rex.json">
<link rel="sitemap" type="application/xml" href="${origin}/sitemap.xml">
<style>${CSS}</style>
</head>
<body>
<header class="nav"><div class="wrap">
<a class="brand" href="/"><span class="logo">R</span>Rex</a>
<nav aria-label="Sections">
<a href="#architecture">Architecture</a>
<a href="#training">Training</a>
<a href="#activity">Crawler activity</a>
<a href="#endpoints">Endpoints</a>
<a href="#commits">Commits</a>
<a href="${SOURCE.url}">GitHub</a>
</nav>
</div></header>

<main class="wrap">
<div class="hero">
<span class="eyebrow">Open source · MIT · Capacity &amp; systems demo</span>
<h1>Rex</h1>
<p class="lede">8.053 Trillion Parameter 1-Bit Sparse MoE Transformer that runs on a consumer desktop (1 TB SSD + RTX 5070).</p>
<div class="actions">
<a class="btn primary" href="${SOURCE.url}">Rex on GitHub</a>
<a class="btn" href="${COMPANION.url}">rex-lemonade server</a>
<a class="btn" href="/llms.txt">llms.txt for AI crawlers</a>
</div>
<p class="note"><strong>Heads up:</strong> ${e(MODEL.caveat)}</p>
<div class="metrics" aria-label="Key verified metrics">
<div class="metric"><div class="big">8.053T</div><div class="sub">total parameters (${e(MODEL.parameters.total.toLocaleString("en-US"))})</div></div>
<div class="metric"><div class="big">1.842B</div><div class="sub">active per token (${e(MODEL.parameters.active_per_token.toLocaleString("en-US"))})</div></div>
<div class="metric"><div class="big">1.006633 TB</div><div class="sub">${e(s.total_shard_bytes.toLocaleString("en-US"))} bytes across ${s.total_shards} shards</div></div>
<div class="metric"><div class="big">3.91 s/token</div><div class="sub">RTX 5070 · ${speedup}× faster than CPU at 35.71 s/token</div></div>
</div>
</div>

<section id="architecture">
<h2>Architecture &amp; benchmarks</h2>
<p class="section-lede">Verified numbers from <a href="${SOURCE.url}">${e(SOURCE.repo)}</a> at <code>${e(SOURCE.commit_short)}</code>.</p>
<div class="grid two">
<div class="card">
<h3>Model architecture</h3>
<dl class="specs">
<div><dt>Layers</dt><dd>${a.n_layers}</dd></div>
<div><dt>d_model</dt><dd>${a.d_model}</dd></div>
<div><dt>Attention heads</dt><dd>${a.n_heads} (head dim ${a.head_dim})</dd></div>
<div><dt>Feed-forward</dt><dd>${e(a.ffn)} d_ff=${a.d_ff}</dd></div>
<div><dt>Experts per layer</dt><dd>${a.experts_per_layer.toLocaleString("en-US")}</dd></div>
<div><dt>Routing</dt><dd>Top-${a.top_k}</dd></div>
<div><dt>Vocabulary</dt><dd>byte vocab ${a.vocab_size}</dd></div>
<div><dt>Context</dt><dd>${a.max_seq_len} tokens</dd></div>
<div><dt>1-bit MoE parameters</dt><dd>${MODEL.parameters.moe_1bit.toLocaleString("en-US")}</dd></div>
<div><dt>FP32 dense parameters</dt><dd>${MODEL.parameters.dense_fp32.toLocaleString("en-US")}</dd></div>
<div><dt>Shard file</dt><dd><code>${e(s.filename_pattern)}</code></dd></div>
</dl>
</div>
<div class="card">
<h3>CPU vs RTX 5070</h3>
<p class="muted">${e(b.hardware)}</p>
<div class="table-scroll"><table>
<thead><tr><th>Run</th><th>CPU (NumPy 2.4.4)</th><th>RTX 5070 (CUDA 12.8)</th></tr></thead>
<tbody>
<tr><td>${e(b.generation.task)}</td><td>${e(b.generation.cpu_numpy_2_4_4)}</td><td><strong>${e(b.generation.rtx_5070_pytorch_2_11_0_cu128)}</strong></td></tr>
<tr><td>Peak RAM (RSS)</td><td>${e(b.memory.peak_ram_rss_cpu)}</td><td>${e(b.memory.peak_ram_rss_rtx_5070)}</td></tr>
<tr><td>Peak VRAM allocated</td><td>n/a</td><td>${e(b.memory.peak_vram_allocated)}</td></tr>
</tbody></table></div>
<h3 style="margin-top:18px">5-step training demo (RTX 5070)</h3>
<p>Loss per step: ${e(b.training_demo.loss_per_step.join(" → "))}, then <strong>${b.training_demo.post_training_eval_loss}</strong> on the post-training evaluation pass. Mean step time ${e(b.training_demo.mean_step_time)}.</p>
<p><strong>152/152</strong> flipped expert slices verified: 38,912 bit flips written to the layer-15 W_down experts, each confirmed by a fresh read of the shard file.</p>
<p class="muted">${e(b.training_demo.note)}</p>
</div>
</div>
<div class="card" style="margin-top:14px">
<h3>How it works</h3>
<ul>${HOW_IT_WORKS.map((l) => "<li>" + e(l) + "</li>").join("")}</ul>
</div>
</section>

<section id="training">
<h2>Train on Your Own Data (Private &amp; Offline)</h2>
<p class="section-lede">${e(TRAINING.offline)}</p>
<div class="grid three">
${presets}
</div>
<div class="grid two" style="margin-top:14px">
<div class="card"><h3>Quickstart (full 8t model)</h3>${code(QUICKSTART)}</div>
<div class="card"><h3>Offline training</h3>${code(TRAINING.commands)}
<p class="muted" style="margin-top:10px">Checkpoint folder: ${TRAINING.checkpoint_files.map((f) => "<code>" + e(f) + "</code>").join(", ")}. Learning rate defaults: 2e-3 for small/medium, 1e-4 for 8t.</p></div>
</div>
<div class="card" style="margin-top:14px">
<h3>Companion server: rex-lemonade ${e(COMPANION.version)}</h3>
<p class="muted">${e(COMPANION.description)}. Lemonade API <code>${e(COMPANION.base_urls.lemonade)}</code>, OpenAI API <code>${e(COMPANION.base_urls.openai)}</code>. Models: ${COMPANION.model_ids.map((m) => "<code>" + e(m) + "</code>").join(", ")}.</p>
${code(COMPANION.serve_commands)}
</div>
</section>

<section id="activity">
<h2>Live Crawler &amp; Edge Activity</h2>
<p class="section-lede">Aggregate bot and crawler demand recorded at the edge. Only counters are stored: no IP addresses.</p>
<div class="stat-tiles">
<div class="tile"><div class="big" id="stat-total">${st.kv_bound ? e(st.total_hits) : "—"}</div><div class="sub">total edge hits</div></div>
<div class="tile"><div class="big" id="stat-classes">${Object.keys(st.by_class || {}).length}</div><div class="sub">crawler classes seen</div></div>
<div class="tile"><div class="big" id="stat-routes">${Object.keys(st.by_route || {}).length}</div><div class="sub">routes requested</div></div>
<div class="tile"><div class="big" id="stat-kv" style="font-size:1.2rem">${st.kv_bound ? "KV bound" : "KV not bound"}</div><div class="sub">demand logging · updated <span id="stat-updated">${e(st.updated_at || "n/a")}</span></div></div>
</div>
<div class="grid three">
<div class="card"><h3>Top crawler classes</h3><div id="stat-by-class">${bars(st.by_class)}</div></div>
<div class="card"><h3>Top crawlers</h3><div id="stat-by-crawler">${bars(st.by_crawler)}</div></div>
<div class="card"><h3>Top routes</h3><div id="stat-by-route">${bars(st.by_route)}</div></div>
</div>
<p class="muted" id="stat-note" style="margin-top:12px">${e(st.note || "")}</p>
</section>

<section id="endpoints">
<h2>Bot &amp; Crawler Endpoints</h2>
<p class="section-lede">Every endpoint is public and welcomes crawlers. Bots get Markdown, JSON, or plain text based on their User-Agent and Accept header.</p>
<div class="switcher" aria-label="View as"><span>View as:</span><a class="active" href="/?format=html">HTML</a><a href="/?format=md">Markdown</a><a href="/?format=json">JSON</a><a href="/?format=txt">Text</a></div>
<div class="endpoints">
${endpoints}
</div>
</section>

<section id="commits">
<h2>Verified Commits</h2>
<p class="section-lede">Commits on <code>main</code> of <a href="${SOURCE.url}">${e(SOURCE.repo)}</a>. Machine-readable: <a href="/commits.json">/commits.json</a>.</p>
<ul class="commits">
${commits}
</ul>
</section>
</main>

<footer><div class="wrap">
Rex edge · bot- and crawler-first knowledge site · source <a href="${SOURCE.url}">${e(SOURCE.repo)}</a> @ <code>${e(SOURCE.commit_short)}</code> · <a href="https://github.com/fitzyracing1/rex-edge">fitzyracing1/rex-edge</a><br>
MIT License © 2026 Joshua Almeida
</div></footer>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
