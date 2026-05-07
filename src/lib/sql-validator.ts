export interface ValidationResult {
    valid: boolean;
    error?: string;
}

const BLOCKED_KEYWORDS = [
    "DROP", "DELETE", "UPDATE", "INSERT", "ALTER", "CREATE", "TRUNCATE",
    "GRANT", "REVOKE", "EXEC", "EXECUTE", "pg_sleep", "pg_read_file", "pg_write_file", "COPY",
];

const INJECTION_PATTERNS = [
    /;\s*SELECT/i,
    /;\s*DROP/i,
    /UNION\s+ALL\s+SELECT/i,
    /1\s*=\s*1/,
    /OR\s+1\s*=\s*1/i,
];

export function validateSQL(sql: string): ValidationResult {
    if (!sql || sql.trim().length === 0) {
        return { valid: false, error: "SQL query is empty" };
    }

    const upper = sql.toUpperCase().trim();

    if (!upper.startsWith("SELECT") && !upper.startsWith("WITH")) {
        return { valid: false, error: "Only SELECT queries are allowed. QueryMind is read-only." };
    }

    for (const keyword of BLOCKED_KEYWORDS) {
        const pattern = new RegExp(`\\b${keyword}\\b`, "i");
        if (pattern.test(sql)) {
            return { valid: false, error: `Blocked keyword "${keyword}" detected.` };
        }
    }

    for (const pattern of INJECTION_PATTERNS) {
        if (pattern.test(sql)) {
            return { valid: false, error: "Potentially unsafe SQL pattern detected." };
        }
    }

    return { valid: true };
}

export function enforceLimitClause(sql: string, maxRows = 100): string {
    const upper = sql.toUpperCase();
    if (!upper.includes("LIMIT")) {
        return sql.trimEnd().replace(/;?\s*$/, "") + `\nLIMIT ${maxRows};`;
    }
    return sql;
}
