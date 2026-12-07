import type { APIRoute } from "astro";

const MANIFEST = {
  name: "FAIRFÜHRER — Nachhaltig Leben & Reisen",
  short_name: "Fairführer",
  description:
    "Der Reiseführer für nachhaltiges Leben & Reisen am Bodensee und im Allgäu.",
  start_url: "/karte",
  display: "standalone",
  background_color: "#ffffff",
  theme_color: "#2d6a4f",
  lang: "de",
  icons: [
    {
      src: "/favicon.ico",
      sizes: "48x48",
      type: "image/x-icon",
    },
    {
      src: "/icon.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "any",
    },
    {
      src: "/apple-icon.png",
      sizes: "180x180",
      type: "image/png",
    },
  ],
};

export const GET: APIRoute = (context) => {
  context.cache.set({
    maxAge: 86400,
    swr: 86400,
    tags: ["manifest"],
  });

  return new Response(JSON.stringify(MANIFEST), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
};
