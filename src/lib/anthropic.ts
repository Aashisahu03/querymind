import Groq from "groq-sdk";
import { schemaToPromptString } from "./schema";
import type { DatabaseSchema, GenerateSQLResponse } from "../types/index";

export const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
});

const SYSTEM_PROMPT = `You are QueryMind, an expert PostgreSQL assistant. Convert natural language to SQL.

CRITICAL: Respond ONLY with a single-line JSON object. No newlines inside the JSON. No markdown. No backticks.

Rules for SQL:
- Only SELECT queries
- Always use table aliases
- Always include LIMIT 100
- Use PostgreSQL date functions (NOW(), INTERVAL, DATE_TRUNC)
- Write SQL on a single line using spaces, not newlines

Response format (everything on ONE line):
{"sql":"SELECT u.id, u.name FROM users u WHERE u.created_at >= NOW() LIMIT 100","explanation":[{"step":"Select users","detail":"Fetches id and name from the users table","clause":"SELECT"},{"step":"Filter by date","detail":"Only returns users created recently","clause":"WHERE"}],"estimatedRows":10,"queryType":"SELECT","tablesUsed":["users"],"confidence":"high","warnings":[]}`;
export async function generateSQL(
    question: string,
    schema: DatabaseSchema
): Promise<GenerateSQLResponse> {
    const schemaString = schemaToPromptString(schema);

    let response: any;
    try {
        response = await groq.chat.completions.create({
            model: "llama-3.1-8b-instant",
            max_tokens: 4000,
            temperature: 0.1,
            messages: [
                { role: "system", content: SYSTEM_PROMPT },
                { role: "user", content: `DATABASE SCHEMA:\n${schemaString}\n\nQUESTION: ${question}` },
            ],
        });
    } catch (err) {
        console.error("GROQ API ERROR:", JSON.stringify(err, Object.getOwnPropertyNames(err), 2));
        throw new Error(`GROQ API request failed: ${err instanceof Error ? err.message : String(err)}`);
    }

    const rawText = response.choices[0]?.message?.content ?? "";

    // Extract JSON object from response robustly
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
        throw new Error(`No JSON found in response: ${rawText.slice(0, 200)}`);
    }
    const clean = jsonMatch[0];

    let parsed: GenerateSQLResponse;
    try {
        parsed = JSON.parse(clean);
    } catch {
        // Try to fix truncated JSON by extracting just sql field
        const sqlMatch = rawText.match(/"sql"\s*:\s*"([\s\S]*?)"\s*,\s*"/);
        if (sqlMatch) {
            parsed = {
                sql: sqlMatch[1].replace(/\\n/g, "\n"),
                explanation: [{ step: "Query generated", detail: "See SQL tab for the generated query." }],
                estimatedRows: 100,
                queryType: "SELECT",
                tablesUsed: [],
                confidence: "medium",
                warnings: ["Response was truncated — explanation unavailable."],
            } as GenerateSQLResponse;
        } else {
            throw new Error(`Model returned invalid JSON: ${clean.slice(0, 200)}`);
        }
    }

    if (!parsed.sql || !Array.isArray(parsed.explanation)) {
        throw new Error("Response missing required fields");
    }

    return parsed;
}