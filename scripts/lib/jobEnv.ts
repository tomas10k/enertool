import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { jobEnvSchema, parseEnv, type JobEnv } from "../../src/config/env.schema.ts";

/** Loads .env.local when present (local runs); in CI the env comes from secrets. */
export function loadJobEnv(): JobEnv {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  return parseEnv(jobEnvSchema, process.env);
}

/** Service role client: bypasses RLS. Scripts and jobs only, never app code. */
export function serviceClient(env: JobEnv) {
  return createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
