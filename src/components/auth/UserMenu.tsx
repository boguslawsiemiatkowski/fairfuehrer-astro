// src/components/auth/UserMenu.tsx
import { useState, useRef, useEffect } from "react";
import { useStore } from "@nanostores/react";
import { Sparkles } from "lucide-react";
import {
  $authLoading,
  $authUser,
  $isAuthenticated,
  $isPro,
  initAuthStore,
  logoutUser,
} from "@/stores/auth";

export default function UserMenu() {
  const user = useStore($authUser);
  const isLoading = useStore($authLoading);
  const isAuthenticated = useStore($isAuthenticated);
  const isPro = useStore($isPro);
  const [hydrated, setHydrated] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHydrated(true);
    void initAuthStore();
  }, []);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (!hydrated || isLoading) {
    return <span className="ff-um-skeleton" aria-hidden="true" />;
  }

  if (!isAuthenticated || !user) {
    return (
      <a href="/login" className="ff-um-login-link">
        Anmelden
      </a>
    );
  }

  const displayName =
    (user.profile?.role === "partner"
      ? user.partnerProfile?.company_name
      : null) ||
    user.profile?.username ||
    [user.profile?.first_name, user.profile?.last_name]
      .filter(Boolean)
      .join(" ") ||
    user.email?.split("@")[0] ||
    "Konto";

  const isPartner = user.profile?.role === "partner";
  const base = isPartner ? "/konto/partner" : "/konto/reisender";

  return (
    <div className="ff-um-wrapper" ref={menuRef}>
      <button
        type="button"
        className="ff-um-trigger"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <span className="ff-um-avatar">
          {displayName.charAt(0).toUpperCase()}
        </span>
        <span className="ff-um-chevron">{isOpen ? "▲" : "▼"}</span>
      </button>

      {isOpen && (
        <div className="ff-um-dropdown">
          <div className="ff-um-header">
            <span className="ff-um-name">{displayName}</span>
            <span className={isPro ? "ff-um-badge-pro" : "ff-um-badge-basis"}>
              <Sparkles size={12} aria-hidden="true" />
              {isPartner
                ? isPro
                  ? "Partner-Pin Aktiv (Pro)"
                  : "Basis-Konto"
                : isPro
                  ? "Fairführer+ (Pro)"
                  : "Basis-Konto"}
            </span>
          </div>
          <div className="ff-um-divider" />

          {isPartner ? (
            <>
              <a
                href="/konto/partner/audiopin"
                className="ff-um-item ff-um-item-highlight"
                onClick={() => setIsOpen(false)}
              >
                <span>{isPro ? "Studio+" : "Studio"}</span>
              </a>
              <a
                href={`${base}/profil`}
                className="ff-um-item"
                onClick={() => setIsOpen(false)}
              >
                Profil
              </a>
              <a
                href="/konto/partner/premium"
                className="ff-um-item"
                onClick={() => setIsOpen(false)}
              >
                {isPro ? "Partner-Pin Abo" : "Upgrade"}
              </a>
              <a
                href={`${base}/einstellungen`}
                className="ff-um-item"
                onClick={() => setIsOpen(false)}
              >
                Einstellungen
              </a>
              <a
                href="/konto/partner/hilfe"
                className="ff-um-item"
                onClick={() => setIsOpen(false)}
              >
                Hilfe
              </a>
            </>
          ) : (
            <>
              <a
                href={`${base}/profil`}
                className="ff-um-item"
                onClick={() => setIsOpen(false)}
              >
                Profil
              </a>
              <a
                href={`${base}/einstellungen`}
                className="ff-um-item"
                onClick={() => setIsOpen(false)}
              >
                Einstellungen
              </a>
              <a
                href="/konto/reisender/redaktion"
                className="ff-um-item"
                onClick={() => setIsOpen(false)}
              >
                PIN erstellen
              </a>
              <a
                href="/konto/reisender/premium"
                className="ff-um-item"
                onClick={() => setIsOpen(false)}
              >
                Fairführer+
              </a>
              <a
                href="/konto/reisender/hilfe"
                className="ff-um-item"
                onClick={() => setIsOpen(false)}
              >
                Hilfe
              </a>
            </>
          )}
          <div className="ff-um-divider" />
          <button
            type="button"
            className="ff-um-item ff-um-logout"
            onClick={() => {
              setIsOpen(false);
              logoutUser("/");
            }}
          >
            Abmelden
          </button>
        </div>
      )}
    </div>
  );
}
