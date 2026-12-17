import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  assertShopSessionConfigured,
  clearShopSession,
  getShopSession,
  isSecureRequest,
  setShopSession
} from "../../../lib/shop-session";
import { clearPendingShopRegistration } from "../../../lib/pending-shop-registration";
import { checkRateLimit, clearRateLimit, clientIp } from "../../../lib/rate-limit";

class InputError extends Error {}

function supabaseAdmin() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase server secrets are missing.");
  return createClient(url, key);
}

function normalizeEmail(value: unknown) {
  const email = String(value || "").trim().toLowerCase();
  if (email.length > 254) throw new InputError("Email address is too long.");
  return email || null;
}

function normalizePhone(value: unknown) {
  const input = String(value || "").trim().replace(/[\s()-]/g, "");
  if (!input) return null;
  if (input.length > 20) throw new InputError("Phone number is too long.");
  const phone = /^\d{10}$/.test(input) ? `+91${input}` : input.startsWith("+") ? input : `+${input}`;
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    throw new InputError("Enter a valid phone number with country code, such as +91 followed by your number.");
  }
  return phone;
}

function phoneVariants(phone: string) {
  return phone.startsWith("+91") && phone.length === 13
    ? [phone, phone.slice(3)]
    : [phone];
}

function normalizeEmailIdentifier(value: unknown) {
  const email = normalizeEmail(value);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError("Enter a valid email address.");
  return email;
}

function createRecoveryCode() {
  return randomBytes(24).toString("hex").toUpperCase();
}

