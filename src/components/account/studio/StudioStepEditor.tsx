// src/components/account/studio/StudioStepEditor.tsx
import { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ImageUp,
  Lightbulb,
  MapPin,
  Mic,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import CategoryIcon, { categoryColorFor } from "@/components/CategoryIcon";
import ColumnAudioPlayer from "@/components/ColumnAudioPlayer";
import { STUDIO_TIPPS, type StudioSectionKey } from "@/utils/studioTipps";
import { directusImageUrl } from "@/lib/media";
import {
  fetchMapboxGeoSuggestions,
  MAX_BESCHREIBUNG,
  parseMapboxSuggestion,
  type GeocodingSuggestion,
} from "@/utils/pinFormHelpers";
import type {
  KategorieOption,
  StudioFormState,
  ZertOption,
} from "./types";
import styles from "./StudioFullscreenWizard.module.css";

interface StudioStepEditorProps {
  sectionKey: StudioSectionKey;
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
  validationError: string | null;
  onChange: (patch: Partial<StudioFormState>) => void;
  onUploadTitelbild: (file: File) => Promise<void>;
  onRemoveTitelbild: () => void;
  onUploadAudio: (file: File) => Promise<void>;
  onRemoveAudio: () => void;
  onUploadGalerie: (files: FileList) => Promise<void>;
  onRemoveGalerieItem: (junctionId: number | string) => void;
  onEnterAdvance?: () => void;
}

export default function StudioStepEditor({
  sectionKey,
  state,
  isPremium,
  kategorienOptions,
  zertOptions,
  uploading,
  uploadError,
  validationError,
  onChange,
  onUploadTitelbild,
  onRemoveTitelbild,
  onUploadAudio,
  onRemoveAudio,
  onUploadGalerie,
  onRemoveGalerieItem,
  onEnterAdvance,
}: StudioStepEditorProps) {
  const [geoQuery, setGeoQuery] = useState(
    [state.adresse, state.stadt].filter(Boolean).join(", "),
  );
  const [geoSuggestions, setGeoSuggestions] = useState<GeocodingSuggestion[]>(
    [],
  );
  const [geoLoading, setGeoLoading] = useState(false);
  const geoDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const titelbildInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const galerieInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (geoDebounceRef.current) clearTimeout(geoDebounceRef.current);
    };
  }, []);

  const tip = STUDIO_TIPPS[sectionKey];
  const isProLocked =
    !isPremium &&
    (sectionKey === "kontakt" ||
      sectionKey === "galerie" ||
      sectionKey === "zertifizierungen");

  const handleGeoInput = (value: string) => {
    setGeoQuery(value);
    if (geoDebounceRef.current) clearTimeout(geoDebounceRef.current);
    if (value.trim().length < 3) {
      setGeoSuggestions([]);
      setGeoLoading(false);
      return;
    }
    geoDebounceRef.current = setTimeout(() => {
      void fetchMapboxGeoSuggestions(value, setGeoSuggestions, setGeoLoading);
    }, 320);
  };

  const handleSelectGeo = (suggestion: GeocodingSuggestion) => {
    const parsed = parseMapboxSuggestion(suggestion);
    onChange({
      adresse: parsed.adresse || suggestion.text,
      stadt: parsed.stadt ?? "",
      land: parsed.land ?? "",
      coordinates: { lat: parsed.lat, lng: parsed.lng },
    });
    setGeoQuery(parsed.placeName);
    setGeoSuggestions([]);
  };

  const toggleKategorie = (id: number) => {
    const exists = state.kategorien.includes(id);
    const next = exists
      ? state.kategorien.filter((k) => k !== id)
      : [...state.kategorien, id];
    onChange({ kategorien: next });
  };

  const toggleZert = (id: string) => {
    const exists = state.zertifizierungen.includes(id);
    const next = exists
      ? state.zertifizierungen.filter((z) => z !== id)
      : [...state.zertifizierungen, id];
    onChange({ zertifizierungen: next });
  };

  return (
    <>
      {isProLocked ? (
        <div className={styles.proGateCard}>
          <h3 className={styles.proGateTitle}>
            <Sparkles size={20} color="#fc6c14" aria-hidden="true" />
            Exklusiv für Partner-Pin Aktiv (Pro)
          </h3>
          <p className={styles.proGateText}>
            {sectionKey === "kontakt"
              ? "Mit Partner-Pin Aktiv kannst du deine Telefonnummer und Website hinterlegen, damit Gäste dich direkt anrufen oder deine Website besuchen können."
              : sectionKey === "galerie"
                ? "Mit Partner-Pin Aktiv zeigst du bis zu 6 zusätzliche Fotos deines Ortes in einer eigenen Bildergalerie."
                : "Mit Partner-Pin Aktiv kannst du beliebig viele Nachhaltigkeits-Zertifikate und Siegel verknüpfen, nach denen Gäste filtern können."}
          </p>
          <p className={styles.proGateText}>
            Du kannst diesen Schritt einfach überspringen und deinen
            Basis-Eintrag trotzdem fertigstellen — oder jederzeit auf Pro
            upgraden.
          </p>
          <a href="/konto/partner/premium" className={styles.proGateLink}>
            <Sparkles size={16} aria-hidden="true" />
            Mehr zu Partner-Pin Aktiv (Pro)
          </a>
        </div>
      ) : (
        <div className={styles.fieldGroup}>
          {sectionKey === "name" && (
            <input
              type="text"
              className={styles.bigInput}
              placeholder="z. B. Bio-Hofladen Sonnenhof"
              value={state.name}
              maxLength={200}
              autoFocus
              onChange={(e) => onChange({ name: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && onEnterAdvance) {
                  e.preventDefault();
                  onEnterAdvance();
                }
              }}
            />
          )}

          {sectionKey === "kategorien" && (
            <div className={styles.optionGrid}>
              {kategorienOptions.map((cat) => {
                const idx = state.kategorien.indexOf(cat.id);
                const selected = idx >= 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`${styles.optionCard} ${selected ? styles.optionCardSelected : ""}`}
                    onClick={() => toggleKategorie(cat.id)}
                    aria-pressed={selected}
                  >
                    <CategoryIcon
                      categoryId={cat.id}
                      color={categoryColorFor(cat)}
                      size={28}
                    />
                    <span>{cat.name}</span>
                    {selected && (
                      <span className={styles.optionOrderBadge}>
                        {idx === 0 ? "Haupt" : `#${idx + 1}`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {sectionKey === "adresse" && (
            <>
              <label className={styles.fieldLabel}>
                Adresse suchen (Mapbox-Vorschlag wählen)
                <input
                  type="text"
                  className={styles.textInput}
                  placeholder="Straße, Hausnummer, Ort eingeben …"
                  value={geoQuery}
                  onChange={(e) => handleGeoInput(e.target.value)}
                />
              </label>

              {geoLoading && (
                <span style={{ fontSize: "0.86rem", color: "#64748b" }}>
                  Suche Adressvorschläge …
                </span>
              )}

              {geoSuggestions.length > 0 && (
                <div className={styles.geoList} role="listbox">
                  {geoSuggestions.map((s) => (
                    <button
                      key={`${s.place_name}-${s.center.join(",")}`}
                      type="button"
                      className={styles.geoItem}
                      onClick={() => handleSelectGeo(s)}
                    >
                      <MapPin size={16} color="#fc6c14" aria-hidden="true" />
                      <span>{s.place_name}</span>
                    </button>
                  ))}
                </div>
              )}

              {state.coordinates && (
                <div className={styles.geoSelectedBox}>
                  <strong>
                    Standort gesetzt: {state.adresse}, {state.stadt}
                    {state.land ? ` (${state.land})` : ""}
                  </strong>
                  <span>
                    Koordinaten: {state.coordinates.lat.toFixed(5)},{" "}
                    {state.coordinates.lng.toFixed(5)}
                  </span>
                </div>
              )}

              <div className={styles.twoCol}>
                <label className={styles.fieldLabel}>
                  Straße & Hausnummer
                  <input
                    type="text"
                    className={styles.textInput}
                    value={state.adresse}
                    maxLength={300}
                    onChange={(e) => onChange({ adresse: e.target.value })}
                  />
                </label>
                <label className={styles.fieldLabel}>
                  Stadt / Ort
                  <input
                    type="text"
                    className={styles.textInput}
                    value={state.stadt}
                    maxLength={120}
                    onChange={(e) => onChange({ stadt: e.target.value })}
                  />
                </label>
              </div>
              <label className={styles.fieldLabel}>
                Land
                <input
                  type="text"
                  className={styles.textInput}
                  placeholder="z. B. Deutschland, Österreich, Schweiz, Polen"
                  value={state.land}
                  maxLength={120}
                  onChange={(e) => onChange({ land: e.target.value })}
                />
              </label>
            </>
          )}

          {sectionKey === "titelbild" && (
            <>
              <input
                ref={titelbildInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onUploadTitelbild(file);
                  e.target.value = "";
                }}
              />
              {state.titelbildPreview ? (
                <div className={styles.previewImageWrap}>
                  <img
                    src={state.titelbildPreview}
                    alt="Vorschau Titelbild"
                    className={styles.previewImage}
                  />
                  <div className={styles.previewActions}>
                    <button
                      type="button"
                      className={styles.smallBtn}
                      disabled={uploading.titelbild}
                      onClick={() => titelbildInputRef.current?.click()}
                    >
                      <Upload size={15} aria-hidden="true" />
                      {uploading.titelbild ? "Lädt hoch …" : "Bild ersetzen"}
                    </button>
                    <button
                      type="button"
                      className={`${styles.smallBtn} ${styles.smallBtnDanger}`}
                      disabled={uploading.titelbild}
                      onClick={onRemoveTitelbild}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Entfernen
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={styles.uploadBox}
                  disabled={uploading.titelbild}
                  onClick={() => titelbildInputRef.current?.click()}
                >
                  <ImageUp size={32} color="#fc6c14" aria-hidden="true" />
                  <strong>
                    {uploading.titelbild
                      ? "Titelbild wird hochgeladen …"
                      : "Titelbild auswählen (JPG, PNG, WebP)"}
                  </strong>
                  <span style={{ fontSize: "0.86rem", color: "#64748b" }}>
                    Empfohlen: Querformat, max. 10 MB
                  </span>
                </button>
              )}
            </>
          )}

          {sectionKey === "audio" && (
            <>
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/wav,audio/ogg,audio/aac"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onUploadAudio(file);
                  e.target.value = "";
                }}
              />
              {state.audioPreview ? (
                <div className={styles.previewImageWrap}>
                  <div className={styles.audioSuccessBar}>
                    <CheckCircle2 size={18} aria-hidden="true" />
                    <span>Audiodatei erfolgreich hochgeladen</span>
                  </div>
                  <div
                    className={styles.audioPlayerStage}
                    style={{
                      backgroundColor: (() => {
                        const firstKat = kategorienOptions.find(
                          (k) => k.id === state.kategorien[0],
                        );
                        return firstKat
                          ? categoryColorFor({
                              id: firstKat.id,
                              color: firstKat.color,
                            })
                          : "#18222f";
                      })(),
                    }}
                  >
                    <ColumnAudioPlayer
                      src={state.audioPreview}
                      title={state.name || "Audioguide"}
                    />
                  </div>
                  <div className={styles.previewActions}>
                    <button
                      type="button"
                      className={styles.smallBtn}
                      disabled={uploading.audio}
                      onClick={() => audioInputRef.current?.click()}
                    >
                      <Upload size={15} aria-hidden="true" />
                      {uploading.audio ? "Lädt hoch …" : "Audio ersetzen"}
                    </button>
                    <button
                      type="button"
                      className={`${styles.smallBtn} ${styles.smallBtnDanger}`}
                      disabled={uploading.audio}
                      onClick={onRemoveAudio}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Entfernen
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={styles.uploadBox}
                  disabled={uploading.audio}
                  onClick={() => audioInputRef.current?.click()}
                >
                  <Mic size={32} color="#fc6c14" aria-hidden="true" />
                  <strong>
                    {uploading.audio
                      ? "Audiodatei wird hochgeladen …"
                      : "Audiodatei auswählen (MP3, M4A, WAV, OGG)"}
                  </strong>
                  <span style={{ fontSize: "0.86rem", color: "#64748b" }}>
                    Ideal: ca. 100 Sekunden · max. 20 MB
                  </span>
                </button>
              )}
            </>
          )}

          {sectionKey === "beschreibung" && (
            <>
              <textarea
                className={styles.textarea}
                placeholder="Erzähl deinen Gästen, was deinen Ort besonders macht …"
                value={state.vollbeschreibung}
                maxLength={MAX_BESCHREIBUNG}
                onChange={(e) =>
                  onChange({ vollbeschreibung: e.target.value })
                }
              />
              <div className={styles.charCounter}>
                <span>Richtwert: ca. 1.300–1.800 Zeichen</span>
                <span>
                  {state.vollbeschreibung.length} / {MAX_BESCHREIBUNG} Zeichen
                </span>
              </div>
            </>
          )}

          {sectionKey === "kontakt" && (
            <>
              <label className={styles.fieldLabel}>
                Telefonnummer (mit Ländervorwahl)
                <input
                  type="tel"
                  className={styles.textInput}
                  placeholder="z. B. +49 7531 123456"
                  value={state.telefon}
                  maxLength={80}
                  onChange={(e) => onChange({ telefon: e.target.value })}
                />
              </label>
              <label className={styles.fieldLabel}>
                Website-URL
                <input
                  type="url"
                  className={styles.textInput}
                  placeholder="https://www.deine-website.de"
                  value={state.linkUrl}
                  maxLength={500}
                  onChange={(e) => onChange({ linkUrl: e.target.value })}
                />
              </label>
            </>
          )}

          {sectionKey === "galerie" && (
            <>
              <input
                ref={galerieInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void onUploadGalerie(e.target.files);
                  }
                  e.target.value = "";
                }}
              />

              {state.galerieItems.length > 0 && (
                <div className={styles.galleryGrid}>
                  {state.galerieItems.map((item) => (
                    <div key={item.junctionId} className={styles.galleryCard}>
                      <img src={item.preview} alt="Galeriebild" />
                      <button
                        type="button"
                        className={styles.galleryRemoveBtn}
                        aria-label="Bild entfernen"
                        onClick={() => onRemoveGalerieItem(item.junctionId)}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {state.galerieItems.length < 6 && (
                <button
                  type="button"
                  className={styles.uploadBox}
                  disabled={uploading.galerie}
                  onClick={() => galerieInputRef.current?.click()}
                >
                  <ImageUp size={28} color="#fc6c14" aria-hidden="true" />
                  <strong>
                    {uploading.galerie
                      ? "Bilder werden hochgeladen …"
                      : `Galeriebilder hinzufügen (${state.galerieItems.length} / 6)`}
                  </strong>
                  <span style={{ fontSize: "0.86rem", color: "#64748b" }}>
                    JPG, PNG oder WebP · max. 6 Bilder insgesamt
                  </span>
                </button>
              )}
            </>
          )}

          {sectionKey === "zertifizierungen" && (
            <div className={styles.optionGrid}>
              {zertOptions.map((zert) => {
                const selected = state.zertifizierungen.includes(zert.id);
                const logoUrl = zert.imageUuid
                  ? directusImageUrl(zert.imageUuid, { width: 120 })
                  : null;
                return (
                  <button
                    key={zert.id}
                    type="button"
                    className={`${styles.optionCard} ${selected ? styles.optionCardSelected : ""}`}
                    onClick={() => toggleZert(zert.id)}
                    aria-pressed={selected}
                  >
                    {logoUrl && (
                      <img
                        src={logoUrl}
                        alt=""
                        className={styles.zertLogo}
                        loading="lazy"
                      />
                    )}
                    <span>{zert.name}</span>
                    {selected && (
                      <Check
                        size={16}
                        color="#166534"
                        className={styles.zertCheck}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {(validationError || uploadError) && (
        <p className={styles.fieldError} role="alert">
          {validationError || uploadError}
        </p>
      )}

      {tip && (
        <aside className={styles.tipBox}>
          <div className={styles.tipTitle}>
            <Lightbulb size={16} color="#fc6c14" aria-hidden="true" />
            <span>{tip.title}</span>
          </div>
          <ul className={styles.tipList}>
            {tip.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </aside>
      )}
    </>
  );
}
