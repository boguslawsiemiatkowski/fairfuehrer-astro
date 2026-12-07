// src/pages/api/account-contact.ts
import type { APIRoute } from "astro";
import { getUserFromRequest } from "@/lib/api-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getDirectusEnv } from "@/lib/env";
import { accountContactSchema, firstZodError } from "@/lib/validations/api";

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

    const rate = await checkRateLimit(`account-contact:${user.id}`, "api");
    if (!rate.allowed) {
      return Response.json(
        {
          error:
            "Zu viele Nachrichten in kurzer Zeit. Bitte versuchen Sie es später erneut.",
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

    const parsedBody = accountContactSchema.safeParse(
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

    const admin = getSupabaseAdmin();
    const { data: profile } = await admin
      .from("profiles")
      .select("role, first_name, last_name, username")
      .eq("id", user.id)
      .single();

    const name =
      [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
      null;

    const response = await fetch(
      `${directusUrl}/items/account_contact_messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(directusToken && { Authorization: `Bearer ${directusToken}` }),
        },
        body: JSON.stringify({
          // Wszystkie identyfikatory ze zweryfikowanej sesji, nigdy z body.
          user_id: user.id,
          email: user.email ?? null,
          name,
          username: profile?.username ?? null,
          account_type: profile?.role ?? null,
          subject: body.subject.trim(),
          message: body.message.trim(),
          date_created: new Date().toISOString(),
        }),
      },
    );

    if (!response.ok) {
      console.error("Directus error (account-contact):", response.status);
      return Response.json(
        { error: "Fehler beim Speichern der Nachricht." },
        { status: 500, headers: NO_STORE },
      );
    }

    return Response.json({ success: true }, { status: 200, headers: NO_STORE });
  } catch (error) {
    console.error("API account-contact error:", error);
    return Response.json(
      { error: "Es ist ein Serverfehler aufgetreten." },
      { status: 500, headers: NO_STORE },
    );
  }
};
