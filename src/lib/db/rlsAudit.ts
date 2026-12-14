// Static audit of the SQL migrations: every public table must have RLS enabled.
// Used by the unit test (CI) and by scripts/check-rls.ts (live check).

const TABLE_DDL = /(create|drop) table (?:if (?:not )?exists )?public\.(\w+)/gi;
const ENABLE_RLS = /alter table public\.(\w+) enable row level security/gi;
const LOOP_ARRAY = /foreach \w+ in array array\[([^\]]+)\] loop([\s\S]*?)end loop/gi;

export interface RlsAudit {
  tables: string[];
  missingRls: string[];
}

export function auditRls(sqlFiles: string[]): RlsAudit {
  const tables = new Set<string>();
  const enabled = new Set<string>();

  for (const sql of sqlFiles) {
    // Migrations run in order: a later drop removes the table, a later create brings it back.
    for (const m of sql.matchAll(TABLE_DDL)) {
      if (m[1]!.toLowerCase() === "drop") tables.delete(m[2]!);
      else tables.add(m[2]!);
    }
    for (const m of sql.matchAll(ENABLE_RLS)) enabled.add(m[1]!);
    for (const m of sql.matchAll(LOOP_ARRAY)) {
      const list = m[1] ?? "";
      const body = m[2] ?? "";
      if (!/enable row level security/i.test(body)) continue;
      for (const name of list.matchAll(/'(\w+)'/g)) enabled.add(name[1]!);
    }
  }

  const sorted = [...tables].sort();
  return { tables: sorted, missingRls: sorted.filter((t) => !enabled.has(t)) };
}
