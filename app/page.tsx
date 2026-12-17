"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Navbar } from "../components/Navbar";
import { ProduceChatWidget } from "../components/ProduceChatWidget";
import {
  NUTRITION_META,
  detectStorageMode,
  getFreshnessInfo,
  getGiBadge,
  getSugarBadge,
  scaleNutrient,
  type FaqItem,
  type ProduceItem,
  type StockInfo
} from "../lib/produce-types";

const localizedCopy: Record<string, {
  eyebrow: string;
  fromShop: string;
  outOfStock: string;
  arrived: string;
  daysAgo: string;
  today: string;
  daysFreshLeft: string;
  useSoon: string;
  useToday: string;
  fridgeBadge: string;
  roomBadge: string;
  listen: string;
  stopListening: string;
  seniorLabel: string;
  pickTitle: string;
  washTitle: string;
  usageTitle: string;
  storage: string;
  shelfLife: string;
  days: string;
  nutrition: string;
  portionLabel: string;
  safeDailyTitle: string;
  faqTitle: string;
  faqSub: string;
  chatBannerTitle: string;
  chatBannerSub: string;
  openChatBtn: string;
  disclaimer: string;
  jumpKitchen: string;
  jumpNutrition: string;
  jumpFaq: string;
  fallbackNotice: string;
}> = {
  English: {
    eyebrow: "FRESH FROM YOUR LOCAL SHOP",
    fromShop: "From",
    outOfStock: "Currently out of stock at this shop. Ask the shopkeeper when the next batch arrives.",
    arrived: "Arrived",
    daysAgo: "days ago",
    today: "today",
    daysFreshLeft: "days fresh left",
    useSoon: "Best used soon",
    useToday: "Use today (soup / chutney / curry)",
    fridgeBadge: "Keep Refrigerated",
    roomBadge: "Room Temperature",
    listen: "Listen Full Card",
    stopListening: "Stop Audio",
    seniorLabel: "A+ Senior",
    pickTitle: "How to Pick Fresh",
    washTitle: "Wash & Prep Safely",
    usageTitle: "How to Consume",
    storage: "Storage Tips",
    shelfLife: "Shelf Life",
    days: "days",
    nutrition: "Nutrition & Portion Calculator",
    portionLabel: "Choose household measure (no scale needed):",
    safeDailyTitle: "General Serving Guidance",
    faqTitle: "Quick Approved Answers (Works Offline of AI)",
    faqSub: "Tap any question below for an instant verified answer.",
    chatBannerTitle: "Have a specific question?",
    chatBannerSub: "Chat continuously about this item using voice or text in English, Hindi, or Marathi.",
    openChatBtn: "💬 Open Produce Chat",
    disclaimer: "AI can make mistakes. General Indian produce info only.",
    jumpKitchen: "Pick & Wash",
    jumpNutrition: "Nutrition",
    jumpFaq: "FAQs",
    fallbackNotice: "Regional translation not added yet — showing English."
  },
  Hindi: {
    eyebrow: "आपकी लोकल दुकान से ताज़ा",
    fromShop: "दुकान:",
    outOfStock: "यह आइटम अभी दुकान में उपलब्ध नहीं है। नए स्टॉक के लिए दुकानदार से पूछें।",
    arrived: "आया",
    daysAgo: "दिन पहले",
    today: "आज",
    daysFreshLeft: "दिन ताज़ा रहेगा",
    useSoon: "जल्द यूज़ करें",
    useToday: "आज ही यूज़ करें (सब्ज़ी / सूप)",
    fridgeBadge: "फ्रिज में रखें",
    roomBadge: "बाहर नॉर्मल जगह रखें",
    listen: "पूरा कार्ड सुनें",
    stopListening: "ऑडियो रोकें",
    seniorLabel: "A+ बड़ा टेक्स्ट",
    pickTitle: "ताज़ा कैसे चुनें",
    washTitle: "धोने व साफ करने का तरीका",
    usageTitle: "कैसे खाएं / पकाएं",
    storage: "घर पर कैसे रखें",
    shelfLife: "कितने दिन चलेगा",
    days: "दिन",
    nutrition: "पोषण और मात्रा कैलकुलेटर",
    portionLabel: "घर का माप चुनें (बिना तराज़ू के):",
    safeDailyTitle: "सामान्य रोज़ाना मात्रा",
    faqTitle: "अक्सर पूछे जाने वाले सवाल (FAQs)",
    faqSub: "तुरंत जवाब देखने के लिए किसी भी सवाल पर टैप करें।",
    chatBannerTitle: "कोई और सवाल पूछना है?",
    chatBannerSub: "बोलकर या टाइप करके इस आइटम के बारे में चैट करें।",
    openChatBtn: "💬 चैट खोलें",
    disclaimer: "AI से गलती हो सकती है। यह सिर्फ सामान्य जानकारी है।",
    jumpKitchen: "चुनना व धोना",
    jumpNutrition: "पोषण",
    jumpFaq: "FAQs",
    fallbackNotice: "हिन्दी अनुवाद अभी जोड़ा नहीं गया — अंग्रेज़ी में दिखाया जा रहा है।"
  },
  Marathi: {
    eyebrow: "तुमच्या स्थानिक दुकानातून ताजे",
    fromShop: "दुकान:",
    outOfStock: "हे उत्पादन सध्या या दुकानात स्टॉकमध्ये नाही. नवीन स्टॉकबद्दल दुकानदाराला विचारा.",
    arrived: "आगमन",
    daysAgo: "दिवसांपूर्वी",
    today: "आज",
    daysFreshLeft: "दिवस ताजेपणा शिल्लक",
    useSoon: "लवकर वापरा",
    useToday: "आजच वापरा (भाजी / सूप)",
    fridgeBadge: "फ्रिजमध्ये ठेवा",
    roomBadge: "खोलीच्या तापमानात",
    listen: "संपूर्ण माहिती ऐका",
    stopListening: "ऑडिओ थांबवा",
    seniorLabel: "A+ मोठे अक्षर",
    pickTitle: "ताजे कसे निवडावे",
    washTitle: "स्वच्छ धुणे व तयारी",
    usageTitle: "कसे वापरावे / शिजवावे",
    storage: "साठवणुकीच्या टिप्स",
    shelfLife: "टिकण्याची क्षमता",
    days: "दिवस",
    nutrition: "पोषणमूल्ये व प्रमाण कॅल्क्युलेटर",
    portionLabel: "घरगुती माप निवडा (वजनकाट्याशिवाय):",
    safeDailyTitle: "सामान्य दैनंदिन प्रमाण",
    faqTitle: "तयार प्रश्नोत्तरे (FAQs)",
    faqSub: "त्वरित उत्तरासाठी प्रश्नावर टॅप करा.",
    chatBannerTitle: "आणखी काही प्रश्न आहेत?",
    chatBannerSub: "बोलून किंवा लिहून या उत्पादनाबद्दल सविस्तर चॅट करा.",
    openChatBtn: "💬 चॅट उघडा",
    disclaimer: "AI कडून चूक होऊ शकते. ही फक्त सामान्य माहिती आहे.",
    jumpKitchen: "निवड व स्वच्छता",
    jumpNutrition: "पोषणमूल्ये",
    jumpFaq: "प्रश्नोत्तरे",
    fallbackNotice: "मराठी भाषांतर उपलब्ध नाही — इंग्रजीत दाखवले आहे."
  }
};

