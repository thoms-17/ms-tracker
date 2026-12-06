import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../api";
import { renameNewsSeen } from "../changelog";
import type { Profile } from "../types";
import Modal from "./Modal";
import PasswordInput from "./PasswordInput";

const MIN_PASSWORD = 8;
const MAX_USERNAME = 30;

const messageOf = (err: unknown, fallback: string) =>
  err instanceof ApiError ? err.message : err ? fallback : null;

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

  const unchanged = trimmed === current;
  const valid = trimmed.length > 0 && trimmed.length <= MAX_USERNAME;
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (valid && !unchanged) save.mutate();
  };
  const error = messageOf(save.error, "Changement impossible.");

  return (
    <Modal onClose={onClose} closeOnScroll={false} labelledBy="username-title">
      <form className="modal-form" onSubmit={onSubmit}>
        <h3 id="username-title" className="modal-title">Changer de pseudo</h3>
        <p className="muted">C'est sous ce nom que tes amis te voient et que tu te connectes.</p>
        <label className="login-field">
          <span>Nouveau pseudo</span>
          <input
            autoFocus autoComplete="username" maxLength={MAX_USERNAME}
            value={name} onChange={(e) => setName(e.target.value)}
          />
        </label>
        {error && <p className="login-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn primary" disabled={!valid || unchanged || save.isPending}>
            {save.isPending ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Modal>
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

  const tooShort = next.length > 0 && next.length < MIN_PASSWORD;
  const mismatch = confirm.length > 0 && next !== confirm;
  const valid = current.length > 0 && next.length >= MIN_PASSWORD && next === confirm;
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (valid) save.mutate();
  };
  const error = messageOf(save.error, "Changement impossible.");

  return (
    <Modal onClose={onClose} closeOnScroll={false} labelledBy="password-title">
      <form className="modal-form" onSubmit={onSubmit}>
        <h3 id="password-title" className="modal-title">Changer de mot de passe</h3>
        <label className="login-field">
          <span>Mot de passe actuel</span>
          <PasswordInput autoFocus autoComplete="current-password"
            value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="login-field">
          <span>Nouveau mot de passe ({MIN_PASSWORD} caractères minimum)</span>
          <PasswordInput autoComplete="new-password"
            value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <label className="login-field">
          <span>Confirme le nouveau mot de passe</span>
          <PasswordInput autoComplete="new-password"
            value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {tooShort && <p className="login-error">Le mot de passe doit faire au moins {MIN_PASSWORD} caractères.</p>}
        {mismatch && <p className="login-error">Les mots de passe ne correspondent pas.</p>}
        {error && <p className="login-error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn primary" disabled={!valid || save.isPending}>
            {save.isPending ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
