// Optional KV-backed crawler demand logging and demand-informed route prediction.
// Degrades gracefully (no errors, kv_bound: false) when env.REX_DEMAND is not bound.

export const DEMAND_KEY = "demand:v1";

export function kvBound(env) {
  return Boolean(env && env.REX_DEMAND && typeof env.REX_DEMAND.get === "function");
}

function emptyState() {
  return {
    total: 0,
    by_class: {},
    by_crawler: {},
    by_route: {},
    by_format: {},
    by_day: {},
    transitions: {}, // transitions[class][from][to] = count
    last_route: {}, // last_route[class] = route
    updated_at: null,
  };
}

function bump(obj, key) {
  obj[key] = (obj[key] || 0) + 1;
}

export async function readDemand(env) {
  if (!kvBound(env)) return null;
  try {
    const raw = await env.REX_DEMAND.get(DEMAND_KEY, "json");
    return raw ? { ...emptyState(), ...raw } : emptyState();
  } catch {
    return emptyState();
  }
}

export async function recordHit(env, hit) {
  if (!kvBound(env)) return false;
  try {
    const state = (await readDemand(env)) || emptyState();
    state.total += 1;
    bump(state.by_class, hit.class);
    bump(state.by_crawler, hit.crawler);
    bump(state.by_route, hit.route);
    bump(state.by_format, hit.format);
    bump(state.by_day, hit.day);
    const prev = state.last_route[hit.class];
    if (prev && prev !== hit.route) {
      state.transitions[hit.class] ||= {};
      state.transitions[hit.class][prev] ||= {};
      bump(state.transitions[hit.class][prev], hit.route);
    }
    state.last_route[hit.class] = hit.route;
    state.updated_at = new Date().toISOString();
    await env.REX_DEMAND.put(DEMAND_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// Predict next routes for this crawler class from observed transitions, falling back
// to the class's most-requested routes, then to the static graph.
export function predictNext(state, crawlerClass, route, fallback) {
  const out = [];
  const push = (r) => {
    if (r && r !== route && !out.includes(r)) out.push(r);
  };
  let source = "static";
  if (state) {
    const trans = state.transitions?.[crawlerClass]?.[route];
    if (trans) {
      Object.entries(trans)
        .sort((a, b) => b[1] - a[1])
        .forEach(([r]) => push(r));
      if (out.length) source = "demand-transitions";
    }
  }
  for (const r of fallback) push(r);
  return { next_routes: out.slice(0, 3), prediction_source: source };
}

export async function statsPayload(env, crawlerClass, route, fallback) {
  const bound = kvBound(env);
  const state = bound ? await readDemand(env) : null;
  const prediction = predictNext(state, crawlerClass, route, fallback);
  return {
    kv_bound: bound,
    kv_binding: "REX_DEMAND",
    mode: bound ? "kv" : "fallback",
    note: bound
      ? "Aggregate counts from Workers KV. KV is eventually consistent, so very recent hits may not appear yet."
      : "REX_DEMAND KV namespace is not bound; hits are not recorded and predictions use the static route graph.",
    total_hits: state ? state.total : 0,
    by_class: state ? state.by_class : {},
    by_crawler: state ? state.by_crawler : {},
    by_route: state ? state.by_route : {},
    by_format: state ? state.by_format : {},
    by_day: state ? state.by_day : {},
    updated_at: state ? state.updated_at : null,
    crawler_class: crawlerClass,
    route,
    ...prediction,
  };
}
