// src/lib/__tests__/validations.test.ts
import { describe, expect, it } from "vitest";
import {
  accountContactSchema,
  createAudiopinSchema,
  createRedaktionSchema,
  errorReportSchema,
  firstZodError,
  patchAudiopinSchema,
  strongPasswordSchema,
  updateConsumerProfileSchema,
  updatePartnerProfileSchema,
} from "@/lib/validations/api";

const VALID_UUID = "739e98a6-b5b7-4ed2-ab94-2eb2f9440104";

describe("API Zod Schemas (src/lib/validations/api.ts)", () => {
  describe("createAudiopinSchema", () => {
    it("akzeptiert gültige Pin-Daten eines Partners", () => {
      const parsed = createAudiopinSchema.safeParse({
        Name: "  Hofladen Sonnenschein ",
        Adresse: "Hauptstraße 12",
        Stadt: "Überlingen",
        Vollbeschreibung: "<p>Frisches Obst und Gemüse aus der Region.</p>",
        Link_URL: "https://hofladen-sonnenschein.de",
        Breite: 47.766,
        Lange: 9.159,
        Titelbild: VALID_UUID,
        Galerie: [VALID_UUID],
        Kategorie: [2, 3],
        Zertifizierungen: [VALID_UUID],
      });

      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data.Name).toBe("Hofladen Sonnenschein");
      }
    });

    it("lehnt fehlende Pflichtfelder und zu lange Beschreibungen ab", () => {
      const missingName = createAudiopinSchema.safeParse({
        Name: "   ",
        Adresse: "Hauptstraße 1",
        Stadt: "Konstanz",
      });
      expect(missingName.success).toBe(false);
      if (!missingName.success) {
        expect(firstZodError(missingName.error)).toBe(
          "Name, Adresse und Stadt sind erforderlich.",
        );
      }

      const tooLongDesc = createAudiopinSchema.safeParse({
        Name: "Test",
        Adresse: "Hauptstraße 1",
        Stadt: "Konstanz",
        Vollbeschreibung: "a".repeat(2001),
      });
      expect(tooLongDesc.success).toBe(false);
    });

    it("akzeptiert einen Entwurf nur mit Namen", () => {
      const entwurf = createAudiopinSchema.safeParse({
        entwurf: true,
        Name: "Bio-Hof Seeblick",
        Adresse: "",
        Stadt: "",
      });
      expect(entwurf.success).toBe(true);
    });

    it("verlangt Adresse und Stadt, sobald kein Entwurf mehr", () => {
      const unvollstaendig = createAudiopinSchema.safeParse({
        Name: "Bio-Hof Seeblick",
        Adresse: "",
        Stadt: "",
      });
      expect(unvollstaendig.success).toBe(false);
      if (!unvollstaendig.success) {
        expect(firstZodError(unvollstaendig.error)).toBe(
          "Name, Adresse und Stadt sind erforderlich.",
        );
      }
    });

    it("lehnt ungültige UUIDs bei Titelbild oder Audio ab", () => {
      const badUuid = createAudiopinSchema.safeParse({
        Name: "Test",
        Adresse: "Hauptstraße 1",
        Stadt: "Konstanz",
        Titelbild: "../../../items/Orte",
      });
      expect(badUuid.success).toBe(false);
    });
  });

  describe("patchAudiopinSchema", () => {
    it("validiert GeoJSON Point Koordinaten und Galerie-Mutationen", () => {
      const validPatch = patchAudiopinSchema.safeParse({
        Name: "Neuer Name",
        location: {
          type: "Point",
          coordinates: [9.175, 47.66],
        },
        Galerie_add: [VALID_UUID],
        Galerie_delete: [12, "15"],
      });
      expect(validPatch.success).toBe(true);
      if (validPatch.success) {
        expect(validPatch.data.Galerie_delete).toEqual([12, 15]);
      }

      const invalidCoords = patchAudiopinSchema.safeParse({
        location: {
          type: "Point",
          coordinates: [250, 95],
        },
      });
      expect(invalidCoords.success).toBe(false);
    });
  });

  describe("createRedaktionSchema", () => {
    it("begrenzt Galerie auf maximal 6 Bilder", () => {
      const tooManyImages = createRedaktionSchema.safeParse({
        Name: "Aussichtspunkt",
        Adresse: "Bergweg 1",
        Stadt: "Füssen",
        Galerie: Array(7).fill(VALID_UUID),
      });
      expect(tooManyImages.success).toBe(false);
    });
  });

  describe("accountContactSchema & errorReportSchema", () => {
    it("lehnt leere Nachrichten ab", () => {
      const emptyMsg = accountContactSchema.safeParse({
        subject: "Hilfe",
        message: "   ",
      });
      expect(emptyMsg.success).toBe(false);
    });

    it("validiert Error-Report Payloads", () => {
      expect(
        errorReportSchema.safeParse({
          context: "karte-boundary",
          message: "Mapbox init failed",
          url: "/karte",
        }).success,
      ).toBe(true);
      expect(errorReportSchema.safeParse({}).success).toBe(false);
    });
  });

  describe("strongPasswordSchema", () => {
    it("erzwingt starke Passwörter (8+ Zeichen, Groß/Klein, Ziffer, Sonderzeichen)", () => {
      expect(strongPasswordSchema.safeParse("Fair2026!").success).toBe(true);
      expect(strongPasswordSchema.safeParse("kurz1!A").success).toBe(false);
      expect(strongPasswordSchema.safeParse("ohneSonderzeichen1").success).toBe(
        false,
      );
    });
  });

  describe("updateConsumerProfileSchema & updatePartnerProfileSchema", () => {
    it("lehnt nicht autorisierte Felder (premium_until, tax_bucket) strikt ab", () => {
      expect(
        updateConsumerProfileSchema.safeParse({
          first_name: "Anna",
          last_name: "Müller",
        }).success,
      ).toBe(true);
      expect(
        updateConsumerProfileSchema.safeParse({
          first_name: "Anna",
          premium_until: "2099-01-01T00:00:00Z",
        }).success,
      ).toBe(false);

      expect(
        updatePartnerProfileSchema.safeParse({
          company_name: "Biohof Bodensee",
          vat_eu: "ATU12345678",
        }).success,
      ).toBe(true);
      expect(
        updatePartnerProfileSchema.safeParse({
          company_name: "Biohof Bodensee",
          tax_bucket: "third_country",
        }).success,
      ).toBe(false);
    });
  });
});
