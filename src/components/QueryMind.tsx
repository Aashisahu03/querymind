"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import type {
  DatabaseSchema,
  GenerateSQLResponse,
  ExecuteQueryResponse,
  QueryHistoryItem,
} from "../types";
import styles from "./QueryMind.module.css";

// ─── Sub-components ───────────────────────────────────────────────────────────

function SchemaPanel({ schema }: { schema: DatabaseSchema | null }) {
  const [openTables, setOpenTables] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (schema?.tables.length) {
      setOpenTables(new Set([schema.tables[0].name]));
    }
  }, [schema]);

  const toggle = (name: string) =>
    setOpenTables((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });

  if (!schema) {
    return (
      <div className={styles.schemaLoading}>
        <div className={styles.shimmer} style={{ height: 16, width: "60%" }} />
        <div className={styles.shimmer} style={{ height: 16, width: "80%" }} />
        <div className={styles.shimmer} style={{ height: 16, width: "40%" }} />
      </div>
    );
  }

  const TABLE_COLORS = [
    "#1D9E75", "#185FA5", "#D85A30", "#BA7517",
    "#7F77DD", "#D4537E", "#378ADD", "#639922",
  ];

  return (
    <div className={styles.schemaList}>
      {schema.tables.map((table, i) => {
        const isOpen = openTables.has(table.name);
        const color = TABLE_COLORS[i % TABLE_COLORS.length];
        return (
          <div key={table.name} className={styles.tableCard}>
            <button
              className={styles.tableHeader}
              onClick={() => toggle(table.name)}
            >
              <span
                className={styles.tableDot}
                style={{ background: color }}
              />
              <span className={styles.tableName}>{table.name}</span>
              {table.rowCount !== undefined && (
                <span className={styles.rowCount}>
                  {table.rowCount.toLocaleString()} rows
                </span>
              )}
              <svg
                className={styles.chevron}
                style={{ transform: isOpen ? "rotate(180deg)" : "" }}
                viewBox="0 0 12 12"
                fill="none"
              >
                <path
                  d="M3 4.5l3 3 3-3"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
            </button>
            {isOpen && (
              <div className={styles.colList}>
                {table.columns.map((col) => (
                  <div key={col.name} className={styles.colRow}>
                    <span className={styles.colName}>{col.name}</span>
                    {col.isPrimaryKey && (
                      <span className={styles.pkBadge}>PK</span>
                    )}
                    {col.isForeignKey && (
                      <span className={styles.fkBadge}>FK</span>
                    )}
                    <span className={styles.colType}>{col.type}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ResultBlock({ item }: { item: QueryHistoryItem }) {
  const [tab, setTab] = useState<"sql" | "results" | "explain">("sql");
  const [copied, setCopied] = useState(false);

  const copySql = () => {
    navigator.clipboard.writeText(item.sql).catch(() => { });
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const highlightSQL = (sql: string) => {
    return sql
      .replace(
        /\b(SELECT|FROM|WHERE|JOIN|LEFT JOIN|RIGHT JOIN|INNER JOIN|ON|GROUP BY|ORDER BY|HAVING|LIMIT|OFFSET|AS|AND|OR|NOT|IN|BETWEEN|LIKE|IS NULL|IS NOT NULL|COUNT|SUM|AVG|MIN|MAX|DISTINCT|WITH|UNION|CASE|WHEN|THEN|ELSE|END|BY|DESC|ASC|RETURNING|DATE_TRUNC|INTERVAL|NOW|CAST|COALESCE|NULLIF)\b/g,
        '<span class="kw">$1</span>'
      )
      .replace(/'([^']*)'/g, '<span class="str">\'$1\'</span>')
      .replace(/\b(\d+)\b/g, '<span class="num">$1</span>');
  };

  return (
    <div className={styles.resultBlock}>
      {item.status === "error" ? (
        <div className={styles.errorBox}>
          <strong>Query failed:</strong> {item.error}
          {item.sql && (
            <pre className={styles.errorSql}>{item.sql}</pre>
          )}
        </div>
      ) : (
        <>
          <div className={styles.resultTabs}>
            {(["sql", "results", "explain"] as const).map((t) => (
              <button
                key={t}
                className={`${styles.resultTab} ${tab === t ? styles.activeTab : ""}`}
                onClick={() => setTab(t)}
              >
                {t === "results" ? `Results (${item.rowCount})` : t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
            <div className={styles.tabSpacer} />
            <span className={styles.execTime}>{item.executionMs}ms</span>
          </div>

          {tab === "sql" && (
            <div className={styles.tabPane}>
              <div className={styles.questionTag}>"{item.question}"</div>
              <div className={styles.sqlWrap}>
                <button className={styles.copyBtn} onClick={copySql}>
                  {copied ? "Copied!" : "Copy"}
                </button>
                <pre
                  className={styles.sqlBlock}
                  dangerouslySetInnerHTML={{ __html: highlightSQL(item.sql) }}
                />
              </div>
              {item.warnings && item.warnings.length > 0 && (
                <div className={styles.warningBox}>
                  {item.warnings.map((w, i) => (
                    <div key={i}>⚠ {w}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "results" && (
            <div className={styles.tabPane}>
              {item.rows.length === 0 ? (
                <div className={styles.noRows}>No rows returned</div>
              ) : (
                <div className={styles.tableWrap}>
                  <table className={styles.dataTable}>
                    <thead>
                      <tr>
                        {item.columns.map((c) => (
                          <th key={c}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {item.rows.map((row, i) => (
                        <tr key={i}>
                          {item.columns.map((c) => (
                            <td key={c}>
                              {row[c] == null ? (
                                <span className={styles.nullVal}>null</span>
                              ) : typeof row[c] === "object" ? (
                                JSON.stringify(row[c])
                              ) : (
                                String(row[c])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === "explain" && (
            <div className={styles.tabPane}>
              <div className={styles.explainList}>
                {item.explanation.map((step, i) => (
                  <div key={i} className={styles.explainStep}>
                    <div className={styles.stepNum}>{i + 1}</div>
                    <div>
                      <div className={styles.stepTitle}>
                        {step.step}
                        {step.clause && (
                          <span className={styles.clauseBadge}>
                            {step.clause}
                          </span>
                        )}
                      </div>
                      <div className={styles.stepDetail}>{step.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className={styles.resultMeta}>
            <span
              className={styles.metaDot}
              style={{
                background:
                  item.rowCount > 0 ? "#1D9E75" : "#888",
              }}
            />
            {item.rowCount} rows · {item.queryType} ·{" "}
            {item.tablesUsed.join(", ")}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function QueryMind() {
  const [schema, setSchema] = useState<DatabaseSchema | null>(null);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [history, setHistory] = useState<QueryHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Load schema on mount
  useEffect(() => {
    fetch("/api/schema")
      .then((r) => r.json())
      .then((data) => {
        if (data.error) setSchemaError(data.error);
        else setSchema(data);
      })
      .catch(() => setSchemaError("Could not connect to database"));
  }, []);

  const runQuery = useCallback(async () => {
    const q = question.trim();
    if (!q || loading) return;

    setLoading(true);

    try {
      // Step 1: Generate SQL from natural language
      const genRes = await fetch("/api/generate-sql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const genData: GenerateSQLResponse & { error?: string } =
        await genRes.json();

      if (!genRes.ok || genData.error) {
        setHistory((prev) => [
          {
            id: crypto.randomUUID(),
            question: q,
            sql: "",
            explanation: [],
            rows: [],
            rowCount: 0,
            executionMs: 0,
            columns: [],
            queryType: "SELECT",
            tablesUsed: [],
            timestamp: new Date(),
            status: "error",
            error: genData.error ?? "SQL generation failed",
          },
          ...prev,
        ]);
        return;
      }

      // Step 2: Execute the generated SQL
      const execRes = await fetch("/api/execute-query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sql: genData.sql }),
      });
      const execData: ExecuteQueryResponse & { error?: string; detail?: string } =
        await execRes.json();

      if (!execRes.ok || execData.error) {
        setHistory((prev) => [
          {
            id: crypto.randomUUID(),
            question: q,
            sql: genData.sql,
            explanation: genData.explanation,
            rows: [],
            rowCount: 0,
            executionMs: 0,
            columns: [],
            queryType: genData.queryType,
            tablesUsed: genData.tablesUsed,
            warnings: genData.warnings,
            timestamp: new Date(),
            status: "error",
            error: execData.detail ?? execData.error ?? "Execution failed",
          },
          ...prev,
        ]);
        return;
      }

      // Success
      setHistory((prev) => [
        {
          id: crypto.randomUUID(),
          question: q,
          sql: genData.sql,
          explanation: genData.explanation,
          rows: execData.rows,
          rowCount: execData.rowCount,
          executionMs: execData.executionMs,
          columns: execData.columns,
          queryType: genData.queryType,
          tablesUsed: genData.tablesUsed,
          warnings: genData.warnings,
          timestamp: new Date(),
          status: "success",
        },
        ...prev,
      ]);

      setQuestion("");
    } finally {
      setLoading(false);
    }
  }, [question, loading]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) runQuery();
  };

  const EXAMPLE_QUERIES = [
    "Show me users who signed up last month",
    "Top 5 products by total revenue",
    "Users with more than 2 orders",
    "Average order value by country",
    "Pending orders older than 7 days",
    "Total sales per product category",
  ];

  return (
    <div className={styles.app}>
      {/* Header */}
      <header className={styles.header}>
        <div className={styles.logo}>
          <div className={styles.logoIcon}>
            <svg viewBox="0 0 16 16" fill="none">
              <circle cx="8" cy="8" r="6" stroke="white" strokeWidth="1.5" />
              <path
                d="M5 8h6M8 5v6"
                stroke="white"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
          QueryMind
          <span className={styles.nlBadge}>NL → SQL</span>
        </div>
        <div className={styles.headerRight}>
          {schemaError ? (
            <span className={styles.dbErrorBadge}>DB disconnected</span>
          ) : schema ? (
            <span className={styles.dbBadge}>
              {schema.tables.length} tables · connected
            </span>
          ) : (
            <span className={styles.dbBadge}>connecting…</span>
          )}
        </div>
      </header>

      <div className={styles.body}>
        {/* Sidebar */}
        <aside className={styles.sidebar}>
          <div className={styles.sidebarTitle}>Schema</div>
          {schemaError ? (
            <div className={styles.schemaError}>{schemaError}</div>
          ) : (
            <SchemaPanel schema={schema} />
          )}
        </aside>

        {/* Main panel */}
        <main className={styles.main}>
          {/* Query input */}
          <div className={styles.queryArea}>
            <div className={styles.queryLabel}>Ask in plain English</div>
            <div className={styles.inputRow}>
              <textarea
                ref={textareaRef}
                className={styles.queryInput}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder='e.g. "Show me all users who signed up last month and made at least 2 purchases"'
                rows={3}
              />
              <button
                className={styles.runBtn}
                onClick={runQuery}
                disabled={loading || !question.trim()}
              >
                {loading ? (
                  <div className={styles.spinner} />
                ) : (
                  <svg viewBox="0 0 24 24" fill="none">
                    <path d="M5 3l14 9-14 9V3z" fill="white" />
                  </svg>
                )}
                {loading ? "Running…" : "Run"}
              </button>
            </div>
            <div className={styles.examples}>
              {EXAMPLE_QUERIES.map((q) => (
                <button
                  key={q}
                  className={styles.exampleChip}
                  onClick={() => setQuestion(q)}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Results */}
          <div className={styles.results}>
            {loading && (
              <div className={styles.loadingBar}>
                <div className={styles.loadingFill} />
              </div>
            )}
            {history.length === 0 && !loading && (
              <div className={styles.emptyState}>
                <div className={styles.emptyIcon}>
                  <svg viewBox="0 0 24 24" fill="none">
                    <path
                      d="M3 12h18M3 6h18M3 18h18"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <h3>Ask anything about your data</h3>
                <p>
                  Type a question above or click an example. QueryMind will
                  write the SQL, run it, and explain what it did.
                </p>
              </div>
            )}
            {history.map((item) => (
              <ResultBlock key={item.id} item={item} />
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
