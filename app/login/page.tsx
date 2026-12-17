"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Navbar } from "../../components/Navbar";
import { downloadRecoveryCode } from "../../lib/download-recovery-code";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [shownRecoveryCode, setShownRecoveryCode] = useState("");
  const [recoveryCodeGoesToStore, setRecoveryCodeGoesToStore] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/shop", { cache: "no-store" })
      .then((res) => {
        if (res.ok) window.location.replace("/dashboard/store");
      })
      .catch(() => {});
  }, []);

  async function submitPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", identifier: email, pin })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to sign in.");
      if (data.recoveryCode) {
        setShownRecoveryCode(data.recoveryCode);
        setRecoveryCodeGoesToStore(true);
      } else {
        window.location.assign("/dashboard/store");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in right now.");
    } finally {
      setBusy(false);
    }
  }

  async function resetPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_pin_with_recovery",
          identifier: recoveryEmail,
          recoveryCode: recoveryInput,
          pin: newPin,
          confirmPin
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to reset your PIN.");
      setShownRecoveryCode(data.recoveryCode);
      setRecoveryCodeGoesToStore(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to reset your PIN.");
    } finally {
      setBusy(false);
    }
  }

  function showRecovery() {
    setRecoveryEmail(email);
    setRecovering(true);
    setError("");
  }

  if (shownRecoveryCode) {
    return (
      <div className="auth-page">
        <Navbar variant="auth" />
        <main className="auth-shell">
        <aside className="auth-side">
          <Link className="brand" href="/">Fresh<span>Leaf</span></Link>
          <div className="auth-copy">
            <span className="eyebrow">SAVE THIS CODE</span>
            <h1>Keep your account recoverable.</h1>
            <p>This private code is needed to reset your PIN if you forget it.</p>
          </div>
          <span className="auth-side-note">The code is stored securely and cannot be viewed again.</span>
          <span className="auth-deco" aria-hidden="true">✿</span>
        </aside>
        <section className="auth-main">
          <div className="auth-card">
            <span className="eyebrow">ACCOUNT RECOVERY</span>
            <h1>Save your recovery code</h1>
            <p>Copy it or write it down somewhere private. A reset replaces your previous code.</p>
            <div className="recovery-code" aria-label="Your recovery code">{shownRecoveryCode}</div>
            <button
              className="button button-green auth-submit"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shownRecoveryCode);
                  setCopied(true);
                  setError("");
                } catch {
                  setError("Copy was unavailable. Select the code above and copy it manually.");
                }
              }}
              type="button"
            >
              {copied ? "Copied" : "Copy recovery code"}
            </button>
            <button
              className="button button-cream auth-submit"
              onClick={() => downloadRecoveryCode(shownRecoveryCode)}
              type="button"
            >
              Download recovery code (.txt)
            </button>
            {error ? <div className="form-error" role="alert">{error}</div> : null}
            <button
              className="button button-green auth-submit"
              onClick={() => window.location.assign(recoveryCodeGoesToStore ? "/dashboard/store" : "/login")}
              type="button"
            >
              I saved it — continue
            </button>
          </div>
        </section>
      </main>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <Navbar variant="auth" />
      <main className="auth-shell">
      <aside className="auth-side">
        <Link className="brand" href="/">Fresh<span>Leaf</span></Link>
        <div className="auth-copy">
          <span className="eyebrow">WELCOME BACK</span>
          <h1>Your shop, a little easier.</h1>
          <p>Sign in to keep your produce information fresh and your QR tags up to date.</p>
        </div>
        <span className="auth-side-note">Sign in with your email and PIN.</span>
        <span className="auth-deco" aria-hidden="true">✿</span>
      </aside>
      <section className="auth-main">
        <div className="auth-card">
          <Link className="back-link" href="/">← Back to FreshLeaf</Link>
          <span className="eyebrow">SHOPKEEPER ACCESS</span>
          <h1>{recovering ? "Reset your PIN" : "Sign in"}</h1>
          <p>{recovering
            ? "Enter your email, saved recovery code, and new PIN. No email or SMS is sent."
            : "Enter the email address on your account and your PIN."}</p>
          {error ? <div className="form-error" role="alert">{error}</div> : null}

          {recovering ? (
            <form onSubmit={resetPin}>
              <label className="form-field">Email address
                <input autoComplete="email" inputMode="email" type="email" value={recoveryEmail} onChange={(event) => setRecoveryEmail(event.target.value)} required />
              </label>
              <label className="form-field">48-character recovery code
                <input autoComplete="off" maxLength={48} value={recoveryInput} onChange={(event) => setRecoveryInput(event.target.value.toUpperCase())} required />
              </label>
              <label className="form-field">New 4–6 digit PIN
                <input autoComplete="new-password" inputMode="numeric" maxLength={6} type="password" value={newPin} onChange={(event) => setNewPin(event.target.value)} required />
              </label>
              <label className="form-field">Confirm new PIN
                <input autoComplete="new-password" inputMode="numeric" maxLength={6} type="password" value={confirmPin} onChange={(event) => setConfirmPin(event.target.value)} required />
              </label>
              <button className="button button-green auth-submit" disabled={busy} type="submit">
                {busy ? "Resetting PIN..." : "Reset PIN"}
              </button>
              <button className="text-link" onClick={() => { setRecovering(false); setError(""); }} type="button">Back to sign in</button>
            </form>
          ) : (
            <form onSubmit={submitPin}>
              <label className="form-field">Email address
                <input autoComplete="username" inputMode="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              </label>
              <label className="form-field">Shop PIN
                <div className="pin-input-wrap">
                  <input autoComplete="current-password" inputMode="numeric" maxLength={6} type={showPin ? "text" : "password"} value={pin} onChange={(event) => setPin(event.target.value)} required />
                  <button className="pin-toggle" type="button" onClick={() => setShowPin((prev) => !prev)}>{showPin ? "Hide" : "Show"}</button>
                </div>
              </label>
              <button className="button button-green auth-submit" disabled={busy} type="submit">
                {busy ? "Signing in..." : "Sign in to your shop"}
              </button>
              <button className="text-link" onClick={showRecovery} type="button">Forgot PIN?</button>
            </form>
          )}
          <p className="auth-switch">New to FreshLeaf? <Link href="/register">Register your shop</Link></p>
        </div>
      </section>
    </main>
    </div>
  );
}
