import type { SupabaseClient } from "@supabase/supabase-js";
import { digestWordCount } from "../../src/lib/digest/render.ts";
import type { DigestContent } from "../../src/lib/digest/types.ts";
import { emailFor, sendEmail } from "./digest.ts";

/** The first 5 weekday digests (Nov 24 to Nov 30, 2026) are a trial: "[Trial]" in the subject. */
export const TRIAL_UNTIL = "2026-12-01";

export interface Publishable {
  content: DigestContent;
  markdown: string;
  problems: string[];
  candidates: number;
  costUsd: number;
}

/**
 * Stores the digest, emails it and publishes it on /news. A digest that was
 * already sent is never sent again (reruns and backup triggers are safe).
 */
export async function publishDigest(
  db: SupabaseClient,
  opts: { resendKey: string | undefined; userId: string; recipient: string; site: string; digest: Publishable; runId?: string | null },
): Promise<"sent" | "already_sent"> {
  const { content } = opts.digest;
  const { data: existing } = await db.from("digests").select("id, sent_at").eq("user_id", opts.userId).eq("kind", content.kind).eq("digest_date", content.date).maybeSingle();
  if (existing?.sent_at) return "already_sent";
  if (!opts.resendKey) throw new Error("Missing RESEND_API_KEY");

  const trial = content.date < TRIAL_UNTIL;
  const row = {
    user_id: opts.userId,
    kind: content.kind,
    digest_date: content.date,
    run_id: opts.runId ?? null,
    markdown: opts.digest.markdown,
    content,
    word_count: digestWordCount(content),
    check_report: { problems: opts.digest.problems, candidates: opts.digest.candidates, cost_usd: opts.digest.costUsd },
    has_warning: opts.digest.problems.length > 0,
    trial,
  };
  const { data: saved, error } = await db.from("digests").upsert(row, { onConflict: "user_id,kind,digest_date" }).select("id").single();
  if (error) throw new Error(`save digest: ${error.message}`);
  const email = emailFor(content, opts.site, trial);
  const id = await sendEmail(opts.resendKey, opts.recipient, email.subject, email.html);
  const now = new Date().toISOString();
  await db.from("digests").update({ sent_at: now, published_at: now, email_id: id }).eq("id", saved.id);
  return "sent";
}
