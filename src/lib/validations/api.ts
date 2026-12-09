// src/lib/validations/api.ts
import { z } from "zod";

export const MAX_BESCHREIBUNG = 2000;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const uuidSchema = z
  .string()
  .trim()
  .regex(UUID_REGEX, "Ungültige Datei-ID (UUID erforderlich).");

export const geoPointSchema = z.object({
  type: z.literal("Point"),
  coordinates: z.tuple([
    z.number().min(-180).max(180),
    z.number().min(-90).max(90),
  ]),
});

export const createAudiopinSchema = z
  .object({
    entwurf: z.boolean().optional(),
    Name: z
      .string({ error: "Name, Adresse und Stadt sind erforderlich." })
      .trim()
      .min(1, "Name, Adresse und Stadt sind erforderlich.")
      .max(200, "Der Name darf höchstens 200 Zeichen lang sein."),
    Adresse: z
      .string({ error: "Name, Adresse und Stadt sind erforderlich." })
      .trim()
      .max(300, "Die Adresse darf höchstens 300 Zeichen lang sein."),
    Stadt: z
      .string({ error: "Name, Adresse und Stadt sind erforderlich." })
      .trim()
      .max(120, "Die Stadt darf höchstens 120 Zeichen lang sein."),
    Land: z.string().trim().max(120).nullish(),
    Telefon: z.string().trim().max(80).nullish(),
    Vollbeschreibung: z
      .string()
      .max(
        MAX_BESCHREIBUNG,
        `Die Beschreibung darf höchstens ${MAX_BESCHREIBUNG} Zeichen lang sein.`,
      )
      .nullish(),
    Link_URL: z.string().trim().max(500).nullish(),
    Breite: z.number().min(-90).max(90).nullish(),
    Lange: z.number().min(-180).max(180).nullish(),
    Titelbild: uuidSchema.nullish(),
    Audio: uuidSchema.nullish(),
    Galerie: z
      .array(uuidSchema)
      .max(6, "Maximal 6 Galeriebilder erlaubt.")
      .optional(),
    Kategorie: z.array(z.number().int().positive()).max(10).optional(),
    Zertifizierungen: z.array(uuidSchema).max(20).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.entwurf) return;

    for (const field of ["Adresse", "Stadt"] as const) {
      if (!data[field]) {
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: "Name, Adresse und Stadt sind erforderlich.",
        });
      }
    }
  });

export const patchAudiopinSchema = z.object({
  Name: z.string().trim().min(1).max(200).optional(),
  Adresse: z.string().trim().max(300).optional(),
  Stadt: z.string().trim().max(120).optional(),
  Land: z.string().trim().max(120).nullish(),
  Telefon: z.string().trim().max(80).nullish(),
  Vollbeschreibung: z
    .string()
    .max(
      MAX_BESCHREIBUNG,
      `Die Beschreibung darf höchstens ${MAX_BESCHREIBUNG} Zeichen lang sein.`,
    )
    .nullish(),
  Link_URL: z.string().trim().max(500).nullish(),
  Titelbild: uuidSchema.nullish(),
  Audio: uuidSchema.nullish(),
  location: geoPointSchema.nullish(),
  Kategorie: z.array(z.number().int().positive()).max(10).optional(),
  Kategorie_delete: z.array(z.union([z.number(), z.string()])).optional(),
  Zertifizierungen: z.array(uuidSchema).max(20).optional(),
  Zertifizierungen_delete: z
    .array(z.union([z.number(), z.string()]))
    .optional(),
  Galerie_add: z.array(uuidSchema).max(6).optional(),
  Galerie_delete: z.array(z.coerce.number().int().positive()).optional(),
  publish: z.boolean().optional(),
  unpublish: z.boolean().optional(),
});

