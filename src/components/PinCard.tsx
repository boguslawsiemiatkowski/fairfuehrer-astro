// src/components/PinCard.tsx
// Karta AudioPinu dla poziomej karuzeli na /liste.

import type { Place } from "@/types";
import CategoryIcon, { categoryColorFor } from "./CategoryIcon";
import { cityToSegment, mainImageUrl } from "@/lib/orte-shared";
import { buildImageSrcSet, optimizeImageUrl } from "@/lib/media";
import styles from "./PinCard.module.css";

export default function PinCard({ place }: { place: Place }) {
  const segment = cityToSegment(place.Stadt);
  const href = segment && place.slug ? `/liste/${segment}/${place.slug}` : null;
  const imageUrl = mainImageUrl(place);

  const location = [place.Stadt, place.Land].filter(Boolean).join(", ");

  const content = (
    <>
      {imageUrl && (
        <div className={styles.image}>
          <img
            src={optimizeImageUrl(imageUrl, 640)}
            srcSet={buildImageSrcSet(imageUrl, [400, 640, 840])}
            sizes="(max-width: 700px) 86vw, 420px"
            alt=""
            loading="lazy"
            decoding="async"
          />
        </div>
      )}

      <span className={styles.gradientTop} aria-hidden="true" />
      <span className={styles.gradientBottom} aria-hidden="true" />

      <div className={styles.bottom}>
        {place.Kategorie.length > 0 && (
          <div className={styles.chipWrap}>
            {place.Kategorie.map((cat) => (
              <CategoryIcon
                key={cat.id}
                categoryId={cat.id}
                color={categoryColorFor(cat)}
                size={40}
              />
            ))}
          </div>
        )}
        <h3 className={styles.name}>{place.Name}</h3>
        {location && <p className={styles.location}>{location}</p>}
      </div>
    </>
  );

  return href ? (
    <a href={href} className={styles.card}>
      {content}
    </a>
  ) : (
    <div className={styles.card}>{content}</div>
  );
}
