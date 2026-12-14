import { useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiError } from "../../api/client";
import PasswordInput, { MIN_PASSWORD_LEN } from "../../components/ui/PasswordInput";
import { AuthCard, AuthMessage } from "../../components/account/AuthCard";

/** Réinitialisation du mot de passe via lien reçu par email : /reset/:token */
export default function ResetPassword() {
  const { token = "" } = useParams();
  const info = useQuery({
    queryKey: ["reset", token],
    queryFn: () => api.resetInfo(token),
    retry: false,
  });

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");

  const reset = useMutation({ mutationFn: () => api.resetPassword(token, password) });

  if (info.isLoading) return <AuthCard><p className="muted">Vérification du lien…</p></AuthCard>;

  if (!info.data?.valid) {
    return (
      <AuthCard>
        <AuthMessage title="Lien invalide" action="Retour à l'accueil">
          Ce lien de réinitialisation est invalide ou a expiré (validité : 1 h).
        </AuthMessage>
      </AuthCard>
    );
  }

  if (reset.isSuccess) {
    return (
      <AuthCard>
        <AuthMessage title="Mot de passe mis à jour" action="Se connecter" primary>
          Tu peux maintenant te connecter avec ton nouveau mot de passe.
        </AuthMessage>
      </AuthCard>
    );
  }

  const mismatch = confirm.length > 0 && password !== confirm;
  const errorMsg = reset.error instanceof ApiError ? reset.error.message
    : reset.error ? "Réinitialisation impossible." : null;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (password.length >= MIN_PASSWORD_LEN && password === confirm) reset.mutate();
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={onSubmit}>
        <h1 className="login-title">Nouveau mot de passe</h1>
        <p className="login-sub">Choisis un nouveau mot de passe ({MIN_PASSWORD_LEN} caractères minimum).</p>
        <label className="login-field">
          <span>Nouveau mot de passe</span>
          <PasswordInput
            autoFocus autoComplete="new-password"
            value={password} onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="login-field">
          <span>Confirme le mot de passe</span>
          <PasswordInput autoComplete="new-password"
            value={confirm} onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        {mismatch && <p className="login-error">Les mots de passe ne correspondent pas.</p>}
        {errorMsg && <p className="login-error">{errorMsg}</p>}
        <button
          type="submit" className="btn primary login-submit"
          disabled={reset.isPending || password.length < MIN_PASSWORD_LEN || password !== confirm}
        >
          {reset.isPending ? "Mise à jour…" : "Réinitialiser"}
        </button>
      </form>
    </div>
  );
}
