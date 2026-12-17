export type NutritionProfile = {
  calories?: number;
  carbs_g: number;
  sugar_g: number;
  fibre_g?: number;
  protein_g?: number;
  fat_g?: number;
  vit_c_mg?: number;
  calcium_mg?: number;
  iron_mg?: number;
};

export type NutritionLookup = NutritionProfile & {
  name: string;
  rawName: string;
  photo_url?: string;
  source: string;
  warning?: string;
};

type CsvRow = Record<string, string>;

const IFCT_BASE = "https://raw.githubusercontent.com/nodef/ifct2017/main/compositions/assets";
const IFCT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

type IfctTables = {
  sugars: CsvRow[];
  proximate: Map<string, CsvRow>;
  vitamins: Map<string, CsvRow>;
  minerals: Map<string, CsvRow>;
};

let cachedIfctTables: IfctTables | null = null;
let cachedIfctAt = 0;

function parseCsv(text: string): CsvRow[] {
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const parseLine = (line: string) => {
    const fields: string[] = [];
    let field = "";
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const character = line[index];
      if (character === '"') {
        if (quoted && line[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = !quoted;
        }
      } else if (character === "," && !quoted) {
        fields.push(field);
        field = "";
      } else {
        field += character;
      }
    }
    fields.push(field);
    return fields;
  };
  const headers = parseLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = parseLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] || ""]));
  });
}

