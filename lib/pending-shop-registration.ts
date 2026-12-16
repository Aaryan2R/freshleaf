import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "freshleaf_pending_registration";
const PENDING_TTL_SECONDS = 30 * 60;

export type PendingShopRegistration = {
  name: string;
  email: string;
  phone: string | null;
  pinHash: string;
  inviteCode: string | null;
  existingShopId: string | null;
  emailVerified: boolean;
  emailAuthUserId: string | null;
  expiresAt: number;
};

function key() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  return createHash("sha256").update(`FreshLeaf pending registration:${secret}`).digest();
}

function encrypt(value: PendingShopRegistration) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

function decrypt(value: string): PendingShopRegistration | null {
  try {
    const [encodedIv, encodedTag, encodedCiphertext] = value.split(".");
    if (!encodedIv || !encodedTag || !encodedCiphertext) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(encodedIv, "base64url"));
    decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(encodedCiphertext, "base64url")),
      decipher.final()
    ]).toString("utf8");
    const pending = JSON.parse(plaintext) as PendingShopRegistration;
    if (
      typeof pending.name !== "string" ||
      typeof pending.email !== "string" ||
      (pending.phone !== null && typeof pending.phone !== "string") ||
      typeof pending.pinHash !== "string" ||
      typeof pending.emailVerified !== "boolean" ||
      typeof pending.expiresAt !== "number" ||
      pending.expiresAt <= Math.floor(Date.now() / 1000)
    ) return null;
    return pending;
  } catch {
    return null;
  }
}

export function newPendingShopRegistration(
  details: Omit<PendingShopRegistration, "emailVerified" | "emailAuthUserId" | "expiresAt">
) {
  return {
    ...details,
    emailVerified: false,
    emailAuthUserId: null,
    expiresAt: Math.floor(Date.now() / 1000) + PENDING_TTL_SECONDS
  };
}

export function getPendingShopRegistration(request: NextRequest) {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  return token ? decrypt(token) : null;
}

export function setPendingShopRegistration(response: NextResponse, pending: PendingShopRegistration, secure = false) {
  response.cookies.set(COOKIE_NAME, encrypt(pending), {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: PENDING_TTL_SECONDS
  });
}

export function clearPendingShopRegistration(response: NextResponse, secure = false) {
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });
}
