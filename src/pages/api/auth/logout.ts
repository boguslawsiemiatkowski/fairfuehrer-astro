// src/pages/api/auth/logout.ts
// Czyści sesję Supabase i usuwa wszystkie ciasteczka `sb-*`, po czym przekierowuje.

import type { APIRoute } from "astro";
import { parseCookieHeader } from "@supabase/ssr";
import { createSupabaseServerClient } from "@/lib/supabase-server";

function safeRedirectPath(value: string | null): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return "/";
  }
  return value;
}

async function clearSession(
  request: Request,
  cookies: Parameters<typeof createSupabaseServerClient>[1],
) {
  try {
    const supabase = createSupabaseServerClient(request, cookies);
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // Usuniętego użytkownika nie da się wylogować po stronie Supabase — ciasteczka czyścimy poniżej.
  }

  const parsed = parseCookieHeader(request.headers.get("Cookie") ?? "");
  for (const cookie of parsed) {
    if (cookie.name.startsWith("sb-")) {
      cookies.delete(cookie.name, { path: "/" });
    }
  }
}

export const GET: APIRoute = async ({ request, cookies, url, redirect }) => {
  const target = safeRedirectPath(url.searchParams.get("next"));
  await clearSession(request, cookies);

  const response = redirect(target, 302);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
};

export const POST: APIRoute = async ({ request, cookies }) => {
  await clearSession(request, cookies);
  return Response.json(
    { success: true },
    { status: 200, headers: { "Cache-Control": "private, no-store" } },
  );
};
