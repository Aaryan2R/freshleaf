"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Navbar } from "../../components/Navbar";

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

  // Add item state
  const [name, setName] = useState("");
  const [nameHi, setNameHi] = useState("");
  const [nameMr, setNameMr] = useState("");
  const [storage, setStorage] = useState("");
  const [storageHi, setStorageHi] = useState("");
  const [storageMr, setStorageMr] = useState("");
  const [usageEn, setUsageEn] = useState("");
  const [usageHi, setUsageHi] = useState("");
  const [usageMr, setUsageMr] = useState("");
  const [shelfLife, setShelfLife] = useState("4");
  const [source, setSource] = useState("");
  const [carbs, setCarbs] = useState("");
  const [sugar, setSugar] = useState("");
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

  async function addItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setIsAdding(true);
    const savedName = name.trim();
    const savedSub = [nameHi.trim(), nameMr.trim()].filter(Boolean).join(" · ");
    try {
      const response = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_item",
          name,
          name_hi: nameHi,
          name_mr: nameMr,
          storage,
          storage_hi: storageHi,
          storage_mr: storageMr,
          usage_en: usageEn,
          usage_hi: usageHi,
          usage_mr: usageMr,
          shelf_life_days: Number(shelfLife) || 3,
          source,
          arrival: addArrival,
          region: addRegion,
          nutrition: { carbs_g: Number(carbs), sugar_g: Number(sugar) }
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to add this item.");
      setNotice("Item and multilingual QR code are live in your store.");
      setName("");
      setNameHi("");
      setNameMr("");
      setStorage("");
      setStorageHi("");
      setStorageMr("");
      setUsageEn("");
      setUsageHi("");
      setUsageMr("");
      setShelfLife("4");
      setSource("");
      setCarbs("");
      setSugar("");
      setAddRegion("");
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
      if (data.name_hi) setNameHi(data.name_hi);
      if (data.name_mr) setNameMr(data.name_mr);
      if (data.storageTip) setStorage(data.storageTip);
      if (data.storage_hi) setStorageHi(data.storage_hi);
      if (data.storage_mr) setStorageMr(data.storage_mr);
      if (data.usage_en) setUsageEn(data.usage_en);
      if (data.usage_hi) setUsageHi(data.usage_hi);
      if (data.usage_mr) setUsageMr(data.usage_mr);
      if (data.shelf_life_days) setShelfLife(String(data.shelf_life_days));
      setCarbs(String(data.carbs_g));
      setSugar(String(data.sugar_g));
      setSource(data.source);
      setNotice([
        data.warning,
        "Nutrition filled from verified source + Hindi/Marathi tips generated. Review before saving."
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
            <span className="eyebrow">YOUR SHOP</span>
            <h1>Good to see you, {shop.name}.</h1>
            <p className="muted">Add produce items with Hindi/Marathi support, update stock, and print shelf QR tags.</p>
          </div>
          <div className="dashboard-heading-actions">
            <Link className="button button-green" href="/dashboard/store">View My Store ({items.length}) →</Link>
          </div>
        </div>
        {error ? <div className="form-error" role="alert">{error}</div> : null}
        {notice ? <div className="form-success" role="status">{notice}</div> : null}
        <div className="dashboard-grid">
          <section className="panel" id="new-item">
            <span className="eyebrow">NEW PRODUCE</span>
            <h2>Add an item</h2>
            <p>Auto-fill pulls verified nutrition data plus English, Hindi, and Marathi tips.</p>
            <form onSubmit={addItem}>
              <label className="form-field">Nutrition dataset
                <select value={regionDataset} onChange={(event) => setRegionDataset(event.target.value)}>
                  <option value="India">India (IFCT 2017)</option>
                  <option value="International">International (USDA FoodData Central)</option>
                </select>
              </label>
              <label className="form-field">Produce name (English)
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={100} placeholder="e.g. Tomato, Banana, Potato, Spinach" required />
              </label>
              <button className="button button-cream" type="button" onClick={autoFillItem} disabled={isAutofilling}>
                {isAutofilling ? "Finding details & translating..." : "Auto-fill nutrition + EN/HI/MR tips"}
              </button>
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
              <label className="form-field">How to enjoy (optional)<input value={usageEn} onChange={(event) => setUsageEn(event.target.value)} maxLength={500} placeholder="e.g. Great fresh in salads, curries, and chutneys" /></label>
              <label className="form-field">Nutrition source<input placeholder="IFCT 2017 or USDA FoodData Central" value={source} onChange={(event) => setSource(event.target.value)} maxLength={500} required /></label>
              <details className="translation-details">
                <summary>Hindi &amp; Marathi translations {nameHi || nameMr ? "(filled ✓)" : "(optional)"}</summary>
                <div className="translation-details-body">
                  <label className="form-field">Name (Hindi)<input value={nameHi} onChange={(event) => setNameHi(event.target.value)} maxLength={120} placeholder="टमाटर" /></label>
                  <label className="form-field">Name (Marathi)<input value={nameMr} onChange={(event) => setNameMr(event.target.value)} maxLength={120} placeholder="टोमॅटो" /></label>
                  <label className="form-field">Storage tip (Hindi)<input value={storageHi} onChange={(event) => setStorageHi(event.target.value)} maxLength={500} /></label>
                  <label className="form-field">Storage tip (Marathi)<input value={storageMr} onChange={(event) => setStorageMr(event.target.value)} maxLength={500} /></label>
                </div>
              </details>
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
