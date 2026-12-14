import { useState, type InputHTMLAttributes } from "react";
import { IconEye, IconEyeOff } from "./action-icons";

/** Longueur minimale d'un mot de passe (la même règle que le serveur). */
export const MIN_PASSWORD_LEN = 8;

/**
 * Champ mot de passe avec un œil pour afficher ou masquer ce qui est tapé.
 * À placer dans un <label className="login-field"> comme un <input> ordinaire.
 */
export default function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <span className="password-field">
      <input {...props} type={shown ? "text" : "password"} />
      <button
        type="button" className="password-eye"
        onClick={() => setShown((s) => !s)}
        aria-label={shown ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        aria-pressed={shown} title={shown ? "Masquer" : "Afficher"}
      >
        {shown ? <IconEyeOff /> : <IconEye />}
      </button>
    </span>
  );
}
