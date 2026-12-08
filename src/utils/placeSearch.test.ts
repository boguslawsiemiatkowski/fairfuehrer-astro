import { describe, expect, it } from "vitest";
import {
  buildGeoIndex,
  foldAscii,
  mergeGeoSuggestions,
  searchGeoLocations,
} from "./placeSearch";
import type { Place } from "@/types";

function makePlace(partial: Partial<Place> & { id: number }): Place {
  return {
    id: partial.id,
    Name: partial.Name ?? "Test Ort",
    slug: partial.slug ?? `test-ort-${partial.id}`,
    Stadt: partial.Stadt ?? "Konstanz",
    Land: partial.Land ?? "Deutschland",
    Adresse: partial.Adresse ?? "",
    Kategorie: partial.Kategorie ?? [],
    location: partial.location ?? {
      type: "Point",
      coordinates: [9.1732, 47.6779],
    },
  };
}

describe("placeSearch geo index", () => {
  it("normalizes Polish and German diacritics (including ł -> l)", () => {
    expect(foldAscii("Mława")).toBe("mlawa");
    expect(foldAscii("Mlawa")).toBe("mlawa");
    expect(foldAscii("Überlingen")).toBe("uberlingen");
    expect(foldAscii("Österreich")).toBe("osterreich");
  });

  it("finds Polish cities and countries regardless of diacritics and excludes AudioPin names", () => {
    const places: Place[] = [
      makePlace({
        id: 1,
        Name: "Spiżarnia Regio",
        Stadt: "Mława",
        Land: "Polen",
        location: { type: "Point", coordinates: [20.3849, 53.1128] },
      }),
      makePlace({
        id: 2,
        Name: "Weltladen Konstanz",
        Stadt: "Konstanz",
        Land: "Deutschland",
        location: { type: "Point", coordinates: [9.1732, 47.6779] },
      }),
    ];

    const geoIndex = buildGeoIndex(places);

    const mlawaResults = searchGeoLocations("Mlawa", geoIndex);
    expect(mlawaResults.length).toBeGreaterThan(0);
    expect(mlawaResults[0].name).toBe("Mława");
    expect(mlawaResults[0].feature_type).toBe("place");

    const polenResults = searchGeoLocations("Polen", geoIndex);
    expect(polenResults.some((r) => r.name === "Polen" && r.feature_type === "country")).toBe(true);

    // Nazwa AudioPinu nie powinna być zwracana w wynikach geograficznych
    const pinNameResults = searchGeoLocations("Spiżarnia", geoIndex);
    expect(pinNameResults).toHaveLength(0);
  });

  it("deduplicates local and Mapbox suggestions by normalized name and type", () => {
    const local = [
      {
        id: "geo-place-mlawa|polen",
        name: "Mława",
        place_formatted: "Polen · 1 Ort",
        lat: 53.1128,
        lon: 20.3849,
        bbox: null,
        feature_type: "place",
      },
    ];
    const mapbox = [
      {
        id: "mbx-1",
        name: "Mlawa",
        place_formatted: "Masowien, Polen",
        lat: 53.1128,
        lon: 20.3849,
        bbox: null,
        feature_type: "place",
      },
      {
        id: "mbx-2",
        name: "Masowien",
        place_formatted: "Polen",
        lat: 52.23,
        lon: 21.01,
        bbox: null,
        feature_type: "region",
      },
    ];

    const merged = mergeGeoSuggestions(local, mapbox);
    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe("geo-place-mlawa|polen");
    expect(merged[1].name).toBe("Masowien");
  });
});
