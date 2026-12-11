// src/components/account/AudioPinStudio.tsx
// Nowe, modułowe Studio FairFührer:
// - Ekran startowy (StudioHub) z 3 stanami: nowy / zapisany szkic / opublikowany
// - Pełnoekranowy kreator krok-po-kroku (StudioFullscreenWizard) inspirowany Codrops FullscreenForm
// - Zapis szkicu na każdym kroku, edycja dowolnego pola, cofnięcie publikacji do szkicu i trwałe usunięcie.

import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthUser } from "@/types/auth";
import { isPremiumActiveForDates } from "@/types/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { uploadToDirectus } from "@/utils/pinFormHelpers";
import StudioHub from "./studio/StudioHub";
import StudioFullscreenWizard from "./studio/StudioFullscreenWizard";
import {
  assetUrl,
  type GalerieItem,
  type KategorieOption,
  type PinData,
  type StudioFormState,
  type StudioStepId,
  type ZertOption,
} from "./studio/types";

const EMPTY_FORM_STATE: StudioFormState = {
  name: "",
  adresse: "",
  stadt: "",
  land: "",
  coordinates: null,
  telefon: "",
  linkUrl: "",
  vollbeschreibung: "",
  kategorien: [],
  zertifizierungen: [],
  titelbildId: null,
  titelbildPreview: null,
  audioId: null,
  audioPreview: null,
  galerieItems: [],
};

