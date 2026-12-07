// src/pages/api/paypal/subscription-webhook.ts
import type { APIRoute } from "astro";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getPayPalEnv } from "@/lib/env";
import {
  computeNextPremiumUntil,
  getPayPalAccessToken,
  getPayPalBase,
  getPayPalConfig,
} from "@/lib/paypal";
import { resolvePremiumUntil } from "@/types/auth";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE = { "Cache-Control": "private, no-store" };

interface PayPalSubscriptionEvent {
  event_type: string;
  resource?: {
    id?: unknown;
    custom_id?: unknown;
    custom?: unknown;
    billing_agreement_id?: unknown;
    subscriber?: { email_address?: unknown };
  };
}

async function verifyWebhookSignature(
  rawBody: string,
  headers: Record<string, string>,
): Promise<boolean> {
  const webhookId = getPayPalEnv().PAYPAL_SUBSCRIPTION_WEBHOOK_ID;
  if (!webhookId) {
    console.error("PAYPAL_SUBSCRIPTION_WEBHOOK_ID not configured");
    return false;
  }

  try {
    const accessToken = await getPayPalAccessToken();

    const verifyRes = await fetch(
      `${getPayPalBase()}/v1/notifications/verify-webhook-signature`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          auth_algo: headers["paypal-auth-algo"],
          cert_url: headers["paypal-cert-url"],
          client_id: getPayPalConfig().client_id,
          webhook_id: webhookId,
          webhook_event: JSON.parse(rawBody),
          transmission_id: headers["paypal-transmission-id"],
          transmission_sig: headers["paypal-transmission-sig"],
          transmission_time: headers["paypal-transmission-time"],
        }),
      },
    );
    if (!verifyRes.ok) return false;
    const { verification_status } = (await verifyRes.json()) as {
      verification_status?: string;
    };
    return verification_status === "SUCCESS";
  } catch (err) {
    console.error("Subscription webhook verification error:", err);
    return false;
  }
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function getSubscriptionId(event: PayPalSubscriptionEvent): string | undefined {
  const resource = event.resource ?? {};
  if (event.event_type === "PAYMENT.SALE.COMPLETED") {
    return asString(resource.billing_agreement_id)?.toUpperCase();
  }
  return asString(resource.id)?.toUpperCase();
}

async function findUserIdByEmail(email: string): Promise<string | null> {
  const admin = getSupabaseAdmin();
  const perPage = 1000;
  const maxPages = 100;
  const needle = email.toLowerCase();

  for (let page = 1; page <= maxPages; page++) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error || !data) {
      console.error("subscription-webhook: listUsers failed:", error);
      return null;
    }

    const match = data.users.find((u) => u.email?.toLowerCase() === needle);
    if (match) return match.id;

    if (data.users.length < perPage) return null;
  }

  console.error("subscription-webhook: listUsers exceeded maxPages");
  return null;
}

type Resolution = {
  userId: string;
  via: "custom_id" | "subscription_id" | "email";
};

async function resolveUserId(
  event: PayPalSubscriptionEvent,
): Promise<Resolution | null> {
  const resource = event.resource ?? {};

  const customId = asString(resource.custom_id) ?? asString(resource.custom);
  if (customId && UUID_RE.test(customId)) {
    return { userId: customId, via: "custom_id" };
  }

  const subscriptionId = getSubscriptionId(event);
  if (subscriptionId) {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("partner_profiles")
      .select("id")
      .eq("paypal_subscription_id", subscriptionId)
      .maybeSingle();

    if (error) {
      console.error("subscription-webhook: subscription lookup failed:", error);
    } else if (data?.id) {
      return { userId: data.id, via: "subscription_id" };
    }
  }

  const email = asString(resource.subscriber?.email_address);
  if (email) {
    const userId = await findUserIdByEmail(email);
    if (userId) return { userId, via: "email" };
  }

  return null;
}

