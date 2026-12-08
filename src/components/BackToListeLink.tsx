// src/components/BackToListeLink.tsx
// Strzałka powrotu w lewej kolumnie strony Audiopinu (/liste/[stadt]/[slug]).
// Przywraca ostatnio wybrane przez użytkownika filtry na /liste (miasto, kategoria, kraj, certyfikat).

import { useSyncExternalStore } from "react";
import { navigate } from "astro:transitions/client";
import { MoveLeft } from "lucide-react";

export const LAST_LISTE_URL_KEY = "fairfuehrer:lastListeUrl";

function subscribeToStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("focus", callback);
  window.addEventListener("pageshow", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("focus", callback);
    window.removeEventListener("pageshow", callback);
  };
}

/**
 * Waliduje zapisany w sessionStorage adres powrotny do widoku `/liste`,
 * dopuszczając wyłącznie `/liste` oraz `/liste?...` (z filtrami miasta, kategorii, kraju, certyfikatu).
 */
export function sanitizeSavedListeUrl(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "/liste";
  const trimmed = raw.trim();
  if (trimmed === "/liste" || trimmed.startsWith("/liste?")) {
    return trimmed;
  }
  return "/liste";
}

function getClientSnapshot(): string {
  try {
    return sanitizeSavedListeUrl(sessionStorage.getItem(LAST_LISTE_URL_KEY));
  } catch {
    return "/liste";
  }
}

function getServerSnapshot(): string {
  return "/liste";
}

interface BackToListeLinkProps {
  className?: string;
  labelClassName?: string;
}

export default function BackToListeLink({
  className,
  labelClassName,
}: BackToListeLinkProps) {
  const backHref = useSyncExternalStore(
    subscribeToStorage,
    getClientSnapshot,
    getServerSnapshot,
  );

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    try {
      const latestUrl = sanitizeSavedListeUrl(
        sessionStorage.getItem(LAST_LISTE_URL_KEY),
      );
      if (latestUrl !== backHref) {
        e.preventDefault();
        void navigate(latestUrl);
      }
    } catch {
      // Ignorujemy brak dostępu do sessionStorage
    }
  };

  return (
    <a href={backHref} onClick={handleClick} className={className}>
      <MoveLeft size={26} aria-hidden="true" />
      <span className={labelClassName}>Zurück zur Liste</span>
    </a>
  );
}
