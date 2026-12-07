// src/lib/env.ts
// Centralna walidacja zmiennych środowiskowych oparta na Zod v4.
//
// WALIDACJA JEST PODZIELONA NA GRUPY:
//   getClientEnv()    → wyłącznie PUBLIC_* (bezpieczne w przeglądarce i na serwerze)
//   getDirectusEnv()  → DIRECTUS_URL, DIRECTUS_TOKEN
//   getPayPalEnv()    → PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_MODE, plany
//   getSupabaseEnv()  → SUPABASE_SECRET_KEY
//   getMiscEnv()      → TURNSTILE_SECRET_KEY, SITE_URL, REVALIDATE_SECRET_TOKEN, REVENUECAT_WEBHOOK_SECRET
//
// Dzięki podziałowi brak sekretu z jednej grupy (np. PayPal) nie wywraca
// niezależnych stron treściowych (Directus). Sekrety serwerowe czytamy leniwie
// z `cloudflare:workers` (`env`) — nigdy na poziomie modułu.

import { z } from "zod";
import { env as workerEnv } from "cloudflare:workers";

/** Usuwa końcowe ukośniki, żeby sklejanie adresów nie dawało `//`. */
const trimTrailingSlashes = (url: string) => url.replace(/\/+$/, "");

/** Puste napisy (częste w Dopplerze/CI) traktujemy jak brak zmiennej. */
const emptyToUndefined = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;

function readWorkerVar(
  key: string,
  source: Record<string, unknown> = workerEnv as unknown as Record<string, unknown>,
): string | undefined {
  const fromWorker = emptyToUndefined(source[key]);
  if (fromWorker !== undefined) return fromWorker;
  if (typeof process !== "undefined" && process.env) {
    return emptyToUndefined(process.env[key]);
  }
  return undefined;
}

// ============================================================================
// Schematy
// ============================================================================

export const clientEnvSchema = z.object({
  PUBLIC_DIRECTUS_URL: z
    .url({ error: "PUBLIC_DIRECTUS_URL must be a valid URL" })
    .transform(trimTrailingSlashes),
  PUBLIC_SUPABASE_URL: z
    .url({ error: "PUBLIC_SUPABASE_URL must be a valid URL" })
    .transform(trimTrailingSlashes),
  PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string({ error: "Missing PUBLIC_SUPABASE_PUBLISHABLE_KEY" })
    .min(1, "PUBLIC_SUPABASE_PUBLISHABLE_KEY cannot be empty"),
  PUBLIC_MAPBOX_TOKEN: z
    .string({ error: "Missing PUBLIC_MAPBOX_TOKEN" })
    .min(1, "PUBLIC_MAPBOX_TOKEN cannot be empty"),
  PUBLIC_TURNSTILE_SITE_KEY: z
    .string({ error: "Missing PUBLIC_TURNSTILE_SITE_KEY" })
    .min(1, "PUBLIC_TURNSTILE_SITE_KEY cannot be empty"),
  PUBLIC_SITE_URL: z
    .url()
    .transform(trimTrailingSlashes)
    .optional(),
  PUBLIC_GOOGLE_TAG_ID: z.string().min(1).optional(),
});

export const directusEnvSchema = z.object({
  DIRECTUS_URL: z
    .url({ error: "Missing or invalid environment variable: DIRECTUS_URL" })
    .transform(trimTrailingSlashes),
  DIRECTUS_TOKEN: z.string().min(1).optional(),
});

export const paypalEnvSchema = z.object({
  PAYPAL_CLIENT_ID: z
    .string({ error: "Missing required environment variable: PAYPAL_CLIENT_ID" })
    .min(1, "PAYPAL_CLIENT_ID cannot be empty"),
  PAYPAL_CLIENT_SECRET: z
    .string({ error: "Missing required environment variable: PAYPAL_CLIENT_SECRET" })
    .min(1, "PAYPAL_CLIENT_SECRET cannot be empty"),
  PAYPAL_MODE: z.enum(["sandbox", "production"]).default("sandbox"),
  PAYPAL_SUBSCRIPTION_WEBHOOK_ID: z.string().min(1).optional(),
  PAYPAL_PLAN_ID_NONPROFIT: z.string().min(1).optional(),
  PAYPAL_PLAN_ID_MICRO: z.string().min(1).optional(),
  PAYPAL_PLAN_ID_SMALL: z.string().min(1).optional(),
  PAYPAL_PLAN_ID_MEDIUM: z.string().min(1).optional(),
  PAYPAL_PLAN_ID_NONPROFIT_BRUTTO: z.string().min(1).optional(),
  PAYPAL_PLAN_ID_MICRO_BRUTTO: z.string().min(1).optional(),
  PAYPAL_PLAN_ID_SMALL_BRUTTO: z.string().min(1).optional(),
  PAYPAL_PLAN_ID_MEDIUM_BRUTTO: z.string().min(1).optional(),
});

