// src/stores/auth.ts
// Nano Store stanu autentykacji użytkownika (zastępuje React AuthContext z Next.js).
// Współdzielony między niezależnymi wyspami Astro/React (np. UserMenu w Header + strony /konto).

import { atom, computed } from "nanostores";
import { isPremiumActiveForDates, type AuthUser } from "@/types/auth";

export const $authUser = atom<AuthUser | null>(null);
export const $authLoading = atom<boolean>(true);

export const $isAuthenticated = computed($authUser, (user) => user !== null);

export const $isPro = computed($authUser, (user) =>
  isPremiumActiveForDates(
    user?.profile?.premium_until,
    user?.partnerProfile?.premium_until,
  ),
);

let initPromise: Promise<void> | null = null;

/**
 * Pobiera stan zalogowania z `/api/auth/me` raz na sesję przeglądarki
 * (lub ponownie przy wymuszeniu `refreshAuth()`).
 */
export function initAuthStore(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!initPromise) {
    initPromise = refreshAuth();
  }
  return initPromise;
}

export async function refreshAuth(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const res = await fetch("/api/auth/me", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!res.ok) {
      $authUser.set(null);
      return;
    }
    const data = (await res.json()) as { user?: AuthUser | null };
    $authUser.set(data.user ?? null);
  } catch {
    $authUser.set(null);
  } finally {
    $authLoading.set(false);
  }
}

export function hydrateAuthUser(user: AuthUser | null): void {
  $authUser.set(user);
  $authLoading.set(false);
  initPromise = Promise.resolve();
}

export async function logoutUser(nextPath = "/"): Promise<void> {
  $authUser.set(null);
  if (typeof window === "undefined") return;

  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });
    const { navigate } = await import("astro:transitions/client");
    await navigate(nextPath);
  } catch {
    window.location.assign(
      `/api/auth/logout?next=${encodeURIComponent(nextPath)}`,
    );
  }
}
