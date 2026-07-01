# saltcorn-ai-embed

Vector embedding and semantic search for [Saltcorn](https://github.com/saltcorn/saltcorn) — embed any text field using OpenAI and search your table by meaning, not just keywords.

---

## Table of Contents

- [Requirements](#requirements)
- [Installation](#installation)
- [How it works](#how-it-works)
- [Plugin configuration](#plugin-configuration)
- [Action: ai_embed](#action-ai_embed)
- [View: SemanticSearch](#view-semanticsearch)
- [Testing locally](#testing-locally)
- [License](#license)

---

## Requirements

- **Saltcorn** v1.0.0 or later
- An **OpenAI API key** (for generating embeddings via `text-embedding-3-small` or similar)

No pgvector or special database extension required — similarity is computed in JavaScript and works with any Saltcorn database including SQLite.

---

## Installation

### From the plugin store

1. Go to **Settings → Plugins → Plugin Store**
2. Search for `saltcorn-ai-embed`
3. Click **Install**
4. Go to **Settings → Plugins → Configure → saltcorn-ai-embed** and enter your OpenAI API key

### From npm

```bash
npm install saltcorn-ai-embed
```

Then in Saltcorn: **Settings → Plugins → Install from npm** → enter `saltcorn-ai-embed`.

---

## How it works

1. **Embed your rows** — use the `ai_embed` action to call the OpenAI embeddings API for each row's text field. The resulting vector (an array of ~1500 floats) is stored as JSON in a dedicated field.
2. **Search by meaning** — add a `SemanticSearch` view to any page. When the user types a query, it is embedded the same way, then compared against every stored vector using cosine similarity. The top-N most similar rows are returned.

This works well for up to ~50,000 rows. Beyond that, consider offloading similarity search to pgvector.

---

## Plugin configuration

Go to **Settings → Plugins → Installed → saltcorn-ai-embed → Configure**.

| Field | Required | Description |
|---|---|---|
| OpenAI API key | ✅ | Your `sk-...` key from [platform.openai.com](https://platform.openai.com) |
| Embedding model | — | Model used for all embeddings (default: `text-embedding-3-small`) |

**Supported models:**

| Model | Dimensions | Best for |
|---|---|---|
| `text-embedding-3-small` | 1536 | Fast, cheap, accurate enough for most use cases |
| `text-embedding-3-large` | 3072 | Higher accuracy, higher cost |
| `text-embedding-ada-002` | 1536 | Legacy — prefer `3-small` for new projects |

> All rows must be embedded with the **same model**. If you change the model, re-run `ai_embed` on all rows.

---

## Action: `ai_embed`

Generates a vector embedding for a text field and stores it as a JSON array in another field. Use this to prepare rows for semantic search.

| Config field | Required | Description |
|---|---|---|
| Source field | ✅ | Text field to embed (the content that will be searched) |
| Embedding field | ✅ | Field where the vector JSON will be stored — use a **Text** field or a String field with no max length |

### Usage patterns

**As a trigger (recommended)** — embed automatically on every insert or update:

1. Go to **Settings → Triggers → Add trigger**
2. When: `Insert`, Table: your table, Action: `ai_embed`
3. Source field: your text field, Embedding field: your vector field
4. Save — every new row is embedded automatically

**As a row action in a List view** — bulk-embed existing rows by clicking a button per row.

**As a button in an Edit view** — embed on demand before saving.

### Embedding field setup

Add a field to your table:

| Setting | Value |
|---|---|
| Name | `embedding` (or any name) |
| Type | **Text** |
| Required | No |

Text fields have no length limit in Saltcorn's SQLite and PostgreSQL backends, which is needed because a `text-embedding-3-small` vector serialises to ~9 KB of JSON.

---

## View: `SemanticSearch`

Renders a search input. On submit, embeds the query and returns the most similar rows ranked by cosine similarity.

### Configuration

| Field | Required | Description |
|---|---|---|
| Embedding field | ✅ | Field that stores the pre-computed JSON vectors |
| Result fields | ✅ | Comma-separated list of fields to display, e.g. `title,body,category` |
| Max results | — | Maximum number of rows to return (default: 5) |
| Minimum similarity | — | Cosine similarity threshold 0–1 — rows below this are hidden (default: 0.5) |
| Search placeholder | — | Placeholder text in the search input |

### Adding to a page

1. Go to **Views → Add view**
2. Select your table, template: **SemanticSearch**, give it a name (e.g. `article-search`)
3. Set **Embedding field** to the field that holds your vectors
4. Set **Result fields** to the fields you want displayed, e.g. `title,summary,category`
5. Save
6. Go to **Pages**, open any page in the builder, drag a **View** element, select `article-search`

### Results

Each result row shows the configured fields plus a **Score** badge (percentage cosine similarity). Results are sorted highest-to-lowest.

---

## Testing locally

### Prerequisites

- Node.js 18+
- Saltcorn installed globally: `npm install -g @saltcorn/cli`
- An OpenAI API key

### Step 1 — Clone and register

```bash
git clone https://github.com/satwikjambula/saltcorn-ai-embed
cd saltcorn-ai-embed

sqlite3 ~/Library/Application\ Support/saltcorn/scdb.sqlite \
  "INSERT OR REPLACE INTO _sc_plugins (name, source, location) \
   VALUES ('saltcorn-ai-embed', 'local', '$(pwd)');"
```

### Step 2 — Start the server

```bash
saltcorn serve
```

### Step 3 — Configure the plugin

1. Go to **Settings → Plugins → Installed → saltcorn-ai-embed → Configure**
2. Enter your OpenAI API key
3. Leave model as `text-embedding-3-small`
4. Save

### Step 4 — Create a test table

Go to **Tables → Add table**, name it `articles`. Add fields:

| Field | Type |
|---|---|
| `title` | String |
| `body` | Text |
| `embedding` | Text |

### Step 5 — Insert test rows

Insert a few rows via **Views → Add view → Edit** or directly in the table view. Example body texts to try:

- `"The Eiffel Tower is a wrought-iron lattice tower in Paris, France."`
- `"Python is a high-level programming language known for its readability."`
- `"Photosynthesis allows plants to convert sunlight into glucose."`
- `"The French Revolution began in 1789 and transformed European politics."`

### Step 6 — Embed the rows

1. Go to **Settings → Triggers → Add trigger**
2. When: `Insert`, Table: `articles`, Action: `ai_embed`
3. Source field: `body`, Embedding field: `embedding`
4. Save

Re-insert (or update) each row — the trigger will call the OpenAI API and populate the `embedding` field.

Alternatively, add a row action button to a List view with the `ai_embed` action and click it for each row.

### Step 7 — Create the SemanticSearch view

1. **Views → Add view**, Table: `articles`, Template: **SemanticSearch**, Name: `article-search`
2. Embedding field: `embedding`, Result fields: `title,body`, Max results: `5`, Min similarity: `0.4`
3. Save

### Step 8 — Search

Open the view. Try queries like:

- `"Paris architecture"` → should surface the Eiffel Tower row
- `"biology and nature"` → should surface the photosynthesis row
- `"coding and software"` → should surface the Python row

### Troubleshooting

| Symptom | Fix |
|---|---|
| `No OpenAI API key configured` | Go to **Settings → Plugins → Configure → saltcorn-ai-embed** |
| `OpenAI embeddings error 401` | API key is invalid or expired |
| `embedding_field not configured` | Re-open the SemanticSearch view config and set the embedding field |
| All scores are 0 or no results | Rows may not have embeddings yet — run `ai_embed` on them first |
| Results seem irrelevant | Lower the Min similarity threshold; try `text-embedding-3-large` for better accuracy |

---

## License

MIT
