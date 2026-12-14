// Stores the GitHub token the Supabase scheduler uses to start the daily and
// weekly workflows (Vault secret `github_dispatch_token`), then sends one test
// dispatch. The token is read from stdin and never printed:
//
//   pbpaste | npm run scheduler:token          store (or rotate) the token, then test
//   npm run scheduler:token -- --test-only     test the stored token
//
// The token: GitHub, Settings, Developer settings, Fine grained tokens. Repository
// access: only tomas10k/enertool. Permissions: Actions, Read and write.
// The test run is a normal scheduler run, so outside 7:00 to 9:00 PT (or after
// today's run succeeded) it starts and skips in about a minute.

import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { parseEnv, pipelineEnvSchema } from "../src/config/env.schema.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = parseEnv(pipelineEnvSchema, process.env);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

if (!process.argv.includes("--test-only")) {
  if (process.stdin.isTTY) {
    console.error("Pipe the token in, for example: pbpaste | npm run scheduler:token");
    process.exit(1);
  }
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  const token = Buffer.concat(chunks).toString("utf8").trim();
  const { error } = await db.rpc("set_github_dispatch_token", { token });
  if (error) throw new Error(`store token: ${error.message}`);
  console.log("[scheduler] token stored in Vault");
}

const { data: requestId, error } = await db.rpc("test_github_dispatch", { job: "daily" });
if (error) throw new Error(`test dispatch: ${error.message}`);
if (requestId === null) throw new Error("no token in Vault");

for (let i = 0; i < 10; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  const { data } = await db.rpc("github_dispatch_responses", { request_ids: [requestId] });
  const res = (data as { status_code: number | null; error_msg: string | null; body: string | null }[] | null)?.[0];
  if (!res) continue;
  if (res.status_code && res.status_code >= 200 && res.status_code < 300) {
    console.log(`[scheduler] GitHub accepted the test dispatch (${res.status_code}). Check: gh run list --workflow daily.yml --limit 1`);
    process.exit(0);
  }
  console.error(`[scheduler] GitHub refused: ${res.status_code ?? ""} ${res.error_msg ?? ""} ${res.body ?? ""}`);
  process.exit(1);
}
console.error("[scheduler] no response yet; check net._http_response later");
process.exit(1);
