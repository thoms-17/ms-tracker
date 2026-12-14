import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, posterUrl } from "../../api/client";
import Historique from "../../components/media/Historique";
import MaybeLink from "../../components/ui/MaybeLink";
import Poster from "../../components/ui/Poster";
import PosterCard, { TitleCounter, TitlePin, type CardTitle } from "../../components/media/PosterCard";
import { monthYear } from "../../utils/format";
import { useUrlChoice } from "../../hooks/tabs";

type Mode = "series" | "movies" | "historique";
type Sort = "recent" | "az" | "rewatch";
type View = "grid" | "list";

interface Item {
  kind: "series" | "movie";
  uuid: string;
  tmdbId: number | null;
  title: string;
  poster: string | null;
  year: number | null;
  date: string | null;
  times: number; // nb de visionnages complets
  rewatch: number; // visionnages au-delà du premier (départage les séries à égalité)
}

/** Nombre de titres du bandeau « Tes plus revus ». */
const PODIUM = 6;

export default function VusTab() {
  const seriesQ = useQuery({ queryKey: ["series"], queryFn: api.series });
  const moviesQ = useQuery({ queryKey: ["movies"], queryFn: api.movies });
  // Sous-onglet, tri et affichage vivent dans l'URL (?vue=films&tri=az…).
  const [mode, setMode] = useUrlChoice<Mode>("vue", ["series", "movies", "historique"], "series");
  const [sort, setSort] = useUrlChoice<Sort>("tri", ["recent", "az", "rewatch"], "recent");
  const [view, setView] = useUrlChoice<View>("affichage", ["grid", "list"], "grid");
  const [q, setQ] = useState("");

  const completed = (seriesQ.data ?? []).filter((s) => s.completion >= 1);
  const movies = moviesQ.data ?? [];

  const raw: Item[] =
    mode === "series"
      ? completed.map((s) => ({
          kind: "series", uuid: s.uuid, tmdbId: s.tmdb_id, title: s.title, poster: s.poster_path,
          year: s.last_watched ? new Date(s.last_watched).getFullYear() : null,
          date: s.last_watched, times: s.times_watched, rewatch: s.total_rewatch,
        }))
      : movies.map((m) => ({
          kind: "movie", uuid: m.uuid, tmdbId: m.tmdb_id, title: m.title, poster: m.poster_path,
          year: m.year, date: m.last_watched, times: m.watched_count, rewatch: m.watched_count - 1,
        }));

  // Bandeau « Tes plus revus » : visible sans avoir à changer le tri, masqué pendant
  // un filtre (la liste filtrée est alors ce qu'on est venu chercher).
  const plusRevus = q
    ? []
    : raw.filter((x) => x.times >= 2)
        .sort((a, b) => b.times - a.times || b.rewatch - a.rewatch || a.title.localeCompare(b.title))
        .slice(0, PODIUM);

  const filtered = q
    ? raw.filter((x) => x.title.toLowerCase().includes(q.toLowerCase()))
    : raw;
  const items = [...filtered].sort((a, b) => {
    if (sort === "az") return a.title.localeCompare(b.title);
    if (sort === "rewatch") return b.times - a.times;
    return (b.date ?? "").localeCompare(a.date ?? "");
  });

  return (
    <>
      <div className="vus-controls">
        <div className="segmented">
          <button className={mode === "series" ? "active" : ""} onClick={() => setMode("series")}>
            Séries {completed.length}
          </button>
          <button className={mode === "movies" ? "active" : ""} onClick={() => setMode("movies")}>
            Films {movies.length}
          </button>
          <button className={mode === "historique" ? "active" : ""} onClick={() => setMode("historique")}>
            Historique
          </button>
        </div>
        {/* Tri, vue et filtre ne s'appliquent pas à l'historique (ordre chronologique figé). */}
        {mode !== "historique" && (
        <>
        <select value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="recent">Récemment vus</option>
          <option value="az">A → Z</option>
          <option value="rewatch">Plus revus</option>
        </select>
        <div className="segmented">
          <button className={view === "grid" ? "active" : ""} onClick={() => setView("grid")}>Grille</button>
          <button className={view === "list" ? "active" : ""} onClick={() => setView("list")}>Liste</button>
        </div>
        <input className="vus-search" placeholder="Filtrer…" value={q} onChange={(e) => setQ(e.target.value)} />
        </>
        )}
      </div>

      {mode !== "historique" && plusRevus.length >= 3 && (
        <section className="podium" aria-label="Tes plus revus">
          <h3 className="section-title">Tes plus revus</h3>
          <div className="trending-row">
            {plusRevus.map((it) => <VusPoster key={it.uuid} it={it} />)}
          </div>
        </section>
      )}

      {mode === "historique" ? (
        <Historique />
      ) : items.length === 0 ? (
        <p className="muted">Rien à afficher.</p>
      ) : view === "grid" ? (
        <div className="poster-grid">
          {items.map((it) => <VusPoster key={it.uuid} it={it} />)}
        </div>
      ) : (
        <div className="list">{items.map((it) => <VusRow key={it.uuid} it={it} />)}</div>
      )}
    </>
  );
}

function itemLink(it: Item): string | null {
  if (it.kind === "series") return `/series/${it.uuid}`;
  return it.tmdbId ? `/tmdb/movie/${it.tmdbId}` : null;
}

/** Titre affiché : les films portent leur année. */
const itemTitle = (it: Item) => it.title + (it.kind === "movie" && it.year ? ` (${it.year})` : "");

/** Le titre vu, sous la forme commune des affiches et des lignes. */
const cardTitle = (it: Item): CardTitle => ({
  media: it.kind === "series" ? "tv" : "movie", tmdbId: it.tmdbId, uuid: it.uuid,
  title: it.title, posterPath: it.poster, year: it.year,
});

/** Affiche d'un titre vu (grille et bandeau « Tes plus revus ») : compteur cliquable et signet. */
function VusPoster({ it }: { it: Item }) {
  return <PosterCard item={cardTitle(it)} to={itemLink(it)} views={it.times} watchable bookmark />;
}

/** Ligne d'un titre vu (vue liste) : mêmes compteur et signet que sur l'affiche. */
function VusRow({ it }: { it: Item }) {
  return (
    <div className="list-row">
      <MaybeLink to={itemLink(it)} className="row-main" as="span">
        <Poster url={posterUrl(it.poster)} className="thumb" empty="ph" />
        <span className="row-title">{itemTitle(it)}</span>
      </MaybeLink>
      <TitleCounter item={cardTitle(it)} views={it.times} />
      <span className="row-date">{monthYear(it.date)}</span>
      <TitlePin item={cardTitle(it)} />
    </div>
  );
}
