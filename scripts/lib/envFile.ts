import { readFileSync, writeFileSync } from "node:fs";

/**
 * Sets KEY=value in .env.local (replacing an existing line or appending).
 * The value is written to disk only; callers must never print it.
 */
export function setEnvValue(key: string, value: string, file = ".env.local"): void {
  if (!/^[A-Z0-9_]+$/.test(key)) throw new Error(`Bad env key: ${key}`);
  if (/[\r\n]/.test(value)) throw new Error("Env value must be a single line");
  const lines = readFileSync(file, "utf8").split("\n");
  const idx = lines.findIndex((l) => l.startsWith(`${key}=`));
  if (idx >= 0) lines[idx] = `${key}=${value}`;
  else {
    while (lines.length && lines[lines.length - 1] === "") lines.pop();
    lines.push(`${key}=${value}`, "");
  }
  writeFileSync(file, lines.join("\n"), { mode: 0o600 });
}
