// SemanticSearch view template
const { embed, cosine, parseEmbedding, getPluginCfg } = require("./embed-util");

function escHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getTable(table_name) {
  const key = Object.keys(require.cache).find((k) =>
    /\/@saltcorn\/data\/models\/table(\.[cm]?js)?$/.test(k)
  );
  if (!key) throw new Error("Cannot find @saltcorn/data Table model");
  const Table = require.cache[key].exports;
  return Table.findOne ? Table.findOne({ name: table_name }) : null;
}

// ─── view template ────────────────────────────────────────────────────────────

const SemanticSearch = {
  name: "SemanticSearch",
  description:
    "Semantic search widget — type a query, find the most similar rows by meaning using vector embeddings.",

  get_state_fields: async () => [],

  configuration_workflow: () => ({
    steps: [
      {
        name: "Configure semantic search",
        form: async (context) => {
          // Get fields of the table this view is attached to
          let fieldOpts = [];
          if (context?.table_id) {
            const key = Object.keys(require.cache).find((k) =>
              /\/@saltcorn\/data\/models\/table(\.[cm]?js)?$/.test(k)
            );
            if (key) {
              const Table = require.cache[key].exports;
              const tbl = await Table.findOne({ id: context.table_id });
              if (tbl) {
                const fields = tbl.getFields();
                fieldOpts = fields.filter((f) => !f.primary_key).map((f) => f.name);
              }
            }
          }
          return {
            fields: [
              {
                name: "embedding_field",
                label: "Embedding field",
                sublabel:
                  "Field that stores the pre-computed JSON embedding vectors (populated by the ai_embed action)",
                type: "String",
                required: true,
                attributes: { options: fieldOpts },
              },
              {
                name: "display_fields",
                label: "Result fields",
                sublabel:
                  "Comma-separated list of fields to show in each result row, e.g. title,body,category",
                type: "String",
                required: true,
              },
              {
                name: "top_n",
                label: "Max results",
                sublabel: "Maximum number of results to return (default: 5)",
                type: "Integer",
                required: false,
                attributes: { default: 5 },
              },
              {
                name: "min_score",
                label: "Minimum similarity (0–1)",
                sublabel:
                  "Only show results above this cosine similarity threshold (default: 0.5)",
                type: "Float",
                required: false,
                attributes: { default: 0.5 },
              },
              {
                name: "placeholder",
                label: "Search placeholder",
                type: "String",
                required: false,
                attributes: { placeholder: "Search by meaning…" },
              },
            ],
          };
        },
      },
    ],
  }),

  // ── render ────────────────────────────────────────────────────────────────
  run: async (table_name, viewname, cfg, state, extra) => {
    const {
      placeholder = "Search by meaning…",
      display_fields = "",
      top_n = 5,
      min_score = 0.5,
    } = cfg || {};

    const id = "sc_sem_" + Math.random().toString(36).slice(2, 8);

    return `
<div class="sc-semsearch-wrap" id="${id}">
  <div class="input-group mb-3">
    <input
      type="text"
      class="form-control"
      id="${id}_q"
      placeholder="${escHtml(placeholder)}"
    />
    <button class="btn btn-primary" id="${id}_btn" type="button">
      <i class="fas fa-search me-1"></i>Search
    </button>
  </div>
  <div id="${id}_status" class="text-muted small mb-2" style="display:none"></div>
  <div id="${id}_results"></div>
</div>

<script>
(function() {
  var q   = document.getElementById(${JSON.stringify(id + "_q")});
  var btn = document.getElementById(${JSON.stringify(id + "_btn")});
  var statusEl  = document.getElementById(${JSON.stringify(id + "_status")});
  var resultsEl = document.getElementById(${JSON.stringify(id + "_results")});
  var viewname  = ${JSON.stringify(viewname)};
  var displayFields = ${JSON.stringify(
    display_fields.split(",").map((s) => s.trim()).filter(Boolean)
  )};

  function setStatus(msg) {
    statusEl.textContent = msg;
    statusEl.style.display = msg ? "" : "none";
  }

  function renderResults(rows) {
    if (!rows.length) {
      resultsEl.innerHTML = '<p class="text-muted">No results found.</p>';
      return;
    }
    var headers = displayFields.length
      ? displayFields
      : Object.keys(rows[0]).filter(function(k) { return k !== "_score" && k !== "_embedding"; });

    var html = '<table class="table table-hover table-sm sc-semsearch-table"><thead><tr>';
    headers.forEach(function(h) {
      html += "<th>" + h + "</th>";
    });
    html += "<th>Score</th></tr></thead><tbody>";

    rows.forEach(function(row) {
      html += "<tr>";
      headers.forEach(function(h) {
        var val = row[h] != null ? String(row[h]) : "";
        html += "<td>" + val.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;") + "</td>";
      });
      html += "<td><span class='badge bg-secondary'>" + (row._score * 100).toFixed(1) + "%</span></td>";
      html += "</tr>";
    });

    html += "</tbody></table>";
    resultsEl.innerHTML = html;
  }

  async function search() {
    var query = q.value.trim();
    if (!query) return;

    btn.disabled = true;
    setStatus("Searching…");
    resultsEl.innerHTML = "";

    try {
      var resp = await fetch("/view/" + viewname + "/search", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest" },
        body: JSON.stringify({ query: query }),
      });
      var data = await resp.json();
      if (data.error) { setStatus("Error: " + data.error); return; }
      setStatus(data.results.length + " result" + (data.results.length === 1 ? "" : "s"));
      renderResults(data.results);
    } catch(e) {
      setStatus("Network error: " + e.message);
    } finally {
      btn.disabled = false;
    }
  }

  btn.addEventListener("click", search);
  q.addEventListener("keydown", function(e) {
    if (e.key === "Enter") search();
  });
})();
</script>`;
  },

  // ── route: POST /view/{viewname}/search ───────────────────────────────────
  routes: {
    search: {
      post: async (table_name, viewname, cfg, { query }, { req }) => {
        if (!query) return { json: { error: "query is required" } };

        const {
          embedding_field,
          display_fields = "",
          top_n = 5,
          min_score = 0.5,
        } = cfg || {};

        if (!embedding_field)
          return { json: { error: "embedding_field not configured" } };

        // Embed the query
        let queryVec;
        try {
          queryVec = await embed(query, getPluginCfg());
        } catch (err) {
          return { json: { error: err.message } };
        }

        // Load all rows that have an embedding
        const table = await getTable(table_name);
        if (!table) return { json: { error: `Table ${table_name} not found` } };

        const rows = await table.getRows({});
        const displayCols = display_fields
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

        // Score each row
        const scored = rows
          .map((row) => {
            const vec = parseEmbedding(row[embedding_field]);
            if (!vec) return null;
            const score = cosine(queryVec, vec);
            return { row, score };
          })
          .filter((r) => r !== null && r.score >= Number(min_score))
          .sort((a, b) => b.score - a.score)
          .slice(0, Number(top_n));

        const results = scored.map(({ row, score }) => {
          const out = displayCols.length
            ? Object.fromEntries(displayCols.map((f) => [f, row[f]]))
            : { ...row };
          // remove the raw embedding from output
          delete out[embedding_field];
          out._score = Math.round(score * 1000) / 1000;
          return out;
        });

        return { json: { results } };
      },
    },
  },
};

module.exports = SemanticSearch;
