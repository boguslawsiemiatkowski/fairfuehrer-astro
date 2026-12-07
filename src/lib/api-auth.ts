// src/lib/api-auth.ts
// Wspólny helper autoryzacji dla API route handlers (web cookies + mobile Bearer JWT).

import type { AstroCookies } from "astro";
import type { User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "./supabase-server";
import { getSupabaseAdmin } from "./supabase-admin";

export async function getUserFromRequest(
  request: Request,
  cookies: AstroCookies,
): Promise<User | null> {
  // 1. Bearer JWT z nagłówka Authorization (aplikacja mobilna)
  const authHeader = request.headers.get("Authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const admin = getSupabaseAdmin();
        const {
          data: { user },
          error,
        } = await admin.auth.getUser(token);
        if (!error && user) return user;
      } catch {
        // Fallback do ciasteczek
      }
    }
  }

  // 2. Fallback: sesja z ciasteczek (@supabase/ssr — web)
  try {
    const supabase = createSupabaseServerClient(request, cookies);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user;
  } catch {
    return null;
  }
}
