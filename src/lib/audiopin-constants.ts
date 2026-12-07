// src/lib/audiopin-constants.ts
// Stałe zapasowe (fallback) dla formularza AudioPin, używane tylko gdy Directus nie odpowie.

export const KATEGORIEN = [
  { id: 1, name: "Sehenswertes" },
  { id: 2, name: "Essen & Übernachten" },
  { id: 3, name: "Einkaufen" },
  { id: 5, name: "Engagement" },
  { id: 8, name: "Unternehmen & Handwerk" },
] as const;

export const ZERTIFIZIERUNGEN = [
  { id: "e500a374-386c-4aba-94e0-527d96549a6e", name: "Bio-Siegel (EU)" },
  { id: "0b65943d-f041-4ba4-8977-f1130182b165", name: "Bioland" },
  { id: "df8d53d4-03a7-472e-9275-4709c87354e0", name: "Bürgerkarte" },
  { id: "85cc8c45-bbfd-4324-af38-4b6ae5789588", name: "Cradle to Cradle" },
  { id: "d454e097-1a75-481a-939e-8e2b85359561", name: "Demeter" },
  {
    id: "405e915c-4472-48ce-b20f-04094dc88c50",
    name: "Echt nachhaltig Bodensee",
  },
  { id: "434a2b04-3a73-49c0-8ed0-2fb76ce5da40", name: "Fairbusiness" },
  { id: "3a2f6b5e-5573-4268-a730-9de111f0c2b1", name: "Fairtrade" },
  { id: "875901cf-245d-4892-aa92-752a60d7fc21", name: "GWÖ" },
  { id: "5d68ff62-0d9d-471b-bf79-042de600b6ba", name: "Marke Allgäu" },
  { id: "bdd40040-57bc-4d76-88f1-3172aa342fc0", name: "Naturland" },
  { id: "613717b2-ba00-45b8-9f3d-bbd834b0497a", name: "Naturland fair" },
  { id: "76064a45-2be4-415e-96b1-d55ff98e78c4", name: "Ökoprofit" },
  { id: "4453abea-cdfb-4099-bd18-a2d2cea30b27", name: "Slow Food" },
  {
    id: "77929987-5945-481f-9ff1-747fff9a2378",
    name: "Unesco Weltkulturerbe",
  },
  { id: "316f5bd4-1161-4987-975e-0ceb58fb260c", name: "Unverpackt Verband" },
] as const;

/** Twardy limit opisu. W UI sugerujemy 1.300–1.800 znaków. */
export const MAX_BESCHREIBUNG = 2000;

/** Stały tekst linku do strony WWW partnera. */
export const LINK_TEXT = "Website";
