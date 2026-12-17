import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getShopSession } from "../../../lib/shop-session";
import { askProvider } from "../../../lib/ai-provider";
import { lookupIndianFood, lookupInternationalFood, lookupProducePhoto, type NutritionLookup } from "../../../lib/food-data";
import { checkRateLimit } from "../../../lib/rate-limit";
import type { FaqItem } from "../../../lib/produce-types";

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
  photo_url: string;
  storage: string;
  storage_hi: string;
  storage_mr: string;
  pick_en: string;
  pick_hi: string;
  pick_mr: string;
  wash_en: string;
  wash_hi: string;
  wash_mr: string;
  usage_en: string;
  usage_hi: string;
  usage_mr: string;
  portion_unit_en: string;
  portion_unit_hi: string;
  portion_unit_mr: string;
  portion_grams: number;
  safe_daily_en: string;
  safe_daily_hi: string;
  safe_daily_mr: string;
  vendor_pitch_en: string;
  vendor_pitch_hi: string;
  vendor_pitch_mr: string;
  zero_waste_en: string;
  zero_waste_hi: string;
  zero_waste_mr: string;
  shelf_life_days: number;
  gi: number | null;
  source: string;
  nutrition: Record<string, number>;
  faq: FaqItem[];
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

function safeStr(value: unknown, maxLen = 500): string {
  return String(value || "").trim().slice(0, maxLen);
}

function sanitizePhotoUrl(value: unknown): string {
  const raw = String(value || "").trim().slice(0, 600);
  if (!raw) return "";
  try {
    const u = new URL(raw);
    if (u.protocol === "https:" || u.protocol === "http:") return u.toString();
  } catch {}
  return "";
}

function sanitizeFaq(value: unknown): FaqItem[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry) => entry && typeof entry === "object")
    .slice(0, 6)
    .map((entry) => {
      const rec = entry as Record<string, unknown>;
      return {
        q_en: safeStr(rec.q_en, 160),
        q_hi: safeStr(rec.q_hi, 180),
        q_mr: safeStr(rec.q_mr, 180),
        a_en: safeStr(rec.a_en, 360),
        a_hi: safeStr(rec.a_hi, 420),
        a_mr: safeStr(rec.a_mr, 420)
      };
    })
    .filter((item) => item.q_en && item.a_en);
}

function parseNutritionObject(raw: unknown): Record<string, number> | string {
  const input = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const carbs = input.carbs_g;
  const sugar = input.sugar_g;
  if (
    typeof carbs !== "number" || typeof sugar !== "number" ||
    !Number.isFinite(carbs) || !Number.isFinite(sugar) ||
    carbs < 0 || sugar < 0 || carbs > 100 || sugar > 100
  ) {
    return "Enter carbohydrate and sugar values from 0 to 100 g per 100 g.";
  }
  if (sugar > carbs) {
    return "Sugar cannot exceed total carbohydrates per 100 g.";
  }
  const clean: Record<string, number> = { carbs_g: carbs, sugar_g: sugar };
  const optionalBounds: Array<[string, number]> = [
    ["calories", 950],
    ["fibre_g", 100],
    ["protein_g", 100],
    ["fat_g", 100],
    ["vit_c_mg", 5000],
    ["calcium_mg", 5000],
    ["iron_mg", 500]
  ];
  for (const [field, maxVal] of optionalBounds) {
    const v = input[field];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= maxVal) {
      clean[field] = v;
    }
  }
  return clean;
}

