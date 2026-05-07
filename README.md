# QueryMind — Natural Language to SQL Engine

Ask questions about your database in plain English. QueryMind generates the SQL, runs it, and explains what it did.

```
"Show me all users who signed up last month and made at least 2 purchases"
       ↓
SELECT u.id, u.name, u.email, u.created_at
FROM users u
WHERE u.created_at >= DATE_TRUNC('month', NOW() - INTERVAL '1 month')
  AND u.created_at < DATE_TRUNC('month', NOW())
  AND (
    SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id
  ) >= 2
LIMIT 100;
       ↓
[ 12 rows · 43ms · users, orders ]
```

## Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| AI | Anthropic Claude (claude-opus-4-5) |
| Validation | Zod |

---

## Setup

### Prerequisites
- Node.js 18+
- PostgreSQL running locally (or a hosted DB like Supabase / Railway / Neon)
- Anthropic API key → [console.anthropic.com](https://console.anthropic.com)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/querymind_db"
GROQ_API_KEY="gsk_your_key_here"
```

### 3. Set up the database

```bash
# Create tables from Prisma schema
npm run db:push

# Generate Prisma client
npm run db:generate

# Seed with demo data (50 users, 12 products, ~150 orders)
npm run db:seed
```

### 4. Run

```bash
npm run dev
# → http://localhost:3000
```

---

## Project Structure

```
querymind/
├── prisma/
│   ├── schema.prisma          # DB models — edit this for your own database
│   └── seed.ts                # Demo data seeder
│
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── schema/        # GET  /api/schema        → live DB schema
│   │   │   ├── generate-sql/  # POST /api/generate-sql  → Claude generates SQL
│   │   │   └── execute-query/ # POST /api/execute-query → runs SQL on DB
│   │   ├── layout.tsx
│   │   └── page.tsx
│   │
│   ├── components/
│   │   ├── QueryMind.tsx       # Main UI component
│   │   └── QueryMind.module.css
│   │
│   ├── lib/
│   │   ├── anthropic.ts        # Claude client + prompt builder
│   │   ├── prisma.ts           # Singleton Prisma client
│   │   ├── schema.ts           # Live schema introspection
│   │   └── sql-validator.ts    # SQL safety layer
│   │
│   └── types/
│       └── index.ts            # Shared TypeScript types
```

---

## How It Works

### Request Flow

```
User types question
      ↓
POST /api/generate-sql
  → getDatabaseSchema()       reads information_schema (cached 60s)
  → schemaToPromptString()    converts schema to CREATE TABLE format
  → anthropic.messages.create() calls Claude with schema + question
  → returns { sql, explanation, tablesUsed, confidence }
      ↓
POST /api/execute-query
  → validateSQL()             blocks mutations, injection patterns
  → enforceLimitClause()      caps results at MAX_QUERY_ROWS
  → prisma.$queryRawUnsafe()  executes against real PostgreSQL
  → returns { rows, columns, executionMs, rowCount }
      ↓
UI renders SQL tab + Results tab + Explanation tab
```

### Schema Introspection

The schema introspection in `src/lib/schema.ts` uses raw SQL against PostgreSQL's `information_schema` to discover:
- All tables in the `public` schema
- Column names, types, and nullability
- Primary keys and foreign key relationships
- Approximate row counts from `pg_stat_user_tables`

This means QueryMind works with **any PostgreSQL database** — just point `DATABASE_URL` at it and it figures out the structure automatically.

### Prompt Engineering

The Claude prompt in `src/lib/anthropic.ts` uses a few key techniques:

**Schema injection** — The full schema is converted to `CREATE TABLE` DDL format and included in every request. This gives Claude full context about available tables, column types, and relationships.

**Structured output** — Claude is instructed to respond only with JSON, never with markdown or prose. This makes parsing reliable without regex hacks.

**Query constraints** — The system prompt explicitly tells Claude to:
  - Only write SELECT queries
  - Always include a LIMIT clause
  - Use proper PostgreSQL date functions
  - Format SQL with consistent indentation
  - Flag low-confidence answers in a `warnings` field

### SQL Safety

`src/lib/sql-validator.ts` runs before every query execution:

1. Requires the query to start with `SELECT` or `WITH`
2. Blocks a list of dangerous keywords (`DROP`, `DELETE`, `UPDATE`, `INSERT`, `ALTER`, `TRUNCATE`, `GRANT`, `REVOKE`, `COPY`, `pg_read_file`, etc.)
3. Checks for injection patterns (stacked queries, `OR 1=1`, etc.)
4. Injects a `LIMIT` clause if Claude forgot to include one

**For production**, create a read-only PostgreSQL user:

```sql
CREATE USER querymind_reader WITH PASSWORD 'your_password';
GRANT CONNECT ON DATABASE your_db TO querymind_reader;
GRANT USAGE ON SCHEMA public TO querymind_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO querymind_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO querymind_reader;
```

Then use that user in `DATABASE_URL`.

---

## Using Your Own Database

1. Update `DATABASE_URL` to point at your database
2. Run `npm run db:pull` to import your existing schema into Prisma
3. Run `npm run db:generate` to regenerate the Prisma client
4. That's it — QueryMind auto-discovers your tables on startup

No code changes needed. The schema introspection reads `information_schema` directly, so it works with any PostgreSQL database structure.

---

## API Reference

### `GET /api/schema`
Returns the live database schema.

**Response:**
```json
{
  "tables": [
    {
      "name": "users",
      "rowCount": 50,
      "columns": [
        { "name": "id", "type": "int", "isPrimaryKey": true, "isForeignKey": false, "isNullable": false }
      ]
    }
  ],
  "fetchedAt": "2024-01-15T10:30:00.000Z"
}
```

### `POST /api/generate-sql`
Converts a natural language question to SQL using Claude.

**Request:**
```json
{ "question": "Show me users who signed up last month" }
```

**Response:**
```json
{
  "sql": "SELECT id, name, email, created_at\nFROM users\nWHERE created_at >= DATE_TRUNC('month', NOW() - INTERVAL '1 month')\n  AND created_at < DATE_TRUNC('month', NOW())\nLIMIT 100;",
  "explanation": [
    { "step": "Select user fields", "detail": "Fetches the id, name, email, and signup date for each matching user.", "clause": "SELECT" },
    { "step": "Filter by last month", "detail": "Uses DATE_TRUNC to get the exact start and end of last calendar month.", "clause": "WHERE" }
  ],
  "estimatedRows": 8,
  "queryType": "SELECT",
  "tablesUsed": ["users"],
  "confidence": "high"
}
```

### `POST /api/execute-query`
Validates and executes a SQL query.

**Request:**
```json
{ "sql": "SELECT id, name FROM users LIMIT 10;" }
```

**Response:**
```json
{
  "rows": [{ "id": 1, "name": "Arjun Sharma" }],
  "columns": ["id", "name"],
  "rowCount": 10,
  "executionMs": 23
}
```

---

## Extending QueryMind

### Add query history persistence
Replace the in-memory `useState` history in `QueryMind.tsx` with a `query_history` table. Create the model in `schema.prisma`, add a `POST /api/history` route, and fetch it on mount.

### Add natural language filters
Add a "refine results" input that appears after a query runs. Feed the previous SQL + new instruction back to Claude: *"now filter that to only show orders above ₹500"*.

### Stream the SQL as it generates
Switch from `anthropic.messages.create()` to `anthropic.messages.stream()` in `src/lib/anthropic.ts`. Pipe the stream through a `ReadableStream` in the API route and consume it with `EventSource` on the frontend.

### Support multiple databases
Add a `connections` table to store connection strings. Pass the selected connection URL into `getDatabaseSchema()` and use a dynamic Prisma client instead of the singleton.

---

## Scripts

```bash
npm run dev          # Start dev server
npm run build        # Production build
npm run db:push      # Sync schema.prisma → database
npm run db:pull      # Sync database → schema.prisma
npm run db:generate  # Regenerate Prisma client after schema change
npm run db:studio    # Open Prisma Studio (GUI for your DB)
npm run db:seed      # Load demo data
```
