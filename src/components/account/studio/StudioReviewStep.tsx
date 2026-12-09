// src/components/account/studio/StudioReviewStep.tsx
import ColumnAudioPlayer from "@/components/ColumnAudioPlayer";
import {
  CONTENT_STEPS,
  type KategorieOption,
  type StudioFormState,
  type StudioStepId,
  type ZertOption,
} from "./types";
import styles from "./StudioFullscreenWizard.module.css";

interface StudioReviewStepProps {
  state: StudioFormState;
  kategorienOptions: KategorieOption[];
  zertOptions: ZertOption[];
  isPremium: boolean;
  submitError: string | null;
  onJumpToStep: (stepId: StudioStepId) => void;
}

export default function StudioReviewStep({
  state,
  kategorienOptions,
  zertOptions,
  isPremium,
  submitError,
  onJumpToStep,
}: StudioReviewStepProps) {
  const katNames = state.kategorien
    .map((id) => kategorienOptions.find((k) => k.id === id)?.name)
    .filter(Boolean)
    .join(", ");

  const zertNames = state.zertifizierungen
    .map((id) => zertOptions.find((z) => z.id === id)?.name)
    .filter(Boolean)
    .join(", ");

  const summaryFor = (stepId: StudioStepId): string => {
    switch (stepId) {
      case "name":
        return state.name.trim() || "Noch nicht ausgefüllt (erforderlich)";
      case "kategorien":
        return katNames || "Noch keine Kategorie gewählt (erforderlich)";
      case "adresse":
        return state.adresse.trim() || state.stadt.trim()
          ? [state.adresse, state.stadt, state.land].filter(Boolean).join(", ")
          : "Noch nicht ausgefüllt (erforderlich)";
      case "titelbild":
        return state.titelbildId ? "Titelbild hochgeladen ✓" : "Optional — leer";
      case "audio":
        return !isPremium
          ? "Pro-Funktion (übersprungen)"
          : state.audioId
            ? "Audiodatei hochgeladen ✓"
            : "Optional — leer";
      case "beschreibung":
        return state.vollbeschreibung.trim()
          ? `${state.vollbeschreibung.trim().slice(0, 85)}${state.vollbeschreibung.trim().length > 85 ? "…" : ""}`
          : "Optional — leer";
      case "kontakt":
        return state.telefon.trim() || state.linkUrl.trim()
          ? [state.telefon.trim(), state.linkUrl.trim()]
              .filter(Boolean)
              .join(" · ")
          : "Optional — leer";
      case "galerie":
        return !isPremium
          ? "Pro-Funktion (übersprungen)"
          : state.galerieItems.length > 0
            ? `${state.galerieItems.length} Bild(er) hochgeladen ✓`
            : "Optional — leer";
      case "zertifizierungen":
        return !isPremium
          ? "Pro-Funktion (übersprungen)"
          : zertNames || "Optional — leer";
      default:
        return "";
    }
  };

  return (
    <div className={styles.fieldGroup}>
      {submitError && (
        <p className={styles.fieldError} role="alert">
          {submitError}
        </p>
      )}

      <div className={styles.reviewCard}>
        {state.titelbildPreview && (
          <img
            src={state.titelbildPreview}
            alt={state.name || "Titelbild"}
            className={styles.reviewHeroImg}
          />
        )}
        <div className={styles.reviewBody}>
          <h3 className={styles.reviewName}>
            {state.name.trim() || "Ohne Titel"}
          </h3>
          <p className={styles.reviewMeta}>
            {[state.adresse, state.stadt, state.land]
              .filter(Boolean)
              .join(", ") || "Adresse fehlt noch"}
            {katNames ? ` · ${katNames}` : ""}
          </p>
          {state.audioPreview && isPremium && (
            <ColumnAudioPlayer
              src={state.audioPreview}
              title={state.name || "Audioguide"}
            />
          )}
          {state.vollbeschreibung.trim() && (
            <p
              style={{
                margin: 0,
                fontSize: "0.94rem",
                lineHeight: 1.55,
                color: "#334155",
                whiteSpace: "pre-line",
              }}
            >
              {state.vollbeschreibung.trim().slice(0, 320)}
              {state.vollbeschreibung.trim().length > 320 ? "…" : ""}
            </p>
          )}
        </div>
      </div>

      <div className={styles.reviewChecklist}>
        {CONTENT_STEPS.map((step) => (
          <div key={step.id} className={styles.reviewRow}>
            <div className={styles.reviewRowLeft}>
              <span className={styles.reviewRowLabel}>{step.shortLabel}</span>
              <span className={styles.reviewRowValue}>
                {summaryFor(step.id)}
              </span>
            </div>
            <button
              type="button"
              className={styles.reviewEditBtn}
              onClick={() => onJumpToStep(step.id)}
            >
              Bearbeiten
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