function parseItemInput(body: Record<string, unknown>): ItemInput | string {
  const name = safeStr(body.name, 100);
  const source = safeStr(body.source, 500);
  const storage = safeStr(body.storage, 500);
  const rawShelfLife = body.shelf_life_days === undefined || body.shelf_life_days === "" ? 3 : Number(body.shelf_life_days);
  const rawPortionGrams = body.portion_grams === undefined || body.portion_grams === "" ? 100 : Number(body.portion_grams);
  const rawGi = body.gi === undefined || body.gi === null || body.gi === "" ? null : Number(body.gi);

  if (!name) return "Enter an English item name.";
  if (!source) return "Enter an IFCT 2017 or USDA source.";
  const nutrition = parseNutritionObject(body.nutrition);
  if (typeof nutrition === "string") return nutrition;
  if (!Number.isFinite(rawShelfLife) || rawShelfLife < 1 || rawShelfLife > 365) {
    return "Enter shelf life between 1 and 365 days.";
  }
  if (!Number.isFinite(rawPortionGrams) || rawPortionGrams < 5 || rawPortionGrams > 2000) {
    return "Enter portion weight between 5 and 2000 grams.";
  }
  if (rawGi !== null && (!Number.isFinite(rawGi) || rawGi < 1 || rawGi > 115)) {
    return "Glycemic index must be between 1 and 115.";
  }
  if (!storage) return "Enter or generate a storage tip before saving this item.";

  return {
    name,
    name_hi: safeStr(body.name_hi, 120),
    name_mr: safeStr(body.name_mr, 120),
    photo_url: sanitizePhotoUrl(body.photo_url),
    storage,
    storage_hi: safeStr(body.storage_hi, 500),
    storage_mr: safeStr(body.storage_mr, 500),
    pick_en: safeStr(body.pick_en, 400),
    pick_hi: safeStr(body.pick_hi, 450),
    pick_mr: safeStr(body.pick_mr, 450),
    wash_en: safeStr(body.wash_en, 400),
    wash_hi: safeStr(body.wash_hi, 450),
    wash_mr: safeStr(body.wash_mr, 450),
    usage_en: safeStr(body.usage_en, 500),
    usage_hi: safeStr(body.usage_hi, 500),
    usage_mr: safeStr(body.usage_mr, 500),
    portion_unit_en: safeStr(body.portion_unit_en, 80) || "1 medium serving",
    portion_unit_hi: safeStr(body.portion_unit_hi, 100),
    portion_unit_mr: safeStr(body.portion_unit_mr, 100),
    portion_grams: Math.round(rawPortionGrams),
    safe_daily_en: safeStr(body.safe_daily_en, 400),
    safe_daily_hi: safeStr(body.safe_daily_hi, 450),
    safe_daily_mr: safeStr(body.safe_daily_mr, 450),
    vendor_pitch_en: safeStr(body.vendor_pitch_en, 400),
    vendor_pitch_hi: safeStr(body.vendor_pitch_hi, 450),
    vendor_pitch_mr: safeStr(body.vendor_pitch_mr, 450),
    zero_waste_en: safeStr(body.zero_waste_en, 350),
    zero_waste_hi: safeStr(body.zero_waste_hi, 400),
    zero_waste_mr: safeStr(body.zero_waste_mr, 400),
    shelf_life_days: Math.round(rawShelfLife),
    gi: rawGi !== null ? Math.round(rawGi) : null,
    source,
    nutrition,
    faq: sanitizeFaq(body.faq)
  };
}

function itemFields(item: ItemInput) {
  return {
    names: { en: item.name, hi: item.name_hi, mr: item.name_mr },
    photo_url: item.photo_url,
    card: {
      storage_en: item.storage,
      storage_hi: item.storage_hi,
      storage_mr: item.storage_mr,
      pick_en: item.pick_en,
      pick_hi: item.pick_hi,
      pick_mr: item.pick_mr,
      wash_en: item.wash_en,
      wash_hi: item.wash_hi,
      wash_mr: item.wash_mr,
      usage_en: item.usage_en,
      usage_hi: item.usage_hi,
      usage_mr: item.usage_mr,
      portion_unit_en: item.portion_unit_en,
      portion_unit_hi: item.portion_unit_hi,
      portion_unit_mr: item.portion_unit_mr,
      portion_grams: item.portion_grams,
      safe_daily_en: item.safe_daily_en,
      safe_daily_hi: item.safe_daily_hi,
      safe_daily_mr: item.safe_daily_mr,
      vendor_pitch_en: item.vendor_pitch_en,
      vendor_pitch_hi: item.vendor_pitch_hi,
      vendor_pitch_mr: item.vendor_pitch_mr,
      zero_waste_en: item.zero_waste_en,
      zero_waste_hi: item.zero_waste_hi,
      zero_waste_mr: item.zero_waste_mr,
      shelf_life_days: item.shelf_life_days
    },
    shelf_life_days: item.shelf_life_days,
    nutrition: item.nutrition,
    gi: item.gi,
    nutrition_source: item.source,
    faq: item.faq
  };
}

