// src/pages/api/orte/[id]/description.ts
// Zwraca oczyszczony HTML `Vollbeschreibung` dla pojedynczego miejsca na /karte.

import type { APIRoute } from "astro";
import { fetchPlaceDescription } from "@/lib/orte";

export const GET: APIRoute = async ({ params, cache }) => {
  const placeId = Number(params.id);

  if (!Number.isInteger(placeId) || placeId <= 0) {
    return Response.json(
      { error: "Ungültige Orts-ID" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const description = await fetchPlaceDescription(placeId);

    cache.set({
      maxAge: 3600,
      swr: 86400,
      tags: ["orte"],
    });

    return Response.json(
      { description },
      {
        headers: {
          "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
        },
      },
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Error fetching place description",
        placeId,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json(
      { error: "Beschreibung konnte nicht geladen werden" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
};
