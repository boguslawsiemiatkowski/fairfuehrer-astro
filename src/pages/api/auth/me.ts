// src/pages/api/auth/me.ts
// Zwraca dane zalogowanego użytkownika (dla wyspy UserMenu na stronach publicznych).

import type { APIRoute } from "astro";
import { getCurrentUser } from "@/lib/auth-server";

export const GET: APIRoute = async ({ request, cookies }) => {
  try {
    const user = await getCurrentUser(request, cookies);
    return Response.json(
      { user },
      {
        status: 200,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Auth ME error",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return Response.json(
      { error: "Serverfehler" },
      {
        status: 500,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  }
};
