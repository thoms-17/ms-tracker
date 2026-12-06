import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, posterUrl } from "../api";
import { useEscape } from "../hooks";
import type { SearchItem } from "../types";
import { MovieCounter } from "./MovieWatch";
import { WatchlistPin } from "./WatchlistButton";

/**
 * Champ de recherche TMDB et sa liste de résultats.
 *  · par défaut : dans le header (ordinateur ; masqué sur mobile) ;
 *  · `inline` : en haut de l'onglet « Découvrir » (mobile ; masqué sur ordinateur,
 *    où le header porte déjà la recherche).
 */
export default function SearchBar({ inline = false }: { inline?: boolean }) {
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false); // liste de résultats déroulée
  const boxRef = useRef<HTMLDivElement>(null);
  const nav = useNavigate();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);

  // Ferme la liste sur clic extérieur ou touche Échap.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      // le menu d'un compteur (Revu / Enlever…) s'ouvre hors de la liste, par-dessus la page
      if (t.closest?.(".menu-layer")) return;
      if (!boxRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);
  useEscape(() => setOpen(false));

  const results = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.search(debounced),
    enabled: debounced.length >= 2,
  });

  const pick = (r: SearchItem) => {
    setQ("");
    setOpen(false);
    if (r.media_type === "tv") nav(r.tracked_uuid ? `/series/${r.tracked_uuid}` : `/tmdb/tv/${r.tmdb_id}`);
    else nav(`/tmdb/movie/${r.tmdb_id}`);
  };

  return (
    <div className={inline ? "search-inline" : "searchbox"} ref={boxRef}>
      <div className="search-panel">
        <input
          enterKeyHint="search"
          placeholder="Rechercher une série ou un film…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
        />
        {open && debounced.length >= 2 && (
          <div className="results">
            {results.isLoading && <div className="res muted">…</div>}
            {results.data?.length === 0 && <div className="res muted">Aucun résultat</div>}
            {results.data?.map((r) => {
              const url = posterUrl(r.poster_path);
              return (
                <div className="res" key={`${r.media_type}-${r.tmdb_id}`} onClick={() => pick(r)}>
                  {url ? <img src={url} alt="" /> : <span className="thumb ph" />}
                  <span className="res-title">{r.title} <span className="muted">({r.year ?? "?"})</span></span>
                  {r.tracked_uuid && <span className="tag">déjà suivie</span>}
                  {/* film : le compteur commun (« + » s'il n'est pas vu), sans ouvrir la fiche */}
                  {r.media_type === "movie" && (
                    <span className="res-counter" onClick={(e) => e.stopPropagation()}>
                      <MovieCounter tmdbId={r.tmdb_id} fallback={{ views: r.watched_count ?? 0 }} />
                    </span>
                  )}
                  <WatchlistPin className="inline" target={{ media: r.media_type, tmdb_id: r.tmdb_id,
                    title: r.title, poster_path: r.poster_path, year: r.year }} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
