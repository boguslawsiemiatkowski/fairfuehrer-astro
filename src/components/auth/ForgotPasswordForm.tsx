// src/components/auth/ForgotPasswordForm.tsx
import { useState, useCallback, useRef } from "react";
import { ArrowLeft, MailCheck } from "lucide-react";
import { actions } from "astro:actions";
import { PUBLIC_TURNSTILE_SITE_KEY } from "astro:env/client";
import type { FormErrors } from "@/types/auth";
import TurnstileWidget, {
  type TurnstileWidgetHandle,
} from "@/components/TurnstileWidget";
import ErrorModal from "@/components/account/ErrorModal";
import styles from "./ForgotPasswordForm.module.css";

interface ForgotPasswordFormProps {
  callbackError: string | null;
}

export default function ForgotPasswordForm({
  callbackError,
}: ForgotPasswordFormProps) {
  const siteKey = PUBLIC_TURNSTILE_SITE_KEY ?? "";

  const [tab, setTab] = useState<"reset" | "magic">("reset");
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<FormErrors>(() => {
    if (callbackError === "recovery_expired") {
      return {
        general:
          "Ihr Link zum Zurücksetzen des Passworts ist abgelaufen oder wurde bereits verwendet. Bitte fordern Sie unten einen neuen an.",
      };
    }
    return {};
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);

  const handleTurnstileVerify = useCallback((token: string) => {
    setTurnstileToken(token);
  }, []);

  const handleTurnstileExpire = useCallback(() => {
    setTurnstileToken(null);
  }, []);

  const resetTurnstile = useCallback(() => {
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  }, []);

  async function handleReset(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});

    if (!turnstileToken) {
      setErrors({ general: "Bitte bestätigen Sie, dass Sie kein Roboter sind." });
      return;
    }

    setIsSubmitting(true);
    const { data, error } = await actions.auth.resetPassword({
      email,
      turnstileToken,
    });
    setIsSubmitting(false);

    if (error || !data?.success) {
      setErrors({
        general:
          data?.error ??
          error?.message ??
          "E-Mail konnte nicht gesendet werden.",
      });
      resetTurnstile();
      return;
    }

    setSent(true);
  }

  async function handleMagic(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});

    if (!turnstileToken) {
      setErrors({ general: "Bitte bestätigen Sie, dass Sie kein Roboter sind." });
      return;
    }

    setIsSubmitting(true);
    const { data, error } = await actions.auth.loginWithMagicLink({
      email,
      turnstileToken,
    });
    setIsSubmitting(false);

    if (error || !data?.success) {
      setErrors({
        general:
          data?.error ??
          error?.message ??
          "Magic Link konnte nicht gesendet werden.",
      });
      resetTurnstile();
      return;
    }

    setSent(true);
  }

  return (
    <div className={styles.card}>
      <ErrorModal
        message={errors.general ?? null}
        onClose={() => setErrors({})}
      />
      <div className={styles.cardHeader}>
        <a href="/login" className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Zurück zur Anmeldung</span>
        </a>
        <span className={styles.kicker}>Kontozugang</span>
        <h1 className={styles.title}>Passwort &amp; Zugang</h1>
      </div>

      <div className={styles.cardBody}>
        <div className={styles.tabs}>
          <button
            className={`${styles.tab} ${tab === "reset" ? styles.tabActive : ""}`}
            onClick={() => {
              setTab("reset");
              setSent(false);
              setErrors({});
            }}
            type="button"
          >
            Passwort zurücksetzen
          </button>
          <button
            className={`${styles.tab} ${tab === "magic" ? styles.tabActive : ""}`}
            onClick={() => {
              setTab("magic");
              setSent(false);
              setErrors({});
            }}
            type="button"
          >
            Magic Link
          </button>
        </div>

        {sent ? (
          <div className={styles.successBox} role="status">
            <MailCheck size={38} color="#166534" aria-hidden="true" />
            <p className={styles.successText}>
              {tab === "reset"
                ? "Wir haben Ihnen einen Link zum Zurücksetzen des Passworts gesendet. Bitte prüfen Sie Ihr Postfach."
                : "Wir haben Ihnen einen Magic Link gesendet. Bitte prüfen Sie Ihr Postfach."}
            </p>
          </div>
        ) : (
          <form
            onSubmit={tab === "reset" ? handleReset : handleMagic}
            className={styles.form}
            noValidate
          >
            <p className={styles.description}>
              {tab === "reset"
                ? "Geben Sie Ihre E-Mail-Adresse ein. Sie erhalten einen Link zum Zurücksetzen Ihres Passworts."
                : "Geben Sie Ihre E-Mail-Adresse ein. Sie erhalten einen Magic Link, mit dem Sie sich ohne Passwort anmelden können."}
            </p>
            <div className={styles.field}>
              <label htmlFor="email" className={styles.label}>
                E-Mail
              </label>
              <input
                id="email"
                type="email"
                className={styles.input}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <TurnstileWidget
              ref={turnstileRef}
              siteKey={siteKey}
              onVerify={handleTurnstileVerify}
              onExpire={handleTurnstileExpire}
            />
            <button
              type="submit"
              className={styles.submitButton}
              disabled={isSubmitting || !turnstileToken}
            >
              {isSubmitting
                ? "Wird gesendet…"
                : tab === "reset"
                  ? "Link senden"
                  : "Magic Link senden"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
