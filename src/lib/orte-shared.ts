// src/lib/orte-shared.ts
// Reine Hilfsfunktionen rund um Orte — sicher für Server UND Browser.

export { mainImageUrl, galleryUrls, type PlaceImages } from "./media";

/**
 * Erzeugt aus einem Namen das URL-Segment. MUSS mit der Normalisierung
 * übereinstimmen, mit der die slugs in Directus gefüllt wurden.
 */
export function cityToSegment(value: string | null | undefined): string {
  return String(value ?? "")
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, "")
    .replace(/\u00a0/g, " ")
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[\u2018\u2019\u201a\u201b\u201c\u201d\u201e\u201f'"`´]/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, "-und-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Entfernung zweier Punkte in Metern (äquirektangulare Näherung). */
export function distanceInMeters(
  [lonA, latA]: [number, number],
  [lonB, latB]: [number, number],
): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (latB - latA) * rad;
  const dLon = (lonB - lonA) * rad * Math.cos(((latA + latB) / 2) * rad);
  return Math.round(R * Math.hypot(dLat, dLon));
}

/** „1,2 km" bzw. „450 m" — deutsche Schreibweise mit Komma. */
export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  const km = meters / 1000;
  return `${km.toFixed(1).replace(".", ",")} km`;
}

const DISCOVERY_MIN_M = 400;
const DISCOVERY_MAX_M = 12000;

type DiscoveryCandidate = {
  slug?: string;
  Stadt?: string;
  location: { coordinates: [number, number] };
};

/**
 * Wählt zu einem Ort deterministisch eine „Entdeckung in der Nähe"
 * im Ring von 400 m bis 12 km.
 */
export function pickDiscovery<T extends DiscoveryCandidate>(
  current: {
    slug?: string;
    Stadt?: string;
    location: { coordinates: [number, number] };
  },
  all: T[],
): { place: T; meters: number } | null {
  const origin = current.location.coordinates;

  const inRing: { place: T; meters: number }[] = [];
  for (const place of all) {
    if (!place.slug || place.slug === current.slug) continue;
    const meters = distanceInMeters(origin, place.location.coordinates);
    if (meters < DISCOVERY_MIN_M || meters > DISCOVERY_MAX_M) continue;
    inRing.push({ place, meters });
  }
  if (inRing.length === 0) return null;

  const pool = [...inRing].sort((a, b) => {
    const aOther = a.place.Stadt !== current.Stadt ? 0 : 1;
    const bOther = b.place.Stadt !== current.Stadt ? 0 : 1;
    if (aOther !== bOther) return aOther - bOther;
    return (a.place.slug ?? "").localeCompare(b.place.slug ?? "");
  });

  const seed = [...(current.slug ?? "")].reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0,
  );
  const start = seed % pool.length;

  const tries = Math.min(pool.length, 4);
  for (let step = 0; step < tries; step++) {
    const candidate = pool[(start + step) % pool.length];
    if (!pointsBackTo(candidate.place, current, all)) return candidate;
  }

  return pool[start];
}

function pointsBackTo(
  candidate: DiscoveryCandidate,
  origin: { slug?: string },
  all: DiscoveryCandidate[],
): boolean {
  const from = candidate.location.coordinates;
  const ring: DiscoveryCandidate[] = [];
  for (const place of all) {
    if (!place.slug || place.slug === candidate.slug) continue;
    const meters = distanceInMeters(from, place.location.coordinates);
    if (meters < DISCOVERY_MIN_M || meters > DISCOVERY_MAX_M) continue;
    ring.push(place);
  }
  if (ring.length === 0) return false;

  ring.sort((a, b) => {
    const aOther = a.Stadt !== candidate.Stadt ? 0 : 1;
    const bOther = b.Stadt !== candidate.Stadt ? 0 : 1;
    if (aOther !== bOther) return aOther - bOther;
    return (a.slug ?? "").localeCompare(b.slug ?? "");
  });

  const seed = [...(candidate.slug ?? "")].reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0,
  );
  return ring[seed % ring.length].slug === origin.slug;
}

/**
 * Räumt HTML auf, das aus Word, Teams oder einem anderen WYSIWYG-Editor
 * eingefügt wurde. Strikte Whitelist an Tags, keine gefährlichen Attribute/URLs.
 */
export function sanitizeWordHtml(html: string): string {
  return html
    .replace(/<!--\[if[\s\S]*?<!\[endif\]-->/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(
      /<(?!\/?(?:p|br|strong|b|em|i|a|ul|ol|li)(?:\s|\/?>))[^>]+>/gi,
      "",
    )
    .replace(/<(p|br|strong|b|em|i|ul|ol|li)\b[^>]*>/gi, "<$1>")
    .replace(/<a\b[^>]*>/gi, (match) => {
      const hrefMatch = match.match(
        /\bhref\s*=\s*["']((?:https?:|mailto:|tel:)[^"']+)["']/i,
      );
      if (!hrefMatch) return "<a>";
      const safeHref = hrefMatch[1].replace(/"/g, "&quot;");
      return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">`;
    })
    .replace(/&nbsp;(\s*&nbsp;)+/gi, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/<(p|li|a)>\s*<\/\1>/gi, "")
    .replace(/(<br\s*\/?>\s*){3,}/gi, "<br><br>")
    .replace(/^\s*(<br\s*\/?>\s*)+/gi, "")
    .trim();
}

/**
 * Prüft und normalisiert externe URLs (z. B. `Link_URL`).
 * Erlaubt ausschließlich `http://` und `https://`.
 */
export function sanitizeExternalUrl(
  raw: string | null | undefined,
): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return undefined;
    }
    return candidate;
  } catch {
    return undefined;
  }
}

export function htmlToPlainText(html: string | undefined): string {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|li|ul|ol|div)>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&auml;/g, "ä")
    .replace(/&ouml;/g, "ö")
    .replace(/&uuml;/g, "ü")
    .replace(/&Auml;/g, "Ä")
    .replace(/&Ouml;/g, "Ö")
    .replace(/&Uuml;/g, "Ü")
    .replace(/&szlig;/g, "ß")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—")
    .replace(/&bdquo;/gi, "„")
    .replace(/&ldquo;|&rdquo;/gi, "“")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/\s+/g, " ")
    .trim();
}

/** Kürzt Text an einer Wortgrenze, ohne mitten im Wort abzubrechen. */
export function truncateAtWord(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Vergleichsform für die Suche: Umlaute vereinfacht, Kleinschreibung. */
export function normalizeForSearch(input: string): string {
  return input
    .toLowerCase()
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ß/g, "ss")
    .trim();
}
