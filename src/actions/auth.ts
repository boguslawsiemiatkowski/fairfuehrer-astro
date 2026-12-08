// src/actions/auth.ts
// Astro Actions dla operacji autoryzacji i zarządzania profilem użytkownika/partnera.

import { defineAction } from "astro:actions";
import { z } from "astro/zod";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getDirectusEnv, getSiteUrl } from "@/lib/env";
import { getCountry, getTaxBucket } from "@/lib/countries";
import {
  authEmailSchema,
  strongPasswordSchema,
  registerConsumerSchema,
  registerPartnerSchema,
  updateConsumerProfileSchema,
  updatePartnerProfileSchema,
  firstZodError,
} from "@/lib/validations/api";
import type { AuthResult } from "@/types/auth";

async function enforceAuthRateLimit(
  bucketPrefix: string,
  request: Request,
): Promise<AuthResult | null> {
  const ip = getClientIp(request);
  const rl = await checkRateLimit(`${bucketPrefix}:${ip}`, "auth");
  if (!rl.allowed) {
    return {
      success: false,
      error: `Zu viele Versuche. Bitte warten Sie ${rl.retryAfterSeconds} Sekunden und versuchen Sie es erneut.`,
    };
  }
  return null;
}

export const authActions = {
  loginWithEmail: defineAction({
    input: z.object({
      email: z.string().default(""),
      password: z.string().default(""),
      turnstileToken: z.string().default(""),
    }),
    handler: async ({ email: rawEmail, password, turnstileToken }, context): Promise<AuthResult> => {
      if (!rawEmail.trim() || !password) {
        return { success: false, error: "E-Mail und Passwort sind erforderlich." };
      }

      const emailParsed = authEmailSchema.safeParse(rawEmail);
      if (!emailParsed.success) {
        return { success: false, error: firstZodError(emailParsed.error) };
      }
      const email = emailParsed.data;

      const rateLimitError = await enforceAuthRateLimit("auth:login", context.request);
      if (rateLimitError) return rateLimitError;

      const remoteIp = getClientIp(context.request);
      if (!turnstileToken || !(await verifyTurnstileToken(turnstileToken, remoteIp))) {
        return {
          success: false,
          error: "Sicherheitsüberprüfung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        };
      }

      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        console.error("loginWithEmail error:", error.message);
        if (error.message.includes("Invalid login credentials")) {
          return { success: false, error: "E-Mail oder Passwort ist falsch." };
        }
        if (error.message.includes("Email not confirmed")) {
          return {
            success: false,
            error: "Bitte bestätigen Sie zuerst Ihre E-Mail-Adresse.",
          };
        }
        return {
          success: false,
          error: "Anmeldung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        };
      }

      return { success: true, redirectTo: "/konto" };
    },
  }),

  loginWithMagicLink: defineAction({
    input: z.object({
      email: z.string().default(""),
      turnstileToken: z.string().default(""),
    }),
    handler: async ({ email: rawEmail, turnstileToken }, context): Promise<AuthResult> => {
      if (!rawEmail.trim()) {
        return { success: false, error: "Bitte geben Sie Ihre E-Mail-Adresse ein." };
      }

      const emailParsed = authEmailSchema.safeParse(rawEmail);
      if (!emailParsed.success) {
        return { success: false, error: firstZodError(emailParsed.error) };
      }
      const email = emailParsed.data;

      const rateLimitError = await enforceAuthRateLimit("auth:magic", context.request);
      if (rateLimitError) return rateLimitError;

      const remoteIp = getClientIp(context.request);
      if (!turnstileToken || !(await verifyTurnstileToken(turnstileToken, remoteIp))) {
        return {
          success: false,
          error: "Sicherheitsüberprüfung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        };
      }

      const siteUrl = getSiteUrl(context.url.origin);
      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${siteUrl}/callback`,
        },
      });

      if (error) {
        console.error("loginWithMagicLink error:", error.message);
        if (error.message.includes("Signups not allowed for otp")) {
          return {
            success: false,
            error:
              "Zu dieser E-Mail-Adresse existiert noch kein Konto. Bitte registrieren Sie sich zuerst.",
          };
        }
        if (error.message.includes("security purposes") || error.status === 429) {
          return {
            success: false,
            error:
              "Aus Sicherheitsgründen können Sie nur alle 60 Sekunden einen neuen Link anfordern. Bitte warten Sie einen Moment.",
          };
        }
        return { success: false, error: "Magic Link konnte nicht gesendet werden." };
      }

      return { success: true };
    },
  }),

  resendConfirmation: defineAction({
    input: z.object({
      email: z.string().default(""),
      turnstileToken: z.string().default(""),
    }),
    handler: async ({ email: rawEmail, turnstileToken }, context): Promise<AuthResult> => {
      if (!rawEmail.trim()) {
        return { success: false, error: "Bitte geben Sie Ihre E-Mail-Adresse ein." };
      }

      const emailParsed = authEmailSchema.safeParse(rawEmail);
      if (!emailParsed.success) {
        return { success: false, error: firstZodError(emailParsed.error) };
      }
      const email = emailParsed.data;

      const rateLimitError = await enforceAuthRateLimit("auth:resend", context.request);
      if (rateLimitError) return rateLimitError;

      const remoteIp = getClientIp(context.request);
      if (!turnstileToken || !(await verifyTurnstileToken(turnstileToken, remoteIp))) {
        return {
          success: false,
          error: "Sicherheitsüberprüfung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        };
      }

      const siteUrl = getSiteUrl(context.url.origin);
      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: `${siteUrl}/callback`,
        },
      });

      if (error) {
        console.error("resendConfirmation error:", error.message);
        return { success: false, error: "Bestätigungslink konnte nicht gesendet werden." };
      }

      return { success: true };
    },
  }),

  registerConsumer: defineAction({
    input: z.object({
      email: z.string().default(""),
      username: z.string().default(""),
      password: z.string().default(""),
      confirmPassword: z.string().default(""),
      turnstileToken: z.string().default(""),
    }),
    handler: async (
      { email: rawEmail, username: rawUsername, password, confirmPassword, turnstileToken },
      context,
    ): Promise<AuthResult> => {
      if (!rawEmail.trim() || !password || !rawUsername.trim()) {
        return { success: false, error: "Alle Pflichtfelder müssen ausgefüllt werden." };
      }

      if (password !== confirmPassword) {
        return { success: false, error: "Die Passwörter stimmen nicht überein." };
      }

      const parsed = registerConsumerSchema.safeParse({
        email: rawEmail,
        username: rawUsername,
        password,
        confirmPassword,
      });
      if (!parsed.success) {
        return { success: false, error: firstZodError(parsed.error) };
      }

      const { email, username } = parsed.data;

      const rateLimitError = await enforceAuthRateLimit("auth:register", context.request);
      if (rateLimitError) return rateLimitError;

      const remoteIp = getClientIp(context.request);
      if (!turnstileToken || !(await verifyTurnstileToken(turnstileToken, remoteIp))) {
        return {
          success: false,
          error: "Sicherheitsüberprüfung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        };
      }

      const siteUrl = getSiteUrl(context.url.origin);
      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const { data: signUpData, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            role: "consumer",
            username,
          },
          emailRedirectTo: `${siteUrl}/callback`,
        },
      });

      if (error) {
        console.error("registerConsumer error:", error.message);
        if (error.message.includes("already registered")) {
          return {
            success: false,
            error: "Diese E-Mail-Adresse ist bereits registriert.",
          };
        }
        return {
          success: false,
          error: "Registrierung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        };
      }

      if (!signUpData.user?.identities || signUpData.user.identities.length === 0) {
        return {
          success: false,
          error: "Diese E-Mail-Adresse ist bereits registriert.",
        };
      }

      return { success: true, redirectTo: "/konto" };
    },
  }),

  registerPartner: defineAction({
    input: z.object({
      email: z.string().default(""),
      password: z.string().default(""),
      confirmPassword: z.string().default(""),
      firstName: z.string().default(""),
      lastName: z.string().default(""),
      companyName: z.string().default(""),
      street: z.string().default(""),
      postalCode: z.string().default(""),
      city: z.string().default(""),
      country: z.string().default("DE"),
      businessEmail: z.string().default(""),
      phone: z.string().default(""),
      taxIdValue: z.string().default(""),
      noEuVat: z.boolean().default(false),
      websiteUrl: z.string().default(""),
      turnstileToken: z.string().default(""),
    }),
    handler: async (input, context): Promise<AuthResult> => {
      if (
        !input.email.trim() ||
        !input.password ||
        !input.firstName.trim() ||
        !input.lastName.trim() ||
        !input.companyName.trim() ||
        !input.street.trim() ||
        !input.postalCode.trim() ||
        !input.city.trim()
      ) {
        return { success: false, error: "Alle Pflichtfelder müssen ausgefüllt werden." };
      }

      if (input.password !== input.confirmPassword) {
        return { success: false, error: "Die Passwörter stimmen nicht überein." };
      }

      const parsed = registerPartnerSchema.safeParse({
        email: input.email,
        password: input.password,
        confirmPassword: input.confirmPassword,
        firstName: input.firstName,
        lastName: input.lastName,
        companyName: input.companyName,
        street: input.street,
        postalCode: input.postalCode,
        city: input.city,
        country: input.country || "DE",
        businessEmail: input.businessEmail,
        phone: input.phone,
        taxIdValue: input.taxIdValue,
        noEuVat: input.noEuVat,
        websiteUrl: input.websiteUrl,
      });
      if (!parsed.success) {
        return { success: false, error: firstZodError(parsed.error) };
      }

      const {
        email,
        password,
        firstName,
        lastName,
        companyName,
        street,
        postalCode,
        city,
        country: countryCode,
        businessEmail,
        phone,
        taxIdValue: trimmedTaxId,
        noEuVat,
        websiteUrl,
      } = parsed.data;
      const taxIdValue = trimmedTaxId || null;

      const countryMeta = getCountry(countryCode);
      const taxGroup = countryMeta?.taxGroup ?? "THIRD";

      if (taxGroup === "DE" && !taxIdValue) {
        return { success: false, error: "Bitte geben Sie Ihre Steuernummer ein." };
      }
      if (taxGroup === "EU" && !noEuVat && !taxIdValue) {
        return {
          success: false,
          error:
            "Bitte geben Sie Ihre EU-USt-IdNr. ein oder aktivieren Sie die Checkbox.",
        };
      }

      const rateLimitError = await enforceAuthRateLimit(
        "auth:register-partner",
        context.request,
      );
      if (rateLimitError) return rateLimitError;

      const remoteIp = getClientIp(context.request);
      if (
        !input.turnstileToken ||
        !(await verifyTurnstileToken(input.turnstileToken, remoteIp))
      ) {
        return {
          success: false,
          error: "Sicherheitsüberprüfung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        };
      }

      const siteUrl = getSiteUrl(context.url.origin);
      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const { data: signUpData, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            role: "partner",
            first_name: firstName,
            last_name: lastName,
          },
          emailRedirectTo: `${siteUrl}/callback`,
        },
      });

      if (error) {
        console.error("registerPartner error:", error.message);
        if (error.message.includes("already registered")) {
          return {
            success: false,
            error: "Diese E-Mail-Adresse ist bereits registriert.",
          };
        }
        return {
          success: false,
          error: "Registrierung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        };
      }

      if (!signUpData.user?.identities || signUpData.user.identities.length === 0) {
        return {
          success: false,
          error: "Diese E-Mail-Adresse ist bereits registriert.",
        };
      }

      if (signUpData.user) {
        const hasEuVatId = taxGroup === "EU" && !noEuVat && Boolean(taxIdValue);
        const taxBucket = getTaxBucket(countryCode, hasEuVatId);
        const crossBorderB2c = taxBucket === "eu_no_vat";
        const vatEu = taxGroup === "EU" && !noEuVat ? taxIdValue : null;
        const taxId = taxGroup === "DE" ? taxIdValue : null;

        const admin = getSupabaseAdmin();
        const { error: upsertError } = await admin.from("partner_profiles").upsert({
          id: signUpData.user.id,
          company_name: companyName,
          street,
          postal_code: postalCode,
          city,
          country: countryCode,
          business_email: businessEmail || null,
          phone_number: phone || null,
          tax_id: taxId,
          vat_eu: vatEu,
          website_url: websiteUrl || null,
          tax_group: taxGroup,
          tax_bucket: taxBucket,
          tax_id_field_key: countryMeta?.taxIdFieldKey ?? "foreign_tax_id",
          tax_id_value: taxIdValue,
          no_eu_vat: noEuVat,
          cross_border_b2c: crossBorderB2c,
        });
        if (upsertError) {
          console.error("registerPartner upsert error:", upsertError.message);
        }
      }

      return { success: true, redirectTo: "/konto/partner" };
    },
  }),

  resetPassword: defineAction({
    input: z.object({
      email: z.string().default(""),
      turnstileToken: z.string().default(""),
    }),
    handler: async ({ email: rawEmail, turnstileToken }, context): Promise<AuthResult> => {
      if (!rawEmail.trim()) {
        return { success: false, error: "Bitte geben Sie Ihre E-Mail-Adresse ein." };
      }

      const emailParsed = authEmailSchema.safeParse(rawEmail);
      if (!emailParsed.success) {
        return { success: false, error: firstZodError(emailParsed.error) };
      }
      const email = emailParsed.data;

      const rateLimitError = await enforceAuthRateLimit("auth:reset-pw", context.request);
      if (rateLimitError) return rateLimitError;

      const remoteIp = getClientIp(context.request);
      if (!turnstileToken || !(await verifyTurnstileToken(turnstileToken, remoteIp))) {
        return {
          success: false,
          error: "Sicherheitsüberprüfung fehlgeschlagen. Bitte versuchen Sie es erneut.",
        };
      }

      const siteUrl = getSiteUrl(context.url.origin);
      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${siteUrl}/passwort-zuruecksetzen`,
      });

      if (error) {
        console.error("resetPassword error:", error.message);
        if (error.message.includes("security purposes") || error.status === 429) {
          return {
            success: false,
            error:
              "Aus Sicherheitsgründen können Sie nur alle 60 Sekunden einen neuen Link anfordern. Bitte warten Sie einen Moment.",
          };
        }
        return { success: false, error: "E-Mail konnte nicht gesendet werden." };
      }

      return { success: true };
    },
  }),

  updateEmail: defineAction({
    input: z.object({
      newEmail: z.string(),
    }),
    handler: async ({ newEmail }, context): Promise<AuthResult> => {
      const emailParsed = authEmailSchema.safeParse(newEmail);
      if (!emailParsed.success) {
        return { success: false, error: firstZodError(emailParsed.error) };
      }

      const rateLimitError = await enforceAuthRateLimit("auth:update-email", context.request);
      if (rateLimitError) return rateLimitError;

      const siteUrl = getSiteUrl(context.url.origin);
      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const { error } = await supabase.auth.updateUser(
        { email: emailParsed.data },
        { emailRedirectTo: `${siteUrl}/konto` },
      );

      if (error) {
        console.error("updateEmail error:", error.message);
        return {
          success: false,
          error: "E-Mail-Adresse konnte nicht geändert werden.",
        };
      }
      return { success: true };
    },
  }),

  updatePassword: defineAction({
    input: z.object({
      password: z.string(),
    }),
    handler: async ({ password }, context): Promise<AuthResult> => {
      const pwParsed = strongPasswordSchema.safeParse(password);
      if (!pwParsed.success) {
        return { success: false, error: firstZodError(pwParsed.error) };
      }

      const rateLimitError = await enforceAuthRateLimit("auth:update-pw", context.request);
      if (rateLimitError) return rateLimitError;

      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const { error } = await supabase.auth.updateUser({ password: pwParsed.data });

      if (error) {
        console.error("updatePassword error:", error.message);
        return {
          success: false,
          error: "Passwort konnte nicht aktualisiert werden.",
        };
      }

      return { success: true, redirectTo: "/konto" };
    },
  }),

  updateConsumerProfile: defineAction({
    input: z.object({
      username: z.string().nullish(),
      first_name: z.string().nullish(),
      last_name: z.string().nullish(),
    }),
    handler: async (data, context): Promise<AuthResult> => {
      const parsed = updateConsumerProfileSchema.safeParse(data);
      if (!parsed.success) {
        return { success: false, error: firstZodError(parsed.error) };
      }

      const rateLimitError = await enforceAuthRateLimit(
        "auth:update-consumer",
        context.request,
      );
      if (rateLimitError) return rateLimitError;

      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        return { success: false, error: "Nicht autorisiert." };
      }

      const safeUpdate: Record<string, string | null> = {};
      if (parsed.data.username !== undefined) {
        safeUpdate.username = parsed.data.username || null;
      }
      if (parsed.data.first_name !== undefined) {
        safeUpdate.first_name = parsed.data.first_name || null;
      }
      if (parsed.data.last_name !== undefined) {
        safeUpdate.last_name = parsed.data.last_name || null;
      }

      const { error } = await supabase
        .from("profiles")
        .update(safeUpdate)
        .eq("id", user.id);

      if (error) {
        console.error("updateConsumerProfile error:", error.message);
        return { success: false, error: "Profil konnte nicht gespeichert werden." };
      }

      return { success: true };
    },
  }),

  updatePartnerProfile: defineAction({
    input: z.object({
      company_name: z.string().nullish(),
      street: z.string().nullish(),
      city: z.string().nullish(),
      postal_code: z.string().nullish(),
      country: z.string().nullish(),
      website_url: z.string().nullish(),
      phone_number: z.string().nullish(),
      phone_number_2: z.string().nullish(),
      business_email: z.string().nullish(),
      tax_id: z.string().nullish(),
      vat_eu: z.string().nullish(),
      instagram_url: z.string().nullish(),
      facebook_url: z.string().nullish(),
      tiktok_url: z.string().nullish(),
      youtube_url: z.string().nullish(),
    }),
    handler: async (data, context): Promise<AuthResult> => {
      const parsed = updatePartnerProfileSchema.safeParse(data);
      if (!parsed.success) {
        return { success: false, error: firstZodError(parsed.error) };
      }

      const rateLimitError = await enforceAuthRateLimit(
        "auth:update-partner",
        context.request,
      );
      if (rateLimitError) return rateLimitError;

      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        return { success: false, error: "Nicht autorisiert." };
      }

      const safeUpdate: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(parsed.data)) {
        if (value !== undefined) {
          safeUpdate[key] = value === "" ? null : value;
        }
      }

      const touchesTaxOrCountry =
        "country" in safeUpdate || "tax_id" in safeUpdate || "vat_eu" in safeUpdate;

      if (touchesTaxOrCountry) {
        const { data: currentPartner } = await supabase
          .from("partner_profiles")
          .select("country, tax_id, vat_eu")
          .eq("id", user.id)
          .maybeSingle();

        const effectiveCountry =
          (("country" in safeUpdate
            ? safeUpdate.country
            : currentPartner?.country) as string | null) || null;
        const effectiveTaxId =
          (("tax_id" in safeUpdate
            ? safeUpdate.tax_id
            : currentPartner?.tax_id) as string | null) || null;
        const effectiveVatEu =
          (("vat_eu" in safeUpdate
            ? safeUpdate.vat_eu
            : currentPartner?.vat_eu) as string | null) || null;

        const countryMeta = getCountry(effectiveCountry);
        if (!countryMeta) {
          return {
            success: false,
            error: "Bitte wählen Sie das Land Ihres Unternehmens aus.",
          };
        }

        const taxGroup = countryMeta.taxGroup;
        if (taxGroup === "DE" && !effectiveTaxId && !effectiveVatEu) {
          return {
            success: false,
            error:
              "Für Unternehmen in Deutschland ist die Angabe einer Steuernummer oder USt-IdNr. erforderlich.",
          };
        }

        const hasEuVatId =
          taxGroup === "EU" && Boolean(effectiveVatEu && effectiveVatEu.trim().length > 0);
        const taxBucket = getTaxBucket(effectiveCountry, hasEuVatId);
        const noEuVat = taxGroup === "EU" ? !hasEuVatId : false;
        const crossBorderB2c = taxBucket === "eu_no_vat";
        const taxIdValue =
          taxGroup === "EU" ? effectiveVatEu : effectiveTaxId ?? effectiveVatEu;

        safeUpdate.tax_group = taxGroup;
        safeUpdate.tax_bucket = taxBucket;
        safeUpdate.tax_id_field_key = countryMeta.taxIdFieldKey;
        safeUpdate.tax_id_value = taxIdValue;
        safeUpdate.no_eu_vat = noEuVat;
        safeUpdate.cross_border_b2c = crossBorderB2c;
      }

      const { error } = await supabase
        .from("partner_profiles")
        .update(safeUpdate)
        .eq("id", user.id);

      if (error) {
        console.error("updatePartnerProfile error:", error.message);
        return {
          success: false,
          error: "Partnerprofil konnte nicht gespeichert werden.",
        };
      }

      // Synchronizuj Unternehmensname / Email w powiązanym pinie w Directusie (non-blocking)
      if ("company_name" in safeUpdate || "business_email" in safeUpdate) {
        try {
          const { data: partnerRow } = await supabase
            .from("partner_profiles")
            .select("pin_id")
            .eq("id", user.id)
            .maybeSingle();

          const pinId = partnerRow?.pin_id;
          if (pinId) {
            const { DIRECTUS_URL: directusUrl, DIRECTUS_TOKEN: directusToken } =
              getDirectusEnv();
            if (directusToken) {
              const directusPatch: Record<string, unknown> = {};
              if ("company_name" in safeUpdate) {
                directusPatch.Unternehmensname = safeUpdate.company_name;
              }
              if ("business_email" in safeUpdate) {
                directusPatch.Email = safeUpdate.business_email;
              }
              await fetch(`${directusUrl}/items/Orte/${pinId}`, {
                method: "PATCH",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${directusToken}`,
                },
                body: JSON.stringify(directusPatch),
                signal: AbortSignal.timeout(4000),
              });
            }
          }
        } catch (syncErr) {
          console.warn(
            "updatePartnerProfile Directus sync failed:",
            syncErr instanceof Error ? syncErr.message : String(syncErr),
          );
        }
      }

      return { success: true };
    },
  }),

  deleteAccount: defineAction({
    handler: async (_input, context): Promise<AuthResult> => {
      const supabase = createSupabaseServerClient(context.request, context.cookies);
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        return { success: false, error: "Nicht autorisiert." };
      }

      const admin = getSupabaseAdmin();
      const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
      if (deleteError) {
        console.error("deleteAccount error:", deleteError.message);
        return { success: false, error: "Konto konnte nicht gelöscht werden." };
      }

      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      return { success: true };
    },
  }),
};
