// src/components/account/PreviewErklaerungBtn.tsx
import { useEffect, useId, useRef, useState } from "react";
import { Lightbulb, X } from "lucide-react";
import {
  PREVIEW_ERKLAERUNG,
  type PreviewKey,
} from "@/utils/previewErklaerung";
import styles from "./PreviewErklaerungBtn.module.css";

export default function PreviewErklaerungBtn({
  preview,
}: {
  preview: PreviewKey;
}) {
  const data = PREVIEW_ERKLAERUNG[preview];
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return;
    const el = wrapRef.current;
    if (!el) return;

    const update = () => {
      const r = el.getBoundingClientRect();
      setPos({
        top: r.bottom + 8,
        right: Math.max(window.innerWidth - r.right, 12),
      });
    };
    update();

    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open]);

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

  if (!data) return null;

  return (
    <div ref={wrapRef} className={styles.wrap}>
      <button
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={`Was ist die ${data.title}-Ansicht?`}
        title={`Was ist die ${data.title}-Ansicht?`}
        onClick={() => setOpen((v) => !v)}
      >
        <Lightbulb size={14} aria-hidden="true" />
      </button>

      {open && pos && (
        <div
          id={popoverId}
          role="dialog"
          className={styles.popover}
          style={{ top: pos.top, right: pos.right }}
        >
          <div className={styles.popoverHeader}>
            <span className={styles.popoverTitle}>{data.title}</span>
            <button
              type="button"
              className={styles.popoverCloseBtn}
              aria-label="Erklärung schließen"
              onClick={() => setOpen(false)}
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>

          <p className={styles.popoverLead}>{data.wann}</p>

          <ul className={styles.popoverList}>
            {data.punkte.map((punkt) => (
              <li key={punkt}>{punkt}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
