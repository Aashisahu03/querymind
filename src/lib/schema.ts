import { prisma } from "./prisma";
import type { DatabaseSchema, SchemaTable, SchemaColumn } from "../types";

let schemaCache: { data: DatabaseSchema; expiresAt: number } | null = null;

type ColumnRow = { table_name: string; column_name: string; data_type: string; is_nullable: string };
type PrimaryKeyRow = { table_name: string; column_name: string };
type ForeignKeyRow = { table_name: string; column_name: string; foreign_table_name: string; foreign_column_name: string };
type RowCountRow = { table_name: string; row_count: bigint };

export async function getDatabaseSchema(): Promise<DatabaseSchema> {
    if (schemaCache && Date.now() < schemaCache.expiresAt) {
        return schemaCache.data;
    }

    const columns = await prisma.$queryRaw<Array<ColumnRow>>`
        SELECT c.table_name, c.column_name, c.data_type, c.is_nullable
        FROM information_schema.columns c
        WHERE c.table_schema = 'public'
          AND c.table_name NOT IN ('_prisma_migrations')
        ORDER BY c.table_name, c.ordinal_position
    `;

    const primaryKeys = await prisma.$queryRaw<Array<PrimaryKeyRow>>`
        SELECT tc.table_name, kcu.column_name
        FROM information_schema.table_constraints tc
        JOIN information_schema.key_column_usage kcu
          ON tc.constraint_name = kcu.constraint_name
        WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_schema = 'public'
    `;

    const foreignKeys = await prisma.$queryRaw<Array<ForeignKeyRow>>`
        SELECT kcu.table_name, kcu.column_name,
               ccu.table_name AS foreign_table_name, ccu.column_name AS foreign_column_name
        FROM information_schema.table_constraints AS tc
        JOIN information_schema.key_column_usage AS kcu ON tc.constraint_name = kcu.constraint_name
        JOIN information_schema.constraint_column_usage AS ccu ON ccu.constraint_name = tc.constraint_name
        WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
    `;

    const rowCounts = await prisma.$queryRaw<Array<RowCountRow>>`
        SELECT relname AS table_name, n_live_tup AS row_count
        FROM pg_stat_user_tables WHERE schemaname = 'public'
    `;

    const pkSet = new Set(
        primaryKeys.map((pk: PrimaryKeyRow) => `${pk.table_name}.${pk.column_name}`)
    );
    const fkMap = new Map<string, { table: string; column: string }>(
        foreignKeys.map((fk: ForeignKeyRow) => [
            `${fk.table_name}.${fk.column_name}`,
            { table: fk.foreign_table_name, column: fk.foreign_column_name },
        ])
    );
    const rowCountMap = new Map<string, number>(
        rowCounts.map((r: RowCountRow) => [r.table_name, Number(r.row_count)])
    );

    const typeMap: Record<string, string> = {
        "character varying": "varchar", "integer": "int", "bigint": "bigint",
        "numeric": "decimal", "boolean": "boolean",
        "timestamp without time zone": "timestamp", "text": "text",
        "jsonb": "jsonb", "uuid": "uuid",
    };

    const tableMap = new Map<string, SchemaColumn[]>();
    for (const col of columns) {
        if (!tableMap.has(col.table_name)) tableMap.set(col.table_name, []);
        const fkRef = fkMap.get(`${col.table_name}.${col.column_name}`);
        tableMap.get(col.table_name)!.push({
            name: col.column_name,
            type: typeMap[col.data_type] ?? col.data_type,
            isNullable: col.is_nullable === "YES",
            isPrimaryKey: pkSet.has(`${col.table_name}.${col.column_name}`),
            isForeignKey: fkMap.has(`${col.table_name}.${col.column_name}`),
            references: fkRef,
        });
    }

    const tables: SchemaTable[] = Array.from(tableMap.entries()).map(([name, cols]) => ({
        name, columns: cols, rowCount: rowCountMap.get(name),
    }));

    const schema: DatabaseSchema = { tables, fetchedAt: new Date().toISOString() };
    schemaCache = { data: schema, expiresAt: Date.now() + 60_000 };
    return schema;
}

export function schemaToPromptString(schema: DatabaseSchema): string {
    return schema.tables.map((table) => {
        const cols = table.columns.map((c) => {
            let desc = `  ${c.name} ${c.type}`;
            if (c.isPrimaryKey) desc += " PRIMARY KEY";
            if (c.isForeignKey && c.references)
                desc += ` REFERENCES ${c.references.table}(${c.references.column})`;
            if (!c.isNullable && !c.isPrimaryKey) desc += " NOT NULL";
            return desc;
        }).join(",\n");
        const rowHint = table.rowCount ? ` -- ~${table.rowCount.toLocaleString()} rows` : "";
        return `CREATE TABLE ${table.name} (${rowHint}\n${cols}\n);`;
    }).join("\n\n");
}