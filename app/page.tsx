"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { Navbar } from "../components/Navbar";

type Item = {
  id: string;
  names: Record<string, string>;
  photo_url?: string;
  card: Record<string, unknown>;
  shelf_life_days: number;
  nutrition: Record<string, number>;
  gi?: number | null;
  nutrition_source: string;
};

type Stock = {
  qr_token: string;
  arrival_date: string;
  region: string;
  in_stock: boolean;
};

const localizedCopy: Record<string, {
  eyebrow: string;
  fromShop: string;
  outOfStock: string;
  arrived: string;
  listen: string;
  stopListening: string;
  storage: string;
  shelfLife: string;
  days: string;
  usage: string;
  nutrition: string;
  askEyebrow: string;
  askTitle: string;
  privacyNote: string;
  questionLabel: string;
  questionPlaceholder: string;
  askBtn: string;
  askingBtn: string;
  disclaimer: string;
  jumpStorage: string;
  jumpNutrition: string;
  jumpAsk: string;
  fallbackNotice: string;
  chips: string[];
}> = {
  English: {
    eyebrow: "FRESH FROM YOUR LOCAL SHOP",
    fromShop: "From",
    outOfStock: "Currently out of stock at this shop. Ask the shopkeeper when the next batch arrives.",
    arrived: "Arrived",
    listen: "Listen",
    stopListening: "Stop audio",
    storage: "Storage tips",
    shelfLife: "Shelf life",
    days: "days",
    usage: "How to enjoy it",
    nutrition: "Nutrition per 100 g",
    askEyebrow: "A LITTLE MORE TO KNOW",
    askTitle: "Ask about this produce",
    privacyNote: "Please don't enter personal health details.",
    questionLabel: "Your question",
    questionPlaceholder: "How should I store it?",
    askBtn: "Ask a question",
    askingBtn: "Checking...",
    disclaimer: "General information only—not medical advice. Ask your doctor or dietitian.",
    jumpStorage: "Storage",
    jumpNutrition: "Nutrition",
    jumpAsk: "Ask AI",
    fallbackNotice: "Hindi/Marathi translation not added yet — showing English.",
    chips: ["How should I store it?", "How much sugar per 100 g?", "How long does it stay fresh?"]
  },
  Hindi: {
    eyebrow: "आपकी स्थानीय दुकान से ताज़ा",
    fromShop: "दुकान:",
    outOfStock: "यह उपज अभी इस दुकान में स्टॉक में नहीं है। नए स्टॉक के बारे में दुकानदार से पूछें।",
    arrived: "आगमन तिथि",
    listen: "सुनें",
    stopListening: "रोकें",
    storage: "सहेजने के तरीके",
    shelfLife: "ताज़गी की अवधि",
    days: "दिन",
    usage: "उपयोग कैसे करें",
    nutrition: "पोषण प्रति 100 ग्राम",
    askEyebrow: "अधिक जानकारी",
    askTitle: "इस उपज के बारे में पूछें",
    privacyNote: "कृपया अपनी व्यक्तिगत स्वास्थ्य जानकारी न लिखें।",
    questionLabel: "आपका प्रश्न",
    questionPlaceholder: "इसे कैसे रखें?",
    askBtn: "प्रश्न पूछें",
    askingBtn: "उत्तर खोजा जा रहा है...",
    disclaimer: "यह सामान्य जानकारी है, डॉक्टर की सलाह का विकल्प नहीं। अपने डॉक्टर या डायटिशियन से पूछें।",
    jumpStorage: "भंडारण",
    jumpNutrition: "पोषण",
    jumpAsk: "प्रश्न पूछें",
    fallbackNotice: "हिन्दी अनुवाद उपलब्ध नहीं है — अंग्रेज़ी में दिखाया जा रहा है।",
    chips: ["इसे कैसे रखें?", "100 ग्राम में कितनी चीनी है?", "यह कितने दिन ताज़ा रहता है?"]
  },
  Marathi: {
    eyebrow: "तुमच्या स्थानिक दुकानातून ताजे",
    fromShop: "दुकान:",
    outOfStock: "हे उत्पादन सध्या या दुकानात स्टॉकमध्ये नाही. नवीन स्टॉकबद्दल दुकानदाराला विचारा.",
    arrived: "आगमन तारीख",
    listen: "ऐका",
    stopListening: "थांबवा",
    storage: "साठवणुकीच्या टिप्स",
    shelfLife: "टिकण्याची क्षमता",
    days: "दिवस",
    usage: "कसे वापरावे",
    nutrition: "पोषणमूल्ये प्रति १०० ग्रॅम",
    askEyebrow: "अधिक माहिती",
    askTitle: "या उत्पादनाबद्दल विचारा",
    privacyNote: "कृपया वैयक्तिक आरोग्य माहिती लिहू नका.",
    questionLabel: "तुमचा प्रश्न",
    questionPlaceholder: "हे कसे साठवावे?",
    askBtn: "प्रश्न विचारा",
    askingBtn: "उत्तर शोधत आहे...",
    disclaimer: "ही सामान्य माहिती आहे, डॉक्टरांच्या सल्ल्याचा पर्याय नाही. तुमच्या डॉक्टर किंवा आहारतज्ज्ञांना विचारा.",
    jumpStorage: "साठवणूक",
    jumpNutrition: "पोषणमूल्ये",
    jumpAsk: "प्रश्न विचारा",
    fallbackNotice: "मराठी भाषांतर उपलब्ध नाही — इंग्रजीत दाखवले आहे.",
    chips: ["हे कसे साठवावे?", "१०० ग्रॅममध्ये किती साखर आहे?", "हे किती दिवस ताजे राहते?"]
  }
};

