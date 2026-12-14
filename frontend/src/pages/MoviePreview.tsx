import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api, posterUrl } from "../api/client";
import HeaderActions, { ConfirmIconAction, IconAction, MainAction } from "../components/ui/HeaderActions";
import WatchlistButton from "../components/watch/WatchlistButton";
import MediaHeader from "../components/media/MediaHeader";
import { IconMinus, IconRepeat, IconTrash } from "../components/ui/action-icons";
import Spinner from "../components/ui/Spinner";
import { CastRow, Facts, Synopsis, TrailerLink, duree } from "../components/media/TmdbExtras";
import TitleRow from "../components/media/TitleRow";
import { frDate } from "../utils/format";
import { useScrollTopOn } from "../hooks/ui";
import type { MovieLink, TmdbMoviePreview } from "../api/types";
import { useOptimisticWatch } from "../hooks/watch";
import WatchProviders from "../components/media/WatchProviders";

/**
 * Page d'un film : fiche TMDB (synopsis, genres, note, réalisation, bande-annonce),
 * visionnages de l'utilisateur, casting, saga et films proches.
 */
export default function MoviePreview() {
  const { tmdbId = "" } = useParams();
  const id = Number(tmdbId);
  const nav = useNavigate();

  const prev = useQuery({ queryKey: ["moviePreview", id], queryFn: () => api.moviePreview(id) });

  useScrollTopOn(id);

  const uuid = prev.data?.uuid;
  const compteur = (delta: number) => (m: TmdbMoviePreview) =>
    ({ ...m, watched_count: Math.max(0, m.watched_count + delta) });
  const echec = "Échec — visionnage non enregistré";
  const add = useOptimisticWatch<TmdbMoviePreview, unknown>({
    mutationFn: () => api.watchMovieFromTmdb(id),
    queryKey: ["moviePreview", id], update: compteur(+1), echec,
  });
  const minus = useOptimisticWatch<TmdbMoviePreview, unknown>({
    // `uuid` n'existe qu'une fois le film vu au moins une fois (bouton désactivé sinon)
    mutationFn: () => api.removeMovieWatch(uuid!),
    queryKey: ["moviePreview", id], update: compteur(-1), echec,
  });
  const none = useOptimisticWatch<TmdbMoviePreview, unknown>({
    mutationFn: () => api.unwatchMovie(uuid!),
    queryKey: ["moviePreview", id], update: (m) => ({ ...m, watched_count: 0 }), echec,
  });
  // Une action à la fois : le film n'a son `uuid` qu'après la relecture du premier ajout.
  const pending = add.isPending || minus.isPending || none.isPending;

  if (prev.isLoading) return <Spinner />;
  if (!prev.data) return <p className="muted">Film introuvable sur TMDB.</p>;
  const m = prev.data;
  const url = posterUrl(m.poster_path, true);
  const infos = [
    m.release_date ? frDate(m.release_date) : m.year ? String(m.year) : null,
    m.runtime ? duree(m.runtime) : null,
    m.genres.slice(0, 3).join(", ") || null,
  ].filter(Boolean);

  const ouvrir = (f: MovieLink) => nav(`/tmdb/movie/${f.tmdb_id}`);
  const rangee = (films: MovieLink[], courant?: number) =>
    films.map((f) => ({
      ...f, key: String(f.tmdb_id), media: "movie" as const,
      // le film affiché : sa carte ne s'ouvre pas (on y est déjà)
      current: f.tmdb_id === courant, views: f.watched_count,
    }));

  return (
    <div className="media-page">
      <MediaHeader backdrop={m.backdrop_path} poster={url} title={m.title ?? ""}
        meta={<>
          <h2>{m.title} {m.year ? <span className="muted">({m.year})</span> : null}</h2>
          <Facts tagline={m.tagline} infos={infos} score={m.vote_average} votes={m.vote_count}
            people={m.directors.length ? `Réalisé par ${m.directors.join(", ")}` : null} />
        </>}
        actions={<>
          <HeaderActions main={m.watched_count > 0 ? (
            <MainAction done label={m.watched_count > 1 ? `Vu ${m.watched_count} fois` : "Vu"} />
          ) : (
            <MainAction done={false} label="Marquer comme vu" disabled={pending} onClick={() => add.mutate()} />
          )}>
            {m.watched_count > 0 && (
              <IconAction icon={<IconRepeat />} label="Revu" disabled={pending} onClick={() => add.mutate()}
                title="Revu une fois de plus" />
            )}
            {m.watched_count > 1 && (
              <IconAction icon={<IconMinus />} label="Enlever 1" disabled={pending || !m.uuid}
                onClick={() => minus.mutate()} title="Enlever un visionnage" />
            )}
            {m.watched_count > 0 && (
              <ConfirmIconAction icon={<IconTrash />} label="Non vu" title="Marquer comme non vu" danger
                disabled={pending || !m.uuid} onConfirm={() => none.mutate()} action="Tout effacer"
                question="Marquer comme non vu ?"
                text={<>{m.watched_count > 1 ? `Tes ${m.watched_count} visionnages` : "Ton visionnage"} de {m.title} {m.watched_count > 1 ? "seront effacés" : "sera effacé"}.</>} />
            )}
            <WatchlistButton target={{ media: "movie", tmdb_id: id, title: m.title, poster_path: m.poster_path, year: m.year }} />
            <TrailerLink youtubeKey={m.trailer_key} />
          </HeaderActions>
          <WatchProviders media="movie" tmdbId={id} />
        </>} />

      <Synopsis text={m.overview} />
      <CastRow cast={m.cast} />

      {m.collection && (
        <TitleRow title={m.collection.name ?? "La saga"} items={rangee(m.collection.parts, m.tmdb_id)}
          onPick={ouvrir} actions />
      )}

      <TitleRow title="Films similaires" items={rangee(m.similar)} onPick={ouvrir} actions />
    </div>
  );
}
