// src/components/account/studio/StudioFullscreenWizard.tsx
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Save, Send, X } from "lucide-react";
import ErrorModal from "@/components/account/ErrorModal";
import {
  CONTENT_STEPS,
  isStepFilled,
  STUDIO_STEPS,
  type KategorieOption,
  type PinData,
  type StudioFormState,
  type StudioStepId,
  type ZertOption,
} from "./types";
import StudioStepEditor from "./StudioStepEditor";
import StudioReviewStep from "./StudioReviewStep";
import styles from "./StudioFullscreenWizard.module.css";

interface StudioFullscreenWizardProps {
  initialStepId: StudioStepId;
  pin: PinData | null;
  state: StudioFormState;
  isPremium: boolean;
  kategorienOptions: KategorieOption[];
  zertOptions: ZertOption[];
  uploading: {
    titelbild: boolean;
    audio: boolean;
    galerie: boolean;
  };
  uploadError: string | null;
  savingDraft: boolean;
  publishing: boolean;
  hasUnsavedChanges: boolean;
  draftSavedAt: number | null;
  submitError: string | null;
  onClearErrors: () => void;
  onChange: (patch: Partial<StudioFormState>) => void;
  onUploadTitelbild: (file: File) => Promise<void>;
  onRemoveTitelbild: () => void;
  onUploadAudio: (file: File) => Promise<void>;
  onRemoveAudio: () => void;
  onUploadGalerie: (files: FileList) => Promise<void>;
  onRemoveGalerieItem: (junctionId: number | string) => void;
  onSaveDraft: (closeAfter?: boolean) => Promise<boolean>;
  onPublish: () => Promise<boolean>;
  onClose: () => void;
}

