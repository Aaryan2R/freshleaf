import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "freshleaf_session";

async function hasValidSessionCookie(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) return false;

  const dot = token.lastIndexOf(".");
  if (dot <= 0) return false;

  const payload = token.slice(0, dot);
  const providedSig = token.slice(dot + 1);

  try {
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const sigBuffer = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
    const bytes = new Uint8Array(sigBuffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    const expectedSig = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

    if (providedSig.length !== expectedSig.length) return false;
    let diff = 0;
    for (let i = 0; i < expectedSig.length; i += 1) {
      diff |= providedSig.charCodeAt(i) ^ expectedSig.charCodeAt(i);
    }
    if (diff !== 0) return false;

    const padded = payload.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((payload.length + 3) % 4);
    const decoded = JSON.parse(atob(padded)) as { shopId?: string; expiresAt?: number };
    return typeof decoded.shopId === "string" && typeof decoded.expiresAt === "number" && decoded.expiresAt > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const isPublicRoot = pathname === "/" && !searchParams.get("item");
  const isAuthRoute = pathname === "/login" || pathname === "/register";

  if (!isPublicRoot && !isAuthRoute) {
    return NextResponse.next();
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (await hasValidSessionCookie(token)) {
    const target = request.nextUrl.clone();
    target.pathname = "/dashboard/store";
    target.search = "";
    return NextResponse.redirect(target);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/login", "/register"]
};