function buildDefaultFaqs(produceName: string, storageTip: string, washTip: string, portionUnit: string, portionGrams: number, safeDaily: string): FaqItem[] {
  return [
    {
      q_en: `How do I store ${produceName} at home?`,
      q_hi: `${produceName} को घर पर कैसे रखें?`,
      q_mr: `${produceName} घरी कसे साठवावे?`,
      a_en: storageTip,
      a_hi: storageTip,
      a_mr: storageTip
    },
    {
      q_en: "Should I wash, peel, or boil it first?",
      q_hi: "क्या इसे पहले धोना, छीलना या उबालना चाहिए?",
      q_mr: "हे धुवावे, सोलावे की आधी उकळावे?",
      a_en: washTip || "Wash thoroughly under clean running water before cutting or cooking.",
      a_hi: "काटने या बनाने से पहले साफ पानी से अच्छे से धो लें।",
      a_mr: "कापण्यापूर्वी किंवा शिजवण्यापूर्वी स्वच्छ वाहत्या पाण्याने नीट धुवा."
    },
    {
      q_en: "How much is a normal daily serving?",
      q_hi: "एक दिन में कितना खाना सही रहता है?",
      q_mr: "दररोजचे सामान्य प्रमाण किती असावे?",
      a_en: safeDaily || `A normal Indian home serving is ${portionUnit} (~${portionGrams} g) as part of a balanced meal.`,
      a_hi: `एक सामान्य घर की सर्विंग लगभग ${portionGrams} ग्राम (${portionUnit}) होती है।`,
      a_mr: `सामान्य घरगुती प्रमाण सुमारे ${portionGrams} ग्रॅम असते.`
    },
    {
      q_en: "How much carbs and sugar does it have?",
      q_hi: "इसमें कितने कार्ब्स और शुगर होते हैं?",
      q_mr: "यात किती कर्बोदके आणि साखर असते?",
      a_en: "Use the portion calculator above to check exact calories, carbohydrates, sugar, fibre, and vitamins for 1 piece, 1 katori, or 1 pao.",
      a_hi: "ऊपर दिए गए पोर्शन कैलकुलेटर में 1 पीस, 1 कटोरी या 1 पाव के हिसाब से कार्ब्स और शुगर देख सकते हैं।",
      a_mr: "वरील पोर्शन कॅल्क्युलेटरमध्ये १ पीस, १ वाटी किंवा १ पाव प्रमाणे अचूक साखर व कर्बोदके पहा."
    }
  ];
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
      .select("id,names,photo_url,card,shelf_life_days,nutrition,gi,nutrition_source,faq,created_at")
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
      const sugLimit = checkRateLimit(`suggest:${session.shopId}`, 25, 15 * 60 * 1000);
      if (!sugLimit.allowed) {
        return NextResponse.json(
          { error: "Auto-fill limit reached briefly. Please try again in a few minutes." },
          { status: 429, headers: { "Retry-After": String(sugLimit.retryAfterSeconds) } }
        );
      }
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

      let photoUrl = nutrition.photo_url || "";
      if (!photoUrl) {
        photoUrl = await lookupProducePhoto(name);
      }

      let storageTip = "";
      let storageHi = "";
      let storageMr = "";
      let nameHi = "";
      let nameMr = "";
      let pickEn = "";
      let pickHi = "";
      let pickMr = "";
      let washEn = "";
      let washHi = "";
      let washMr = "";
      let usageEn = "";
      let usageHi = "";
      let usageMr = "";
      let portionUnitEn = "1 medium serving";
      let portionUnitHi = "1 मध्यम हिस्सा";
      let portionUnitMr = "१ मध्यम वाटा";
      let portionGrams = 100;
      let safeDailyEn = "";
      let safeDailyHi = "";
      let safeDailyMr = "";
      let vendorPitchEn = "";
      let vendorPitchHi = "";
      let vendorPitchMr = "";
      let zeroWasteEn = "";
      let zeroWasteHi = "";
      let zeroWasteMr = "";
      let shelfLifeDays = 4;
      let gi: number | null = null;
      let faq: FaqItem[] = [];
      let aiWarning = nutrition.warning;

      const ai = aiProviders.find((candidate) => process.env[candidate.key]);
      if (ai) {
        try {
          const result = await askProvider(
            ai.provider,
            ai.model,
            [
              "For the named produce, return ONLY a compact valid JSON object (no markdown) tailored strictly to Indian households, Indian weather, and Indian cooking (sabzi, dal, salad, raita, chutney, katori/pao).",
              "IMPORTANT LANGUAGE RULES:",
              "- Hindi (*_hi): Use simple, natural everyday spoken Indian Hindi (bolchal ki Hindi in easy Devanagari using familiar words like फ्रिज, शुगर, कार्ब्स, पानी, उबालकर, कटोरी, पीस, दिन). NEVER use heavy Sanskritized words (like संग्रहण, आहारतज्ज्ञ, मधुमेह) and NEVER mix Marathi words into Hindi.",
              "- Marathi (*_mr): Use clean, natural everyday Marathi.",
              "- NEVER write 'ask your doctor', 'consult your doctor/dietitian', 'safe for diabetics', or 'cure'. Give clear practical culinary/serving guidance.",
              "Keys required:",
              '"name_hi": Hindi name (Devanagari), "name_mr": Marathi name (Devanagari),',
              '"storage_tip": Indian home storage tip in English (<=130 chars), "storage_hi": Hindi, "storage_mr": Marathi,',
              '"pick_en": how Indian buyer picks a fresh one at stall (<=120 chars), "pick_hi": Hindi, "pick_mr": Marathi,',
              '"wash_en": Indian kitchen wash/prep e.g. salt/haldi soak, peel, or boil/steam first (<=130 chars), "wash_hi": Hindi, "wash_mr": Marathi,',
              '"usage_en": how Indians eat/cook it e.g. raw salad vs boil/cook first in sabzi/dal/soup (<=130 chars), "usage_hi": Hindi, "usage_mr": Marathi,',
              '"portion_unit_en": e.g. "1 medium piece" or "1 katori", "portion_unit_hi": Hindi, "portion_unit_mr": Marathi,',
              '"portion_grams": integer grams of that household portion (20 to 300),',
              '"safe_daily_en": practical everyday Indian serving note e.g. "1–2 medium pieces or 1 katori daily in balanced Indian meals" (<=130 chars), "safe_daily_hi": Hindi, "safe_daily_mr": Marathi,',
              '"vendor_pitch_en": 1-line tip for Indian shopkeeper to explain taste/value to buyers (<=130 chars), "vendor_pitch_hi": Hindi, "vendor_pitch_mr": Marathi,',
              '"zero_waste_en": 1-line Indian kitchen idea when produce softens e.g. bhaji/soup/chutney (<=110 chars), "zero_waste_hi": Hindi, "zero_waste_mr": Marathi,',
              '"shelf_life_days": integer days (1 to 30),',
              '"gi": typical published Glycemic Index integer (10 to 95) or null if negligible carbs,',
              '"faq": array of 4 short Q&A objects [{"q_en","q_hi","q_mr","a_en","a_hi","a_mr"}] covering picking fresh, wash/boil prep, daily Indian serving, and carbs/sugar balance.'
            ].join(" "),
            JSON.stringify({ produce: nutrition.name })
          );
          const json = result.match(/\{[\s\S]*\}/)?.[0] || result;
          const parsed = JSON.parse(json) as Record<string, unknown>;
          storageTip = safeStr(parsed.storage_tip, 180);
          storageHi = safeStr(parsed.storage_hi, 220);
          storageMr = safeStr(parsed.storage_mr, 220);
          nameHi = safeStr(parsed.name_hi, 100);
          nameMr = safeStr(parsed.name_mr, 100);
          pickEn = safeStr(parsed.pick_en, 200);
          pickHi = safeStr(parsed.pick_hi, 240);
          pickMr = safeStr(parsed.pick_mr, 240);
          washEn = safeStr(parsed.wash_en, 200);
          washHi = safeStr(parsed.wash_hi, 240);
          washMr = safeStr(parsed.wash_mr, 240);
          usageEn = safeStr(parsed.usage_en, 200);
          usageHi = safeStr(parsed.usage_hi, 240);
          usageMr = safeStr(parsed.usage_mr, 240);
          if (typeof parsed.portion_unit_en === "string" && parsed.portion_unit_en.trim()) {
            portionUnitEn = safeStr(parsed.portion_unit_en, 60);
          }
          portionUnitHi = safeStr(parsed.portion_unit_hi, 80) || portionUnitHi;
          portionUnitMr = safeStr(parsed.portion_unit_mr, 80) || portionUnitMr;
          if (typeof parsed.portion_grams === "number" && Number.isFinite(parsed.portion_grams)) {
            portionGrams = Math.min(400, Math.max(15, Math.round(parsed.portion_grams)));
          }
          safeDailyEn = safeStr(parsed.safe_daily_en, 220);
          safeDailyHi = safeStr(parsed.safe_daily_hi, 260);
          safeDailyMr = safeStr(parsed.safe_daily_mr, 260);
          vendorPitchEn = safeStr(parsed.vendor_pitch_en, 200);
          vendorPitchHi = safeStr(parsed.vendor_pitch_hi, 240);
          vendorPitchMr = safeStr(parsed.vendor_pitch_mr, 240);
          zeroWasteEn = safeStr(parsed.zero_waste_en, 180);
          zeroWasteHi = safeStr(parsed.zero_waste_hi, 220);
          zeroWasteMr = safeStr(parsed.zero_waste_mr, 220);
          if (typeof parsed.shelf_life_days === "number" && Number.isFinite(parsed.shelf_life_days)) {
            shelfLifeDays = Math.min(30, Math.max(1, Math.round(parsed.shelf_life_days)));
          }
          if (typeof parsed.gi === "number" && Number.isFinite(parsed.gi) && parsed.gi >= 1 && parsed.gi <= 115) {
            gi = Math.round(parsed.gi);
          }
          faq = sanitizeFaq(parsed.faq);
        } catch {
          aiWarning = [aiWarning, "Verified nutrition loaded; AI tip was unavailable so defaults were added for review."].filter(Boolean).join(" ");
        }
      } else {
        aiWarning = [aiWarning, "Verified nutrition loaded; configure an AI key for auto-generated tips and translations."].filter(Boolean).join(" ");
      }

      if (!storageTip) storageTip = "Store in a cool, dry, well-ventilated spot or refrigerate once cut.";
      if (!pickEn) pickEn = "Choose firm, blemish-free produce with natural colour and fresh aroma.";
      if (!washEn) washEn = "Wash thoroughly in clean running water (or soak 10 min in mild salt water) before use.";
      if (!safeDailyEn) safeDailyEn = `Typical Indian home serving: ${portionUnitEn} (~${portionGrams} g) as part of a balanced meal.`;
      if (!vendorPitchEn) vendorPitchEn = `Fresh ${nutrition.name} — great for everyday Indian cooking and quick meals.`;
      if (!zeroWasteEn) zeroWasteEn = "Use softened pieces same day in soups, curries, chutneys, or gravies.";
      if (!faq.length) {
        faq = buildDefaultFaqs(nutrition.name, storageTip, washEn, portionUnitEn, portionGrams, safeDailyEn);
      }

      return NextResponse.json({
        ...nutrition,
        photo_url: photoUrl,
        warning: aiWarning,
        storageTip,
        name_hi: nameHi,
        name_mr: nameMr,
        storage_hi: storageHi,
        storage_mr: storageMr,
        pick_en: pickEn,
        pick_hi: pickHi,
        pick_mr: pickMr,
        wash_en: washEn,
        wash_hi: washHi,
        wash_mr: washMr,
        usage_en: usageEn,
        usage_hi: usageHi,
        usage_mr: usageMr,
        portion_unit_en: portionUnitEn,
        portion_unit_hi: portionUnitHi,
        portion_unit_mr: portionUnitMr,
        portion_grams: portionGrams,
        safe_daily_en: safeDailyEn,
        safe_daily_hi: safeDailyHi,
        safe_daily_mr: safeDailyMr,
        vendor_pitch_en: vendorPitchEn,
        vendor_pitch_hi: vendorPitchHi,
        vendor_pitch_mr: vendorPitchMr,
        zero_waste_en: zeroWasteEn,
        zero_waste_hi: zeroWasteHi,
        zero_waste_mr: zeroWasteMr,
        shelf_life_days: shelfLifeDays,
        gi,
        faq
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
      const access = await itemShopAccess(db, session.shopId, itemId);
      if (!access.owned) return NextResponse.json({ error: "This item is not in your store." }, { status: 404 });
      if (access.shared) return NextResponse.json({ error: "This item is shared with another shop and cannot be edited here." }, { status: 409 });
      const item = parseItemInput(body);
      if (typeof item === "string") return NextResponse.json({ error: item }, { status: 400 });
      const existing = await db.from("items")
        .select("id,names,card,nutrition,photo_url,gi,faq")
        .eq("id", itemId)
        .maybeSingle();
      if (existing.error) throw existing.error;
      if (!existing.data) return NextResponse.json({ error: "This item is not in your store." }, { status: 404 });
      const nextFields = itemFields(item);
      const updated = await db.from("items").update({
        names: {
          ...existing.data.names,
          en: item.name,
          ...(item.name_hi ? { hi: item.name_hi } : {}),
          ...(item.name_mr ? { mr: item.name_mr } : {})
        },
        photo_url: item.photo_url || existing.data.photo_url || "",
        card: {
          ...existing.data.card,
          ...nextFields.card
        },
        shelf_life_days: item.shelf_life_days,
        nutrition: { ...(existing.data.nutrition || {}), ...item.nutrition },
        gi: item.gi !== null ? item.gi : existing.data.gi,
        nutrition_source: item.source,
        ...(item.faq.length ? { faq: item.faq } : {})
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

    if (body.action === "bulk_refresh_stock") {
      const shopId = session.shopId;
      const itemIds = Array.isArray(body.itemIds)
        ? body.itemIds.map((id) => String(id || "").trim()).filter(Boolean).slice(0, 100)
        : [];
      if (!itemIds.length) {
        return NextResponse.json({ error: "Select at least one item from your checklist." }, { status: 400 });
      }
      const arrivalDate = parseArrivalDate(body.arrival);
      if (!arrivalDate) {
        return NextResponse.json({ error: "Enter a valid arrival date (YYYY-MM-DD)." }, { status: 400 });
      }
      const updated = await db.from("stock")
        .update({
          arrival_date: arrivalDate,
          in_stock: true,
          updated_at: new Date().toISOString()
        })
        .eq("shop_id", shopId)
        .in("item_id", itemIds)
        .select("item_id");
      if (updated.error) throw updated.error;
      return NextResponse.json({ ok: true, updatedCount: updated.data?.length || 0, arrivalDate });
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
    console.error("[api/manage] unexpected error:", error);
    return NextResponse.json({ error: "Unable to process request." }, { status: 500 });
  }
}
