import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getShopSession } from "../../../lib/shop-session";
import { askProvider } from "../../../lib/ai-provider";
import { lookupIndianFood, lookupInternationalFood, type NutritionLookup } from "../../../lib/food-data";

const aiProviders = [
  { provider: "groq", key: "GROQ_API_KEY", model: "openai/gpt-oss-20b" },
  { provider: "gemini", key: "GEMINI_API_KEY", model: "gemini-3.1-flash-lite" },
  { provider: "openai", key: "OPENAI_API_KEY", model: "gpt-5.4-mini" },
  { provider: "anthropic", key: "ANTHROPIC_API_KEY", model: "claude-sonnet-4-6" },
  { provider: "mistral", key: "MISTRAL_API_KEY", model: "mistral-small-2603" },
  { provider: "openrouter", key: "OPENROUTER_API_KEY", model: "openrouter/free" }
];

function supabase() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase server secrets are missing.");
  return createClient(url, key);
}

type ItemInput = {
  name: string;
  name_hi: string;
  name_mr: string;
  storage: string;
  storage_hi: string;
  storage_mr: string;
  usage_en: string;
  usage_hi: string;
  usage_mr: string;
  shelf_life_days: number;
  source: string;
  carbs: number;
  sugar: number;
};

type StockRecord = {
  qr_token: string;
  item_id: string;
  arrival_date: string;
  region: string;
  in_stock: boolean;
  shop_id?: string;
};

async function itemShopAccess(db: ReturnType<typeof supabase>, shopId: string, itemId: string) {
  const links = await db.from("stock").select("shop_id").eq("item_id", itemId);
  if (links.error) throw links.error;
  const shopIds = new Set((links.data || []).map((link) => link.shop_id));
  return {
    owned: shopIds.has(shopId),
    shared: shopIds.size > 1
  };
}

function parseArrivalDate(value: unknown): string | null {
  if (value === undefined || value === null || String(value).trim() === "") {
    return new Date().toISOString().slice(0, 10);
  }
  const text = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const parsed = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) return null;
  return text;
}

function parseItemInput(body: Record<string, unknown>): ItemInput | string {
  const name = String(body.name || "").trim();
  const name_hi = String(body.name_hi || "").trim().slice(0, 120);
  const name_mr = String(body.name_mr || "").trim().slice(0, 120);
  const source = String(body.source || "").trim();
  const storage = String(body.storage || "").trim();
  const storage_hi = String(body.storage_hi || "").trim().slice(0, 500);
  const storage_mr = String(body.storage_mr || "").trim().slice(0, 500);
  const usage_en = String(body.usage_en || "").trim().slice(0, 500);
  const usage_hi = String(body.usage_hi || "").trim().slice(0, 500);
  const usage_mr = String(body.usage_mr || "").trim().slice(0, 500);
  const rawShelfLife = body.shelf_life_days === undefined || body.shelf_life_days === "" ? 3 : Number(body.shelf_life_days);
  const nutrition = body.nutrition && typeof body.nutrition === "object"
    ? body.nutrition as Record<string, unknown>
    : {};
  const carbs = nutrition.carbs_g;
  const sugar = nutrition.sugar_g;
  if (!name) return "Enter an English item name.";
  if (name.length > 100) return "Item name must be 100 characters or fewer.";
  if (!source) return "Enter an IFCT 2017 or USDA source.";
  if (source.length > 500) return "Nutrition source must be 500 characters or fewer.";
  if (typeof carbs !== "number" || typeof sugar !== "number"
    || !Number.isFinite(carbs) || !Number.isFinite(sugar)
    || carbs < 0 || sugar < 0 || carbs > 100 || sugar > 100) {
    return "Enter carbohydrate and sugar values from 0 to 100 g per 100 g.";
  }
  if (sugar > carbs) {
    return "Sugar cannot exceed total carbohydrates per 100 g.";
  }
  if (!Number.isFinite(rawShelfLife) || rawShelfLife < 1 || rawShelfLife > 365) {
    return "Enter shelf life between 1 and 365 days.";
  }
  if (!storage) return "Enter or generate a storage tip before saving this item.";
  if (storage.length > 500) return "Storage tip must be 500 characters or fewer.";
  return {
    name,
    name_hi,
    name_mr,
    storage,
    storage_hi,
    storage_mr,
    usage_en,
    usage_hi,
    usage_mr,
    shelf_life_days: Math.round(rawShelfLife),
    source,
    carbs,
    sugar
  };
}

