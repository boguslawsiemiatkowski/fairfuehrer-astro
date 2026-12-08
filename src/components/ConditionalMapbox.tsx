// src/components/ConditionalMapbox.tsx
import { useEffect, useState, type ReactNode } from "react";
import { useStore } from "@nanostores/react";
import { $hasConsented, $showBanner, initCookieStore } from "@/stores/cookies";
import { MapSkeleton } from "./MapWithFilters";
import styles from "./MapWithFilters.module.css";

interface ConditionalMapboxProps {
  children: ReactNode;
}

export function ConditionalMapbox({ children }: ConditionalMapboxProps) {
  const [hydrated, setHydrated] = useState(false);
  const hasConsented = useStore($hasConsented);
  const showBanner = useStore($showBanner);

  useEffect(() => {
    initCookieStore();
    setHydrated(true);
  }, []);

  if (!hydrated || (!hasConsented && !showBanner)) {
    return <MapSkeleton />;
  }

  if (!hasConsented) {
    return (
      <div className={styles.mapSkeleton} role="status" aria-live="polite">
        <div className={styles.mapSkeletonGrid} aria-hidden="true" />
        <div className={styles.mapSkeletonBadge}>
          <span className={styles.mapSkeletonText}>
            Karte wird geladen, nachdem Sie den Cookie-Einstellungen zugestimmt
            haben.
          </span>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
