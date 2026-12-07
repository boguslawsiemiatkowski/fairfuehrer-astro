// src/pages/api/pin-optionen.ts
import type { APIRoute } from "astro";
import { KATEGORIEN, ZERTIFIZIERUNGEN } from "@/lib/audiopin-constants";
import { getDirectusEnv } from "@/lib/env";

interface DirectusKategorie {
  id: number;
  Name: string;
  Reihenfolge: string | null;
  Farbe?: string | null;
}

interface DirectusZertifizierung {
  id: string;
  Name: string;
  Image?: string | null;
}

export const GET: APIRoute = async () => {
  const fallback = {
    kategorien: KATEGORIEN.map((k) => ({
      id: k.id,
      name: k.name,
      color: undefined,
    })),
    zertifizierungen: ZERTIFIZIERUNGEN.map((z) => ({
      id: z.id,
      name: z.name,
      imageUuid: undefined,
    })),
    stale: true,
  };

  try {
    const { DIRECTUS_URL: directusUrl, DIRECTUS_TOKEN: directusToken } =
      getDirectusEnv();

    const headers = directusToken
      ? { Authorization: `Bearer ${directusToken}` }
      : undefined;

    const [katRes, zertRes] = await Promise.all([
      fetch(
        `${directusUrl}/items/Kategorie?fields=id,Name,Reihenfolge,Farbe&limit=50`,
        { headers },
      ),
      fetch(
        `${directusUrl}/items/Zertifizierungen?fields=id,Name,Image&limit=100`,
        { headers },
      ),
    ]);

    if (!katRes.ok || !zertRes.ok) {
      console.error(
        "pin-optionen: Directus nie odpowiedział poprawnie",
        katRes.status,
        zertRes.status,
      );
      return Response.json(fallback, {
        headers: { "Cache-Control": "public, max-age=60" },
      });
    }

    const katData = (await katRes.json()) as { data?: DirectusKategorie[] };
    const zertData = (await zertRes.json()) as {
      data?: DirectusZertifizierung[];
    };

    const kategorien = (katData.data ?? [])
      .map((k) => ({
        id: k.id,
        name: k.Name,
        color: k.Farbe ?? undefined,
        sort: Number(k.Reihenfolge ?? 999),
      }))
      .sort((a, b) => a.sort - b.sort)
      .map(({ id, name, color }) => ({ id, name, color }));

    const zertifizierungen = (zertData.data ?? [])
      .map((z) => ({
        id: z.id,
        name: z.Name,
        imageUuid: z.Image ?? undefined,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "de"));

    if (kategorien.length === 0 || zertifizierungen.length === 0) {
      return Response.json(fallback, {
        headers: { "Cache-Control": "public, max-age=60" },
      });
    }

    return Response.json(
      { kategorien, zertifizierungen, stale: false },
      {
        headers: {
          "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
          "Cache-Tag": "pin-optionen,kategorien",
        },
      },
    );
  } catch (error) {
    console.error("pin-optionen error:", error);
    return Response.json(fallback, {
      headers: { "Cache-Control": "public, max-age=60" },
    });
  }
};
