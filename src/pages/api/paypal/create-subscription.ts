// src/pages/api/paypal/create-subscription.ts
import type { APIRoute } from "astro";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getPayPalAccessToken, getPayPalBase } from "@/lib/paypal";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getPayPalEnv, getSiteUrl } from "@/lib/env";

const NO_STORE = { "Cache-Control": "private, no-store" };

export const POST: APIRoute = async ({ request, cookies, url }) => {
  try {
    const clientIp = getClientIp(request);
    const rate = await checkRateLimit(`paypal:create-sub:${clientIp}`, "api");
    if (!rate.allowed) {
      return Response.json(
        { error: "Too many requests. Please try again later." },
        {
          status: 429,
          headers: {
            ...NO_STORE,
            "Retry-After": String(rate.retryAfterSeconds),
          },
        },
      );
    }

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

    const [{ data: profile }, { data: partnerProfile }] = await Promise.all([
      supabase
        .from("profiles")
        .select("role, company_size")
        .eq("id", user.id)
        .single(),
      supabase
        .from("partner_profiles")
        .select("tax_bucket")
        .eq("id", user.id)
        .single(),
    ]);

    if (!profile || profile.role !== "partner") {
      return Response.json(
        { error: "Partner account required" },
        { status: 403, headers: NO_STORE },
      );
    }

    const companySize = profile.company_size as string | null;
    if (!companySize) {
      return Response.json(
        { error: "company_size not set or plan not configured" },
        { status: 400, headers: NO_STORE },
      );
    }

    const paypalEnv = getPayPalEnv();
    const planIdsNetto: Record<string, string | undefined> = {
      nonprofit: paypalEnv.PAYPAL_PLAN_ID_NONPROFIT,
      micro: paypalEnv.PAYPAL_PLAN_ID_MICRO,
      small: paypalEnv.PAYPAL_PLAN_ID_SMALL,
      medium: paypalEnv.PAYPAL_PLAN_ID_MEDIUM,
    };
    const planIdsBrutto: Record<string, string | undefined> = {
      nonprofit: paypalEnv.PAYPAL_PLAN_ID_NONPROFIT_BRUTTO,
      micro: paypalEnv.PAYPAL_PLAN_ID_MICRO_BRUTTO,
      small: paypalEnv.PAYPAL_PLAN_ID_SMALL_BRUTTO,
      medium: paypalEnv.PAYPAL_PLAN_ID_MEDIUM_BRUTTO,
    };

    const taxBucket = partnerProfile?.tax_bucket ?? "de";
    const useBrutto = taxBucket === "de" || taxBucket === "eu_no_vat";
    const planId = (useBrutto ? planIdsBrutto : planIdsNetto)[companySize];

    if (!planId) {
      return Response.json(
        { error: "company_size not set or plan not configured" },
        { status: 400, headers: NO_STORE },
      );
    }

    const siteUrl = getSiteUrl(url.origin);
    const accessToken = await getPayPalAccessToken();

    const res = await fetch(`${getPayPalBase()}/v1/billing/subscriptions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        "PayPal-Request-Id": `${user.id}-${Date.now()}`,
        Prefer: "return=representation",
      },
      body: JSON.stringify({
        plan_id: planId,
        custom_id: user.id,
        subscriber: {
          email_address: user.email,
        },
        application_context: {
          brand_name: "Fairführer",
          locale: "de-DE",
          shipping_preference: "NO_SHIPPING",
          user_action: "SUBSCRIBE_NOW",
          return_url: `${siteUrl}/konto/partner/premium?success=true`,
          cancel_url: `${siteUrl}/konto/partner/premium?cancelled=true`,
        },
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      console.error("PayPal create subscription error:", err);
      return Response.json(
        { error: "Failed to create subscription" },
        { status: 500, headers: NO_STORE },
      );
    }

    const subscription = (await res.json()) as {
      id: string;
      links?: { rel: string; href: string }[];
    };
    const approveLink = subscription.links?.find(
      (l) => l.rel === "approve",
    )?.href;

    return Response.json(
      {
        subscription_id: subscription.id,
        approve_url: approveLink,
      },
      { status: 200, headers: NO_STORE },
    );
  } catch (error) {
    console.error("create-subscription error:", error);
    return Response.json(
      { error: "Internal server error" },
      { status: 500, headers: NO_STORE },
    );
  }
};
