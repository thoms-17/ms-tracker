import type { ReactNode } from "react";
import Modal from "./Modal";

/**
 * Fenêtre de confirmation de toute l'appli : une question, une explication, puis
 * « Annuler » (ou une autre issue via `secondary`) et le bouton qui agit. Les deux
 * boutons ferment la fenêtre.
 */
export default function ConfirmModal({ title, children, action, tone = "primary", onConfirm, onClose, secondary, alt }: {
  title: ReactNode;
  children: ReactNode;
  action: ReactNode;
  tone?: "primary" | "danger";
  onConfirm: () => void;
  onClose: () => void;
  /** Autre issue à la place d'« Annuler » (ex. « Rejoindre seulement ») */
  secondary?: { label: ReactNode; onClick: () => void };
  /** Seconde façon d'agir, entre les deux (ex. « Tout marquer ») */
  alt?: { label: ReactNode; onClick: () => void };
}) {
  return (
    <Modal onClose={onClose}>
      <h3 className="modal-title">{title}</h3>
      <p className="muted">{children}</p>
      <div className="modal-actions">
        <button className="btn" onClick={() => { secondary?.onClick(); onClose(); }}>
          {secondary?.label ?? "Annuler"}
        </button>
        {alt && <button className="btn" onClick={() => { alt.onClick(); onClose(); }}>{alt.label}</button>}
        <button className={`btn ${tone}`} onClick={() => { onConfirm(); onClose(); }}>{action}</button>
      </div>
    </Modal>
  );
}
