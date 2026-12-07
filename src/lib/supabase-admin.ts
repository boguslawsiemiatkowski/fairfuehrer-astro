// src/lib/supabase-admin.ts
// Administracyjny klient Supabase (SUPABASE_SECRET_KEY) — tworzony leniwie w runtime Workera.
// Nigdy nie importować po stronie klienta.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_SUPABASE_URL } from "astro:env/client";
import { env as workerEnv } from "cloudflare:workers";
import { getSupabaseEnv } from "./env";

export function getSupabaseAdmin(): SupabaseClient {
  const { SUPABASE_SECRET_KEY } = getSupabaseEnv();
  const source = workerEnv as unknown as Record<string, unknown>;
  const url =
    PUBLIC_SUPABASE_URL ||
    (typeof source.PUBLIC_SUPABASE_URL === "string"
      ? source.PUBLIC_SUPABASE_URL
      : "") ||
    (typeof process !== "undefined" ? process.env.PUBLIC_SUPABASE_URL ?? "" : "");

  if (!url) {
    throw new Error("Missing PUBLIC_SUPABASE_URL for Supabase Admin client");
  }

  return createClient(url.replace(/\/+$/, ""), SUPABASE_SECRET_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
