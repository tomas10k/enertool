// Lists the distinct sender addresses (From only, never bodies) seen over the last
// 14 days in each connected inbox's ingest query, with counts and whether an
// enabled email source already matches. Used to set up email sources.
//
//   npm run list:senders

import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { GMAIL_ACCOUNTS, type GmailAccount } from "../src/config/ingest.ts";
import { parseEnv, pipelineEnvSchema } from "../src/config/env.schema.ts";
import { parseMessage, senderMatches, senderQuery } from "../src/lib/ingest/gmailParse.ts";
import { mapLimited } from "../src/lib/limiter.ts";
import { accessToken, getMessage, listMessageIds } from "./lib/gmail.ts";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const env = parseEnv(pipelineEnvSchema, process.env);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const { data: sources } = await db.from("sources").select("name, sender_match").eq("kind", "email").eq("enabled", true);
const senders = senderQuery((sources ?? []).map((s: { sender_match: string }) => s.sender_match));

for (const [name, account] of Object.entries(GMAIL_ACCOUNTS) as [GmailAccount, (typeof GMAIL_ACCOUNTS)[GmailAccount]][]) {
  const refreshToken = env[account.envToken];
  const label = env[account.envAddress] ?? name;
  if (!refreshToken || !env.GMAIL_CLIENT_ID || !env.GMAIL_CLIENT_SECRET) {
    console.log(`\n${label}: not connected (run npm run gmail:auth -- --account ${name})`);
    continue;
  }
  const token = await accessToken({ clientId: env.GMAIL_CLIENT_ID, clientSecret: env.GMAIL_CLIENT_SECRET, refreshToken });
  const ids = await listMessageIds(token, account.query(14, senders), 400);
  const metas = await mapLimited(ids, async (id) => parseMessage((await getMessage(token, id, "metadata")).payload), { concurrency: 8 });

  const counts = new Map<string, { display: string; n: number }>();
  for (const m of metas) {
    if (!m.ok) continue;
    const prev = counts.get(m.value.fromAddress);
    counts.set(m.value.fromAddress, { display: m.value.from, n: (prev?.n ?? 0) + 1 });
  }
  console.log(`\n${label}: ${ids.length} messages, ${counts.size} senders (last 14 days)`);
  for (const [address, { display, n }] of [...counts].sort((a, b) => b[1].n - a[1].n)) {
    const source = (sources ?? []).find((s: { sender_match: string }) => senderMatches(address, s.sender_match));
    console.log(`  ${String(n).padStart(3)}  ${address.padEnd(42)} ${source ? `→ ${source.name}` : "(no source)"}  ${display.replace(/<.*>/, "").trim()}`);
  }
}

process.exit(0);
