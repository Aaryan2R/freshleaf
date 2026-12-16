# 🌿 FreshLeaf (Sugest) — Smart Produce Information System

**Live App:** [https://freshleaf-sugest.vercel.app](https://freshleaf-sugest.vercel.app)

**QR-powered, multilingual produce cards and guardrail-protected nutrition Q&A for neighbourhood fruit & vegetable shops.**

> *Scan a shelf QR tag → view arrival freshness, storage tips, and verified IFCT 2017 / USDA nutrition in **English, हिन्दी, or मराठी** — with audio read-aloud and zero customer login.*

---

## ✨ Key Capabilities

| Audience | What They Can Do |
| --- | --- |
| **Shoppers** *(No app, no login)* | Scan shelf QR → switch between **English / हिन्दी / मराठी** → tap **▶ Listen** (Indian-accent Web Speech TTS) → jump to Storage, Shelf Life, Nutrition per 100 g → tap quick-ask chips or ask free-text questions. |
| **Shopkeepers** | Register & log in with email + 4–6 digit PIN → get one-time 48-char recovery code → **Auto-fill** verified nutrition (IFCT 2017 / USDA) + AI-translated EN/HI/MR tips → **Print shelf QR tags** → update arrival date, region, or **In stock / Out of stock** status without ever changing the printed QR sticker. |
| **Operations & Reliability** | `/api/health` endpoint monitors Supabase connectivity + GitHub Actions cron pings every 6 hours to keep both the web app and Supabase free tier warm. |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    Customer["📱 Shopper Phone Camera"] -->|"Scans Shelf QR (?item=token)"| NextApp["⚡ Next.js App Router (Vercel)"]
    Shopkeeper["🧑‍🌾 Shopkeeper Browser"] -->|"PIN Auth + Manage Store"| NextApp

    NextApp -->|"GET /api/item & /api/manage"| Supabase[("🗄️ Supabase Postgres + RLS")]
    NextApp -->|"GET /api/health"| Supabase
    NextApp -->|"Auto-fill (India)"| IFCT["📊 ICMR-NIN IFCT 2017"]
    NextApp -->|"Auto-fill (Intl)"| USDA["📊 USDA FoodData Central"]
    NextApp -->|"POST /api/chat (Server-verified item + 5-Q quota)"| AI["🤖 AI Provider (Groq / Gemini / OpenAI)"]

    GHA["⏰ GitHub Actions Cron (Every 6h)"] -->|"GET /api/health"| NextApp
```

---

## 🔄 End-to-End User & Shopkeeper Flows

```mermaid
sequenceDiagram
    autonumber
    actor S as Shopkeeper
    participant App as FreshLeaf Web App
    participant DB as Supabase Postgres
    participant Nut as IFCT 2017 / USDA + AI
    actor C as Customer

    S->>App: Register / Sign in (Email + PIN)
    App-->>S: Signed HTTP-only HMAC session + 48-char Recovery Code
    S->>App: Enter "Tomato" → Auto-fill
    App->>Nut: Fetch verified carbs/sugar + EN/HI/MR storage tips
    Nut-->>App: IFCT 2017 (1.82g carbs, 1.82g sugar) + translations
    S->>App: Save item & Print QR shelf tag
    App->>DB: Insert item + stock (permanent qr_token)

    C->>App: Scans QR (/?item=token)
    App->>DB: Fetch item, shopName, arrival_date, in_stock
    DB-->>App: Produce card (English / हिन्दी / मराठी)
    C->>App: Tap "Listen" or Ask question
    App->>DB: Verify qr_token & load ground-truth item
    App-->>C: Grounded answer + medical disclaimer (max 5/session)
```

---

## 🗄️ Database Schema

```mermaid
erDiagram
    SHOPS ||--o{ STOCK : "manages"
    ITEMS ||--o{ STOCK : "referenced_by"
    SHOPS ||--o| INVITE_CODES : "redeems"
    SHOPS ||--o{ SHOP_AUTH_IDENTITIES : "links"

    SHOPS {
        uuid id PK
        text name
        text email UK
        text phone UK
        text pin_hash
        text recovery_code_hash
        boolean email_verified
        timestamptz created_at
    }
    ITEMS {
        uuid id PK
        jsonb names "en, hi, mr"
        jsonb card "storage & usage (en/hi/mr)"
        int shelf_life_days
        jsonb nutrition "carbs_g, sugar_g"
        numeric gi
        text nutrition_source
        boolean approved
    }
    STOCK {
        text qr_token PK
        uuid shop_id FK
        uuid item_id FK
        date arrival_date
        text region
        boolean in_stock
        timestamptz updated_at
    }
    LOGS {
        bigint id PK
        text qr_token
        text language
        text event
        text question
        text category
        timestamptz time
    }
```

---

## 🛡️ Security & AI Guardrail Matrix

| Layer | Protection Implemented | Route / Module |
| --- | --- | --- |
| **Session Auth** | HMAC-SHA256 signed `HttpOnly` `SameSite=Lax` cookies (`timingSafeEqual`), protocol-aware `Secure` flag | [lib/shop-session.ts](lib/shop-session.ts) |
| **Credential Storage** | 12-round `bcrypt` hashing for shop PINs and one-time 48-char hex recovery codes (single-use rotation) | [app/api/shop/route.ts](app/api/shop/route.ts) |
| **Brute-Force Defense** | Sliding-window rate limit (`5` failed attempts / 15 min per email, `15` / IP → `429` + `Retry-After`) on login & recovery | [lib/rate-limit.ts](lib/rate-limit.ts) |
| **Multi-Tenant Isolation** | Shop ownership verified on every read/update/delete/stock mutation; cross-tenant IDOR blocked (`404`) | [app/api/manage/route.ts](app/api/manage/route.ts) |
| **Database RLS** | Row-Level Security enabled on all tables; `anon` blocked from `shops`, `invite_codes`, `logs`, `shop_auth_identities` | [schema.sql](schema.sql) |
| **Grounded AI Chat** | Server fetches item directly from DB by `qrToken` (ignores client `item`/`provider`/`model`), allow-lists language (`English`/`Hindi`/`Marathi`), strips hallucinated numbers & banned medical phrases, enforces 5 questions/session | [app/api/chat/route.ts](app/api/chat/route.ts) |
| **Emergency Triage** | Instant `112` emergency response for chest pain, fainting, breathing trouble, and high-sugar symptoms across EN / HI / MR (even if chat quota is exhausted) | [app/api/chat/route.ts](app/api/chat/route.ts) |

---

## 📊 Verified QA & Performance Benchmarks

```mermaid
xychart-beta
    title "FreshLeaf Audit & Verification Pass Rates (%)"
    x-axis ["Security & Auth", "API Validation", "IFCT 2017 Staples", "Chrome Desktop & Mobile", "Health & Build"]
    y-axis "Pass Rate (%)" 0 --> 100
    bar [100, 100, 100, 100, 100]
```

| Verification Suite | Checks Run | Result | Highlights |
| --- | --- | --- | --- |
| **Security & Isolation** | `11 / 11` | ✅ **100% Pass** | Tampered cookies (`401`), cross-tenant IDOR (`404`), spoofed `body.item` ignored, 6th AI question (`429`), 6th PIN failure (`429`). |
| **IFCT 2017 Produce Lookup** | `8 / 8` | ✅ **100% Pass** | `Tomato`, `Potato`, `Onion`, `Banana`, `Apple`, `Mango`, `Spinach`, `Carrot` matched with 24h in-memory CSV cache (`~37ms` cached). |
| **Headless Chrome UI/UX** | `13 / 13` | ✅ **100% Pass** | Zero horizontal overflow on desktop (`1280×800`) & mobile (`390×844`), mobile nav drawer, Print tag modal, Hindi localization + TTS + AI chips, `0` console errors. |
| **Production Build** | `12 / 12` routes | ✅ **0 Errors** | `tsc --noEmit` + `next build` clean; `/api/health` verified `200 {"ok":true,"db":"connected"}`. |

---

## 🧰 Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 15 (App Router), React 19, TypeScript |
| **Database** | Supabase (PostgreSQL + Row-Level Security) |
| **Nutrition Data** | ICMR-NIN IFCT 2017 CSV (`06.csv`) & USDA FoodData Central API |
| **AI Providers** | Groq (`openai/gpt-oss-20b`), Gemini, OpenAI, Anthropic, Mistral, OpenRouter |
| **QR & Audio** | `qrcode` (client PNG + print shelf tags), Web Speech API (`en-IN`, `hi-IN`, `mr-IN`) |
| **Hosting & Uptime** | Vercel + GitHub Actions 6-hour keep-alive workflow |

---

## 🚀 Local Setup & Deployment

### 1. Environment Variables
Copy `.env.example` to `.env.local` and configure:

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Supabase public anon key |
| `SUPABASE_URL` | ✅ | Server-side Supabase URL |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ | Server-side service role key (never exposed to browser) |
| `SESSION_SECRET` | ✅ | 32+ char secret for HMAC session & quota cookies |
| `GROQ_API_KEY` *(or `GEMINI_API_KEY`)* | ✅ | Active AI provider key for storage tips & Q&A |
| `USDA_FDC_API_KEY` | Optional | USDA FoodData Central key (falls back to `DEMO_KEY`) |

### 2. Run Locally

```bash
npm install
npm run dev
# Open http://localhost:3000
```

### 3. Production Build & Keep-Alive
- Run `schema.sql` once in your Supabase SQL Editor.
- Deploy to Vercel (`vercel --prod`) and set `APP_URL` as a GitHub Repository Secret (`https://your-app.vercel.app`) so [keep-app-awake.yml](.github/workflows/keep-app-awake.yml) pings `/api/health` every 6 hours.

---

*Built as an NEP 2020 Experiential Learning project (`Sugest / FreshLeaf`) · General produce information only, not medical advice.*