function stripHtmlTags(html: string | null | undefined): string {
  if (!html) return "";
  return html
    .replace(/<\/p>\s*<p>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .trim();
}

function pinToFormState(pin: PinData): StudioFormState {
  const coords = pin.location?.coordinates;
  return {
    name: pin.Name ?? "",
    adresse: pin.Adresse ?? "",
    stadt: pin.Stadt ?? "",
    land: pin.Land ?? "",
    coordinates:
      Array.isArray(coords) && coords.length === 2
        ? { lng: coords[0], lat: coords[1] }
        : null,
    telefon: pin.Telefon ?? "",
    linkUrl: pin.Link_URL ?? "",
    vollbeschreibung: stripHtmlTags(pin.Vollbeschreibung),
    kategorien: (pin.Kategorie ?? []).map((k) => Number(k.Kategorie_id)),
    zertifizierungen: (pin.Zertifizierungen ?? []).map((z) =>
      String(z.Zertifizierungen_id),
    ),
    titelbildId: pin.Titelbild ?? null,
    titelbildPreview: pin.Titelbild ? assetUrl(pin.Titelbild) : null,
    audioId: pin.Audio ?? null,
    audioPreview: pin.Audio ? assetUrl(pin.Audio) : null,
    galerieItems: (pin.Galerie ?? []).map((g) => ({
      junctionId: g.id,
      fileId: g.directus_files_id,
      preview: assetUrl(g.directus_files_id),
      isNew: false,
    })),
  };
}

export default function AudioPinStudio({
  initialUser,
}: {
  initialUser: AuthUser;
}) {
  const user = initialUser;
  const isProFromInitial = isPremiumActiveForDates(
    user.profile?.premium_until,
    user.partnerProfile?.premium_until,
  );

  const [dbPremiumUntil, setDbPremiumUntil] = useState<string | null>(null);
  const isPremium =
    isProFromInitial ||
    isPremiumActiveForDates(
      user.profile?.premium_until,
      dbPremiumUntil ?? user.partnerProfile?.premium_until,
    );

  const [loading, setLoading] = useState(true);
  const [pin, setPin] = useState<PinData | null>(null);
  const [formState, setFormState] = useState<StudioFormState>(EMPTY_FORM_STATE);
  const [kategorienOptions, setKategorienOptions] = useState<KategorieOption[]>(
    [],
  );
  const [zertOptions, setZertOptions] = useState<ZertOption[]>([]);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStartStep, setWizardStartStep] = useState<StudioStepId>("name");

  const [uploading, setUploading] = useState({
    titelbild: false,
    audio: false,
    galerie: false,
  });
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [busyAction, setBusyAction] = useState<"unpublish" | "delete" | null>(
    null,
  );
  const [hubStatus, setHubStatus] = useState<string | null>(null);
  const [hubStatusSource, setHubStatusSource] = useState<
    "top" | "hero" | "manage"
  >("hero");
  const [hubError, setHubError] = useState<string | null>(null);

  // Śledzenie usuniętych zdjęć z galerii (do wysłania w PATCH Galerie_delete)
  const deletedGalleryIdsRef = useRef<number[]>([]);
  const dirtyRef = useRef(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    setHasUnsavedChanges(true);
  }, []);

  const markClean = useCallback(() => {
    dirtyRef.current = false;
    setHasUnsavedChanges(false);
  }, []);

  // Ostrzeżenie przeglądarki przed zamknięciem karty, gdy w otwartym kreatorze są niezapisane zmiany
  useEffect(() => {
    if (!wizardOpen) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [wizardOpen]);

  const loadPinById = useCallback(async (pinId: number | string) => {
    const res = await fetch(`/api/audiopin/${pinId}`, { cache: "no-store" });
    if (!res.ok) {
      if (res.status === 404) {
        setPin(null);
        setFormState(EMPTY_FORM_STATE);
        deletedGalleryIdsRef.current = [];
      }
      return null;
    }
    const data = (await res.json()) as PinData;
    setPin(data);
    setFormState(pinToFormState(data));
    deletedGalleryIdsRef.current = [];
    return data;
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const [optionsRes, partnerRes] = await Promise.all([
          fetch("/api/pin-optionen")
            .then(
              (r) =>
                r.json() as Promise<{
                  kategorien?: KategorieOption[];
                  zertifizierungen?: ZertOption[];
                }>,
            )
            .catch(() => ({ kategorien: [], zertifizierungen: [] })),
          supabase
            ? supabase
                .from("partner_profiles")
                .select("pin_id, premium_until")
                .eq("id", user.id)
                .single()
            : Promise.resolve({ data: null }),
        ]);

        if (cancelled) return;

        setKategorienOptions(optionsRes.kategorien ?? []);
        setZertOptions(optionsRes.zertifizierungen ?? []);

        if (partnerRes.data?.premium_until) {
          setDbPremiumUntil(partnerRes.data.premium_until);
        }

        const effectivePinId =
          partnerRes.data?.pin_id ?? user.partnerProfile?.pin_id ?? null;

        if (effectivePinId) {
          await loadPinById(effectivePinId);
        }
      } catch {
        if (!cancelled) {
          setHubError("Fehler beim Laden der Studio-Daten.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, [user.id, user.partnerProfile?.pin_id, loadPinById]);

  const handleFieldChange = useCallback((patch: Partial<StudioFormState>) => {
    markDirty();
    setFormState((prev) => ({ ...prev, ...patch }));
    setDraftSavedAt(null);
    setUploadError(null);
    setSubmitError(null);
  }, [markDirty]);

  const handleUploadTitelbild = useCallback(async (file: File) => {
    setUploadError(null);
    setUploading((u) => ({ ...u, titelbild: true }));
    try {
      const fileId = await uploadToDirectus(file);
      markDirty();
      setFormState((prev) => ({
        ...prev,
        titelbildId: fileId,
        titelbildPreview: assetUrl(fileId),
      }));
      setDraftSavedAt(null);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Upload fehlgeschlagen.",
      );
    } finally {
      setUploading((u) => ({ ...u, titelbild: false }));
    }
  }, [markDirty]);

  const handleRemoveTitelbild = useCallback(() => {
    markDirty();
    setFormState((prev) => ({
      ...prev,
      titelbildId: null,
      titelbildPreview: null,
    }));
    setDraftSavedAt(null);
  }, [markDirty]);

  const handleUploadAudio = useCallback(async (file: File) => {
    setUploadError(null);
    setUploading((u) => ({ ...u, audio: true }));
    try {
      const fileId = await uploadToDirectus(file);
      markDirty();
      setFormState((prev) => ({
        ...prev,
        audioId: fileId,
        audioPreview: assetUrl(fileId),
      }));
      setDraftSavedAt(null);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Audio-Upload fehlgeschlagen.",
      );
    } finally {
      setUploading((u) => ({ ...u, audio: false }));
    }
  }, [markDirty]);

  const handleRemoveAudio = useCallback(() => {
    markDirty();
    setFormState((prev) => ({
      ...prev,
      audioId: null,
      audioPreview: null,
    }));
    setDraftSavedAt(null);
  }, [markDirty]);

  const handleUploadGalerie = useCallback(
    async (files: FileList) => {
      setUploadError(null);
      const remainingSlots = Math.max(0, 6 - formState.galerieItems.length);
      if (remainingSlots === 0) return;

      const selected = Array.from(files).slice(0, remainingSlots);
      setUploading((u) => ({ ...u, galerie: true }));
      try {
        const uploaded: GalerieItem[] = [];
        for (const file of selected) {
          const fileId = await uploadToDirectus(file);
          uploaded.push({
            junctionId: `new-${fileId}`,
            fileId,
            preview: assetUrl(fileId),
            isNew: true,
          });
        }
        markDirty();
        setFormState((prev) => ({
          ...prev,
          galerieItems: [...prev.galerieItems, ...uploaded],
        }));
        setDraftSavedAt(null);
      } catch (err) {
        setUploadError(
          err instanceof Error
            ? err.message
            : "Galerie-Upload fehlgeschlagen.",
        );
      } finally {
        setUploading((u) => ({ ...u, galerie: false }));
      }
    },
    [formState.galerieItems.length, markDirty],
  );

  const handleRemoveGalerieItem = useCallback(
    (junctionId: number | string) => {
      markDirty();
      if (typeof junctionId === "number") {
        deletedGalleryIdsRef.current = [
          ...deletedGalleryIdsRef.current,
          junctionId,
        ];
      }
      setFormState((prev) => ({
        ...prev,
        galerieItems: prev.galerieItems.filter(
          (item) => item.junctionId !== junctionId,
        ),
      }));
      setDraftSavedAt(null);
    },
    [],
  );

  const persistPin = useCallback(
    async (mode: "draft" | "publish"): Promise<boolean> => {
      setSubmitError(null);
      setHubError(null);

      if (mode === "publish") {
        if (!formState.name.trim()) {
          setSubmitError("Bitte gib einen Namen für deinen Ort ein.");
          return false;
        }
        if (!formState.adresse.trim() || !formState.stadt.trim()) {
          setSubmitError("Name, Adresse und Stadt sind erforderlich.");
          return false;
        }
      }

      if (!pin) {
        // Tworzenie nowego pinu (szkic lub od razu publikacja)
        const payload = {
          entwurf: mode === "draft",
          Name: formState.name.trim(),
          Adresse: formState.adresse.trim(),
          Stadt: formState.stadt.trim(),
          Land: formState.land.trim() || null,
          Telefon: isPremium ? formState.telefon.trim() || null : null,
          Vollbeschreibung: formState.vollbeschreibung.trim() || null,
          Link_URL: isPremium ? formState.linkUrl.trim() || null : null,
          Breite: formState.coordinates?.lat ?? null,
          Lange: formState.coordinates?.lng ?? null,
          Titelbild: formState.titelbildId,
          Audio: formState.audioId,
          Galerie: isPremium
            ? formState.galerieItems.map((g) => g.fileId)
            : [],
          Kategorie: formState.kategorien,
          Zertifizierungen: isPremium ? formState.zertifizierungen : [],
        };

        const res = await fetch("/api/audiopin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = (await res.json().catch(() => ({}))) as {
          id?: number;
          error?: string;
        };
        if (!res.ok || !json.id) {
          setSubmitError(json.error || "Fehler beim Speichern.");
          return false;
        }
        markClean();
        deletedGalleryIdsRef.current = [];
        void loadPinById(json.id);
        return true;
      }

      // Aktualizacja istniejącego pinu (PATCH)
      const newGalleryIds = isPremium
        ? formState.galerieItems.filter((g) => g.isNew).map((g) => g.fileId)
        : [];
      const deletedGalleryIds = deletedGalleryIdsRef.current;

      const patchPayload: Record<string, unknown> = {
        Name: formState.name.trim(),
        Adresse: formState.adresse.trim(),
        Stadt: formState.stadt.trim(),
        Land: formState.land.trim() || null,
        Vollbeschreibung: formState.vollbeschreibung.trim() || null,
        Titelbild: formState.titelbildId,
        Audio: formState.audioId,
        Kategorie: formState.kategorien,
        location: formState.coordinates
          ? {
              type: "Point",
              coordinates: [
                formState.coordinates.lng,
                formState.coordinates.lat,
              ],
            }
          : null,
      };

      if (isPremium) {
        patchPayload.Telefon = formState.telefon.trim() || null;
        patchPayload.Link_URL = formState.linkUrl.trim() || null;
        patchPayload.Zertifizierungen = formState.zertifizierungen;
        if (newGalleryIds.length > 0) {
          patchPayload.Galerie_add = newGalleryIds;
        }
        if (deletedGalleryIds.length > 0) {
          patchPayload.Galerie_delete = deletedGalleryIds;
        }
      }

      if (mode === "publish") {
        patchPayload.publish = true;
      }

      const res = await fetch(`/api/audiopin/${pin.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patchPayload),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSubmitError(json.error || "Fehler beim Aktualisieren.");
        return false;
      }

      markClean();
      deletedGalleryIdsRef.current = [];
      // Odświeżenie z serwera w tle — nie blokuje zamknięcia modala po zapisie.
      void loadPinById(pin.id);
      return true;
    },
    [formState, pin, isPremium, loadPinById, markClean],
  );

  const handleSaveDraft = useCallback(
    async (closeAfter = false): Promise<boolean> => {
      // Jeśli pin już istnieje i użytkownik niczego nie zmienił, zamykamy natychmiast bez PATCH.
      if (closeAfter && pin && !dirtyRef.current) {
        setWizardOpen(false);
        return true;
      }
      setSavingDraft(true);
      try {
        const ok = await persistPin("draft");
        if (ok) {
          markClean();
          setDraftSavedAt(Date.now());
          if (closeAfter) {
            setWizardOpen(false);
            setHubStatusSource("hero");
            setHubStatus("Dein Entwurf wurde gespeichert.");
          }
        }
        return ok;
      } finally {
        setSavingDraft(false);
      }
    },
    [persistPin, pin, markClean],
  );

  const handlePublish = useCallback(async (): Promise<boolean> => {
    setPublishing(true);
    try {
      const ok = await persistPin("publish");
      if (ok) {
        setWizardOpen(false);
        setHubStatusSource("hero");
        setHubStatus(
          isPremium
            ? "Dein Audiopin ist live veröffentlicht!"
            : "Dein Audiopin wurde erfolgreich zur Prüfung eingereicht.",
        );
      }
      return ok;
    } finally {
      setPublishing(false);
    }
  }, [persistPin, isPremium]);

  const handleUnpublish = useCallback(async () => {
    if (!pin) return;
    setBusyAction("unpublish");
    setHubError(null);
    setHubStatus(null);
    try {
      const res = await fetch(`/api/audiopin/${pin.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ unpublish: true }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setHubError(json.error || "Fehler beim Zurückziehen.");
        return;
      }
      await loadPinById(pin.id);
      setHubStatusSource("manage");
      setHubStatus(
        "Dein Audiopin wurde wieder in einen unveröffentlichten Entwurf umgewandelt.",
      );
    } finally {
      setBusyAction(null);
    }
  }, [pin, loadPinById]);

  const handleDeletePin = useCallback(async () => {
    if (!pin) return;
    setBusyAction("delete");
    setHubError(null);
    setHubStatus(null);
    try {
      const res = await fetch(`/api/audiopin/${pin.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setHubError(json.error || "Fehler beim Löschen des Audiopins.");
        return;
      }
      setPin(null);
      setFormState(EMPTY_FORM_STATE);
      deletedGalleryIdsRef.current = [];
      setHubStatusSource("top");
      setHubStatus(
        "Dein Audiopin und alle zugehörigen Dateien wurden dauerhaft gelöscht.",
      );
    } finally {
      setBusyAction(null);
    }
  }, [pin]);

  const handleStartWizard = useCallback((stepId: StudioStepId) => {
    setHubStatus(null);
    setHubError(null);
    setSubmitError(null);
    setUploadError(null);
    setDraftSavedAt(null);
    setWizardStartStep(stepId);
    setWizardOpen(true);
  }, []);

  if (loading) {
    return (
      <div
        style={{
          padding: "3rem 1.5rem",
          textAlign: "center",
          fontFamily: "var(--font-fira)",
          color: "#475569",
        }}
      >
        Studio wird geladen …
      </div>
    );
  }

  return (
    <>
      <StudioHub
        pin={pin}
        formState={formState}
        isPremium={isPremium}
        busyAction={busyAction}
        statusMessage={hubStatus}
        statusSource={hubStatusSource}
        errorMessage={hubError}
        onClearError={() => setHubError(null)}
        onStartWizard={handleStartWizard}
        onUnpublish={handleUnpublish}
        onDeletePin={handleDeletePin}
      />

      {wizardOpen && (
        <StudioFullscreenWizard
          initialStepId={wizardStartStep}
          pin={pin}
          state={formState}
          isPremium={isPremium}
          kategorienOptions={kategorienOptions}
          zertOptions={zertOptions}
          uploading={uploading}
          uploadError={uploadError}
          savingDraft={savingDraft}
          publishing={publishing}
          hasUnsavedChanges={hasUnsavedChanges}
          draftSavedAt={draftSavedAt}
          submitError={submitError}
          onClearErrors={() => {
            setSubmitError(null);
            setUploadError(null);
          }}
          onChange={handleFieldChange}
          onUploadTitelbild={handleUploadTitelbild}
          onRemoveTitelbild={handleRemoveTitelbild}
          onUploadAudio={handleUploadAudio}
          onRemoveAudio={handleRemoveAudio}
          onUploadGalerie={handleUploadGalerie}
          onRemoveGalerieItem={handleRemoveGalerieItem}
          onSaveDraft={handleSaveDraft}
          onPublish={handlePublish}
          onClose={() => {
            markClean();
            setWizardOpen(false);
          }}
        />
      )}
    </>
  );
}
