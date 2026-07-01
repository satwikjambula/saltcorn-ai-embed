// Shared utilities: module-cache lookup, OpenAI call, cosine similarity

// ─── Saltcorn state ───────────────────────────────────────────────────────────

function getState() {
  const key = Object.keys(require.cache).find((k) =>
    /\/@saltcorn\/data\/db\/state(\.[cm]?js)?$/.test(k)
  );
  return key ? require.cache[key].exports.getState?.() : null;
}

function getPluginCfg() {
  return getState()?.plugin_cfg?.["saltcorn-ai-embed"] ?? {};
}

// ─── OpenAI embeddings ────────────────────────────────────────────────────────

async function embed(text, cfg) {
  const { openai_api_key, embedding_model = "text-embedding-3-small" } =
    cfg || getPluginCfg();

  if (!openai_api_key) {
    throw new Error(
      "No OpenAI API key configured. Go to Settings → Plugins → Configure → saltcorn-ai-embed."
    );
  }

  // Use Node's built-in fetch (Node 18+) — no extra dependencies
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openai_api_key}`,
    },
    body: JSON.stringify({ input: String(text), model: embedding_model }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      `OpenAI embeddings error ${res.status}: ${err?.error?.message ?? res.statusText}`
    );
  }

  const data = await res.json();
  return data.data[0].embedding; // float[]
}

// ─── Cosine similarity ────────────────────────────────────────────────────────

function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

// ─── Helper: safe JSON parse for stored embeddings ────────────────────────────

function parseEmbedding(raw) {
  if (!raw) return null;
  if (Array.isArray(raw)) return raw;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

module.exports = { getState, getPluginCfg, embed, cosine, parseEmbedding };