async function applySubscriptionChange(
  userId: string,
  subscriptionId: string | undefined,
  action: "grant" | "revoke",
): Promise<boolean> {
  const admin = getSupabaseAdmin();

  if (action === "revoke") {
    const [profileRes, partnerRes] = await Promise.all([
      admin.from("profiles").update({ premium_until: null }).eq("id", userId),
      admin
        .from("partner_profiles")
        .update({ premium_until: null })
        .eq("id", userId),
    ]);
    return !profileRes.error && !partnerRes.error;
  }

  const [{ data: currentProfile }, { data: currentPartner }] =
    await Promise.all([
      admin
        .from("profiles")
        .select("premium_until")
        .eq("id", userId)
        .maybeSingle(),
      admin
        .from("partner_profiles")
        .select("premium_until, paypal_subscription_id")
        .eq("id", userId)
        .maybeSingle(),
    ]);

  const existingPremiumUntil = resolvePremiumUntil(
    currentProfile?.premium_until,
    currentPartner?.premium_until,
  );

  if (
    subscriptionId &&
    currentPartner?.paypal_subscription_id === subscriptionId &&
    existingPremiumUntil &&
    new Date(existingPremiumUntil).getTime() > Date.now()
  ) {
    return true;
  }

  const nextPremiumUntil = computeNextPremiumUntil(existingPremiumUntil);

  const [profileRes, partnerRes] = await Promise.all([
    admin
      .from("profiles")
      .update({ premium_until: nextPremiumUntil })
      .eq("id", userId),
    admin
      .from("partner_profiles")
      .update({
        premium_until: nextPremiumUntil,
        ...(subscriptionId ? { paypal_subscription_id: subscriptionId } : {}),
      })
      .eq("id", userId),
  ]);

  if (profileRes.error) {
    console.error(
      "subscription-webhook: profiles update failed:",
      profileRes.error,
    );
  }
  if (partnerRes.error) {
    console.error(
      "subscription-webhook: partner_profiles update failed:",
      partnerRes.error,
    );
  }

  return !profileRes.error && !partnerRes.error;
}

export const POST: APIRoute = async ({ request }) => {
  const rawBody = await request.text();

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const isVerified = await verifyWebhookSignature(rawBody, headers);
  if (!isVerified) {
    console.error("subscription-webhook: invalid signature");
    return Response.json(
      { error: "Invalid signature" },
      { status: 401, headers: NO_STORE },
    );
  }

  let event: PayPalSubscriptionEvent;
  try {
    event = JSON.parse(rawBody) as PayPalSubscriptionEvent;
  } catch {
    return Response.json(
      { error: "Invalid JSON" },
      { status: 400, headers: NO_STORE },
    );
  }

  const isGrant =
    event.event_type === "BILLING.SUBSCRIPTION.ACTIVATED" ||
    event.event_type === "BILLING.SUBSCRIPTION.RENEWED" ||
    event.event_type === "PAYMENT.SALE.COMPLETED";

  const isRevoke =
    event.event_type === "BILLING.SUBSCRIPTION.CANCELLED" ||
    event.event_type === "BILLING.SUBSCRIPTION.SUSPENDED";

  if (event.event_type === "BILLING.SUBSCRIPTION.EXPIRED") {
    console.info(
      "subscription-webhook: subscription expired — premium_until bleibt unverändert",
      { subscriptionId: getSubscriptionId(event) },
    );
    return Response.json({ received: true }, { headers: NO_STORE });
  }

  if (!isGrant && !isRevoke) {
    return Response.json({ received: true }, { headers: NO_STORE });
  }

  const subscriptionId = getSubscriptionId(event);

  if (event.event_type === "PAYMENT.SALE.COMPLETED" && !subscriptionId) {
    console.info(
      "subscription-webhook: sale without billing_agreement_id — ignored",
    );
    return Response.json({ received: true }, { headers: NO_STORE });
  }

  const resolved = await resolveUserId(event);

  if (!resolved) {
    console.error(
      `subscription-webhook: user not resolved for ${event.event_type}`,
      { subscriptionId },
    );
    return Response.json({ received: true }, { headers: NO_STORE });
  }

  const ok = await applySubscriptionChange(
    resolved.userId,
    subscriptionId,
    isGrant ? "grant" : "revoke",
  );

  console.info(
    `subscription-webhook: ${event.event_type} -> ${isGrant ? "granted" : "revoked"} ` +
      `for ${resolved.userId} (via ${resolved.via}, ok=${ok})`,
  );

  return Response.json({ received: true }, { headers: NO_STORE });
};
