import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateSQL } from "../../../lib/anthropic";
import { getDatabaseSchema } from "../../../lib/schema";

const RequestSchema = z.object({ question: z.string().min(3).max(500) });

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => null);
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

    try {
        const schema = await getDatabaseSchema();
        const result = await generateSQL(parsed.data.question, schema);
        return NextResponse.json(result);
    } catch (error) {
        console.error("GENERATE SQL ERROR:", error instanceof Error ? error.message : String(error));
        return NextResponse.json(
            { error: "Failed to generate SQL", detail: error instanceof Error ? error.message : String(error) },
            { status: 500 }
        );
    }
}
