// ─── QueryMind Types ──────────────────────────────────────────────────────────

export interface SchemaColumn {
  name: string
  type: string
  isNullable: boolean
  isPrimaryKey: boolean
  isForeignKey: boolean
  references?: { table: string; column: string }
}

export interface SchemaTable {
  name: string
  columns: SchemaColumn[]
  rowCount?: number
}

export interface DatabaseSchema {
  databaseName: string
  tables: SchemaTable[]
}

// What the AI returns
export interface GeneratedQuery {
  sql: string
  explanation: Array<{ step: string; detail: string }>
  queryType: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE' | 'OTHER'
  tablesUsed: string[]
  estimatedComplexity: 'simple' | 'moderate' | 'complex'
  warnings?: string[]
}

// Full result after execution
export interface QueryResult {
  query: GeneratedQuery
  rows: Record<string, unknown>[]
  rowCount: number
  executionMs: number
  truncated: boolean
}

export interface QueryError {
  type: 'generation_error' | 'execution_error' | 'validation_error'
  message: string
  details?: string
}

// API request/response shapes
export interface GenerateSqlRequest {
  question: string
  schema: DatabaseSchema
}

export interface ExecuteQueryRequest {
  sql: string
}
