"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type NavbarProps = {
  variant?: "public" | "auth" | "dashboard" | "customer";
  shopName?: string;
  onSignOut?: () => void | Promise<void>;
  rightSlot?: ReactNode;
};

export function Navbar({ variant = "public", shopName, onSignOut, rightSlot }: NavbarProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionShop, setSessionShop] = useState<string>(shopName || "");

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (shopName) {
      setSessionShop(shopName);
      return;
    }
    if (variant !== "public") return;
    let active = true;
    fetch("/api/shop", { cache: "no-store" })
      .then(async (res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.shop?.name) setSessionShop(String(data.shop.name));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [shopName, variant]);

  const activeShop = shopName || sessionShop;

  async function handleSignOut() {
    if (onSignOut) {
      await onSignOut();
      return;
    }
    await fetch("/api/shop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" })
    });
    setSessionShop("");
    window.location.assign("/");
  }

  return (
    <header className="site-header">
      <div className="site-nav">
        <div className="nav-left">
          <Link className="brand" href="/">Fresh<span>Leaf</span></Link>
          <Link className={`nav-pill${pathname === "/" ? " is-active" : ""}`} href="/">
            <span aria-hidden="true">⌂</span> Home
          </Link>
        </div>

        {variant === "customer" ? (
          <div className="nav-customer-right">
            {rightSlot}
          </div>
        ) : (
          <>
            <nav className={`nav-links${menuOpen ? " is-open" : ""}`} aria-label="Main navigation">
              {variant === "dashboard" || (variant === "public" && activeShop) ? (
                <>
                  {variant === "public" ? (
                    <>
                      <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
                      <a href="#for-shops" onClick={() => setMenuOpen(false)}>For shops</a>
                    </>
                  ) : null}
                  <Link
                    className={`nav-item${pathname === "/dashboard" ? " is-active" : ""}`}
                    href="/dashboard"
                  >
                    Dashboard
                  </Link>
                  <Link
                    className={`nav-item${pathname === "/dashboard/store" ? " is-active" : ""}`}
                    href="/dashboard/store"
                  >
                    My store
                  </Link>
                  <span className="nav-shop-badge" title={activeShop}>{activeShop}</span>
                  <button className="logout-button" type="button" onClick={handleSignOut}>Sign out</button>
                </>
              ) : variant === "auth" ? (
                <>
                  <Link
                    className={`nav-item${pathname === "/login" ? " is-active" : ""}`}
                    href="/login"
                  >
                    Sign in
                  </Link>
                  <Link
                    className={`button button-green nav-cta${pathname === "/register" ? " is-active-cta" : ""}`}
                    href="/register"
                  >
                    Register your shop
                  </Link>
                </>
              ) : (
                <>
                  <a href="#how-it-works" onClick={() => setMenuOpen(false)}>How it works</a>
                  <a href="#for-shops" onClick={() => setMenuOpen(false)}>For shops</a>
                  <Link className="nav-item nav-login" href="/login">Sign in</Link>
                  <Link className="button button-green nav-cta" href="/register">Register your shop</Link>
                </>
              )}
            </nav>

            <button
              type="button"
              className="nav-mobile-toggle"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? "✕" : "☰"}
            </button>
          </>
        )}
      </div>
    </header>
  );
}
