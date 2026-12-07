import type { APIRoute } from "astro";
import { getMiscEnv } from "@/lib/env";

// Directus-Flows feuern pro geändertem Datensatz. Sperrzeit pro Tag verhindert
// überflüssige Lawinen bei Massenänderungen.
const THROTTLE_MS = 5000;
const lastRevalidated = new Map<string, number>();

/**
 * Porównanie sekretów w stałym czasie (bez `node:crypto`/`Buffer`).
 * Wykorzystuje natywne `crypto.subtle.timingSafeEqual` z Cloudflare Workers,
 * z bezpiecznym fallbackiem XOR dla środowisk bez tej metody.
 */
function timingSafeStringEqual(provided: unknown, expected: string): boolean {
  if (typeof provided !== "string" || provided.length === 0) return false;
  const encoder = new TextEncoder();
  const expectedBytes = encoder.encode(expected);
  const providedBytes = encoder.encode(provided);
  if (expectedBytes.byteLength !== providedBytes.byteLength) return false;

  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: BufferSource, b: BufferSource) => boolean;
  };
  if (typeof subtle.timingSafeEqual === "function") {
    return subtle.timingSafeEqual(expectedBytes, providedBytes);
  }

  let diff = 0;
  for (let i = 0; i < expectedBytes.length; i++) {
    diff |= expectedBytes[i] ^ providedBytes[i];
  }
  return diff === 0;
}

export const POST: APIRoute = async (context) => {
  context.cache.set(false);

  try {
    const body = (await context.request.json()) as {
      secret?: unknown;
      tags?: unknown;
    };
    const { secret, tags } = body ?? {};

    const { REVALIDATE_SECRET_TOKEN: revalidateSecret } = getMiscEnv();
    if (!revalidateSecret) {
      console.error(
        JSON.stringify({ message: "REVALIDATE_SECRET_TOKEN not configured" }),
      );
      return Response.json(
        { error: "Revalidation not configured" },
        { status: 500, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (!timingSafeStringEqual(secret, revalidateSecret)) {
      return Response.json(
        { error: "Invalid secret token" },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    if (!Array.isArray(tags) || tags.length === 0) {
      return Response.json(
        { error: "Missing or empty tags array" },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const now = Date.now();
    const revalidated: string[] = [];
    const throttled: string[] = [];

    for (const tag of tags) {
      if (typeof tag !== "string" || tag.length === 0 || tag.length > 100) {
        continue;
      }
      const last = lastRevalidated.get(tag) ?? 0;
      if (now - last < THROTTLE_MS) {
        throttled.push(tag);
        continue;
      }
      lastRevalidated.set(tag, now);
      revalidated.push(tag);
    }

    if (revalidated.length > 0) {
      await context.cache.invalidate({ tags: revalidated });
      console.log(
        JSON.stringify({
          message: "Revalidated cache tags",
          tags: revalidated,
        }),
      );
    }

    if (throttled.length > 0) {
      console.log(
        JSON.stringify({
          message: "Revalidation throttled",
          throttleMs: THROTTLE_MS,
          throttled,
        }),
      );
    }

    return Response.json(
      {
        revalidated: revalidated.length > 0,
        tags: revalidated,
        throttled,
        timestamp: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Error in revalidation endpoint",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json(
      { error: "Internal server error" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
};
