import BackLink from "../components/ui/BackLink";
import PosterCard from "../components/media/PosterCard";
import Spinner from "../components/ui/Spinner";
import { useUrlChoice } from "../hooks/tabs";
import { useWatchlist, useWatchlistToggle } from "../hooks/watchlist";

/**
 * Page « Watchlist » (menu du profil) : les séries et films mis de côté avec le signet,
 * en deux onglets (l'actif dans l'URL : ?tab=films), les derniers ajouts en premier.
 * × pour en retirer un ; un titre en sort aussi tout seul dès qu'on en regarde quelque chose.
 */
export default function Watchlist() {
  const list = useWatchlist();
  const toggle = useWatchlistToggle();
  const [onglet, choisir] = useUrlChoice("tab", ["series", "films"] as const, "series");
  const tab = onglet === "films" ? "movie" : "tv";
  const all = list.data ?? [];
  const items = all.filter((it) => it.media === tab);
  const nb = (m: "tv" | "movie") => all.filter((it) => it.media === m).length;

  return (
    <div className="watchlist-page">
      <BackLink />
      <h2>Watchlist</h2>
      <p className="muted watchlist-hint">
        Les séries et les films que tu comptes (re)voir. Ajoute-les avec le signet sur leur affiche
        ou leur fiche ; ils quittent la liste dès que tu les regardes.
      </p>
      <div className="segmented watchlist-tabs">
        <button className={tab === "tv" ? "active" : ""} onClick={() => choisir("series")}>Séries {nb("tv")}</button>
        <button className={tab === "movie" ? "active" : ""} onClick={() => choisir("films")}>Films {nb("movie")}</button>
      </div>
      {list.isLoading ? <Spinner /> : items.length === 0 ? (
        <p className="muted">{tab === "tv" ? "Aucune série" : "Aucun film"} dans ta watchlist pour l'instant.</p>
      ) : (
        <div className="poster-grid">
          {items.map((it) => (
            <PosterCard
              key={`${it.media}-${it.tmdb_id}`}
              item={{ media: it.media, tmdbId: it.tmdb_id, title: it.title, posterPath: it.poster_path, year: it.year }}
              to={`/tmdb/${it.media}/${it.tmdb_id}`} watchable
              onDismiss={() => toggle.mutate({ target: it, inList: true })} dismissLabel="Retirer de la watchlist"
            />
          ))}
        </div>
      )}
    </div>
  );
}