export const supabaseEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z
    .string({ error: "Missing required environment variable: SUPABASE_SECRET_KEY" })
    .min(1, "SUPABASE_SECRET_KEY cannot be empty"),
});

export const miscEnvSchema = z.object({
  TURNSTILE_SECRET_KEY: z.string().min(1).optional(),
  SITE_URL: z.url().transform(trimTrailingSlashes).optional(),
  REVALIDATE_SECRET_TOKEN: z.string().min(1).optional(),
  REVENUECAT_WEBHOOK_SECRET: z.string().min(1).optional(),
});

export const serverEnvSchema = clientEnvSchema
  .extend(directusEnvSchema.shape)
  .extend(paypalEnvSchema.shape)
  .extend(supabaseEnvSchema.shape)
  .extend(miscEnvSchema.shape);

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type DirectusEnv = z.infer<typeof directusEnvSchema>;
export type PayPalEnv = z.infer<typeof paypalEnvSchema>;
export type SupabaseEnv = z.infer<typeof supabaseEnvSchema>;
export type MiscEnv = z.infer<typeof miscEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

// ============================================================================
// Odczyt i walidacja
// ============================================================================

function formatEnvErrors(error: z.ZodError): string {
  return error.issues
    .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
}

function validateGroup<T>(
  schema: z.ZodType<T>,
  raw: unknown,
  label: string,
): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const details = formatEnvErrors(parsed.error);
    console.error(
      JSON.stringify({
        message: `Invalid ${label} environment variables`,
        details,
      }),
    );
    throw new Error(`Invalid ${label} environment variables:\n${details}`);
  }
  return parsed.data;
}

function assertServerSide(fnName: string): void {
  if (typeof window !== "undefined") {
    throw new Error(`${fnName}() cannot be called on the client side`);
  }
}

