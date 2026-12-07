// src/components/liste/ZertFilter.tsx
// Filter nach Zertifikat im Streifen über dem Kartenband auf /liste.

import { useEffect, useRef } from "react";
import { directusImageUrl } from "@/lib/media";
import styles from "./ZertFilter.module.css";

export type ZertOption = {
  slug: string;
  name: string;
  imageUuid?: string;
  count: number;
};

type ZertFilterProps = {
  options: ZertOption[];
  selected: string;
  onSelect: (slug: string) => void;
  open: boolean;
  onToggle: () => void;
};

export default function ZertFilter({
  options,
  selected,
  onSelect,
  open,
  onToggle,
}: ZertFilterProps) {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) onToggle();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onToggle();
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onToggle]);

  const active = options.find((o) => o.slug === selected);
  const activeLogoUrl = active?.imageUuid
    ? directusImageUrl(active.imageUuid, { width: 120 })
    : undefined;

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <button
        type="button"
        className={`${styles.trigger} ${active ? styles.triggerActive : ""}`}
        onClick={onToggle}
        aria-haspopup="true"
        aria-expanded={open}
      >
        {activeLogoUrl && (
          <img
            src={activeLogoUrl}
            alt=""
            width={120}
            height={60}
            loading="lazy"
            decoding="async"
            className={styles.triggerLogo}
          />
        )}
        <span className={styles.triggerLabel}>
          {active ? active.name : "Zertifikate"}
        </span>
        {active ? (
          <span className={styles.triggerCount}>{active.count}</span>
        ) : (
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className={open ? styles.chevronOpen : styles.chevron}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        )}
      </button>

      <div
        className={`${styles.menu} ${open ? styles.menuOpen : ""}`}
        role="menu"
        aria-label="Zertifikat wählen"
        aria-hidden={!open}
        inert={!open}
      >
        <div className={styles.menuHeader}>
          <h3 className={styles.menuTitle}>Zertifikate</h3>
          {selected ? (
            <button
              type="button"
              className={styles.resetButton}
              onClick={() => onSelect("")}
            >
              Aufheben
            </button>
          ) : (
            <span className={styles.menuCounter}>{options.length}</span>
          )}
        </div>

        <div className={styles.menuBody} role="group">
          {options.map((option) => {
            const isActive = option.slug === selected;
            const logoUrl = option.imageUuid
              ? directusImageUrl(option.imageUuid, { width: 160 })
              : undefined;

            return (
              <div
                key={option.slug}
                className={`${styles.row} ${
                  isActive ? styles.rowActive : styles.rowInactive
                }`}
              >
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  className={styles.rowButton}
                  onClick={() => onSelect(isActive ? "" : option.slug)}
                >
                  <span className={styles.logoBox}>
                    {logoUrl && (
                      <img
                        src={logoUrl}
                        alt=""
                        width={160}
                        height={80}
                        loading="lazy"
                        decoding="async"
                        className={styles.logo}
                      />
                    )}
                  </span>
                  <span className={styles.rowName}>{option.name}</span>
                  <span className={styles.rowCount}>{option.count}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
