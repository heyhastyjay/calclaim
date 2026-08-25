import { randomUUID } from "node:crypto";
import type http from "node:http";

export const CLAIM_COOKIE = "calclaim_uid";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function readClaimUserId(req: http.IncomingMessage): string | null {
  const raw = parseCookieHeader(req.headers.cookie)[CLAIM_COOKIE];
  if (!raw || !UUID_RE.test(raw)) return null;
  return raw;
}

export function mintClaimUserId(): string {
  return randomUUID();
}

export function claimCookieHeader(userId: string, secure: boolean): string {
  const parts = [
    `${CLAIM_COOKIE}=${encodeURIComponent(userId)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${60 * 60 * 24 * 365}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}
