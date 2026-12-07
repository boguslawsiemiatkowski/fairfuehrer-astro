// src/components/account/StudioTipps.tsx
import { useEffect, useId, useRef, useState } from "react";
import { Lightbulb, X } from "lucide-react";
import { STUDIO_TIPPS, type StudioSectionKey } from "@/utils/studioTipps";
import styles from "./StudioTipps.module.css";

export default function StudioTipps(props: {
  section: StudioSectionKey;
  className?: string;
}) {
  return <TippsPopover key={props.section} {...props} />;
}

function TippsPopover({
  section,
  className,
}: {
  section: StudioSectionKey;
  className?: string;
}) {
  const tipp = STUDIO_TIPPS[section];
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onPointerDown(e: PointerEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  if (!tipp) return null;

  return (
    <div ref={wrapRef} className={`${styles.wrap} ${className ?? ""}`}>
      <button
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={tipp.title}
        title={tipp.title}
        onClick={() => setOpen((v) => !v)}
      >
        <Lightbulb size={15} aria-hidden="true" />
      </button>

      {open && (
        <div id={popoverId} role="dialog" className={styles.popover}>
          <div className={styles.popoverHeader}>
            <span className={styles.popoverTitle}>{tipp.title}</span>
            <button
              type="button"
              className={styles.popoverCloseBtn}
              aria-label="Tipps schließen"
              onClick={() => setOpen(false)}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
          <ul className={styles.popoverList}>
            {tipp.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {tipp.footer && (
            <p className={styles.popoverFooter}>{tipp.footer}</p>
          )}
        </div>
      )}
    </div>
  );
}
