"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Navbar } from "../../../components/Navbar";
import { downloadRecoveryCode } from "../../../lib/download-recovery-code";

type ShopProfile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAt?: string;
};

export default function ProfilePage() {
  const [shop, setShop] = useState<ShopProfile | null>(null);
  const [ready, setReady] = useState(false);

  // Profile edit state
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");

  // Change PIN state
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPins, setShowPins] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [pinNotice, setPinNotice] = useState("");
  const [pinError, setPinError] = useState("");

  // Recovery code state
  const [recoveryPin, setRecoveryPin] = useState("");
  const [newRecoveryCode, setNewRecoveryCode] = useState("");
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [regenBusy, setRegenBusy] = useState(false);
  const [regenError, setRegenError] = useState("");

  useEffect(() => {
    fetch("/api/shop", { cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.shop) {
          setShop(data.shop);
          setName(data.shop.name || "");
          setPhone(data.shop.phone || "");
        } else {
          setShop(null);
        }
      })
      .catch(() => setShop(null))
      .finally(() => setReady(true));
  }, []);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileError("");
    setProfileNotice("");
    setSavingProfile(true);
    try {
      const res = await fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_profile", name, phone })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update shop profile.");
      setShop(data.shop);
      setName(data.shop.name || "");
      setPhone(data.shop.phone || "");
      setProfileNotice("Shop profile updated across your store and QR shelf tags.");
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Unable to update shop profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPinError("");
    setPinNotice("");
    if (!/^\d{4,6}$/.test(newPin)) {
      setPinError("New PIN must contain 4 to 6 digits.");
      return;
    }
    if (newPin !== confirmPin) {
      setPinError("New PIN and confirmation do not match.");
      return;
    }
    setSavingPin(true);
    try {
      const res = await fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_pin", currentPin, pin: newPin, confirmPin })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update PIN.");
      setCurrentPin("");
      setNewPin("");
      setConfirmPin("");
      setPinNotice("Shop PIN updated successfully.");
    } catch (err) {
      setPinError(err instanceof Error ? err.message : "Unable to update PIN.");
    } finally {
      setSavingPin(false);
    }
  }

  async function regenerateRecovery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRegenError("");
    setNewRecoveryCode("");
    setCopiedRecovery(false);
    setRegenBusy(true);
    try {
      const res = await fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "regenerate_recovery_code", currentPin: recoveryPin })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to generate new recovery code.");
      setRecoveryPin("");
      setNewRecoveryCode(data.recoveryCode);
    } catch (err) {
      setRegenError(err instanceof Error ? err.message : "Unable to generate new recovery code.");
    } finally {
      setRegenBusy(false);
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

  if (!ready) return <main className="page-loading"><span className="loader" /></main>;
  if (!shop) {
    return (
      <main className="not-found-shell">
        <Navbar variant="auth" />
        <div className="not-found-wrap">
          <div className="not-found-card">
            <span className="eyebrow">SHOPKEEPER AREA</span>
            <h1>Sign in to continue.</h1>
            <p>Sign in to edit your shop profile and security settings.</p>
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
            <span className="eyebrow">SHOPKEEPER SETTINGS</span>
            <h1>Profile &amp; Settings</h1>
            <p className="muted">Update your shop details, PIN, and offline recovery code.</p>
          </div>
          <div className="dashboard-heading-actions">
            <Link className="button button-green" href="/dashboard/store">← Back to Shop Home</Link>
          </div>
        </div>

        <div className="dashboard-grid">
          {/* Edit Shop Profile */}
          <section className="panel">
            <span className="eyebrow">SHOP PROFILE</span>
            <h2>Edit shop details</h2>
            <p>Your shop name appears on every printed shelf QR tag and customer produce card.</p>
            <div className="profile-meta-list">
              <div><span>Registered email</span><b>{shop.email || "Not set"}</b></div>
              {shop.createdAt ? (
                <div><span>Member since</span><b>{new Date(shop.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</b></div>
              ) : null}
            </div>
            {profileError ? <div className="form-error" role="alert">{profileError}</div> : null}
            {profileNotice ? <div className="form-success" role="status">{profileNotice}</div> : null}
            <form onSubmit={saveProfile}>
              <label className="form-field">Shop name
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
              </label>
              <label className="form-field">Phone number (optional)
                <input type="tel" inputMode="tel" placeholder="+91 98765 43210" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </label>
              <button className="button button-green" type="submit" disabled={savingProfile}>
                {savingProfile ? "Saving profile..." : "Save shop profile"}
              </button>
            </form>
          </section>

          {/* Change PIN */}
          <section className="panel">
            <span className="eyebrow">SECURITY</span>
            <h2>Change shop PIN</h2>
            <p>Use a 4 to 6 digit numeric PIN that you can enter quickly at the shop.</p>
            {pinError ? <div className="form-error" role="alert">{pinError}</div> : null}
            {pinNotice ? <div className="form-success" role="status">{pinNotice}</div> : null}
            <form onSubmit={changePin}>
              <label className="form-field">Current PIN
                <div className="pin-input-wrap">
                  <input inputMode="numeric" maxLength={6} type={showPins ? "text" : "password"} value={currentPin} onChange={(e) => setCurrentPin(e.target.value)} required />
                  <button className="pin-toggle" type="button" onClick={() => setShowPins((p) => !p)}>{showPins ? "Hide" : "Show"}</button>
                </div>
              </label>
              <label className="form-field">New 4–6 digit PIN
                <input inputMode="numeric" maxLength={6} type={showPins ? "text" : "password"} value={newPin} onChange={(e) => setNewPin(e.target.value)} required />
              </label>
              <label className="form-field">Confirm new PIN
                <input inputMode="numeric" maxLength={6} type={showPins ? "text" : "password"} value={confirmPin} onChange={(e) => setConfirmPin(e.target.value)} required />
              </label>
              <button className="button button-red" type="submit" disabled={savingPin}>
                {savingPin ? "Updating PIN..." : "Update PIN"}
              </button>
            </form>
          </section>

          {/* Regenerate Recovery Code */}
          <section className="panel profile-wide-panel">
            <span className="eyebrow">OFFLINE RECOVERY</span>
            <h2>Generate new recovery code</h2>
            <p>Misplaced your 48-character recovery code? Enter your current PIN to create a new one. Your old recovery code stops working immediately.</p>
            {regenError ? <div className="form-error" role="alert">{regenError}</div> : null}
            {newRecoveryCode ? (
              <div className="recovery-box-wrap">
                <div className="recovery-code" aria-label="New recovery code">{newRecoveryCode}</div>
                <div className="qr-action-row">
                  <button
                    className="button button-green"
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(newRecoveryCode).catch(() => {});
                      setCopiedRecovery(true);
                    }}
                  >
                    {copiedRecovery ? "Copied ✓" : "Copy code"}
                  </button>
                  <button className="button button-cream" type="button" onClick={() => downloadRecoveryCode(newRecoveryCode)}>
                    Download .txt
                  </button>
                </div>
              </div>
            ) : null}
            <form onSubmit={regenerateRecovery} className="recovery-inline-form">
              <label className="form-field">Current PIN to confirm
                <input inputMode="numeric" maxLength={6} type="password" value={recoveryPin} onChange={(e) => setRecoveryPin(e.target.value)} required />
              </label>
              <button className="button button-cream" type="submit" disabled={regenBusy}>
                {regenBusy ? "Generating..." : "Create new recovery code"}
              </button>
            </form>
          </section>
        </div>
      </section>
    </main>
  );
}
