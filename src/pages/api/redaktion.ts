// src/pages/api/redaktion.ts
import type { APIRoute } from "astro";
import { getUserFromRequest } from "@/lib/api-auth";
import { sanitizeWordHtml } from "@/lib/orte-shared";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getDirectusEnv } from "@/lib/env";
import { resolveUniquePlaceSlug } from "@/lib/directus-slug";
import { createRedaktionSchema, firstZodError } from "@/lib/validations/api";

// Sehenswertes = id 1 w Directus (wymuszane serwerowo).
const SEHENSWERTES_KATEGORIE_ID = 1;
const NO_STORE = { "Cache-Control": "private, no-store" };

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const user = await getUserFromRequest(request, cookies);
    if (!user) {
      return Response.json(
        { error: "Nicht autorisiert." },
        { status: 401, headers: NO_STORE },
      );
    }

    const rate = await checkRateLimit(`redaktion:${user.id}`, "api");
    if (!rate.allowed) {
      return Response.json(
        {
          error:
            "Zu viele Einreichungen in kurzer Zeit. Bitte versuchen Sie es später erneut.",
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

    const admin = getSupabaseAdmin();
    const { data: profile } = await admin
      .from("profiles")
      .select("role, first_name, last_name")
      .eq("id", user.id)
      .single();

    if (
      !profile ||
      (profile.role !== "consumer" && profile.role !== "partner")
    ) {
      return Response.json(
        { error: "Nur für angemeldete Nutzer." },
        { status: 403, headers: NO_STORE },
      );
    }

    const parsedBody = createRedaktionSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsedBody.success) {
      return Response.json(
        { error: firstZodError(parsedBody.error) },
        { status: 400, headers: NO_STORE },
      );
    }
    const body = parsedBody.data;

    const { DIRECTUS_URL: directusUrl, DIRECTUS_TOKEN: directusToken } =
      getDirectusEnv();
    if (!directusToken) {
      return Response.json(
        { error: "Serverkonfigurationsfehler." },
        { status: 500, headers: NO_STORE },
      );
    }

    const safeBeschreibung =
      typeof body.Vollbeschreibung === "string" && body.Vollbeschreibung.trim()
        ? sanitizeWordHtml(body.Vollbeschreibung)
        : null;

    const authHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${directusToken}`,
    };

    const generatedSlug = await resolveUniquePlaceSlug(
      directusUrl,
      directusToken,
      String(body.Name).trim(),
    );

    const pinData: Record<string, unknown> = {
      Name: String(body.Name).trim(),
      slug: generatedSlug,
      Adresse: String(body.Adresse).trim(),
      Stadt: String(body.Stadt).trim(),
      Land: body.Land ?? null,
      Vollbeschreibung: safeBeschreibung,
      Kontaktperson:
        [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
        null,
      Email: user.email ?? null,
      Partner_ID: null,
      Unternehmensname: null,
      Pin_Typ: "standard",
      Bearbeitungsstatus: "ausstehend",
    };

    if (body.Breite && body.Lange) {
      pinData.location = {
        type: "Point",
        coordinates: [body.Lange, body.Breite],
      };
    }

    if (body.Titelbild) {
      pinData.Titelbild = body.Titelbild;
    }

    if (body.Audio) {
      pinData.Audio = body.Audio;
    }

    if (Array.isArray(body.Galerie) && body.Galerie.length > 0) {
      pinData.Galerie = {
        create: body.Galerie.map((fileId: string) => ({
          directus_files_id: fileId,
        })),
      };
    }

    const response = await fetch(`${directusUrl}/items/Orte`, {
      method: "POST",
      headers: authHeaders,
      body: JSON.stringify(pinData),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      console.error("Directus error (redaktion):", response.status, errText);
      return Response.json(
        { error: "Fehler beim Speichern des Pins." },
        { status: 500, headers: NO_STORE },
      );
    }

    const created = (await response.json()) as { data?: { id?: number } };
    const pinId = created.data?.id;

    if (pinId) {
      await fetch(`${directusUrl}/items/Orte_Kategorie`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          Orte_id: pinId,
          Kategorie_id: SEHENSWERTES_KATEGORIE_ID,
        }),
      });
    }

    return Response.json(
      { success: true, id: pinId },
      { status: 201, headers: NO_STORE },
    );
  } catch (error) {
    console.error("API redaktion error:", error);
    return Response.json(
      { error: "Es ist ein Serverfehler aufgetreten." },
      { status: 500, headers: NO_STORE },
    );
  }
};
