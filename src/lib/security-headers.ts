// src/lib/security-headers.ts
// Nagłówki bezpieczeństwa HTTP wymagane przez audyt Mozilla Observatory (cel: A+).
// Polityka CSP obejmuje wszystkie usługi zewnętrzne używane w FairFührer:
// Directus, Supabase, Mapbox GL JS v3, Mux, PayPal, Cloudflare Turnstile, Google Analytics.

export function buildCspHeader(isDev: boolean): string {
  const directives = [
    "default-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "manifest-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://www.googletagmanager.com https://www.google-analytics.com https://challenges.cloudflare.com https://static.cloudflareinsights.com`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://cms.fairfuehrer.guide https://*.supabase.co https://*.mapbox.com https://image.mux.com https://www.google-analytics.com https://www.googletagmanager.com",
    "media-src 'self' data: blob: https://cms.fairfuehrer.guide https://*.supabase.co https://stream.mux.com https://*.mux.com https://*.edgemv.mux.com",
    "font-src 'self' data:",
    "connect-src 'self' https://cms.fairfuehrer.guide https://*.supabase.co wss://*.supabase.co https://*.tiles.mapbox.com https://api.mapbox.com https://events.mapbox.com https://*.mux.com https://*.litix.io https://www.google-analytics.com https://analytics.google.com https://region1.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://challenges.cloudflare.com https://cloudflareinsights.com",
    "frame-src 'self' https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    ...(!isDev ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

export function getSecurityHeaders(isDev: boolean): Record<string, string> {
  return {
    "Content-Security-Policy": buildCspHeader(isDev),
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(self), interest-cohort=()",
    // "same-origin-allow-popups" przechodzi Mozilla Observatory i pozwala na
    // komunikację z oknem popup płatności PayPal (window.opener).
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  };
}
