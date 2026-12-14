// One time (idempotent) setup: create the owner auth user, register it in
// app_owner, and seed default settings and budgets. Safe to rerun: existing
// settings and budgets are never overwritten.
//
//   npm run setup:owner

import {
  DEFAULT_HYPHEN_ALLOWLIST,
  DEFAULT_READER_PROFILE,
  DEFAULT_THRESHOLDS,
  DEFAULT_WORD_BUDGETS,
} from "../src/config/readerProfile.ts";
import { loadJobEnv, serviceClient } from "./lib/jobEnv.ts";

const env = loadJobEnv();
const db = serviceClient(env);
const email = env.ALLOWED_EMAIL.toLowerCase();

async function findOrCreateOwner(): Promise<string> {
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) return hit.id;
    if (data.users.length < 200) break;
  }
  const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  console.log("[setup] created owner auth user");
  return data.user.id;
}

async function main() {
  const userId = await findOrCreateOwner();

  const owner = await db.from("app_owner").upsert({ user_id: userId }, { onConflict: "user_id" });
  if (owner.error) throw owner.error;

  const settings = await db.from("settings").upsert(
    {
      user_id: userId,
      reader_profile: DEFAULT_READER_PROFILE,
      word_budgets: DEFAULT_WORD_BUDGETS,
      thresholds: DEFAULT_THRESHOLDS,
      hyphen_allowlist: DEFAULT_HYPHEN_ALLOWLIST,
      digest_recipient: email,
    },
    { onConflict: "user_id", ignoreDuplicates: true },
  );
  if (settings.error) throw settings.error;

  const budgets = await db.from("budgets").upsert(
    [
      { user_id: userId, provider: "jev", alert_threshold_usd: DEFAULT_THRESHOLDS.spendAlertUsd },
      { user_id: userId, provider: "claude", alert_threshold_usd: DEFAULT_THRESHOLDS.spendAlertUsd },
    ],
    { onConflict: "user_id,provider", ignoreDuplicates: true },
  );
  if (budgets.error) throw budgets.error;

  console.log("[setup] owner registered; settings and budgets present");
}

main().catch((err) => {
  console.error("[setup] failed:", err?.message ?? err);
  process.exit(1);
});
