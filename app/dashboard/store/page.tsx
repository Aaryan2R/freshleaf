"use client";

import Link from "next/link";
import QRCode from "qrcode";
import { FormEvent, useEffect, useState } from "react";
import { Navbar } from "../../../components/Navbar";
import { getFreshnessInfo } from "../../../lib/produce-types";

type StoreStock = {
  qr_token: string;
  arrival_date: string;
  region: string;
  in_stock: boolean;
};

type StoreItem = {
  id: string;
  names: Record<string, string>;
  photo_url?: string;
  card: Record<string, unknown>;
  shelf_life_days?: number;
  nutrition: Record<string, number>;
  gi?: number | null;
  nutrition_source: string;
  stock: StoreStock | null;
  canEdit: boolean;
  qrImage?: string;
};

type ItemForm = {
  name: string;
  name_hi: string;
  name_mr: string;
  storage: string;
  storage_hi: string;
  storage_mr: string;
  wash_en: string;
  pick_en: string;
  usage_en: string;
  vendor_pitch_en: string;
  zero_waste_en: string;
  shelf_life_days: string;
  source: string;
  carbs: string;
  sugar: string;
};

const emptyForm: ItemForm = {
  name: "",
  name_hi: "",
  name_mr: "",
  storage: "",
  storage_hi: "",
  storage_mr: "",
  wash_en: "",
  pick_en: "",
  usage_en: "",
  vendor_pitch_en: "",
  zero_waste_en: "",
  shelf_life_days: "3",
  source: "",
  carbs: "",
  sugar: ""
};

