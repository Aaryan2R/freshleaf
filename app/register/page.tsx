"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { Navbar } from "../../components/Navbar";
import { downloadRecoveryCode } from "../../lib/download-recovery-code";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [invite, setInvite] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!/^\d{4,6}$/.test(pin)) {
      setError("Choose a PIN with 4 to 6 digits.");
      return;
    }
    if (pin !== confirmPin) {
      setError("The PIN entries do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/shop", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "register", name, email, phone, pin, invite })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to register your shop.");
      if (typeof data.recoveryCode !== "string") throw new Error("Account created, but the recovery code could not be displayed. Sign in and contact support before signing out.");
      setRecoveryCode(data.recoveryCode);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to register right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <Navbar variant="auth" />
      <main className="auth-shell">
      <aside className="auth-side">
        <Link className="brand" href="/">Fresh<span>Leaf</span></Link>
        <div className="auth-copy">
          <span className="eyebrow">LET YOUR PRODUCE SPEAK</span>
          <h1>Bring your shop into the scan.</h1>
          <p>Register to share helpful produce details with the people who shop with you.</p>
        </div>
        <span className="auth-side-note">Sign in with your email and PIN. Phone is optional.</span>
        <span className="auth-deco" aria-hidden="true">✿</span>
      </aside>
      <section className="auth-main">
        <div className="auth-card">
          <Link className="back-link" href="/">← Back to FreshLeaf</Link>
          <span className="eyebrow">SHOPKEEPER REGISTRATION</span>
          <h1>Create your account</h1>
          {recoveryCode ? (
            <>
              <p>Save this recovery code somewhere private. It is shown only once and is required if you forget your PIN.</p>
              <div className="recovery-code" aria-label="Your recovery code">{recoveryCode}</div>
              {copied ? <div className="form-success" role="status">Recovery code copied.</div> : null}
              <button
                className="button button-green auth-submit"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(recoveryCode);
                    setCopied(true);
                  } catch {
                    setError("Copy was unavailable. Select the code above and copy it manually.");
                  }
                }}
                type="button"
              >
                Copy recovery code
              </button>
              <button
                className="button button-cream auth-submit"
                onClick={() => downloadRecoveryCode(recoveryCode)}
                type="button"
              >
                Download recovery code (.txt)
              </button>
              {error ? <div className="form-error" role="alert">{error}</div> : null}
              <button className="button button-green auth-submit" onClick={() => window.location.assign("/dashboard/store")} type="button">
                I saved it — continue
              </button>
            </>
          ) : (
            <>
          <p>Choose an email and PIN. No verification email is sent. Phone is optional.</p>
          {error ? <div className="form-error" role="alert">{error}</div> : null}
          <form onSubmit={submit}>
            <label className="form-field">Shop name
              <input autoComplete="organization" value={name} onChange={(event) => setName(event.target.value)} required />
            </label>
            <label className="form-field">Email address
              <input autoComplete="email" inputMode="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
            </label>
            <label className="form-field">Phone number (optional)
              <input autoComplete="tel" inputMode="tel" type="tel" placeholder="+91 98765 43210" value={phone} onChange={(event) => setPhone(event.target.value)} />
            </label>
            <label className="form-field">Create a 4–6 digit PIN
              <div className="pin-input-wrap">
                <input autoComplete="new-password" inputMode="numeric" maxLength={6} type={showPin ? "text" : "password"} value={pin} onChange={(event) => setPin(event.target.value)} required />
                <button className="pin-toggle" type="button" onClick={() => setShowPin((prev) => !prev)}>{showPin ? "Hide" : "Show"}</button>
              </div>
              <span className="field-hint">Numbers only, 4 to 6 digits.</span>
            </label>
            <label className="form-field">Confirm PIN
              <input autoComplete="new-password" inputMode="numeric" maxLength={6} type={showPin ? "text" : "password"} value={confirmPin} onChange={(event) => setConfirmPin(event.target.value)} required />
            </label>
            <label className="form-field">Shop invite code <span className="muted">(optional)</span>
              <input autoComplete="off" value={invite} onChange={(event) => setInvite(event.target.value)} />
            </label>
            <button className="button button-red auth-submit" disabled={busy} type="submit">
              {busy ? "Creating account..." : "Create account"}
            </button>
          </form>
          <p className="auth-switch">Already registered? <Link href="/login">Sign in</Link></p>
            </>
          )}
        </div>
      </section>
    </main>
    </div>
  );
}
