// src/lib/auth-server.ts
// Serwerowe pobieranie bieżącego zalogowanego użytkownika (wraz z profiles i partner_profiles).

import type { AstroCookies } from "astro";
import { createSupabaseServerClient } from "./supabase-server";
import type { AuthUser, PartnerProfile, Profile } from "@/types/auth";

export async function getCurrentUser(
  request: Request,
  cookies: AstroCookies,
): Promise<AuthUser | null> {
  try {
    const supabase = createSupabaseServerClient(request, cookies);
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    const { data: profile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    let partnerProfile: PartnerProfile | null = null;
    if (profile?.role === "partner") {
      const { data } = await supabase
        .from("partner_profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      partnerProfile = (data as PartnerProfile | null) ?? null;
    }

    return {
      id: user.id,
      email: user.email ?? null,
      profile: (profile as Profile | null) ?? null,
      partnerProfile,
    };
  } catch (error) {
    console.error(
      JSON.stringify({
        message: "getCurrentUser error",
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return null;
  }
}
