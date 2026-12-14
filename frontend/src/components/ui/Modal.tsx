import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useCloseOnScroll, useEscape } from "../../hooks/ui";

/**
 * Boîte de dialogue centrée, rendue dans un portail sur <body> ; se ferme à la touche
 * Échap, au clic à côté et, par défaut, dès que la page défile.
 *
 * `layerClassName` / `className` : fond et boîte (par défaut ceux des fenêtres de l'appli ;
 * la connexion a les siens). `closeOnScroll: false` pour une fenêtre à champs de saisie
 * ou à contenu défilant : l'ouverture du clavier mobile fait défiler la page.
 */
export default function Modal({
  onClose, children, className = "modal", layerClassName = "modal-layer", closeOnScroll = true, labelledBy,
}: {
  onClose: () => void;
  children: ReactNode;
  className?: string;
  layerClassName?: string;
  closeOnScroll?: boolean;
  labelledBy?: string;
}) {
  useEscape(onClose);
  useCloseOnScroll(onClose, closeOnScroll);

  return createPortal(
    <div className={layerClassName} onClick={onClose}>
      <div className={className} role="dialog" aria-modal="true" aria-labelledby={labelledBy}
        onClick={(ev) => ev.stopPropagation()}>
        {children}
      </div>
    </div>,
    document.body,
  );
}
