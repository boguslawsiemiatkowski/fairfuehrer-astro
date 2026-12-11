// src/components/auth/LoginForm.tsx
import { useState, useCallback, useRef } from "react";
import { ArrowLeft, ArrowRight, MailCheck } from "lucide-react";
import { actions } from "astro:actions";
import { refreshAuth } from "@/stores/auth";
import { PUBLIC_TURNSTILE_SITE_KEY } from "astro:env/client";
import type { FormErrors } from "@/types/auth";
import TurnstileWidget, {
  type TurnstileWidgetHandle,
} from "@/components/TurnstileWidget";
import PasswordInput from "@/components/PasswordInput";
import ErrorModal from "@/components/account/ErrorModal";
import styles from "./LoginForm.module.css";

function getSafeRedirectPath(value: string | null, fallback = "/konto"): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return fallback;
  }
  return value;
}

interface LoginFormProps {
  rawRedirect: string | null;
  callbackError: string | null;
}

export default function LoginForm({
  rawRedirect,
  callbackError,
}: LoginFormProps) {
  const redirectTo = getSafeRedirectPath(rawRedirect, "/konto");
  const registerHref =
    rawRedirect && redirectTo !== "/konto"
      ? `/register?redirect=${encodeURIComponent(redirectTo)}`
      : "/register";

  const siteKey = PUBLIC_TURNSTILE_SITE_KEY ?? "";

  const [tab, setTab] = useState<"password" | "magic">(
    callbackError === "magiclink_expired" ? "magic" : "password",
  );
  const [showResendView, setShowResendView] = useState(
    callbackError === "confirmation_expired",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>(() => {
    if (callbackError === "magiclink_expired") {
      return {
        general:
          "Ihr Magic Link ist abgelaufen oder wurde bereits verwendet. Bitte fordern Sie unten einen neuen an.",
      };
    }
    if (callbackError === "auth_callback_failed") {
      return {
        general: "Anmeldung fehlgeschlagen. Bitte versuchen Sie es erneut.",
      };
    }
    return {};
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [magicSent, setMagicSent] = useState(false);
  const [resendSent, setResendSent] = useState(false);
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

  async function handlePasswordLogin(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});

    if (!turnstileToken) {
      setErrors({ general: "Bitte bestätigen Sie, dass Sie kein Roboter sind" });
      return;
    }

    setIsSubmitting(true);
    const { data, error } = await actions.auth.loginWithEmail({
      email,
      password,
      turnstileToken,
    });
    if (error || !data?.success) {
      setIsSubmitting(false);
      setErrors({
        general:
          data?.error ??
          error?.message ??
          "Anmeldung fehlgeschlagen. Bitte versuchen Sie es erneut.",
      });
      resetTurnstile();
      return;
    }

    try {
      await refreshAuth();
      const { navigate } = await import("astro:transitions/client");
      await navigate(redirectTo);
    } catch {
      window.location.assign(redirectTo);
    }
  }

  async function handleMagicLink(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});

    if (!turnstileToken) {
      setErrors({ general: "Bitte bestätigen Sie, dass Sie kein Roboter sind" });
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

    setMagicSent(true);
  }

  async function handleResendConfirmation(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});

    if (!turnstileToken) {
      setErrors({ general: "Bitte bestätigen Sie, dass Sie kein Roboter sind" });
      return;
    }

    setIsSubmitting(true);
    const { data, error } = await actions.auth.resendConfirmation({
      email,
      turnstileToken,
    });
    setIsSubmitting(false);

    if (error || !data?.success) {
      setErrors({
        general:
          data?.error ??
          error?.message ??
          "Bestätigungslink konnte nicht gesendet werden.",
      });
      resetTurnstile();
      return;
    }

    setResendSent(true);
  }

  if (showResendView) {
    return (
      <div className={styles.card}>
        <ErrorModal
          message={errors.general ?? null}
          onClose={() => setErrors({})}
        />
        <div className={styles.cardHeader}>
          <button
            type="button"
            onClick={() => {
              setShowResendView(false);
              setResendSent(false);
              setErrors({});
              resetTurnstile();
            }}
            className={styles.back}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Zurück zum Login</span>
          </button>
          <span className={styles.kicker}>E-Mail bestätigen</span>
          <h1 className={styles.title}>Bestätigungslink anfordern</h1>
        </div>

        <div className={styles.cardBody}>
          {resendSent ? (
            <div className={styles.successBox} role="status">
              <MailCheck size={38} color="#166534" aria-hidden="true" />
              <p className={styles.successText}>
                Wir haben Ihnen einen neuen Bestätigungslink an{" "}
                <strong>{email}</strong> gesendet. Bitte prüfen Sie Ihr
                Postfach.
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleResendConfirmation}
              className={styles.form}
              noValidate
            >
              <p className={styles.magicDescription}>
                {callbackError === "confirmation_expired"
                  ? "Ihr Bestätigungslink ist abgelaufen oder wurde bereits verwendet. Geben Sie Ihre E-Mail-Adresse ein, um einen neuen zu erhalten."
                  : "Geben Sie Ihre E-Mail-Adresse ein, um einen neuen Bestätigungslink zu erhalten."}
              </p>
              <div className={styles.field}>
                <label htmlFor="email-resend" className={styles.label}>
                  E-Mail
                </label>
                <input
                  id="email-resend"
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
                  : "Neuen Bestätigungslink senden"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const isUnconfirmedEmailError =
    errors.general?.includes("bestätigen Sie zuerst Ihre E-Mail-Adresse") ??
    false;

  const modalError =
    errors.general && !isUnconfirmedEmailError ? errors.general : null;

  return (
    <div className={styles.card}>
      <ErrorModal message={modalError} onClose={() => setErrors({})} />

      <div className={styles.cardHeader}>
        <span className={styles.kicker}>Fairführer-Konto</span>
        <h1 className={styles.title}>Anmelden</h1>
      </div>

      <div className={styles.cardBody}>
        <div className={styles.tabs}>
          <button
            className={`${styles.tab} ${tab === "password" ? styles.tabActive : ""}`}
            onClick={() => {
              setTab("password");
              setErrors({});
            }}
            type="button"
          >
            Passwort
          </button>
          <button
            className={`${styles.tab} ${tab === "magic" ? styles.tabActive : ""}`}
            onClick={() => {
              setTab("magic");
              setErrors({});
            }}
            type="button"
          >
            Magic Link
          </button>
        </div>

        {errors.general && isUnconfirmedEmailError && (
          <div className={styles.errorBox}>
            <span>{errors.general}</span>
            <button
              type="button"
              className={styles.inlineActionBtn}
              onClick={() => {
                setErrors({});
                setResendSent(false);
                setShowResendView(true);
                resetTurnstile();
              }}
            >
              <span>Bestätigungs-E-Mail erneut senden</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        {tab === "password" && (
          <form
            onSubmit={handlePasswordLogin}
            className={styles.form}
            noValidate
          >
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
            <div className={styles.field}>
              <label htmlFor="password" className={styles.label}>
                Passwort
              </label>
              <PasswordInput
                id="password"
                className={styles.input}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
            <div className={styles.forgotRow}>
              <a href="/passwort-vergessen" className={styles.link}>
                Passwort vergessen?
              </a>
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
              {isSubmitting ? "Wird angemeldet…" : "Anmelden"}
            </button>
          </form>
        )}

        {tab === "magic" && (
          <>
            {magicSent ? (
              <div className={styles.successBox} role="status">
                <MailCheck size={38} color="#166534" aria-hidden="true" />
                <p className={styles.successText}>
                  Wir haben Ihnen einen Magic Link an <strong>{email}</strong>{" "}
                  gesendet. Bitte prüfen Sie Ihr Postfach.
                </p>
              </div>
            ) : (
              <form
                onSubmit={handleMagicLink}
                className={styles.form}
                noValidate
              >
                <p className={styles.magicDescription}>
                  Kein Passwort nötig. Geben Sie Ihre E-Mail-Adresse ein und wir
                  senden Ihnen einen einmaligen Link — ein Klick darauf und Sie
                  sind sofort eingeloggt.
                </p>
                <div className={styles.field}>
                  <label htmlFor="email-magic" className={styles.label}>
                    E-Mail
                  </label>
                  <input
                    id="email-magic"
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
                  {isSubmitting ? "Wird gesendet…" : "Magic Link senden"}
                </button>
              </form>
            )}
          </>
        )}

        <p className={styles.registerLink}>
          Noch kein Konto?{" "}
          <a href={registerHref} className={styles.link}>
            Jetzt registrieren
          </a>
        </p>
      </div>
    </div>
  );
}