function mean(value: string | undefined) {
  if (!value) return null;
  const match = value.match(/^\s*(-?\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function roundTo(value: number | null, digits = 2): number | undefined {
  if (value === null || !Number.isFinite(value)) return undefined;
  return Number(value.toFixed(digits));
}

function normalizeFoodName(value: string) {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function singularizeQuery(value: string) {
  const words = value.split(" ").map((word) => {
    if (word.endsWith("oes") && word.length > 4) return word.slice(0, -2);
    if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
    if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
    return word;
  });
  return words.join(" ");
}

function cleanDisplayName(rawName: string) {
  const withoutLatin = rawName.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  const parts = withoutLatin.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 1) return withoutLatin;
  return `${parts[0]} (${parts.slice(1).join(", ")})`;
}

function levenshtein(left: string, right: string) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let row = 1; row <= left.length; row += 1) {
    let diagonal = previous[0];
    previous[0] = row;
    for (let column = 1; column <= right.length; column += 1) {
      const above = previous[column];
      previous[column] = Math.min(
        previous[column] + 1,
        previous[column - 1] + 1,
        diagonal + (left[row - 1] === right[column - 1] ? 0 : 1)
      );
      diagonal = above;
    }
  }
  return previous[right.length];
}

function findIfctFood(rows: CsvRow[], query: string) {
  const rawNormalized = normalizeFoodName(query);
  const normalizedQuery = singularizeQuery(rawNormalized);
  const queryTokens = new Set(normalizedQuery.split(" ").filter(Boolean));

  const validRows = rows.filter((row) => mean(row.cho) !== null && mean(row.fsugar) !== null);

  const scored = validRows
    .map((row) => {
      const normalizedName = normalizeFoodName(row.name || "");
      const nameTokens = normalizedName.split(" ").filter(Boolean);
      const firstToken = nameTokens[0] || "";
      const distance = levenshtein(normalizedQuery, normalizedName);

      let score =
        normalizedName === normalizedQuery || normalizedName === rawNormalized
          ? 2.0
          : normalizedName.startsWith(`${normalizedQuery} `) || normalizedName.startsWith(`${rawNormalized} `)
            ? 1.5
            : firstToken === normalizedQuery
              ? 1.35
              : 1 - distance / Math.max(normalizedQuery.length, normalizedName.length, 1);

      if (!queryTokens.has("green") && /\bgreen\b/.test(normalizedName)) score -= 0.12;
      if (!queryTokens.has("stalk") && /\bstalk\b/.test(normalizedName)) score -= 0.15;
      if (!queryTokens.has("dried") && /\bdried\b/.test(normalizedName)) score -= 0.2;
      if (!queryTokens.has("sweet") && normalizedName.startsWith("sweet ") && !normalizedQuery.startsWith("sweet")) score -= 0.25;
      if (/\b(ripe|local|big|orange|red)\b/.test(normalizedName)) score += 0.06;

      return { row, normalizedName, firstToken, score };
    })
    .sort((left, right) => right.score - left.score);

  const best = scored[0];
  if (!best || best.score < 0.72) return null;

  const runnerUp = scored[1];
  if (
    runnerUp &&
    best.score < 1.2 &&
    best.score - runnerUp.score < 0.04 &&
    best.firstToken !== runnerUp.firstToken
  ) {
    return null;
  }
  return best.row;
}

async function fetchIfctCsv(file: string): Promise<CsvRow[]> {
  const response = await fetch(`${IFCT_BASE}/${file}`, {
    signal: AbortSignal.timeout(12_000),
    next: { revalidate: 86400 }
  });
  if (!response.ok) return [];
  return parseCsv(await response.text());
}

async function getIfctTables(): Promise<IfctTables> {
  if (cachedIfctTables && Date.now() - cachedIfctAt < IFCT_CACHE_TTL_MS) {
    return cachedIfctTables;
  }
  const [sugars, proxRows, vitRows, minRows] = await Promise.all([
    fetchIfctCsv("06.csv"),
    fetchIfctCsv("01.csv"),
    fetchIfctCsv("02.csv"),
    fetchIfctCsv("05-1.csv")
  ]);
  if (!sugars.length) {
    throw new Error("The Indian Food Composition Tables could not be reached. Try again or choose International.");
  }
  const indexByCode = (rows: CsvRow[]) => new Map(rows.filter((r) => r.code).map((r) => [r.code.trim(), r]));
  cachedIfctTables = {
    sugars,
    proximate: indexByCode(proxRows),
    vitamins: indexByCode(vitRows),
    minerals: indexByCode(minRows)
  };
  cachedIfctAt = Date.now();
  return cachedIfctTables;
}

export async function lookupProducePhoto(query: string): Promise<string> {
  const baseTerm = query
    .replace(/\([^)]*\)/g, " ")
    .split(",")[0]
    .trim();
  if (!baseTerm) return "";
  try {
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(baseTerm)}`,
      {
        headers: { "User-Agent": "FreshLeaf/1.0 (https://freshleaf-sugest.vercel.app)" },
        signal: AbortSignal.timeout(3500)
      }
    );
    if (!res.ok) return "";
    const data = (await res.json()) as { thumbnail?: { source?: string }; type?: string };
    if (data.type === "disambiguation") return "";
    return typeof data.thumbnail?.source === "string" ? data.thumbnail.source : "";
  } catch {
    return "";
  }
}

export async function lookupIndianFood(query: string): Promise<NutritionLookup> {
  const tables = await getIfctTables();
  const food = findIfctFood(tables.sugars, query);
  if (!food) {
    throw new Error("No clear IFCT 2017 match found. Try a produce name like Tomato, Potato, Banana, Spinach, or switch to International (USDA).");
  }
  const carbs = mean(food.cho);
  const sugar = mean(food.fsugar);
  if (carbs === null) throw new Error(`IFCT 2017 has no carbohydrate value for ${food.name}.`);
  if (sugar === null) throw new Error(`IFCT 2017 has no free-sugar value for ${food.name}.`);

  const code = (food.code || "").trim();
  const prox = tables.proximate.get(code);
  const vit = tables.vitamins.get(code);
  const min = tables.minerals.get(code);

  const energyKj = mean(prox?.enerc);
  const calories = energyKj !== null ? Math.round(energyKj / 4.184) : undefined;
  const cleanName = cleanDisplayName(food.name);
  const photo_url = await lookupProducePhoto(cleanName);

  return {
    name: cleanName,
    rawName: food.name,
    photo_url,
    calories,
    carbs_g: Number(carbs.toFixed(2)),
    sugar_g: Number(sugar.toFixed(2)),
    fibre_g: roundTo(mean(prox?.fibtg), 2),
    protein_g: roundTo(mean(prox?.protcnt), 2),
    fat_g: roundTo(mean(prox?.fatce), 2),
    vit_c_mg: roundTo(mean(vit?.vitc), 2),
    calcium_mg: roundTo(mean(min?.ca), 2),
    iron_mg: roundTo(mean(min?.fe), 2),
    source: `ICMR-NIN IFCT 2017, ${food.name} (code ${food.code}; free sugars); https://github.com/nodef/ifct2017`
  };
}

