// src/components/AppPromoModal.tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FocusTrap } from "focus-trap-react";
import { X } from "lucide-react";
import { useStore } from "@nanostores/react";
import { $showBanner, initCookieStore } from "@/stores/cookies";
import styles from "./AppPromoModal.module.css";

const APP_STORE_URL = "https://apple.co/46r4XcG";
const GOOGLE_PLAY_URL =
  "https://play.google.com/store/apps/details?id=com.fairfuehrer.app";

const CONTENT = {
  title: "Fairführer als App",
  body: "Nimm den Fairführer mit: Audioguides zu allen Orten, Karten für unterwegs und mit Fairführer+ Zugang zu allen PINs und exklusiven Funktionen.",
  cta_headline: "Jetzt kostenlos laden:",
  app_store_label: "Fairführer im App Store öffnen",
  google_play_label: "Fairführer bei Google Play öffnen",
  close_label: "Hinweis schließen",
};

const MOBILE_QUERY = "(max-width: 1024px)";
const DISMISS_KEY = "app-promo-dismissed-at";
const COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const SHOW_DELAY_MS = 3000;
const CLOSE_ANIMATION_MS = 250;

function wasRecentlyDismissed(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const dismissedAt = Number(raw);
    if (!Number.isFinite(dismissedAt)) return false;
    return Date.now() - dismissedAt < COOLDOWN_MS;
  } catch {
    return false;
  }
}

function rememberDismissal(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    // Kein Speicher verfügbar
  }
}

export default function AppPromoModal() {
  const showBanner = useStore($showBanner);
  const [mounted, setMounted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    initCookieStore();
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || isOpen || showBanner) return;
    if (wasRecentlyDismissed()) return;
    if (!window.matchMedia(MOBILE_QUERY).matches) return;

    const timeoutId = setTimeout(() => setIsOpen(true), SHOW_DELAY_MS);
    return () => clearTimeout(timeoutId);
  }, [mounted, isOpen, showBanner]);

  useEffect(() => {
    if (!isOpen) {
      setIsVisible(false);
      return;
    }
    const frameId = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(frameId);
  }, [isOpen]);

  useEffect(() => {
    const mediaQuery = window.matchMedia(MOBILE_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setIsOpen(false);
    };
    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const scrollbarWidth =
      window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    document.body.style.paddingRight = `${scrollbarWidth}px`;

    return () => {
      document.body.style.overflow = "";
      document.body.style.paddingRight = "";
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    };
  }, []);

  const handleClose = useCallback(() => {
    rememberDismissal();
    setIsVisible(false);
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = setTimeout(
      () => setIsOpen(false),
      CLOSE_ANIMATION_MS,
    );
  }, []);

  const handleBackdropClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.target === event.currentTarget) handleClose();
    },
    [handleClose],
  );

  if (!mounted || !isOpen) return null;

  return createPortal(
    <div
      className={`${styles.backdrop} ${isVisible ? styles.visible : ""}`}
      onClick={handleBackdropClick}
      role="presentation"
    >
      <FocusTrap
        active={isOpen}
        focusTrapOptions={{
          initialFocus: `button.${styles.closeButton}`,
          allowOutsideClick: true,
          escapeDeactivates: (event) => {
            handleClose();
            event.preventDefault();
            return false;
          },
          returnFocusOnDeactivate: true,
        }}
      >
        <div
          className={`${styles.modal} ${isVisible ? styles.visible : ""}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-promo-title"
          aria-describedby="app-promo-body"
        >
          <button
            type="button"
            className={styles.closeButton}
            onClick={handleClose}
            aria-label={CONTENT.close_label}
          >
            <X size={20} strokeWidth={2.5} aria-hidden="true" />
          </button>

          <h2 id="app-promo-title" className={styles.title}>
            {CONTENT.title}
          </h2>
          <p id="app-promo-body" className={styles.body}>
            {CONTENT.body}
          </p>
          <p className={styles.cta}>{CONTENT.cta_headline}</p>

          <div className={styles.badges}>
            <a
              href={APP_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.badge}
              aria-label={CONTENT.app_store_label}
              onClick={handleClose}
            >
              <img
                src="/app-store-badge.svg"
                alt="App Store"
                className={styles.badgeImg}
              />
            </a>
            <a
              href={GOOGLE_PLAY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.badge}
              aria-label={CONTENT.google_play_label}
              onClick={handleClose}
            >
              <img
                src="/android-store-badge.svg"
                alt="Google Play"
                className={styles.badgeImg}
              />
            </a>
          </div>
        </div>
      </FocusTrap>
    </div>,
    document.body,
  );
}
