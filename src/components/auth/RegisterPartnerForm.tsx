// src/components/auth/RegisterPartnerForm.tsx
import { useState, useCallback, useRef } from "react";
import { ArrowLeft, MailCheck } from "lucide-react";
import { actions } from "astro:actions";
import { PUBLIC_TURNSTILE_SITE_KEY } from "astro:env/client";
import type { FormErrors } from "@/types/auth";
import TurnstileWidget, {
  type TurnstileWidgetHandle,
} from "@/components/TurnstileWidget";
import PasswordInput from "@/components/PasswordInput";
import PasswordChecklist from "@/components/PasswordChecklist";
import ErrorModal from "@/components/account/ErrorModal";
import { COUNTRIES, getCountry } from "@/lib/countries";
import styles from "./RegisterPartnerForm.module.css";

function getSafeRedirectPath(value: string | null): string | null {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\")
  ) {
    return null;
  }
  return value;
}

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

interface RegisterPartnerFormProps {
  rawRedirect: string | null;
}

export default function RegisterPartnerForm({
  rawRedirect,
}: RegisterPartnerFormProps) {
  const safeRedirect = getSafeRedirectPath(rawRedirect);
  const redirectQuery = safeRedirect
    ? `?redirect=${encodeURIComponent(safeRedirect)}`
    : "";
  const siteKey = PUBLIC_TURNSTILE_SITE_KEY ?? "";

  const [fields, setFields] = useState({
    email: "",
    password: "",
    confirmPassword: "",
    firstName: "",
    lastName: "",
    companyName: "",
    street: "",
    city: "",
    postalCode: "",
    country: "DE",
    contactEmail: "",
    phone: "",
    taxIdValue: "",
    websiteUrl: "",
  });
  const [noEuVat, setNoEuVat] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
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

  function set(key: keyof typeof fields) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setFields((prev) => ({ ...prev, [key]: e.target.value }));
  }

  function handleCountryChange(e: React.ChangeEvent<HTMLSelectElement>) {
    setFields((prev) => ({ ...prev, country: e.target.value, taxIdValue: "" }));
    setNoEuVat(false);
    setErrors((prev) => ({ ...prev, taxIdValue: undefined }));
  }

  const selectedCountry = getCountry(fields.country);

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});

    const newErrors: FormErrors = {};

    if (!fields.companyName) newErrors.companyName = "Pflichtfeld";
    if (!fields.street) newErrors.street = "Pflichtfeld";
    if (!fields.postalCode) newErrors.postalCode = "Pflichtfeld";
    if (!fields.city) newErrors.city = "Pflichtfeld";

    if (selectedCountry?.taxGroup === "DE" && !fields.taxIdValue) {
      newErrors.taxIdValue = "Pflichtfeld";
    } else if (
      selectedCountry?.taxGroup === "EU" &&
      !noEuVat &&
      !fields.taxIdValue
    ) {
      newErrors.taxIdValue =
        "Bitte geben Sie Ihre EU-USt-IdNr. ein oder aktivieren Sie die Checkbox unten.";
    }

    if (!fields.firstName) newErrors.firstName = "Pflichtfeld";
    if (!fields.lastName) newErrors.lastName = "Pflichtfeld";
    if (!fields.contactEmail) newErrors.contactEmail = "Pflichtfeld";

    if (!fields.email) newErrors.email = "Pflichtfeld";
    if (!fields.password) {
      newErrors.password = "Pflichtfeld";
    } else {
      const pwError = validatePassword(fields.password);
      if (pwError) newErrors.password = pwError;
    }
    if (fields.password !== fields.confirmPassword)
      newErrors.confirmPassword = "Passwörter stimmen nicht überein.";

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    if (!turnstileToken) {
      setErrors({
        general: "Bitte bestätigen Sie, dass Sie kein Roboter sind.",
      });
      return;
    }

    setIsSubmitting(true);
    const { data, error } = await actions.auth.registerPartner({
      email: fields.email,
      password: fields.password,
      confirmPassword: fields.confirmPassword,
      firstName: fields.firstName,
      lastName: fields.lastName,
      companyName: fields.companyName,
      street: fields.street,
      postalCode: fields.postalCode,
      city: fields.city,
      country: fields.country,
      businessEmail: fields.contactEmail,
      phone: fields.phone,
      taxIdValue: fields.taxIdValue,
      noEuVat,
      websiteUrl: fields.websiteUrl,
      turnstileToken,
    });
    setIsSubmitting(false);

    if (error || !data?.success) {
      setErrors({
        general:
          data?.error ??
          error?.message ??
          "Registrierung fehlgeschlagen. Bitte versuchen Sie es erneut.",
      });
      resetTurnstile();
      return;
    }

    setSuccess(true);
  }

  if (success) {
    return (
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <span className={styles.kicker}>Registrierung abgeschlossen</span>
          <h2 className={styles.title}>Fast geschafft!</h2>
        </div>
        <div className={styles.cardBody}>
          <div className={styles.successBox} role="status">
            <div className={styles.successIconWrap}>
              <MailCheck size={34} color="#166534" aria-hidden="true" />
            </div>
            <p className={styles.successText}>
              Wir haben eine Bestätigungs-E-Mail an{" "}
              <strong>{fields.email}</strong> gesendet.
            </p>
            <p className={styles.successText}>
              Bitte klicken Sie auf den Link in der E-Mail, um Ihr Partnerkonto
              zu aktivieren. Danach können Sie sich anmelden.
            </p>
            <p className={styles.successHint}>
              Keine E-Mail erhalten? Bitte prüfen Sie Ihren Spam-Ordner.
            </p>
            <a
              href={`/login${redirectQuery}`}
              className={styles.submitButton}
              style={{
                textAlign: "center",
                textDecoration: "none",
                display: "block",
                boxSizing: "border-box",
              }}
            >
              Zur Anmeldung
            </a>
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
        <a href={`/register${redirectQuery}`} className={styles.back}>
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Zurück</span>
        </a>
        <span className={styles.kicker}>Partner-Konto</span>
        <h1 className={styles.title}>Als Partner*in registrieren</h1>
      </div>

      <div className={styles.cardBody}>
        <form onSubmit={handleSubmit} className={styles.form} noValidate>
        <h2 className={styles.sectionTitle}>1. Unternehmensdaten</h2>

        <div className={styles.field}>
          <label htmlFor="companyName" className={styles.label}>
            Unternehmensname *
          </label>
          <input
            id="companyName"
            type="text"
            className={`${styles.input} ${errors.companyName ? styles.inputError : ""}`}
            value={fields.companyName}
            onChange={set("companyName")}
            autoComplete="organization"
          />
          {errors.companyName && (
            <span className={styles.fieldError}>{errors.companyName}</span>
          )}
        </div>

        <div className={styles.field}>
          <label htmlFor="street" className={styles.label}>
            Straße und Hausnummer *
          </label>
          <input
            id="street"
            type="text"
            className={`${styles.input} ${errors.street ? styles.inputError : ""}`}
            value={fields.street}
            onChange={set("street")}
            autoComplete="street-address"
          />
          {errors.street && (
            <span className={styles.fieldError}>{errors.street}</span>
          )}
        </div>

        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor="postalCode" className={styles.label}>
              PLZ *
            </label>
            <input
              id="postalCode"
              type="text"
              className={`${styles.input} ${errors.postalCode ? styles.inputError : ""}`}
              value={fields.postalCode}
              onChange={set("postalCode")}
              autoComplete="postal-code"
            />
            {errors.postalCode && (
              <span className={styles.fieldError}>{errors.postalCode}</span>
            )}
          </div>
          <div className={styles.field}>
            <label htmlFor="city" className={styles.label}>
              Stadt *
            </label>
            <input
              id="city"
              type="text"
              className={`${styles.input} ${errors.city ? styles.inputError : ""}`}
              value={fields.city}
              onChange={set("city")}
              autoComplete="address-level2"
            />
            {errors.city && (
              <span className={styles.fieldError}>{errors.city}</span>
            )}
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="country" className={styles.label}>
            Land *
          </label>
          <select
            id="country"
            className={styles.select}
            value={fields.country}
            onChange={handleCountryChange}
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {selectedCountry && (
          <div className={styles.field}>
            <label htmlFor="taxIdValue" className={styles.label}>
              {selectedCountry.taxIdLabel}
              {selectedCountry.taxIdRequired ||
              (selectedCountry.taxGroup === "EU" && !noEuVat)
                ? " *"
                : ""}
              {selectedCountry.taxGroup === "THIRD" ||
              selectedCountry.taxGroup === "EEA_NON_EU" ||
              selectedCountry.taxGroup === "SPECIAL" ? (
                <span className={styles.optional}> (optional)</span>
              ) : null}
            </label>
            <input
              id="taxIdValue"
              type="text"
              className={`${styles.input} ${errors.taxIdValue ? styles.inputError : ""}`}
              value={fields.taxIdValue}
              onChange={set("taxIdValue")}
              placeholder={selectedCountry.taxIdPlaceholder}
              autoComplete="off"
              disabled={selectedCountry.taxGroup === "EU" && noEuVat}
            />
            {selectedCountry.taxGroup === "DE" && (
              <span className={styles.hint}>
                Ihre Steuernummer vom Finanzamt. Wird für die Rechnungsstellung
                benötigt.
              </span>
            )}
            {selectedCountry.taxGroup === "EU" && !noEuVat && (
              <span className={styles.hint}>
                Mit gültiger EU-USt-IdNr. gilt das Reverse-Charge-Verfahren —
                keine deutsche MwSt.
              </span>
            )}
            {selectedCountry.taxGroup === "EU" && noEuVat && (
              <span className={styles.hint}>
                Ohne EU-USt-IdNr. wird deutsche MwSt. 19% berechnet
                (Kleinunternehmer o.ä.).
              </span>
            )}
            {(selectedCountry.taxGroup === "SPECIAL" ||
              selectedCountry.taxGroup === "EEA_NON_EU") && (
              <span className={styles.hint}>
                Keine deutsche Umsatzsteuer — Leistungsort im Empfängerland.
              </span>
            )}
            {selectedCountry.taxGroup === "THIRD" && (
              <span className={styles.hint}>
                Keine deutsche Umsatzsteuer. Steuerliche Behandlung nach dem
                Recht des Empfängerlandes.
              </span>
            )}
            {errors.taxIdValue && (
              <span className={styles.fieldError}>{errors.taxIdValue}</span>
            )}
          </div>
        )}

        {selectedCountry?.hasEuVatOption && (
          <div className={styles.checkboxField}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                className={styles.checkbox}
                checked={noEuVat}
                onChange={(e) => {
                  setNoEuVat(e.target.checked);
                  if (e.target.checked) {
                    setFields((prev) => ({ ...prev, taxIdValue: "" }));
                    setErrors((prev) => ({ ...prev, taxIdValue: undefined }));
                  }
                }}
              />
              <span>
                Ich habe keine EU-USt-IdNr.{" "}
                <span className={styles.checkboxHint}>
                  (z.B. Kleinunternehmer, steuerbefreite Organisation)
                </span>
              </span>
            </label>
          </div>
        )}

        <h2 className={styles.sectionTitle}>2. Kontaktdaten</h2>

        <div className={styles.row}>
          <div className={styles.field}>
            <label htmlFor="firstName" className={styles.label}>
              Vorname *
            </label>
            <input
              id="firstName"
              type="text"
              className={`${styles.input} ${errors.firstName ? styles.inputError : ""}`}
              value={fields.firstName}
              onChange={set("firstName")}
              autoComplete="given-name"
            />
            {errors.firstName && (
              <span className={styles.fieldError}>{errors.firstName}</span>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor="lastName" className={styles.label}>
              Nachname *
            </label>
            <input
              id="lastName"
              type="text"
              className={`${styles.input} ${errors.lastName ? styles.inputError : ""}`}
              value={fields.lastName}
              onChange={set("lastName")}
              autoComplete="family-name"
            />
            {errors.lastName && (
              <span className={styles.fieldError}>{errors.lastName}</span>
            )}
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="contactEmail" className={styles.label}>
            E-Mail-Adresse *
          </label>
          <input
            id="contactEmail"
            type="email"
            className={`${styles.input} ${errors.contactEmail ? styles.inputError : ""}`}
            value={fields.contactEmail}
            onChange={set("contactEmail")}
            autoComplete="email"
          />
          <span className={styles.hint}>
            Ihre persönliche Kontakt-E-Mail — nur wir nehmen darüber Kontakt mit
            Ihnen auf, sie ist nicht öffentlich sichtbar.
          </span>
          {errors.contactEmail && (
            <span className={styles.fieldError}>{errors.contactEmail}</span>
          )}
        </div>

        <h2 className={styles.sectionTitle}>3. Zugangsdaten</h2>

        <div className={styles.field}>
          <label htmlFor="email" className={styles.label}>
            Anmelde-E-Mail *
          </label>
          <input
            id="email"
            type="email"
            className={`${styles.input} ${errors.email ? styles.inputError : ""}`}
            value={fields.email}
            onChange={set("email")}
            autoComplete="email"
          />
          <span className={styles.hint}>
            Diese Adresse dient ausschließlich zum Einloggen und ist nicht
            öffentlich sichtbar.
          </span>
          {errors.email && (
            <span className={styles.fieldError}>{errors.email}</span>
          )}
        </div>

        <div className={styles.field}>
          <label htmlFor="password" className={styles.label}>
            Passwort *
          </label>
          <PasswordInput
            id="password"
            className={`${styles.input} ${errors.password ? styles.inputError : ""}`}
            value={fields.password}
            onChange={set("password")}
            autoComplete="new-password"
          />
          <PasswordChecklist password={fields.password} />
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
            value={fields.confirmPassword}
            onChange={set("confirmPassword")}
            autoComplete="new-password"
          />
          {errors.confirmPassword && (
            <span className={styles.fieldError}>{errors.confirmPassword}</span>
          )}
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
          {isSubmitting ? "Wird registriert…" : "Partnerkonto erstellen"}
        </button>
      </form>

        <p className={styles.loginLink}>
          Bereits registriert?{" "}
          <a href={`/login${redirectQuery}`} className={styles.link}>
            Anmelden
          </a>
        </p>
      </div>
    </div>
  );
}
