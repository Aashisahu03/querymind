// src/lib/schema.ts
// Introspects the live PostgreSQL database schema using information_schema.
// This is the core of what makes QueryMind "connect your own database" —
// it reads the real table/column structure and feeds it into the prompt.

import { prisma } from "./src/lib/prisma";
import type { DatabaseSchema, SchemaTable, SchemaColumn } from "@/types";

// Cache schema for 60s to avoid hammering the DB on every keystroke
let schemaCache: { data: DatabaseSchema; expiresAt: number } | null = null;

export async function getDatabaseSchema(): Promise<DatabaseSchema> {
  // Return cached schema if fresh
  if (schemaCache && Date.now() < schemaCache.expiresAt) {
    return schemaCache.data;
  }

  // Fetch all columns for tables in the public schema
  const columns = await prisma.$queryRaw<
    Array<{
      table_name: string;
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>
  >`
    SELECT
      c.table_name,
      c.column_name,
      c.data_type,
      c.is_nullable,
      c.column_default
    FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.table_name NOT IN ('_prisma_migrations')
    ORDER BY c.table_name, c.ordinal_position
  `;

  // Fetch primary keys
  const primaryKeys = await prisma.$queryRaw<Array<Record<string, string>>>`
    SELECT
      tc.table_name,
      kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    WHERE tc.constraint_type = 'PRIMARY KEY'
      AND tc.table_schema = 'public'
  `;

  // Fetch foreign keys
  const foreignKeys = await prisma.$queryRaw<
    Array<{
      table_name: string;
      column_name: string;
      foreign_table_name: string;
      foreign_column_name: string;
    }>
  >`
    SELECT
      kcu.table_name,
      kcu.column_name,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name
    FROM information_schema.table_constraints AS tc
    JOIN information_schema.key_column_usage AS kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage AS ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND tc.table_schema = 'public'
  `;

  // Approximate row counts (fast, uses pg stats)
  const rowCounts = await prisma.$queryRaw<
    Array<{ table_name: string; row_count: bigint }>
  >`
    SELECT
      relname AS table_name,
      n_live_tup AS row_count
    FROM pg_stat_user_tables
    WHERE schemaname = 'public'
  `;

  // Build lookup maps
 const pkSet = new Set(
    primaryKeys.map((pk: Record<string, string>) => `${pk.table_name}.${pk.column_name}`)
  );
 const fkMap = new Map(
    foreignKeys.map((fk: Record<string, string>) => [
      `${fk.table_name}.${fk.column_name}`,
      { table: fk.foreign_table_name, column: fk.foreign_column_name },
    ])
  );
  const rowCountMap = new Map<string, number>(
    rowCounts.map((r) => [r.table_name, Number(r.row_count)])
  );

  // Group columns by table
  const tableMap = new Map<string, SchemaColumn[]>();
  for (const col of columns) {
    if (!tableMap.has(col.table_name)) tableMap.set(col.table_name, []);
    const fkRef = fkMap.get(`${col.table_name}.${col.column_name}`);
    tableMap.get(col.table_name)!.push({
      name: col.column_name,
      type: normalizeType(col.data_type),
      isNullable: col.is_nullable === "YES",
      isPrimaryKey: pkSet.has(`${col.table_name}.${col.column_name}`),
      isForeignKey: fkMap.has(`${col.table_name}.${col.column_name}`),
      references: fkRef,
    });
  }

  const tables: SchemaTable[] = Array.from(tableMap.entries()).map(
    ([name, cols]) => ({
      name,
      columns: cols,
      rowCount: rowCountMap.get(name),
    })
  );

  const schema: DatabaseSchema = {
    tables,
    fetchedAt: new Date().toISOString(),
  };

  // Cache for 60 seconds
  schemaCache = { data: schema, expiresAt: Date.now() + 60_000 };
  return schema;
}

// Normalize verbose PostgreSQL types to clean names
function normalizeType(pgType: string): string {
  const map: Record<string, string> = {
    "character varying": "varchar",
    "character": "char",
    "integer": "int",
    "bigint": "bigint",
    "smallint": "smallint",
    "numeric": "decimal",
    "double precision": "float",
    "boolean": "boolean",
    "timestamp without time zone": "timestamp",
    "timestamp with time zone": "timestamptz",
    "date": "date",
    "text": "text",
    "jsonb": "jsonb",
    "json": "json",
    "uuid": "uuid",
  };
  return map[pgType] ?? pgType;
}

// Convert schema to a clean string for the Claude prompt
export function schemaToPromptString(schema: DatabaseSchema): string {
  return schema.tables
    .map((table) => {
      const cols = table.columns
        .map((c) => {
          let desc = `  ${c.name} ${c.type}`;
          if (c.isPrimaryKey) desc += " PRIMARY KEY";
          if (c.isForeignKey && c.references)
            desc += ` REFERENCES ${c.references.table}(${c.references.column})`;
          if (!c.isNullable && !c.isPrimaryKey) desc += " NOT NULL";
          return desc;
        })
        .join(",\n");
      const rowHint = table.rowCount
        ? ` -- ~${table.rowCount.toLocaleString()} rows`
        : "";
      return `CREATE TABLE ${table.name} (${rowHint}\n${cols}\n);`;
    })
    .join("\n\n");
}
