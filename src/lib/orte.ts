// src/lib/orte.ts
// Gemeinsame Datenschicht für alle Orte-Ansichten: Karte (/karte), Liste (/liste),
// Detailseiten (/liste/[stadt]/[slug]) und Sitemap (/sitemap.xml).

import type {
  Category,
  DirectusCollectionResponse,
  DirectusKategorie,
  DirectusOrte,
  DirectusZertifizierungItem,
  Place,
  Zertifizierung,
} from "@/types";
import { getDirectusEnv } from "./env";
import { audioUrlFor } from "./media";
import {
  cityToSegment,
  sanitizeExternalUrl,
  sanitizeWordHtml,
} from "./orte-shared";

export {
  cityToSegment,
  distanceInMeters,
  formatDistance,
  galleryUrls,
  htmlToPlainText,
  mainImageUrl,
  normalizeForSearch,
  pickDiscovery,
  sanitizeExternalUrl,
  sanitizeWordHtml,
  truncateAtWord,
} from "./orte-shared";
export { audioUrlFor } from "./media";

function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    !Number.isNaN(lat) &&
    !Number.isNaN(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

export function hasAudio(place: Place): boolean {
  return Boolean(place.Audio || place.Audio_Datei);
}

// ─── Abrufe ─────────────────────────────────────────────────────────────────

const PUBLISHED_FILTER: Record<string, string> = {
  "filter[_or][0][Bearbeitungsstatus][_eq]": "veroeffentlicht",
  "filter[_or][1][Bearbeitungsstatus][_null]": "true",
};

const ORTE_BASE_FIELDS = [
  "id",
  "Name",
  "slug",
  "Adresse",
  "Stadt",
  "Land",
  "Telefon",
  "location",
  "Hauptbild",
  "Titelbild",
  "Audio_Datei",
  "Audio",
  "Link_URL",
  "Link_Text",
  "Galerie_Bilder",
  "Galerie.directus_files_id",
  "Kategorie.Kategorie_id.id",
  "Kategorie.Kategorie_id.Name",
  "Kategorie.Kategorie_id.Farbe",
  "Kategorie.Kategorie_id.Beschreibung",
  "Zertifizierungen.Zertifizierungen_id.id",
  "Zertifizierungen.Zertifizierungen_id.Name",
  "Zertifizierungen.Zertifizierungen_id.Image",
  "Zertifizierungen.Zertifizierungen_id.slug",
];

const BESCHREIBUNG_PAGE_SIZE = 200;

function buildOrteUrl(
  baseUrl: string,
  fields: string[],
  extra?: Record<string, string>,
): string {
  const url = new URL(`${baseUrl}/items/Orte`);
  url.searchParams.set("fields", fields.join(","));
  url.searchParams.set("limit", "-1");
  url.searchParams.set("sort", "Name");
  for (const [k, v] of Object.entries(PUBLISHED_FILTER)) {
    url.searchParams.set(k, v);
  }
  for (const [k, v] of Object.entries(extra ?? {})) {
    url.searchParams.set(k, v);
  }
  return url.toString();
}

async function fetchFromDirectus<T>(
  url: string,
  label: string,
  token?: string,
): Promise<DirectusCollectionResponse<T>> {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} ${response.statusText} beim Abrufen von ${label}`,
    );
  }

  const data = (await response.json()) as DirectusCollectionResponse<T>;
  if (data.errors?.length) {
    throw new Error(
      `Directus API Fehler bei ${label}: ${data.errors[0].message}`,
    );
  }
  return data;
}

// ─── Transformation ─────────────────────────────────────────────────────────

export function transformDirectusOrteToPlace(ort: DirectusOrte): Place | null {
  try {
    if (
      !ort.location ||
      ort.location.type !== "Point" ||
      !ort.location.coordinates
    ) {
      return null;
    }

    const [longitude, latitude] = ort.location.coordinates;
    if (!isValidCoordinate(latitude, longitude)) {
      return null;
    }

    if (!ort.Name || !ort.Adresse) {
      return null;
    }

    return {
      id: ort.id,
      Name: ort.Name.trim(),
      slug: ort.slug?.trim() || undefined,
      Adresse: ort.Adresse.trim(),
      Stadt: ort.Stadt?.trim() || undefined,
      Land: ort.Land?.trim() || undefined,
      Telefon: ort.Telefon?.trim(),
      Vollbeschreibung: ort.Vollbeschreibung
        ? sanitizeWordHtml(ort.Vollbeschreibung)
        : undefined,
      location: ort.location,
      Kategorie:
        ort.Kategorie?.filter(
          (k) => k.Kategorie_id && k.Kategorie_id !== null,
        ).map(
          (k): Category => ({
            id: k.Kategorie_id.id,
            name: k.Kategorie_id.Name.trim(),
            color: k.Kategorie_id.Farbe.trim(),
            description: k.Kategorie_id.Beschreibung?.trim(),
          }),
        ) ?? [],
      Hauptbild: ort.Hauptbild?.trim(),
      Titelbild:
        typeof ort.Titelbild === "string" ? ort.Titelbild.trim() : undefined,
      Audio_Datei: ort.Audio_Datei?.trim(),
      Audio: typeof ort.Audio === "string" ? ort.Audio.trim() : undefined,
      Link_URL: sanitizeExternalUrl(ort.Link_URL),
      Link_Text: ort.Link_Text?.trim(),
      Galerie_Bilder: ort.Galerie_Bilder?.filter(
        (img) => img.trim().length > 0,
      ),
      Galerie: Array.isArray(ort.Galerie)
        ? ort.Galerie.map((g) =>
            typeof g === "string" ? g : g?.directus_files_id,
          ).filter((id): id is string => Boolean(id))
        : undefined,
      Zertifizierungen: ort.Zertifizierungen?.filter(
        (z: DirectusZertifizierungItem) => z.Zertifizierungen_id !== null,
      ).map(
        (z: DirectusZertifizierungItem): Zertifizierung => ({
          id: z.Zertifizierungen_id!.id,
          name: z.Zertifizierungen_id!.Name,
          imageUuid: z.Zertifizierungen_id!.Image ?? undefined,
          slug: z.Zertifizierungen_id!.slug ?? undefined,
        }),
      ),
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Fehler bei der Transformation von Ort",
        ortId: ort.id,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return null;
  }
}

// ─── Öffentliche Abfragen ───────────────────────────────────────────────────

export async function fetchPlacesCountByCategory(): Promise<
  Record<number, number>
> {
  try {
    const { DIRECTUS_URL, DIRECTUS_TOKEN } = getDirectusEnv();
    const url = new URL(`${DIRECTUS_URL}/items/Orte`);
    url.searchParams.set("fields", "Kategorie.Kategorie_id.id");
    url.searchParams.set("filter[Bearbeitungsstatus][_eq]", "veroeffentlicht");
    url.searchParams.set("limit", "-1");

    const data = await fetchFromDirectus<{
      Kategorie?: { Kategorie_id?: { id?: number } | null }[] | null;
    }>(url.toString(), "orte-category-counts", DIRECTUS_TOKEN);

    const counts: Record<number, number> = {};
    for (const ort of data.data) {
      for (const eintrag of ort.Kategorie ?? []) {
        const id = eintrag?.Kategorie_id?.id;
        if (typeof id === "number") {
          counts[id] = (counts[id] ?? 0) + 1;
        }
      }
    }
    return counts;
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Error fetching places count by category",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return {};
  }
}

export async function fetchPublishedPlacesCount(): Promise<number | null> {
  try {
    const { DIRECTUS_URL, DIRECTUS_TOKEN } = getDirectusEnv();
    const url = new URL(`${DIRECTUS_URL}/items/Orte`);
    url.searchParams.set("aggregate[count]", "id");
    url.searchParams.set("filter[Bearbeitungsstatus][_eq]", "veroeffentlicht");

    const data = await fetchFromDirectus<{ count: { id: string } }>(
      url.toString(),
      "orte-count",
      DIRECTUS_TOKEN,
    );
    const raw = data.data?.[0]?.count?.id;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Error fetching published places count",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return null;
  }
}

/** Alle veröffentlichten Orte (mit paginiert geladenen Vollbeschreibungen). */
export async function fetchAllPlaces(): Promise<Place[]> {
  const { DIRECTUS_URL, DIRECTUS_TOKEN } = getDirectusEnv();
  const baseData = await fetchFromDirectus<DirectusOrte>(
    buildOrteUrl(DIRECTUS_URL, ORTE_BASE_FIELDS),
    "orte",
    DIRECTUS_TOKEN,
  );

  const pages = Math.max(
    1,
    Math.ceil(baseData.data.length / BESCHREIBUNG_PAGE_SIZE),
  );

  const textPages = await Promise.all(
    Array.from({ length: pages }, (_, page) =>
      fetchFromDirectus<Pick<DirectusOrte, "id" | "Vollbeschreibung">>(
        buildOrteUrl(DIRECTUS_URL, ["id", "Vollbeschreibung"], {
          limit: String(BESCHREIBUNG_PAGE_SIZE),
          offset: String(page * BESCHREIBUNG_PAGE_SIZE),
        }),
        "orte-descriptions",
        DIRECTUS_TOKEN,
      ),
    ),
  );

  const beschreibungById = new Map(
    textPages.flatMap((p) =>
      p.data.map((o) => [o.id, o.Vollbeschreibung] as const),
    ),
  );

  return baseData.data
    .map((o) =>
      transformDirectusOrteToPlace({
        ...o,
        Vollbeschreibung: beschreibungById.get(o.id) ?? undefined,
      }),
    )
    .filter((p): p is Place => p !== null);
}

/** Schlanke Ortsliste für /karte (ohne Vollbeschreibung). */
export async function fetchPlacesForMap(): Promise<Place[]> {
  const { DIRECTUS_URL, DIRECTUS_TOKEN } = getDirectusEnv();
  const baseData = await fetchFromDirectus<DirectusOrte>(
    buildOrteUrl(DIRECTUS_URL, ORTE_BASE_FIELDS),
    "orte-map",
    DIRECTUS_TOKEN,
  );

  return baseData.data
    .map((o) => transformDirectusOrteToPlace(o))
    .filter((p): p is Place => p !== null);
}

/** Lädt und bereinigt `Vollbeschreibung` für einen einzelnen Ort. */
export async function fetchPlaceDescription(
  id: number,
): Promise<string | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  const { DIRECTUS_URL, DIRECTUS_TOKEN } = getDirectusEnv();

  const data = await fetchFromDirectus<
    Pick<DirectusOrte, "id" | "Vollbeschreibung">
  >(
    buildOrteUrl(DIRECTUS_URL, ["id", "Vollbeschreibung"], {
      "filter[id][_eq]": String(id),
      limit: "1",
    }),
    "orte-description",
    DIRECTUS_TOKEN,
  );

  const raw = data.data[0]?.Vollbeschreibung;
  if (!raw || !raw.trim()) return null;
  return sanitizeWordHtml(raw);
}

export interface SitemapPlace {
  slug?: string;
  Stadt?: string;
}

/** Schlanke Abfrage für /sitemap.xml (nur slug + Stadt). */
export async function fetchPlacesForSitemap(): Promise<SitemapPlace[]> {
  const { DIRECTUS_URL, DIRECTUS_TOKEN } = getDirectusEnv();
  const data = await fetchFromDirectus<Pick<DirectusOrte, "slug" | "Stadt">>(
    buildOrteUrl(DIRECTUS_URL, ["slug", "Stadt"]),
    "sitemap",
    DIRECTUS_TOKEN,
  );

  return data.data.map((o) => ({
    slug: o.slug?.trim() || undefined,
    Stadt: o.Stadt?.trim() || undefined,
  }));
}

export async function fetchCategories(): Promise<Category[]> {
  const { DIRECTUS_URL, DIRECTUS_TOKEN } = getDirectusEnv();
  const url = new URL(`${DIRECTUS_URL}/items/Kategorie`);
  url.searchParams.set("fields", "id,Name,Farbe,Beschreibung,Reihenfolge");
  url.searchParams.set("limit", "-1");
  url.searchParams.set("sort", "Reihenfolge");

  const data = await fetchFromDirectus<DirectusKategorie>(
    url.toString(),
    "kategorien",
    DIRECTUS_TOKEN,
  );

  return data.data
    .map((kat) => ({
      id: kat.id,
      name: kat.Name.trim(),
      color: kat.Farbe.trim(),
      description: kat.Beschreibung?.trim(),
    }))
    .filter((cat) => cat.name.length > 0 && cat.color.length > 0);
}

// ─── Nachschlagen für die Routen ────────────────────────────────────────────

export interface CityGroup {
  segment: string;
  name: string;
  places: Place[];
}

export function groupByCity(places: Place[]): CityGroup[] {
  const groups = new Map<string, CityGroup>();

  for (const place of places) {
    const segment = cityToSegment(place.Stadt);
    if (!segment) continue;

    const existing = groups.get(segment);
    if (existing) {
      existing.places.push(place);
    } else {
      groups.set(segment, {
        segment,
        name: place.Stadt?.trim() ?? segment,
        places: [place],
      });
    }
  }

  return [...groups.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "de"),
  );
}

export function findPlaceBySlug(
  places: Place[],
  citySegment: string,
  slug: string,
): Place | null {
  return (
    places.find(
      (p) => p.slug === slug && cityToSegment(p.Stadt) === citySegment,
    ) ?? null
  );
}

export function placeHref(place: Place): string | null {
  const segment = cityToSegment(place.Stadt);
  if (!segment || !place.slug) return null;
  return `/liste/${segment}/${place.slug}`;
}

export { audioUrlFor as resolveAudioUrl };