type FdcNutrient = {
  nutrientId?: number;
  nutrientName?: string;
  value?: number;
  nutrient?: { id?: number; name?: string };
  amount?: number;
};
type FdcFood = { fdcId: number; description: string; foodNutrients?: FdcNutrient[] };

function getFdcNutrientValue(food: FdcFood, ids: number[], nameFragment: string): number | undefined {
  const found = (food.foodNutrients || []).find((item) => {
    const id = item.nutrientId ?? item.nutrient?.id;
    const name = (item.nutrientName ?? item.nutrient?.name)?.toLowerCase() || "";
    const value = item.value ?? item.amount;
    return (ids.includes(id ?? -1) || name.includes(nameFragment))
      && typeof value === "number"
      && Number.isFinite(value);
  });
  const val = found ? (found.value ?? found.amount) : undefined;
  return typeof val === "number" && Number.isFinite(val) ? Number(val.toFixed(2)) : undefined;
}

function bestFdcMatch(foods: FdcFood[], query: string) {
  const normalizedQuery = singularizeQuery(normalizeFoodName(query));
  const queryTokens = new Set(normalizedQuery.split(" ").filter(Boolean));
  return foods
    .map((food) => {
      const normalizedName = normalizeFoodName(food.description);
      const nameTokens = normalizedName.split(" ").filter(Boolean);
      const common = nameTokens.filter((token) =>
        [...queryTokens].some((queryToken) => token === queryToken || token.startsWith(queryToken) || queryToken.startsWith(token))
      ).length;
      const firstNameToken = nameTokens[0] || "";
      const firstTokenMatches = [...queryTokens].some((queryToken) =>
        firstNameToken === queryToken || firstNameToken.startsWith(queryToken) || queryToken.startsWith(firstNameToken)
      );
      let score = normalizedName === normalizedQuery
        ? 2
        : normalizedName.startsWith(normalizedQuery)
          ? 1.5
          : queryTokens.size === 1
            ? Number(firstTokenMatches)
            : common / Math.max(queryTokens.size, 1) + (firstTokenMatches ? 0.2 : 0);
      if (!queryTokens.has("raw") && /\b(raw|fresh|uncooked)\b/.test(normalizedName)) score += 0.25;
      if (!queryTokens.has("green") && /\bgreen\b/.test(normalizedName)) score -= 0.15;
      if (!queryTokens.has("ripe") && /\b(red|ripe)\b/.test(normalizedName)) score += 0.1;
      if (!["dried", "juice", "butter", "babyfood", "canned", "frozen", "powder", "sauce", "paste"].some((term) => queryTokens.has(term))) {
        if (/\b(dried|juice|butter|babyfood|canned|frozen|powder|sauce|paste)\b/.test(normalizedName)) score -= 0.35;
      }
      return { food, score };
    })
    .sort((left, right) => right.score - left.score)[0];
}

