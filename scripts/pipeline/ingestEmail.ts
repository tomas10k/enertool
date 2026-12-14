import { GMAIL_ACCOUNTS, lookbackDays, NON_ISSUE_SUBJECT, type GmailAccount } from "../../src/config/ingest.ts";
import { includeMatches, parseMessage, senderMatches, senderQuery } from "../../src/lib/ingest/gmailParse.ts";
import { splitNewsletter, splitPlainText } from "../../src/lib/ingest/splitter.ts";
import { cleanText, contentHash } from "../../src/lib/ingest/text.ts";
import { accessToken, ensureLabel, fileMessages, getMessage, listMessageIds, type GmailMessage } from "../lib/gmail.ts";
import { deadLetter, type RunContext } from "./context.ts";
import type { Candidate } from "./store.ts";

interface EmailSource {
  id: string;
  name: string;
  sender_match: string;
  include_match: string | null;
  language: "en" | "es";
}

/**
 * Reads each connected inbox. Only messages from an enabled email source's
 * sender are fetched in full and stored; other senders are only counted, by
 * address, so personal mail never enters the pipeline.
 */
export async function ingestEmail(ctx: RunContext): Promise<Candidate[]> {
  const { data: sources } = await ctx.db.from("sources").select("id, name, sender_match, include_match, language").eq("kind", "email").eq("enabled", true);
  const emailSources = (sources ?? []) as EmailSource[];
  const candidates: Candidate[] = [];

  for (const [name, account] of Object.entries(GMAIL_ACCOUNTS) as [GmailAccount, (typeof GMAIL_ACCOUNTS)[GmailAccount]][]) {
    const refreshToken = ctx.env[account.envToken];
    if (!refreshToken || !ctx.env.GMAIL_CLIENT_ID || !ctx.env.GMAIL_CLIENT_SECRET) continue;
    const acct = (ctx.stats.email.accounts[name] = { messages: 0, matched: 0, skippedKnown: 0 } as RunContext["stats"]["email"]["accounts"][string]);

    try {
      const token = await accessToken({ clientId: ctx.env.GMAIL_CLIENT_ID, clientSecret: ctx.env.GMAIL_CLIENT_SECRET, refreshToken });
      const ids = await listMessageIds(token, account.query(lookbackDays(ctx.now.weekday), senderQuery(emailSources.map((s) => s.sender_match))));
      acct.messages = ids.length;

      // Checkpoint: skip messages already stored for this account.
      const { data: done } = await ctx.db.from("raw_messages").select("gmail_message_id").eq("account", name).in("gmail_message_id", ids.length ? ids : ["-"]);
      const doneIds = new Set((done ?? []).map((r: { gmail_message_id: string }) => r.gmail_message_id));
      acct.skippedKnown = doneIds.size;
      // Used newsletters (stored now or on an earlier run) are filed out of the inbox.
      const toFile = [...doneIds];

      for (const id of ids.filter((x) => !doneIds.has(x))) {
        const meta = parseMessage((await getMessage(token, id, "metadata")).payload);
        const source = emailSources.find((s) => senderMatches(meta.fromAddress, s.sender_match));
        if (!source) {
          ctx.stats.email.unknownSenders[meta.fromAddress] = (ctx.stats.email.unknownSenders[meta.fromAddress] ?? 0) + 1;
          continue;
        }
        // Shared senders: the issue name may be in the sender name, the subject, or the
        // body header (FT signs with the author's name). Body is read only for listed senders.
        let full: GmailMessage | null = null;
        if (!includeMatches(`${meta.from} ${meta.subject}`, source.include_match)) {
          full = await getMessage(token, id, "full");
          const head = parseMessage(full.payload);
          if (!includeMatches(cleanText(head.html ?? head.text ?? "").slice(0, 3000), source.include_match)) {
            ctx.stats.email.excluded = (ctx.stats.email.excluded ?? 0) + 1;
            continue;
          }
        }
        acct.matched++;
        try {
          candidates.push(...(await processMessage(ctx, name, id, token, source, full)));
          toFile.push(id);
        } catch (err) {
          await deadLetter(ctx, "ingest_email", err, { account: name, gmail_message_id: id, source: source.name });
        }
        if (ctx.limit && candidates.length >= ctx.limit) break;
      }
      if (account.organize && toFile.length) {
        // Filing never fails the run: a missing scope only leaves mail in the inbox.
        try {
          await fileMessages(token, toFile, await ensureLabel(token, account.organize.label));
          acct.filed = toFile.length;
        } catch (err) {
          acct.fileError = err instanceof Error ? err.message : String(err);
        }
      }
    } catch (err) {
      acct.error = err instanceof Error ? err.message : String(err);
    }
  }
  ctx.stats.email.stories += candidates.length;
  return candidates;
}

async function processMessage(ctx: RunContext, account: string, id: string, token: string, source: EmailSource, prefetched: GmailMessage | null): Promise<Candidate[]> {
  const full = prefetched ?? (await getMessage(token, id, "full"));
  const msg = parseMessage(full.payload, full.internalDate);
  const bodyText = cleanText(msg.html ?? msg.text ?? "").slice(0, 200_000);

  const { data: raw, error } = await ctx.db
    .from("raw_messages")
    .insert({
      account,
      gmail_message_id: id,
      source_id: source.id,
      run_id: ctx.runId,
      received_at: msg.date ?? new Date().toISOString(),
      from_address: msg.fromAddress,
      subject: msg.subject,
      body_text: bodyText,
      content_hash: contentHash(msg.subject, bodyText),
    })
    .select("id")
    .single();
  if (error) throw new Error(`raw_messages insert: ${error.message}`);

  // Welcome and confirmation emails are recorded (so they are not read again) but carry no news.
  if (NON_ISSUE_SUBJECT.test(msg.subject.trim())) return [];
  const stories = msg.html ? splitNewsletter(msg.html) : splitPlainText(msg.text ?? "");
  return stories.map((s) => ({
    sourceId: source.id,
    sourceKind: "email" as const,
    rawMessageId: raw.id,
    title: s.title,
    url: s.url,
    excerpt: s.excerpt,
    publishedAt: msg.date,
    language: source.language,
  }));
}
