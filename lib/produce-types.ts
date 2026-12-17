export type FaqItem = {
  q_en: string;
  q_hi: string;
  q_mr: string;
  a_en: string;
  a_hi: string;
  a_mr: string;
};

export type ProduceItem = {
  id: string;
  names: Record<string, string>;
  photo_url?: string;
  card: Record<string, unknown>;
  shelf_life_days: number;
  nutrition: Record<string, number>;
  gi?: number | null;
  nutrition_source: string;
  faq?: FaqItem[];
};

export type StockInfo = {
  qr_token: string;
  arrival_date: string;
  region: string;
  in_stock: boolean;
};

export const NUTRITION_META: Array<{
  key: string;
  label: Record<"en" | "hi" | "mr", string>;
  unit: string;
  decimals: number;
}> = [
  { key: "calories", label: { en: "Calories", hi: "कैलोरी", mr: "कॅलरीज" }, unit: "kcal", decimals: 0 },
  { key: "carbs_g", label: { en: "Carbohydrate", hi: "कार्बोहाइड्रेट", mr: "कर्बोदके" }, unit: "g", decimals: 1 },
  { key: "sugar_g", label: { en: "Sugar", hi: "शुगर (चीनी)", mr: "साखर" }, unit: "g", decimals: 1 },
  { key: "fibre_g", label: { en: "Dietary Fibre", hi: "फाइबर", mr: "तंतुमय पदार्थ" }, unit: "g", decimals: 1 },
  { key: "protein_g", label: { en: "Protein", hi: "प्रोटीन", mr: "प्रथिने" }, unit: "g", decimals: 1 },
  { key: "fat_g", label: { en: "Fat", hi: "वसा (फैट)", mr: "स्निग्ध पदार्थ" }, unit: "g", decimals: 1 },
  { key: "vit_c_mg", label: { en: "Vitamin C", hi: "विटामिन C", mr: "व्हिटॅमिन C" }, unit: "mg", decimals: 1 },
  { key: "calcium_mg", label: { en: "Calcium", hi: "कैल्शियम", mr: "कॅल्शियम" }, unit: "mg", decimals: 1 },
  { key: "iron_mg", label: { en: "Iron", hi: "आयरन", mr: "लोह" }, unit: "mg", decimals: 2 }
];

export function scaleNutrient(value: number, grams: number, decimals: number): string {
  const scaled = (value * grams) / 100;
  if (decimals === 0) return String(Math.round(scaled));
  return Number(scaled.toFixed(decimals)).toString();
}

export function getSugarBadge(sugarPer100g: number | undefined): {
  level: "low" | "medium" | "high";
  label: Record<"en" | "hi" | "mr", string>;
} {
  const val = typeof sugarPer100g === "number" ? sugarPer100g : 0;
  if (val <= 5) {
    return {
      level: "low",
      label: { en: "Low Sugar", hi: "कम शुगर", mr: "कमी साखर" }
    };
  }
  if (val <= 12) {
    return {
      level: "medium",
      label: { en: "Medium Sugar", hi: "मध्यम शुगर", mr: "मध्यम साखर" }
    };
  }
  return {
    level: "high",
    label: { en: "Higher Natural Sugar", hi: "अधिक प्राकृतिक शुगर", mr: "जास्त नैसर्गिक साखर" }
  };
}

export function getGiBadge(gi: number | null | undefined): {
  level: "low" | "medium" | "high";
  label: Record<"en" | "hi" | "mr", string>;
} | null {
  if (typeof gi !== "number" || !Number.isFinite(gi) || gi <= 0) return null;
  if (gi <= 55) {
    return {
      level: "low",
      label: { en: `Low GI (${gi})`, hi: `कम GI (${gi})`, mr: `कमी GI (${gi})` }
    };
  }
  if (gi <= 69) {
    return {
      level: "medium",
      label: { en: `Medium GI (${gi})`, hi: `मध्यम GI (${gi})`, mr: `मध्यम GI (${gi})` }
    };
  }
  return {
    level: "high",
    label: { en: `High GI (${gi})`, hi: `अधिक GI (${gi})`, mr: `जास्त GI (${gi})` }
  };
}

export function getFreshnessInfo(arrivalDate: string | undefined, shelfLifeDays: number | undefined) {
  const totalDays = Math.max(1, Number(shelfLifeDays) || 3);
  if (!arrivalDate || !/^\d{4}-\d{2}-\d{2}$/.test(arrivalDate)) {
    return {
      daysOld: 0,
      daysLeft: totalDays,
      percentLeft: 100,
      status: "fresh" as const
    };
  }
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const [y, m, d] = arrivalDate.split("-").map(Number);
  const arrivalUtc = Date.UTC(y, m - 1, d);
  const daysOld = Math.max(0, Math.floor((todayUtc - arrivalUtc) / 86_400_000));
  const daysLeft = Math.max(0, totalDays - daysOld);
  const percentLeft = Math.max(8, Math.min(100, Math.round((daysLeft / totalDays) * 100)));
  const status = daysLeft <= 1 ? ("use_today" as const) : daysLeft <= Math.ceil(totalDays / 2) ? ("use_soon" as const) : ("fresh" as const);
  return { daysOld, daysLeft, percentLeft, status };
}

export function detectStorageMode(storageText: string): "fridge" | "room" {
  const lower = storageText.toLowerCase();
  if (/\b(fridge|refrigerat|chiller|crisper|cold|4\s*°?c|4c)\b/.test(lower) && !/do not refrigerate|don't refrigerate|avoid refrigerat/.test(lower)) {
    return "fridge";
  }
  return "room";
}