export async function lookupInternationalFood(query: string): Promise<NutritionLookup> {
  const apiKey = process.env.USDA_FDC_API_KEY || "DEMO_KEY";
  const search = (key: string) => {
    const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
    url.searchParams.set("api_key", key);
    url.searchParams.set("query", query);
    url.searchParams.set("dataType", "Foundation,SR Legacy");
    url.searchParams.set("pageSize", "50");
    return fetch(url, { signal: AbortSignal.timeout(10_000), next: { revalidate: 3600 } });
  };
  let response = await search(apiKey);
  let warning: string | undefined;
  if (response.status === 403 && apiKey !== "DEMO_KEY") {
    const errorData = await response.clone().json().catch(() => null) as { error?: { code?: string } } | null;
    if (errorData?.error?.code === "API_KEY_INVALID") {
      response = await search("DEMO_KEY");
      if (response.ok) warning = "USDA rejected your API key, so limited demo access was used. Replace USDA_FDC_API_KEY with a valid key.";
    }
  }
  if (!response.ok) {
    const errorData = await response.clone().json().catch(() => null) as Record<string, unknown> | null;
    const nestedError = errorData?.error;
    const nestedMessage = nestedError && typeof nestedError === "object" && "message" in nestedError
      ? nestedError.message
      : undefined;
    const detail = typeof nestedError === "string"
      ? nestedError
      : typeof nestedMessage === "string"
        ? nestedMessage
        : typeof errorData?.message === "string"
          ? errorData.message
          : "";
    throw new Error(response.status === 429
      ? "The USDA demo/API request limit was reached. Add a free USDA_FDC_API_KEY or try later."
      : response.status === 403
        ? "USDA rejected the API key. Check USDA_FDC_API_KEY or get a valid free key at https://api.data.gov/signup."
        : response.status === 400
          ? `USDA rejected the search request: ${detail.slice(0, 240) || "try a shorter, more specific produce name."}`
          : `USDA FoodData Central could not search this item (${response.status}).`);
  }
  const data = await response.json() as { foods?: FdcFood[] };
  const foods = (data.foods || []).filter((food) =>
    getFdcNutrientValue(food, [1005], "carbohydrate, by difference") !== undefined
    && getFdcNutrientValue(food, [2000, 269], "sugars, total") !== undefined
  );
  const match = bestFdcMatch(foods, query);
  if (!match || match.score < 0.5) {
    throw new Error("No clear USDA match with both carbohydrate and total-sugar values found. Try a more specific produce name.");
  }
  const carbs = getFdcNutrientValue(match.food, [1005], "carbohydrate, by difference");
  const sugar = getFdcNutrientValue(match.food, [2000, 269], "sugars, total");
  if (typeof carbs !== "number") throw new Error(`USDA has no carbohydrate value for ${match.food.description}.`);
  if (typeof sugar !== "number") throw new Error(`USDA has no total-sugar value for ${match.food.description}.`);

  const cleanName = cleanDisplayName(match.food.description);
  const photo_url = await lookupProducePhoto(cleanName);
  const calories = getFdcNutrientValue(match.food, [1008], "energy");

  return {
    name: cleanName,
    rawName: match.food.description,
    photo_url,
    calories: calories !== undefined ? Math.round(calories) : undefined,
    carbs_g: carbs,
    sugar_g: sugar,
    fibre_g: getFdcNutrientValue(match.food, [1079], "fiber, total dietary"),
    protein_g: getFdcNutrientValue(match.food, [1003], "protein"),
    fat_g: getFdcNutrientValue(match.food, [1004], "total lipid (fat)"),
    vit_c_mg: getFdcNutrientValue(match.food, [1162], "vitamin c"),
    calcium_mg: getFdcNutrientValue(match.food, [1087], "calcium"),
    iron_mg: getFdcNutrientValue(match.food, [1089], "iron"),
    source: `USDA FoodData Central, ${match.food.description} (FDC ${match.food.fdcId}; total sugars); https://fdc.nal.usda.gov/fdc-app.html#/food-details/${match.food.fdcId}/nutrients`,
    warning
  };
}
