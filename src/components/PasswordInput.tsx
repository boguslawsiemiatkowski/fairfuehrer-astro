// src/components/PasswordInput.tsx
import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import styles from "./PasswordInput.module.css";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export default function PasswordInput(props: Props) {
  const [visible, setVisible] = useState(false);
  const { className, ...rest } = props;

  return (
    <div className={styles.wrapper}>
      <input
        {...rest}
        type={visible ? "text" : "password"}
        className={`${className ?? ""} ${styles.input}`.trim()}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className={styles.toggleBtn}
        aria-label={visible ? "Passwort verbergen" : "Passwort anzeigen"}
        tabIndex={-1}
      >
        {visible ? (
          <EyeOff size={20} aria-hidden="true" />
        ) : (
          <Eye size={20} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
