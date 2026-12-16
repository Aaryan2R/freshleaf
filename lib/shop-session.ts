import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "freshleaf_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export type ShopSession = {
  shopId: string;
  shopName: string;
  expiresAt: number;
};

function getSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 characters.");
  }
  return secret;
}

export function assertShopSessionConfigured() {
  getSecret();
}

function sign(payload: string) {
  return createHmac("sha256", getSecret()).update(payload).digest("base64url");
}

export function isSecureRequest(request?: NextRequest) {
  if (!request) return process.env.NODE_ENV === "production";
  const proto = request.headers.get("x-forwarded-proto") || request.nextUrl.protocol.replace(":", "");
  return proto === "https";
}

export function setShopSession(response: NextResponse, shop: { id: string; name: string }, secure = false) {
  const session: ShopSession = {
    shopId: shop.id,
    shopName: shop.name,
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  response.cookies.set(COOKIE_NAME, `${payload}.${sign(payload)}`, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS
  });
}

export function clearShopSession(response: NextResponse, secure = false) {
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });
}

export function getShopSession(request: NextRequest): ShopSession | null {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;

  const payload = token.slice(0, separator);
  const providedSignature = Buffer.from(token.slice(separator + 1), "base64url");
  const expectedSignature = Buffer.from(sign(payload), "base64url");
  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(providedSignature, expectedSignature)
  ) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as ShopSession;
    if (
      typeof session.shopId !== "string" ||
      typeof session.shopName !== "string" ||
      typeof session.expiresAt !== "number" ||
      session.expiresAt <= Math.floor(Date.now() / 1000)
    ) return null;
    return session;
  } catch {
    return null;
  }
}
