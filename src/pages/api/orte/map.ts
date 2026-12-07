// src/pages/api/orte/map.ts
// Zwraca lekką listę miejsc i kategorii dla /karte (używane m.in. przez odświeżanie w czasie rzeczywistym).

import type { APIRoute } from "astro";
import { fetchCategories, fetchPlacesForMap } from "@/lib/orte";

export const GET: APIRoute = async ({ cache }) => {
  try {
    const [places, categories] = await Promise.all([
      fetchPlacesForMap(),
      fetchCategories(),
    ]);

    cache.set({
      maxAge: 3600,
      swr: 86400,
      tags: ["orte", "kategorien"],
    });

    return Response.json(
      { places, categories },
      {
        headers: {
          "Cache-Control": "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400",
        },
      },
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Error fetching map places/categories",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json(
      { error: "Kartendaten konnten nicht geladen werden" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
};
