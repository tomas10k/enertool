// Parses the migrations, in order, for everything the anon role can read:
// column limited grants (merged across migrations, minus revokes and dropped
// columns), any whole table grants, and `to anon` policies.

const STATEMENT =
  /grant select \(([^)]+)\)\s+on public\.(\w+) to anon|revoke select \(([^)]+)\)\s+on public\.(\w+) from anon|alter table public\.(\w+) drop column (?:if exists )?(\w+)/gi;
const TABLE_GRANT = /grant (?:select|all|insert|update|delete)(?! \()[^;]*?on (?:table )?public\.(\w+)[^;]*to anon/gi;
const ANON_POLICY = /create policy \w+ on public\.(\w+) for (\w+) to anon/gi;

export interface AnonExposure {
  columns: Record<string, string[]>;
  wholeTableGrants: string[];
  policies: Record<string, string[]>;
}

const split = (list: string) => list.split(",").map((c) => c.trim()).filter(Boolean);

export function anonExposure(sqlFiles: string[]): AnonExposure {
  const sql = sqlFiles.join("\n");
  const sets: Record<string, Set<string>> = {};

  for (const m of sql.matchAll(STATEMENT)) {
    if (m[1] && m[2]) split(m[1]).forEach((c) => (sets[m[2]!] ??= new Set()).add(c));
    else if (m[3] && m[4]) split(m[3]).forEach((c) => sets[m[4]!]?.delete(c));
    else if (m[5] && m[6]) sets[m[5]]?.delete(m[6]);
  }

  const columns: Record<string, string[]> = {};
  for (const [table, set] of Object.entries(sets)) columns[table] = [...set].sort();

  const wholeTableGrants = [...sql.matchAll(TABLE_GRANT)].map((m) => m[1]!);
  const policies: Record<string, string[]> = {};
  for (const m of sql.matchAll(ANON_POLICY)) (policies[m[1]!] ??= []).push(m[2]!);
  return { columns, wholeTableGrants, policies };
}
