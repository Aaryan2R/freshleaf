import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false, error: "Database config missing" }, { status: 500 });
  }
  const db = createClient(url, key);
  const { error } = await db.from("items").select("id", { count: "exact", head: true });
  if (error) {
    return NextResponse.json({ ok: false, error: "Database check failed" }, { status: 500 });
  }
  return NextResponse.json(
    { ok: true, service: "freshleaf", db: "connected" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
