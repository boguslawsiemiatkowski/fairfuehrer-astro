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

interface ZarazConsentAPI {
  APIReady?: boolean;
  modal?: boolean;
  purposes?: Record<string, { name?: string; description?: string }>;
  set?: (purposes: Record<string, boolean>) => void;
  setAll?: (status: boolean) => void;
  sendQueuedEvents?: () => void;
}

declare global {
  interface Window {
    zaraz?: {
      consent?: ZarazConsentAPI;
      spaPageview?: () => void;
      track?: (
        eventName: string,
        properties?: Record<string, unknown>,
      ) => void;
    };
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

let pendingZarazSync: { prefs: CookiePreferences; flushQueued: boolean } | null =
  null;
let zarazReadyListenerAttached = false;

function applyZarazConsent(
  prefs: CookiePreferences,
  flushQueued: boolean,
): void {
  const consent = window.zaraz?.consent;
  if (!consent?.APIReady) return;

  try {
    const purposes = consent.purposes;
    if (purposes && Object.keys(purposes).length > 0 && consent.set) {
      const mapping: Record<string, boolean> = {};
      for (const [purposeId, meta] of Object.entries(purposes)) {
        const label = `${purposeId} ${meta?.name ?? ""}`.toLowerCase();
        if (
          label.includes("funktional") ||
          label.includes("functional") ||
          label.includes("mux") ||
          label.includes("video")
        ) {
          mapping[purposeId] = prefs.functional;
        } else {
          mapping[purposeId] = prefs.analytics;
        }
      }
      consent.set(mapping);
    } else {
      consent.setAll?.(prefs.analytics);
    }

    if (flushQueued && (prefs.analytics || prefs.functional)) {
      consent.sendQueuedEvents?.();
    }
  } catch {
    // Zaraz niedostępny (np. local dev lub adblocker)
  }
}

/**
 * Synchronizuje stan zgód z Cloudflare Zaraz Consent API (edge GA4).
 */
export function syncZarazConsent(
  prefs: CookiePreferences,
  flushQueued: boolean,
): void {
  if (typeof window === "undefined") return;

  if (window.zaraz?.consent?.APIReady) {
    applyZarazConsent(prefs, flushQueued);
    return;
  }

  pendingZarazSync = { prefs, flushQueued };
  if (!zarazReadyListenerAttached) {
    zarazReadyListenerAttached = true;
    document.addEventListener("zarazConsentAPIReady", () => {
      if (pendingZarazSync) {
        const { prefs: latest, flushQueued: flush } = pendingZarazSync;
        pendingZarazSync = null;
        applyZarazConsent(latest, flush);
      }
    });
  }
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
      syncZarazConsent(parsedPreferences, false);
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
          syncZarazConsent(parsed, false);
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

  syncZarazConsent(normalized, true);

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
