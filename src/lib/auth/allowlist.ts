/** Single user app: exactly one email may sign in. Case and whitespace insensitive. */
export function isAllowedEmail(email: string | null | undefined, allowed: string): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === allowed.trim().toLowerCase();
}
