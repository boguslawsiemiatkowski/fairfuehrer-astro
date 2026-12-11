// src/pages/api/audiopin/[id].ts
import type { APIRoute } from "astro";
import { sanitizeExternalUrl, sanitizeWordHtml } from "@/lib/orte-shared";
import { checkRateLimit } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getDirectusEnv } from "@/lib/env";
import { resolveUniquePlaceSlug } from "@/lib/directus-slug";
import { LINK_TEXT } from "@/lib/audiopin-constants";
import { firstZodError, patchAudiopinSchema } from "@/lib/validations/api";
import { isPremiumActiveForDates } from "@/types/auth";

const PIN_ID_REGEX = /^\d+$/;
const NO_STORE = { "Cache-Control": "private, no-store" };

async function fetchJunctionRows<T extends Record<string, unknown>>(
  directusUrl: string,
  directusToken: string,
  collection: "Orte_Kategorie" | "Orte_Zertifizierungen" | "Orte_files",
  pinId: string,
  fields: string,
): Promise<T[]> {
  const res = await fetch(
    `${directusUrl}/items/${collection}?filter[Orte_id][_eq]=${pinId}&fields=${fields}&limit=50`,
    { headers: { Authorization: `Bearer ${directusToken}` } },
  );
  if (!res.ok) return [];
  const json = (await res.json()) as { data?: T[] };
  return json.data ?? [];
}

async function fetchJunctionIds(
  directusUrl: string,
  directusToken: string,
  collection: "Orte_Kategorie" | "Orte_Zertifizierungen" | "Orte_files",
  pinId: string,
): Promise<number[]> {
  const rows = await fetchJunctionRows<{ id: number }>(
    directusUrl,
    directusToken,
    collection,
    pinId,
    "id",
  );
  return rows.map((row) => row.id);
}

