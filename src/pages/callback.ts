// src/pages/callback.ts
// Obsługa powrotu z linku potwierdzającego e-mail, Magic Link, OAuth oraz resetu hasła.

import type { APIRoute } from "astro";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getSiteUrl } from "@/lib/env";

function getSafeRedirectPath(value: string | null, fallback = "/konto"): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return fallback;
  }
  return value;
}

export const GET: APIRoute = async ({ request, cookies, url, redirect }) => {
  const siteUrl = getSiteUrl(url.origin);
  const code = url.searchParams.get("code");
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = getSafeRedirectPath(url.searchParams.get("next"), "/konto");

  try {
    const supabase = createSupabaseServerClient(request, cookies);

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return redirect(`${siteUrl}${next}`, 302);
      }
    }

    if (token_hash && type) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash });
      if (!error) {
        if (type === "recovery") {
          return redirect(`${siteUrl}/passwort-zuruecksetzen`, 302);
        }
        const redirectPath = type === "signup" ? `${next}?confirmed=1` : next;
        return redirect(`${siteUrl}${redirectPath}`, 302);
      }

      if (type === "signup") {
        return redirect(`${siteUrl}/login?error=confirmation_expired`, 302);
      }
      if (type === "magiclink" || type === "email") {
        return redirect(`${siteUrl}/login?error=magiclink_expired`, 302);
      }
      if (type === "recovery") {
        return redirect(
          `${siteUrl}/passwort-vergessen?error=recovery_expired`,
          302,
        );
      }
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "Auth callback error",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }

  return redirect(`${siteUrl}/login?error=auth_callback_failed`, 302);
};
