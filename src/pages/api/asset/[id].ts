// src/pages/api/asset/[id].ts
// Streamingowe proxy mediów z Directusa (z obsługą Range dla audio i ścisłą walidacją MIME).
import type { APIRoute } from "astro";
import { getDirectusEnv } from "@/lib/env";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ALLOWED_MIME_PREFIXES = ["image/", "audio/"];
const ALLOWED_MIME_EXACT = new Set(["text/vtt"]);

function isAllowedAssetContentType(contentType: string): boolean {
  const normalized = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  if (normalized === "image/svg+xml") {
    return false;
  }
  if (ALLOWED_MIME_EXACT.has(normalized)) {
    return true;
  }
  return ALLOWED_MIME_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export const GET: APIRoute = async ({ params, request }) => {
  const id = params.id ?? "";

  if (!UUID_REGEX.test(id)) {
    return new Response("Ungültige Datei-ID.", { status: 400 });
  }

  const { DIRECTUS_URL: directusUrl, DIRECTUS_TOKEN: directusToken } =
    getDirectusEnv();
  if (!directusToken) {
    return new Response("Serverkonfigurationsfehler.", { status: 500 });
  }

  const upstreamHeaders: Record<string, string> = {
    Authorization: `Bearer ${directusToken}`,
  };
  const rangeHeader = request.headers.get("range");
  if (rangeHeader) {
    upstreamHeaders.Range = rangeHeader;
  }

  const upstream = await fetch(
    `${directusUrl}/assets/${encodeURIComponent(id)}`,
    { headers: upstreamHeaders },
  );

  if (!upstream.ok && upstream.status !== 206) {
    return new Response("Not found.", { status: upstream.status });
  }

  const rawContentType =
    upstream.headers.get("content-type") ?? "application/octet-stream";

  if (!isAllowedAssetContentType(rawContentType)) {
    return new Response("Nicht unterstützter Dateityp.", { status: 415 });
  }

  const headers = new Headers({
    "Content-Type": rawContentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
  });

  const contentLength = upstream.headers.get("content-length");
  if (contentLength) headers.set("Content-Length", contentLength);

  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers.set("Content-Range", contentRange);

  const acceptRanges = upstream.headers.get("accept-ranges");
  if (acceptRanges) headers.set("Accept-Ranges", acceptRanges);

  return new Response(upstream.body, {
    status: upstream.status,
    headers,
  });
};
