import { useCanBookmark, useInWatchlist, useWatchlistToggle, type WatchlistTarget } from "../watchlist";
import { IconBookmark } from "./action-icons";
import { IconAction } from "./HeaderActions";

const titres = (inList: boolean) =>
  inList ? "Retirer de « À regarder plus tard »" : "Ajouter à « À regarder plus tard »";

/** Bouton « Plus tard » de l'en-tête des fiches série et film (rien pour une série en cours). */
export default function WatchlistButton({ target }: { target: WatchlistTarget }) {
  const inList = useInWatchlist()(target);
  const canBookmark = useCanBookmark()(target);
  const toggle = useWatchlistToggle();
  if (!canBookmark && !inList) return null;
  return (
    <IconAction
      icon={<IconBookmark filled={inList} />} label={inList ? "Dans ma liste" : "Plus tard"}
      tone={inList ? "primary" : undefined} title={titres(inList)}
      onClick={() => toggle.mutate({ target, inList })}
    />
  );
}

/**
 * Petit signet rond posé sur une affiche ou un résultat de recherche : met le titre
 * de côté sans ouvrir sa fiche. Le clic ne se propage pas (il n'ouvre pas la fiche).
 * À poser sur toute affiche de série ou de film : il décide seul de s'afficher
 * (pas sur une série « En cours », sauf si elle est déjà dans la liste, pour pouvoir l'en retirer).
 */
export function WatchlistPin({ target, className = "" }: { target: WatchlistTarget; className?: string }) {
  const inList = useInWatchlist()(target);
  const canBookmark = useCanBookmark()(target);
  const toggle = useWatchlistToggle();
  if (!canBookmark && !inList) return null;
  return (
    <button
      type="button" className={`watchlist-pin${inList ? " on" : ""} ${className}`}
      title={titres(inList)} aria-label={`${titres(inList)} : ${target.title ?? "ce titre"}`}
      aria-pressed={inList}
      onClick={(e) => { e.stopPropagation(); toggle.mutate({ target, inList }); }}
    >
      <IconBookmark size={16} filled={inList} />
    </button>
  );
}
