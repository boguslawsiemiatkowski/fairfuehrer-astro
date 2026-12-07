// src/pages/api/revenuecat/webhook.ts
import type { APIRoute } from "astro";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getMiscEnv } from "@/lib/env";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "private, no-store" };

const GRANT_EVENTS = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "PRODUCT_CHANGE",
  "UNCANCELLATION",
  "SUBSCRIPTION_EXTENDED",
  "TEMPORARY_ENTITLEMENT_GRANT",
]);

const REVOKE_EVENTS = new Set(["CANCELLATION", "EXPIRATION"]);

function constantTimeEquals(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

function verifySharedSecret(request: Request): boolean {
  const secret = getMiscEnv().REVENUECAT_WEBHOOK_SECRET;
  const authHeader = request.headers.get("Authorization");
  if (!secret || !authHeader) return false;
  return constantTimeEquals(`Bearer ${secret}`, authHeader);
}

async function updatePremiumUntil(
  userId: string,
  expirationMs: number | null,
): Promise<boolean> {
  const admin = getSupabaseAdmin();
  const premiumUntil = expirationMs
    ? new Date(expirationMs).toISOString()
    : null;

  const [profileRes, partnerRes] = await Promise.all([
    admin
      .from("profiles")
      .update({ premium_until: premiumUntil })
      .eq("id", userId),
    admin
      .from("partner_profiles")
      .update({ premium_until: premiumUntil })
      .eq("id", userId),
  ]);

  if (profileRes.error) {
    console.error(
      "[RC webhook] failed to update profiles.premium_until:",
      profileRes.error,
    );
    return false;
  }
  if (partnerRes.error) {
    console.error(
      "[RC webhook] failed to update partner_profiles.premium_until:",
      partnerRes.error,
    );
  }
  return true;
}

export const POST: APIRoute = async ({ request }) => {
  if (!verifySharedSecret(request)) {
    console.error("[RC webhook] invalid Authorization header");
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json(
      { error: "Invalid JSON" },
      { status: 400, headers: NO_STORE },
    );
  }

  const event = body.event as Record<string, unknown> | undefined;
  if (!event) {
    return Response.json(
      { error: "Missing event" },
      { status: 400, headers: NO_STORE },
    );
  }

  const type = event.type as string | undefined;
  const userId = event.app_user_id as string | undefined;
  const expirationMs =
    typeof event.expiration_at_ms === "number" &&
    Number.isFinite(event.expiration_at_ms)
      ? event.expiration_at_ms
      : null;

  if (!userId || !type) {
    return Response.json({ received: true }, { headers: NO_STORE });
  }

  if (!UUID_REGEX.test(userId)) {
    console.info("[RC webhook] non-UUID app_user_id ignored:", userId);
    return Response.json({ received: true }, { headers: NO_STORE });
  }

  if (GRANT_EVENTS.has(type)) {
    await updatePremiumUntil(userId, expirationMs);
  } else if (REVOKE_EVENTS.has(type)) {
    await updatePremiumUntil(userId, null);
  }

  return Response.json({ received: true }, { headers: NO_STORE });
};
