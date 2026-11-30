import { useEffect, useState, type ReactNode } from "react";
import { IconCheck, IconPlus, IconTrash } from "./action-icons";
import Modal from "./Modal";

/**
 * En-tête des pages films et séries, façon appli de streaming : un grand bouton
 * principal (l'état de visionnage), puis une rangée d'icônes rondes libellées.
 * Toutes les actions sont visibles directement ; seul « Non vu » passe par une fenêtre.
 */
export default function HeaderActions({ main, children }: { main?: ReactNode; children?: ReactNode }) {
  return (
    <div className="media-actions">
      {main}
      {children && <div className="icon-actions">{children}</div>}
    </div>
  );
}

/**
 * Confirmation en deux temps, sans fenêtre : le premier appui « arme » le bouton
 * (il change d'aspect et de libellé), le second exécute. Désarmé après 4 s.
 */
function useArmed(action: (() => void) | undefined, confirm: string | undefined) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  const click = () => {
    if (confirm && !armed) return setArmed(true);
    setArmed(false);
    action?.();
  };
  return [armed, click] as const;
}

/**
 * Bouton principal. `done` : déjà vu (vert, coche) ; sinon à faire (bleu, +).
 * Sans `onClick`, c'est un simple état (non cliquable). `confirm` : libellé affiché
 * après le premier appui, l'action n'ayant lieu qu'au second.
 */
export function MainAction({ done, label, confirm, disabled, onClick, title }: {
  done: boolean; label: string; confirm?: string; disabled?: boolean; onClick?: () => void; title?: string;
}) {
  const [armed, click] = useArmed(onClick, confirm);
  if (!onClick) {
    return (
      <div className={`main-action ${done ? "done" : "todo"} static`} title={title}>
        {done ? <IconCheck /> : <IconPlus />}
        <span>{label}</span>
      </div>
    );
  }
  return (
    <button type="button" className={`main-action ${done ? "done" : "todo"}${armed ? " armed" : ""}`}
      disabled={disabled} onClick={click} title={title}>
      {done ? <IconCheck /> : <IconPlus />}
      <span>{armed ? confirm : label}</span>
    </button>
  );
}

/**
 * Action secondaire : icône ronde, libellé court dessous ; lien si `href`.
 * `confirm` : libellé du second appui (l'action ne part qu'à celui-ci).
 */
export function IconAction({ icon, label, href, onClick, badge, title, confirm, danger, disabled }: {
  icon: ReactNode; label: string; href?: string; onClick?: () => void;
  /** pastille sur l'icône : 'on' (orange, actif) ou 'off' (grise, en pause) */
  badge?: "on" | "off"; title?: string; confirm?: string; danger?: boolean; disabled?: boolean;
}) {
  const [armed, click] = useArmed(onClick, confirm);
  const inner = (
    <>
      <span className="icon-circle">
        {icon}
        {badge && <span className={`icon-badge ${badge}`} />}
      </span>
      <span className="icon-label">{armed ? confirm : label}</span>
    </>
  );
  const cls = `icon-action${danger ? " danger" : ""}${armed ? " armed" : ""}`;
  return href ? (
    <a className={cls} href={href} target="_blank" rel="noreferrer" title={title ?? label}>{inner}</a>
  ) : (
    <button type="button" className={cls} onClick={click} disabled={disabled} title={title ?? label}>{inner}</button>
  );
}

/**
 * « Non vu » : efface tous les visionnages. Action destructive, confirmée dans une
 * fenêtre qui explique ce qui sera effacé.
 */
export function UnwatchAction({ question, text, disabled, onConfirm }: {
  question: string; text: ReactNode; disabled?: boolean; onConfirm: () => void;
}) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <IconAction icon={<IconTrash />} label="Non vu" danger disabled={disabled}
        onClick={() => setAsk(true)} title="Marquer comme non vu" />
      {ask && (
        <Modal onClose={() => setAsk(false)}>
          <h3 className="modal-title">{question}</h3>
          <p className="muted">{text}</p>
          <div className="modal-actions">
            <button className="btn" onClick={() => setAsk(false)}>Annuler</button>
            <button className="btn danger" onClick={() => { onConfirm(); setAsk(false); }}>Tout effacer</button>
          </div>
        </Modal>
      )}
    </>
  );
}
