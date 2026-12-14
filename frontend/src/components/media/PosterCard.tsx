import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { posterUrl } from "../../api/client";
import { useIsEnCours } from "../../hooks/watchlist";
import { MovieCounter } from "../watch/MovieWatch";
import Poster from "../ui/Poster";
import SeriesWatch from "../watch/SeriesWatch";
import { WatchlistPin } from "../watch/WatchlistButton";

/** Le titre affiché par une carte. */
export interface CardTitle {
  media?: "tv" | "movie";
  tmdbId?: number | null;
  /** Dans la bibliothèque (film vu, série suivie) : nécessaire au compteur cliquable. */
  uuid?: string | null;
  title: string | null;
  posterPath: string | null;
  year?: string | number | null;
}

/**
 * Affiche d'une série ou d'un film : LE composant de toutes les grilles et rangées
 * d'affiches de l'appli (En cours, Vus, « Tes plus revus », Découvrir, pages série et
 * film, profil, vitrine). Même taille partout (`--poster-w`).
 *
 * Elle pose d'elle-même, selon les règles de l'appli (`watchable`) :
 *  · en haut à gauche, le compteur de visionnages cliquable — film : toujours (« + »
 *    s'il n'est pas vu, sinon le nombre : Revu / Enlever…) ; série vue en entier et pas
 *    « En cours » (Revoir toute la série) ; sinon `tag` ;
 *  · en haut à droite, le × (`onDismiss`) puis le signet « À regarder plus tard »
 *    (`bookmark`) — films toujours, séries sauf « En cours » (voir useBookmark).
 * L'écran n'ajoute que ce qui lui est propre : `overlay` (pastilles sur l'affiche),
 * `beforeTitle` (progression), `sub` (ligne sous le titre), `footer` (bouton).
 */
export default function PosterCard({
  item, to, onPick, views, tag, overlay, onDismiss, dismissLabel = "Pas intéressé",
  watchable = false, bookmark = false, beforeTitle, sub, footer, hint,
}: {
  item: CardTitle;
  /** Lien de la carte (ou `onPick`) ; ni l'un ni l'autre : carte non cliquable. */
  to?: string | null;
  onPick?: () => void;
  /** Passages complets de la série (compteur si > 0) ; pour un film, repli si la liste
   *  des films vus ne le connaît pas. */
  views?: number;
  /** Compteur de visionnages cliquable. Jamais sur une page publique. */
  watchable?: boolean;
  /** Pastille d'information en haut à gauche (« ce film », « série »…), sans compteur. */
  tag?: string;
  overlay?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  /** Signet « À regarder plus tard ». Jamais sur une page publique (il lit la liste du compte). */
  bookmark?: boolean;
  beforeTitle?: ReactNode;
  sub?: ReactNode;
  footer?: ReactNode;
  /** Infobulle de l'affiche. */
  hint?: string;
}) {
  const label = item.title ?? "";
  const poster = (
    <Poster url={posterUrl(item.posterPath, true)} className="pcard-poster" alt={label} empty="ph" emptyAs="div" lazy />
  );
  const title = hint ?? `${label}${item.year ? ` (${item.year})` : ""}`;
  const pick = to ? <Link to={to} className="pcard-pick" title={title}>{poster}</Link>
    : onPick ? <button type="button" className="pcard-pick" onClick={onPick} title={title}>{poster}</button>
    : <div className="pcard-pick">{poster}</div>;
  const counter = watchable && hasCounter(item, views) ? <TitleCounter item={item} views={views} /> : null;

  return (
    <div className={`pcard${to || onPick ? " pickable" : ""}`}>
      <div className="pcard-poster-wrap">
        {pick}
        {overlay}
        <div className="pcard-tl">{counter ?? (tag && <span className="pcard-tag">{tag}</span>)}</div>
        <div className="pcard-tr">
          {onDismiss && (
            <button type="button" className="dismiss-btn" aria-label={`${dismissLabel} : ${label || "ce titre"}`}
              title={dismissLabel} onClick={onDismiss}>
              ×
            </button>
          )}
          {bookmark && <TitlePin item={item} />}
        </div>
      </div>
      {beforeTitle}
      {to ? <Link to={to} className="pcard-title">{label}</Link>
        : onPick ? <button type="button" className="pcard-title" onClick={onPick}>{label}</button>
        : <span className="pcard-title">{label}</span>}
      {sub != null && sub !== false ? <span className="pcard-sub">{sub}</span>
        : item.year ? <span className="pcard-sub">{item.year}</span> : null}
      {footer}
    </div>
  );
}

/** Un compteur peut-il s'afficher ? Film : toujours (« + » s'il n'est pas vu) ; série : déjà vue en entier. */
const hasCounter = (item: CardTitle, views?: number) =>
  item.media === "movie" || (item.media === "tv" && !!views && views > 0);

/**
 * Compteur de visionnages cliquable d'un titre, selon les règles de l'appli : film
 * (« + » ou Revu / Enlever…) ; série vue en entier (Revoir toute la série), sauf
 * « En cours » (sa progression y est déjà affichée). Sur les affiches et dans les lignes
 * (vue liste de Vus, recherche).
 */
export function TitleCounter({ item, views }: { item: CardTitle; views?: number }) {
  const isEnCours = useIsEnCours();
  if (item.media === "movie")
    return <MovieCounter tmdbId={item.tmdbId ?? null} fallback={{ uuid: item.uuid, views }} />;
  if (item.media !== "tv" || !views || !item.uuid || isEnCours(item.tmdbId)) return null;
  return <SeriesWatch uuid={item.uuid} title={item.title ?? "cette série"} passes={views} />;
}

/** Signet « À regarder plus tard » d'un titre TMDB (affiche, ligne de liste ou de recherche). */
export function TitlePin({ item }: { item: CardTitle }) {
  if (!item.media || item.tmdbId == null) return null;
  return <WatchlistPin target={{ media: item.media, tmdb_id: item.tmdbId,
    title: item.title, poster_path: item.posterPath, year: item.year ?? null }} />;
}