export const createRedaktionSchema = z.object({
  Name: z
    .string({ error: "Name, Adresse und Stadt sind erforderlich." })
    .trim()
    .min(1, "Name, Adresse und Stadt sind erforderlich.")
    .max(200, "Der Name darf höchstens 200 Zeichen lang sein."),
  Adresse: z
    .string({ error: "Name, Adresse und Stadt sind erforderlich." })
    .trim()
    .min(1, "Name, Adresse und Stadt sind erforderlich.")
    .max(300, "Die Adresse darf höchstens 300 Zeichen lang sein."),
  Stadt: z
    .string({ error: "Name, Adresse und Stadt sind erforderlich." })
    .trim()
    .min(1, "Name, Adresse und Stadt sind erforderlich.")
    .max(120, "Die Stadt darf höchstens 120 Zeichen lang sein."),
  Land: z.string().trim().max(120).nullish(),
  Vollbeschreibung: z
    .string()
    .max(
      MAX_BESCHREIBUNG,
      `Die Beschreibung darf höchstens ${MAX_BESCHREIBUNG} Zeichen lang sein.`,
    )
    .nullish(),
  Breite: z.number().min(-90).max(90).nullish(),
  Lange: z.number().min(-180).max(180).nullish(),
  Titelbild: uuidSchema.nullish(),
  Audio: uuidSchema.nullish(),
  Galerie: z
    .array(uuidSchema)
    .max(6, "Maximal 6 Galeriebilder erlaubt.")
    .optional(),
});

export const accountContactSchema = z.object({
  subject: z
    .string({ error: "Betreff und Nachricht sind erforderlich." })
    .trim()
    .min(1, "Betreff und Nachricht sind erforderlich.")
    .max(200),
  message: z
    .string({ error: "Betreff und Nachricht sind erforderlich." })
    .trim()
    .min(1, "Betreff und Nachricht sind erforderlich.")
    .max(5000),
});

export const authEmailSchema = z
  .string({ error: "Bitte geben Sie eine gültige E-Mail-Adresse ein." })
  .trim()
  .min(1, "Bitte geben Sie Ihre E-Mail-Adresse ein.")
  .email("Bitte geben Sie eine gültige E-Mail-Adresse ein.")
  .max(254, "Bitte geben Sie eine gültige E-Mail-Adresse ein.");

export const strongPasswordSchema = z
  .string({ error: "Das Passwort muss mindestens 8 Zeichen lang sein." })
  .min(8, "Das Passwort muss mindestens 8 Zeichen lang sein.")
  .max(128, "Das Passwort darf höchstens 128 Zeichen lang sein.")
  .regex(
    /[A-Z]/,
    "Das Passwort muss mindestens einen Großbuchstaben enthalten.",
  )
  .regex(
    /[a-z]/,
    "Das Passwort muss mindestens einen Kleinbuchstaben enthalten.",
  )
  .regex(/[0-9]/, "Das Passwort muss mindestens eine Ziffer enthalten.")
  .regex(
    /[^A-Za-z0-9]/,
    "Das Passwort muss mindestens ein Sonderzeichen enthalten.",
  );

export const registerConsumerSchema = z.object({
  email: authEmailSchema,
  username: z
    .string({ error: "Alle Pflichtfelder müssen ausgefüllt werden." })
    .trim()
    .min(2, "Der Benutzername muss mindestens 2 Zeichen lang sein.")
    .max(60, "Der Benutzername darf höchstens 60 Zeichen lang sein."),
  password: strongPasswordSchema,
  confirmPassword: z.string({
    error: "Die Passwörter stimmen nicht überein.",
  }),
});

export const registerPartnerSchema = z.object({
  email: authEmailSchema,
  password: strongPasswordSchema,
  confirmPassword: z.string({
    error: "Die Passwörter stimmen nicht überein.",
  }),
  firstName: z
    .string({ error: "Alle Pflichtfelder müssen ausgefüllt werden." })
    .trim()
    .min(1, "Alle Pflichtfelder müssen ausgefüllt werden.")
    .max(100, "Der Vorname darf höchstens 100 Zeichen lang sein."),
  lastName: z
    .string({ error: "Alle Pflichtfelder müssen ausgefüllt werden." })
    .trim()
    .min(1, "Alle Pflichtfelder müssen ausgefüllt werden.")
    .max(100, "Der Nachname darf höchstens 100 Zeichen lang sein."),
  companyName: z
    .string({ error: "Alle Pflichtfelder müssen ausgefüllt werden." })
    .trim()
    .min(1, "Alle Pflichtfelder müssen ausgefüllt werden.")
    .max(200, "Der Unternehmensname darf höchstens 200 Zeichen lang sein."),
  street: z
    .string({ error: "Alle Pflichtfelder müssen ausgefüllt werden." })
    .trim()
    .min(1, "Alle Pflichtfelder müssen ausgefüllt werden.")
    .max(250, "Die Adresse darf höchstens 250 Zeichen lang sein."),
  postalCode: z
    .string({ error: "Alle Pflichtfelder müssen ausgefüllt werden." })
    .trim()
    .min(1, "Alle Pflichtfelder müssen ausgefüllt werden.")
    .max(30, "Die PLZ darf höchstens 30 Zeichen lang sein."),
  city: z
    .string({ error: "Alle Pflichtfelder müssen ausgefüllt werden." })
    .trim()
    .min(1, "Alle Pflichtfelder müssen ausgefüllt werden.")
    .max(120, "Die Stadt darf höchstens 120 Zeichen lang sein."),
  country: z.string().trim().min(2).max(10).default("DE"),
  businessEmail: authEmailSchema.optional().or(z.literal("")),
  phone: z.string().trim().max(60).optional().or(z.literal("")),
  taxIdValue: z.string().trim().max(60).optional().or(z.literal("")),
  noEuVat: z.boolean().default(false),
  websiteUrl: z.string().trim().max(500).optional().or(z.literal("")),
});

