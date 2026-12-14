import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, posterUrl } from "../../api/client";
import Historique from "../../components/media/Historique";
import MaybeLink from "../../components/ui/MaybeLink";
import Poster from "../../components/ui/Poster";
import PosterCard, { TitleCounter, TitlePin, type CardTitle } from "../../components/media/PosterCard";
import { monthYear } from "../../utils/format";
import { useUrlChoice } from "../../hooks/tabs";
import ChoiceMenu from "../../components/ui/ChoiceMenu";
import FilterField from "../../components/ui/FilterField";
import SubTabs from "../../components/ui/SubTabs";
import { IconGrid, IconList, IconSort } from "../../components/ui/action-icons";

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

const SORTS: { value: Sort; label: string }[] = [
  { value: "recent", label: "Récemment vus" },
  { value: "az", label: "A → Z" },
  { value: "rewatch", label: "Plus revus" },
];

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
      <SubTabs label="Contenu vu" value={mode} onChange={setMode} tabs={[
        { value: "series", label: "Séries", count: completed.length },
        { value: "movies", label: "Films", count: movies.length },
        { value: "historique", label: "Historique" },
      ]} />

      {/* Filtre, tri et vue ne s'appliquent pas à l'historique (ordre chronologique figé). */}
      {mode !== "historique" && (
        <div className="vus-toolbar">
          <FilterField value={q} onChange={setQ}
            placeholder={mode === "series" ? "Filtrer mes séries" : "Filtrer mes films"} />
          <ChoiceMenu icon={<IconSort />} label="Trier" value={sort} onChange={setSort}
            dot={sort !== "recent"} options={SORTS} />
          <div className="toggle-group" role="group" aria-label="Affichage">
            <button type="button" className={view === "grid" ? "active" : ""} onClick={() => setView("grid")}
              aria-pressed={view === "grid"} aria-label="Grille" title="Grille"><IconGrid /></button>
            <button type="button" className={view === "list" ? "active" : ""} onClick={() => setView("list")}
              aria-pressed={view === "list"} aria-label="Liste" title="Liste"><IconList /></button>
          </div>
        </div>
      )}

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
