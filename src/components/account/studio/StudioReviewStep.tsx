// src/components/account/studio/StudioReviewStep.tsx
import { Check, ExternalLink, Phone } from "lucide-react";
import CategoryIcon, { categoryColorFor } from "@/components/CategoryIcon";
import ColumnAudioPlayer from "@/components/ColumnAudioPlayer";
import PlaceGallery from "@/components/PlaceGallery";
import { directusImageUrl } from "@/lib/media";
import { sanitizeExternalUrl } from "@/lib/orte-shared";
import {
  CONTENT_STEPS,
  isStepFilled,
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
  const selectedKats = state.kategorien
    .map((id) => kategorienOptions.find((k) => k.id === id))
    .filter((k): k is KategorieOption => Boolean(k));

  const katNames = selectedKats.map((k) => k.name).join(", ");
  const firstKat = selectedKats[0];
  const headerColor = firstKat
    ? categoryColorFor({ id: firstKat.id, color: firstKat.color })
    : "#18222f";

  const selectedZerts = state.zertifizierungen
    .map((id) => zertOptions.find((z) => z.id === id))
    .filter((z): z is ZertOption => Boolean(z));

  const zertNames = selectedZerts.map((z) => z.name).join(", ");
  const safeLinkUrl =
    isPremium && state.linkUrl.trim()
      ? sanitizeExternalUrl(state.linkUrl.trim())
      : undefined;

  const summaryFor = (stepId: StudioStepId): string => {
    switch (stepId) {
      case "name":
        return state.name.trim() || "Noch nicht ausgefüllt";
      case "kategorien":
        return katNames || "Noch nicht ausgefüllt";
      case "adresse":
        return state.adresse.trim() || state.stadt.trim()
          ? [state.adresse, state.stadt, state.land].filter(Boolean).join(", ")
          : "Noch nicht ausgefüllt";
      case "titelbild":
        return state.titelbildId
          ? "Titelbild hochgeladen"
          : "Noch nicht ausgefüllt";
      case "audio":
        return state.audioId
          ? "Audiodatei hochgeladen"
          : "Noch nicht ausgefüllt";
      case "beschreibung":
        return state.vollbeschreibung.trim()
          ? `${state.vollbeschreibung.trim().slice(0, 85)}${state.vollbeschreibung.trim().length > 85 ? "…" : ""}`
          : "Noch nicht ausgefüllt";
      case "kontakt":
        return !isPremium
          ? "Pro-Funktion (übersprungen)"
          : state.telefon.trim() || state.linkUrl.trim()
            ? [state.telefon.trim(), state.linkUrl.trim()]
                .filter(Boolean)
                .join(" · ")
            : "Noch nicht ausgefüllt";
      case "galerie":
        return !isPremium
          ? "Pro-Funktion (übersprungen)"
          : state.galerieItems.length > 0
            ? `${state.galerieItems.length} Bild(er) hochgeladen`
            : "Noch nicht ausgefüllt";
      case "zertifizierungen":
        return !isPremium
          ? "Pro-Funktion (übersprungen)"
          : zertNames || "Noch nicht ausgefüllt";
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

      {/* Live-Podgląd panelu Audiopinu (wzorowany na PlaceInfoPanel) */}
      <div className={styles.reviewCard}>
        {state.titelbildPreview && (
          <img
            src={state.titelbildPreview}
            alt={state.name || "Titelbild"}
            className={styles.reviewHeroImg}
          />
        )}

        <div
          className={styles.reviewPanelHeader}
          style={{ backgroundColor: headerColor }}
        >
          {selectedKats.length > 0 && (
            <div className={styles.reviewCatBadges}>
              {selectedKats.map((kat) => (
                <span key={kat.id} className={styles.reviewCatBadge}>
                  <CategoryIcon
                    categoryId={kat.id}
                    color="rgba(255,255,255,0.22)"
                    strokeColor="#fff"
                    size={22}
                  />
                  <span>{kat.name}</span>
                </span>
              ))}
            </div>
          )}

          <h3 className={styles.reviewName}>
            {state.name.trim() || "Ohne Titel"}
          </h3>

          {(state.adresse.trim() || state.stadt.trim()) && (
            <p className={styles.reviewAddress}>
              {state.adresse.trim()}
              {state.stadt.trim() && (
                <>
                  {state.adresse.trim() && <br />}
                  {state.stadt.trim()}
                  {state.land.trim() ? `, ${state.land.trim()}` : ""}
                </>
              )}
            </p>
          )}

          {isPremium && state.telefon.trim() && (
            <span className={styles.reviewPhonePill}>
              <Phone size={15} aria-hidden="true" />
              <span>{state.telefon.trim()}</span>
            </span>
          )}

          {state.audioPreview && (
            <div className={styles.reviewAudioWrap}>
              <ColumnAudioPlayer
                src={state.audioPreview}
                title={state.name || "Audioguide"}
              />
            </div>
          )}
        </div>

        {safeLinkUrl && (
          <div className={styles.reviewActionsBar}>
            <a
              href={safeLinkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.reviewWebsiteBtn}
            >
              <ExternalLink size={15} aria-hidden="true" />
              <span>Website besuchen</span>
            </a>
          </div>
        )}

        {(state.vollbeschreibung.trim() ||
          (isPremium && selectedZerts.length > 0) ||
          (isPremium && state.galerieItems.length > 0)) && (
          <div className={styles.reviewBody}>
            {state.vollbeschreibung.trim() && (
              <p className={styles.reviewDesc}>
                {state.vollbeschreibung.trim().slice(0, 320)}
                {state.vollbeschreibung.trim().length > 320 ? "…" : ""}
              </p>
            )}

            {isPremium && state.galerieItems.length > 0 && (
              <section className={styles.reviewSection}>
                <h4 className={styles.reviewSectionTitle}>Bildergalerie</h4>
                <PlaceGallery
                  images={state.galerieItems.map((item) => item.preview)}
                  name={state.name.trim() || "Audiopin"}
                  variant="panel"
                />
              </section>
            )}

            {isPremium && selectedZerts.length > 0 && (
              <section className={styles.reviewSection}>
                <h4 className={styles.reviewSectionTitle}>
                  Zertifizierungen &amp; Labels
                </h4>
                <div className={styles.reviewZertGrid}>
                  {selectedZerts.map((z) => {
                    const logoUrl = z.imageUuid
                      ? directusImageUrl(z.imageUuid, { width: 240 })
                      : null;
                    return (
                      <div key={z.id} className={styles.reviewZertItem}>
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt={z.name}
                            title={z.name}
                            loading="lazy"
                            decoding="async"
                            className={styles.reviewZertLogo}
                          />
                        ) : (
                          <span className={styles.reviewZertName}>
                            {z.name}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Lista kontrolna wszystkich pól z ikoną Lucide <Check /> dla każdego wypełnionego */}
      <div className={styles.reviewChecklist}>
        {CONTENT_STEPS.map((step) => {
          const isLocked = Boolean(step.proOnly && !isPremium);
          const filled = !isLocked && isStepFilled(step.sectionKey, state);
          return (
            <div key={step.id} className={styles.reviewRow}>
              <div className={styles.reviewRowLeft}>
                <span className={styles.reviewRowLabel}>
                  {step.shortLabel}
                  {filled && (
                    <span
                      className={styles.reviewCheckBadge}
                      aria-label="Ausgefüllt"
                    >
                      <Check size={13} strokeWidth={2.75} aria-hidden="true" />
                    </span>
                  )}
                </span>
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
          );
        })}
      </div>
    </div>
  );
}
