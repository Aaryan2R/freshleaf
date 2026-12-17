# 🌿 FreshLeaf (Sugest) — Smart Produce Information System

**Live App:** [https://freshleaf-sugest.vercel.app](https://freshleaf-sugest.vercel.app)

**QR-powered, multilingual produce cards, kitchen portion tools, and guardrail-protected continuous voice/text Q&A for neighbourhood fruit & vegetable shops.**

> *Scan a shelf QR tag → view arrival freshness, Indian-kitchen wash/boil & storage tips, 9 verified nutrients scaled to household measures, and audio-guided Q&A in **English, हिन्दी, or मराठी** — with zero customer login.*

---

## ✨ Key Capabilities

| Audience | What They Can Do |
| --- | --- |
| **Shoppers** *(Zero App, Zero Login)* | Scan shelf QR → toggle **`A+ Senior` Big-Text Mode** & **English / हिन्दी / मराठी** → tap **▶ Listen Full Card** → check **Freshness Bar** & **Traffic-Light Sugar/GI Badges** → view **Pick Fresh / Wash & Prep (Boil First) / Consume** strip → scale **9 nutrients** via **Kitchen-Measure Portion Calculator** (`100 g`, `1 Piece`, `1 Katori`, `1 Pao`) → read **Offline Approved FAQs** → chat continuously in a **floating item-scoped Chat Window** with **🎙️ Voice Mic**. |
| **Shopkeepers** | Register & log in with email + 4–6 digit PIN → **Auto-fill** 9 verified nutrients (IFCT 2017 / USDA) + Wikimedia photo + EN/HI/MR tips + 4 FAQs → use **10-Second Morning Mandi Checklist** (`Mark Fresh Today` in 1 tap) → get **Spoilage & Zero-Waste Alerts** → read **Vendor Cheat Sheet** pitches → print **Single Tags** or **Bulk A4 QR Sheets** without ever changing printed QR stickers. |
| **Operations & Uptime** | `/api/health` monitors Supabase connectivity + GitHub Actions cron pings every 6 hours to keep Vercel and Supabase responsive 24/7. |

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    Customer["📱 Shopper Phone Camera"] -->|"Scans Shelf QR (?item=token)"| NextApp["⚡ Next.js App Router (Vercel)"]
    Shopkeeper["🧑‍🌾 Shopkeeper Browser"] -->|"PIN Auth · Morning Mandi · Bulk Print"| NextApp

    NextApp -->|"GET /api/item & /api/manage"| Supabase[("🗄️ Supabase Postgres + RLS")]
    NextApp -->|"GET /api/health"| Supabase
    NextApp -->|"IFCT 01/02/05-1/06 CSVs (24h cache)"| IFCT["📊 ICMR-NIN IFCT 2017"]
    NextApp -->|"Search Foundation/SR Legacy"| USDA["📊 USDA FoodData Central"]
    NextApp -->|"REST Thumbnail Lookup"| Wiki["🖼️ Wikimedia Commons"]
    NextApp -->|"POST /api/chat (DB-verified + 10-Q quota)"| AI["🤖 AI Provider (Groq / Gemini / OpenAI)"]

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
    participant Data as IFCT/USDA + Wikimedia + AI
    actor C as Customer

    S->>App: Sign in (Email + PIN) & Enter "Tomato" → Auto-fill
    App->>Data: Fetch 9 verified nutrients + photo + EN/HI/MR kitchen tips + 4 FAQs
    Data-->>App: Calories, Carbs, Sugar, Fibre, Protein, Fat, Vit C, Ca, Fe + Tips
    S->>App: Save item, Print A4 QR Sheet, or run 10-Sec Morning Mandi Refresh
    App->>DB: Store item, permanent qr_token & live arrival_date

    C->>App: Scans QR (/?item=token)
    App->>DB: Fetch item, shopName, arrival_date, in_stock (0 AI calls)
    DB-->>App: Produce card + Freshness meter + Portion calculator + FAQs
    C->>App: Toggle A+ Senior / Language / Kitchen Portion / ▶ Listen
    C->>App: Open Floating Chat Bubble (Mic Voice or Text, Item-Scoped)
    App->>DB: Verify qr_token & load ground-truth DB item
    App-->>C: Grounded continuous reply + medical disclaimer (clears on new item)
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
        text photo_url
        jsonb card "storage, pick, wash, usage, portion, vendor_pitch, zero_waste"
        int shelf_life_days
        jsonb nutrition "calories, carbs_g, sugar_g, fibre_g, protein_g, fat_g, vit_c_mg, calcium_mg, iron_mg"
        numeric gi
        text nutrition_source
        jsonb faq "4 EN/HI/MR Q&As"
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
| **Multi-Tenant Isolation** | Shop ownership verified on every read/update/delete/stock/bulk-refresh mutation; cross-tenant IDOR blocked (`404`) | [app/api/manage/route.ts](app/api/manage/route.ts) |
| **Database RLS** | Row-Level Security enabled on all tables; `anon` blocked from `shops`, `invite_codes`, `logs`, `shop_auth_identities` | [schema.sql](schema.sql) |
| **Item-Scoped Grounded AI** | Server fetches item directly from DB by `qrToken` (ignores client `item`/`provider`/`model`), clears history per item switch, verifies numbers against DB + portion context, blocks medical claims, enforces 10-turn quota | [app/api/chat/route.ts](app/api/chat/route.ts) |
| **Emergency Triage** | Instant `112` emergency response for chest pain, fainting, breathing trouble, and high-sugar symptoms across EN / HI / MR (even if chat quota is exhausted) | [app/api/chat/route.ts](app/api/chat/route.ts) |

---

## 📊 Verified QA & Performance Benchmarks

```mermaid
xychart-beta
    title "FreshLeaf V2 Audit & Live Production Pass Rates (%)"
    x-axis ["Live Chrome V2 E2E", "Security & Isolation", "IFCT 2017 Staples", "Portion & Chat Scope", "Health & Build"]
    y-axis "Pass Rate (%)" 0 --> 100
    bar [100, 100, 100, 100, 100]
```

| Verification Suite | Checks Run | Result | Highlights |
| --- | --- | --- | --- |
| **Live Production Chrome E2E** | `12 / 12` | ✅ **100% Pass** | Verified on `https://freshleaf-sugest.vercel.app`: Morning Mandi Checklist, Spoilage alerts, Bulk A4 Print, `A+ Senior` mode, Portion Calculator (`34 kcal` → `85 kcal`), floating Broccoli chat + Tomato reset, `0` console/JS errors. |
| **Security & Isolation** | `11 / 11` | ✅ **100% Pass** | Tampered cookies (`401`), cross-tenant IDOR (`404`), spoofed `body.item` ignored, session rate limits (`429`), 6th PIN failure (`429`). |
| **IFCT 2017 Produce Lookup** | `8 / 8` | ✅ **100% Pass** | Joins `01.csv`, `02.csv`, `05-1.csv`, `06.csv` for 9 nutrients across staples with 24h in-memory cache. |
| **Production Build** | `12 / 12` routes | ✅ **0 Errors** | `tsc --noEmit` + `next build` clean; `/api/health` verified `200 {"ok":true,"db":"connected"}`. |

---

## 🧰 Tech Stack

| Layer | Technology |
| --- | --- |
| **Framework** | Next.js 15 (App Router), React 19, TypeScript |
| **Database** | Supabase (PostgreSQL + Row-Level Security) |
| **Nutrition & Media** | ICMR-NIN IFCT 2017 (`01/02/05-1/06.csv`), USDA FoodData Central, Wikimedia REST API |
| **AI Assistant** | Groq (`openai/gpt-oss-20b`), Gemini, OpenAI, Anthropic, Mistral, OpenRouter |
| **QR & Voice** | `qrcode` (PNG + single/bulk A4 shelf tags), Web Speech API (TTS + `SpeechRecognition` voice input) |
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
| `GROQ_API_KEY` *(or `GEMINI_API_KEY`)* | ✅ | Active AI provider key for tips, FAQs & Q&A |
| `USDA_FDC_API_KEY` | Optional | USDA FoodData Central key (falls back to `DEMO_KEY`) |

### 2. Run Locally

```bash
npm install
npm run dev
# Open http://localhost:3000
```

### 3. Production Build & Keep-Alive
- Run `schema.sql` once in your Supabase SQL Editor.
- Deploy to Vercel (`vercel --prod`) and [keep-app-awake.yml](.github/workflows/keep-app-awake.yml) pings `/api/health` every 6 hours.

---

*Built as an NEP 2020 Experiential Learning project (`Sugest / FreshLeaf`) · General produce information only, not medical advice.*