export const updateConsumerProfileSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(2, "Der Benutzername muss mindestens 2 Zeichen lang sein.")
      .max(60, "Der Benutzername darf höchstens 60 Zeichen lang sein.")
      .nullish(),
    first_name: z
      .string()
      .trim()
      .max(100, "Der Vorname darf höchstens 100 Zeichen lang sein.")
      .nullish(),
    last_name: z
      .string()
      .trim()
      .max(100, "Der Nachname darf höchstens 100 Zeichen lang sein.")
      .nullish(),
  })
  .strict();

export const updatePartnerProfileSchema = z
  .object({
    company_name: z
      .string()
      .trim()
      .max(200, "Der Unternehmensname darf höchstens 200 Zeichen lang sein.")
      .nullish(),
    street: z
      .string()
      .trim()
      .max(250, "Die Adresse darf höchstens 250 Zeichen lang sein.")
      .nullish(),
    city: z
      .string()
      .trim()
      .max(120, "Die Stadt darf höchstens 120 Zeichen lang sein.")
      .nullish(),
    postal_code: z
      .string()
      .trim()
      .max(30, "Die PLZ darf höchstens 30 Zeichen lang sein.")
      .nullish(),
    country: z.string().trim().max(10, "Ungültiger Ländercode.").nullish(),
    website_url: z
      .string()
      .trim()
      .max(500, "Die Website-URL darf höchstens 500 Zeichen lang sein.")
      .nullish(),
    phone_number: z
      .string()
      .trim()
      .max(60, "Die Telefonnummer darf höchstens 60 Zeichen lang sein.")
      .nullish(),
    phone_number_2: z
      .string()
      .trim()
      .max(60, "Die Telefonnummer darf höchstens 60 Zeichen lang sein.")
      .nullish(),
    business_email: z
      .union([authEmailSchema, z.literal(""), z.null()])
      .optional()
      .transform((val) => (val ? val : null)),
    tax_id: z
      .string()
      .trim()
      .max(60, "Die Steuernummer darf höchstens 60 Zeichen lang sein.")
      .nullish(),
    vat_eu: z
      .string()
      .trim()
      .max(60, "Die USt-IdNr. darf höchstens 60 Zeichen lang sein.")
      .nullish(),
    instagram_url: z
      .string()
      .trim()
      .max(500, "Die URL darf höchstens 500 Zeichen lang sein.")
      .nullish(),
    facebook_url: z
      .string()
      .trim()
      .max(500, "Die URL darf höchstens 500 Zeichen lang sein.")
      .nullish(),
    tiktok_url: z
      .string()
      .trim()
      .max(500, "Die URL darf höchstens 500 Zeichen lang sein.")
      .nullish(),
    youtube_url: z
      .string()
      .trim()
      .max(500, "Die URL darf höchstens 500 Zeichen lang sein.")
      .nullish(),
  })
  .strict();

export const errorReportSchema = z.object({
  context: z.string().trim().min(1).max(120),
  message: z.string().trim().min(1).max(2000),
  digest: z.string().trim().max(120).nullish(),
  url: z.string().trim().max(500).nullish(),
});

export function firstZodError(
  error: z.ZodError,
  fallback = "Ungültige Eingabedaten.",
): string {
  return error.issues[0]?.message || fallback;
}