export default function StudioFullscreenWizard({
  initialStepId,
  pin,
  state,
  isPremium,
  kategorienOptions,
  zertOptions,
  uploading,
  uploadError,
  savingDraft,
  publishing,
  hasUnsavedChanges,
  draftSavedAt,
  submitError,
  onClearErrors,
  onChange,
  onUploadTitelbild,
  onRemoveTitelbild,
  onUploadAudio,
  onRemoveAudio,
  onUploadGalerie,
  onRemoveGalerieItem,
  onSaveDraft,
  onPublish,
  onClose,
}: StudioFullscreenWizardProps) {
  const initialIndex = Math.max(
    0,
    STUDIO_STEPS.findIndex((s) => s.id === initialStepId),
  );
  const [stepIndex, setStepIndex] = useState(initialIndex);
  const [direction, setDirection] = useState<"next" | "prev">("next");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const currentStep = STUDIO_STEPS[stepIndex] ?? STUDIO_STEPS[0];
  const nextStep = STUDIO_STEPS[stepIndex + 1];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === STUDIO_STEPS.length - 1;
  const isProLockedStep = Boolean(currentStep.proOnly && !isPremium);
  const isAlreadyPublished = Boolean(
    pin &&
      pin.Bearbeitungsstatus !== "entwurf" &&
      pin.Bearbeitungsstatus !== "ausstehend",
  );
  const progressPct = Math.round(((stepIndex + 1) / STUDIO_STEPS.length) * 100);

  // Blokujemy scroll strony w tle, gdy wizard jest otwarty
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Przewiń treść kreatora na górę przy każdej zmianie kroku
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [stepIndex]);

  const requestClose = () => {
    if (hasUnsavedChanges) {
      setShowUnsavedDialog(true);
    } else {
      onClose();
    }
  };

  // Obsługa klawisza Escape (zamyka okno, gdy nie trwa zapis/upload i brak aktywnego modalu błędu)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showUnsavedDialog) {
        setShowUnsavedDialog(false);
        return;
      }
      if (validationError || submitError || uploadError) return;
      if (savingDraft || publishing || uploading.titelbild || uploading.audio || uploading.galerie) {
        return;
      }
      if (hasUnsavedChanges) {
        setShowUnsavedDialog(true);
      } else {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    hasUnsavedChanges,
    onClose,
    publishing,
    savingDraft,
    showUnsavedDialog,
    submitError,
    uploadError,
    uploading.audio,
    uploading.galerie,
    uploading.titelbild,
    validationError,
  ]);

  const goToIndex = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= STUDIO_STEPS.length) return;
    setValidationError(null);
    setDirection(targetIdx >= stepIndex ? "next" : "prev");
    setStepIndex(targetIdx);
  };

  const goToStepId = (id: StudioStepId) => {
    const idx = STUDIO_STEPS.findIndex((s) => s.id === id);
    if (idx >= 0) goToIndex(idx);
  };

  const handleNext = () => {
    setValidationError(null);

    if (nextStep) {
      goToIndex(stepIndex + 1);
    }
  };

  const handlePublishClick = async () => {
    setValidationError(null);
    if (!state.name.trim()) {
      goToStepId("name");
      setValidationError("Bitte gib einen Namen für deinen Ort ein.");
      return;
    }
    if (!state.adresse.trim() || !state.stadt.trim()) {
      goToStepId("adresse");
      setValidationError(
        "Bitte gib Adresse und Stadt an (am besten über die Vorschläge).",
      );
      return;
    }
    await onPublish();
  };

  const canSaveDraft =
    Boolean(pin) || CONTENT_STEPS.some((s) => isStepFilled(s.sectionKey, state));

  const handleSaveAndClose = async () => {
    if (canSaveDraft) {
      await onSaveDraft(true);
    } else {
      onClose();
    }
  };

  const anyBusy =
    savingDraft ||
    publishing ||
    uploading.titelbild ||
    uploading.audio ||
    uploading.galerie;

  const publishBtnLabel = publishing
    ? "Wird gespeichert …"
    : isAlreadyPublished
      ? "Änderungen speichern"
      : isPremium
        ? "Jetzt veröffentlichen"
        : "Zur Prüfung einreichen";

  const activeError = validationError || submitError || uploadError;

  return (
    <div
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="FairFührer Audiopin Studio"
    >
      <ErrorModal
        message={activeError}
        onClose={() => {
          setValidationError(null);
          onClearErrors();
        }}
      />

      {showUnsavedDialog && (
        <div
          className={styles.unsavedBackdrop}
          role="dialog"
          aria-modal="true"
          aria-labelledby="studio-unsaved-title"
        >
          <div className={styles.unsavedDialog}>
            <h3 id="studio-unsaved-title" className={styles.unsavedTitle}>
              Ungespeicherte Änderungen
            </h3>
            <p className={styles.unsavedText}>
              Du hast Änderungen vorgenommen, die noch nicht gespeichert wurden.
              Möchtest du sie als Entwurf sichern, bevor du das Studio schließt?
            </p>
            <div className={styles.unsavedActions}>
              <button
                type="button"
                className={styles.unsavedPrimaryBtn}
                disabled={anyBusy}
                onClick={async () => {
                  setShowUnsavedDialog(false);
                  await onSaveDraft(true);
                }}
              >
                <Save size={15} aria-hidden="true" />
                Als Entwurf speichern & schließen
              </button>
              <button
                type="button"
                className={styles.unsavedDiscardBtn}
                disabled={anyBusy}
                onClick={() => {
                  setShowUnsavedDialog(false);
                  onClose();
                }}
              >
                Ohne Speichern schließen
              </button>
              <button
                type="button"
                className={styles.unsavedCancelBtn}
                disabled={anyBusy}
                onClick={() => setShowUnsavedDialog(false)}
              >
                Weiter bearbeiten
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.topProgressTrack} aria-hidden="true">
        <div
          className={styles.topProgressFill}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <header className={styles.topBar}>
        <div className={styles.stepCounter}>
          <span className={styles.stepCounterNum}>
            {String(stepIndex + 1).padStart(2, "0")} /{" "}
            {String(STUDIO_STEPS.length).padStart(2, "0")}
          </span>
          <span>{currentStep.shortLabel}</span>
        </div>

        <nav className={styles.stepDots} aria-label="Schritte">
          {STUDIO_STEPS.map((step, idx) => {
            const filled = step.sectionKey
              ? isStepFilled(step.sectionKey, state)
              : false;
            const active = idx === stepIndex;
            return (
              <button
                key={step.id}
                type="button"
                className={`${styles.stepDot} ${
                  active
                    ? styles.stepDotActive
                    : filled
                      ? styles.stepDotFilled
                      : ""
                }`}
                onClick={() => goToIndex(idx)}
              >
                {filled && !active && <Check size={12} aria-hidden="true" />}
                {step.shortLabel}
              </button>
            );
          })}
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          {canSaveDraft && (
            <button
              type="button"
              className={styles.closeBtn}
              disabled={anyBusy}
              onClick={handleSaveAndClose}
            >
              <Save size={15} aria-hidden="true" />
              Speichern & schließen
            </button>
          )}
          <button
            type="button"
            className={styles.closeBtn}
            disabled={anyBusy}
            onClick={requestClose}
            aria-label="Studio schließen"
            title="Studio schließen"
          >
            <X size={16} aria-hidden="true" />
            {!canSaveDraft && "Schließen"}
          </button>
        </div>
      </header>

      <div ref={bodyRef} className={styles.body}>
        <div
          key={currentStep.id}
          className={`${styles.stepContainer} ${
            direction === "next" ? styles.animNext : styles.animPrev
          }`}
        >
          <div className={styles.stepHeader}>
            <div className={styles.stepKicker}>
              <span>Schritt {stepIndex + 1}</span>
              {currentStep.proOnly && (
                <span className={styles.proTag}>Pro</span>
              )}
            </div>
            <h2 className={styles.stepTitle}>{currentStep.title}</h2>
            <p className={styles.stepSubtitle}>{currentStep.subtitle}</p>
          </div>

          {currentStep.sectionKey ? (
            <StudioStepEditor
              sectionKey={currentStep.sectionKey}
              state={state}
              isPremium={isPremium}
              kategorienOptions={kategorienOptions}
              zertOptions={zertOptions}
              uploading={uploading}
              uploadError={null}
              validationError={null}
              onChange={onChange}
              onUploadTitelbild={onUploadTitelbild}
              onRemoveTitelbild={onRemoveTitelbild}
              onUploadAudio={onUploadAudio}
              onRemoveAudio={onRemoveAudio}
              onUploadGalerie={onUploadGalerie}
              onRemoveGalerieItem={onRemoveGalerieItem}
              onEnterAdvance={
                currentStep.id === "name" ? handleNext : undefined
              }
            />
          ) : (
            <StudioReviewStep
              state={state}
              kategorienOptions={kategorienOptions}
              zertOptions={zertOptions}
              isPremium={isPremium}
              submitError={null}
              onJumpToStep={goToStepId}
            />
          )}
        </div>
      </div>

      <footer className={styles.footerBar}>
        <div className={styles.footerLeft}>
          {!isFirst && (
            <button
              type="button"
              className={styles.backBtn}
              disabled={anyBusy}
              onClick={() => goToIndex(stepIndex - 1)}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Zurück
            </button>
          )}

          {!isAlreadyPublished && (
            <button
              type="button"
              className={styles.draftBtn}
              disabled={anyBusy || !canSaveDraft}
              title={
                !canSaveDraft
                  ? "Bitte zuerst mindestens ein Feld ausfüllen"
                  : "Als Entwurf speichern"
              }
              onClick={() => void onSaveDraft(false)}
            >
              <Save size={15} aria-hidden="true" />
              {savingDraft ? "Speichert …" : "Entwurf speichern"}
            </button>
          )}

          {draftSavedAt && !savingDraft && (
            <span className={styles.savedToast} role="status">
              <Check size={14} strokeWidth={2.75} aria-hidden="true" />
              Entwurf gespeichert
            </span>
          )}
        </div>

        {isLast ? (
          <button
            type="button"
            className={styles.nextBtn}
            disabled={anyBusy}
            onClick={() => void handlePublishClick()}
          >
            <Send size={16} aria-hidden="true" />
            {publishBtnLabel}
          </button>
        ) : (
          <button
            type="button"
            className={styles.nextBtn}
            disabled={anyBusy}
            onClick={handleNext}
          >
            {isProLockedStep
              ? `Überspringen zu: ${nextStep?.shortLabel ?? "Weiter"}`
              : `Weiter zu: ${nextStep?.shortLabel ?? "Weiter"}`}
            <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
      </footer>
    </div>
  );
}
