import crypto from "node:crypto";
import { cookies } from "next/headers";

export const NANDAN_COOKIE_NAME = "hs_nandan_auth";

function getConfiguredKey(): string | null {
  const key = process.env.ADMIN_VIEW_KEY?.trim();
  return key && key.length >= 8 ? key : null;
}

function signToken(secret: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update("nandan-private-view-v1")
    .digest("hex");
}

export function verifySecretKey(input?: string | null): boolean {
  const expected = getConfiguredKey();
  if (!expected || !input) return false;

  const a = Buffer.from(input.trim(), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createAuthCookieValue(): string | null {
  const secret = getConfiguredKey();
  if (!secret) return null;
  return signToken(secret);
}

export async function isNandanAuthorized(
  queryKey?: string | null
): Promise<boolean> {
  if (verifySecretKey(queryKey)) {
    return true;
  }

  const secret = getConfiguredKey();
  if (!secret) return false;

  const cookieStore = await cookies();
  const token = cookieStore.get(NANDAN_COOKIE_NAME)?.value;
  if (!token) return false;

  const expectedToken = signToken(secret);
  const a = Buffer.from(token, "utf8");
  const b = Buffer.from(expectedToken, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
