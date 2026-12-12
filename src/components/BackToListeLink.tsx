// src/components/BackToListeLink.tsx
// Strzałka powrotu w lewej kolumnie strony Audiopinu (/liste/[stadt]/[slug]).
// Przywraca ostatnio wybrane przez użytkownika filtry na /liste (miasto, kategoria, kraj, certyfikat).

import { useEffect, useState } from "react";
import { navigate } from "astro:transitions/client";
import { MoveLeft } from "lucide-react";

export const LAST_LISTE_URL_KEY = "fairfuehrer:lastListeUrl";

/** Adres powrotny używany przez serwer i przez PIERWSZY render klienta. */
const DEFAULT_LISTE_URL = "/liste";

/**
 * Waliduje zapisany w sessionStorage adres powrotny do widoku `/liste`,
 * dopuszczając wyłącznie `/liste` oraz `/liste?...` (z filtrami miasta, kategorii, kraju, certyfikatu).
 */
export function sanitizeSavedListeUrl(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return DEFAULT_LISTE_URL;
  const trimmed = raw.trim();
  if (trimmed === DEFAULT_LISTE_URL || trimmed.startsWith("/liste?")) {
    return trimmed;
  }
  return DEFAULT_LISTE_URL;
}

function readSavedListeUrl(): string {
  try {
    return sanitizeSavedListeUrl(sessionStorage.getItem(LAST_LISTE_URL_KEY));
  } catch {
    return DEFAULT_LISTE_URL;
  }
}

interface BackToListeLinkProps {
  className?: string;
  labelClassName?: string;
}

export default function BackToListeLink({
  className,
  labelClassName,
}: BackToListeLinkProps) {
  // ⚠ Adres z sessionStorage czytamy DOPIERO po hydracji. Odczyt w trakcie
  // pierwszego renderu dawał inny `href` niż HTML z serwera (tam zawsze
  // `/liste`), co React zgłaszał jako błąd #418 i porzucał cały serwerowy
  // HTML strony, renderując ją od nowa po stronie klienta.
  const [backHref, setBackHref] = useState(DEFAULT_LISTE_URL);

  useEffect(() => {
    const sync = () => setBackHref(readSavedListeUrl());
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, []);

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
    // Zabezpieczenie na wypadek kliknięcia, zanim efekt ustawi `backHref`:
    // czytamy najświeższy adres i w razie różnicy nawigujemy do niego.
    const latestUrl = readSavedListeUrl();
    if (latestUrl !== backHref) {
      e.preventDefault();
      void navigate(latestUrl);
    }
  };

  return (
    <a href={backHref} onClick={handleClick} className={className}>
      <MoveLeft size={26} aria-hidden="true" />
      <span className={labelClassName}>Zurück zur Liste</span>
    </a>
  );
}
