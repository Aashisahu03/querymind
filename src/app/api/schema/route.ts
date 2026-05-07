import { NextResponse } from "next/server";
import { getDatabaseSchema } from "../../../lib/schema";

export async function GET() {
    try {
        const schema = await getDatabaseSchema();
        return NextResponse.json(schema);
    } catch (error) {
        return NextResponse.json(
            { error: "Failed to fetch schema", detail: error instanceof Error ? error.message : String(error) },
            { status: 500 }
        );
    }
}