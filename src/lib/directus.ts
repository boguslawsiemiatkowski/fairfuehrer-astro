// src/lib/directus.ts
// Komunikacja z Directus 11.17.x REST API przez natywny `fetch`.
// Cache odpowiedzi na poziomie tras realizuje Astro 7 + Cloudflare Workers Cache
// (`Astro.cache.set({ maxAge, swr, tags })` + `POST /api/revalidate`).

import type {
  HomePageContent,
  PartnerWerdenContent,
  ContactFormContent,
  PremiumPageContent,
  PremiumComparisonFeature,
  AccountContactFormContent,
  RedaktionPageContent,
  RegisterPageContent,
  UeberUnsContent,
} from "@/types";
import { getDirectusEnv } from "./env";

function getDirectusConfig(): { url: string; token?: string } {
  const env = getDirectusEnv();
  return { url: env.DIRECTUS_URL, token: env.DIRECTUS_TOKEN };
}

function buildHeaders(token?: string): HeadersInit {
  return {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
  };
}

async function fetchDirectusSingle<T>(
  path: string,
  label: string,
): Promise<T | null> {
  try {
    const { url, token } = getDirectusConfig();
    const response = await fetch(`${url}${path}`, {
      headers: buildHeaders(token),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "(unreadable)");
      throw new Error(
        `Failed to fetch ${label}: ${response.status} ${response.statusText} — ${body}`,
      );
    }

    const data = (await response.json()) as { data?: T | T[] | null };
    if (!data?.data) return null;

    return ((Array.isArray(data.data) ? data.data[0] : data.data) as T) ?? null;
  } catch (error) {
    console.error(
      JSON.stringify({
        message: `Error fetching ${label}`,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return null;
  }
}

async function fetchDirectusList<T>(path: string, label: string): Promise<T[]> {
  try {
    const { url, token } = getDirectusConfig();
    const response = await fetch(`${url}${path}`, {
      headers: buildHeaders(token),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "(unreadable)");
      throw new Error(
        `Failed to fetch ${label}: ${response.status} ${response.statusText} — ${body}`,
      );
    }

    const data = (await response.json()) as { data?: T[] };
    return Array.isArray(data?.data) ? data.data : [];
  } catch (error) {
    console.error(
      JSON.stringify({
        message: `Error fetching ${label}`,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    return [];
  }
}

// ========================================
// STRONA GŁÓWNA & PARTNER WERDEN
// ========================================

export async function getHomePageContent(): Promise<HomePageContent | null> {
  return fetchDirectusSingle<HomePageContent>(
    "/items/home_page_content?fields=*" +
      ",partner_image.id,partner_image.modified_on,partner_image.width,partner_image.height" +
      ",app_icon.id,app_icon.modified_on,app_icon.width,app_icon.height" +
      ",liste_bild.id,liste_bild.modified_on,liste_bild.width,liste_bild.height" +
      ",karte_bild.id,karte_bild.modified_on,karte_bild.width,karte_bild.height" +
      ",hero_audiopin.id,hero_audiopin.Name,hero_audiopin.Stadt,hero_audiopin.Land,hero_audiopin.slug" +
      ",hero_audiopin.Audio,hero_audiopin.Audio_Datei,hero_audiopin.Hauptbild" +
      ",hero_audiopin.Titelbild.id,hero_audiopin.Titelbild.modified_on" +
      ",hero_audiopin.Titelbild.width,hero_audiopin.Titelbild.height" +
      ",hero_audiopin.Kategorie.Kategorie_id.id,hero_audiopin.Kategorie.Kategorie_id.Name" +
      ",hero_audiopin.Kategorie.Kategorie_id.Farbe" +
      "&limit=1",
    "home page content",
  );
}

export async function getPartnerWerdenContent(): Promise<PartnerWerdenContent | null> {
  return fetchDirectusSingle<PartnerWerdenContent>(
    "/items/partner_werden_content?fields=*" +
      ",app_icon.id,app_icon.modified_on,app_icon.width,app_icon.height" +
      ",zahlung_logo.id,zahlung_logo.modified_on,zahlung_logo.width,zahlung_logo.height" +
      ",seenergien_logo.id,seenergien_logo.modified_on" +
      ",seenergien_logo.width,seenergien_logo.height",
    "partner werden content",
  );
}

// ========================================
// KONTAKT (sekcja kontaktowa na /ueber-uns)
// ========================================

export async function getContactFormContent(): Promise<ContactFormContent | null> {
  return fetchDirectusSingle<ContactFormContent>(
    "/items/contact_form_content?fields=*",
    "contact form content",
  );
}

// ========================================
// STRONY PRAWNE (IMPRESSUM, DATENSCHUTZ, AGB)
// ========================================

export interface LegalPageContent {
  id: string;
  date_updated: string | null;
  content: string;
}

export async function getImpressumNew(): Promise<LegalPageContent | null> {
  return fetchDirectusSingle<LegalPageContent>("/items/impressum", "impressum");
}

export async function getDatenschutzNew(): Promise<LegalPageContent | null> {
  return fetchDirectusSingle<LegalPageContent>(
    "/items/datenschutz",
    "datenschutz",
  );
}

export async function getAgbContent(): Promise<LegalPageContent | null> {
  return fetchDirectusSingle<LegalPageContent>("/items/agb", "agb");
}

// ========================================
// HILFE WEB & KONTO
// ========================================

export interface HilfeWebItem {
  id: string;
  sort: number;
  frage: string;
  antwort: string;
}

export async function getHilfeWebItems(): Promise<HilfeWebItem[]> {
  return fetchDirectusList<HilfeWebItem>(
    "/items/hilfe_web?filter[status][_eq]=published&sort=sort&fields=id,sort,frage,antwort",
    "hilfe_web",
  );
}

export async function getHilfeWebReisenderItems(): Promise<HilfeWebItem[]> {
  return fetchDirectusList<HilfeWebItem>(
    "/items/hilfe_web_reisender?filter[status][_eq]=published&sort=sort&fields=id,sort,frage,antwort",
    "hilfe_web_reisender",
  );
}

export async function getAccountContactFormContent(): Promise<AccountContactFormContent | null> {
  return fetchDirectusSingle<AccountContactFormContent>(
    "/items/account_contact_form_content?fields=*",
    "account contact form content",
  );
}

// ========================================
// PREMIUM PAGE (Fairführer+)
// ========================================

export async function getPremiumPageContent(): Promise<PremiumPageContent | null> {
  return fetchDirectusSingle<PremiumPageContent>(
    "/items/premium_page_content?fields=*",
    "premium page content",
  );
}

export async function getPremiumComparisonFeatures(): Promise<
  PremiumComparisonFeature[]
> {
  return fetchDirectusList<PremiumComparisonFeature>(
    "/items/premium_comparison_features?filter[status][_eq]=published&sort=sort&fields=id,status,sort,feature,free,pro",
    "premium comparison features",
  );
}

// ========================================
// REGISTER, REDAKTION & ÜBER UNS
// ========================================

export async function getRegisterPageContent(): Promise<RegisterPageContent | null> {
  return fetchDirectusSingle<RegisterPageContent>(
    "/items/register_page_content?fields=*",
    "register page content",
  );
}

export async function getRedaktionPageContent(): Promise<RedaktionPageContent | null> {
  return fetchDirectusSingle<RedaktionPageContent>(
    "/items/redaktion_page_content?fields=*",
    "redaktion content",
  );
}

export async function getUeberUnsContent(): Promise<UeberUnsContent | null> {
  return fetchDirectusSingle<UeberUnsContent>(
    "/items/ueber_uns_content?fields=*,prozess_items.*,werte_items.*" +
      "&deep[prozess_items][_filter][status][_eq]=published&deep[prozess_items][_sort]=sort" +
      "&deep[werte_items][_filter][status][_eq]=published&deep[werte_items][_sort]=sort",
    "ueber uns content",
  );
}
