// src/components/auth/ResetPasswordForm.tsx
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { actions } from "astro:actions";
import { refreshAuth } from "@/stores/auth";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";
import { strongPasswordSchema, firstZodError } from "@/lib/validations/api";
import type { FormErrors } from "@/types/auth";
import PasswordInput from "@/components/PasswordInput";
import PasswordChecklist from "@/components/PasswordChecklist";
import ErrorModal from "@/components/account/ErrorModal";
import styles from "./ResetPasswordForm.module.css";

export default function ResetPasswordForm() {
  const [isReady, setIsReady] = useState(false);
  const [isInvalidLink, setIsInvalidLink] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setIsInvalidLink(true);
      return;
    }
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setIsReady(true);
      } else {
        setIsInvalidLink(true);
      }
    });
  }, []);

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});

    const pwParsed = strongPasswordSchema.safeParse(password);
    if (!pwParsed.success) {
      setErrors({ password: firstZodError(pwParsed.error) });
      return;
    }

    if (password !== confirmPassword) {
      setErrors({ confirmPassword: "Passwörter stimmen nicht überein." });
      return;
    }

    setIsSubmitting(true);
    const { data, error } = await actions.auth.updatePassword({ password });
    setIsSubmitting(false);

    if (error || !data?.success) {
      setErrors({
        general:
          data?.error ??
          error?.message ??
          "Passwort konnte nicht aktualisiert werden.",
      });
      return;
    }

    setSuccess(true);
    setTimeout(async () => {
      const target = data.redirectTo ?? "/konto";
      try {
        await refreshAuth();
        const { navigate } = await import("astro:transitions/client");
        await navigate(target);
      } catch {
        window.location.assign(target);
      }
    }, 2000);
  }

  if (isInvalidLink) {
    return (
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.kicker}>Kontozugang</span>
          <h1 className={styles.title}>Link ungültig</h1>
        </div>
        <div className={styles.cardBody}>
          <p className={styles.errorMessage}>
            Dieser Link ist ungültig oder abgelaufen. Bitte fordern Sie einen
            neuen{" "}
            <a href="/passwort-vergessen" className={styles.link}>
              Passwort-Reset-Link
            </a>{" "}
            an.
          </p>
        </div>
      </div>
    );
  }

  if (!isReady) {
    return (
      <div className={styles.card}>
        <div className={styles.cardBody}>
          <p className={styles.loading}>Wird geladen…</p>
        </div>
      </div>
    );
  }

  if (success) {
    return (
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.kicker}>Kontozugang</span>
          <h1 className={styles.title}>Passwort geändert</h1>
        </div>
        <div className={styles.cardBody}>
          <div className={styles.successBox} role="status">
            <CheckCircle2 size={38} color="#166534" aria-hidden="true" />
            <p className={styles.successText}>
              Passwort erfolgreich geändert. Sie werden zu Ihrem Konto
              weitergeleitet…
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <ErrorModal
        message={errors.general ?? null}
        onClose={() => setErrors((prev) => ({ ...prev, general: undefined }))}
      />
      <div className={styles.cardHeader}>
        <span className={styles.kicker}>Kontozugang</span>
        <h1 className={styles.title}>Neues Passwort festlegen</h1>
      </div>

      <div className={styles.cardBody}>
        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          <div className={styles.field}>
            <label htmlFor="password" className={styles.label}>
              Neues Passwort *
            </label>
            <PasswordInput
              id="password"
              className={`${styles.input} ${errors.password ? styles.inputError : ""}`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <PasswordChecklist password={password} />
            {errors.password && (
              <span className={styles.fieldError}>{errors.password}</span>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor="confirmPassword" className={styles.label}>
              Passwort bestätigen *
            </label>
            <PasswordInput
              id="confirmPassword"
              className={`${styles.input} ${errors.confirmPassword ? styles.inputError : ""}`}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
            {errors.confirmPassword && (
              <span className={styles.fieldError}>
                {errors.confirmPassword}
              </span>
            )}
          </div>

          <button
            type="submit"
            className={styles.submitButton}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Wird gespeichert…" : "Passwort speichern"}
          </button>
        </form>
      </div>
    </div>
  );
}
