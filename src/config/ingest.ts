// Ingest settings. Shared by the job scripts (node, relative .ts imports only).

// Two inboxes. Addresses are private: they live in .env.local (GMAIL_ADDRESS_*), used only by
// the local helper scripts (gmail:auth checks the signed in account; list:senders labels output).
export const GMAIL_ACCOUNTS = {
  personal: {
    envAddress: "GMAIL_ADDRESS_PERSONAL",
    envToken: "GMAIL_REFRESH_TOKEN_PERSONAL",
    /** Everything in the ingestion inbox; the sender allowlist decides what is used. */
    query: (days: number) => `in:inbox newer_than:${days}d`,
    /**
     * Newsletters used for the digest are marked read, labeled "Enertool" and moved
     * out of the inbox, so the inbox keeps only the ones the owner reads for fun.
     * Needs the gmail.modify scope (rerun gmail:auth once).
     */
    organize: { label: "Enertool" } as { label: string } | null,
  },
  school: {
    envAddress: "GMAIL_ADDRESS_SCHOOL",
    envToken: "GMAIL_REFRESH_TOKEN_SCHOOL",
    /**
     * University inbox: only the Enertool label or mail from a known source's sender
     * (FT, WSJ, Latitude). Nothing else in this inbox is ever listed.
     */
    query: (days: number, senders?: string | null) => `(label:Enertool${senders ? ` OR ${senders}` : ""}) newer_than:${days}d`,
    /** University inbox stays read only. */
    organize: null as { label: string } | null,
  },
} as const;
export type GmailAccount = keyof typeof GMAIL_ACCOUNTS;

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
/** Read plus label and mark read (never delete or send): for accounts with `organize`. */
export const GMAIL_MODIFY_SCOPE = "https://www.googleapis.com/auth/gmail.modify";

/** Look back 2 days on weekdays, 4 on Monday (covers the weekend). */
export function lookbackDays(ptWeekday: number): number {
  return ptWeekday === 1 ? 4 : 2;
}
/** RSS freshness window in hours: 24 on weekdays, 72 on Monday. */
export function rssLookbackHours(ptWeekday: number): number {
  return ptWeekday === 1 ? 72 : 24;
}

/** Query parameters removed from every article URL (tracking, not content). */
export const TRACKING_PARAMS = [
  /^utm_/i, /^mc_(cid|eid)$/i, /^fbclid$/i, /^gclid$/i, /^dclid$/i, /^msclkid$/i, /^yclid$/i,
  /^_hs(enc|mi)$/i, /^mkt_tok$/i, /^vero_(conv|id)$/i, /^ref(_src)?$/i, /^smid$/i, /^smtyp$/i,
  /^cmpid$/i, /^ncid$/i, /^ocid$/i, /^s_cid$/i, /^segmentid$/i, /^user_?id$/i, /^email$/i,
  /^te$/i, /^emc$/i, /^nl$/i, /^campaign_id$/i, /^instance_id$/i, /^regi_id$/i, /^xtor$/i,
  /^lctg$/i, /^mod$/i, /^reflink$/i, /^email_?id$/i, /^sc_(cid|src|channel)$/i, /^ck_subscriber_id$/i, /^mkt$/i,
];

/** Newsletter emails that carry no news (welcome, confirm subscription): stored, never split. */
export const NON_ISSUE_SUBJECT =
  /^(welcome|bienvenid[oa]s?|confirm|confirma|please confirm|verify|verifica|activate|activa|you('| a)re (subscribed|in)|thanks for (subscribing|signing up)|gracias por (suscribirte|registrarte))\b|confirm (your )?(subscription|email)|confirma tu (suscripci|correo|email)|verify your email/i;

export const LINK_RESOLVE = { maxHops: 5, timeoutMs: 8000, concurrency: 6 } as const;
export const SORT_LIMITS = { concurrency: 4, requestsPerSecond: 8, maxRetries: 2, timeoutMs: 30000 } as const;
