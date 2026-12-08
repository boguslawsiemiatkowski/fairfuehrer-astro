// src/utils/placeSearch.ts
import { PUBLIC_MAPBOX_TOKEN } from "astro:env/client";
import type { Place } from "@/types";

export interface SearchSuggestion {
  id: string;
  name: string;
  place_formatted: string;
  lat: number;
  lon: number;
  bbox: [number, number, number, number] | null;
  feature_type: string;
  placeId?: number;
}

const CATEGORY_SYNONYMS: Record<number, string> = {
  1: "sehenswertes erlebnisse kultur ausflug sehenswuerdigkeit museum natur",
  2: "essen uebernachten gastronomie restaurant cafe bistro hotel pension unterkunft",
  3: "einkaufen laden geschaeft shop mode hofladen baeckerei kaeserei weltladen",
  5: "engagement verein initiative bildung soziales nachhaltigkeit",
  8: "unternehmen handwerk betrieb firma dienstleistung",
};

function cleanBase(input: string): string {
  return input
    .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/ł/g, "l")
    .replace(/đ/g, "d")
    .replace(/ø/g, "o")
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae");
}

export function foldAscii(input: string): string {
  return cleanBase(input)
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function foldGerman(input: string): string {
  return cleanBase(input)
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface IndexedPlace {
  place: Place;
  nameAscii: string;
  nameGerman: string;
  nameWordsAscii: string[];
  nameWordsGerman: string[];
  nameCompactAscii: string;
  nameCompactGerman: string;
  cityAscii: string;
  cityGerman: string;
  landAscii: string;
  landGerman: string;
  addressAscii: string;
  addressGerman: string;
  categoriesAscii: string;
  categoriesGerman: string;
  certsAscii: string;
  certsGerman: string;
  nonGeoAscii: string;
  nonGeoGerman: string;
  fullAscii: string;
  fullGerman: string;
  hasAudio: boolean;
  formattedSubtitle: string;
}

export function buildSearchIndex(places: Place[]): IndexedPlace[] {
  return places
    .filter((p) => Boolean(p.location?.coordinates))
    .map((place) => {
      const rawName = place.Name ?? "";
      const rawCity = place.Stadt ?? "";
      const rawLand = place.Land ?? "";
      const rawAddress = place.Adresse ?? "";
      const rawCategories = place.Kategorie.map(
        (c) => `${c.name} ${CATEGORY_SYNONYMS[c.id] ?? ""}`,
      ).join(" ");
      const rawCerts = (place.Zertifizierungen ?? [])
        .map((z) => z.name)
        .join(" ");
      const hasAudio = Boolean(place.Audio || place.Audio_Datei);
      const audioTerms = hasAudio ? "audio audioguide hoeren" : "";

      const nameAscii = foldAscii(rawName);
      const nameGerman = foldGerman(rawName);
      const cityAscii = foldAscii(rawCity);
      const cityGerman = foldGerman(rawCity);
      const landAscii = foldAscii(rawLand);
      const landGerman = foldGerman(rawLand);
      const addressAscii = foldAscii(rawAddress);
      const addressGerman = foldGerman(rawAddress);
      const categoriesAscii = foldAscii(rawCategories);
      const categoriesGerman = foldGerman(rawCategories);
      const certsAscii = foldAscii(rawCerts);
      const certsGerman = foldGerman(rawCerts);

      const nonGeoAscii = [
        nameAscii,
        addressAscii,
        categoriesAscii,
        certsAscii,
        audioTerms,
      ]
        .filter(Boolean)
        .join(" ");
      const nonGeoGerman = [
        nameGerman,
        addressGerman,
        categoriesGerman,
        certsGerman,
        audioTerms,
      ]
        .filter(Boolean)
        .join(" ");

      const fullAscii = [nonGeoAscii, cityAscii, landAscii]
        .filter(Boolean)
        .join(" ");
      const fullGerman = [nonGeoGerman, cityGerman, landGerman]
        .filter(Boolean)
        .join(" ");

      const primaryCat = place.Kategorie[0]?.name;
      const locationPart = [place.Stadt, place.Adresse]
        .filter(Boolean)
        .join(", ");
      const formattedSubtitle = [primaryCat, locationPart]
        .filter(Boolean)
        .join(" · ");

      return {
        place,
        nameAscii,
        nameGerman,
        nameWordsAscii: nameAscii.split(/\s+/).filter(Boolean),
        nameWordsGerman: nameGerman.split(/\s+/).filter(Boolean),
        nameCompactAscii: nameAscii.replace(/\s+/g, ""),
        nameCompactGerman: nameGerman.replace(/\s+/g, ""),
        cityAscii,
        cityGerman,
        landAscii,
        landGerman,
        addressAscii,
        addressGerman,
        categoriesAscii,
        categoriesGerman,
        certsAscii,
        certsGerman,
        nonGeoAscii,
        nonGeoGerman,
        fullAscii,
        fullGerman,
        hasAudio,
        formattedSubtitle:
          formattedSubtitle ||
          [place.Stadt, place.Land].filter(Boolean).join(", "),
      };
    });
}

export function searchIndexedPins(
  query: string,
  indexedPlaces: IndexedPlace[],
  excludePlaceId?: number,
): { directPins: SearchSuggestion[]; cityOnlyPins: SearchSuggestion[] } {
  const qAscii = foldAscii(query);
  const qGerman = foldGerman(query);
  if (qAscii.length < 2) {
    return { directPins: [], cityOnlyPins: [] };
  }

  const tokensAscii = qAscii.split(/\s+/).filter(Boolean);
  const tokensGerman = qGerman.split(/\s+/).filter(Boolean);
  if (tokensAscii.length === 0) {
    return { directPins: [], cityOnlyPins: [] };
  }

  const scoredDirect: { score: number; item: IndexedPlace }[] = [];
  const scoredCityOnly: { score: number; item: IndexedPlace }[] = [];

  for (const item of indexedPlaces) {
    if (excludePlaceId !== undefined && item.place.id === excludePlaceId) {
      continue;
    }

    let allMatched = true;
    let matchedNonGeo = false;
    let score = 0;

    for (let i = 0; i < tokensAscii.length; i++) {
      const tA = tokensAscii[i];
      const tG = tokensGerman[i] ?? tA;

      const inFull =
        item.fullAscii.includes(tA) ||
        item.fullGerman.includes(tG) ||
        item.fullGerman.includes(tA) ||
        item.fullAscii.includes(tG) ||
        (tA.length >= 4 &&
          (item.nameCompactAscii.includes(tA) ||
            item.nameCompactGerman.includes(tG) ||
            item.nameCompactGerman.includes(tA)));

      if (!inFull) {
        allMatched = false;
        break;
      }

      const tokenInNonGeo =
        item.nonGeoAscii.includes(tA) ||
        item.nonGeoGerman.includes(tG) ||
        item.nonGeoGerman.includes(tA) ||
        (tA.length >= 4 &&
          (item.nameCompactAscii.includes(tA) ||
            item.nameCompactGerman.includes(tG) ||
            item.nameCompactGerman.includes(tA)));

      if (tokenInNonGeo) {
        matchedNonGeo = true;
      }

      if (
        item.nameWordsAscii.some((w) => w.startsWith(tA) || w.startsWith(tG)) ||
        item.nameWordsGerman.some((w) => w.startsWith(tG) || w.startsWith(tA))
      ) {
        score += 45;
      } else if (
        item.nameAscii.includes(tA) ||
        item.nameGerman.includes(tG) ||
        item.nameGerman.includes(tA) ||
        (tA.length >= 4 &&
          (item.nameCompactAscii.includes(tA) ||
            item.nameCompactGerman.includes(tG)))
      ) {
        score += 28;
      }

      if (
        item.categoriesAscii.includes(tA) ||
        item.categoriesGerman.includes(tG) ||
        item.certsAscii.includes(tA) ||
        item.certsGerman.includes(tG)
      ) {
        score += 22;
      }

      if (
        item.addressAscii.includes(tA) ||
        item.addressGerman.includes(tG) ||
        item.addressGerman.includes(tA)
      ) {
        score += 18;
      }

      if (
        item.cityAscii === tA ||
        item.cityGerman === tG ||
        item.cityGerman === tA
      ) {
        score += 25;
      } else if (
        item.cityAscii.startsWith(tA) ||
        item.cityGerman.startsWith(tG) ||
        item.cityGerman.startsWith(tA)
      ) {
        score += 16;
      } else if (
        item.cityAscii.includes(tA) ||
        item.cityGerman.includes(tG) ||
        item.landAscii.includes(tA) ||
        item.landGerman.includes(tG)
      ) {
        score += 10;
      }
    }

    if (!allMatched) continue;

    if (
      item.nameAscii === qAscii ||
      item.nameGerman === qGerman ||
      item.nameGerman === qAscii
    ) {
      score += 150;
    } else if (
      item.nameAscii.startsWith(qAscii) ||
      item.nameGerman.startsWith(qGerman) ||
      item.nameGerman.startsWith(qAscii)
    ) {
      score += 100;
    } else if (
      item.nameAscii.includes(qAscii) ||
      item.nameGerman.includes(qGerman) ||
      item.nameGerman.includes(qAscii)
    ) {
      score += 65;
    }

    if (item.hasAudio) {
      score += 2;
    }

    if (matchedNonGeo) {
      scoredDirect.push({ score, item });
    } else {
      scoredCityOnly.push({ score, item });
    }
  }

  const sortByScoreAndName = (
    a: { score: number; item: IndexedPlace },
    b: { score: number; item: IndexedPlace },
  ) => {
    if (b.score !== a.score) return b.score - a.score;
    return (a.item.place.Name ?? "").localeCompare(
      b.item.place.Name ?? "",
      "de",
    );
  };

  scoredDirect.sort(sortByScoreAndName);
  scoredCityOnly.sort(sortByScoreAndName);

  const toSuggestion = ({
    item,
  }: {
    item: IndexedPlace;
  }): SearchSuggestion => ({
    id: `pin-${item.place.id}`,
    name: item.place.Name ?? "",
    place_formatted: item.formattedSubtitle,
    lat: item.place.location.coordinates[1],
    lon: item.place.location.coordinates[0],
    bbox: null,
    feature_type: "pin",
    placeId: item.place.id,
  });

  return {
    directPins: scoredDirect.slice(0, 8).map(toSuggestion),
    cityOnlyPins: scoredCityOnly.slice(0, 6).map(toSuggestion),
  };
}

export interface IndexedGeoLocation {
  id: string;
  name: string;
  land: string;
  feature_type: "place" | "country";
  count: number;
  lat: number;
  lon: number;
  bbox: [number, number, number, number] | null;
  nameAscii: string;
  nameGerman: string;
  fullAscii: string;
  fullGerman: string;
  place_formatted: string;
}

export function buildGeoIndex(places: Place[]): IndexedGeoLocation[] {
  type Bucket = {
    name: string;
    land: string;
    feature_type: "place" | "country";
    coords: [number, number][];
  };

  const cityBuckets = new Map<string, Bucket>();
  const countryBuckets = new Map<string, Bucket>();

  for (const place of places) {
    const coords = place.location?.coordinates;
    if (!coords || coords.length < 2) continue;

    const rawCity = place.Stadt?.trim() ?? "";
    const rawLand = place.Land?.trim() ?? "";

    if (rawCity) {
      const cityKey = `${foldAscii(rawCity)}|${foldAscii(rawLand)}`;
      const existing = cityBuckets.get(cityKey);
      if (existing) {
        existing.coords.push(coords);
      } else {
        cityBuckets.set(cityKey, {
          name: rawCity,
          land: rawLand,
          feature_type: "place",
          coords: [coords],
        });
      }
    }

    if (rawLand) {
      const landKey = foldAscii(rawLand);
      const existing = countryBuckets.get(landKey);
      if (existing) {
        existing.coords.push(coords);
      } else {
        countryBuckets.set(landKey, {
          name: rawLand,
          land: rawLand,
          feature_type: "country",
          coords: [coords],
        });
      }
    }
  }

  const toIndexed = (key: string, bucket: Bucket): IndexedGeoLocation => {
    let minLon = Infinity;
    let maxLon = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let sumLon = 0;
    let sumLat = 0;

    for (const [lon, lat] of bucket.coords) {
      sumLon += lon;
      sumLat += lat;
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    const count = bucket.coords.length;
    const avgLon = sumLon / count;
    const avgLat = sumLat / count;
    const hasSpread = maxLon - minLon > 0.02 || maxLat - minLat > 0.02;
    const bbox: [number, number, number, number] | null = hasSpread
      ? [minLon, minLat, maxLon, maxLat]
      : null;

    const countLabel = count === 1 ? "1 Ort" : `${count} Orte`;
    const place_formatted =
      bucket.feature_type === "country"
        ? `Land · ${countLabel}`
        : [bucket.land, countLabel].filter(Boolean).join(" · ");

    const nameAscii = foldAscii(bucket.name);
    const nameGerman = foldGerman(bucket.name);
    const fullAscii = foldAscii(`${bucket.name} ${bucket.land}`);
    const fullGerman = foldGerman(`${bucket.name} ${bucket.land}`);

    return {
      id: `geo-${bucket.feature_type}-${key}`,
      name: bucket.name,
      land: bucket.land,
      feature_type: bucket.feature_type,
      count,
      lat: avgLat,
      lon: avgLon,
      bbox,
      nameAscii,
      nameGerman,
      fullAscii,
      fullGerman,
      place_formatted,
    };
  };

  const result: IndexedGeoLocation[] = [];
  for (const [key, bucket] of cityBuckets) {
    result.push(toIndexed(key, bucket));
  }
  for (const [key, bucket] of countryBuckets) {
    result.push(toIndexed(key, bucket));
  }
  return result;
}

export function searchGeoLocations(
  query: string,
  indexedGeo: IndexedGeoLocation[],
): SearchSuggestion[] {
  const qAscii = foldAscii(query);
  const qGerman = foldGerman(query);
  if (qAscii.length < 2) return [];

  const tokensAscii = qAscii.split(/\s+/).filter(Boolean);
  const tokensGerman = qGerman.split(/\s+/).filter(Boolean);
  if (tokensAscii.length === 0) return [];

  const scored: { score: number; item: IndexedGeoLocation }[] = [];

  for (const item of indexedGeo) {
    let allMatched = true;
    for (let i = 0; i < tokensAscii.length; i++) {
      const tA = tokensAscii[i];
      const tG = tokensGerman[i] ?? tA;
      const hit =
        item.fullAscii.includes(tA) ||
        item.fullGerman.includes(tG) ||
        item.fullGerman.includes(tA) ||
        item.fullAscii.includes(tG);
      if (!hit) {
        allMatched = false;
        break;
      }
    }
    if (!allMatched) continue;

    let score = 0;
    if (
      item.nameAscii === qAscii ||
      item.nameGerman === qGerman ||
      item.nameGerman === qAscii
    ) {
      score += 120;
    } else if (
      item.nameAscii.startsWith(qAscii) ||
      item.nameGerman.startsWith(qGerman) ||
      item.nameGerman.startsWith(qAscii)
    ) {
      score += 80;
    } else if (
      item.nameAscii.includes(qAscii) ||
      item.nameGerman.includes(qGerman) ||
      item.nameGerman.includes(qAscii)
    ) {
      score += 40;
    } else {
      score += 15;
    }

    if (item.feature_type === "place") score += 5;
    score += Math.min(item.count, 10);

    scored.push({ score, item });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.name.localeCompare(b.item.name, "de");
  });

  return scored.slice(0, 6).map(({ item }) => ({
    id: item.id,
    name: item.name,
    place_formatted: item.place_formatted,
    lat: item.lat,
    lon: item.lon,
    bbox: item.bbox,
    feature_type: item.feature_type,
  }));
}

export function mergeGeoSuggestions(
  localGeo: SearchSuggestion[],
  mapboxGeo: SearchSuggestion[],
): SearchSuggestion[] {
  const seen = new Set<string>();
  const merged: SearchSuggestion[] = [];

  for (const item of localGeo) {
    const key = `${foldAscii(item.name)}|${item.feature_type}`;
    seen.add(key);
    merged.push(item);
  }

  for (const item of mapboxGeo) {
    const normalizedType =
      item.feature_type === "locality" ? "place" : item.feature_type;
    const key = `${foldAscii(item.name)}|${normalizedType}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  return merged.slice(0, 8);
}

export async function fetchMapboxSuggestions(
  query: string,
  signal: AbortSignal,
  options?: { types?: string },
): Promise<SearchSuggestion[]> {
  const token = PUBLIC_MAPBOX_TOKEN ?? "";
  if (!token || query.trim().length < 2) return [];

  const types =
    options?.types ?? "country,region,district,place,locality,address";

  const url =
    `https://api.mapbox.com/search/geocode/v6/forward` +
    `?q=${encodeURIComponent(query.trim())}` +
    `&language=de` +
    `&proximity=9.5,47.65` +
    `&limit=5` +
    `&types=${encodeURIComponent(types)}` +
    `&autocomplete=true` +
    `&access_token=${token}`;

  const r = await fetch(url, { signal });
  if (!r.ok) return [];
  const json = (await r.json()) as { features?: Record<string, unknown>[] };
  const features = json.features ?? [];

  return features.map((f) => {
    const props = f.properties as Record<string, unknown>;
    const geom = f.geometry as { coordinates: [number, number] };
    const rawBbox = props.bbox as number[] | undefined;
    const bbox: [number, number, number, number] | null =
      rawBbox?.length === 4
        ? [rawBbox[0], rawBbox[1], rawBbox[2], rawBbox[3]]
        : null;
    return {
      id: (props.mapbox_id as string) ?? String(Math.random()),
      name: (props.name as string) ?? "",
      place_formatted: (props.place_formatted as string) ?? "",
      lat: geom.coordinates[1],
      lon: geom.coordinates[0],
      bbox,
      feature_type: (props.feature_type as string) ?? "place",
    };
  });
}
