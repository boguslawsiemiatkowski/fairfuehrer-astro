// src/pages/api/directus-upload.ts
// Streamingowy upload plików (obrazy do 15 MB, audio do 50 MB) do Directusa.
// Bezpieczny dla limitu 128 MB RAM w Cloudflare Workers: duże pliki są streamowane
// bez wczytywania całego multipart body do pamięci, z weryfikacją nagłówka MIME
// w pierwszym chunku strumienia.

import type { APIRoute } from "astro";
import { getUserFromRequest } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getDirectusEnv } from "@/lib/env";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/heic",
  "image/heif",
]);

const ALLOWED_AUDIO_TYPES = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/ogg",
  "audio/aac",
  "audio/webm",
  "audio/flac",
]);

const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB
const MULTIPART_OVERHEAD_BYTES = 1024 * 1024; // 1 MB zapasu na nagłówki multipart
const STREAM_THRESHOLD_BYTES = 10 * 1024 * 1024; // powyżej 10 MB streamujemy bez formData()
const NO_STORE = { "Cache-Control": "private, no-store" };

function extractFirstPartMimeType(headerBytes: Uint8Array): string | null {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(headerBytes);
  const match = text.match(/content-type:\s*([^\r\n;]+)/i);
  return match?.[1]?.trim().toLowerCase() ?? null;
}

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const user = await getUserFromRequest(request, cookies);
    if (!user) {
      return Response.json(
        { error: "Nicht autorisiert." },
        { status: 401, headers: NO_STORE },
      );
    }

    const rate = await checkRateLimit(`upload:${user.id}`, "upload");
    if (!rate.allowed) {
      return Response.json(
        {
          error:
            "Zu viele Uploads in kurzer Zeit. Bitte warten Sie einen Moment.",
        },
        {
          status: 429,
          headers: {
            ...NO_STORE,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        },
      );
    }

    const { DIRECTUS_URL: directusUrl, DIRECTUS_TOKEN: directusToken } =
      getDirectusEnv();
    if (!directusToken) {
      return Response.json(
        { error: "Serverkonfigurationsfehler." },
        { status: 500, headers: NO_STORE },
      );
    }

    const contentType = request.headers.get("content-type") ?? "";
    const contentLengthHeader = request.headers.get("content-length");
    const contentLength = contentLengthHeader
      ? Number.parseInt(contentLengthHeader, 10)
      : 0;

    // Twarda ochrona rozmiaru przed czytaniem body
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_AUDIO_BYTES + MULTIPART_OVERHEAD_BYTES
    ) {
      return Response.json(
        { error: "Audiodatei ist zu groß (maximal 50 MB erlaubt)." },
        { status: 413, headers: NO_STORE },
      );
    }

    // Ścieżka 1: Duże pliki (> 10 MB) — streaming bezpośrednio do Directusa z inspekcją pierwszego chunka
    if (
      contentType.toLowerCase().startsWith("multipart/form-data") &&
      request.body &&
      Number.isFinite(contentLength) &&
      contentLength > STREAM_THRESHOLD_BYTES
    ) {
      const reader = request.body.getReader();
      const firstChunkResult = await reader.read();
      if (firstChunkResult.done || !firstChunkResult.value) {
        return Response.json(
          { error: "Keine gültige Datei empfangen." },
          { status: 400, headers: NO_STORE },
        );
      }

      const firstChunk = firstChunkResult.value;
      const detectedMime = extractFirstPartMimeType(
        firstChunk.subarray(0, Math.min(firstChunk.byteLength, 4096)),
      );

      if (
        !detectedMime ||
        (!ALLOWED_IMAGE_TYPES.has(detectedMime) &&
          !ALLOWED_AUDIO_TYPES.has(detectedMime))
      ) {
        await reader.cancel().catch(() => {});
        return Response.json(
          {
            error:
              "Ungültiger Dateityp. Erlaubt sind nur Bilder (JPG, PNG, WebP, GIF, AVIF, HEIC) und Audiodateien (MP3, M4A, WAV, OGG, AAC, FLAC).",
          },
          { status: 415, headers: NO_STORE },
        );
      }

      if (
        ALLOWED_IMAGE_TYPES.has(detectedMime) &&
        contentLength > MAX_IMAGE_BYTES + MULTIPART_OVERHEAD_BYTES
      ) {
        await reader.cancel().catch(() => {});
        return Response.json(
          { error: "Bilddatei ist zu groß (maximal 15 MB erlaubt)." },
          { status: 413, headers: NO_STORE },
        );
      }

      // Składamy nowy ReadableStream zaczynający się od firstChunk, bez buforowania reszty
      let sentFirst = false;
      const forwardStream = new ReadableStream<Uint8Array>({
        async pull(controller) {
          if (!sentFirst) {
            sentFirst = true;
            controller.enqueue(firstChunk);
            return;
          }
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
          } else if (value) {
            controller.enqueue(value);
          }
        },
        cancel(reason) {
          return reader.cancel(reason);
        },
      });

      const upstreamHeaders: Record<string, string> = {
        Authorization: `Bearer ${directusToken}`,
        "Content-Type": contentType,
      };
      if (contentLengthHeader) {
        upstreamHeaders["Content-Length"] = contentLengthHeader;
      }

      const res = await fetch(`${directusUrl}/files`, {
        method: "POST",
        headers: upstreamHeaders,
        body: forwardStream,
      });

      const resText = await res.text();
      if (!res.ok) {
        console.error("Directus streaming upload failed:", res.status, resText);
        return Response.json(
          { error: "Upload zu Directus fehlgeschlagen." },
          { status: 500, headers: NO_STORE },
        );
      }

      const data = JSON.parse(resText) as { data?: { id?: string } };
      const fileId = data.data?.id;
      if (!fileId) {
        return Response.json(
          { error: "Keine Datei-ID erhalten." },
          { status: 500, headers: NO_STORE },
        );
      }

      return Response.json({ id: fileId }, { status: 201, headers: NO_STORE });
    }

    // Ścieżka 2: Standardowe pliki (≤ 10 MB) — pełna walidacja przez FormData
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return Response.json(
        { error: "Keine gültige Datei empfangen." },
        { status: 400, headers: NO_STORE },
      );
    }

    const mimeType = file.type.toLowerCase();
    const isImage = ALLOWED_IMAGE_TYPES.has(mimeType);
    const isAudio = ALLOWED_AUDIO_TYPES.has(mimeType);

    if (!isImage && !isAudio) {
      return Response.json(
        {
          error:
            "Ungültiger Dateityp. Erlaubt sind nur Bilder (JPG, PNG, WebP, GIF, AVIF, HEIC) und Audiodateien (MP3, M4A, WAV, OGG, AAC, FLAC).",
        },
        { status: 415, headers: NO_STORE },
      );
    }

    if (isImage && file.size > MAX_IMAGE_BYTES) {
      return Response.json(
        { error: "Bilddatei ist zu groß (maximal 15 MB erlaubt)." },
        { status: 413, headers: NO_STORE },
      );
    }

    if (isAudio && file.size > MAX_AUDIO_BYTES) {
      return Response.json(
        { error: "Audiodatei ist zu groß (maximal 50 MB erlaubt)." },
        { status: 413, headers: NO_STORE },
      );
    }

    const directusForm = new FormData();
    directusForm.append("file", file);

    const res = await fetch(`${directusUrl}/files`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${directusToken}`,
      },
      body: directusForm,
    });

    const resText = await res.text();
    if (!res.ok) {
      console.error("Directus upload failed:", res.status, resText);
      return Response.json(
        { error: "Upload zu Directus fehlgeschlagen." },
        { status: 500, headers: NO_STORE },
      );
    }

    if (!resText) {
      return Response.json(
        { error: "Directus hat keine ID zurückgegeben." },
        { status: 500, headers: NO_STORE },
      );
    }

    const data = JSON.parse(resText) as { data?: { id?: string } };
    const fileId = data.data?.id;
    if (!fileId) {
      return Response.json(
        { error: "Keine Datei-ID erhalten." },
        { status: 500, headers: NO_STORE },
      );
    }

    return Response.json({ id: fileId }, { status: 201, headers: NO_STORE });
  } catch (error) {
    console.error("directus-upload error:", error);
    return Response.json(
      { error: "Serverfehler." },
      { status: 500, headers: NO_STORE },
    );
  }
};
