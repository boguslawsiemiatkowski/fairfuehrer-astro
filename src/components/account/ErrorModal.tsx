// src/components/account/ErrorModal.tsx
import { useEffect } from "react";
import { AlertCircle, X } from "lucide-react";
import styles from "./ErrorModal.module.css";

interface ErrorModalProps {
  message: string | null | undefined;
  title?: string;
  onClose: () => void;
}

export default function ErrorModal({
  message,
  title = "Etwas hat nicht geklappt",
  onClose,
}: ErrorModalProps) {
  useEffect(() => {
    if (!message) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [message, onClose]);

  if (!message) return null;

  return (
    <div
      className={styles.overlay}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="ff-error-modal-title"
      aria-describedby="ff-error-modal-msg"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.modal}>
        <div className={styles.header}>
          <div className={styles.titleRow}>
            <AlertCircle size={22} className={styles.icon} aria-hidden="true" />
            <h2 id="ff-error-modal-title" className={styles.title}>
              {title}
            </h2>
          </div>
          <button
            type="button"
            className={styles.closeIconBtn}
            onClick={onClose}
            aria-label="Fehlermeldung schließen"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p id="ff-error-modal-msg" className={styles.message}>
          {message}
        </p>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.confirmBtn}
            onClick={onClose}
          >
            Verstanden
          </button>
        </div>
      </div>
    </div>
  );
}
