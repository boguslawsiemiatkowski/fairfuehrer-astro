// src/components/PlaceInfoPanel.tsx
import { useRef, useEffect, useState, useCallback } from "react";
import { Phone, Navigation, ExternalLink } from "lucide-react";
import ColumnAudioPlayer from "./ColumnAudioPlayer";
import CategoryIcon, { categoryColorFor } from "./CategoryIcon";
import PlaceGallery from "./PlaceGallery";
import RoutePlannerSection from "./RoutePlannerSection";
import {
  audioUrlFor,
  buildImageSrcSet,
  directusImageUrl,
  optimizeImageUrl,
} from "@/lib/media";
import {
  cityToSegment,
  galleryUrls,
  mainImageUrl,
  sanitizeExternalUrl,
  sanitizeWordHtml,
} from "@/lib/orte-shared";
import type {
  RouteOrigin,
  RouteProfile,
  RouteResult,
  RouteStatus,
} from "@/hooks/useMapboxRoute";
import type { Place } from "@/types";
import styles from "./PlaceInfoPanel.module.css";

const descriptionCache = new Map<number, string | null>();

function resolveDetailHref(place: Place): string | null {
  const segment = cityToSegment(place.Stadt);
  if (!segment || !place.slug) return null;
  return `/liste/${segment}/${place.slug}`;
}

export interface PlaceRoutePlannerProps {
  allPlaces: Place[];
  isPlannerOpen: boolean;
  profile: RouteProfile;
  origin: RouteOrigin | null;
  status: RouteStatus;
  errorMessage: string | null;
  infoNotice: string | null;
  routeResult: RouteResult | null;
  isOriginFarForActiveMobility: boolean;
  onOpenPlanner: () => void;
  onCloseRoute: () => void;
  onChangeProfile: (profile: RouteProfile) => void;
  onSelectGpsOrigin: () => void;
  onSelectCustomOrigin: (origin: RouteOrigin) => void;
  onStartPickingOnMap: () => void;
  onCancelPickingOnMap: () => void;
  onFitRouteBounds: () => void;
}

interface PlaceInfoPanelProps {
  place: Place | null;
  isOpen: boolean;
  isVisible: boolean;
  onClose: () => void;
  routePlanner?: PlaceRoutePlannerProps;
  mobileMapPreview?: boolean;
}

export default function PlaceInfoPanel({
  place,
  isOpen,
  isVisible,
  onClose,
  routePlanner,
  mobileMapPreview = false,
}: PlaceInfoPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [isClosing, setIsClosing] = useState(false);

  const handleClose = useCallback(() => {
    setIsClosing(true);
    setTimeout(() => {
      onClose();
      setIsClosing(false);
    }, 380);
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || isClosing) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (routePlanner?.status === "picking-on-map") {
          routePlanner.onCancelPickingOnMap();
          return;
        }
        handleClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, isClosing, handleClose, routePlanner]);

  useEffect(() => {
    if (panelRef.current) {
      panelRef.current.scrollTop = 0;
    }
  }, [place?.id]);

  const isPickingOnMap = routePlanner?.status === "picking-on-map";
  const hideOnMobileForMap = isPickingOnMap || mobileMapPreview;
  const isActuallyOpen = isVisible && !isClosing;

  return (
    <>
      <div
        className={`${styles.panelBackdrop} ${
          isActuallyOpen && !hideOnMobileForMap ? styles.visible : ""
        }`}
        onClick={handleClose}
        aria-hidden="true"
      />

      <aside
        ref={panelRef}
        className={`${styles.infoPanel} ${isActuallyOpen ? styles.open : ""} ${
          hideOnMobileForMap ? styles.hiddenOnMobileForMap : ""
        }`}
        role="dialog"
        aria-modal={false}
        aria-hidden={!isActuallyOpen}
        aria-labelledby={place ? `place-title-${place.id}` : undefined}
        inert={!isActuallyOpen || undefined}
      >
        <button
          type="button"
          className={styles.closeButton}
          onClick={handleClose}
          aria-label="Schließen"
          title="Schließen"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        <div className={styles.panelContent}>
          {place ? (
            <PlaceContent
              key={place.id}
              place={place}
              routePlanner={routePlanner}
            />
          ) : (
            <EmptyState />
          )}
        </div>
      </aside>
    </>
  );
}

