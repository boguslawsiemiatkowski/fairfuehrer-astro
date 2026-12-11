// src/pages/api/audiopin/index.ts
import type { APIRoute } from "astro";
import { getCountryLabel } from "@/lib/countries";
import { sanitizeExternalUrl, sanitizeWordHtml } from "@/lib/orte-shared";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getDirectusEnv } from "@/lib/env";
import { resolveUniquePlaceSlug } from "@/lib/directus-slug";
import { LINK_TEXT } from "@/lib/audiopin-constants";
import { createAudiopinSchema, firstZodError } from "@/lib/validations/api";
import { isPremiumActiveForDates } from "@/types/auth";

const NO_STORE = { "Cache-Control": "private, no-store" };

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    const supabase = createSupabaseServerClient(request, cookies);
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return Response.json(
        { error: "Nicht autorisiert." },
        { status: 401, headers: NO_STORE },
      );
    }

    const rate = await checkRateLimit(`audiopin-create:${user.id}`, "api");
    if (!rate.allowed) {
      return Response.json(
        {
          error:
            "Zu viele Anfragen in kurzer Zeit. Bitte versuchen Sie es später erneut.",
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

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, first_name, last_name, premium_until")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "partner") {
      return Response.json(
        { error: "Nur für Partner." },
        { status: 403, headers: NO_STORE },
      );
    }

    const { data: partnerProfile } = await supabase
      .from("partner_profiles")
      .select(
        "company_name, country, business_email, phone_number, premium_until",
      )
      .eq("id", user.id)
      .single();

    const isPremium = isPremiumActiveForDates(
      profile.premium_until,
      partnerProfile?.premium_until,
    );

    const parsedBody = createAudiopinSchema.safeParse(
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

    const rawLinkUrl =
      typeof body.Link_URL === "string" ? body.Link_URL.trim() : "";
    const safeLinkUrl = rawLinkUrl
      ? sanitizeExternalUrl(rawLinkUrl)
      : undefined;
    if (rawLinkUrl && !safeLinkUrl) {
      return Response.json(
        { error: "Ungültige Website-URL (nur http:// oder https:// erlaubt)." },
        { status: 400, headers: NO_STORE },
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

    const trimmedName = String(body.Name ?? "").trim();
    const generatedSlug = trimmedName
      ? await resolveUniquePlaceSlug(directusUrl, directusToken, trimmedName)
      : null;

    const pinData: Record<string, unknown> = {
      Name: trimmedName,
      slug: generatedSlug,
      Adresse: String(body.Adresse).trim(),
      Stadt: String(body.Stadt).trim(),
      Land:
        body.Land ??
        (partnerProfile?.country
          ? getCountryLabel(partnerProfile.country)
          : null),
      Telefon: isPremium ? (body.Telefon ?? null) : null,
      Vollbeschreibung: safeBeschreibung,
      Link_URL: isPremium ? (safeLinkUrl ?? null) : null,
      Link_Text: isPremium && safeLinkUrl ? LINK_TEXT : null,
      Kontaktperson:
        [profile.first_name, profile.last_name].filter(Boolean).join(" ") ||
        null,
      Email: partnerProfile?.business_email ?? null,
      Partner_ID: user.id,
      Unternehmensname: partnerProfile?.company_name ?? null,
      Pin_Typ: isPremium ? "premium" : "standard",
      Bearbeitungsstatus: body.entwurf
        ? "entwurf"
        : isPremium
          ? "veroeffentlicht"
          : "ausstehend",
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

    if (isPremium && Array.isArray(body.Galerie) && body.Galerie.length > 0) {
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
      console.error("Directus error (audiopin POST):", response.status, errText);
      return Response.json(
        { error: "Fehler beim Speichern des Pins." },
        { status: 500, headers: NO_STORE },
      );
    }

    const created = (await response.json()) as { data?: { id?: number } };
    const pinId = created.data?.id;

    if (pinId) {
      const followUps: PromiseLike<unknown>[] = [
        supabase
          .from("partner_profiles")
          .update({ pin_id: pinId })
          .eq("id", user.id),
      ];

      if (Array.isArray(body.Kategorie) && body.Kategorie.length > 0) {
        followUps.push(
          fetch(`${directusUrl}/items/Orte_Kategorie`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify(
              body.Kategorie.map((kategorieId: number) => ({
                Orte_id: pinId,
                Kategorie_id: kategorieId,
              })),
            ),
          }),
        );
      }

      if (
        isPremium &&
        Array.isArray(body.Zertifizierungen) &&
        body.Zertifizierungen.length > 0
      ) {
        followUps.push(
          fetch(`${directusUrl}/items/Orte_Zertifizierungen`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify(
              body.Zertifizierungen.map((zertId: string) => ({
                Orte_id: pinId,
                Zertifizierungen_id: zertId,
              })),
            ),
          }),
        );
      }

      await Promise.all(followUps);
    }

    return Response.json(
      { success: true, id: pinId },
      { status: 201, headers: NO_STORE },
    );
  } catch (error) {
    console.error("API audiopin error:", error);
    return Response.json(
      { error: "Es ist ein Serverfehler aufgetreten." },
      { status: 500, headers: NO_STORE },
    );
  }
};
