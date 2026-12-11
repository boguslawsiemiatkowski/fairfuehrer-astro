// src/components/account/ReisenderEinstellungenForm.tsx
import { useState } from "react";
import { actions } from "astro:actions";
import { refreshAuth } from "@/stores/auth";
import type { AuthUser, FormErrors } from "@/types/auth";
import PasswordInput from "@/components/PasswordInput";
import PasswordChecklist from "@/components/PasswordChecklist";
import ErrorModal from "./ErrorModal";
import styles from "./Einstellungen.module.css";

function validatePassword(password: string): string | null {
  if (password.length < 8)
    return "Das Passwort muss mindestens 8 Zeichen lang sein.";
  if (!/[A-Z]/.test(password))
    return "Das Passwort muss mindestens einen Großbuchstaben enthalten.";
  if (!/[a-z]/.test(password))
    return "Das Passwort muss mindestens einen Kleinbuchstaben enthalten.";
  if (!/[0-9]/.test(password))
    return "Das Passwort muss mindestens eine Ziffer enthalten.";
  if (!/[^A-Za-z0-9]/.test(password))
    return "Das Passwort muss mindestens ein Sonderzeichen enthalten.";
  return null;
}

interface Props {
  initialUser: AuthUser;
}

export default function ReisenderEinstellungenForm({ initialUser }: Props) {
  const [currentUsername, setCurrentUsername] = useState(
    initialUser.profile?.username ?? "",
  );
  const [username, setUsername] = useState(
    initialUser.profile?.username ?? "",
  );
  const [usernameFieldError, setUsernameFieldError] = useState<
    string | undefined
  >();
  const [usernameError, setUsernameError] = useState<string | undefined>();
  const [usernameSuccess, setUsernameSuccess] = useState(false);
  const [isUsernameSubmitting, setIsUsernameSubmitting] = useState(false);

  const [newEmail, setNewEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>();
  const [emailSuccess, setEmailSuccess] = useState(false);
  const [isEmailSubmitting, setIsEmailSubmitting] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwErrors, setPwErrors] = useState<FormErrors>({});
  const [pwSuccess, setPwSuccess] = useState(false);
  const [isPwSubmitting, setIsPwSubmitting] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | undefined>();

  async function handleUsernameChange(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setUsernameFieldError(undefined);
    setUsernameError(undefined);
    setUsernameSuccess(false);

    const trimmed = username.trim();
    if (trimmed.length < 2) {
      setUsernameFieldError(
        "Der Benutzername muss mindestens 2 Zeichen lang sein.",
      );
      return;
    }
    if (trimmed.length > 60) {
      setUsernameFieldError(
        "Der Benutzername darf höchstens 60 Zeichen lang sein.",
      );
      return;
    }

    setIsUsernameSubmitting(true);
    const { data, error } = await actions.auth.updateConsumerProfile({
      username: trimmed,
    });
    setIsUsernameSubmitting(false);

    if (error || !data?.success) {
      setUsernameError(
        data?.error ??
          error?.message ??
          "Benutzername konnte nicht gespeichert werden.",
      );
      return;
    }

    setCurrentUsername(trimmed);
    setUsername(trimmed);
    setUsernameSuccess(true);
    await refreshAuth();
  }

  async function handleEmailChange(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setEmailError(undefined);
    setEmailSuccess(false);
    if (!newEmail.trim()) {
      setEmailError("Bitte geben Sie eine neue E-Mail-Adresse ein.");
      return;
    }
    setIsEmailSubmitting(true);
    const { data, error } = await actions.auth.updateEmail({
      newEmail: newEmail.trim(),
    });
    setIsEmailSubmitting(false);
    if (error || !data?.success) {
      setEmailError(
        data?.error ??
          error?.message ??
          "E-Mail-Adresse konnte nicht geändert werden.",
      );
      return;
    }
    setEmailSuccess(true);
    setNewEmail("");
  }

  async function handlePasswordChange(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setPwErrors({});
    setPwSuccess(false);
    const pwError = validatePassword(password);
    if (pwError) {
      setPwErrors({ password: pwError });
      return;
    }
    if (password !== confirmPassword) {
      setPwErrors({ confirmPassword: "Passwörter stimmen nicht überein." });
      return;
    }
    setIsPwSubmitting(true);
    const { data, error } = await actions.auth.updatePassword({ password });
    setIsPwSubmitting(false);
    if (error || !data?.success) {
      setPwErrors({
        general:
          data?.error ??
          error?.message ??
          "Passwort konnte nicht aktualisiert werden.",
      });
      return;
    }
    setPwSuccess(true);
    setPassword("");
    setConfirmPassword("");
  }

  async function handleDeleteAccount() {
    if (deleteConfirm !== "LÖSCHEN") {
      setDeleteError('Bitte geben Sie "LÖSCHEN" zur Bestätigung ein.');
      return;
    }
    setDeleteError(undefined);
    setIsDeleting(true);
    const { data, error } = await actions.auth.deleteAccount();
    if (error || !data?.success) {
      setIsDeleting(false);
      setDeleteError(
        data?.error ?? error?.message ?? "Konto konnte nicht gelöscht werden.",
      );
      return;
    }
    await refreshAuth();
    window.location.assign("/");
  }

  const activeModalError =
    usernameError ?? emailError ?? pwErrors.general ?? deleteError ?? null;

  const clearModalError = () => {
    setUsernameError(undefined);
    setEmailError(undefined);
    setPwErrors((prev) => ({ ...prev, general: undefined }));
    setDeleteError(undefined);
  };

  return (
    <div className={styles.wrapper}>
      <ErrorModal message={activeModalError} onClose={clearModalError} />

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Benutzername ändern</h2>
        <p className={styles.currentValue}>
          Aktueller Benutzername: <strong>{currentUsername || "—"}</strong>
        </p>
        <form
          onSubmit={handleUsernameChange}
          className={styles.form}
          noValidate
        >
          <div className={styles.field}>
            <label htmlFor="username" className={styles.label}>
              Benutzername
            </label>
            <input
              id="username"
              type="text"
              className={`${styles.input} ${usernameFieldError ? styles.inputError : ""}`}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (usernameFieldError) setUsernameFieldError(undefined);
                if (usernameSuccess) setUsernameSuccess(false);
              }}
              minLength={2}
              maxLength={60}
              autoComplete="username"
            />
            <span className={styles.fieldHint}>
              Dein öffentlich sichtbarer Name in der Community (2–60 Zeichen).
            </span>
            {usernameFieldError && (
              <span className={styles.fieldError}>{usernameFieldError}</span>
            )}
          </div>
          <div className={styles.actionRow}>
            <button
              type="submit"
              className={styles.button}
              disabled={isUsernameSubmitting}
            >
              {isUsernameSubmitting ? "Wird gespeichert…" : "Speichern"}
            </button>
            {usernameSuccess && (
              <p className={styles.successMessage} role="status">
                Benutzername erfolgreich geändert.
              </p>
            )}
          </div>
        </form>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>E-Mail-Adresse ändern</h2>
        <p className={styles.currentValue}>
          Aktuelle Adresse: <strong>{initialUser.email ?? "—"}</strong>
        </p>
        <form onSubmit={handleEmailChange} className={styles.form} noValidate>
          <div className={styles.field}>
            <label htmlFor="new-email" className={styles.label}>
              Neue E-Mail-Adresse
            </label>
            <input
              id="new-email"
              type="email"
              className={styles.input}
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              autoComplete="email"
            />
          </div>
          <div className={styles.actionRow}>
            <button
              type="submit"
              className={styles.button}
              disabled={isEmailSubmitting}
            >
              {isEmailSubmitting ? "Wird gesendet…" : "Ändern"}
            </button>
            {emailSuccess && (
              <p className={styles.successMessage} role="status">
                Bestätigungslink wurde an Ihre neue Adresse gesendet.
              </p>
            )}
          </div>
        </form>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>Passwort ändern</h2>
        <form
          onSubmit={handlePasswordChange}
          className={styles.form}
          noValidate
        >
          <div className={styles.field}>
            <label htmlFor="pw-new" className={styles.label}>
              Neues Passwort *
            </label>
            <PasswordInput
              id="pw-new"
              className={`${styles.input} ${pwErrors.password ? styles.inputError : ""}`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <PasswordChecklist password={password} />
            {pwErrors.password && (
              <span className={styles.fieldError}>{pwErrors.password}</span>
            )}
          </div>
          <div className={styles.field}>
            <label htmlFor="pw-confirm" className={styles.label}>
              Passwort bestätigen *
            </label>
            <PasswordInput
              id="pw-confirm"
              className={`${styles.input} ${pwErrors.confirmPassword ? styles.inputError : ""}`}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
            {pwErrors.confirmPassword && (
              <span className={styles.fieldError}>
                {pwErrors.confirmPassword}
              </span>
            )}
          </div>
          <div className={styles.actionRow}>
            <button
              type="submit"
              className={styles.button}
              disabled={isPwSubmitting}
            >
              {isPwSubmitting ? "Wird gespeichert…" : "Passwort aktualisieren"}
            </button>
            {pwSuccess && (
              <p className={styles.successMessage} role="status">
                Passwort erfolgreich geändert.
              </p>
            )}
          </div>
        </form>
      </section>

      <section className={`${styles.section} ${styles.dangerZone}`}>
        <h2 className={styles.sectionTitleDanger}>Konto löschen</h2>
        <p className={styles.dangerText}>
          Diese Aktion ist <strong>unwiderruflich</strong>. Alle Ihre Daten
          werden dauerhaft gelöscht.
        </p>
        <div className={styles.field}>
          <label htmlFor="delete-confirm" className={styles.label}>
            Geben Sie <strong>LÖSCHEN</strong> ein, um fortzufahren:
          </label>
          <input
            id="delete-confirm"
            type="text"
            className={styles.input}
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            autoComplete="off"
          />
        </div>
        <button
          type="button"
          onClick={handleDeleteAccount}
          disabled={isDeleting}
          className={styles.buttonDanger}
        >
          {isDeleting ? "Wird gelöscht…" : "Konto unwiderruflich löschen"}
        </button>
      </section>
    </div>
  );
}
