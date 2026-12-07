// src/actions/index.ts
// Centralny rejestr Astro Actions (cookies + auth).
import { defineAction } from "astro:actions";
import { z } from "astro/zod";
import { authActions } from "./auth";

const cookiePreferencesSchema = z.object({
  necessary: z.boolean().default(true),
  functional: z.boolean().default(false),
  analytics: z.boolean().default(false),
});

export const server = {
  cookies: {
    save: defineAction({
      input: cookiePreferencesSchema,
      handler: async (input, context) => {
        const sanitized = {
          necessary: true,
          functional: Boolean(input.functional),
          analytics: Boolean(input.analytics),
        };

        const cookieOptions = {
          httpOnly: false,
          secure: import.meta.env.PROD,
          sameSite: "lax" as const,
          maxAge: 60 * 60 * 24 * 365,
          path: "/",
        };

        context.cookies.set(
          "cookie-preferences",
          JSON.stringify(sanitized),
          cookieOptions,
        );
        context.cookies.set("cookie-consent-given", "true", cookieOptions);

        return { ok: true, preferences: sanitized };
      },
    }),
  },
  auth: authActions,
};