function rawClientEnv(source?: Record<string, unknown>) {
  const meta = import.meta.env as Record<string, unknown>;
  const read = (key: string) =>
    emptyToUndefined(source?.[key]) ??
    emptyToUndefined(meta?.[key]) ??
    readWorkerVar(key, source);

  return {
    PUBLIC_DIRECTUS_URL: read("PUBLIC_DIRECTUS_URL"),
    PUBLIC_SUPABASE_URL: read("PUBLIC_SUPABASE_URL"),
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: read("PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    PUBLIC_MAPBOX_TOKEN: read("PUBLIC_MAPBOX_TOKEN"),
    PUBLIC_TURNSTILE_SITE_KEY: read("PUBLIC_TURNSTILE_SITE_KEY"),
    PUBLIC_SITE_URL: read("PUBLIC_SITE_URL"),
    PUBLIC_GOOGLE_TAG_ID: read("PUBLIC_GOOGLE_TAG_ID"),
  };
}

function rawDirectusEnv(source?: Record<string, unknown>) {
  return {
    DIRECTUS_URL: readWorkerVar("DIRECTUS_URL", source),
    DIRECTUS_TOKEN: readWorkerVar("DIRECTUS_TOKEN", source),
  };
}

function rawPayPalEnv(source?: Record<string, unknown>) {
  const mode = readWorkerVar("PAYPAL_MODE", source);
  return {
    PAYPAL_CLIENT_ID: readWorkerVar("PAYPAL_CLIENT_ID", source),
    PAYPAL_CLIENT_SECRET: readWorkerVar("PAYPAL_CLIENT_SECRET", source),
    // Każda wartość inna niż "production" znaczy sandbox — bezpieczniejszy domyślny wybór.
    PAYPAL_MODE: mode === "production" ? "production" : "sandbox",
    PAYPAL_SUBSCRIPTION_WEBHOOK_ID: readWorkerVar("PAYPAL_SUBSCRIPTION_WEBHOOK_ID", source),
    PAYPAL_PLAN_ID_NONPROFIT: readWorkerVar("PAYPAL_PLAN_ID_NONPROFIT", source),
    PAYPAL_PLAN_ID_MICRO: readWorkerVar("PAYPAL_PLAN_ID_MICRO", source),
    PAYPAL_PLAN_ID_SMALL: readWorkerVar("PAYPAL_PLAN_ID_SMALL", source),
    PAYPAL_PLAN_ID_MEDIUM: readWorkerVar("PAYPAL_PLAN_ID_MEDIUM", source),
    PAYPAL_PLAN_ID_NONPROFIT_BRUTTO: readWorkerVar("PAYPAL_PLAN_ID_NONPROFIT_BRUTTO", source),
    PAYPAL_PLAN_ID_MICRO_BRUTTO: readWorkerVar("PAYPAL_PLAN_ID_MICRO_BRUTTO", source),
    PAYPAL_PLAN_ID_SMALL_BRUTTO: readWorkerVar("PAYPAL_PLAN_ID_SMALL_BRUTTO", source),
    PAYPAL_PLAN_ID_MEDIUM_BRUTTO: readWorkerVar("PAYPAL_PLAN_ID_MEDIUM_BRUTTO", source),
  };
}

function rawSupabaseEnv(source?: Record<string, unknown>) {
  return {
    SUPABASE_SECRET_KEY: readWorkerVar("SUPABASE_SECRET_KEY", source),
  };
}

function rawMiscEnv(source?: Record<string, unknown>) {
  return {
    TURNSTILE_SECRET_KEY: readWorkerVar("TURNSTILE_SECRET_KEY", source),
    SITE_URL: readWorkerVar("SITE_URL", source),
    REVALIDATE_SECRET_TOKEN: readWorkerVar("REVALIDATE_SECRET_TOKEN", source),
    REVENUECAT_WEBHOOK_SECRET: readWorkerVar("REVENUECAT_WEBHOOK_SECRET", source),
  };
}

/** Zwalidowane zmienne publiczne (`PUBLIC_*`). */
export function getClientEnv(source?: Record<string, unknown>): ClientEnv {
  return validateGroup(clientEnvSchema, rawClientEnv(source), "public");
}

/** Zmienne Directusa. Wołane przez `src/lib/directus.ts` i endpointy CMS. */
export function getDirectusEnv(source?: Record<string, unknown>): DirectusEnv {
  assertServerSide("getDirectusEnv");
  return validateGroup(directusEnvSchema, rawDirectusEnv(source), "Directus");
}

/** Zmienne PayPala. Wołane przez `src/lib/paypal.ts` i `/api/paypal/*`. */
export function getPayPalEnv(source?: Record<string, unknown>): PayPalEnv {
  assertServerSide("getPayPalEnv");
  return validateGroup(paypalEnvSchema, rawPayPalEnv(source), "PayPal");
}

/** Klucz administracyjny Supabase (`SUPABASE_SECRET_KEY`). */
export function getSupabaseEnv(source?: Record<string, unknown>): SupabaseEnv {
  assertServerSide("getSupabaseEnv");
  return validateGroup(supabaseEnvSchema, rawSupabaseEnv(source), "Supabase");
}

/** Turnstile, webhooki, `SITE_URL`. */
export function getMiscEnv(source?: Record<string, unknown>): MiscEnv {
  assertServerSide("getMiscEnv");
  return validateGroup(miscEnvSchema, rawMiscEnv(source), "misc server");
}

/** Pełna diagnostyka wszystkich zmiennych naraz (tylko dla narzędzi diagnostycznych). */
export function getServerEnv(source?: Record<string, unknown>): ServerEnv {
  assertServerSide("getServerEnv");
  return validateGroup(
    serverEnvSchema,
    {
      ...rawClientEnv(source),
      ...rawDirectusEnv(source),
      ...rawPayPalEnv(source),
      ...rawSupabaseEnv(source),
      ...rawMiscEnv(source),
    },
    "server",
  );
}

/**
 * Kanoniczny adres aplikacji, bez końcowego ukośnika.
 * Kolejność: `SITE_URL` → `PUBLIC_SITE_URL` → wartość domyślna.
 */
export function getSiteUrl(
  fallback = "https://www.fairfuehrer.guide",
  source?: Record<string, unknown>,
): string {
  const raw =
    readWorkerVar("SITE_URL", source) ||
    readWorkerVar("PUBLIC_SITE_URL", source) ||
    emptyToUndefined((import.meta.env as Record<string, unknown>)?.PUBLIC_SITE_URL) ||
    fallback;
  return trimTrailingSlashes(raw);
}
