// src/lib/konto-guard.ts
// Serwerowa straż dostępu dla chronionych tras /konto/*.
// Zwraca zalogowanego użytkownika (AuthUser) albo ścieżkę przekierowania.

import type { AstroCookies } from "astro";
import { getCurrentUser } from "./auth-server";
import type { AuthUser } from "@/types/auth";

export type KontoGuardResult = { user: AuthUser } | { redirect: string };

export async function requireKontoUser(
  request: Request,
  cookies: AstroCookies,
  requiredRole?: "partner" | "consumer",
): Promise<KontoGuardResult> {
  const user = await getCurrentUser(request, cookies);
  if (!user) {
    // Wyczyść ewentualne przeterminowane ciasteczka sesji, aby uniknąć pętli przekierowań
    return { redirect: "/api/auth/logout?next=/login" };
  }

  const isPartner = user.profile?.role === "partner";

  if (requiredRole === "partner" && !isPartner) {
    return { redirect: "/konto/reisender/profil" };
  }
  if (requiredRole === "consumer" && isPartner) {
    return { redirect: "/konto/partner/profil" };
  }

  return { user };
}
