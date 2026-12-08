// src/lib/directus-slug.ts
// Deterministyczny generator unikalnego sluga dla kolekcji `Orte` w Directusie.
// Używa tej samej normalizacji co `cityToSegment` (umlauty ä→ae, ö→oe, ü→ue, ß→ss).

import { cityToSegment } from "./orte-shared";

export async function resolveUniquePlaceSlug(
  directusUrl: string,
  directusToken: string,
  name: string,
  excludePinId?: string | number,
): Promise<string> {
  const base = cityToSegment(name) || `ort-${Date.now()}`;

  try {
    const params = new URLSearchParams({
      "filter[slug][_starts_with]": base,
      fields: "id,slug",
      limit: "50",
    });
    const res = await fetch(`${directusUrl}/items/Orte?${params.toString()}`, {
      headers: { Authorization: `Bearer ${directusToken}` },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return base;

    const json = (await res.json()) as {
      data?: Array<{ id?: number | string; slug?: string | null }>;
    };
    const taken = new Set(
      (json.data ?? [])
        .filter((row) =>
          excludePinId !== undefined
            ? String(row.id) !== String(excludePinId)
            : true,
        )
        .map((row) => (row.slug ?? "").toLowerCase())
        .filter(Boolean),
    );

    if (!taken.has(base)) return base;

    for (let i = 2; i < 100; i++) {
      const candidate = `${base}-${i}`;
      if (!taken.has(candidate)) return candidate;
    }
    return `${base}-${Date.now()}`;
  } catch {
    return base;
  }
}
