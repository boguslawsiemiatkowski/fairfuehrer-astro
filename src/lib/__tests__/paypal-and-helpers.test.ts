// src/lib/__tests__/paypal-and-helpers.test.ts
import { beforeEach, describe, expect, it } from "vitest";
import {
  computeNextPremiumUntil,
  isValidPayPalSubscriptionId,
} from "@/lib/paypal";
import {
  checkRateLimit,
  getClientIp,
  resetRateLimitStore,
} from "@/lib/rate-limit";
import { getCountryLabel, getTaxBucket } from "@/lib/countries";
import { isPremiumActiveForDates, resolvePremiumUntil } from "@/types/auth";

describe("PayPal helpers (src/lib/paypal.ts)", () => {
  it("waliduje format identyfikatora subskrypcji PayPal (I-XXX)", () => {
    expect(isValidPayPalSubscriptionId("I-BW452GLLEP1G")).toBe(true);
    expect(isValidPayPalSubscriptionId("i-abc12345678")).toBe(true);
    expect(isValidPayPalSubscriptionId("../evil")).toBe(false);
    expect(isValidPayPalSubscriptionId("SUB-12345678")).toBe(false);
    expect(isValidPayPalSubscriptionId(null)).toBe(false);
  });

  it("computeNextPremiumUntil dodaje 12 miesięcy od dziś przy wygasłym lub nowym koncie", () => {
    const now = new Date("2026-12-07T12:00:00.000Z");
    expect(computeNextPremiumUntil(null, now)).toBe("2027-12-07T12:00:00.000Z");
    expect(computeNextPremiumUntil("2025-06-01T00:00:00.000Z", now)).toBe(
      "2027-12-07T12:00:00.000Z",
    );
  });

  it("computeNextPremiumUntil dokłada 12 miesięcy do aktywnej daty bez utraty opłaconych dni", () => {
    const now = new Date("2026-12-07T12:00:00.000Z");
    expect(computeNextPremiumUntil("2027-06-15T00:00:00.000Z", now)).toBe(
      "2028-06-15T00:00:00.000Z",
    );
  });
});

describe("resolvePremiumUntil & isPremiumActiveForDates (src/types/auth.ts)", () => {
  const now = new Date("2026-11-02T12:00:00Z");

  it("rozpoznaje aktywne Premium niezależnie od tabeli i wybiera późniejszą datę", () => {
    expect(isPremiumActiveForDates("2027-05-01T00:00:00Z", null, now)).toBe(
      true,
    );
    expect(isPremiumActiveForDates(null, "2027-05-01T00:00:00Z", now)).toBe(
      true,
    );
    expect(isPremiumActiveForDates("2025-01-01T00:00:00Z", null, now)).toBe(
      false,
    );
    expect(
      resolvePremiumUntil("2026-01-01T00:00:00Z", "2027-09-15T00:00:00Z"),
    ).toBe("2027-09-15T00:00:00Z");
  });
});

describe("countries & tax buckets (src/lib/countries.ts)", () => {
  it("poprawnie mapuje kraje na koszyki podatkowe VAT", () => {
    expect(getCountryLabel("DE")).toBe("Deutschland");
    expect(getCountryLabel("CH")).toBe("Schweiz");
    expect(getTaxBucket("DE", false)).toBe("de");
    expect(getTaxBucket("AT", true)).toBe("eu_reverse_charge");
    expect(getTaxBucket("AT", false)).toBe("eu_no_vat");
    expect(getTaxBucket("CH", false)).toBe("third_country");
    expect(getTaxBucket("LI", false)).toBe("third_country");
  });
});

describe("rate-limit helpers (src/lib/rate-limit.ts)", () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it("odczytuje IP klienta z CF-Connecting-IP oraz X-Forwarded-For", () => {
    const reqCf = new Request("https://fairfuehrer.guide/api/test", {
      headers: {
        "CF-Connecting-IP": "203.0.113.7",
        "X-Forwarded-For": "198.51.100.1, 10.0.0.1",
      },
    });
    expect(getClientIp(reqCf)).toBe("203.0.113.7");

    const reqXff = new Request("https://fairfuehrer.guide/api/test", {
      headers: { "X-Forwarded-For": "198.51.100.1, 10.0.0.1" },
    });
    expect(getClientIp(reqXff)).toBe("198.51.100.1");
  });

  it("działa poprawnie na fallbacku in-memory w środowisku Vitest", async () => {
    const first = await checkRateLimit("test:ip-1", "upload");
    expect(first.allowed).toBe(true);
    expect(first.retryAfterSeconds).toBe(0);
  });
});
