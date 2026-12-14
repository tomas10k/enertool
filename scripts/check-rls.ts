// Live RLS check against the linked Supabase project. Run after `supabase db push`
// and `npm run setup:owner`.
//  1. Static: every table in the migrations has RLS enabled.
//  2. Anon: private tables error; public tables show only visible fixture rows;
//     private columns of public tables cannot be selected.
//  3. Sessions: the owner reads its settings row; a non owner account reads nothing.
//
//   npm run check:rls

import { createClient } from "@supabase/supabase-js";
import { anonExposure } from "../src/lib/db/anonExposure.ts";
import { readMigrations } from "../src/lib/db/migrations.ts";
import { auditRls } from "../src/lib/db/rlsAudit.ts";
import { loadJobEnv, serviceClient } from "./lib/jobEnv.ts";
import { cleanupFixtures, PRIVATE_COLUMNS, seedFixtures, TAG, VISIBILITY_CASES } from "./lib/rlsFixtures.ts";

const env = loadJobEnv();
const sql = readMigrations();
const { tables, missingRls } = auditRls(sql);
const publicTables = new Set(Object.keys(anonExposure(sql).columns));
const service = serviceClient(env);
const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false },
});

let failed = false;
const report = (ok: boolean, line: string) => {
  if (!ok) failed = true;
  console.log(`[rls] ${ok ? "ok  " : "FAIL"} ${line}`);
};

report(missingRls.length === 0, `RLS enabled in migrations${missingRls.length ? `: missing ${missingRls.join(", ")}` : ""}`);

// 2a. Private tables: anon is denied outright.
for (const table of tables.filter((t) => !publicTables.has(t))) {
  const { error } = await anon.from(table).select("*").limit(1);
  report(!!error, `anon denied on private table ${table}`);
}

// 2b. Public tables: only visible rows, never private columns.
const { data: ownerRow } = await service.from("app_owner").select("user_id").limit(1).single();
if (!ownerRow) throw new Error("No app_owner row. Run npm run setup:owner first.");
try {
  await seedFixtures(service, ownerRow.user_id);
  for (const [table, col, filterCol, pattern] of VISIBILITY_CASES) {
    const { data, error } = await anon.from(table).select(col).like(filterCol, pattern);
    const values = (data ?? []).map((r) => String((r as Record<string, unknown>)[col]));
    const ok = !error && values.length === 1 && values[0]!.includes("visible");
    report(ok, `anon sees only the visible ${table} row${error ? ` (${error.message})` : ` (got ${values.length})`}`);
  }
  for (const [table, col] of PRIVATE_COLUMNS) {
    const { error } = await anon.from(table).select(col).limit(1);
    report(!!error, `anon cannot select ${table}.${col}`);
  }
} finally {
  await cleanupFixtures(service);
}

// 2c. Storage: anon cannot upload to the public assets bucket.
const anonUpload = await anon.storage.from("public-assets").upload(`backgrounds/${TAG}.webp`, new Blob(["x"], { type: "image/webp" }));
report(!!anonUpload.error, "anon cannot upload to public-assets");
if (!anonUpload.error) await service.storage.from("public-assets").remove([`backgrounds/${TAG}.webp`]);

// 3. Signed in sessions.
const asOwner = await sessionClientFor(env.ALLOWED_EMAIL);
const ownerRows = (await asOwner.from("settings").select("user_id")).data?.length ?? 0;
report(ownerRows === 1, `owner session reads its settings row (${ownerRows})`);

const created = await service.auth.admin.createUser({ email: `${TAG}@example.com`, email_confirm: true });
try {
  const asStranger = await sessionClientFor(`${TAG}@example.com`);
  const leaks: string[] = [];
  for (const table of tables) {
    const { data } = await asStranger.from(table).select("*").limit(1);
    if ((data?.length ?? 0) > 0) leaks.push(table);
  }
  report(leaks.length === 0, `non owner session reads nothing${leaks.length ? `: leaked ${leaks.join(", ")}` : ""}`);
  const strangerUpload = await asStranger.storage.from("public-assets").upload(`logos/${TAG}.png`, new Blob(["x"], { type: "image/png" }));
  report(!!strangerUpload.error, "non owner session cannot upload to public-assets");
  if (!strangerUpload.error) await service.storage.from("public-assets").remove([`logos/${TAG}.png`]);
} finally {
  if (created.data.user) await service.auth.admin.deleteUser(created.data.user.id);
}

/** Mints a real user session without sending email (admin magic link + verifyOtp). */
async function sessionClientFor(email: string) {
  const link = await service.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw link.error;
  const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await client.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "magiclink" });
  if (error) throw error;
  return client;
}

console.log(failed ? "[rls] FAILED" : "[rls] all checks passed");
process.exit(failed ? 1 : 0);
