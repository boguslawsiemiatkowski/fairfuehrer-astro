// src/components/account/studio/types.ts
import type { StudioSectionKey } from "@/utils/studioTipps";

export interface KategorieOption {
  id: number;
  name: string;
  color?: string;
}

export interface ZertOption {
  id: string;
  name: string;
  imageUuid?: string;
}

export interface GalerieItem {
  junctionId: number | string;
  fileId: string;
  preview: string;
  isNew?: boolean;
}

export interface PinData {
  id: number;
  Name: string;
  slug?: string | null;
  Adresse: string;
  Stadt: string;
  Land: string | null;
  Telefon: string | null;
  Vollbeschreibung: string | null;
  Link_URL: string | null;
  Link_Text: string | null;
  Titelbild: string | null;
  Audio: string | null;
  Pin_Typ?: string | null;
  Bearbeitungsstatus?: string | null;
  location: { type: string; coordinates: [number, number] } | null;
  Galerie: { id: number; directus_files_id: string }[];
  Kategorie: { Kategorie_id: number }[];
  Zertifizierungen: { Zertifizierungen_id: string }[];
}

export type StudioStepId = StudioSectionKey | "vorschau";

export interface StudioStepDef {
  id: StudioStepId;
  sectionKey?: StudioSectionKey;
  shortLabel: string;
  title: string;
  subtitle: string;
  proOnly?: boolean;
  required?: boolean;
}

export const STUDIO_STEPS: StudioStepDef[] = [
  {
    id: "name",
    sectionKey: "name",
    shortLabel: "Name",
    title: "Wie heißt dein Ort?",
    subtitle: "Der Name erscheint auf der Karte, in der Liste und in der URL.",
    required: true,
  },
  {
    id: "kategorien",
    sectionKey: "kategorien",
    shortLabel: "Kategorien",
    title: "Welche Kategorien passen am besten?",
    subtitle:
      "Die erste gewählte Kategorie bestimmt die Farbe und das Symbol deines Pins.",
    required: true,
  },
  {
    id: "adresse",
    sectionKey: "adresse",
    shortLabel: "Adresse",
    title: "Wo finden Gäste deinen Ort?",
    subtitle:
      "Wähle einen Vorschlag aus der Liste, damit dein Pin exakt auf der Karte landet.",
    required: true,
  },
  {
    id: "titelbild",
    sectionKey: "titelbild",
    shortLabel: "Titelbild",
    title: "Zeig dein schönstes Titelbild",
    subtitle:
      "Querformat mit Tageslicht wirkt in der Liste und auf der Detailseite am besten.",
  },
  {
    id: "audio",
    sectionKey: "audio",
    shortLabel: "Audioguide",
    title: "Erzähl deine Geschichte in 100 Sekunden",
    subtitle:
      "Lade deine Audio-Aufnahme (MP3, M4A, WAV oder OGG) direkt hoch.",
  },
  {
    id: "beschreibung",
    sectionKey: "beschreibung",
    shortLabel: "Beschreibung",
    title: "Dein Begleittext zum Mitlesen",
    subtitle:
      "Beschreibe, was deinen Ort besonders macht — gerne passend zu deiner Audio-Geschichte.",
  },
  {
    id: "kontakt",
    sectionKey: "kontakt",
    shortLabel: "Kontakt",
    title: "Telefon & Website (optional)",
    subtitle:
      "So können interessierte Gäste dich direkt anrufen oder deine Website öffnen.",
    proOnly: true,
  },
  {
    id: "galerie",
    sectionKey: "galerie",
    shortLabel: "Galerie",
    title: "Weitere Eindrücke in der Bildergalerie",
    subtitle: "Lade bis zu 6 zusätzliche Fotos hoch (innen, außen, Details).",
    proOnly: true,
  },
  {
    id: "zertifizierungen",
    sectionKey: "zertifizierungen",
    shortLabel: "Zertifikate",
    title: "Welche Zertifizierungen & Labels hast du?",
    subtitle:
      "Siegel erscheinen auf deiner Seite und Gäste können auf der Liste danach filtern.",
    proOnly: true,
  },
  {
    id: "vorschau",
    shortLabel: "Vorschau",
    title: "Prüfen & Veröffentlichen",
    subtitle:
      "Schau dir deinen Audiopin noch einmal an und veröffentliche ihn, sobald alles stimmt.",
  },
];

export const CONTENT_STEPS = STUDIO_STEPS.filter(
  (step): step is StudioStepDef & { sectionKey: StudioSectionKey } =>
    Boolean(step.sectionKey),
);

export interface StudioFormState {
  name: string;
  adresse: string;
  stadt: string;
  land: string;
  coordinates: { lat: number; lng: number } | null;
  telefon: string;
  linkUrl: string;
  vollbeschreibung: string;
  kategorien: number[];
  zertifizierungen: string[];
  titelbildId: string | null;
  titelbildPreview: string | null;
  audioId: string | null;
  audioPreview: string | null;
  galerieItems: GalerieItem[];
}

export function isStepFilled(
  stepId: StudioSectionKey,
  state: StudioFormState,
): boolean {
  switch (stepId) {
    case "name":
      return state.name.trim().length > 0;
    case "kategorien":
      return state.kategorien.length > 0;
    case "adresse":
      return Boolean(state.adresse.trim() && state.stadt.trim());
    case "titelbild":
      return Boolean(state.titelbildId);
    case "audio":
      return Boolean(state.audioId);
    case "beschreibung":
      return state.vollbeschreibung.trim().length > 0;
    case "kontakt":
      return Boolean(state.telefon.trim() || state.linkUrl.trim());
    case "galerie":
      return state.galerieItems.length > 0;
    case "zertifizierungen":
      return state.zertifizierungen.length > 0;
  }
}

export function assetUrl(uuid: string): string {
  return `/api/asset/${uuid}`;
}