function LandingPage() {
  useEffect(() => {
    fetch("/api/shop", { cache: "no-store" })
      .then((res) => {
        if (res.ok) window.location.replace("/dashboard/store");
      })
      .catch(() => {});
  }, []);

  return (
    <main>
      <Navbar variant="public" />
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow"><span className="status-dot" /> GOOD FOOD STARTS WITH KNOWING</span>
          <h1>Get to know what&apos;s <em>fresh.</em></h1>
          <p>Scan a produce tag to discover simple storage tips, where it came from and what&apos;s inside—in a language that feels like yours.</p>
          <div className="hero-actions">
            <Link className="button button-red" href="/register">Bring FreshLeaf to your shop <span aria-hidden="true">→</span></Link>
            <Link className="text-link" href="/login">Shopkeeper sign in</Link>
          </div>
          <div className="language-note"><span>अ</span> English · हिन्दी · मराठी</div>
        </div>
        <div className="hero-art" aria-label="Illustration of fresh produce">
          <div className="art-sun" />
          <div className="art-leaf leaf-one" />
          <div className="art-leaf leaf-two" />
          <div className="art-produce produce-tomato">●</div>
          <div className="art-produce produce-citrus">◒</div>
          <div className="art-produce produce-greens">✿</div>
          <div className="art-card">
            <span className="art-card-tag">TODAY&apos;S PICK</span>
            <b>Fresh, local,<br />easy to understand.</b>
            <span>Scan · Learn · Enjoy</span>
          </div>
          <span className="art-sprig">✳</span>
        </div>
        <div className="hero-bottom">
          <span>For neighbourhood shops and curious shoppers</span>
          <span>Simple information. A more confident choice.</span>
        </div>
      </section>
      <section className="how-section" id="how-it-works">
        <div className="section-heading">
          <span className="eyebrow">A SMALL SCAN. A LOT TO LEARN.</span>
          <h2>Produce comes with a story.</h2>
          <p>FreshLeaf puts useful details right where you shop.</p>
        </div>
        <div className="steps-grid">
          <article className="step-card">
            <span className="step-number">01</span><span className="step-icon">▦</span>
            <h3>Scan the tag</h3><p>Use your phone camera on the QR code beside the produce.</p>
          </article>
          <article className="step-card">
            <span className="step-number">02</span><span className="step-icon">◉</span>
            <h3>Explore the details</h3><p>See arrival details, storage tips, kitchen portions, and sourced nutrition.</p>
          </article>
          <article className="step-card">
            <span className="step-number">03</span><span className="step-icon">♡</span>
            <h3>Ask by voice or text</h3><p>Read or listen in English, Hindi, or Marathi. No customer account needed.</p>
          </article>
        </div>
      </section>
      <section className="shop-cta" id="for-shops">
        <div>
          <span className="eyebrow">FOR NEIGHBOURHOOD SHOPS</span>
          <h2>Make your produce easier to discover.</h2>
          <p>Morning mandi checklist, spoilage alerts, vendor cheat sheets, and permanent QR tags.</p>
        </div>
        <div className="shop-actions">
          <Link className="button button-cream" href="/register">Register a shop <span aria-hidden="true">→</span></Link>
          <Link className="shop-signin" href="/login">Already registered? Sign in</Link>
        </div>
        <span className="shop-deco">✳</span>
      </section>
      <footer className="site-footer">
        <Link className="brand" href="/">Fresh<span>Leaf</span></Link>
        <span>Scan for Produce Insights</span>
        <span>General information only—not medical advice.</span>
      </footer>
    </main>
  );
}

