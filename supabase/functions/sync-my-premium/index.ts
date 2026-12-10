// On-demand RevenueCat → Supabase premium sync.
//
// Called by the mobile app after login/register (or purchase/restore) to
// reconcile the user's active entitlement with RevenueCat and write
// `profiles.premium_until` so the web app reflects the mobile subscription.
//
// Supports RevenueCat REST API v2 (`RC_API_V2_KEY` with read-only scope
// `customer_information:customers:read`) and seamlessly falls back to legacy
// API v1 (`RC_REST_API_KEY`) if `RC_API_V2_KEY` is not yet configured.
//
// Deploy:
//   npx supabase functions deploy sync-my-premium --project-ref oockmooumzncrvkrjkcc

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const RC_PROJECT_ID = Deno.env.get("RC_PROJECT_ID") ?? "proj6530822a";
const RC_ENTITLEMENT_ID_V2 = "entl02c810f4b7"; // fairfuehrer_pro
const RC_ENTITLEMENT_LOOKUP_V1 = "fairfuehrer_pro";

interface RcV2ActiveEntitlementsResponse {
  items?: Array<{
    entitlement_id: string;
    expires_at: number | null; // epoch ms, null = lifetime
  }>;
}

interface RcV1SubscriberResponse {
  subscriber?: {
    entitlements?: Record<
      string,
      {
        expires_date: string | null; // ISO 8601, null = lifetime
        product_identifier: string;
      }
    >;
  };
}

function resolveSecretKey(): string | null {
  const rawKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (rawKeys) {
    try {
      const parsed = JSON.parse(rawKeys) as Record<string, string>;
      const first = Object.values(parsed)[0];
      if (typeof first === "string" && first.length > 0) return first;
    } catch (e) {
      console.warn(
        "[sync-my-premium] failed to parse SUPABASE_SECRET_KEYS:",
        (e as Error).message,
      );
    }
  }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  return legacy ?? null;
}

async function fetchActiveExpiryMs(
  supabaseUserId: string,
  rcApiV2Key: string | undefined,
  rcApiV1Key: string | undefined,
): Promise<{ sawLifetime: boolean; maxExpiresAtMs: number | null } | { error: string }> {
  const now = Date.now();

  // Preferred: RevenueCat REST API v2 (scoped read-only key)
  if (rcApiV2Key) {
    const url = `https://api.revenuecat.com/v2/projects/${encodeURIComponent(RC_PROJECT_ID)}/customers/${encodeURIComponent(supabaseUserId)}/active_entitlements`;
    const resp = await fetch(url, {
      headers: {
        Authorization: `Bearer ${rcApiV2Key}`,
        Accept: "application/json",
      },
    });

    if (resp.status === 404) {
      return { sawLifetime: false, maxExpiresAtMs: null };
    }
    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      console.error(
        `[sync-my-premium] RC v2 responded ${resp.status} for user=${supabaseUserId}: ${body.slice(0, 200)}`,
      );
      return { error: "RevenueCat v2 lookup failed" };
    }

    const data = (await resp.json()) as RcV2ActiveEntitlementsResponse;
    let maxExpiresAtMs: number | null = null;
    let sawLifetime = false;

    for (const item of data.items ?? []) {
      if (item.entitlement_id !== RC_ENTITLEMENT_ID_V2) continue;
      if (item.expires_at === null) {
        sawLifetime = true;
        continue;
      }
      if (typeof item.expires_at === "number" && Number.isFinite(item.expires_at) && item.expires_at > now) {
        if (maxExpiresAtMs === null || item.expires_at > maxExpiresAtMs) {
          maxExpiresAtMs = item.expires_at;
        }
      }
    }

    return { sawLifetime, maxExpiresAtMs };
  }

  // Fallback: RevenueCat REST API v1
  if (rcApiV1Key) {
    const url = `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(supabaseUserId)}`;
    const resp = await fetch(url, {
      headers: {
        Authorization: `Bearer ${rcApiV1Key}`,
        Accept: "application/json",
      },
    });

    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      console.error(
        `[sync-my-premium] RC v1 responded ${resp.status} for user=${supabaseUserId}: ${body.slice(0, 200)}`,
      );
      return { error: "RevenueCat v1 lookup failed" };
    }

    const data = (await resp.json()) as RcV1SubscriberResponse;
    const ent = data.subscriber?.entitlements?.[RC_ENTITLEMENT_LOOKUP_V1];
    if (!ent) {
      return { sawLifetime: false, maxExpiresAtMs: null };
    }
    if (ent.expires_date === null) {
      return { sawLifetime: true, maxExpiresAtMs: null };
    }
    const ms = new Date(ent.expires_date).getTime();
    if (Number.isFinite(ms) && ms > now) {
      return { sawLifetime: false, maxExpiresAtMs: ms };
    }
    return { sawLifetime: false, maxExpiresAtMs: null };
  }

  return { error: "Missing RC_API_V2_KEY / RC_REST_API_KEY" };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const authHeader = req.headers.get("authorization") ?? "";
  const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!jwt) {
    return new Response("Missing Authorization header", { status: 401 });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const rcApiV2Key = Deno.env.get("RC_API_V2_KEY");
  const rcApiV1Key = Deno.env.get("RC_REST_API_KEY");
  const serviceKey = resolveSecretKey();
  if (!supabaseUrl || !serviceKey || (!rcApiV2Key && !rcApiV1Key)) {
    console.error(
      "[sync-my-premium] missing env: SUPABASE_URL / secret key / RC_API_V2_KEY|RC_REST_API_KEY",
    );
    return new Response("Server misconfigured", { status: 500 });
  }

  const authClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${jwt}` } },
  });
  const { data: userData, error: userError } = await authClient.auth.getUser(jwt);
  if (userError || !userData?.user) {
    console.warn("[sync-my-premium] getUser failed:", userError?.message);
    return new Response("Unauthorized", { status: 401 });
  }
  const supabaseUserId = userData.user.id;

  const lookup = await fetchActiveExpiryMs(supabaseUserId, rcApiV2Key, rcApiV1Key);
  if ("error" in lookup) {
    return new Response(lookup.error, { status: 502 });
  }

  let premiumUntil: string | null = null;
  if (lookup.sawLifetime) {
    premiumUntil = "9999-12-31T23:59:59.999Z";
  } else if (lookup.maxExpiresAtMs !== null) {
    premiumUntil = new Date(lookup.maxExpiresAtMs).toISOString();
  }

  // Only update when an active (non-expired) entitlement exists — never
  // overwrite a valid expiry with a stale/expired timestamp.
  if (!premiumUntil) {
    console.log(
      `[sync-my-premium] no active entitlement for user=${supabaseUserId} — leaving premium_until untouched`,
    );
    return new Response(
      JSON.stringify({ status: "no_active_entitlement", premium_until: null }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  const dbClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false },
  });

  const { error: updateError } = await dbClient
    .from("profiles")
    .update({ premium_until: premiumUntil, updated_at: new Date().toISOString() })
    .eq("id", supabaseUserId);

  if (updateError) {
    console.error(
      `[sync-my-premium] supabase update failed for user=${supabaseUserId}:`,
      updateError.message,
    );
    return new Response("Database error", { status: 500 });
  }

  console.log(
    `[sync-my-premium] applied for user=${supabaseUserId} premium_until=${premiumUntil}`,
  );
  return new Response(
    JSON.stringify({ status: "synced", premium_until: premiumUntil }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
});
