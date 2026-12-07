// src/lib/media.ts
// Centralny, jedyny punkt budowania adresów URL dla mediów (obrazy i audio).
//
// Izolacja pod planowaną migrację z Supabase Storage na Cloudflare R2:
// wszystkie starsze zasoby (`Hauptbild`, `Galerie_Bilder`, `Audio_Datei`) przechodzą
// przez `legacyStoragePublicUrl()` / `legacyImageUrl()`. Po przeniesieniu bucketu
// `media-files` na Cloudflare R2 (np. https://media.fairfuehrer.guide) wystarczy
// zmienić konfigurację wyłącznie w tym jednym pliku.

import {
  PUBLIC_DIRECTUS_URL,
  PUBLIC_SUPABASE_URL,
} from "astro:env/client";

const OBJECT_PUBLIC_SEGMENT = "/storage/v1/object/public/";
const RENDER_PUBLIC_SEGMENT = "/storage/v1/render/image/public/";

function trimSlashes(url: string | undefined): string {
  return (url ?? "").replace(/\/+$/, "");
}

function getPublicDirectusUrl(): string {
  return trimSlashes(
    PUBLIC_DIRECTUS_URL ||
      (typeof process !== "undefined" ? process.env.PUBLIC_DIRECTUS_URL : undefined),
  );
}

function getLegacyStorageBaseUrl(): string {
  return trimSlashes(
    PUBLIC_SUPABASE_URL ||
      (typeof process !== "undefined" ? process.env.PUBLIC_SUPABASE_URL : undefined),
  );
}

/** Surowy URL zasobu w Directus CMS (`/assets/<uuid>`), opcjonalnie z cache-busterem `modified_on`. */
export function directusAssetUrl(
  id?: string | null,
  modifiedOn?: string | null,
): string | undefined {
  const base = getPublicDirectusUrl();
  if (!id || !base) return undefined;
  const parsedTime = modifiedOn ? Date.parse(modifiedOn) : Number.NaN;
  const version = Number.isFinite(parsedTime) ? `?v=${parsedTime}` : "";
  return `${base}/assets/${id}${version}`;
}

/** URL obrazu z Directus z parametrami transformacji (bez powiększania małych plików). */
export function directusImageUrl(
  id: string,
  options: { width?: number; quality?: number; modifiedOn?: string | null } = {},
): string | undefined {
  const raw = directusAssetUrl(id, options.modifiedOn);
  if (!raw) return undefined;
  const url = new URL(raw);
  if (options.width) url.searchParams.set("width", String(options.width));
  url.searchParams.set("quality", String(options.quality ?? 75));
  url.searchParams.set("withoutEnlargement", "true");
  return url.toString();
}

/** Publiczny URL starszego pliku z bucketu `media-files` (obecnie Supabase Storage; docelowo R2). */
export function legacyStoragePublicUrl(relativePath: string): string | undefined {
  const base = getLegacyStorageBaseUrl();
  if (!base || !relativePath) return undefined;
  const clean = relativePath.replace(/^\/+/, "");
  return `${base}${OBJECT_PUBLIC_SEGMENT}media-files/${clean}`;
}

/** Zoptymalizowany URL dowolnego obrazu (Directus /assets/ lub Supabase Storage). */
export function optimizeImageUrl(
  src: string,
  width: number,
  quality = 75,
): string {
  if (!src || src.startsWith("/")) return src;

  if (src.startsWith("http://") || src.startsWith("https://")) {
    try {
      const url = new URL(src);

      if (url.pathname.includes(OBJECT_PUBLIC_SEGMENT)) {
        url.pathname = url.pathname.replace(
          OBJECT_PUBLIC_SEGMENT,
          RENDER_PUBLIC_SEGMENT,
        );
        url.searchParams.set("width", String(width));
        url.searchParams.set("quality", String(quality));
        url.searchParams.set("resize", "contain");
        return url.toString();
      }

      if (url.pathname.includes("/assets/")) {
        url.searchParams.set("width", String(width));
        url.searchParams.set("quality", String(quality));
        url.searchParams.set("withoutEnlargement", "true");
        return url.toString();
      }

      url.searchParams.set("width", String(width));
      url.searchParams.set("quality", String(quality));
      return url.toString();
    } catch {
      return src;
    }
  }

  const base = getLegacyStorageBaseUrl();
  if (base) {
    return `${base}${RENDER_PUBLIC_SEGMENT}${src}?width=${width}&quality=${quality}&resize=contain`;
  }

  return src;
}

/** Buduje responsywny atrybut `srcset` dla obrazów z Directusa lub Supabase Storage. */
export function buildImageSrcSet(
  src: string,
  widths: number[] = [400, 800, 1200],
  quality = 75,
): string {
  return widths
    .map((w) => `${optimizeImageUrl(src, w, quality)} ${w}w`)
    .join(", ");
}

/** Kompatybilność wsteczna z `lib/supabase.ts` — URL pliku audio w legacy Storage. */
export function getLegacyAudioUrl(filename: string): string | undefined {
  return legacyStoragePublicUrl(`places/audio/${filename}`);
}

/** Kompatybilność wsteczna — URL obrazu miejsca w legacy Storage. */
export function getLegacyPlaceImageUrl(
  filename: string,
  type: "main" | "gallery",
): string | undefined {
  return legacyStoragePublicUrl(`places/images/${type}/${filename}`);
}

/**
 * Adres pliku audio dla AudioPinu — obsługuje oba źródła:
 * 1) `Audio` (UUID pliku w Directus CMS),
 * 2) `Audio_Datei` (nazwa pliku w legacy Storage).
 */
export function audioUrlFor(source: {
  Audio?: string | null;
  Audio_Datei?: string | null;
}): string | undefined {
  if (source.Audio) {
    return directusAssetUrl(source.Audio);
  }
  if (source.Audio_Datei) {
    return getLegacyAudioUrl(source.Audio_Datei);
  }
  return undefined;
}

export interface PlaceImages {
  Titelbild?: string;
  Hauptbild?: string;
  Galerie?: string[];
  Galerie_Bilder?: string[];
}

/** URL głównego zdjęcia miejsca (Directus `Titelbild` lub legacy `Hauptbild`). */
export function mainImageUrl(place: PlaceImages): string | null {
  if (place.Titelbild) return directusAssetUrl(place.Titelbild) ?? null;
  if (place.Hauptbild) {
    return getLegacyPlaceImageUrl(place.Hauptbild, "main") ?? null;
  }
  return null;
}

/** Wszystkie zdjęcia galerii miejsca (Directus `Galerie` + legacy `Galerie_Bilder`). */
export function galleryUrls(place: PlaceImages): string[] {
  const fromDirectus = (place.Galerie ?? [])
    .map((uuid) => directusAssetUrl(uuid))
    .filter((u): u is string => Boolean(u));

  const fromLegacy = (place.Galerie_Bilder ?? [])
    .map((name) => getLegacyPlaceImageUrl(name, "gallery"))
    .filter((u): u is string => Boolean(u));

  return [...fromDirectus, ...fromLegacy];
}
