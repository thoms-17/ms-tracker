import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../api/client";
import { forgetNewsSeen, renameNewsSeen } from "../../changelog";
import { clearPersistedCache } from "../../api/persist";
import { signalerEchec } from "../../hooks/toast";
import type { Profile } from "../../api/types";
import Modal from "../ui/Modal";
import PasswordInput, { MIN_PASSWORD_LEN } from "../ui/PasswordInput";

const MAX_USERNAME = 30;

const messageOf = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : err ? fallback : null;

/** Export des visionnages en fichier JSON (page profil, et juste avant de supprimer son compte). */
export function useExportData() {
  return useMutation({
    mutationFn: api.exportData,
    onError: (e) => signalerEchec(e, "Échec — export impossible"),
  });
}

/**
 * Fenêtre-formulaire des réglages du compte : titre, champs, erreurs, puis
 * Annuler / bouton d'envoi (désactivé tant que `ready` est faux ou pendant l'envoi).
 */
function FormModal({ id, title, onClose, onSubmit, ready, pending, submit, pendingLabel = "Enregistrement…",
  danger = false, children }: {
  id: string;
  title: string;
  onClose: () => void;
  onSubmit: () => void;
  ready: boolean;
  pending: boolean;
  submit: string;
  pendingLabel?: string;
  danger?: boolean;
  children: ReactNode;
}) {
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (ready && !pending) onSubmit();
  };
  return (
    <Modal onClose={onClose} closeOnScroll={false} labelledBy={id}>
      <form className="modal-form" onSubmit={send}>
        <h3 id={id} className="modal-title">{title}</h3>
        {children}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button type="submit" className={`btn ${danger ? "danger" : "primary"}`} disabled={!ready || pending}>
            {pending ? pendingLabel : submit}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const Erreur = ({ children }: { children: ReactNode }) =>
  children ? <p className="login-error">{children}</p> : null;

/** Fenêtre « Changer de pseudo ». */
export function UsernameModal({ current, onClose }: { current: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState(current);
  const trimmed = name.trim();

  const save = useMutation({
    mutationFn: () => api.changeUsername(trimmed),
    onSuccess: (res) => {
      renameNewsSeen(current, res.username);
      qc.setQueryData(["me"], res); // en-tête et menu
      qc.setQueryData<Profile>(["profile"], (p) => p && { ...p, username: res.username });
      onClose();
    },
  });

  return (
    <FormModal id="username-title" title="Changer de pseudo" onClose={onClose} onSubmit={() => save.mutate()}
      ready={trimmed.length > 0 && trimmed.length <= MAX_USERNAME && trimmed !== current}
      pending={save.isPending} submit="Enregistrer">
      <p className="muted">C'est sous ce nom que tes amis te voient et que tu te connectes.</p>
      <label className="login-field">
        <span>Nouveau pseudo</span>
        <input
          autoFocus autoComplete="username" maxLength={MAX_USERNAME}
          value={name} onChange={(e) => setName(e.target.value)}
        />
      </label>
      <Erreur>{messageOf(save.error, "Changement impossible.")}</Erreur>
    </FormModal>
  );
}

/** Fenêtre « Changer de mot de passe » : l'actuel, puis le nouveau deux fois. */
export function PasswordModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");

  const save = useMutation({ mutationFn: () => api.changePassword(current, next) });

  if (save.isSuccess) {
    return (
      <Modal onClose={onClose} labelledBy="password-title">
        <h3 id="password-title" className="modal-title">Mot de passe modifié</h3>
        <p className="muted">Tes autres appareils ont été déconnectés : reconnecte-toi avec le nouveau mot de passe.</p>
        <div className="modal-actions">
          <button className="btn primary" onClick={onClose}>OK</button>
        </div>
      </Modal>
    );
  }

  return (
    <FormModal id="password-title" title="Changer de mot de passe" onClose={onClose} onSubmit={() => save.mutate()}
      ready={current.length > 0 && next.length >= MIN_PASSWORD_LEN && next === confirm}
      pending={save.isPending} submit="Enregistrer">
      <label className="login-field">
        <span>Mot de passe actuel</span>
        <PasswordInput autoFocus autoComplete="current-password"
          value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="login-field">
        <span>Nouveau mot de passe ({MIN_PASSWORD_LEN} caractères minimum)</span>
        <PasswordInput autoComplete="new-password"
          value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label className="login-field">
        <span>Confirme le nouveau mot de passe</span>
        <PasswordInput autoComplete="new-password"
          value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      <Erreur>{next.length > 0 && next.length < MIN_PASSWORD_LEN
        && `Le mot de passe doit faire au moins ${MIN_PASSWORD_LEN} caractères.`}</Erreur>
      <Erreur>{confirm.length > 0 && next !== confirm && "Les mots de passe ne correspondent pas."}</Erreur>
      <Erreur>{messageOf(save.error, "Changement impossible.")}</Erreur>
    </FormModal>
  );
}

/**
 * Fenêtre « Supprimer mon compte » : ce qui disparaît, l'export proposé juste avant,
 * puis le mot de passe pour confirmer. Une fois supprimé, l'appareil est vidé comme à
 * la déconnexion et l'appli revient à l'accueil public.
 */
export function DeleteAccountModal({ username, onClose }: { username: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [password, setPassword] = useState("");
  const exporter = useExportData();
  const remove = useMutation({
    mutationFn: () => api.deleteAccount(password),
    onSuccess: () => {
      forgetNewsSeen(username);
      qc.setQueryData(["me"], null); // retour à l'accueil public
      qc.clear();
      clearPersistedCache();
    },
  });

  return (
    <FormModal id="delete-title" title="Supprimer mon compte ?" onClose={onClose} onSubmit={() => remove.mutate()}
      ready={password.length > 0} pending={remove.isPending}
      submit="Supprimer définitivement" pendingLabel="Suppression…" danger>
      <p className="muted">
        Ton compte et toutes tes données seront supprimés <strong>définitivement</strong> : séries,
        films et visionnages, watchlist, amis et groupes de visionnage. Les membres de tes groupes
        gardent leurs propres visionnages. Cette action ne se défait pas.
      </p>
      <button type="button" className="btn" disabled={exporter.isPending} onClick={() => exporter.mutate()}>
        {exporter.isPending ? "Préparation…" : exporter.isSuccess ? "Visionnages exportés ✓" : "Exporter mes visionnages d'abord"}
      </button>
      <label className="login-field">
        <span>Ton mot de passe, pour confirmer</span>
        <PasswordInput autoComplete="current-password" value={password}
          onChange={(e) => setPassword(e.target.value)} />
      </label>
      <Erreur>{messageOf(remove.error, "Suppression impossible.")}</Erreur>
    </FormModal>
  );
}
