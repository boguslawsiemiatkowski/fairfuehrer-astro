// src/components/PlaceRail.tsx
// Waagerecht scrollbares Kartenband mit Maus-Ziehen, Pfeiltasten und Scroll-Speicherung.

import { useCallback, useEffect, useRef, useState } from "react";
import type { Place } from "@/types";
import PinCard from "./PinCard";
import styles from "./PlaceRail.module.css";

interface PlaceRailProps {
  places: Place[];
  label: string;
  resetKey?: string;
}

const CARD_GAP = 12;
const DRAG_THRESHOLD = 6;

export const RAIL_SCROLL_PREFIX = "fairfuehrer:railScroll:";

export default function PlaceRail({ places, label, resetKey }: PlaceRailProps) {
  const railRef = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const [dragging, setDragging] = useState(false);

  const drag = useRef({ active: false, startX: 0, startScroll: 0, moved: 0 });
  const isRestoringRef = useRef(true);

  const updateEdges = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }, []);

  const handleScroll = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    updateEdges();
    if (isRestoringRef.current || !resetKey) return;
    if (
      typeof window !== "undefined" &&
      window.location.pathname !== "/liste"
    ) {
      return;
    }
    if (el.clientWidth === 0) return;

    try {
      sessionStorage.setItem(
        `${RAIL_SCROLL_PREFIX}${resetKey}`,
        String(Math.round(el.scrollLeft)),
      );
    } catch {
      // Ignoruj błędy dostępu do sessionStorage
    }
  }, [resetKey, updateEdges]);

  const onClickCapture = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const el = railRef.current;
      if (!el || !resetKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (anchor) {
        try {
          sessionStorage.setItem(
            `${RAIL_SCROLL_PREFIX}${resetKey}`,
            String(Math.round(el.scrollLeft)),
          );
        } catch {
          // Ignoruj błędy dostępu do sessionStorage
        }
        isRestoringRef.current = true;
      }
    },
    [resetKey],
  );

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;

    isRestoringRef.current = true;
    let targetScroll = 0;

    if (resetKey) {
      try {
        const savedScroll = sessionStorage.getItem(
          `${RAIL_SCROLL_PREFIX}${resetKey}`,
        );
        if (savedScroll !== null) {
          const parsed = Number(savedScroll);
          if (Number.isFinite(parsed) && parsed > 0) {
            const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
            targetScroll = maxScroll > 0 ? Math.min(parsed, maxScroll) : 0;
          }
        }
      } catch {
        // Ignoruj błędy sessionStorage
      }
    }

    el.style.scrollSnapType = "none";
    el.style.scrollBehavior = "auto";
    el.scrollLeft = targetScroll;
    updateEdges();

    let raf1 = 0;
    let raf2 = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const clampToEnd = (container: HTMLDivElement) => {
      const maxScroll = Math.max(
        0,
        container.scrollWidth - container.clientWidth,
      );
      return maxScroll > 0 ? Math.min(targetScroll, maxScroll) : 0;
    };

    raf1 = requestAnimationFrame(() => {
      if (railRef.current) {
        railRef.current.scrollLeft = clampToEnd(railRef.current);
        updateEdges();
      }
      raf2 = requestAnimationFrame(() => {
        if (railRef.current) {
          railRef.current.scrollLeft = clampToEnd(railRef.current);
          railRef.current.style.scrollSnapType = "";
          railRef.current.style.scrollBehavior = "";
          updateEdges();
        }
        timerId = setTimeout(() => {
          isRestoringRef.current = false;
        }, 80);
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (timerId !== null) clearTimeout(timerId);
      el.style.scrollSnapType = "";
      el.style.scrollBehavior = "";
    };
  }, [resetKey, places.length, updateEdges]);

  const scrollByCards = useCallback((direction: 1 | -1) => {
    const el = railRef.current;
    if (!el) return;
    const first = el.firstElementChild as HTMLElement | null;
    const step = (first?.offsetWidth ?? 300) + CARD_GAP;
    const cards = Math.max(1, Math.floor(el.clientWidth / step));
    el.scrollBy({ left: direction * step * cards, behavior: "smooth" });
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const el = railRef.current;
    if (!el) return;
    drag.current = {
      active: true,
      startX: e.clientX,
      startScroll: el.scrollLeft,
      moved: 0,
    };
  }, []);

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const el = railRef.current;
      if (!el || !drag.current.active) return;
      const delta = e.clientX - drag.current.startX;
      drag.current.moved = Math.abs(delta);
      if (drag.current.moved > DRAG_THRESHOLD) {
        if (!dragging) setDragging(true);
        el.scrollLeft = drag.current.startScroll - delta;
      }
    },
    [dragging],
  );

  const endDrag = useCallback(() => {
    if (!drag.current.active) return;
    drag.current.active = false;
    setDragging(false);
    handleScroll();
  }, [handleScroll]);

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        scrollByCards(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        scrollByCards(-1);
      }
    },
    [scrollByCards],
  );

  if (places.length === 0) return null;

  return (
    <div className={styles.wrapper}>
      <button
        type="button"
        className={`${styles.arrow} ${styles.arrowLeft} ${atStart ? styles.arrowHidden : ""}`}
        onClick={() => scrollByCards(-1)}
        aria-label="Nach links blättern"
        tabIndex={atStart ? -1 : 0}
      >
        <span aria-hidden="true">‹</span>
      </button>

      <div
        ref={railRef}
        className={`${styles.rail} ${dragging ? styles.dragging : ""}`}
        onScroll={handleScroll}
        onClickCapture={onClickCapture}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onKeyDown={onKeyDown}
        role="group"
        aria-label={label}
        tabIndex={0}
      >
        {places.map((place) => (
          <div key={place.id} className={styles.item}>
            <PinCard place={place} />
          </div>
        ))}
      </div>

      <button
        type="button"
        className={`${styles.arrow} ${styles.arrowRight} ${atEnd ? styles.arrowHidden : ""}`}
        onClick={() => scrollByCards(1)}
        aria-label="Nach rechts blättern"
        tabIndex={atEnd ? -1 : 0}
      >
        <span aria-hidden="true">›</span>
      </button>
    </div>
  );
}