export default function StorePage() {
  const [shopName, setShopName] = useState("");
  const [items, setItems] = useState<StoreItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState("");
  const [form, setForm] = useState<ItemForm>(emptyForm);
  const [busyItem, setBusyItem] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const [printItem, setPrintItem] = useState<StoreItem | null>(null);
  const [bulkPrintOpen, setBulkPrintOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function loadItems() {
    setError("");
    const response = await fetch("/api/manage", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Unable to load your store.");
      return;
    }
    const storedItems: StoreItem[] = data.items || [];
    const linkedNames = new Set(storedItems
      .filter((item) => item.stock)
      .map((item) => String(item.names.en || "").trim().normalize("NFKC").toLocaleLowerCase())
      .filter(Boolean));
    const visibleItems = storedItems.filter((item) => {
      if (item.stock) return true;
      const name = String(item.names.en || "").trim().normalize("NFKC").toLocaleLowerCase();
      return !name || !linkedNames.has(name);
    });
    const itemsWithQr = await Promise.all(visibleItems.map(async (item) => ({
      ...item,
      qrImage: item.stock
        ? await QRCode.toDataURL(`${window.location.origin}/?item=${encodeURIComponent(item.stock.qr_token)}`, {
          width: 220,
          margin: 1,
          color: { dark: "#214634", light: "#fffdf8" }
        })
        : ""
    })));
    setItems(itemsWithQr);
  }

  useEffect(() => {
    async function initialize() {
      try {
        const response = await fetch("/api/shop", { cache: "no-store" });
        const data = await response.json();
        if (!response.ok || !data.shop) {
          setShopName("");
          return;
        }
        setShopName(data.shop.name);
        await loadItems();
      } catch {
        setError("Unable to load your store. Please refresh and try again.");
      } finally {
        setLoading(false);
      }
    }
    void initialize();
  }, []);

  function beginEdit(item: StoreItem) {
    setEditingId(item.id);
    setForm({
      name: item.names.en || "",
      name_hi: item.names.hi || "",
      name_mr: item.names.mr || "",
      storage: String(item.card.storage_en || ""),
      storage_hi: String(item.card.storage_hi || ""),
      storage_mr: String(item.card.storage_mr || ""),
      wash_en: String(item.card.wash_en || ""),
      pick_en: String(item.card.pick_en || ""),
      usage_en: String(item.card.usage_en || ""),
      vendor_pitch_en: String(item.card.vendor_pitch_en || ""),
      zero_waste_en: String(item.card.zero_waste_en || ""),
      shelf_life_days: String(item.shelf_life_days ?? item.card.shelf_life_days ?? 3),
      source: item.nutrition_source || "",
      carbs: String(item.nutrition.carbs_g ?? ""),
      sugar: String(item.nutrition.sugar_g ?? "")
    });
    setError("");
    setNotice("");
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setBusyItem(editingId);
    try {
      const response = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_item",
          itemId: editingId,
          name: form.name,
          name_hi: form.name_hi,
          name_mr: form.name_mr,
          storage: form.storage,
          storage_hi: form.storage_hi,
          storage_mr: form.storage_mr,
          wash_en: form.wash_en,
          pick_en: form.pick_en,
          usage_en: form.usage_en,
          vendor_pitch_en: form.vendor_pitch_en,
          zero_waste_en: form.zero_waste_en,
          shelf_life_days: Number(form.shelf_life_days) || 3,
          source: form.source,
          nutrition: { carbs_g: Number(form.carbs), sugar_g: Number(form.sugar) }
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update this item.");
      setEditingId("");
      setNotice("Item details updated.");
      await loadItems();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to update this item.");
    } finally {
      setBusyItem("");
    }
  }

  async function toggleStock(item: StoreItem) {
    if (!item.stock) return;
    setError("");
    setNotice("");
    setBusyItem(item.id);
    const nextInStock = !item.stock.in_stock;
    try {
      const response = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_stock", itemId: item.id, inStock: nextInStock })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update stock status.");
      setNotice(nextInStock
        ? `${item.names.en || "Item"} marked back in stock. Printed QR stays the same.`
        : `${item.names.en || "Item"} marked out of stock. Printed QR is preserved.`);
      await loadItems();
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Unable to update stock status.");
    } finally {
      setBusyItem("");
    }
  }

  async function runMorningRefresh() {
    if (!selectedIds.length || bulkBusy) return;
    setError("");
    setNotice("");
    setBulkBusy(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const response = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "bulk_refresh_stock", itemIds: selectedIds, arrival: today })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to refresh selected items.");
      setSelectedIds([]);
      setNotice(`Morning Mandi Refresh done! Updated ${data.updatedCount} item(s) to today (${today}) without changing QR codes.`);
      await loadItems();
    } catch (bulkError) {
      setError(bulkError instanceof Error ? bulkError.message : "Unable to refresh selected items.");
    } finally {
      setBulkBusy(false);
    }
  }

  function toggleSelection(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function makeQr(item: StoreItem) {
    setError("");
    setNotice("");
    setBusyItem(item.id);
    try {
      const response = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_stock",
          itemId: item.id,
          arrival: new Date().toISOString().slice(0, 10),
          region: item.stock?.region || ""
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to create the QR code.");
      setNotice("QR code saved. It will stay the same after refresh.");
      await loadItems();
    } catch (qrError) {
      setError(qrError instanceof Error ? qrError.message : "Unable to create the QR code.");
    } finally {
      setBusyItem("");
    }
  }

  async function copyItemLink(item: StoreItem) {
    if (!item.stock) return;
    const url = `${window.location.origin}/?item=${encodeURIComponent(item.stock.qr_token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(""), 2000);
    } catch {
      setError("Could not copy link automatically. Use Preview to open the item URL.");
    }
  }

  async function removeItem(item: StoreItem) {
    if (!window.confirm(`Remove ${item.names.en || "this item"} and its QR code from your store?`)) return;
    setError("");
    setNotice("");
    setBusyItem(item.id);
    try {
      const response = await fetch("/api/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_item", itemId: item.id })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to remove this item.");
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setSelectedIds((current) => current.filter((id) => id !== item.id));
      setNotice(data.removedFromStore ? "Item was removed from your store." : "Item and its QR code were removed.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to remove this item.");
    } finally {
      setBusyItem("");
    }
  }

  async function signOut() {
    await fetch("/api/shop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" })
    });
    window.location.assign("/");
  }

  if (loading) return <main className="page-loading"><span className="loader" /></main>;
  if (!shopName) {
    return (
      <main className="not-found-shell">
        <Navbar variant="public" />
        <div className="not-found-wrap">
          <div className="not-found-card">
            <span className="eyebrow">SHOPKEEPER AREA</span>
            <h1>Sign in to continue.</h1>
            <p>Sign in to view and manage your produce store.</p>
            <div className="not-found-actions">
              <Link className="button button-green" href="/login">Go to sign in</Link>
              <Link className="button button-cream" href="/">Back to Home</Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const expiringItems = items.filter((item) => {
    if (!item.stock?.in_stock) return false;
    const f = getFreshnessInfo(item.stock.arrival_date, item.shelf_life_days);
    return f.status === "use_today";
  });
  const stockedWithQr = items.filter((item) => item.stock && item.qrImage);

  return (
    <main className="dashboard-shell">
      <Navbar variant="dashboard" shopName={shopName} onSignOut={signOut} />
      <section className="dashboard-content">
        <div className="dashboard-heading">
          <div>
            <span className="eyebrow">SHOP HOME · {shopName}</span>
            <h1>{shopName} Store Home</h1>
            <p className="muted">Your central hub — morning mandi refresh, spoilage alerts, vendor cheat sheets, and QR shelf tags.</p>
          </div>
          <div className="dashboard-heading-actions">
            {stockedWithQr.length ? (
              <button className="button button-cream" type="button" onClick={() => setBulkPrintOpen(true)}>
                🖨️ Print All Tags (A4)
              </button>
            ) : null}
            <Link className="button button-cream" href="/dashboard/profile">⚙️ Profile &amp; Settings</Link>
            <Link className="button button-green store-add-button" href="/dashboard#new-item">+ Add item</Link>
          </div>
        </div>

        {/* Spoilage & Zero-Waste Alert Banner */}
        {expiringItems.length ? (
          <div className="spoilage-banner" role="status">
            <div>
              <strong>⚠️ Zero-Waste Alert ({expiringItems.length} {expiringItems.length === 1 ? "item" : "items"} nearing end of shelf life)</strong>
              <p>
                {expiringItems.map((it) => it.names.en).join(", ")} — push today for soups/chutneys or discount to prevent spoilage, or mark Fresh Today after morning mandi restock.
              </p>
            </div>
          </div>
        ) : null}

        {/* 10-Second Morning Mandi Checklist Bar */}
        {items.length ? (
          <div className="mandi-bar">
            <div className="mandi-bar-copy">
              <strong>🌅 10-Second Morning Mandi Checklist</strong>
              <span>Tick items restocked this morning ({selectedIds.length} selected)</span>
            </div>
            <div className="mandi-bar-actions">
              <button
                type="button"
                className="button store-action-preview"
                onClick={() => setSelectedIds(selectedIds.length === items.length ? [] : items.map((it) => it.id))}
              >
                {selectedIds.length === items.length ? "Unselect all" : "Select all"}
              </button>
              <button
                type="button"
                className="button button-green"
                disabled={!selectedIds.length || bulkBusy}
                onClick={() => void runMorningRefresh()}
              >
                {bulkBusy ? "Updating..." : `Mark Fresh Today (${selectedIds.length})`}
              </button>
            </div>
          </div>
        ) : null}

        {error ? <div className="form-error" role="alert">{error}</div> : null}
        {notice ? <div className="form-success" role="status">{notice}</div> : null}

        {items.length ? (
          <div className="store-grid">
            {items.map((item) => {
              const freshness = item.stock ? getFreshnessInfo(item.stock.arrival_date, item.shelf_life_days) : null;
              const isSelected = selectedIds.includes(item.id);
              const vendorPitch = String(item.card.vendor_pitch_hi || item.card.vendor_pitch_en || "").trim();
              const zeroWaste = String(item.card.zero_waste_en || "").trim();

              return (
                <article className={`store-card${isSelected ? " is-checked" : ""}`} key={item.id}>
                  <div className="store-card-heading">
                    <div className="store-title-wrap">
                      <label className="mandi-checkbox-label">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelection(item.id)}
                          aria-label={`Select ${item.names.en || "item"} for morning mandi refresh`}
                        />
                        <span className="store-category">Produce · {item.shelf_life_days ?? 3}d shelf life</span>
                      </label>
                      <h2>{item.names.en || "Produce item"}</h2>
                      <div className="lang-badges">
                        <span className="lang-badge">EN</span>
                        {item.names.hi || item.card.storage_hi ? <span className="lang-badge">हिन्दी ✓</span> : null}
                        {item.names.mr || item.card.storage_mr ? <span className="lang-badge">मराठी ✓</span> : null}
                        {freshness?.status === "use_today" && item.stock?.in_stock ? (
                          <span className="lang-badge is-warn">⚠️ Zero-Waste Pick</span>
                        ) : null}
                      </div>
                    </div>
                    <span className={`store-status${item.stock?.in_stock ? " is-live" : item.stock ? " is-out" : " is-missing"}`}>
                      {item.stock?.in_stock ? "In stock" : item.stock ? "Out of stock" : "QR needed"}
                    </span>
                  </div>

                  {editingId === item.id ? (
                    <form className="store-edit-form" onSubmit={saveEdit}>
                      <label className="form-field">Produce name (English)<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={100} required /></label>
                      <label className="form-field">Storage tip (English)<input value={form.storage} onChange={(event) => setForm({ ...form, storage: event.target.value })} maxLength={500} required /></label>
                      <div className="store-number-fields">
                        <label className="form-field">Carbohydrate / 100 g<input type="number" min="0" max="100" step="any" value={form.carbs} onChange={(event) => setForm({ ...form, carbs: event.target.value })} required /></label>
                        <label className="form-field">Sugar / 100 g<input type="number" min="0" max="100" step="any" value={form.sugar} onChange={(event) => setForm({ ...form, sugar: event.target.value })} required /></label>
                      </div>
                      <label className="form-field">Shelf life (days)<input type="number" min="1" max="365" value={form.shelf_life_days} onChange={(event) => setForm({ ...form, shelf_life_days: event.target.value })} required /></label>
                      <label className="form-field">Nutrition source<input value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })} maxLength={500} required /></label>
                      <details className="translation-details">
                        <summary>Edit Kitchen Prep, Vendor Cheat Sheet &amp; Hindi/Marathi</summary>
                        <div className="translation-details-body">
                          <label className="form-field">How to pick fresh<input value={form.pick_en} onChange={(e) => setForm({ ...form, pick_en: e.target.value })} maxLength={400} /></label>
                          <label className="form-field">Safe wash &amp; prep<input value={form.wash_en} onChange={(e) => setForm({ ...form, wash_en: e.target.value })} maxLength={400} /></label>
                          <label className="form-field">How to consume<input value={form.usage_en} onChange={(e) => setForm({ ...form, usage_en: e.target.value })} maxLength={500} /></label>
                          <label className="form-field">Vendor selling pitch<input value={form.vendor_pitch_en} onChange={(e) => setForm({ ...form, vendor_pitch_en: e.target.value })} maxLength={400} /></label>
                          <label className="form-field">Zero-waste tip<input value={form.zero_waste_en} onChange={(e) => setForm({ ...form, zero_waste_en: e.target.value })} maxLength={350} /></label>
                          <label className="form-field">Name (Hindi)<input value={form.name_hi} onChange={(event) => setForm({ ...form, name_hi: event.target.value })} maxLength={120} /></label>
                          <label className="form-field">Name (Marathi)<input value={form.name_mr} onChange={(event) => setForm({ ...form, name_mr: event.target.value })} maxLength={120} /></label>
                          <label className="form-field">Storage (Hindi)<input value={form.storage_hi} onChange={(event) => setForm({ ...form, storage_hi: event.target.value })} maxLength={500} /></label>
                          <label className="form-field">Storage (Marathi)<input value={form.storage_mr} onChange={(event) => setForm({ ...form, storage_mr: event.target.value })} maxLength={500} /></label>
                        </div>
                      </details>
                      <div className="store-card-actions">
                        <button className="button button-green" type="submit" disabled={busyItem === item.id}>{busyItem === item.id ? "Saving..." : "Save changes"}</button>
                        <button className="button store-action-edit" type="button" onClick={() => setEditingId("")}>Cancel</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="store-storage">
                        <span className="store-section-label">Storage tip</span>
                        <p>{String(item.card.storage_en || "No tip recorded yet.")}</p>
                      </div>
                      <div className="store-nutrition">
                        <span className="is-carbs">Carbs <b>{item.nutrition.carbs_g ?? "—"} g</b></span>
                        <span className="is-sugar">Sugar <b>{item.nutrition.sugar_g ?? "—"} g</b></span>
                        {typeof item.nutrition.calories === "number" ? (
                          <span className="is-cal">Energy <b>{item.nutrition.calories} kcal</b></span>
                        ) : null}
                      </div>

                      {/* Vendor Cheat Sheet */}
                      {vendorPitch || zeroWaste ? (
                        <details className="vendor-cheat-sheet">
                          <summary>🗣️ Vendor Cheat Sheet (How to explain &amp; sell)</summary>
                          <div className="vendor-cheat-body">
                            {vendorPitch ? <p><b>Quick pitch:</b> {vendorPitch}</p> : null}
                            {item.card.vendor_pitch_en && item.card.vendor_pitch_hi ? (
                              <p className="muted">{String(item.card.vendor_pitch_en)}</p>
                            ) : null}
                            {zeroWaste ? <p><b>♻️ Zero-waste tip:</b> {zeroWaste}</p> : null}
                          </div>
                        </details>
                      ) : null}

                      {item.stock && item.qrImage ? (
                        <div className="store-qr">
                          <img src={item.qrImage} alt={`QR code for ${item.names.en || "produce"}`} />
                          <div>
                            <span className="store-section-label">QR code</span>
                            <b>{item.stock.region || "Region not set"}</b>
                            <p className="muted">Arrival: {item.stock.arrival_date}</p>
                            <div className="store-qr-actions">
                              <button className="button store-action-qr" type="button" onClick={() => setPrintItem(item)}>Print tag</button>
                              <a className="button store-action-preview" href={item.qrImage} download={`freshleaf-${(item.names.en || "item").toLowerCase().replace(/[^a-z0-9]+/g, "-")}-qr.png`}>PNG</a>
                              <Link className="button store-action-preview" href={`/?item=${encodeURIComponent(item.stock.qr_token)}`}>Preview ↗</Link>
                              <button className="button store-action-preview" type="button" onClick={() => void copyItemLink(item)}>
                                {copiedId === item.id ? "Copied" : "Copy link"}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="store-no-qr">
                          <span>This item doesn&apos;t have a QR code yet.</span>
                          <button className="button store-action-qr" type="button" onClick={() => void makeQr(item)} disabled={busyItem === item.id}>
                            {busyItem === item.id ? "Creating..." : "Create QR code"}
                          </button>
                        </div>
                      )}
                      <details className="store-source">
                        <summary>Nutrition source</summary>
                        <p>{item.nutrition_source || "Not recorded"}</p>
                      </details>
                      <div className="store-card-actions">
                        {item.stock ? (
                          <button
                            className={`button store-action-stock${item.stock.in_stock ? "" : " is-restock"}`}
                            type="button"
                            onClick={() => void toggleStock(item)}
                            disabled={busyItem === item.id}
                          >
                            {item.stock.in_stock ? "Mark out of stock" : "Back in stock"}
                          </button>
                        ) : null}
                        {item.canEdit ? <button className="button store-action-edit" type="button" onClick={() => beginEdit(item)}>Edit details</button> : null}
                        <button className="button button-red store-action-remove" type="button" onClick={() => void removeItem(item)} disabled={busyItem === item.id}>Remove</button>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="store-empty">
            <span className="eyebrow">YOUR STORE IS READY</span>
            <h2>No produce items yet</h2>
            <p>Add your first item to create a store card and QR code.</p>
            <Link className="button button-green" href="/dashboard#new-item">Add your first item</Link>
          </div>
        )}
      </section>

      {/* Single Tag Print Modal */}
      {printItem && printItem.qrImage ? (
        <div className="print-modal-backdrop" role="dialog" aria-modal="true" aria-label="Print QR shelf tag">
          <div className="print-modal">
            <div className="print-tag-card">
              <div className="print-tag-shop">{shopName} · FreshLeaf</div>
              <h2 className="print-tag-title">{printItem.names.en || "Produce"}</h2>
              {printItem.names.hi || printItem.names.mr ? (
                <p className="print-tag-sub">{[printItem.names.hi, printItem.names.mr].filter(Boolean).join(" · ")}</p>
              ) : null}
              <img className="print-tag-qr" src={printItem.qrImage} alt={`QR tag for ${printItem.names.en || "produce"}`} />
              <p className="print-tag-cta">Scan for freshness, storage &amp; nutrition</p>
              <p className="print-tag-langs">English · हिन्दी · मराठी</p>
            </div>
            <div className="print-modal-actions">
              <button className="button button-green" type="button" onClick={() => window.print()}>Print now</button>
              <button className="button store-action-edit" type="button" onClick={() => setPrintItem(null)}>Close</button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Bulk A4 Print Sheet Modal */}
      {bulkPrintOpen ? (
        <div className="print-modal-backdrop" role="dialog" aria-modal="true" aria-label="Bulk A4 QR print sheet">
          <div className="print-modal is-bulk">
            <div className="bulk-print-grid">
              {stockedWithQr.map((item) => (
                <div className="print-tag-card is-compact" key={`bulk-${item.id}`}>
                  <div className="print-tag-shop">{shopName} · FreshLeaf</div>
                  <h3 className="print-tag-title is-sm">{item.names.en || "Produce"}</h3>
                  {item.names.hi || item.names.mr ? (
                    <p className="print-tag-sub">{[item.names.hi, item.names.mr].filter(Boolean).join(" · ")}</p>
                  ) : null}
                  <img className="print-tag-qr is-sm" src={item.qrImage} alt={`QR for ${item.names.en || "produce"}`} />
                  <p className="print-tag-langs">English · हिन्दी · मराठी</p>
                </div>
              ))}
            </div>
            <div className="print-modal-actions">
              <button className="button button-green" type="button" onClick={() => window.print()}>Print A4 Sheet</button>
              <button className="button store-action-edit" type="button" onClick={() => setBulkPrintOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
