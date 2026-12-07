// src/utils/previewErklaerung.ts
export type PreviewKey = "panel" | "card" | "page";

export interface PreviewErklaerung {
  title: string;
  wann: string;
  punkte: string[];
}

export const PREVIEW_ERKLAERUNG: Record<PreviewKey, PreviewErklaerung> = {
  panel: {
    title: "Karten-Panel",
    wann: "Ein Gast ist auf der Karte unterwegs und tippt Ihren Pin an. Dann klappt seitlich dieses Panel auf — in der App genauso wie im Web.",
    punkte: [
      "Der erste Eindruck: Titelbild, Name und Kategorie entscheiden, ob jemand weiterliest.",
      "Der Audioguide lässt sich direkt hier abspielen, ohne die Karte zu verlassen.",
      "Von hier führen die Knöpfe weiter: zur vollständigen Seite oder zur Route.",
    ],
  },
  card: {
    title: "Listen-Karte",
    wann: "Ein Gast sucht in der Übersicht aller Orte — nach Stadt, Kategorie oder Zertifikat. Dort erscheint Ihr Ort als eine Kachel unter vielen.",
    punkte: [
      "Hier zählt vor allem das Titelbild: es füllt die ganze Kachel.",
      "Sichtbar sind nur Name, Stadt und Kategorie — der Rest kommt erst beim Antippen.",
      "Dies ist oft der Moment, in dem sich jemand zwischen Ihrem Ort und einem anderen entscheidet.",
    ],
  },
  page: {
    title: "Audiopin-Seite",
    wann: "Ihre eigene Seite im Web, mit eigener Adresse. Gäste kommen hierher über die Karte, über die Liste — oder über eine Suchmaschine.",
    punkte: [
      "Hier ist Platz für alles: Beschreibung zum Mitlesen, Galerie, Zertifikate, Routenplaner.",
      "Diese Seite wird von Google gefunden — deshalb lohnt sich ein ausführlicher Text.",
      "Den Link können Sie überall teilen: auf Ihrer Website, in Social Media, per E-Mail.",
    ],
  },
};
