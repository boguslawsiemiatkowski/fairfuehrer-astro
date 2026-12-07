// src/utils/studioTipps.ts
export type StudioSectionKey =
  | "name"
  | "adresse"
  | "kategorien"
  | "titelbild"
  | "audio"
  | "beschreibung"
  | "kontakt"
  | "galerie"
  | "zertifizierungen";

export interface StudioTipp {
  title: string;
  items: string[];
  footer?: string;
}

export const STUDIO_TIPPS: Record<StudioSectionKey, StudioTipp> = {
  name: {
    title: "Worauf es beim Namen ankommt",
    items: [
      "Nimm den Namen, unter dem Gäste dich tatsächlich suchen — ohne Rechtsform (GmbH, e. V.) und ohne Werbezusätze.",
      "Kein Ort und kein Bindestrich-Anhang: die Stadt steht schon im Feld „Adresse & Lage“.",
      "Schreibweise prüfen — aus dem Namen entsteht die Internetadresse deiner Audiopin-Seite.",
    ],
  },
  kategorien: {
    title: "Worauf es bei den Kategorien ankommt",
    items: [
      "Die erste Kategorie entscheidet über Farbe und Symbol — wähle sie zuerst und mit Bedacht.",
      "Lieber zwei treffende Kategorien als fünf ungefähre: Gäste filtern danach.",
      "Frage dich, wonach jemand sucht, der dich noch nicht kennt.",
    ],
  },
  adresse: {
    title: "Worauf es bei der Lage ankommt",
    items: [
      "Tippe die Adresse und wähle einen Vorschlag aus der Liste — nur so wird die Position auf der Karte exakt gesetzt.",
      "Ohne ausgewählten Vorschlag fehlen die Koordinaten und dein Pin landet nicht an der richtigen Stelle.",
      "Prüfe anschließend in der Vorschau, ob die Markierung dort sitzt, wo Gäste ankommen sollen — nicht am Hinterhof.",
    ],
  },
  titelbild: {
    title: "Worauf es beim Titelbild ankommt",
    items: [
      "Querformat wählen: das Bild wird in Panel, Listen-Karte und Detailseite unterschiedlich beschnitten.",
      "Das Wesentliche in die Bildmitte — die Ränder können je nach Ansicht wegfallen.",
      "Tageslicht und ein ruhiger Hintergrund wirken besser als ein aufwendiges Motiv.",
      "Kein Text und kein Logo im Bild: beides wird beim Zuschneiden unleserlich.",
    ],
    footer:
      "Kontrolliere das Ergebnis mit dem Ansichten-Umschalter über der Vorschau.",
  },
  audio: {
    title: "Gute Geschichten in 100 Sekunden",
    items: [
      "Erzähl eine Geschichte, statt Informationen aufzuzählen: Was macht deinen Ort besonders? Was gibt es zu entdecken?",
      "Sprich, wie du mit einem Gast sprechen würdest — kurze Sätze, einfache Sprache, wenige Nebensätze. Viele hören unterwegs zu.",
      "Es darf persönlich sein: Was begeistert dich selbst daran? Ein Schmunzeln bleibt im Gedächtnis.",
      "Etwa 100 Sekunden sind ideal. Lieber eine gute Geschichte als möglichst viele Fakten.",
      "Technisch: in einem ruhigen Innenraum aufnehmen, Fenster zu. Teppich, Vorhänge und Bücherregale dämpfen den Hall. Handy etwa 20 cm vor dem Mund halten, nicht direkt davor.",
    ],
    footer:
      "Du kannst die Aufnahme jederzeit ersetzen — hör sie vorher einmal ganz durch.",
  },
  beschreibung: {
    title: "Worauf es beim Begleittext ankommt",
    items: [
      "Der Text begleitet die Aufnahme zum Mitlesen — er darf derselbe sein, den du eingesprochen hast.",
      "Etwa 1.300 bis 1.800 Zeichen entsprechen den 100 Sekunden deiner Aufnahme.",
      "Absätze statt einer Textwand: auf dem Handy liest sich das deutlich leichter.",
      "Zum Schluss ein Satz, der zum Besuch einlädt.",
    ],
  },
  kontakt: {
    title: "Worauf es bei Kontakt & Website ankommt",
    items: [
      "Telefonnummer mit Ländervorwahl angeben (+49 …, +43 …, +41 …) — dann funktioniert der Anruf direkt aus der App.",
      "Bei der Website die Seite verlinken, die zu diesem Ort gehört — nicht zwingend die Startseite.",
      "Beides ist freiwillig. Lieber nichts angeben als eine Nummer, an der niemand abnimmt.",
    ],
  },
  galerie: {
    title: "Worauf es bei der Galerie ankommt",
    items: [
      "Bis zu sechs Bilder — nimm nur die, die wirklich etwas Neues zeigen.",
      "Zeig verschiedene Blickwinkel: Innen und außen, Detail und Überblick.",
      "Menschen bei der Sache wirken lebendiger als leere Räume. Vorher um Einverständnis fragen.",
      "Wiederhol nicht das Titelbild.",
    ],
  },
  zertifizierungen: {
    title: "Worauf es bei den Zertifikaten ankommt",
    items: [
      "Nur Zertifikate angeben, die aktuell gültig sind und auf diesen Ort lauten.",
      "Sie erscheinen als Siegel bei deinem Pin und Gäste können danach filtern.",
      "Fehlt eines in der Liste? Schreib uns — wir prüfen, ob wir es aufnehmen.",
    ],
  },
};
