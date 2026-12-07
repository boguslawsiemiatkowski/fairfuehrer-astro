// src/components/PlaceGallery.tsx
// Vorschau-Kacheln samt Vollbild-Lightbox für Detailseiten und Kartenpanel.

import { useCallback, useState } from "react";
import { buildImageSrcSet, optimizeImageUrl } from "@/lib/media";
import Lightbox from "./Lightbox";
import styles from "./PlaceGallery.module.css";

type PlaceGalleryProps = {
  images: string[];
  name: string;
  variant?: "page" | "panel";
};

export default function PlaceGallery({
  images,
  name,
  variant = "page",
}: PlaceGalleryProps) {
  const [openAt, setOpenAt] = useState<number | null>(null);
  const handleClose = useCallback(() => setOpenAt(null), []);

  if (images.length === 0) return null;

  const widths = variant === "panel" ? [160, 320] : [300, 520, 800];
  const defaultWidth = variant === "panel" ? 320 : 520;
  const sizes =
    variant === "panel" ? "150px" : "(max-width: 900px) 45vw, 260px";

  return (
    <>
      <div className={`${styles.grid} ${styles[variant]}`}>
        {images.map((url, index) => (
          <button
            key={url}
            type="button"
            className={styles.tile}
            onClick={() => setOpenAt(index)}
            aria-label={`Bild ${index + 1} von ${images.length} vergrößern`}
          >
            <img
              src={optimizeImageUrl(url, defaultWidth)}
              srcSet={buildImageSrcSet(url, widths)}
              sizes={sizes}
              alt={`${name} — Bild ${index + 1}`}
              loading="lazy"
              decoding="async"
              className={styles.image}
            />
          </button>
        ))}
      </div>

      <Lightbox
        images={images}
        name={name}
        openAt={openAt}
        onClose={handleClose}
      />
    </>
  );
}
