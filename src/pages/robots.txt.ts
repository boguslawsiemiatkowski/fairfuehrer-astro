import type { APIRoute } from "astro";

const ROBOTS_TXT = `User-Agent: *
Allow: /
Disallow: /api/
Disallow: /konto
Disallow: /login
Disallow: /register
Disallow: /passwort-vergessen
Disallow: /passwort-zuruecksetzen
Disallow: /callback

Host: https://www.fairfuehrer.guide
Sitemap: https://www.fairfuehrer.guide/sitemap.xml
`;

export const GET: APIRoute = (context) => {
  context.cache.set({
    maxAge: 3600,
    swr: 86400,
    tags: ["robots"],
  });

  return new Response(ROBOTS_TXT, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
};
