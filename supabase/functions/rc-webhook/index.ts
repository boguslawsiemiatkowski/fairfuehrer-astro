// RevenueCat webhook → Supabase premium sync.
//
// Receives production events from RevenueCat when a user buys, renews, extends,
// or their subscription expires — and updates `profiles.premium_until` so the
// same premium status is visible on the web.
//
// Deploy:
//   npx supabase functions deploy rc-webhook --project-ref oockmooumzncrvkrjkcc --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

interface RcEvent {
  type: string;
  id: string;
  app_user_id: string;
  original_app_user_id?: string;
  environment: "SANDBOX" | "PRODUCTION";
  expiration_at_ms?: number | null;
  product_id?: string;
  entitlement_ids?: string[] | null;
  event_timestamp_ms?: number;
}

interface RcPayload {
  api_version: string;
  event: RcEvent;
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

function isUuid(value: string | undefined | null): value is string {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function resolveSecretKey(): string | null {
  const rawKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (rawKeys) {
    try {
      const parsed = JSON.parse(rawKeys) as Record<string, string>;
      const first = Object.values(parsed)[0];
      if (typeof first === "string" && first.length > 0) return first;
    } catch (e) {
      console.warn("[rc-webhook] failed to parse SUPABASE_SECRET_KEYS:", (e as Error).message);
    }
  }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  return legacy ?? null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  // --- Auth ---------------------------------------------------------------
  const expectedToken = Deno.env.get("RC_WEBHOOK_AUTH_TOKEN");
  if (!expectedToken) {
    console.error("[rc-webhook] RC_WEBHOOK_AUTH_TOKEN secret missing");
    return new Response("Server misconfigured", { status: 500 });
  }
  const authHeader = req.headers.get("authorization") ?? "";
  const provided = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : authHeader;
  if (!constantTimeEquals(provided, expectedToken)) {
    console.warn("[rc-webhook] auth failed");
    return new Response("Unauthorized", { status: 401 });
  }

  // --- Parse payload ------------------------------------------------------
  let payload: RcPayload;
  try {
    payload = (await req.json()) as RcPayload;
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const event = payload.event;
  if (!event || !event.type || !event.app_user_id) {
    return new Response("Missing event fields", { status: 400 });
  }

  // --- Sandbox: log and skip ----------------------------------------------
  if (event.environment === "SANDBOX") {
    console.log(
      `[rc-webhook] sandbox event ignored: type=${event.type} user=${event.app_user_id} product=${event.product_id ?? "?"}`,
    );
    return new Response("OK (sandbox ignored)", { status: 200 });
  }

  // --- Skip anonymous users -----------------------------------------------
  const supabaseUserId = event.app_user_id;
  if (!isUuid(supabaseUserId)) {
    console.log(
      `[rc-webhook] anonymous user, skipping: type=${event.type} user=${supabaseUserId}`,
    );
    return new Response("OK (anonymous skipped)", { status: 200 });
  }

  // --- Compute premium_until based on event type --------------------------
  // CANCELLATION is intentionally NOT in applyEvents: user keeps paid access
  // until expiration_at_ms, and RevenueCat emits EXPIRATION separately when
  // the billing period actually ends.
  const applyEvents = new Set([
    "INITIAL_PURCHASE",
    "RENEWAL",
    "PRODUCT_CHANGE",
    "UNCANCELLATION",
    "SUBSCRIPTION_EXTENDED",
    "TEMPORARY_ENTITLEMENT_GRANT",
    "EXPIRATION",
    "NON_RENEWING_PURCHASE",
  ]);

  if (!applyEvents.has(event.type)) {
    console.log(
      `[rc-webhook] event type not handled (intentional no-op): type=${event.type} user=${supabaseUserId}`,
    );
    return new Response("OK (no-op)", { status: 200 });
  }

  if (typeof event.expiration_at_ms !== "number") {
    console.warn(
      `[rc-webhook] missing expiration_at_ms: type=${event.type} user=${supabaseUserId}`,
    );
    return new Response("Missing expiration_at_ms", { status: 400 });
  }

  const premiumUntil = new Date(event.expiration_at_ms).toISOString();

  // --- Update Supabase (only `profiles`, never `partner_profiles`) --------
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const secretKey = resolveSecretKey();
  if (!supabaseUrl || !secretKey) {
    console.error("[rc-webhook] SUPABASE_URL or SUPABASE_SECRET_KEYS/_ROLE_KEY missing");
    return new Response("Server misconfigured", { status: 500 });
  }

  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false },
  });

  const { error } = await supabase
    .from("profiles")
    .update({ premium_until: premiumUntil, updated_at: new Date().toISOString() })
    .eq("id", supabaseUserId);

  if (error) {
    console.error(
      `[rc-webhook] supabase update failed for user=${supabaseUserId} type=${event.type}:`,
      error.message,
    );
    return new Response("Database error", { status: 500 });
  }

  console.log(
    `[rc-webhook] applied: type=${event.type} user=${supabaseUserId} premium_until=${premiumUntil}`,
  );
  return new Response("OK", { status: 200 });
});
