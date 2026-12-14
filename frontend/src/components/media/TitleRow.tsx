import PosterCard from "./PosterCard";

interface RowItem {
  key: string;
  title: string | null;
  year: string | null;
  poster_path: string | null;
  /** Pastille d'information sur l'affiche (ex. « série »), quand il n'y a pas de compteur. */
  badge?: string;
  /** Le titre de la page affichée : sa carte ne s'ouvre pas. */
  current?: boolean;
  /** Titre TMDB : nécessaires au signet et au compteur de visionnages. */
  media?: "tv" | "movie";
  tmdb_id?: number;
  /** Le titre dans la bibliothèque, et ses visionnages (compteur cliquable). */
  uuid?: string | null;
  views?: number;
}

/**
 * Rangée d'affiches à faire défiler (Découvrir, pages série et film, profil, vitrine).
 * Chaque affiche est une PosterCard : compteur, × et signet suivent ses règles.
 * `onDismiss` ajoute le × sur chaque affiche ; `actions` le compteur de visionnages et
 * le signet « À regarder plus tard » (jamais sur une page publique : ils lisent les
 * données du compte connecté) ; `bookmarks={false}` retire le signet seul.
 */
export default function TitleRow<T extends RowItem>({ title, items, onPick, onDismiss, dismissLabel, actions = false, bookmarks = actions, hint }: {
  /** Sans titre : la rangée seule (l'écran affiche le sien). */
  title?: string;
  items: T[];
  onPick: (item: T) => void;
  onDismiss?: (item: T) => void;
  /** Infobulle du bouton × (« Pas intéressé » par défaut). */
  dismissLabel?: string;
  actions?: boolean;
  bookmarks?: boolean;
  /** Infobulle de chaque affiche. */
  hint?: (item: T) => string;
}) {
  if (!items.length) return null;
  return (
    <section className="trending-section">
      {title && <h2 className="trending-title">{title}</h2>}
      <div className="trending-row">
        {items.map((it) => (
          <PosterCard
            key={it.key}
            item={{ media: it.media, tmdbId: it.tmdb_id, uuid: it.uuid, title: it.title,
              posterPath: it.poster_path, year: it.year }}
            onPick={it.current ? undefined : () => onPick(it)} views={it.views} tag={it.badge}
            onDismiss={onDismiss && (() => onDismiss(it))} dismissLabel={dismissLabel}
            watchable={actions} bookmark={bookmarks} hint={hint?.(it)}
          />
        ))}
      </div>
    </section>
  );
}