async function syncJunctionCollection(
  directusUrl: string,
  directusToken: string,
  collection: "Orte_Kategorie" | "Orte_Zertifizierungen",
  pinId: string,
  fkField: "Kategorie_id" | "Zertifizierungen_id",
  desiredValues: (number | string)[],
): Promise<boolean> {
  const existing = await fetchJunctionRows<{
    id: number;
    Kategorie_id?: number;
    Zertifizierungen_id?: string;
  }>(directusUrl, directusToken, collection, pinId, `id,${fkField}`);

  const uniqueDesired = [...new Set(desiredValues.map((v) => String(v)))];
  const existingValues = existing.map((row) => String(row[fkField] ?? ""));

  // Jeśli lista (i jej kolejność) nie uległa zmianie, nie dotykamy tabeli łączącej
  if (
    uniqueDesired.length === existingValues.length &&
    uniqueDesired.every((val, idx) => val === existingValues[idx])
  ) {
    return false;
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${directusToken}`,
  };

  // Najpierw usuwamy stare powiązania w osobnym żądaniu, aby uniknąć kolizji UNIQUE (Orte_id, fkField)
  if (existing.length > 0) {
    const delRes = await fetch(`${directusUrl}/items/${collection}`, {
      method: "DELETE",
      headers,
      body: JSON.stringify(existing.map((row) => row.id)),
    });
    if (!delRes.ok) {
      const errText = await delRes.text().catch(() => "");
      throw new Error(
        `Directus DELETE ${collection} error (${delRes.status}): ${errText}`,
      );
    }
  }

  // Następnie wstawiamy nowe powiązania w dokładnej kolejności wybranej przez użytkownika
  for (const val of uniqueDesired) {
    const createRes = await fetch(`${directusUrl}/items/${collection}`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        Orte_id: Number(pinId),
        [fkField]: fkField === "Kategorie_id" ? Number(val) : String(val),
      }),
    });
    if (!createRes.ok) {
      const errText = await createRes.text().catch(() => "");
      throw new Error(
        `Directus POST ${collection} error (${createRes.status}): ${errText}`,
      );
    }
  }

  return true;
}

export const PATCH: APIRoute = async ({ params, request, cookies }) => {
  try {
    const pinId = params.id ?? "";

    if (!PIN_ID_REGEX.test(pinId)) {
      return Response.json(
        { error: "Ungültige Pin-ID." },
        { status: 400, headers: NO_STORE },
      );
    }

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

    const rate = await checkRateLimit(`audiopin-patch:${user.id}`, "api");
    if (!rate.allowed) {
      return Response.json(
        {
          error:
            "Zu viele Änderungen in kurzer Zeit. Bitte warten Sie einen Moment.",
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

    const [{ data: profile }, { data: partnerProfile }] = await Promise.all([
      supabase
        .from("profiles")
        .select("premium_until")
        .eq("id", user.id)
        .single(),
      supabase
        .from("partner_profiles")
        .select("pin_id, premium_until")
        .eq("id", user.id)
        .single(),
    ]);

    const isPremium = isPremiumActiveForDates(
      profile?.premium_until,
      partnerProfile?.premium_until,
    );

    if (String(partnerProfile?.pin_id) !== String(pinId)) {
      return Response.json(
        { error: "Zugriff verweigert." },
        { status: 403, headers: NO_STORE },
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

    let istEntwurf = false;
    let existingSlug: string | null = null;
    let existingName: string | null = null;
    const statusRes = await fetch(
      `${directusUrl}/items/Orte/${pinId}?fields=Bearbeitungsstatus,slug,Name`,
      { headers: { Authorization: `Bearer ${directusToken}` } },
    );
    if (statusRes.ok) {
      const statusJson = (await statusRes.json()) as {
        data?: {
          Bearbeitungsstatus?: string;
          slug?: string | null;
          Name?: string | null;
        };
      };
      istEntwurf = statusJson.data?.Bearbeitungsstatus === "entwurf";
      existingSlug = statusJson.data?.slug?.trim() || null;
      existingName = statusJson.data?.Name?.trim() || null;
    }

    if (!isPremium && !istEntwurf) {
      return Response.json(
        { error: "Premium erforderlich." },
        { status: 403, headers: NO_STORE },
      );
    }

    const parsedBody = patchAudiopinSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsedBody.success) {
      return Response.json(
        { error: firstZodError(parsedBody.error) },
        { status: 400, headers: NO_STORE },
      );
    }
    const body = parsedBody.data;

    const allowedFields = [
      "Name",
      "Adresse",
      "Stadt",
      "Land",
      ...(isPremium ? (["Telefon", "Link_URL"] as const) : ([] as const)),
      "Vollbeschreibung",
      "Titelbild",
      "Audio",
      "location",
    ] as const;

    const patchData: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        patchData[field] = body[field];
      }
    }

    if ("Vollbeschreibung" in patchData) {
      patchData.Vollbeschreibung =
        typeof patchData.Vollbeschreibung === "string" &&
        patchData.Vollbeschreibung.trim()
          ? sanitizeWordHtml(patchData.Vollbeschreibung)
          : null;
    }

    if (isPremium && body.Link_URL !== undefined) {
      const rawUrl =
        typeof body.Link_URL === "string" ? body.Link_URL.trim() : "";
      const safeUrl = rawUrl ? sanitizeExternalUrl(rawUrl) : undefined;
      if (rawUrl && !safeUrl) {
        return Response.json(
          {
            error: "Ungültige Website-URL (nur http:// oder https:// erlaubt).",
          },
          { status: 400, headers: NO_STORE },
        );
      }
      patchData.Link_URL = safeUrl ?? null;
      patchData.Link_Text = safeUrl ? LINK_TEXT : null;
    }

    const [katChanged, zertChanged] = await Promise.all([
      Array.isArray(body.Kategorie)
        ? syncJunctionCollection(
            directusUrl,
            directusToken,
            "Orte_Kategorie",
            pinId,
            "Kategorie_id",
            body.Kategorie.map((id: number) => Number(id)),
          )
        : Promise.resolve(false),
      isPremium && Array.isArray(body.Zertifizierungen)
        ? syncJunctionCollection(
            directusUrl,
            directusToken,
            "Orte_Zertifizierungen",
            pinId,
            "Zertifizierungen_id",
            body.Zertifizierungen.map((id: string) => String(id)),
          )
        : Promise.resolve(false),
    ]);
    const junctionsUpdated = katChanged || zertChanged;

    if (isPremium && Array.isArray(body.Galerie_add) && body.Galerie_add.length > 0) {
      patchData.Galerie = {
        create: body.Galerie_add.map((fileId: string) => ({
          directus_files_id: String(fileId),
        })),
      };
    }

    if (Array.isArray(body.Galerie_delete) && body.Galerie_delete.length > 0) {
      const ownGalleryJunctionIds = new Set(
        await fetchJunctionIds(directusUrl, directusToken, "Orte_files", pinId),
      );
      const validDeletes = body.Galerie_delete
        .map(Number)
        .filter((id: number) => ownGalleryJunctionIds.has(id));
      if (validDeletes.length > 0) {
        patchData.Galerie = {
          ...((patchData.Galerie as object) ?? {}),
          delete: validDeletes,
        };
      }
    }

    if (
      Object.keys(patchData).length === 0 &&
      !junctionsUpdated &&
      body.publish !== true &&
      body.unpublish !== true
    ) {
      return Response.json(
        { error: "Keine Änderungen." },
        { status: 400, headers: NO_STORE },
      );
    }

    if (isPremium) {
      patchData.Pin_Typ = "premium";
    }

    if (body.unpublish === true) {
      patchData.Bearbeitungsstatus = "entwurf";
    } else if (!istEntwurf) {
      patchData.Bearbeitungsstatus = "veroeffentlicht";
    } else if (body.publish === true) {
      patchData.Bearbeitungsstatus = isPremium
        ? "veroeffentlicht"
        : "ausstehend";
    }

    // Upewnij się, że pin zawsze ma poprawny `slug`:
    // - jeśli w Directusie `slug` jest pusty, generujemy go z nowej lub istniejącej nazwy,
    // - jeśli pin jest jeszcze szkicem i zmieniono nazwę, aktualizujemy `slug` do nowej nazwy.
    const effectiveName =
      (typeof patchData.Name === "string" ? patchData.Name.trim() : null) ||
      existingName;
    if (
      effectiveName &&
      (!existingSlug || (istEntwurf && typeof patchData.Name === "string"))
    ) {
      patchData.slug = await resolveUniquePlaceSlug(
        directusUrl,
        directusToken,
        effectiveName,
        pinId,
      );
    }

    const response = await fetch(`${directusUrl}/items/Orte/${pinId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${directusToken}`,
      },
      body: JSON.stringify(patchData),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      console.error("Directus PATCH error:", response.status, errText);
      return Response.json(
        { error: "Fehler beim Aktualisieren." },
        { status: 500, headers: NO_STORE },
      );
    }

    const updated = (await response.json()) as { data?: unknown };
    return Response.json(
      { success: true, data: updated.data },
      { status: 200, headers: NO_STORE },
    );
  } catch (error) {
    console.error("PATCH audiopin error:", error);
    return Response.json(
      { error: "Es ist ein Serverfehler aufgetreten." },
      { status: 500, headers: NO_STORE },
    );
  }
};

export const GET: APIRoute = async ({ params, request, cookies }) => {
  try {
    const pinId = params.id ?? "";

    if (!PIN_ID_REGEX.test(pinId)) {
      return Response.json(
        { error: "Ungültige Pin-ID." },
        { status: 400, headers: NO_STORE },
      );
    }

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

    const { data: partnerProfile } = await supabase
      .from("partner_profiles")
      .select("pin_id, premium_until")
      .eq("id", user.id)
      .single();

    if (String(partnerProfile?.pin_id) !== String(pinId)) {
      return Response.json(
        { error: "Zugriff verweigert." },
        { status: 403, headers: NO_STORE },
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

    const fields = [
      "id",
      "Name",
      "slug",
      "Adresse",
      "Stadt",
      "Land",
      "Telefon",
      "Vollbeschreibung",
      "Link_URL",
      "Link_Text",
      "Titelbild",
      "Audio",
      "Pin_Typ",
      "Bearbeitungsstatus",
      "location",
      "Kategorie.Kategorie_id",
      "Zertifizierungen.Zertifizierungen_id",
    ].join(",");

    const [pinResponse, galerieResponse] = await Promise.all([
      fetch(`${directusUrl}/items/Orte/${pinId}?fields=${fields}`, {
        headers: { Authorization: `Bearer ${directusToken}` },
      }),
      fetch(
        `${directusUrl}/items/Orte_files?filter[Orte_id][_eq]=${pinId}&fields=id,directus_files_id&limit=20`,
        { headers: { Authorization: `Bearer ${directusToken}` } },
      ),
    ]);

    if (!pinResponse.ok) {
      if (pinResponse.status === 404) {
        await supabase
          .from("partner_profiles")
          .update({ pin_id: null })
          .eq("id", user.id);
      }
      return Response.json(
        { error: "Pin nicht gefunden." },
        { status: 404, headers: NO_STORE },
      );
    }

    const pinData = (await pinResponse.json()) as {
      data?: Record<string, unknown>;
    };
    const galerieData = galerieResponse.ok
      ? ((await galerieResponse.json()) as {
          data?: { id: number; directus_files_id: string }[];
        })
      : { data: [] };

    return Response.json(
      {
        ...(pinData.data ?? {}),
        Galerie: galerieData.data ?? [],
      },
      { status: 200, headers: NO_STORE },
    );
  } catch (error) {
    console.error("GET audiopin error:", error);
    return Response.json(
      { error: "Es ist ein Serverfehler aufgetreten." },
      { status: 500, headers: NO_STORE },
    );
  }
};

export const DELETE: APIRoute = async ({ params, request, cookies }) => {
  try {
    const pinId = params.id ?? "";

    if (!PIN_ID_REGEX.test(pinId)) {
      return Response.json(
        { error: "Ungültige Pin-ID." },
        { status: 400, headers: NO_STORE },
      );
    }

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

    const rate = await checkRateLimit(`audiopin-delete:${user.id}`, "api");
    if (!rate.allowed) {
      return Response.json(
        {
          error:
            "Zu viele Anfragen in kurzer Zeit. Bitte warten Sie einen Moment.",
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

    const { data: partnerProfile } = await supabase
      .from("partner_profiles")
      .select("pin_id")
      .eq("id", user.id)
      .single();

    if (String(partnerProfile?.pin_id) !== String(pinId)) {
      return Response.json(
        { error: "Zugriff verweigert." },
        { status: 403, headers: NO_STORE },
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

    const authHeaders = { Authorization: `Bearer ${directusToken}` };

    // 1. Zbierz wszystkie powiązane pliki (Titelbild, Audio, Galerie) i rekordy łączące przed usunięciem
    const [pinRes, galerieRes, katIds, zertIds] = await Promise.all([
      fetch(`${directusUrl}/items/Orte/${pinId}?fields=Titelbild,Audio`, {
        headers: authHeaders,
      }),
      fetch(
        `${directusUrl}/items/Orte_files?filter[Orte_id][_eq]=${pinId}&fields=id,directus_files_id&limit=50`,
        { headers: authHeaders },
      ),
      fetchJunctionIds(directusUrl, directusToken, "Orte_Kategorie", pinId),
      fetchJunctionIds(
        directusUrl,
        directusToken,
        "Orte_Zertifizierungen",
        pinId,
      ),
    ]);

    const fileIds = new Set<string>();
    if (pinRes.ok) {
      const pinJson = (await pinRes.json()) as {
        data?: { Titelbild?: string | null; Audio?: string | null };
      };
      if (pinJson.data?.Titelbild) fileIds.add(pinJson.data.Titelbild);
      if (pinJson.data?.Audio) fileIds.add(pinJson.data.Audio);
    }

    const galerieJunctionIds: number[] = [];
    if (galerieRes.ok) {
      const galerieJson = (await galerieRes.json()) as {
        data?: { id: number; directus_files_id?: string | null }[];
      };
      for (const row of galerieJson.data ?? []) {
        galerieJunctionIds.push(row.id);
        if (row.directus_files_id) fileIds.add(row.directus_files_id);
      }
    }

    // 2. Usuń rekordy w tabelach łączących (best-effort)
    const deleteJunctionBatch = async (collection: string, ids: number[]) => {
      if (ids.length === 0) return;
      await fetch(`${directusUrl}/items/${collection}`, {
        method: "DELETE",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify(ids),
      }).catch(() => {});
    };

    await Promise.all([
      deleteJunctionBatch("Orte_Kategorie", katIds),
      deleteJunctionBatch("Orte_Zertifizierungen", zertIds),
      deleteJunctionBatch("Orte_files", galerieJunctionIds),
    ]);

    // 3. Usuń sam wpis Orte w Directusie
    const deletePinRes = await fetch(`${directusUrl}/items/Orte/${pinId}`, {
      method: "DELETE",
      headers: authHeaders,
    });

    if (!deletePinRes.ok && deletePinRes.status !== 404) {
      const errText = await deletePinRes.text().catch(() => "");
      console.error(
        "Directus DELETE audiopin error:",
        deletePinRes.status,
        errText,
      );
      return Response.json(
        { error: "Fehler beim Löschen des Audiopins." },
        { status: 500, headers: NO_STORE },
      );
    }

    // 4. Trwale usuń powiązane pliki (Titelbild, Audio, Galerie) z Directus Files
    await Promise.all(
      [...fileIds].map((fileId) =>
        fetch(`${directusUrl}/files/${fileId}`, {
          method: "DELETE",
          headers: authHeaders,
        }).catch(() => {}),
      ),
    );

    // 5. Wyczyść referencję pin_id w Supabase partner_profiles
    await supabase
      .from("partner_profiles")
      .update({ pin_id: null })
      .eq("id", user.id);

    return Response.json({ success: true }, { status: 200, headers: NO_STORE });
  } catch (error) {
    console.error("DELETE audiopin error:", error);
    return Response.json(
      { error: "Es ist ein Serverfehler aufgetreten." },
      { status: 500, headers: NO_STORE },
    );
  }
};
