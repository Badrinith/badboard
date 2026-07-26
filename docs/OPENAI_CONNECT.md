# Connecting real OpenAI account usage

When **Codex** is the active agent, BadBoard can show your **real month-to-date
OpenAI spend** pulled live from OpenAI's [Costs API](https://platform.openai.com/docs/api-reference/usage).
Without a key, the dashboard falls back to the usage window inferred from your
local `~/.codex` session files — nothing breaks.

## Supplying your key (you do this — never paste a key into a chat)

The key is read at request time and **never logged, committed, or sent anywhere
except OpenAI**. Provide it one of two ways (environment wins over the file):

### Option A — environment variable (recommended)

```bash
export OPENAI_ADMIN_KEY="sk-admin-…"   # org Admin key — required for the Costs API
# then start the server
npm run dev
```

### Option B — local secrets file

Create `~/.claude-dashboard/secrets.json` (outside the repo, git-ignored):

```json
{
  "openaiAdminKey": "sk-admin-…"
}
```

## Which key?

The org **Costs/Usage** endpoints require an **Admin key** (`sk-admin-…`), created
at <https://platform.openai.com/settings/organization/admin-keys>. A standard
project key (`sk-…`) will authenticate but return **401 → "Needs an OpenAI Admin
key"** in the UI. You can put a standard key in `OPENAI_API_KEY` as a fallback,
but org spend needs the Admin key.

## What you'll see

- **Connected:** a `$X.XX` chip next to the usage gauge — "<Month> spend",
  refreshed every 5 minutes (server-side cached to respect rate limits).
- **No key:** a muted "connect" chip; hover for the hint.
- **Standard key only:** "connect" chip; hover shows "Needs an OpenAI Admin key".

## Endpoint

`GET /api/usage/openai` → `{ connected, spendUsd?, currency?, label?, reason? }`.
Backed by `server/agents/openaiUsage.js`; key resolution in `server/lib/secrets.js`.
