import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(request: NextRequest) {
  const token = String(request.nextUrl.searchParams.get("token") || "").trim();
  if (!token || token.length > 128) {
    return NextResponse.json({ error: "Missing or invalid item token." }, { status: 400 });
  }

  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return NextResponse.json({ error: "Server configuration missing." }, { status: 500 });
  }

  const db = createClient(url, key);
  const stockResult = await db
    .from("stock")
    .select("qr_token,shop_id,item_id,arrival_date,region,in_stock")
    .eq("qr_token", token)
    .maybeSingle();

  if (stockResult.error) {
    return NextResponse.json({ error: "Unable to load produce details." }, { status: 500 });
  }
  if (!stockResult.data) {
    return NextResponse.json({ error: "Produce not found." }, { status: 404 });
  }

  const [itemResult, shopResult] = await Promise.all([
    db
      .from("items")
      .select("id,names,photo_url,card,shelf_life_days,nutrition,gi,nutrition_source,faq")
      .eq("id", stockResult.data.item_id)
      .maybeSingle(),
    db
      .from("shops")
      .select("name")
      .eq("id", stockResult.data.shop_id)
      .maybeSingle()
  ]);

  if (itemResult.error || !itemResult.data) {
    return NextResponse.json({ error: "Produce item not found." }, { status: 404 });
  }

  return NextResponse.json({
    shopName: shopResult.data?.name || "",
    stock: {
      qr_token: stockResult.data.qr_token,
      arrival_date: stockResult.data.arrival_date,
      region: stockResult.data.region,
      in_stock: stockResult.data.in_stock
    },
    item: itemResult.data
  }, { headers: { "Cache-Control": "no-store" } });
}
