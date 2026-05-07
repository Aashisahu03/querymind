'@ | Out-File -FilePath src\types\index.ts -Encoding utf8'
export interface SchemaColumn {
    name: string;
    type: string;
    isNullable: boolean;
    isPrimaryKey: boolean;
    isForeignKey: boolean;
    references?: { table: string; column: string };
}

export interface SchemaTable {
    name: string;
    columns: SchemaColumn[];
    rowCount?: number;
}

export interface DatabaseSchema {
    tables: SchemaTable[];
    fetchedAt: string;
}

export interface GenerateSQLRequest {
    question: string;
    schema: DatabaseSchema;
}

export interface ExplanationStep {
    step: string;
    detail: string;
    clause?: string;
}

export interface GenerateSQLResponse {
    sql: string;
    explanation: ExplanationStep[];
    estimatedRows: number;
    queryType: "SELECT" | "INSERT" | "UPDATE" | "DELETE" | "OTHER";
    tablesUsed: string[];
    confidence: "high" | "medium" | "low";
    warnings?: string[];
}

export interface ExecuteQueryRequest {
    sql: string;
}

export interface ExecuteQueryResponse {
    rows: Record<string, unknown>[];
    rowCount: number;
    executionMs: number;
    columns: string[];
}

export interface QueryHistoryItem {
    id: string;
    question: string;
    sql: string;
    explanation: ExplanationStep[];
    rows: Record<string, unknown>[];
    rowCount: number;
    executionMs: number;
    columns: string[];
    queryType: string;
    tablesUsed: string[];
    warnings?: string[];
    timestamp: Date;
    status: "success" | "error";
    error?: string;
}
'@ | Out-File -FilePath src\types\index.ts -Encoding utf8'