import crypto from 'crypto';

// The platform admin is configured via env vars, never in source. If either var is
// missing, admin login is simply disabled (every attempt fails like a wrong password).
//   ADMIN_EMAIL     — the admin's login email
//   ADMIN_PASSWORD  — the admin's password

export function getAdminEmail(): string | null {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  return email ? email : null;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  const admin = getAdminEmail();
  return !!admin && !!email && email.trim().toLowerCase() === admin;
}

/** Constant-time comparison so response timing doesn't leak how much of the password matched. */
export function verifyAdminPassword(password: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !getAdminEmail()) return false;
  const a = crypto.createHash('sha256').update(password).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}
