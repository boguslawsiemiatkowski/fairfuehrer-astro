// src/components/account/studio/StudioHub.tsx
import { useState } from "react";
import {
  ArchiveRestore,
  ArrowRight,
  Check,
  ExternalLink,
  Pencil,
  Sparkles,
  Trash2,
} from "lucide-react";
import { cityToSegment } from "@/lib/orte-shared";
import ErrorModal from "@/components/account/ErrorModal";
import {
  CONTENT_STEPS,
  isStepFilled,
  type PinData,
  type StudioFormState,
  type StudioStepId,
} from "./types";
import styles from "./StudioHub.module.css";

interface StudioHubProps {
  pin: PinData | null;
  formState: StudioFormState;
  isPremium: boolean;
  busyAction: "unpublish" | "delete" | null;
  statusMessage: string | null;
  statusSource?: "top" | "hero" | "manage";
  errorMessage: string | null;
  onClearError: () => void;
  onStartWizard: (stepId: StudioStepId) => void;
  onUnpublish: () => Promise<void>;
  onDeletePin: () => Promise<void>;
}

export default function StudioHub({
  pin,
  formState,
  isPremium,
  busyAction,
  statusMessage,
  statusSource = "hero",
  errorMessage,
  onClearError,
  onStartWizard,
  onUnpublish,
  onDeletePin,
}: StudioHubProps) {
  const [confirmMode, setConfirmMode] = useState<"unpublish" | "delete" | null>(
    null,
  );

  const isDraft = pin?.Bearbeitungsstatus === "entwurf";
  const isPending = pin?.Bearbeitungsstatus === "ausstehend";
  const isPublished = Boolean(pin && !isDraft && !isPending);

  const filledCount = CONTENT_STEPS.filter((step) =>
    isStepFilled(step.sectionKey, formState),
  ).length;
  const totalCount = CONTENT_STEPS.length;
  const progressPct = Math.round((filledCount / totalCount) * 100);

  // Pierwszy nieukończony krok (do przycisku "Entwurf fortsetzen")
  const firstUnfinishedStep: StudioStepId =
    CONTENT_STEPS.find((step) => {
      if (step.proOnly && !isPremium) return false;
      return !isStepFilled(step.sectionKey, formState);
    })?.id ?? "vorschau";

  const liveUrl =
    isPublished && pin?.slug && pin?.Stadt
      ? `/liste/${cityToSegment(pin.Stadt)}/${pin.slug}`
      : null;

  let statusLabel = "Neuer Audiopin";
  let statusClass = styles.statusNew;
  let heading = "Willkommen im FairFührer Studio";
  let intro =
    "Wir führen dich Schritt für Schritt durch deinen Audiopin — ein Feld nach dem anderen, ganz entspannt. Du kannst jederzeit einen Entwurf speichern und später weitermachen.";
  let primaryCtaLabel = "Audiopin jetzt starten";
  let primaryStartStep: StudioStepId = "name";

  if (isDraft) {
    statusLabel = "Entwurf gespeichert";
    statusClass = styles.statusDraft;
    heading = formState.name.trim()
      ? `Entwurf: ${formState.name.trim()}`
      : "Dein Audiopin-Entwurf wartet";
    intro =
      "Dein Entwurf ist sicher gespeichert und noch nicht öffentlich sichtbar. Mach genau dort weiter, wo du aufgehört hast, oder spring direkt zu einem beliebigen Schritt.";
    primaryCtaLabel =
      firstUnfinishedStep === "vorschau"
        ? "Entwurf prüfen & veröffentlichen"
        : "Entwurf fortsetzen";
    primaryStartStep = firstUnfinishedStep;
  } else if (isPending) {
    statusLabel = "In Prüfung";
    statusClass = styles.statusPending;
    heading = formState.name.trim() || "Dein eingereichter Audiopin";
    intro =
      "Dein Eintrag wurde zur Prüfung eingereicht. Du kannst ihn jederzeit überarbeiten, wieder als Entwurf zurückziehen oder vollständig löschen.";
    primaryCtaLabel = "Eintrag prüfen & aktualisieren";
    primaryStartStep = "vorschau";
  } else if (isPublished) {
    statusLabel = "Veröffentlicht";
    statusClass = styles.statusPublished;
    heading = formState.name.trim() || "Dein veröffentlichter Audiopin";
    intro =
      "Dein Audiopin ist live auf der Karte und in der Liste sichtbar. Du kannst einzelne Felder jederzeit aktualisieren, den Eintrag als Entwurf zurückziehen oder dauerhaft löschen.";
    primaryCtaLabel = "Eintrag prüfen & aktualisieren";
    primaryStartStep = "vorschau";
  }

  return (
    <div className={styles.hub}>
      <ErrorModal message={errorMessage} onClose={onClearError} />

      {statusMessage && statusSource === "top" && (
        <div className={styles.noticeBanner} role="status">
          {statusMessage}
        </div>
      )}

      <section className={styles.heroCard}>
        <div className={styles.badgeRow}>
          <span className={`${styles.statusBadge} ${statusClass}`}>
            {statusLabel}
          </span>
          <span
            className={`${styles.planBadge} ${isPremium ? styles.planBadgePro : ""}`}
          >
            <Sparkles size={13} aria-hidden="true" />
            {isPremium ? "Partner-Pin Aktiv (Pro)" : "Basis-Konto"}
          </span>
        </div>

        <h1 className={styles.title}>{heading}</h1>
        <p className={styles.intro}>{intro}</p>

        {pin && (
          <div className={styles.progressWrap}>
            <div className={styles.progressHeader}>
              <span>Fortschritt</span>
              <span>
                {filledCount} von {totalCount} Schritten ausgefüllt (
                {progressPct}%)
              </span>
            </div>
            <div className={styles.progressTrack} aria-hidden="true">
              <div
                className={styles.progressFill}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        <div className={styles.ctaRow}>
          <button
            type="button"
            className={styles.primaryCta}
            onClick={() => onStartWizard(primaryStartStep)}
          >
            {primaryCtaLabel}
            <ArrowRight size={18} aria-hidden="true" />
          </button>

          {liveUrl && (
            <a
              href={liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.secondaryLink}
            >
              Live-Seite ansehen
              <ExternalLink size={16} aria-hidden="true" />
            </a>
          )}

          {statusMessage && statusSource === "hero" && (
            <div className={styles.noticeBanner} role="status">
              {statusMessage}
            </div>
          )}
        </div>
      </section>

      {pin && (
        <section className={styles.stepsCard}>
          <h2 className={styles.stepsHeading}>
            Einzelne Felder direkt bearbeiten
          </h2>
          <div className={styles.stepsGrid}>
            {CONTENT_STEPS.map((step, index) => {
              const filled = isStepFilled(step.sectionKey, formState);
              return (
                <button
                  key={step.id}
                  type="button"
                  className={`${styles.stepTile} ${filled ? styles.stepTileDone : ""}`}
                  onClick={() => onStartWizard(step.id)}
                >
                  <span className={styles.stepTileLeft}>
                    <span
                      className={`${styles.stepNum} ${filled ? styles.stepNumDone : ""}`}
                    >
                      {filled ? (
                        <Check size={13} aria-hidden="true" />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span>{step.shortLabel}</span>
                  </span>
                  {step.proOnly && !isPremium ? (
                    <span className={styles.stepProTag}>Pro</span>
                  ) : (
                    <Pencil size={14} aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {pin && (
        <section className={styles.manageCard}>
          <h2 className={styles.manageTitle}>Verwaltung & Sichtbarkeit</h2>
          <div className={styles.manageActions}>
            {(isPublished || isPending) && (
              <button
                type="button"
                className={styles.unpublishBtn}
                disabled={busyAction !== null}
                onClick={() => setConfirmMode("unpublish")}
              >
                <ArchiveRestore size={16} aria-hidden="true" />
                Als Entwurf zurückziehen
              </button>
            )}
            <button
              type="button"
              className={styles.deleteBtn}
              disabled={busyAction !== null}
              onClick={() => setConfirmMode("delete")}
            >
              <Trash2 size={16} aria-hidden="true" />
              Audiopin dauerhaft löschen
            </button>

            {statusMessage && statusSource === "manage" && (
              <div className={styles.noticeBanner} role="status">
                {statusMessage}
              </div>
            )}
          </div>
        </section>
      )}

      {confirmMode && (
        <div
          className={styles.modalOverlay}
          role="dialog"
          aria-modal="true"
          aria-labelledby="studio-confirm-title"
        >
          <div className={styles.modalBox}>
            <h2 id="studio-confirm-title" className={styles.modalTitle}>
              {confirmMode === "unpublish"
                ? "Als Entwurf zurückziehen?"
                : "Audiopin dauerhaft löschen?"}
            </h2>
            <p className={styles.modalText}>
              {confirmMode === "unpublish"
                ? "Dein Audiopin wird von der Karte und der Liste entfernt und wieder als unveröffentlichter Entwurf gespeichert. Alle Texte, Fotos und Audiodateien bleiben erhalten."
                : "Achtung: Dein Audiopin sowie alle hochgeladenen Fotos und Audiodateien werden endgültig und unwiderruflich gelöscht. Danach kannst du jederzeit einen neuen Audiopin starten."}
            </p>
            <div className={styles.modalActions}>
              <button
                type="button"
                className={styles.modalCancel}
                disabled={busyAction !== null}
                onClick={() => setConfirmMode(null)}
              >
                Abbrechen
              </button>
              <button
                type="button"
                className={
                  confirmMode === "delete"
                    ? styles.modalConfirmDanger
                    : styles.modalConfirmWarn
                }
                disabled={busyAction !== null}
                onClick={async () => {
                  if (confirmMode === "unpublish") {
                    await onUnpublish();
                  } else {
                    await onDeletePin();
                  }
                  setConfirmMode(null);
                }}
              >
                {busyAction === "delete"
                  ? "Wird gelöscht …"
                  : busyAction === "unpublish"
                    ? "Wird zurückgezogen …"
                    : confirmMode === "delete"
                      ? "Endgültig löschen"
                      : "Als Entwurf speichern"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
