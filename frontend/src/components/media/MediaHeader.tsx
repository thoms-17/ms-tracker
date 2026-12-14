import type { ReactNode } from "react";
import BackLink from "../ui/BackLink";
import { Backdrop } from "./TmdbExtras";

/**
 * En-tête des pages de films et de séries (la page doit avoir la classe `media-page`) :
 * image de fond, « Retour », affiche, informations (`meta`) et actions (`actions`).
 */
export default function MediaHeader({ backdrop, poster, title, meta, actions }: {
  backdrop: string | null;
  /** URL de l'affiche (aucune image si null). */
  poster: string | null;
  title: string;
  meta: ReactNode;
  actions: ReactNode;
}) {
  return (
    <>
      <Backdrop path={backdrop} />
      <BackLink />
      <div className="detail-head">
        {poster && <img className="detail-poster" src={poster} alt={title} />}
        <div className="detail-meta">{meta}</div>
        {/* Actions et plateformes : sous le texte à côté de l'affiche sur ordinateur,
            sur toute la largeur sous l'affiche sur mobile (cf. detail.css) */}
        <div className="detail-actions">{actions}</div>
      </div>
    </>
  );
}
