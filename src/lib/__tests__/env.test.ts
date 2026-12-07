import { describe, expect, it } from "vitest";
import {
  getClientEnv,
  getDirectusEnv,
  getPayPalEnv,
  getSiteUrl,
  getSupabaseEnv,
} from "../env";

describe("grouped environment validation (src/lib/env.ts)", () => {
  it("validates Directus env independently of PayPal or Supabase secrets", () => {
    const result = getDirectusEnv({
      DIRECTUS_URL: "https://cms.fairfuehrer.guide/",
      DIRECTUS_TOKEN: "",
    });

    expect(result.DIRECTUS_URL).toBe("https://cms.fairfuehrer.guide");
    expect(result.DIRECTUS_TOKEN).toBeUndefined();
  });

  it("defaults PAYPAL_MODE to sandbox for any value other than production", () => {
    const result = getPayPalEnv({
      PAYPAL_CLIENT_ID: "id-123",
      PAYPAL_CLIENT_SECRET: "secret-456",
      PAYPAL_MODE: "prod-typo",
    });

    expect(result.PAYPAL_MODE).toBe("sandbox");
  });

  it("validates Supabase secret independently", () => {
    const result = getSupabaseEnv({
      SUPABASE_SECRET_KEY: "sb_secret_test",
    });
    expect(result.SUPABASE_SECRET_KEY).toBe("sb_secret_test");
  });

  it("trims trailing slashes in getClientEnv and getSiteUrl", () => {
    const client = getClientEnv({
      PUBLIC_DIRECTUS_URL: "https://cms.fairfuehrer.guide///",
      PUBLIC_SUPABASE_URL: "https://abc.supabase.co/",
      PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_x",
      PUBLIC_MAPBOX_TOKEN: "pk.test",
      PUBLIC_TURNSTILE_SITE_KEY: "0x123",
    });

    expect(client.PUBLIC_DIRECTUS_URL).toBe("https://cms.fairfuehrer.guide");
    expect(client.PUBLIC_SUPABASE_URL).toBe("https://abc.supabase.co");
    expect(
      getSiteUrl("https://www.fairfuehrer.guide", {
        SITE_URL: "https://staging.fairfuehrer.guide/",
      }),
    ).toBe("https://staging.fairfuehrer.guide");
  });

  it("throws descriptive error when required group variables are missing", () => {
    expect(() =>
      getDirectusEnv({
        DIRECTUS_URL: "",
      }),
    ).toThrow(/Invalid Directus environment variables/);
  });
});
