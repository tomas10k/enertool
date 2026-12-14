// Minimal Gmail REST client (read, plus labeling for organized accounts). OAuth refresh and the few endpoints the
// pipeline needs, via fetch: no Google SDK dependency.

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export interface GmailCreds {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export class GmailAuthError extends Error {}

export async function accessToken(creds: GmailCreds): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      refresh_token: creds.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!res.ok || !json.access_token) {
    // invalid_grant = token revoked or expired (e.g. app left in Testing mode): rerun gmail:auth.
    throw new GmailAuthError(`Gmail token refresh failed: ${json.error ?? res.status}`);
  }
  return json.access_token;
}

async function api<T>(token: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Gmail ${path.split("?")[0]} ${res.status}${res.status === 403 ? " (needs the gmail.modify scope: rerun npm run gmail:auth)" : ""}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

/** The id of a user label, created if missing. */
export async function ensureLabel(token: string, name: string): Promise<string> {
  const { labels } = await api<{ labels?: { id: string; name: string }[] }>(token, "/labels");
  const found = (labels ?? []).find((l) => l.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;
  return (await api<{ id: string }>(token, "/labels", { name, labelListVisibility: "labelShow", messageListVisibility: "show" })).id;
}

/** Label messages, mark them read and move them out of the inbox (1,000 ids per call). */
export async function fileMessages(token: string, ids: string[], labelId: string): Promise<void> {
  for (let i = 0; i < ids.length; i += 1000) {
    await api(token, "/messages/batchModify", { ids: ids.slice(i, i + 1000), addLabelIds: [labelId], removeLabelIds: ["UNREAD", "INBOX"] });
  }
}

export async function profileEmail(token: string): Promise<string> {
  return (await api<{ emailAddress: string }>(token, "/profile")).emailAddress.toLowerCase();
}

/** All message ids for a search query (paginated, capped). */
export async function listMessageIds(token: string, query: string, cap = 500): Promise<string[]> {
  const ids: string[] = [];
  let pageToken: string | undefined;
  do {
    const qs = new URLSearchParams({ q: query, maxResults: "100", ...(pageToken ? { pageToken } : {}) });
    const page = await api<{ messages?: { id: string }[]; nextPageToken?: string }>(token, `/messages?${qs}`);
    ids.push(...(page.messages ?? []).map((m) => m.id));
    pageToken = page.nextPageToken;
  } while (pageToken && ids.length < cap);
  return ids.slice(0, cap);
}

export interface GmailMessage {
  id: string;
  internalDate?: string;
  payload: import("../../src/lib/ingest/gmailParse.ts").GmailPart;
}

export function getMessage(token: string, id: string, format: "full" | "metadata" = "full"): Promise<GmailMessage> {
  const qs = format === "metadata" ? "?format=metadata&metadataHeaders=From&metadataHeaders=Subject" : "?format=full";
  return api<GmailMessage>(token, `/messages/${encodeURIComponent(id)}${qs}`);
}
