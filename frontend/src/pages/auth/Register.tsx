import { useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, ApiError } from "../../api/client";
import PasswordInput, { MIN_PASSWORD_LEN } from "../../components/ui/PasswordInput";
import { AuthCard, AuthMessage } from "../../components/account/AuthCard";

/** Inscription via lien d'invitation : /register/:token */
export default function Register() {
  const { token = "" } = useParams();
  const invite = useQuery({
    queryKey: ["invite", token],
    queryFn: () => api.inviteInfo(token),
    retry: false,
  });

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const boundEmail = invite.data?.email ?? null;
  const emailValue = boundEmail ?? email;

  const register = useMutation({
    mutationFn: () => api.register(token, username.trim(), emailValue.trim(), password),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (username.trim() && emailValue.trim() && password) register.mutate();
  };

  // États : chargement / invitation invalide / succès / formulaire
  if (invite.isLoading) return <AuthCard><p className="muted">Vérification de l'invitation…</p></AuthCard>;

  if (!invite.data?.valid) {
    return (
      <AuthCard>
        <AuthMessage title="Invitation invalide" action="Retour à l'accueil">
          Ce lien d'invitation est invalide ou a expiré.
        </AuthMessage>
      </AuthCard>
    );
  }

  if (register.isSuccess) {
    return (
      <AuthCard>
        <AuthMessage title="Vérifie ta boîte mail" action="Retour à l'accueil">
          Compte créé. Un email de confirmation vient d'être envoyé à <strong>{emailValue}</strong>.
          Clique sur le lien (valable 24 h) pour activer ton compte.
        </AuthMessage>
      </AuthCard>
    );
  }

  const errorMsg =
    register.error instanceof ApiError ? register.error.message
      : register.error ? "Inscription impossible. Réessaie." : null;

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={onSubmit}>
        <h1 className="login-title">Créer ton compte</h1>
        <p className="login-sub">Tu as été invité à rejoindre MS Tracker.</p>

        <label className="login-field">
          <span>Identifiant</span>
          <input
            autoFocus autoCapitalize="none" autoCorrect="off" autoComplete="username"
            value={username} onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label className="login-field">
          <span>Email</span>
          <input
            type="email" autoCapitalize="none" autoComplete="email"
            value={emailValue} disabled={!!boundEmail}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="login-field">
          <span>Mot de passe ({MIN_PASSWORD_LEN} caractères minimum)</span>
          <PasswordInput autoComplete="new-password"
            value={password} onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {errorMsg && <p className="login-error">{errorMsg}</p>}

        <button
          type="submit" className="btn primary login-submit"
          disabled={register.isPending || !username.trim() || !emailValue.trim() || password.length < MIN_PASSWORD_LEN}
        >
          {register.isPending ? "Création…" : "Créer mon compte"}
        </button>
      </form>
    </div>
  );
}
