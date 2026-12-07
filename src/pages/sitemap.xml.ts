import type { APIRoute } from "astro";
import { cityToSegment, fetchPlacesForSitemap } from "@/lib/orte";

const BASE_URL = "https://www.fairfuehrer.guide";

const STATIC_PATHS = [
  "",
  "/karte",
  "/liste",
  "/ueber-uns",
  "/partner-werden",
  "/impressum",
  "/datenschutz",
  "/agb",
];

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export const GET: APIRoute = async (context) => {
  // Eigener Cache-Tag "sitemap" (nie "orte"), damit Directus-Bearbeitungen
  // einzelner Pins die Sitemap nicht bei jeder Änderung aus dem Edge-Cache werfen.
  context.cache.set({
    maxAge: 3600,
    swr: 86400,
    tags: ["sitemap"],
  });

  const lastmod = new Date().toISOString();
  const urls: string[] = STATIC_PATHS.map((p) => `${BASE_URL}${p}`);

  try {
    const places = await fetchPlacesForSitemap();
    for (const place of places) {
      const segment = cityToSegment(place.Stadt);
      if (!segment || !place.slug) continue;
      urls.push(`${BASE_URL}/liste/${segment}/${place.slug}`);
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Sitemap: Orte konnten nicht geladen werden, liefere statische Einträge",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (loc) =>
      `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`,
  )
  .join("\n")}
</urlset>
`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
};
