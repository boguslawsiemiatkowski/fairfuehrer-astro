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
import styles from "./UserMenu.module.css";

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
    return <span className={styles.skeleton} aria-hidden="true" />;
  }

  if (!isAuthenticated || !user) {
    return (
      <a href="/login" className={styles.loginLink}>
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
    <div className={styles.wrapper} ref={menuRef}>
      <button
        type="button"
        className={styles.trigger}
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        <span className={styles.avatarFallback}>
          {displayName.charAt(0).toUpperCase()}
        </span>
        <span className={styles.chevron}>{isOpen ? "▲" : "▼"}</span>
      </button>

      {isOpen && (
        <div className={styles.dropdown}>
          <div className={styles.userHeader}>
            <span className={styles.userName}>{displayName}</span>
            <span
              className={
                isPro ? styles.userBadgePremium : styles.userBadgeStandard
              }
            >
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
          <div className={styles.divider} />

          {isPartner ? (
            <>
              <a
                href="/konto/partner/audiopin"
                className={`${styles.item} ${styles.itemHighlight}`}
                onClick={() => setIsOpen(false)}
              >
                <span>{isPro ? "Studio+" : "Studio"}</span>
              </a>
              <a
                href={`${base}/profil`}
                className={styles.item}
                onClick={() => setIsOpen(false)}
              >
                Profil
              </a>
              <a
                href="/konto/partner/premium"
                className={styles.item}
                onClick={() => setIsOpen(false)}
              >
                {isPro ? "Partner-Pin Abo" : "Upgrade"}
              </a>
              <a
                href={`${base}/einstellungen`}
                className={styles.item}
                onClick={() => setIsOpen(false)}
              >
                Einstellungen
              </a>
              <a
                href="/konto/partner/hilfe"
                className={styles.item}
                onClick={() => setIsOpen(false)}
              >
                Hilfe
              </a>
            </>
          ) : (
            <>
              <a
                href={`${base}/profil`}
                className={styles.item}
                onClick={() => setIsOpen(false)}
              >
                Profil
              </a>
              <a
                href={`${base}/einstellungen`}
                className={styles.item}
                onClick={() => setIsOpen(false)}
              >
                Einstellungen
              </a>
              <a
                href="/konto/reisender/redaktion"
                className={styles.item}
                onClick={() => setIsOpen(false)}
              >
                PIN erstellen
              </a>
              <a
                href="/konto/reisender/premium"
                className={styles.item}
                onClick={() => setIsOpen(false)}
              >
                Fairführer+
              </a>
              <a
                href="/konto/reisender/hilfe"
                className={styles.item}
                onClick={() => setIsOpen(false)}
              >
                Hilfe
              </a>
            </>
          )}
          <div className={styles.divider} />
          <button
            type="button"
            className={`${styles.item} ${styles.logout}`}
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
