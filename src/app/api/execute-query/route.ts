import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "../../../lib/prisma";
import { validateSQL, enforceLimitClause } from "../../../lib/sql-validator";

const MAX_ROWS = Number(process.env.MAX_QUERY_ROWS ?? 100);
const RequestSchema = z.object({ sql: z.string().min(10).max(5000) });

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => null);
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

    let { sql } = parsed.data;
    const validation = validateSQL(sql);
    if (!validation.valid) return NextResponse.json({ error: validation.error }, { status: 400 });

    sql = enforceLimitClause(sql, MAX_ROWS);
    const start = Date.now();

    try {
        const rows = await prisma.$queryRawUnsafe(sql) as Record<string, unknown>[];
        const executionMs = Date.now() - start;
        const serialized = JSON.parse(JSON.stringify(rows, (_, v) => typeof v === "bigint" ? v.toString() : v));
        const columns = serialized.length > 0 ? Object.keys(serialized[0]) : [];
        return NextResponse.json({ rows: serialized, rowCount: serialized.length, executionMs, columns });
    } catch (error) {
        return NextResponse.json(
            { error: "Query failed", detail: error instanceof Error ? error.message : String(error) },
            { status: 422 }
        );
    }
}