export async function GET(request: NextRequest) {
  const session = getShopSession(request);
  if (!session) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  try {
    const db = supabaseAdmin();
    const { data, error } = await db
      .from("shops")
      .select("id,name,email,phone,created_at")
      .eq("id", session.shopId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Shop not found." }, { status: 404 });
    return NextResponse.json({
      shop: {
        id: data.id,
        name: data.name,
        email: data.email || "",
        phone: data.phone || "",
        createdAt: data.created_at || ""
      }
    });
  } catch {
    return NextResponse.json({ shop: { id: session.shopId, name: session.shopName } });
  }
}

export async function POST(request: NextRequest) {
  const secure = isSecureRequest(request);
  try {
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
    }
    if (body.action === "logout") {
      const response = NextResponse.json({ ok: true });
      clearShopSession(response, secure);
      clearPendingShopRegistration(response, secure);
      return response;
    }
    const db = supabaseAdmin();

    if (body.action === "register") {
      const ip = clientIp(request);
      const regLimit = checkRateLimit(`register:ip:${ip}`, 10, 15 * 60 * 1000);
      if (!regLimit.allowed) {
        return NextResponse.json(
          { error: "Too many registration attempts. Please try again in a few minutes." },
          { status: 429, headers: { "Retry-After": String(regLimit.retryAfterSeconds) } }
        );
      }
      const name = String(body.name || "").trim();
      const email = normalizeEmail(body.email);
      const phone = normalizePhone(body.phone);
      const pin = String(body.pin || "");
      const invite = String(body.invite || "").trim();
      if (!name) return NextResponse.json({ error: "Enter a shop name." }, { status: 400 });
      if (name.length > 120) return NextResponse.json({ error: "Shop name must be 120 characters or fewer." }, { status: 400 });
      if (invite.length > 128) return NextResponse.json({ error: "Invite code is too long." }, { status: 400 });
      if (!email) return NextResponse.json({ error: "An email address is required." }, { status: 400 });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
      if (!/^\d{4,6}$/.test(pin)) return NextResponse.json({ error: "PIN must contain 4 to 6 digits." }, { status: 400 });
      assertShopSessionConfigured();

      const existingEmail = await db.from("shops")
        .select("id,email,phone,email_verified,phone_verified")
        .eq("email", email)
        .maybeSingle();
      if (existingEmail.error) throw existingEmail.error;
      const existingPhone = phone
        ? await db.from("shops")
          .select("id,email,phone,email_verified,phone_verified")
          .in("phone", phoneVariants(phone))
          .limit(1)
          .maybeSingle()
        : { data: null, error: null };
      if (existingPhone.error) throw existingPhone.error;

      if (existingEmail.data && existingPhone.data && existingEmail.data.id !== existingPhone.data.id) {
        return NextResponse.json({ error: "That email and phone belong to different shop accounts." }, { status: 409 });
      }
      const existingShop = existingEmail.data || existingPhone.data;
      let existingShopId: string | null = null;
      if (existingShop) {
        const sameEmail = !existingShop.email || normalizeEmail(existingShop.email) === email;
        let samePhone = !phone || !existingShop.phone;
        if (phone && existingShop.phone) {
          try {
            samePhone = normalizePhone(existingShop.phone) === phone || phoneVariants(phone).includes(existingShop.phone);
          } catch {
            samePhone = false;
          }
        }
        if (!sameEmail || !samePhone) {
          return NextResponse.json({ error: "That email or phone is already registered to another shop." }, { status: 409 });
        }
        if (existingShop.email_verified) {
          return NextResponse.json({ error: "This shop is already registered. Sign in or use Forgot PIN." }, { status: 409 });
        }
        existingShopId = existingShop.id;
      }

      let inviteCode: string | null = null;
      if (invite) {
        const code = await db.from("invite_codes").select("code,used_by").eq("code", invite).maybeSingle();
        if (code.error) throw code.error;
        if (!code.data) return NextResponse.json({ error: "Invite code is not valid." }, { status: 400 });
        if (code.data.used_by && code.data.used_by !== existingShopId) {
          return NextResponse.json({ error: "Invite code is already used." }, { status: 400 });
        }
        inviteCode = code.data.code;
      }

      const recoveryCode = createRecoveryCode();
      const completed = await db.rpc("complete_shop_registration", {
        p_name: name,
        p_email: email,
        p_phone: phone,
        p_pin_hash: await bcrypt.hash(pin, 12),
        p_recovery_code_hash: await bcrypt.hash(recoveryCode, 12),
        p_invite_code: inviteCode,
        p_existing_shop_id: existingShopId
      });
      if (completed.error) {
        if (completed.error.code === "23505" || completed.error.message.includes("CONTACT_TAKEN")) {
          return NextResponse.json({ error: "This email address or phone number has just been registered by another shop. Please sign in instead." }, { status: 409 });
        }
        if (completed.error.message.includes("INVITE_UNAVAILABLE")) {
          return NextResponse.json({ error: "That invite code has already been used. Start again without it or use another code." }, { status: 409 });
        }
        if (completed.error.message.includes("REGISTRATION_CANNOT_RESUME") || completed.error.message.includes("AUTH_IDENTITY_LINKED")) {
          return NextResponse.json({ error: "This account cannot be resumed safely. Sign in or contact the shop administrator." }, { status: 409 });
        }
        throw completed.error;
      }
      const shop = completed.data?.[0];
      if (!shop) throw new Error("Shop registration did not return the created shop.");

      const response = NextResponse.json({
        complete: true,
        shop: { id: shop.shop_id, name: shop.shop_name },
        recoveryCode
      });
      setShopSession(response, { id: shop.shop_id, name: shop.shop_name }, secure);
      clearPendingShopRegistration(response, secure);
      return response;
    }

    if (body.action === "login") {
      const normalized = normalizeEmailIdentifier(body.identifier);
      const pin = String(body.pin || "");
      const ip = clientIp(request);
      const emailLimit = checkRateLimit(`login:email:${normalized}`, 5, 15 * 60 * 1000);
      const ipLimit = checkRateLimit(`login:ip:${ip}`, 15, 15 * 60 * 1000);
      if (!emailLimit.allowed || !ipLimit.allowed) {
        const retryAfter = Math.max(emailLimit.retryAfterSeconds, ipLimit.retryAfterSeconds, 60);
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Try again in 15 minutes or use Forgot PIN." },
          { status: 429, headers: { "Retry-After": String(retryAfter) } }
        );
      }
      const found = await db.from("shops")
        .select("id,name,pin_hash,recovery_code_hash")
        .eq("email", normalized)
        .maybeSingle();
      if (found.error) throw found.error;
      if (!found.data || !(await bcrypt.compare(pin, found.data.pin_hash))) {
        return NextResponse.json({ error: "Email or PIN is incorrect." }, { status: 401 });
      }
      clearRateLimit(`login:email:${normalized}`);
      assertShopSessionConfigured();

      let recoveryCode: string | undefined;
      if (!found.data.recovery_code_hash) {
        recoveryCode = createRecoveryCode();
        const initialized = await db.from("shops")
          .update({ recovery_code_hash: await bcrypt.hash(recoveryCode, 12) })
          .eq("id", found.data.id)
          .is("recovery_code_hash", null)
          .select("id")
          .maybeSingle();
        if (initialized.error) throw initialized.error;
        if (!initialized.data) recoveryCode = undefined;
      }
      const response = NextResponse.json({
        shop: { id: found.data.id, name: found.data.name },
        ...(recoveryCode ? { recoveryCode } : {})
      });
      setShopSession(response, { id: found.data.id, name: found.data.name }, secure);
      return response;
    }

    if (body.action === "reset_pin_with_recovery") {
      const identifier = normalizeEmailIdentifier(body.identifier);
      const recoveryCode = String(body.recoveryCode || "").trim().toUpperCase();
      const pin = String(body.pin || "");
      const confirmPin = String(body.confirmPin || "");
      if (!/^[A-F0-9]{48}$/.test(recoveryCode)) {
        return NextResponse.json({ error: "Enter the 48-character recovery code saved during registration." }, { status: 400 });
      }
      if (!/^\d{4,6}$/.test(pin)) return NextResponse.json({ error: "PIN must contain 4 to 6 digits." }, { status: 400 });
      if (pin !== confirmPin) return NextResponse.json({ error: "The PIN entries do not match." }, { status: 400 });

      const ip = clientIp(request);
      const emailLimit = checkRateLimit(`recovery:email:${identifier}`, 5, 15 * 60 * 1000);
      const ipLimit = checkRateLimit(`recovery:ip:${ip}`, 15, 15 * 60 * 1000);
      if (!emailLimit.allowed || !ipLimit.allowed) {
        const retryAfter = Math.max(emailLimit.retryAfterSeconds, ipLimit.retryAfterSeconds, 60);
        return NextResponse.json(
          { error: "Too many recovery attempts. Try again in 15 minutes." },
          { status: 429, headers: { "Retry-After": String(retryAfter) } }
        );
      }

      const found = await db.from("shops")
        .select("id,recovery_code_hash")
        .eq("email", identifier)
        .maybeSingle();
      if (found.error) throw found.error;
      if (!found.data?.recovery_code_hash || !(await bcrypt.compare(recoveryCode, found.data.recovery_code_hash))) {
        return NextResponse.json({ error: "Email or recovery code is incorrect." }, { status: 401 });
      }
      clearRateLimit(`recovery:email:${identifier}`);

      const nextRecoveryCode = createRecoveryCode();
      const updated = await db.from("shops")
        .update({
          pin_hash: await bcrypt.hash(pin, 12),
          recovery_code_hash: await bcrypt.hash(nextRecoveryCode, 12)
        })
        .eq("id", found.data.id)
        .eq("recovery_code_hash", found.data.recovery_code_hash)
        .select("id")
        .maybeSingle();
      if (updated.error) throw updated.error;
      if (!updated.data) {
        return NextResponse.json({ error: "That recovery code was already used. Sign in or use your latest code." }, { status: 409 });
      }
      return NextResponse.json({ ok: true, recoveryCode: nextRecoveryCode });
    }

    if (body.action === "update_profile") {
      const session = getShopSession(request);
      if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
      const name = String(body.name || "").trim();
      const phone = normalizePhone(body.phone);
      if (!name) return NextResponse.json({ error: "Enter a shop name." }, { status: 400 });
      if (name.length > 120) return NextResponse.json({ error: "Shop name must be 120 characters or fewer." }, { status: 400 });

      if (phone) {
        const conflict = await db
          .from("shops")
          .select("id")
          .in("phone", phoneVariants(phone))
          .neq("id", session.shopId)
          .limit(1)
          .maybeSingle();
        if (conflict.error) throw conflict.error;
        if (conflict.data) {
          return NextResponse.json({ error: "That phone number is already linked to another shop." }, { status: 409 });
        }
      }

      const updated = await db
        .from("shops")
        .update({ name, phone })
        .eq("id", session.shopId)
        .select("id,name,email,phone,created_at")
        .maybeSingle();
      if (updated.error) {
        if (updated.error.code === "23505") {
          return NextResponse.json({ error: "That phone number is already registered to another shop." }, { status: 409 });
        }
        throw updated.error;
      }
      if (!updated.data) return NextResponse.json({ error: "Shop not found." }, { status: 404 });

      assertShopSessionConfigured();
      const response = NextResponse.json({
        ok: true,
        shop: {
          id: updated.data.id,
          name: updated.data.name,
          email: updated.data.email || "",
          phone: updated.data.phone || "",
          createdAt: updated.data.created_at || ""
        }
      });
      setShopSession(response, { id: updated.data.id, name: updated.data.name }, secure);
      return response;
    }

    if (body.action === "regenerate_recovery_code") {
      const session = getShopSession(request);
      if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
      const pinLimit = checkRateLimit(`pin-verify:${session.shopId}`, 5, 15 * 60 * 1000);
      if (!pinLimit.allowed) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Try again in 15 minutes." },
          { status: 429, headers: { "Retry-After": String(pinLimit.retryAfterSeconds) } }
        );
      }
      const currentPin = String(body.currentPin || "");
      if (!currentPin) return NextResponse.json({ error: "Enter your current PIN." }, { status: 400 });
      const shopRow = await db.from("shops").select("pin_hash").eq("id", session.shopId).maybeSingle();
      if (shopRow.error) throw shopRow.error;
      if (!shopRow.data || !(await bcrypt.compare(currentPin, shopRow.data.pin_hash))) {
        return NextResponse.json({ error: "Current PIN is incorrect." }, { status: 401 });
      }
      clearRateLimit(`pin-verify:${session.shopId}`);
      const nextRecoveryCode = createRecoveryCode();
      const updated = await db
        .from("shops")
        .update({ recovery_code_hash: await bcrypt.hash(nextRecoveryCode, 12) })
        .eq("id", session.shopId);
      if (updated.error) throw updated.error;
      return NextResponse.json({ ok: true, recoveryCode: nextRecoveryCode });
    }

    if (body.action === "reset_pin") {
      const session = getShopSession(request);
      if (!session) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
      const pinLimit = checkRateLimit(`pin-verify:${session.shopId}`, 5, 15 * 60 * 1000);
      if (!pinLimit.allowed) {
        return NextResponse.json(
          { error: "Too many incorrect PIN attempts. Try again in 15 minutes." },
          { status: 429, headers: { "Retry-After": String(pinLimit.retryAfterSeconds) } }
        );
      }
      const currentPin = String(body.currentPin || "");
      const pin = String(body.pin || "");
      const confirmPin = String(body.confirmPin || "");
      if (!currentPin) return NextResponse.json({ error: "Enter your current PIN." }, { status: 400 });
      if (!/^\d{4,6}$/.test(pin)) return NextResponse.json({ error: "PIN must contain 4 to 6 digits." }, { status: 400 });
      if (pin !== confirmPin) return NextResponse.json({ error: "The PIN entries do not match." }, { status: 400 });
      const shopRow = await db.from("shops").select("pin_hash").eq("id", session.shopId).maybeSingle();
      if (shopRow.error) throw shopRow.error;
      if (!shopRow.data || !(await bcrypt.compare(currentPin, shopRow.data.pin_hash))) {
        return NextResponse.json({ error: "Current PIN is incorrect." }, { status: 401 });
      }
      clearRateLimit(`pin-verify:${session.shopId}`);
      const updated = await db.from("shops").update({ pin_hash: await bcrypt.hash(pin, 12) }).eq("id", session.shopId);
      if (updated.error) throw updated.error;
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    if (error instanceof InputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("[api/shop] unexpected error:", error);
    return NextResponse.json({ error: "Shop request failed." }, { status: 500 });
  }
}