function ProduceScannerView({ token }: { token: string }) {
  const [item, setItem] = useState<ProduceItem | null>(null);
  const [stock, setStock] = useState<StockInfo | null>(null);
  const [shopName, setShopName] = useState("");
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useState("English");
  const [seniorMode, setSeniorMode] = useState(false);
  const [portionGrams, setPortionGrams] = useState<number>(100);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setChatOpen(false);
    fetch(`/api/item?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.stock && data?.item) {
          setStock(data.stock);
          setItem(data.item);
          setShopName(data.shopName || "");
          setPortionGrams(100);
          setOpenFaqIdx(0);
        } else {
          setStock(null);
          setItem(null);
          setShopName("");
        }
      })
      .catch(() => {
        if (!active) return;
        setStock(null);
        setItem(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [token]);

  function speakText(text: string) {
    if (!("speechSynthesis" in window) || !text) return;
    window.speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    const targetLang = lang === "Hindi" ? "hi-IN" : lang === "Marathi" ? "mr-IN" : "en-IN";
    speech.lang = targetLang;
    const voices = window.speechSynthesis.getVoices();
    if (voices.length) {
      const prefix = targetLang.slice(0, 2).toLowerCase();
      const exact = voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase());
      const sameLang = voices.find((v) => v.lang.toLowerCase().startsWith(`${prefix}-`) || v.lang.toLowerCase() === prefix);
      if (exact) speech.voice = exact;
      else if (sameLang) speech.voice = sameLang;
    }
    speech.rate = lang === "Hindi" ? 0.96 : 1.0;
    speech.onend = () => setSpeaking(false);
    speech.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(speech);
  }

  function toggleListen(text: string) {
    if (!("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    speakText(text);
  }

  if (loading) {
    return (
      <main className="customer-shell">
        <Navbar variant="customer" />
        <div className="page-loading" style={{ minHeight: "60vh" }} aria-label="Loading produce"><span className="loader" /></div>
      </main>
    );
  }

  if (!stock || !item) {
    return (
      <main className="not-found-shell">
        <Navbar variant="public" />
        <div className="not-found-wrap">
          <div className="not-found-card">
            <span className="eyebrow">PRODUCE NOT FOUND</span>
            <h1>We couldn&apos;t find this item.</h1>
            <p>Please check the QR code or ask the shopkeeper for help.</p>
            <div className="not-found-actions">
              <Link className="button button-green" href="/">Back to Home</Link>
              <Link className="button button-cream" href="/login">Shopkeeper sign in</Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const languageKeys: Record<string, "en" | "hi" | "mr"> = { English: "en", Hindi: "hi", Marathi: "mr" };
  const key = languageKeys[lang] || "en";
  const copy = localizedCopy[lang] || localizedCopy.English;
  const card = item.card || {};

  const pickLangField = (prefix: string) => {
    const localized = String(card[`${prefix}_${key}`] || "").trim();
    const english = String(card[`${prefix}_en`] || "").trim();
    return { text: localized || english, fallback: key !== "en" && !localized && Boolean(english) };
  };

  const name = item.names[key] || item.names.en || "Produce";
  const storage = pickLangField("storage");
  const pickTip = pickLangField("pick");
  const washTip = pickLangField("wash");
  const usageTip = pickLangField("usage");
  const safeDaily = pickLangField("safe_daily");
  const zeroWaste = pickLangField("zero_waste");

  const unitGrams = Number(card.portion_grams) > 0 ? Number(card.portion_grams) : 120;
  const unitLabel = String(card[`portion_unit_${key}`] || card.portion_unit_en || "1 serving");
  const rawPortionOptions = [
    { label: "100 g", grams: 100 },
    { label: `${unitLabel} (${unitGrams} g)`, grams: unitGrams },
    { label: key === "hi" ? "1 कटोरी (150 g)" : key === "mr" ? "१ वाटी (150 g)" : "1 Katori / Cup (150 g)", grams: 150 },
    { label: key === "hi" ? "1 पाव (250 g)" : key === "mr" ? "१ पाव (250 g)" : "1 Pao (250 g)", grams: 250 }
  ];
  const seenGrams = new Set<number>();
  const portionOptions = rawPortionOptions.filter((opt) => {
    if (seenGrams.has(opt.grams)) return false;
    seenGrams.add(opt.grams);
    return true;
  });

  const nutrition = item.nutrition || {};
  const visibleNutrients = NUTRITION_META.filter((m) => typeof nutrition[m.key] === "number");
  const sugarBadge = getSugarBadge(nutrition.sugar_g);
  const giBadge = getGiBadge(item.gi);
  const freshness = getFreshnessInfo(stock.arrival_date, item.shelf_life_days);
  const storageMode = detectStorageMode(String(card.storage_en || storage.text));
  const faqs: FaqItem[] = Array.isArray(item.faq) ? item.faq : [];

  const audioTourText = [
    name,
    `${copy.arrived} ${freshness.daysOld === 0 ? copy.today : `${freshness.daysOld} ${copy.daysAgo}`}. ${freshness.daysLeft} ${copy.daysFreshLeft}`,
    pickTip.text ? `${copy.pickTitle}: ${pickTip.text}` : "",
    storage.text ? `${copy.storage}: ${storage.text}` : "",
    washTip.text ? `${copy.washTitle}: ${washTip.text}` : "",
    usageTip.text ? `${copy.usageTitle}: ${usageTip.text}` : "",
    `${sugarBadge.label[key]}. ${safeDaily.text || ""}`
  ].filter(Boolean).join(". ");

  return (
    <main className={`customer-shell${seniorMode ? " is-senior" : ""}`}>
      <Navbar
        variant="customer"
        rightSlot={
          <div className="customer-controls">
            <button
              type="button"
              className={`senior-toggle${seniorMode ? " is-active" : ""}`}
              aria-pressed={seniorMode}
              onClick={() => setSeniorMode((prev) => !prev)}
              title="Toggle larger text for easier reading"
            >
              {copy.seniorLabel}
            </button>
            <label className="language-select">
              <span className="lang-label-text">अ</span>
              <select
                aria-label="Choose language"
                value={lang}
                onChange={(event) => {
                  if (typeof window !== "undefined" && "speechSynthesis" in window) {
                    window.speechSynthesis.cancel();
                    setSpeaking(false);
                  }
                  setLang(event.target.value);
                }}
              >
                <option value="English">English</option>
                <option value="Hindi">हिन्दी (Hindi)</option>
                <option value="Marathi">मराठी (Marathi)</option>
              </select>
            </label>
          </div>
        }
      />

      <article className="produce-card">
        {item.photo_url ? (
          <img className="produce-image" src={item.photo_url} alt={name} />
        ) : (
          <div className="produce-placeholder" aria-hidden="true">🥬</div>
        )}

        <div className="produce-content">
          {!stock.in_stock ? (
            <div className="stock-out-banner" role="status">{copy.outOfStock}</div>
          ) : null}

          <span className="eyebrow">{shopName ? `${copy.fromShop} ${shopName}` : copy.eyebrow}</span>
          <h1>{name}</h1>
          <p className="produce-meta">
            {copy.arrived} {stock.arrival_date || "date not listed"}
            {stock.arrival_date ? ` (${freshness.daysOld === 0 ? copy.today : `${freshness.daysOld} ${copy.daysAgo}`})` : ""}
            {stock.region ? ` · ${stock.region}` : ""}
          </p>

          {/* Traffic-light badges */}
          <div className="signal-badges">
            <span className={`signal-pill is-${sugarBadge.level}`}>{sugarBadge.label[key]}</span>
            {giBadge ? <span className={`signal-pill is-${giBadge.level}`}>{giBadge.label[key]}</span> : null}
            <span className="signal-pill is-storage">
              {storageMode === "fridge" ? `❄️ ${copy.fridgeBadge}` : `🧺 ${copy.roomBadge}`}
            </span>
          </div>

          {/* Visual Freshness Meter */}
          <div className="freshness-box">
            <div className="freshness-row">
              <strong>
                {freshness.status === "use_today"
                  ? `⚠️ ${copy.useToday}`
                  : freshness.status === "use_soon"
                    ? `🕒 ${copy.useSoon} (${freshness.daysLeft} ${copy.daysFreshLeft})`
                    : `🌿 ~${freshness.daysLeft} ${copy.daysFreshLeft}`}
              </strong>
              <span>{item.shelf_life_days} {copy.days}</span>
            </div>
            <div className="freshness-track" aria-hidden="true">
              <div
                className={`freshness-fill is-${freshness.status}`}
                style={{ width: `${freshness.percentLeft}%` }}
              />
            </div>
            {freshness.status === "use_today" && zeroWaste.text ? (
              <p className="zero-waste-note">♻️ {zeroWaste.text}</p>
            ) : null}
          </div>

          <div className="customer-action-bar">
            <button
              className={`listen-button${speaking ? " is-speaking" : ""}`}
              type="button"
              onClick={() => toggleListen(audioTourText)}
            >
              {speaking ? `■ ${copy.stopListening}` : `▶ ${copy.listen}`}
            </button>
            <nav className="customer-jump-links" aria-label="Produce sections">
              <a className="jump-pill" href="#kitchen-strip">{copy.jumpKitchen}</a>
              <a className="jump-pill" href="#nutrition-facts">{copy.jumpNutrition}</a>
              {faqs.length ? <a className="jump-pill" href="#faq-section">{copy.jumpFaq}</a> : null}
            </nav>
          </div>

          {/* Storage Tips */}
          <section className="info-section" id="storage-tips">
            <h2>{copy.storage}</h2>
            {storage.fallback ? <p className="source-note">{copy.fallbackNotice}</p> : null}
            <p>{storage.text || "Storage information has not been added yet."}</p>
          </section>

          {/* Pick Fresh & Wash Safe Indian Kitchen Strip */}
          {pickTip.text || washTip.text || usageTip.text ? (
            <section className="info-section" id="kitchen-strip">
              <div className="kitchen-strip">
                {pickTip.text ? (
                  <div className="kitchen-card">
                    <span className="kitchen-icon" aria-hidden="true">🔍</span>
                    <h3>{copy.pickTitle}</h3>
                    <p>{pickTip.text}</p>
                  </div>
                ) : null}
                {washTip.text ? (
                  <div className="kitchen-card">
                    <span className="kitchen-icon" aria-hidden="true">🧼</span>
                    <h3>{copy.washTitle}</h3>
                    <p>{washTip.text}</p>
                  </div>
                ) : null}
                {usageTip.text ? (
                  <div className="kitchen-card">
                    <span className="kitchen-icon" aria-hidden="true">🍳</span>
                    <h3>{copy.usageTitle}</h3>
                    <p>{usageTip.text}</p>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* Kitchen-Measure Portion Calculator + Full Nutrition */}
          <section className="info-section" id="nutrition-facts">
            <h2>{copy.nutrition}</h2>
            <p className="portion-prompt">{copy.portionLabel}</p>
            <div className="portion-chips" role="group" aria-label="Portion size selector">
              {portionOptions.map((opt) => (
                <button
                  key={`${opt.label}-${opt.grams}`}
                  type="button"
                  className={`portion-chip${portionGrams === opt.grams ? " is-selected" : ""}`}
                  onClick={() => setPortionGrams(opt.grams)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {visibleNutrients.length ? (
              <div className="nutrition-grid">
                {visibleNutrients.map((meta) => (
                  <div className="nutrition-cell" key={meta.key}>
                    <span>{meta.label[key]}</span>
                    <b>{scaleNutrient(nutrition[meta.key], portionGrams, meta.decimals)} {meta.unit}</b>
                  </div>
                ))}
              </div>
            ) : (
              <p>Nutrition information is not available.</p>
            )}

            {safeDaily.text ? (
              <div className="safe-daily-box">
                <strong>{copy.safeDailyTitle}:</strong> {safeDaily.text}
              </div>
            ) : null}

            <p className="source-note">Values scaled for <b>{portionGrams} g</b> · Source: {item.nutrition_source || "Not recorded"}.</p>
          </section>

          {/* Pre-approved Offline FAQs */}
          {faqs.length ? (
            <section className="info-section" id="faq-section">
              <h2>{copy.faqTitle}</h2>
              <p className="source-note">{copy.faqSub}</p>
              <div className="faq-list">
                {faqs.map((faq, idx) => {
                  const q = faq[`q_${key}` as keyof FaqItem] || faq.q_en;
                  const a = faq[`a_${key}` as keyof FaqItem] || faq.a_en;
                  const isOpen = openFaqIdx === idx;
                  return (
                    <div className={`faq-item${isOpen ? " is-open" : ""}`} key={`${q}-${idx}`}>
                      <button
                        type="button"
                        className="faq-trigger"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      >
                        <span>{q}</span>
                        <span aria-hidden="true">{isOpen ? "−" : "+"}</span>
                      </button>
                      {isOpen ? (
                        <div className="faq-answer">
                          <p>{a}</p>
                          <button type="button" className="chat-speak-btn" onClick={() => speakText(a)}>
                            🔊 Listen
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Inline launcher for Floating Continuous Chat */}
          <section className="info-section chat-cta-box">
            <div>
              <h2>{copy.chatBannerTitle}</h2>
              <p>{copy.chatBannerSub}</p>
            </div>
            <button type="button" className="button button-red" onClick={() => setChatOpen(true)}>
              {copy.openChatBtn}
            </button>
          </section>

          <p className="disclaimer">{copy.disclaimer}</p>
        </div>
      </article>

      <footer className="customer-footer">
        <Link className="text-link" style={{ color: "var(--green)" }} href="/">← Back to FreshLeaf Home</Link> · Know your produce
      </footer>

      <ProduceChatWidget
        qrToken={token}
        produceName={name}
        language={lang}
        open={chatOpen}
        onOpenChange={setChatOpen}
        onSpeakText={speakText}
      />
    </main>
  );
}

function PageContent() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("item") || "").trim();
  if (token) {
    return <ProduceScannerView token={token} />;
  }
  return <LandingPage />;
}

export default function Page() {
  return (
    <Suspense fallback={<LandingPage />}>
      <PageContent />
    </Suspense>
  );
}