function PlaceContent({
  place,
  routePlanner,
}: {
  place: Place;
  routePlanner?: PlaceRoutePlannerProps;
}) {
  const galerie = galleryUrls(place);
  const safeLinkUrl = sanitizeExternalUrl(place.Link_URL);
  const audioUrl = audioUrlFor(place);
  const detailHref = resolveDetailHref(place);
  const firstCategory = place.Kategorie[0];
  const headerColor = categoryColorFor(firstCategory);

  const initialDescription =
    place.Vollbeschreibung !== undefined
      ? place.Vollbeschreibung
        ? sanitizeWordHtml(place.Vollbeschreibung)
        : null
      : descriptionCache.get(place.id);

  const [lazyDescription, setLazyDescription] = useState<
    string | null | undefined
  >(initialDescription);

  useEffect(() => {
    if (
      place.Vollbeschreibung !== undefined ||
      descriptionCache.has(place.id)
    ) {
      return;
    }

    const controller = new AbortController();

    fetch(`/api/orte/${place.id}/description`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ description: string | null }>;
      })
      .then((data) => {
        const sanitized = data.description
          ? sanitizeWordHtml(data.description)
          : null;
        descriptionCache.set(place.id, sanitized);
        setLazyDescription(sanitized);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error(
          `Nie udało się pobrać opisu dla miejsca ${place.id}:`,
          err,
        );
        setLazyDescription(null);
      });

    return () => controller.abort();
  }, [place.id, place.Vollbeschreibung]);

  const safeDescription =
    initialDescription !== undefined ? initialDescription : lazyDescription;
  const isLoadingDescription = safeDescription === undefined;
  const heroImageUrl = mainImageUrl(place);

  return (
    <>
      {heroImageUrl && (
        <div className={styles.mainImageSection}>
          <img
            src={optimizeImageUrl(heroImageUrl, 800, 80)}
            srcSet={buildImageSrcSet(heroImageUrl, [480, 800], 80)}
            sizes="(max-width: 768px) 100vw, 480px"
            alt={place.Name}
            width={800}
            height={600}
            decoding="async"
            className={styles.mainImage}
          />
        </div>
      )}

      <header
        className={styles.placeHeader}
        style={{ backgroundColor: headerColor }}
      >
        {place.Kategorie && place.Kategorie.length > 0 && (
          <div className={styles.categoryBadges}>
            {place.Kategorie.map((cat) => (
              <span key={cat.id} className={styles.categoryBadge}>
                <CategoryIcon
                  categoryId={cat.id}
                  color="rgba(255,255,255,0.22)"
                  strokeColor="#fff"
                  size={22}
                />
                <span>{cat.name}</span>
              </span>
            ))}
          </div>
        )}

        <h2 id={`place-title-${place.id}`} className={styles.placeName}>
          {place.Name}
        </h2>

        <p className={styles.placeAddress}>
          {place.Adresse}
          {place.Stadt && (
            <>
              <br />
              {place.Stadt}
              {place.Land ? `, ${place.Land}` : ""}
            </>
          )}
        </p>

        {place.Telefon && (
          <a
            href={`tel:${place.Telefon.replace(/\s+/g, "")}`}
            className={styles.placePhone}
          >
            <Phone size={15} aria-hidden="true" />
            <span>{place.Telefon}</span>
          </a>
        )}

        {audioUrl && (
          <div className={styles.audioPlayerWrap}>
            <ColumnAudioPlayer src={audioUrl} title={place.Name} />
          </div>
        )}
      </header>

      {(detailHref || safeLinkUrl || routePlanner) && (
        <div className={styles.actionsBar}>
          {detailHref && (
            <a href={detailHref} className={styles.primaryCta}>
              <span>Zur vollständigen Seite</span>
              <span className={styles.ctaArrow} aria-hidden="true">
                →
              </span>
            </a>
          )}

          {(routePlanner || safeLinkUrl) && (
            <div className={styles.secondaryActions}>
              {routePlanner && (
                <button
                  type="button"
                  onClick={() => {
                    if (routePlanner.isPlannerOpen) {
                      routePlanner.onCloseRoute();
                    } else {
                      routePlanner.onOpenPlanner();
                    }
                  }}
                  className={`${styles.secondaryCta} ${
                    routePlanner.isPlannerOpen ? styles.secondaryCtaActive : ""
                  }`}
                >
                  <Navigation size={15} aria-hidden="true" />
                  <span>
                    {routePlanner.isPlannerOpen
                      ? "Routenplaner aktiv"
                      : "Route hierhin"}
                  </span>
                </button>
              )}

              {safeLinkUrl && (
                <a
                  href={safeLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.secondaryCta}
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>{place.Link_Text || "Website besuchen"}</span>
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {routePlanner?.isPlannerOpen && (
        <RoutePlannerSection
          destination={place}
          allPlaces={routePlanner.allPlaces}
          profile={routePlanner.profile}
          origin={routePlanner.origin}
          status={routePlanner.status}
          errorMessage={routePlanner.errorMessage}
          infoNotice={routePlanner.infoNotice}
          routeResult={routePlanner.routeResult}
          isOriginFarForActiveMobility={
            routePlanner.isOriginFarForActiveMobility
          }
          onChangeProfile={routePlanner.onChangeProfile}
          onSelectGpsOrigin={routePlanner.onSelectGpsOrigin}
          onSelectCustomOrigin={routePlanner.onSelectCustomOrigin}
          onStartPickingOnMap={routePlanner.onStartPickingOnMap}
          onCancelPickingOnMap={routePlanner.onCancelPickingOnMap}
          onFitRouteBounds={routePlanner.onFitRouteBounds}
          onCloseRoute={routePlanner.onCloseRoute}
        />
      )}

      {isLoadingDescription ? (
        <div
          className={styles.infoSection}
          aria-busy="true"
          aria-label="Beschreibung wird geladen"
        >
          <div className={styles.descriptionSkeleton}>
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonLine} />
            <span className={styles.skeletonLineShort} />
          </div>
        </div>
      ) : (
        safeDescription && (
          <section className={styles.infoSection}>
            <div
              className={styles.description}
              dangerouslySetInnerHTML={{ __html: safeDescription }}
            />
          </section>
        )
      )}

      {galerie.length > 0 && (
        <section className={styles.infoSection}>
          <h4 className={styles.sectionTitle}>Bildergalerie</h4>
          <PlaceGallery images={galerie} name={place.Name} variant="panel" />
        </section>
      )}

      {place.Zertifizierungen && place.Zertifizierungen.length > 0 && (
        <section className={styles.infoSection}>
          <h4 className={styles.sectionTitle}>Zertifizierungen &amp; Labels</h4>
          <div className={styles.zertifizierungenGrid}>
            {place.Zertifizierungen.map((zert) => {
              const logoUrl = zert.imageUuid
                ? directusImageUrl(zert.imageUuid, { width: 240 })
                : undefined;
              return (
                <div key={zert.id} className={styles.zertifizierungItem}>
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={zert.name}
                      loading="lazy"
                      decoding="async"
                      className={styles.zertifizierungLogo}
                      title={zert.name}
                    />
                  ) : (
                    <span className={styles.zertifizierungName}>
                      {zert.name}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}

function EmptyState() {
  return (
    <div className={styles.emptyState}>
      <h2>Kein Ort ausgewählt</h2>
      <p>Wählen Sie einen Punkt auf der Karte aus, um Details zu sehen.</p>
    </div>
  );
}
