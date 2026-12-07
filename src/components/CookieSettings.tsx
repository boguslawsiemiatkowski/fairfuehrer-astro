// src/components/CookieSettings.tsx
import { openCookieSettings } from "@/stores/cookies";
import styles from "./CookieSettings.module.css";

export default function CookieSettings() {
  return (
    <button
      type="button"
      className={styles.cookieSettingsButton}
      onClick={openCookieSettings}
      aria-label="Cookies"
    >
      🍪 Cookies
    </button>
  );
}
