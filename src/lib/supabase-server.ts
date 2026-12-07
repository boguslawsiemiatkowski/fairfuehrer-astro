// src/lib/supabase-server.ts
// Serwerowy klient Supabase SSR (@supabase/ssr) dla Astro 7 + Cloudflare Workers.
// UWAGA: Wywoływać WYŁĄCZNIE na prywatnych trasach (/login, /register, /konto, /api/*),
// NIGDY na publicznych trasach z włączonym Cloudflare CDN cache!

import type { AstroCookies } from "astro";
import { createServerClient, parseCookieHeader } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  PUBLIC_SUPABASE_URL,
} from "astro:env/client";
import { env as workerEnv } from "cloudflare:workers";

function resolveSupabasePublicConfig(): { url: string; key: string } {
  const source = workerEnv as unknown as Record<string, unknown>;
  const url =
    PUBLIC_SUPABASE_URL ||
    (typeof source.PUBLIC_SUPABASE_URL === "string"
      ? source.PUBLIC_SUPABASE_URL
      : "") ||
    (typeof process !== "undefined" ? process.env.PUBLIC_SUPABASE_URL ?? "" : "");
  const key =
    PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    (typeof source.PUBLIC_SUPABASE_PUBLISHABLE_KEY === "string"
      ? source.PUBLIC_SUPABASE_PUBLISHABLE_KEY
      : "") ||
    (typeof process !== "undefined"
      ? process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ""
      : "");

  if (!url || !key) {
    throw new Error(
      "Missing PUBLIC_SUPABASE_URL or PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    );
  }

  return { url: url.replace(/\/+$/, ""), key };
}

export function createSupabaseServerClient(
  request: Request,
  cookies: AstroCookies,
): SupabaseClient {
  const { url, key } = resolveSupabasePublicConfig();

  return createServerClient(url, key, {
    cookies: {
      getAll() {
        const parsed = parseCookieHeader(request.headers.get("Cookie") ?? "");
        return parsed.map((c) => ({ name: c.name, value: c.value ?? "" }));
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          cookies.set(name, value, options);
        }
      },
    },
  });
}