function itemFields(item: ItemInput) {
  return {
    names: { en: item.name, hi: item.name_hi, mr: item.name_mr },
    photo_url: "",
    card: {
      storage_en: item.storage,
      storage_hi: item.storage_hi,
      storage_mr: item.storage_mr,
      usage_en: item.usage_en,
      usage_hi: item.usage_hi,
      usage_mr: item.usage_mr,
      shelf_life_days: item.shelf_life_days
    },
    shelf_life_days: item.shelf_life_days,
    nutrition: { carbs_g: item.carbs, sugar_g: item.sugar },
    gi: null,
    nutrition_source: item.source,
    faq: []
  };
}

export async function GET(request: NextRequest) {
  try {
    const session = getShopSession(request);
    if (!session) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const db = supabase();
    const stock = await db.from("stock")
      .select("qr_token,item_id,arrival_date,region,in_stock")
      .eq("shop_id", session.shopId)
      .order("updated_at", { ascending: false });
    if (stock.error) throw stock.error;
    const stockByItem = new Map<string, StockRecord>();
    for (const record of stock.data || []) {
      if (!stockByItem.has(record.item_id)) stockByItem.set(record.item_id, record);
    }
    const itemIds = [...stockByItem.keys()];
    if (!itemIds.length) return NextResponse.json({ items: [] });
    const items = await db.from("items")
      .select("id,names,photo_url,card,shelf_life_days,nutrition,gi,nutrition_source,created_at")
      .in("id", itemIds)
      .order("created_at", { ascending: false });
    if (items.error) throw items.error;
    const allLinks = await db.from("stock").select("item_id,shop_id").in("item_id", items.data.map((item) => item.id));
    if (allLinks.error) throw allLinks.error;
    const itemShopIds = new Map<string, Set<string>>();
    for (const link of allLinks.data || []) {
      const shopsForItem = itemShopIds.get(link.item_id) || new Set<string>();
      shopsForItem.add(link.shop_id);
      itemShopIds.set(link.item_id, shopsForItem);
    }
    return NextResponse.json({
      items: (items.data || []).map((item) => ({
        ...item,
        stock: stockByItem.get(item.id) || null,
        canEdit: itemShopIds.get(item.id)?.size === 1 && itemShopIds.get(item.id)?.has(session.shopId)
      }))
    });
  } catch (error) {
    const message = error && typeof error === "object" && "message" in error && typeof error.message === "string"
      ? error.message
      : "Unable to load your store.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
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

    const session = getShopSession(request);
    if (!session) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    }

    if (body.action === "suggest_item") {
      const name = String(body.name || "").trim();
      const regionDataset = body.regionDataset;
      if (!name || name.length > 100) {
        return NextResponse.json({ error: "Enter a produce name under 100 characters." }, { status: 400 });
      }
      if (regionDataset !== "India" && regionDataset !== "International") {
        return NextResponse.json({ error: "Choose India or International for the nutrition source." }, { status: 400 });
      }
      let nutrition: NutritionLookup;
      try {
        nutrition = regionDataset === "India"
          ? await lookupIndianFood(name)
          : await lookupInternationalFood(name);
      } catch (lookupError) {
        return NextResponse.json(
          { error: lookupError instanceof Error ? lookupError.message : "Nutrition lookup failed." },
          { status: 422 }
        );
      }
      let storageTip = "";
      let storageHi = "";
      let storageMr = "";
      let nameHi = "";
      let nameMr = "";
      let usageEn = "";
      let usageHi = "";
      let usageMr = "";
      let shelfLifeDays = 4;
      let aiWarning = nutrition.warning;
      const ai = aiProviders.find((candidate) => process.env[candidate.key]);

      if (ai) {
        try {
          const result = await askProvider(
            ai.provider,
            ai.model,
            [
              "For the named produce, return ONLY a compact JSON object with short strings:",
              '"name_hi": standard Hindi name in Devanagari (e.g. केला, आलू),',
              '"name_mr": standard Marathi name in Devanagari (e.g. केळी, बटाटा),',
              '"storage_tip": brief English home-storage tip (<=140 chars),',
              '"storage_hi": Hindi translation (<=160 chars),',
              '"storage_mr": Marathi translation (<=160 chars),',
              '"usage_en": brief culinary use in English (<=100 chars),',
              '"usage_hi": Hindi translation (<=120 chars),',
              '"usage_mr": Marathi translation (<=120 chars),',
              '"shelf_life_days": integer home shelf life in days (1 to 30).'
            ].join(" "),
            JSON.stringify({ produce: nutrition.name })
          );
          const json = result.match(/\{[\s\S]*\}/)?.[0] || result;
          const parsed = JSON.parse(json) as Record<string, unknown>;
          if (typeof parsed.storage_tip === "string") storageTip = parsed.storage_tip.trim().slice(0, 180);
          if (typeof parsed.storage_hi === "string") storageHi = parsed.storage_hi.trim().slice(0, 220);
          if (typeof parsed.storage_mr === "string") storageMr = parsed.storage_mr.trim().slice(0, 220);
          if (typeof parsed.name_hi === "string") nameHi = parsed.name_hi.trim().slice(0, 100);
          if (typeof parsed.name_mr === "string") nameMr = parsed.name_mr.trim().slice(0, 100);
          if (typeof parsed.usage_en === "string") usageEn = parsed.usage_en.trim().slice(0, 140);
          if (typeof parsed.usage_hi === "string") usageHi = parsed.usage_hi.trim().slice(0, 180);
          if (typeof parsed.usage_mr === "string") usageMr = parsed.usage_mr.trim().slice(0, 180);
          if (typeof parsed.shelf_life_days === "number" && Number.isFinite(parsed.shelf_life_days)) {
            shelfLifeDays = Math.min(30, Math.max(1, Math.round(parsed.shelf_life_days)));
          }
        } catch {
          aiWarning = [aiWarning, "Verified nutrition loaded; AI tip was unavailable so a default tip was added for review."].filter(Boolean).join(" ");
        }
      } else {
        aiWarning = [aiWarning, "Verified nutrition loaded; configure an AI key for auto-generated storage tips and translations."].filter(Boolean).join(" ");
      }
      if (!storageTip) {
        storageTip = "Store in a cool, dry, well-ventilated spot or refrigerate once cut.";
      }
      return NextResponse.json({
        ...nutrition,
        warning: aiWarning,
        storageTip,
        name_hi: nameHi,
        name_mr: nameMr,
        storage_hi: storageHi,
        storage_mr: storageMr,
        usage_en: usageEn,
        usage_hi: usageHi,
        usage_mr: usageMr,
        shelf_life_days: shelfLifeDays
      });
    }

    const db = supabase();

    if (body.action === "add_item") {
      const item = parseItemInput(body);
      if (typeof item === "string") return NextResponse.json({ error: item }, { status: 400 });
      const arrivalDate = parseArrivalDate(body.arrival);
      if (!arrivalDate) return NextResponse.json({ error: "Enter a valid arrival date (YYYY-MM-DD)." }, { status: 400 });

      const created = await db.from("items").insert({
        ...itemFields(item),
        approved: true
      }).select("id").single();
      if (created.error) throw created.error;
      const qrToken = crypto.randomUUID();
      const stockCreated = await db.from("stock").insert({
        qr_token: qrToken,
        shop_id: session.shopId,
        item_id: created.data.id,
        arrival_date: arrivalDate,
        region: String(body.region || "").trim().slice(0, 100),
        in_stock: true
      });
      if (stockCreated.error) {
        const rollback = await db.from("items").delete().eq("id", created.data.id);
        if (rollback.error) {
          throw new Error(`QR setup failed and item cleanup failed: ${rollback.error.message}`);
        }
        throw new Error(`QR setup failed; the item was not saved: ${stockCreated.error.message}`);
      }
      return NextResponse.json({ itemId: created.data.id, qrToken });
    }

    if (body.action === "update_item") {
      const itemId = String(body.itemId || "").trim();
      if (!itemId) return NextResponse.json({ error: "Select an item to edit." }, { status: 400 });
      const item = parseItemInput(body);
      if (typeof item === "string") return NextResponse.json({ error: item }, { status: 400 });
      const access = await itemShopAccess(db, session.shopId, itemId);
      if (!access.owned) return NextResponse.json({ error: "This item is not in your store." }, { status: 404 });
      if (access.shared) return NextResponse.json({ error: "This item is shared with another shop and cannot be edited here." }, { status: 409 });
      const existing = await db.from("items")
        .select("id,names,card")
        .eq("id", itemId)
        .maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data) return NextResponse.json({ error: "This item is not in your store." }, { status: 404 });
      const updated = await db.from("items").update({
        names: {
          ...existing.data.names,
          en: item.name,
          ...(item.name_hi ? { hi: item.name_hi } : {}),
          ...(item.name_mr ? { mr: item.name_mr } : {})
        },
        card: {
          ...existing.data.card,
          storage_en: item.storage,
          ...(item.storage_hi ? { storage_hi: item.storage_hi } : {}),
          ...(item.storage_mr ? { storage_mr: item.storage_mr } : {}),
          ...(item.usage_en ? { usage_en: item.usage_en } : {}),
          ...(item.usage_hi ? { usage_hi: item.usage_hi } : {}),
          ...(item.usage_mr ? { usage_mr: item.usage_mr } : {}),
          shelf_life_days: item.shelf_life_days
        },
        shelf_life_days: item.shelf_life_days,
        nutrition: { carbs_g: item.carbs, sugar_g: item.sugar },
        nutrition_source: item.source
      }).eq("id", itemId).select("id").maybeSingle();
      if (updated.error) throw updated.error;
      if (!updated.data) return NextResponse.json({ error: "This item is no longer in your store." }, { status: 404 });
      return NextResponse.json({ itemId: updated.data.id });
    }

    if (body.action === "delete_item") {
      const itemId = String(body.itemId || "").trim();
      if (!itemId) return NextResponse.json({ error: "Select an item to remove." }, { status: 400 });
      const access = await itemShopAccess(db, session.shopId, itemId);
      if (!access.owned) return NextResponse.json({ error: "This item is not in your store." }, { status: 404 });
      if (access.shared) {
        const removed = await db.from("stock").delete().eq("item_id", itemId).eq("shop_id", session.shopId);
        if (removed.error) throw removed.error;
        return NextResponse.json({ ok: true, removedFromStore: true });
      }
      const deleted = await db.from("items").delete()
        .eq("id", itemId)
        .select("id")
        .maybeSingle();
      if (deleted.error) throw deleted.error;
      if (!deleted.data) return NextResponse.json({ error: "This item is not in your store." }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (body.action === "toggle_stock") {
      const shopId = session.shopId;
      const itemId = String(body.itemId || "").trim();
      if (!itemId) return NextResponse.json({ error: "Select an item." }, { status: 400 });
      if (typeof body.inStock !== "boolean") return NextResponse.json({ error: "Invalid stock status." }, { status: 400 });
      const access = await itemShopAccess(db, shopId, itemId);
      if (!access.owned) return NextResponse.json({ error: "This item is not in your store." }, { status: 404 });
      const existing = await db.from("stock").select("qr_token").eq("shop_id", shopId).eq("item_id", itemId).maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data) {
        return NextResponse.json({ error: "Create a QR code for this item first." }, { status: 400 });
      }
      const updated = await db.from("stock")
        .update({ in_stock: body.inStock, updated_at: new Date().toISOString() })
        .eq("qr_token", existing.data.qr_token)
        .eq("shop_id", shopId)
        .eq("item_id", itemId);
      if (updated.error) throw updated.error;
      return NextResponse.json({ ok: true, inStock: body.inStock });
    }

    if (body.action === "save_stock") {
      const shopId = session.shopId;
      const itemId = String(body.itemId || "").trim();
      if (!shopId || !itemId) return NextResponse.json({ error: "Select a shop and item." }, { status: 400 });
      const arrivalDate = parseArrivalDate(body.arrival);
      if (!arrivalDate) return NextResponse.json({ error: "Enter a valid arrival date (YYYY-MM-DD)." }, { status: 400 });
      const access = await itemShopAccess(db, shopId, itemId);
      if (!access.owned) return NextResponse.json({ error: "This item is not in your store." }, { status: 404 });
      const existing = await db.from("stock").select("qr_token").eq("shop_id", shopId).eq("item_id", itemId).maybeSingle();
      if (existing.error) throw existing.error;
      const qrToken = existing.data?.qr_token || crypto.randomUUID();
      if (existing.data) {
        const updated = await db.from("stock").update({
          arrival_date: arrivalDate,
          region: String(body.region || "").trim().slice(0, 100),
          in_stock: true,
          updated_at: new Date().toISOString()
        }).eq("qr_token", qrToken).eq("shop_id", shopId).eq("item_id", itemId);
        if (updated.error) throw updated.error;
      } else {
        const created = await db.from("stock").insert({
          qr_token: qrToken,
          shop_id: shopId,
          item_id: itemId,
          arrival_date: arrivalDate,
          region: String(body.region || "").trim().slice(0, 100),
          in_stock: true
        });
        if (created.error) throw created.error;
      }
      return NextResponse.json({ qrToken });
    }

    return NextResponse.json({ error: "Unknown action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Request failed." }, { status: 500 });
  }
}
