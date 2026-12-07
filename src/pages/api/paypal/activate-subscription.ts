// src/pages/api/paypal/activate-subscription.ts
import type { APIRoute } from "astro";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  computeNextPremiumUntil,
  getPayPalAccessToken,
  getPayPalBase,
  isValidPayPalSubscriptionId,
} from "@/lib/paypal";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getDirectusEnv } from "@/lib/env";
import { resolvePremiumUntil } from "@/types/auth";

const NO_STORE = { "Cache-Control": "private, no-store" };

async function logPaymentWarning(
  context: string,
  message: string,
  digest?: string,
): Promise<void> {
  try {
    const { DIRECTUS_URL: directusUrl, DIRECTUS_TOKEN: directusToken } =
      getDirectusEnv();
    if (!directusToken) return;
    await fetch(`${directusUrl}/items/web_error_logs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${directusToken}`,
      },
      body: JSON.stringify({
        context,
        message,
        digest: digest ?? null,
        url: "/api/paypal/activate-subscription",
        user_agent: "server:paypal",
        date_created: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Logowanie błędu nigdy nie może przerwać obsługi płatności
  }
}

export const GET: APIRoute = async ({ request, cookies, url }) => {
  try {
    const clientIp = getClientIp(request);
    const rate = await checkRateLimit(`paypal:activate-sub:${clientIp}`, "api");
    if (!rate.allowed) {
      return Response.json(
        { error: "Too many requests" },
        {
          status: 429,
          headers: {
            ...NO_STORE,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        },
      );
    }

    const rawSubscriptionId = url.searchParams.get("subscription_id");
    if (!rawSubscriptionId) {
      return Response.json(
        { error: "subscription_id required" },
        { status: 400, headers: NO_STORE },
      );
    }

    if (!isValidPayPalSubscriptionId(rawSubscriptionId)) {
      return Response.json(
        { error: "Invalid subscription_id format" },
        { status: 400, headers: NO_STORE },
      );
    }
    const subscriptionId = rawSubscriptionId.toUpperCase();

    const supabase = createSupabaseServerClient(request, cookies);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401, headers: NO_STORE },
      );
    }

    const accessToken = await getPayPalAccessToken();
    const subRes = await fetch(
      `${getPayPalBase()}/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
      },
    );

    if (!subRes.ok) {
      console.error(
        "activate-subscription: PayPal fetch failed",
        await subRes.text().catch(() => ""),
      );
      return Response.json(
        { error: "Failed to fetch subscription" },
        { status: 502, headers: NO_STORE },
      );
    }

    const subscription = (await subRes.json()) as {
      status?: string;
      custom_id?: unknown;
      subscriber?: { email_address?: string };
      billing_info?: {
        last_payment?: {
          amount?: { value?: string; currency_code?: string };
          time?: string;
        };
        cycle_executions?: Array<{
          cycles_completed?: number;
          total_cycles?: number;
        }>;
      };
    };
    const status = subscription.status ?? "";

    // Dla planów 1-cyklowych (`total_cycles: 1`, bez auto-odnowienia wg AGB)
    // PayPal po pobraniu jedynej opłaty potrafi natychmiast zmienić status na `EXPIRED`.
    // Akceptujemy `EXPIRED` WYŁĄCZNIE wtedy, gdy PayPal potwierdza zrealizowaną płatność
    // (`cycles_completed >= 1` lub `last_payment.time`).
    const completedCycles = (
      subscription.billing_info?.cycle_executions ?? []
    ).reduce((sum, c) => sum + (c.cycles_completed ?? 0), 0);
    const hasCompletedPayment =
      completedCycles >= 1 ||
      Boolean(subscription.billing_info?.last_payment?.time);

    const isPaidAndValid =
      status === "ACTIVE" ||
      status === "APPROVED" ||
      (status === "EXPIRED" && hasCompletedPayment);

    if (!isPaidAndValid) {
      console.warn("activate-subscription: unexpected PayPal status", {
        subscriptionId,
        status,
        completedCycles,
        hasLastPayment: Boolean(subscription.billing_info?.last_payment?.time),
      });
      await logPaymentWarning(
        "paypal:activate-subscription",
        `Subscription ${subscriptionId} rejected with status=${status}, completedCycles=${completedCycles}`,
        status,
      );
      return Response.json(
        { error: "Subscription not active", status },
        { status: 402, headers: NO_STORE },
      );
    }

    const customId =
      typeof subscription.custom_id === "string"
        ? subscription.custom_id
        : undefined;
    const subscriberEmail = subscription.subscriber?.email_address;
    const emailMatches =
      !!subscriberEmail &&
      !!user.email &&
      subscriberEmail.toLowerCase() === user.email.toLowerCase();

    const ownedByUser = customId ? customId === user.id : emailMatches;

    const admin = getSupabaseAdmin();
    const [
      { data: existingOwner },
      { data: currentProfile },
      { data: currentPartner },
    ] = await Promise.all([
      admin
        .from("partner_profiles")
        .select("id")
        .eq("paypal_subscription_id", subscriptionId)
        .maybeSingle(),
      admin
        .from("profiles")
        .select("premium_until")
        .eq("id", user.id)
        .maybeSingle(),
      admin
        .from("partner_profiles")
        .select("premium_until, paypal_subscription_id")
        .eq("id", user.id)
        .maybeSingle(),
    ]);

    const claimedByOther = !!existingOwner && existingOwner.id !== user.id;

    if (!ownedByUser || claimedByOther) {
      console.error("activate-subscription: ownership check failed", {
        userId: user.id,
        via: customId ? "custom_id" : "email",
        ownedByUser,
        claimedByOther,
      });
      return Response.json(
        { error: "Subscription does not belong to this account" },
        { status: 403, headers: NO_STORE },
      );
    }

    const existingPremiumUntil = resolvePremiumUntil(
      currentProfile?.premium_until,
      currentPartner?.premium_until,
    );

    if (
      currentPartner?.paypal_subscription_id === subscriptionId &&
      existingPremiumUntil &&
      new Date(existingPremiumUntil).getTime() > Date.now()
    ) {
      return Response.json(
        {
          success: true,
          premium_until: existingPremiumUntil,
          subscription_status: status,
        },
        { status: 200, headers: NO_STORE },
      );
    }

    const nextPremiumUntil = computeNextPremiumUntil(existingPremiumUntil);

    const [profileUpdate, partnerUpdate] = await Promise.all([
      admin
        .from("profiles")
        .update({ premium_until: nextPremiumUntil })
        .eq("id", user.id),
      admin
        .from("partner_profiles")
        .update({
          premium_until: nextPremiumUntil,
          paypal_subscription_id: subscriptionId,
        })
        .eq("id", user.id),
    ]);

    if (profileUpdate.error) {
      console.error(
        "activate-subscription: profile update error",
        profileUpdate.error,
      );
      return Response.json(
        { error: "Failed to activate premium" },
        { status: 500, headers: NO_STORE },
      );
    }
    if (partnerUpdate.error) {
      console.error(
        "activate-subscription: partner update error",
        partnerUpdate.error,
      );
    }

    return Response.json(
      {
        success: true,
        premium_until: nextPremiumUntil,
        subscription_status: status,
      },
      { status: 200, headers: NO_STORE },
    );
  } catch (err) {
    console.error("activate-subscription error:", err);
    return Response.json(
      { error: "Internal server error" },
      { status: 500, headers: NO_STORE },
    );
  }
};
