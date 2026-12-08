// src/middleware.ts
import { defineMiddleware, sequence } from "astro:middleware";
import {
  extractInlineScriptHashes,
  getSecurityHeaders,
} from "./lib/security-headers";
import { createSupabaseServerClient } from "./lib/supabase-server";

/**
 * Stałe przekierowania 308 przeniesione z next.config.ts.
 */
const redirectsMiddleware = defineMiddleware((context, next) => {
  const { pathname } = context.url;

  if (
    pathname === "/partner-werden/voraussetzungen" ||
    pathname === "/partner-werden/voraussetzungen/"
  ) {
    return context.redirect("/partner-werden#kriterien", 308);
  }

  return next();
});

const AUTH_SCOPED_PREFIXES = [
  "/konto",
  "/login",
  "/register",
  "/passwort-vergessen",
  "/passwort-zuruecksetzen",
];

function isAuthScopedRoute(pathname: string): boolean {
  return AUTH_SCOPED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Selektywne middleware Supabase Auth — uruchamiane WYŁĄCZNIE dla tras
 * prywatnych (/konto/*) oraz formularzy auth (/login, /register/*, /passwort-*).
 * Publiczne trasy (/, /karte, /liste, /agb, itd.) nigdy nie dotykają sesji
 * Supabase, dzięki czemu pozostają w 100% cache'owalne na Cloudflare CDN.
 */
const supabaseAuthMiddleware = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  if (!isAuthScopedRoute(pathname)) {
    return next();
  }

  let claimsUser: Record<string, unknown> | null = null;
  let supabase: ReturnType<typeof createSupabaseServerClient> | null = null;

  try {
    supabase = createSupabaseServerClient(context.request, context.cookies);
    const { data } = await supabase.auth.getClaims();
    claimsUser = (data?.claims as Record<string, unknown> | null) ?? null;
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Supabase middleware getClaims error",
        pathname,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  // Chronione trasy /konto/*: przekieruj na /login jeśli niezalogowany
  if (
    (pathname === "/konto" || pathname.startsWith("/konto/")) &&
    !claimsUser
  ) {
    const loginUrl = new URL("/login", context.url);
    loginUrl.searchParams.set("redirect", pathname);
    const redirectResponse = context.redirect(loginUrl.pathname + loginUrl.search, 302);
    redirectResponse.headers.set("Cache-Control", "private, no-store");
    return redirectResponse;
  }

  // Strony /login i /register/*: przekieruj na /konto jeśli sesja jest potwierdzona u źródła
  if (
    (pathname === "/login" ||
      pathname === "/register" ||
      pathname.startsWith("/register/")) &&
    claimsUser &&
    supabase
  ) {
    try {
      const {
        data: { user: verifiedUser },
      } = await supabase.auth.getUser();

      if (verifiedUser) {
        const redirectResponse = context.redirect("/konto", 302);
        redirectResponse.headers.set("Cache-Control", "private, no-store");
        return redirectResponse;
      }
    } catch {
      // Jeśli weryfikacja zawiedzie, pozwól wejść na /login
    }
  }

  const response = await next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
});

/**
 * Globalne nagłówki bezpieczeństwa HTTP (Mozilla Observatory A+).
 * Dla odpowiedzi HTML w trybie produkcyjnym automatycznie liczy hashe SHA-256
 * skryptów inline (np. bootstrap <astro-island>), eliminując 'unsafe-inline' z script-src
 * przy zachowaniu pełnej kompatybilności z <ClientRouter />, Cloudflare CDN i Zaraz.
 */
const securityHeadersMiddleware = defineMiddleware(async (_context, next) => {
  const response = await next();
  const isDev = import.meta.env.DEV;
  const contentType = response.headers.get("Content-Type") ?? "";
  const isHtmlResponse =
    !isDev &&
    response.status >= 200 &&
    response.status < 300 &&
    contentType.toLowerCase().includes("text/html");

  if (isHtmlResponse) {
    const html = await response.text();
    const scriptHashes = await extractInlineScriptHashes(html);
    const headers = new Headers(response.headers);
    const securityHeaders = getSecurityHeaders(false, scriptHashes);

    for (const [key, value] of Object.entries(securityHeaders)) {
      if (!headers.has(key)) {
        headers.set(key, value);
      }
    }

    return new Response(html, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  const securityHeaders = getSecurityHeaders(isDev);
  for (const [key, value] of Object.entries(securityHeaders)) {
    if (!response.headers.has(key)) {
      response.headers.set(key, value);
    }
  }

  return response;
});

export const onRequest = sequence(
  redirectsMiddleware,
  supabaseAuthMiddleware,
  securityHeadersMiddleware,
);
