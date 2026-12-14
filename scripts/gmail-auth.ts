// One time Gmail consent for an ingestion inbox (read only, or read plus labeling
// for an account with `organize`). Opens Google sign in,
// catches the code on a localhost loopback (PKCE, Desktop client), checks the
// signed in account is the expected one, and stores the refresh token in
// .env.local without printing it.
//
//   npm run gmail:auth -- --account personal
//   npm run gmail:auth -- --account school
//
// The expected address comes from .env.local (GMAIL_ADDRESS_PERSONAL or GMAIL_ADDRESS_SCHOOL).

import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { GMAIL_ACCOUNTS, GMAIL_MODIFY_SCOPE, GMAIL_SCOPE, type GmailAccount } from "../src/config/ingest.ts";
import { setEnvValue } from "./lib/envFile.ts";
import { profileEmail } from "./lib/gmail.ts";

const accountArg = process.argv[process.argv.indexOf("--account") + 1] as GmailAccount;
const account = GMAIL_ACCOUNTS[accountArg];
if (!account) {
  console.error(`Usage: npm run gmail:auth -- --account ${Object.keys(GMAIL_ACCOUNTS).join("|")}`);
  process.exit(1);
}
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const expectedEmail = process.env[account.envAddress];
if (!expectedEmail) {
  console.error(`Missing ${account.envAddress} in .env.local (the address of this inbox)`);
  process.exit(1);
}
const clientId = process.env.GMAIL_CLIENT_ID;
const clientSecret = process.env.GMAIL_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  console.error("Missing GMAIL_CLIENT_ID or GMAIL_CLIENT_SECRET in .env.local");
  process.exit(1);
}

const verifier = randomBytes(48).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");
const state = randomBytes(16).toString("hex");

const server = createServer();
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const port = (server.address() as { port: number }).port;
const redirectUri = `http://127.0.0.1:${port}/callback`;

const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
authUrl.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: "code",
  scope: account.organize ? GMAIL_MODIFY_SCOPE : GMAIL_SCOPE,
  access_type: "offline",
  prompt: "consent",
  login_hint: expectedEmail,
  code_challenge: challenge,
  code_challenge_method: "S256",
  state,
}).toString();

console.log(`\nSign in as ${expectedEmail} and approve ${account.organize ? `Gmail access (read, label as ${account.organize.label}, mark read)` : "read only Gmail access"}:\n\n${authUrl}\n`);
execFile("open", [authUrl.toString()], () => {}); // macOS: open the browser; the URL above also works

const code = await new Promise<string>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("Timed out after 5 minutes")), 5 * 60 * 1000);
  server.on("request", (req, res) => {
    const url = new URL(req.url ?? "/", redirectUri);
    if (url.pathname !== "/callback") return void res.writeHead(404).end();
    const error = url.searchParams.get("error");
    const ok = !error && url.searchParams.get("state") === state && url.searchParams.get("code");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(ok ? "<p>Enertool: access granted. You can close this tab.</p>" : `<p>Enertool: sign in failed (${error ?? "state mismatch"}).</p>`);
    clearTimeout(timer);
    if (ok) resolve(url.searchParams.get("code")!);
    else reject(new Error(error === "access_denied" ? "Access denied (cancelled, or blocked by the account's administrator)" : `Sign in failed: ${error ?? "state mismatch"}`));
  });
}).finally(() => server.close());

const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code", code_verifier: verifier }),
});
const tokens = (await tokenRes.json()) as { access_token?: string; refresh_token?: string; error?: string };
if (!tokenRes.ok || !tokens.access_token || !tokens.refresh_token) {
  console.error(`Token exchange failed: ${tokens.error ?? tokenRes.status}`);
  process.exit(1);
}

const email = await profileEmail(tokens.access_token);
if (email !== expectedEmail) {
  console.error(`Signed in as ${email}, expected ${expectedEmail}. Nothing saved; run again and pick the right account.`);
  process.exit(1);
}

setEnvValue(account.envToken, tokens.refresh_token);
console.log(`Saved ${account.envToken} for ${email} in .env.local (value not shown).`);
