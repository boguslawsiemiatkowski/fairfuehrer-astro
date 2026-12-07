// src/stores/cookies.ts
// Współdzielony stan zgód na cookies między niezależnymi wyspami Astro/React
// (zastępuje React CookieContext z Next.js, zgodnie z oficjalnym wzorcem Nano Stores).

import { atom, map } from "nanostores";
import { actions } from "astro:actions";
import {
  defaultCookiePreferences,
  type CookiePreferences,
} from "@/types/cookies";

export type { CookiePreferences };

const STORAGE_KEY = "cookie-preferences";
const CONSENT_KEY = "cookie-consent-given";

export const $cookiePreferences = map<CookiePreferences>({
  ...defaultCookiePreferences,
});
export const $hasConsented = atom<boolean>(false);
export const $showBanner = atom<boolean>(false);
export const $openDetails = atom<boolean>(false);

let initialized = false;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function isValidCookiePreferences(obj: unknown): obj is CookiePreferences {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "necessary" in obj &&
    "functional" in obj &&
    "analytics" in obj &&
    typeof (obj as CookiePreferences).necessary === "boolean" &&
    typeof (obj as CookiePreferences).functional === "boolean" &&
    typeof (obj as CookiePreferences).analytics === "boolean"
  );
}

function safeGetLocalStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetLocalStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Tryb prywatny Safari — stan w pamięci i ciasteczko HTTP nadal działają.
  }
}

function safeRemoveLocalStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignorujemy w trybie prywatnym.
  }
}

/**
 * Aktualizuje Google Consent Mode v2 (`gtag('consent', 'update', ...)`).
 */
export function syncGtagConsent(
  prefs: CookiePreferences,
  emitManualEvent: boolean,
): void {
  if (typeof window === "undefined") return;

  window.dataLayer = window.dataLayer || [];
  if (emitManualEvent) {
    window.dataLayer.push({
      event: "consent_preferences_saved",
      consent_analytics: prefs.analytics,
      consent_functional: prefs.functional,
      consent_necessary: prefs.necessary,
      timestamp: new Date().toISOString(),
      integration: "astro_nanostores",
    });
  }

  const sendConsentToGtag = (p: CookiePreferences) => {
    const consentData = {
      analytics_storage: p.analytics ? "granted" : "denied",
      ad_storage: p.analytics ? "granted" : "denied",
      functionality_storage: p.functional ? "granted" : "denied",
      personalization_storage: p.functional ? "granted" : "denied",
    };

    window.gtag?.("consent", "update", consentData);

    if (emitManualEvent && p.analytics) {
      window.gtag?.("event", "manual_consent_granted", {
        event_category: "consent",
        event_label: "astro_manual_update",
        value: 1,
        timestamp: new Date().toISOString(),
      });
    }
  };

  const checkGtagAvailability = (
    attempt = 0,
    maxAttempts = 5,
    delay = 100,
  ) => {
    if (typeof window.gtag === "function") {
      sendConsentToGtag(prefs);
    } else if (attempt < maxAttempts) {
      setTimeout(() => {
        checkGtagAvailability(attempt + 1, maxAttempts, delay * 2);
      }, delay);
    }
  };

  checkGtagAvailability();
}

/**
 * Inicjalizuje stan zgód na podstawie `document.cookie` oraz `localStorage`.
 * Bezpieczne do wielokrotnego wywołania z różnych wysp React — wykonuje się raz.
 */
export function initCookieStore(): void {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  try {
    const cookieValue = document.cookie
      .split("; ")
      .find((row) => row.startsWith("cookie-preferences="))
      ?.split("=")
      .slice(1)
      .join("=");

    let parsedPreferences: CookiePreferences | null = null;

    if (cookieValue) {
      try {
        const parsed = JSON.parse(decodeURIComponent(cookieValue));
        if (isValidCookiePreferences(parsed)) {
          parsedPreferences = parsed;
        }
      } catch {
        // Ignorujemy uszkodzone ciasteczko
      }
    }

    if (!parsedPreferences) {
      const saved = safeGetLocalStorage(STORAGE_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (isValidCookiePreferences(parsed)) {
            parsedPreferences = parsed;
          } else {
            safeRemoveLocalStorage(STORAGE_KEY);
          }
        } catch {
          safeRemoveLocalStorage(STORAGE_KEY);
        }
      }
    }

    const consentGiven =
      document.cookie.includes("cookie-consent-given=true") ||
      safeGetLocalStorage(CONSENT_KEY) === "true";

    if (consentGiven && parsedPreferences) {
      $cookiePreferences.set({ ...parsedPreferences, necessary: true });
      $hasConsented.set(true);
      $showBanner.set(false);
      syncGtagConsent(parsedPreferences, false);
    } else {
      $showBanner.set(true);
    }
  } catch {
    $showBanner.set(true);
  }

  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key === STORAGE_KEY && e.newValue) {
      try {
        const parsed = JSON.parse(e.newValue);
        if (isValidCookiePreferences(parsed)) {
          $cookiePreferences.set({ ...parsed, necessary: true });
          syncGtagConsent(parsed, false);
        }
      } catch {
        // Ignorujemy
      }
    } else if (e.key === CONSENT_KEY) {
      $hasConsented.set(e.newValue === "true");
    }
  });
}

async function persistPreferences(next: CookiePreferences): Promise<void> {
  const normalized: CookiePreferences = {
    necessary: true,
    functional: Boolean(next.functional),
    analytics: Boolean(next.analytics),
  };

  $cookiePreferences.set(normalized);
  $hasConsented.set(true);

  safeSetLocalStorage(STORAGE_KEY, JSON.stringify(normalized));
  safeSetLocalStorage(CONSENT_KEY, "true");

  syncGtagConsent(normalized, true);

  try {
    await actions.cookies.save(normalized);
  } catch (error) {
    console.error("Failed to save cookie preferences via Astro Action:", error);
  }
}

export function updateCookiePreferences(
  partial: Partial<CookiePreferences>,
): void {
  const current = $cookiePreferences.get();
  void persistPreferences({ ...current, ...partial, necessary: true });
}

export function acceptAllCookies(): void {
  $showBanner.set(false);
  $openDetails.set(false);
  void persistPreferences({
    necessary: true,
    functional: true,
    analytics: true,
  });
}

export function rejectAllCookies(): void {
  $showBanner.set(false);
  $openDetails.set(false);
  void persistPreferences({
    necessary: true,
    functional: false,
    analytics: false,
  });
}

export function openCookieSettings(): void {
  $openDetails.set(true);
  $showBanner.set(true);
}

export function hideCookieBanner(): void {
  $showBanner.set(false);
  $openDetails.set(false);
}
