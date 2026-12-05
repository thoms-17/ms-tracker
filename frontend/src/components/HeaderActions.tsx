import { useState, type ReactNode } from "react";
import { IconCheck, IconPlus } from "./action-icons";
import ConfirmModal from "./ConfirmModal";

/**
 * En-tête des pages films et séries, façon appli de streaming : un grand bouton
 * principal (l'état de visionnage, films), puis une rangée d'icônes rondes libellées.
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
 * Bouton principal. `done` : déjà vu (vert, coche) ; sinon à faire (bleu, +).
 * Sans `onClick`, c'est un simple état (non cliquable).
 */
export function MainAction({ done, label, disabled, onClick, title }: {
  done: boolean; label: string; disabled?: boolean; onClick?: () => void; title?: string;
}) {
  const inner = <>{done ? <IconCheck /> : <IconPlus />}<span>{label}</span></>;
  const cls = `main-action ${done ? "done" : "todo"}`;
  return onClick ? (
    <button type="button" className={cls} disabled={disabled} onClick={onClick} title={title}>{inner}</button>
  ) : (
    <div className={`${cls} static`} title={title}>{inner}</div>
  );
}

/**
 * Action à icône ronde, libellé court dessous (lisible au doigt, sans survol) ; lien
 * si `href`. Partout dans l'appli : en-têtes, et en `compact` dans les fenêtres et la
 * page Amis.
 */
export function IconAction({ icon, label, href, onClick, badge, title, tone, disabled, compact }: {
  icon: ReactNode; label: string; href?: string; onClick?: () => void;
  /** 'on' (pastille orange : partage actif), 'off' (grise : en pause), ou un nombre */
  badge?: "on" | "off" | number;
  title?: string; tone?: "primary" | "danger"; disabled?: boolean; compact?: boolean;
}) {
  const inner = (
    <>
      <span className="icon-circle">
        {icon}
        {typeof badge === "number" ? (badge > 0 && <span className="icon-badge count">{badge}</span>)
          : badge && <span className={`icon-badge ${badge}`} />}
      </span>
      <span className="icon-label">{label}</span>
    </>
  );
  const cls = `icon-action${compact ? " compact" : ""}${tone ? ` ${tone}` : ""}`;
  return href ? (
    <a className={cls} href={href} target="_blank" rel="noreferrer" title={title ?? label}>{inner}</a>
  ) : (
    <button type="button" className={cls} onClick={onClick} disabled={disabled}
      title={title ?? label} aria-label={title ?? label}>{inner}</button>
  );
}

/**
 * Action à icône qui demande confirmation dans une fenêtre avant d'agir (Tout vu,
 * Revoir, Enlever 1, Non vu…). `danger` : action destructive (icône et bouton rouges).
 */
export function ConfirmIconAction({ icon, label, title, disabled, danger, question, text, action, onConfirm }: {
  icon: ReactNode; label: string; title?: string; disabled?: boolean; danger?: boolean;
  question: ReactNode; text: ReactNode; action: ReactNode; onConfirm: () => void;
}) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <IconAction icon={icon} label={label} title={title} disabled={disabled}
        tone={danger ? "danger" : undefined} onClick={() => setAsk(true)} />
      {ask && (
        <ConfirmModal title={question} action={action} tone={danger ? "danger" : "primary"}
          onConfirm={onConfirm} onClose={() => setAsk(false)}>
          {text}
        </ConfirmModal>
      )}
    </>
  );
}
