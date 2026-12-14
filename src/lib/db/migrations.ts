import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Reads every SQL migration in order. Node only (tests and scripts). */
export function readMigrations(root = process.cwd()): string[] {
  const dir = join(root, "supabase", "migrations");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => readFileSync(join(dir, f), "utf8"));
}
