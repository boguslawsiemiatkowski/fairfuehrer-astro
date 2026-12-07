// src/components/Lightbox.tsx
// Vollbild-Galerie mit nativem <dialog>, CSS Scroll-Snap und IntersectionObserver.

import { useCallback, useEffect, useRef, useState } from "react";
import { buildImageSrcSet, optimizeImageUrl } from "@/lib/media";
import styles from "./Lightbox.module.css";

type LightboxProps = {
  images: string[];
  name: string;
  openAt: number | null;
  onClose: () => void;
};

export default function Lightbox({
  images,
  name,
  openAt,
  onClose,
}: LightboxProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(openAt ?? 0);

  const isOpen = openAt !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
      setCurrent(openAt);
      trackRef.current?.scrollTo({
        left: trackRef.current.clientWidth * openAt,
        behavior: "instant",
      });
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen, openAt]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => onClose();
    dialog.addEventListener("close", handleClose);
    return () => dialog.removeEventListener("close", handleClose);
  }, [onClose]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !isOpen) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const index = Number(
              (entry.target as HTMLElement).dataset.index ?? 0,
            );
            setCurrent(index);
          }
        }
      },
      { root: track, threshold: 0.6 },
    );

    for (const slide of track.children) observer.observe(slide);
    return () => observer.disconnect();
  }, [isOpen, images.length]);

  const goTo = useCallback((index: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollTo({
      left: track.clientWidth * index,
      behavior: "smooth",
    });
  }, []);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === "ArrowRight" && current < images.length - 1) {
        event.preventDefault();
        goTo(current + 1);
      } else if (event.key === "ArrowLeft" && current > 0) {
        event.preventDefault();
        goTo(current - 1);
      }
    },
    [current, goTo, images.length],
  );

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen]);

  if (images.length === 0) return null;

  const multiple = images.length > 1;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label={`Bildergalerie ${name}`}
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        className={styles.close}
        onClick={onClose}
        aria-label="Galerie schließen"
        title="Schließen (Esc)"
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>

      {multiple && (
        <p className={styles.counter} aria-live="polite">
          {current + 1} / {images.length}
        </p>
      )}

      <div ref={trackRef} className={styles.track}>
        {images.map((url, index) => (
          <div key={url} className={styles.slide} data-index={index}>
            <img
              src={optimizeImageUrl(url, 1400, 82)}
              srcSet={buildImageSrcSet(url, [800, 1400, 2000], 82)}
              sizes="94vw"
              alt={`${name} — Bild ${index + 1} von ${images.length}`}
              className={styles.image}
              loading={Math.abs(index - current) <= 1 ? "eager" : "lazy"}
              decoding="async"
            />
          </div>
        ))}
      </div>

      {multiple && (
        <>
          <button
            type="button"
            className={`${styles.nav} ${styles.prev}`}
            onClick={() => goTo(current - 1)}
            disabled={current === 0}
            aria-label="Vorheriges Bild"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            className={`${styles.nav} ${styles.next}`}
            onClick={() => goTo(current + 1)}
            disabled={current === images.length - 1}
            aria-label="Nächstes Bild"
          >
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
        </>
      )}
    </dialog>
  );
}