function LandingPage() {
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
            <h3>Explore the details</h3><p>See arrival details, storage tips and sourced nutrition information.</p>
          </article>
          <article className="step-card">
            <span className="step-number">03</span><span className="step-icon">♡</span>
            <h3>Choose with confidence</h3><p>Read in English, Hindi or Marathi. No customer account needed.</p>
          </article>
        </div>
      </section>
      <section className="shop-cta" id="for-shops">
        <div>
          <span className="eyebrow">FOR NEIGHBOURHOOD SHOPS</span>
          <h2>Make your produce easier to discover.</h2>
          <p>Keep item information clear and update stock without changing its QR tag.</p>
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
  const [item, setItem] = useState<Item | null>(null);
  const [stock, setStock] = useState<Stock | null>(null);
  const [shopName, setShopName] = useState("");
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useState("English");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [asking, setAsking] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/item?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (data?.stock && data?.item) {
          setStock(data.stock);
          setItem(data.item);
          setShopName(data.shopName || "");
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

  async function askQuestion(overrideQuestion?: string) {
    const activeQuestion = (overrideQuestion ?? question).trim();
    if (!item || !activeQuestion || asking) return;
    if (overrideQuestion !== undefined) setQuestion(overrideQuestion);
    setAnswer("");
    setAsking(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: activeQuestion,
          language: lang,
          qrToken: token
        })
      });
      const data = await response.json();
      setAnswer(data.answer || (response.ok ? "Please try the suggested questions." : data.error || "Please try the suggested questions."));
    } catch {
      setAnswer("Please try the suggested questions.");
    } finally {
      setAsking(false);
    }
  }

  function handleAskSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void askQuestion();
  }

  function toggleListen(text: string) {
    if (!("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    if (!text) return;
    window.speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = lang === "Hindi" ? "hi-IN" : lang === "Marathi" ? "mr-IN" : "en-IN";
    speech.onend = () => setSpeaking(false);
    speech.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(speech);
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
  const name = item.names[key] || item.names.en || "Produce";
  const localizedStorage = String(card[`storage_${key}`] || "").trim();
  const englishStorage = String(card.storage_en || "").trim();
  const storage = localizedStorage || englishStorage;
  const showingEnglishFallback = key !== "en" && !localizedStorage && Boolean(englishStorage);
  const localizedUsage = String(card[`usage_${key}`] || "").trim();
  const usage = localizedUsage || String(card.usage_en || "").trim();
  const nutrition = item.nutrition || {};
  const nutritionLabels: Record<string, string> = {
    carbs_g: "Carbohydrate",
    sugar_g: "Sugar",
    protein_g: "Protein",
    fibre_g: "Fibre",
    fat_g: "Fat",
    calories: "Calories"
  };

  return (
    <main className="customer-shell">
      <Navbar
        variant="customer"
        rightSlot={
          <label className="language-select">
            <span className="lang-label-text">अ Language</span>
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
        }
      />
      <article className="produce-card">
        {item.photo_url ? <img className="produce-image" src={item.photo_url} alt={name} /> : <div className="produce-placeholder" aria-hidden="true">🥬</div>}
        <div className="produce-content">
          {!stock.in_stock ? (
            <div className="stock-out-banner" role="status">{copy.outOfStock}</div>
          ) : null}
          <span className="eyebrow">{shopName ? `${copy.fromShop} ${shopName}` : copy.eyebrow}</span>
          <h1>{name}</h1>
          <p className="produce-meta">{copy.arrived} {stock.arrival_date || "date not listed"}{stock.region ? ` · ${stock.region}` : ""}</p>
          <div className="customer-action-bar">
            <button
              className={`listen-button${speaking ? " is-speaking" : ""}`}
              type="button"
              onClick={() => toggleListen([name, storage, usage].filter(Boolean).join(". "))}
            >
              {speaking ? `■ ${copy.stopListening}` : `▶ ${copy.listen}`}
            </button>
            <nav className="customer-jump-links" aria-label="Produce sections">
              <a className="jump-pill" href="#storage-tips">{copy.jumpStorage}</a>
              <a className="jump-pill" href="#nutrition-facts">{copy.jumpNutrition}</a>
              <a className="jump-pill" href="#ask-produce">{copy.jumpAsk}</a>
            </nav>
          </div>
          <section className="info-section" id="storage-tips">
            <h2>{copy.storage}</h2>
            {showingEnglishFallback ? <p className="source-note">{copy.fallbackNotice}</p> : null}
            <p>{storage || "Storage information has not been added yet."}</p>
          </section>
          <section className="info-section">
            <h2>{copy.shelfLife}</h2>
            <p>{item.shelf_life_days} {copy.days}</p>
          </section>
          {usage ? <section className="info-section"><h2>{copy.usage}</h2><p>{usage}</p></section> : null}
          <section className="info-section" id="nutrition-facts">
            <h2>{copy.nutrition}</h2>
            {Object.keys(nutrition).length ? (
              <div className="nutrition-grid">
                {Object.entries(nutrition).map(([field, value]) => (
                  <div className="nutrition-cell" key={field}>
                    <span>{nutritionLabels[field] || field.replaceAll("_", " ")}</span>
                    <b>{value}{field.endsWith("_g") ? " g" : ""}</b>
                  </div>
                ))}
              </div>
            ) : <p>Nutrition information is not available.</p>}
            <p className="source-note">Source: {item.nutrition_source || "Not recorded"}.</p>
            {item.gi ? <p>Glycemic index: {item.gi}</p> : null}
            <p className="source-note">Ask your doctor or dietitian about portion size.</p>
          </section>
          <section className="info-section ask-card" id="ask-produce">
            <span className="eyebrow">{copy.askEyebrow}</span>
            <h2>{copy.askTitle}</h2>
            <p className="source-note">{copy.privacyNote}</p>
            <div className="chip-row" role="group" aria-label="Suggested questions">
              {copy.chips.map((chip) => (
                <button
                  key={chip}
                  className="question-chip"
                  type="button"
                  disabled={asking}
                  onClick={() => void askQuestion(chip)}
                >
                  {chip}
                </button>
              ))}
            </div>
            <form onSubmit={handleAskSubmit}>
              <label>{copy.questionLabel}
                <input
                  maxLength={200}
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder={copy.questionPlaceholder}
                />
              </label>
              <button className="button button-red" type="submit" disabled={asking || !question.trim()}>
                {asking ? copy.askingBtn : copy.askBtn}
              </button>
            </form>
            {answer ? <p className="answer-box">{answer}</p> : null}
          </section>
          <p className="disclaimer">{copy.disclaimer}</p>
        </div>
      </article>
      <footer className="customer-footer">
        <Link className="text-link" style={{ color: "var(--green)" }} href="/">← Back to FreshLeaf Home</Link> · Know your produce
      </footer>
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
