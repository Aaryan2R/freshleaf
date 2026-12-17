"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Navbar } from "../../components/Navbar";
import type { FaqItem } from "../../lib/produce-types";

type Shop = { id: string; name: string };
type Item = {
  id: string;
  names: Record<string, string>;
  stock?: {
    qr_token: string;
    arrival_date: string;
    region: string;
    in_stock: boolean;
  } | null;
};

const regions = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat",
  "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh",
  "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab",
  "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh",
  "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh",
  "Lakshadweep", "Puducherry", "International / Global"
];

export default function DashboardPage() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [ready, setReady] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // Core item fields
  const [name, setName] = useState("");
  const [nameHi, setNameHi] = useState("");
  const [nameMr, setNameMr] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [storage, setStorage] = useState("");
  const [storageHi, setStorageHi] = useState("");
  const [storageMr, setStorageMr] = useState("");

  // Kitchen & Vendor Strip
  const [pickEn, setPickEn] = useState("");
  const [pickHi, setPickHi] = useState("");
  const [pickMr, setPickMr] = useState("");
  const [washEn, setWashEn] = useState("");
  const [washHi, setWashHi] = useState("");
  const [washMr, setWashMr] = useState("");
  const [usageEn, setUsageEn] = useState("");
  const [usageHi, setUsageHi] = useState("");
  const [usageMr, setUsageMr] = useState("");
  const [portionUnitEn, setPortionUnitEn] = useState("1 medium serving");
  const [portionUnitHi, setPortionUnitHi] = useState("1 मध्यम हिस्सा");
  const [portionUnitMr, setPortionUnitMr] = useState("१ मध्यम वाटा");
  const [portionGrams, setPortionGrams] = useState("120");
  const [safeDailyEn, setSafeDailyEn] = useState("");
  const [safeDailyHi, setSafeDailyHi] = useState("");
  const [safeDailyMr, setSafeDailyMr] = useState("");
  const [vendorPitchEn, setVendorPitchEn] = useState("");
  const [vendorPitchHi, setVendorPitchHi] = useState("");
  const [vendorPitchMr, setVendorPitchMr] = useState("");
  const [zeroWasteEn, setZeroWasteEn] = useState("");
  const [zeroWasteHi, setZeroWasteHi] = useState("");
  const [zeroWasteMr, setZeroWasteMr] = useState("");
  const [faqList, setFaqList] = useState<FaqItem[]>([]);

  // Nutrition & stock
  const [shelfLife, setShelfLife] = useState("4");
  const [gi, setGi] = useState("");
  const [source, setSource] = useState("");
  const [calories, setCalories] = useState("");
  const [carbs, setCarbs] = useState("");
  const [sugar, setSugar] = useState("");
  const [fibre, setFibre] = useState("");
  const [protein, setProtein] = useState("");
  const [fat, setFat] = useState("");
  const [vitC, setVitC] = useState("");
  const [calcium, setCalcium] = useState("");
  const [iron, setIron] = useState("");
  const [addRegion, setAddRegion] = useState("");
  const [addArrival, setAddArrival] = useState(new Date().toISOString().slice(0, 10));
  const [regionDataset, setRegionDataset] = useState("India");
  const [isAutofilling, setIsAutofilling] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  // Update stock state
  const [isSavingStock, setIsSavingStock] = useState(false);
  const [selectedItem, setSelectedItem] = useState("");
  const [arrival, setArrival] = useState(new Date().toISOString().slice(0, 10));
  const [region, setRegion] = useState("");

  // QR preview & print state
  const [qrUrl, setQrUrl] = useState("");
  const [qrImage, setQrImage] = useState("");
  const [qrLabel, setQrLabel] = useState("");
  const [qrLabelSub, setQrLabelSub] = useState("");
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function loadItems() {
    setError("");
    setLoadingItems(true);
    try {
      const response = await fetch("/api/manage", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) setError(data.error || "Unable to load your items.");
      else setItems(data.items || []);
    } catch {
      setError("Unable to load your items. Please try again.");
    } finally {
      setLoadingItems(false);
    }
  }

  useEffect(() => {
    fetch("/api/shop", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null;
        const data = await response.json();
        return data.shop as Shop;
      })
      .then(async (loadedShop) => {
        setShop(loadedShop);
        if (loadedShop) await loadItems();
      })
      .catch(() => setShop(null))
      .finally(() => setReady(true));
  }, []);

  async function showGeneratedQr(token: string, labelEn: string, labelLocal = "") {
    const url = `${window.location.origin}/?item=${encodeURIComponent(token)}`;
    setQrUrl(url);
    setQrLabel(labelEn);
    setQrLabelSub(labelLocal);
    setQrImage(await QRCode.toDataURL(url, { width: 240, margin: 2, color: { dark: "#214634", light: "#fffdf8" } }));
  }

  function resetAddForm() {
    setName("");
    setNameHi("");
    setNameMr("");
    setPhotoUrl("");
    setStorage("");
    setStorageHi("");
    setStorageMr("");
    setPickEn("");
    setPickHi("");
    setPickMr("");
    setWashEn("");
    setWashHi("");
    setWashMr("");
    setUsageEn("");
    setUsageHi("");
    setUsageMr("");
    setPortionUnitEn("1 medium serving");
    setPortionUnitHi("1 मध्यम हिस्सा");
    setPortionUnitMr("१ मध्यम वाटा");
    setPortionGrams("120");
    setSafeDailyEn("");
    setSafeDailyHi("");
    setSafeDailyMr("");
    setVendorPitchEn("");
    setVendorPitchHi("");
    setVendorPitchMr("");
    setZeroWasteEn("");
    setZeroWasteHi("");
    setZeroWasteMr("");
    setFaqList([]);
    setShelfLife("4");
    setGi("");
    setSource("");
    setCalories("");
    setCarbs("");
    setSugar("");
    setFibre("");
    setProtein("");
    setFat("");
    setVitC("");
    setCalcium("");
    setIron("");
    setAddRegion("");
  }

  async function addItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsAdding(true);
    const savedName = name.trim();
    const savedSub = [nameHi.trim(), nameMr.trim()].filter(Boolean).join(" · ");

    const nutrition: Record<string, number> = {
      carbs_g: Number(carbs),
      sugar_g: Number(sugar)
    };
    const optionalNums: Array<[string, string]> = [
      ["calories", calories],
      ["fibre_g", fibre],
      ["protein_g", protein],
      ["fat_g", fat],
      ["vit_c_mg", vitC],
      ["calcium_mg", calcium],
      ["iron_mg", iron]
    ];
    for (const [key, raw] of optionalNums) {
      if (raw.trim() !== "" && Number.isFinite(Number(raw))) {
        nutrition[key] = Number(raw);
      }
    }

    try {
      const response = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_item",
          name,
          name_hi: nameHi,
          name_mr: nameMr,
          photo_url: photoUrl,
          storage,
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
          portion_grams: Number(portionGrams) || 100,
          safe_daily_en: safeDailyEn,
          safe_daily_hi: safeDailyHi,
          safe_daily_mr: safeDailyMr,
          vendor_pitch_en: vendorPitchEn,
          vendor_pitch_hi: vendorPitchHi,
          vendor_pitch_mr: vendorPitchMr,
          zero_waste_en: zeroWasteEn,
          zero_waste_hi: zeroWasteHi,
          zero_waste_mr: zeroWasteMr,
          faq: faqList,
          shelf_life_days: Number(shelfLife) || 3,
          gi: gi.trim() !== "" ? Number(gi) : null,
          source,
          arrival: addArrival,
          region: addRegion,
          nutrition
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to add this item.");
      setNotice("Item, full nutrition, kitchen prep, and multilingual QR code are live in your store.");
      resetAddForm();
      if (data.itemId) setSelectedItem(String(data.itemId));
      if (data.qrToken) await showGeneratedQr(String(data.qrToken), savedName, savedSub);
      await loadItems();
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : "Unable to add this item.");
    } finally {
      setIsAdding(false);
    }
  }

  async function autoFillItem() {
    setError("");
    setNotice("");
    if (!name.trim()) {
      setError("Enter a produce name before using auto-fill.");
      return;
    }
    setIsAutofilling(true);
    try {
      const response = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "suggest_item", name, regionDataset })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to auto-fill this item.");
      setName(data.name || name);
      setNameHi(data.name_hi || "");
      setNameMr(data.name_mr || "");
      setPhotoUrl(data.photo_url || "");
      setStorage(data.storageTip || "");
      setStorageHi(data.storage_hi || "");
      setStorageMr(data.storage_mr || "");
      setPickEn(data.pick_en || "");
      setPickHi(data.pick_hi || "");
      setPickMr(data.pick_mr || "");
      setWashEn(data.wash_en || "");
      setWashHi(data.wash_hi || "");
      setWashMr(data.wash_mr || "");
      setUsageEn(data.usage_en || "");
      setUsageHi(data.usage_hi || "");
      setUsageMr(data.usage_mr || "");
      setPortionUnitEn(data.portion_unit_en || "1 medium serving");
      setPortionUnitHi(data.portion_unit_hi || "1 मध्यम हिस्सा");
      setPortionUnitMr(data.portion_unit_mr || "१ मध्यम वाटा");
      setPortionGrams(String(data.portion_grams || 120));
      setSafeDailyEn(data.safe_daily_en || "");
      setSafeDailyHi(data.safe_daily_hi || "");
      setSafeDailyMr(data.safe_daily_mr || "");
      setVendorPitchEn(data.vendor_pitch_en || "");
      setVendorPitchHi(data.vendor_pitch_hi || "");
      setVendorPitchMr(data.vendor_pitch_mr || "");
      setZeroWasteEn(data.zero_waste_en || "");
      setZeroWasteHi(data.zero_waste_hi || "");
      setZeroWasteMr(data.zero_waste_mr || "");
      setFaqList(Array.isArray(data.faq) ? data.faq : []);
      if (data.shelf_life_days) setShelfLife(String(data.shelf_life_days));
      setGi(typeof data.gi === "number" ? String(data.gi) : "");
      setCalories(typeof data.calories === "number" ? String(data.calories) : "");
      setCarbs(String(data.carbs_g));
      setSugar(String(data.sugar_g));
      setFibre(typeof data.fibre_g === "number" ? String(data.fibre_g) : "");
      setProtein(typeof data.protein_g === "number" ? String(data.protein_g) : "");
      setFat(typeof data.fat_g === "number" ? String(data.fat_g) : "");
      setVitC(typeof data.vit_c_mg === "number" ? String(data.vit_c_mg) : "");
      setCalcium(typeof data.calcium_mg === "number" ? String(data.calcium_mg) : "");
      setIron(typeof data.iron_mg === "number" ? String(data.iron_mg) : "");
      setSource(data.source);
      setNotice([
        data.warning,
        "Full verified nutrition, produce photo, EN/HI/MR kitchen tips, vendor pitch, and 4 FAQs filled! Review and save."
      ].filter(Boolean).join(" "));
    } catch (fillError) {
      setError(fillError instanceof Error ? fillError.message : "Unable to auto-fill this item.");
    } finally {
      setIsAutofilling(false);
    }
  }

  function onSelectStockItem(itemId: string) {
    setSelectedItem(itemId);
    const match = items.find((entry) => entry.id === itemId);
    if (match?.stock) {
      setArrival(match.stock.arrival_date || new Date().toISOString().slice(0, 10));
      setRegion(match.stock.region || "");
    }
  }

  async function saveStock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsSavingStock(true);
    try {
      const response = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_stock", itemId: selectedItem, arrival, region })
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to update stock.");
        return;
      }
      const match = items.find((entry) => entry.id === selectedItem);
      const labelEn = match?.names?.en || "Produce item";
      const labelLocal = [match?.names?.hi, match?.names?.mr].filter(Boolean).join(" · ");
      await showGeneratedQr(String(data.qrToken), labelEn, labelLocal);
      setNotice("Stock saved. The QR link stays the same when you update this item.");
      await loadItems();
    } catch {
      setError("Unable to update stock right now. Please try again.");
    } finally {
      setIsSavingStock(false);
    }
  }

  async function signOut() {
    await fetch("/api/shop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" })
    });
    setShop(null);
    window.location.assign("/");
  }

  if (!ready) return <main className="page-loading"><span className="loader" /></main>;
  if (!shop) {
    return (
      <main className="not-found-shell">
        <Navbar variant="public" />
        <div className="not-found-wrap">
          <div className="not-found-card">
            <span className="eyebrow">SHOPKEEPER AREA</span>
            <h1>Sign in to continue.</h1>
            <p>Your shop tools are available after signing in.</p>
            <div className="not-found-actions">
              <Link className="button button-green" href="/login">Go to sign in</Link>
              <Link className="button button-cream" href="/">Back to Home</Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="dashboard-shell">
      <Navbar variant="dashboard" shopName={shop.name} onSignOut={signOut} />
      <section className="dashboard-content">
        <div className="dashboard-heading">
          <div>
            <span className="eyebrow">ADD &amp; UPDATE STOCK</span>
            <h1>Manage Produce for {shop.name}</h1>
            <p className="muted">Auto-fill verified IFCT/USDA nutrition, kitchen tips, and print shelf QR tags.</p>
          </div>
          <div className="dashboard-heading-actions">
            <Link className="button button-cream" href="/dashboard/profile">⚙️ Profile &amp; Settings</Link>
            <Link className="button button-green" href="/dashboard/store">← Shop Home ({items.length})</Link>
          </div>
        </div>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        {notice ? <div className="form-success" role="status">{notice}</div> : null}
        <div className="dashboard-grid">
          <section className="panel" id="new-item">
            <span className="eyebrow">NEW PRODUCE</span>
            <h2>Add an item</h2>
            <p>Pulls verified nutrition (carbs, sugar, calories, fibre, protein, Vitamin C, calcium, iron) + Hindi/Marathi tips + 4 FAQs.</p>
            <form onSubmit={addItem}>
              <label className="form-field">Nutrition dataset
                <select value={regionDataset} onChange={(event) => setRegionDataset(event.target.value)}>
                  <option value="India">India (IFCT 2017)</option>
                  <option value="International">International (USDA FoodData Central)</option>
                </select>
              </label>
              <label className="form-field">Produce name (English)
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} placeholder="e.g. Tomato, Broccoli, Banana, Spinach" required />
              </label>
              <button className="button button-cream" type="button" onClick={autoFillItem} disabled={isAutofilling}>
                {isAutofilling ? "Fetching verified nutrition & AI tips..." : "Auto-fill full nutrition + photo + EN/HI/MR"}
              </button>

              {photoUrl ? (
                <div className="dash-photo-preview">
                  <img src={photoUrl} alt={name || "Produce preview"} />
                  <span>Auto-matched photo ✓</span>
                </div>
              ) : null}

              <label className="form-field">Storage tip (English)<input value={storage} onChange={(event) => setStorage(event.target.value)} maxLength={500} required /></label>
              <div className="store-number-fields">
                <label className="form-field">Carbs / 100 g<input type="number" min="0" max="100" step="any" value={carbs} onChange={(event) => setCarbs(event.target.value)} required /></label>
                <label className="form-field">Sugar / 100 g<input type="number" min="0" max="100" step="any" value={sugar} onChange={(event) => setSugar(event.target.value)} required /></label>
              </div>
              <div className="store-number-fields">
                <label className="form-field">Shelf life (days)<input type="number" min="1" max="365" value={shelfLife} onChange={(event) => setShelfLife(event.target.value)} required /></label>
                <label className="form-field">Arrival date<input type="date" value={addArrival} onChange={(event) => setAddArrival(event.target.value)} required /></label>
              </div>
              <label className="form-field">Source region (optional)
                <select value={addRegion} onChange={(event) => setAddRegion(event.target.value)}>
                  <option value="">Choose a region (optional)</option>
                  {regions.map((regionName) => <option key={regionName} value={regionName}>{regionName}</option>)}
                </select>
              </label>

              <details className="translation-details">
                <summary>Full Nutrition &amp; Portion Metrics {calories || fibre || vitC ? "(filled ✓)" : "(optional)"}</summary>
                <div className="translation-details-body">
                  <div className="store-number-fields">
                    <label className="form-field">Calories (kcal)<input type="number" min="0" max="950" step="any" value={calories} onChange={(e) => setCalories(e.target.value)} /></label>
                    <label className="form-field">Glycemic Index<input type="number" min="1" max="115" step="1" value={gi} onChange={(e) => setGi(e.target.value)} placeholder="e.g. 15" /></label>
                  </div>
                  <div className="store-number-fields">
                    <label className="form-field">Fibre (g)<input type="number" min="0" max="100" step="any" value={fibre} onChange={(e) => setFibre(e.target.value)} /></label>
                    <label className="form-field">Protein (g)<input type="number" min="0" max="100" step="any" value={protein} onChange={(e) => setProtein(e.target.value)} /></label>
                  </div>
                  <div className="store-number-fields">
                    <label className="form-field">Fat (g)<input type="number" min="0" max="100" step="any" value={fat} onChange={(e) => setFat(e.target.value)} /></label>
                    <label className="form-field">Vitamin C (mg)<input type="number" min="0" max="5000" step="any" value={vitC} onChange={(e) => setVitC(e.target.value)} /></label>
                  </div>
                  <div className="store-number-fields">
                    <label className="form-field">Calcium (mg)<input type="number" min="0" max="5000" step="any" value={calcium} onChange={(e) => setCalcium(e.target.value)} /></label>
                    <label className="form-field">Iron (mg)<input type="number" min="0" max="500" step="any" value={iron} onChange={(e) => setIron(e.target.value)} /></label>
                  </div>
                  <div className="store-number-fields">
                    <label className="form-field">1 Household Portion<input value={portionUnitEn} onChange={(e) => setPortionUnitEn(e.target.value)} placeholder="1 medium piece" /></label>
                    <label className="form-field">Portion weight (g)<input type="number" min="5" max="2000" value={portionGrams} onChange={(e) => setPortionGrams(e.target.value)} /></label>
                  </div>
                  <label className="form-field">Photo URL (optional)<input value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} placeholder="https://..." /></label>
                </div>
              </details>

              <details className="translation-details">
                <summary>Pick Fresh, Safe Wash, Prep &amp; Vendor Cheat Sheet {pickEn || washEn || vendorPitchEn ? "(filled ✓)" : "(optional)"}</summary>
                <div className="translation-details-body">
                  <label className="form-field">How to pick fresh<input value={pickEn} onChange={(e) => setPickEn(e.target.value)} maxLength={400} placeholder="Choose firm, blemish-free produce..." /></label>
                  <label className="form-field">Safe wash &amp; prep (boil/soak first)<input value={washEn} onChange={(e) => setWashEn(e.target.value)} maxLength={400} placeholder="Wash well or blanch/boil 2 min..." /></label>
                  <label className="form-field">How to consume<input value={usageEn} onChange={(e) => setUsageEn(e.target.value)} maxLength={500} placeholder="Enjoy fresh in salads or cooked curries..." /></label>
                  <label className="form-field">General serving guidance<input value={safeDailyEn} onChange={(e) => setSafeDailyEn(e.target.value)} maxLength={400} /></label>
                  <label className="form-field">Vendor selling pitch (Shopkeeper Cheat Sheet)<input value={vendorPitchEn} onChange={(e) => setVendorPitchEn(e.target.value)} maxLength={400} /></label>
                  <label className="form-field">Zero-waste tip (when softening)<input value={zeroWasteEn} onChange={(e) => setZeroWasteEn(e.target.value)} maxLength={350} /></label>
                </div>
              </details>

              <details className="translation-details">
                <summary>Hindi &amp; Marathi translations {nameHi || nameMr ? "(filled ✓)" : "(optional)"}</summary>
                <div className="translation-details-body">
                  <label className="form-field">Name (Hindi)<input value={nameHi} onChange={(event) => setNameHi(event.target.value)} maxLength={120} placeholder="टमाटर" /></label>
                  <label className="form-field">Name (Marathi)<input value={nameMr} onChange={(event) => setNameMr(event.target.value)} maxLength={120} placeholder="टोमॅटो" /></label>
                  <label className="form-field">Storage tip (Hindi)<input value={storageHi} onChange={(event) => setStorageHi(event.target.value)} maxLength={500} /></label>
                  <label className="form-field">Storage tip (Marathi)<input value={storageMr} onChange={(event) => setStorageMr(event.target.value)} maxLength={500} /></label>
                </div>
              </details>

              <label className="form-field">Nutrition source<input placeholder="IFCT 2017 or USDA FoodData Central" value={source} onChange={(event) => setSource(event.target.value)} maxLength={500} required /></label>
              <button className="button button-green" type="submit" disabled={isAdding}>
                {isAdding ? "Saving item and QR..." : "Save item and make it live"}
              </button>
            </form>
          </section>

          <section className="panel">
            <span className="eyebrow">CURRENT STOCK</span>
            <h2>Update stock &amp; QR</h2>
            <p>Updating arrival date or region keeps the exact same printed QR code.</p>
            <form onSubmit={saveStock}>
              <label className="form-field">Your item
                <select value={selectedItem} onChange={(event) => onSelectStockItem(event.target.value)} required disabled={loadingItems}>
                  <option value="">{loadingItems ? "Loading items..." : items.length ? "Choose an item" : "No items added yet"}</option>
                  {items.map((item) => <option key={item.id} value={item.id}>{item.names.en || "Produce item"}</option>)}
                </select>
              </label>
              <label className="form-field">Arrival date<input type="date" value={arrival} onChange={(event) => setArrival(event.target.value)} required /></label>
              <label className="form-field">Source region
                <select value={region} onChange={(event) => setRegion(event.target.value)}>
                  <option value="">Choose a region (optional)</option>
                  {regions.map((regionName) => <option key={regionName} value={regionName}>{regionName}</option>)}
                </select>
              </label>
              <button className="button button-red" type="submit" disabled={isSavingStock || !selectedItem}>
                {isSavingStock ? "Saving stock..." : "Save stock and show QR"}
              </button>
            </form>
            {qrImage && qrUrl ? (
              <div className="dashboard-qr">
                <img src={qrImage} alt="QR code for this produce item" />
                <div>
                  <b>{qrLabel || "Your item QR"}</b>
                  <p className="muted">Print this tag and place it beside the produce.</p>
                  <code>{qrUrl}</code>
                  <div className="qr-action-row">
                    <button className="button store-action-qr" type="button" onClick={() => setShowPrintModal(true)}>Print tag</button>
                    <a className="button store-action-preview" href={qrImage} download="freshleaf-item-qr.png">Download PNG</a>
                    <Link className="button store-action-preview" href={qrUrl.replace(window.location.origin, "")}>Preview ↗</Link>
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </section>

      {showPrintModal && qrImage ? (
        <div className="print-modal-backdrop" role="dialog" aria-modal="true" aria-label="Print QR shelf tag">
          <div className="print-modal">
            <div className="print-tag-card">
              <div className="print-tag-shop">{shop.name} · FreshLeaf</div>
              <h2 className="print-tag-title">{qrLabel}</h2>
              {qrLabelSub ? <p className="print-tag-sub">{qrLabelSub}</p> : null}
              <img className="print-tag-qr" src={qrImage} alt={`QR tag for ${qrLabel}`} />
              <p className="print-tag-cta">Scan for freshness, storage &amp; nutrition</p>
              <p className="print-tag-langs">English · हिन्दी · मराठी</p>
            </div>
            <div className="print-modal-actions">
              <button className="button button-green" type="button" onClick={() => window.print()}>Print now</button>
              <button className="button store-action-edit" type="button" onClick={() => setShowPrintModal(false)}>Close</button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
