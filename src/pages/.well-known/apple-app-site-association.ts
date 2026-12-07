import type { APIRoute } from "astro";

// iOS Universal Links for the Fairführer+ app.
// Served at /.well-known/apple-app-site-association (application/json, no redirect, no .json extension).
const APPLE_TEAM_ID = "9KDCST4WJ2";
const BUNDLE_ID = "com.fairfuehrer.app";

const aasa = {
  applinks: {
    details: [
      {
        appIDs: [`${APPLE_TEAM_ID}.${BUNDLE_ID}`],
        components: [
          { "/": "/karte*" },
          { "/": "/impressum*" },
          { "/": "/agb*" },
          { "/": "/datenschutz*" },
        ],
      },
    ],
  },
};

export const GET: APIRoute = () => {
  return new Response(JSON.stringify(aasa), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
};
