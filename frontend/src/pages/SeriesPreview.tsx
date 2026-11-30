import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, posterUrl } from "../api";
import CatchUpModal from "../components/CatchUpModal";
import EpisodeStill from "../components/EpisodeStill";
import MarkAllButton from "../components/MarkAllButton";
import { episodeCode } from "../format";
import { refreshAfterWatch } from "../refresh";
import { signalerEchec } from "../toast";
import BackLink from "../components/BackLink";
import { SeriesBottom, SeriesFacts, useTvPage } from "../components/SeriesExtras";
import HeaderActions from "../components/HeaderActions";
import ShareButton from "../components/ShareButton";
import Spinner from "../components/Spinner";
import { Backdrop, Synopsis, TrailerLink } from "../components/TmdbExtras";
import WatchControl from "../components/WatchControl";
import WatchProviders from "../components/WatchProviders";
import type { PreviewSeason, SeriesDetail } from "../types";

/**
 * Transmet au détail les miniatures déjà chargées par l'aperçu (même numérotation
 * TMDB) : la page suivante les affiche sans les redemander.
 */
function seedStills(qc: QueryClient, uuid: string, detail: SeriesDetail, seasons: PreviewSeason[]) {
  for (const se of detail.seasons) {
    const apercu = seasons.find((x) => x.season_number === se.season_number);
    if (!apercu || se.episodes.length > apercu.episodes.length) continue; // même règle que le serveur
    const stills = new Map(apercu.episodes.map((e) => [e.episode_number, e.still_path]));
    const rows = se.episodes.flatMap((e) => {
      const still = stills.get(e.episode_number);
      return still ? [{ episode_id: e.episode_id, still_path: still }] : [];
    });
    qc.setQueryData(["stills", uuid, se.season_number], rows);
  }
}

export default function SeriesPreview() {
  const { tmdbId = "" } = useParams();
  const id = Number(tmdbId);
  const nav = useNavigate();
  const qc = useQueryClient();

  const prev = useQuery({ queryKey: ["tvPreview", id], queryFn: () => api.tvPreview(id) });
  const page = useTvPage(id);

  // D'une série similaire à l'autre, c'est la même page : on remonte en haut.
  useEffect(() => { window.scrollTo(0, 0); }, [id]);

  // Épisode cliqué alors que des épisodes le précèdent : on demande s'il faut les rattraper.
  const [ask, setAsk] = useState<{ season: number; number: number; avant: number; saisons: number } | null>(null);

  // Épisodes cochés en attente de la réponse : affichés comme vus tout de suite.
  const [coches, setCoches] = useState<Set<string>>(new Set());

  /**
   * Cocher un épisode ajoute la série au suivi, puis bascule sur la page éditable.
   * Pour que la bascule soit fluide (sans spinner ni rechargement) : l'épisode est
   * coché tout de suite, le détail de la série est chargé **avant** de changer de
   * page, les miniatures déjà connues de l'aperçu lui sont transmises, et le reste
   * de l'appli n'est rafraîchi qu'une fois sur la nouvelle page.
   */
  const track = useMutation({
    mutationFn: (mark: { season: number; number: number; catchUp?: boolean } | "all") => api.trackSeries(id, mark),
    onSuccess: async (res, mark) => {
      const detail = await qc.fetchQuery({
        queryKey: ["series", res.uuid], queryFn: () => api.seriesDetail(res.uuid),
      }).catch(() => null);
      if (detail && prev.data) seedStills(qc, res.uuid, detail, prev.data.seasons);
      // remplace l'aperçu : « Retour » depuis le détail ne doit pas y revenir (il
      // renverrait aussitôt au détail, la série étant désormais suivie)
      // « Tout vu » : confettis à l'arrivée sur la série
      nav(`/series/${res.uuid}`, { replace: true, state: { confetti: mark === "all" } });
      // après la bascule : l'aperçu, démonté, n'est plus relu (sinon spinner)
      refreshAfterWatch(qc, ["series", res.uuid]);
    },
    // ex. « Tout marquer » sur une série dont aucun épisode n'est encore sorti
    onError: (e) => {
      setCoches(new Set());
      signalerEchec(e, e instanceof Error ? e.message : "Échec — série non ajoutée");
    },
  });
  const cocher = (mark: { season: number; number: number; catchUp?: boolean }) => {
    const ids = [`${mark.season}-${mark.number}`];
    if (mark.catchUp && prev.data) {
      for (const se of prev.data.seasons) {
        if (se.season_number === 0 || se.season_number > mark.season) continue;
        for (const e of se.episodes) {
          if (se.season_number < mark.season || e.episode_number < mark.number) ids.push(`${se.season_number}-${e.episode_number}`);
        }
      }
    }
    setCoches(new Set(ids));
    track.mutate(mark);
  };

  // Déjà suivie → bascule vers le détail éditable.
  useEffect(() => {
    if (prev.data?.tracked_uuid) nav(`/series/${prev.data.tracked_uuid}`, { replace: true });
  }, [prev.data, nav]);

  if (prev.isLoading || (prev.data?.tracked_uuid && !track.isPending)) return <Spinner />;
  if (!prev.data) return <p className="muted">Série introuvable sur TMDB.</p>;

  const p = prev.data;
  const url = posterUrl(p.poster_path, true);
  // Ouverte par défaut : la première saison régulière (les spéciaux restent repliés).
  const firstRegular = p.seasons.find((s) => s.season_number !== 0) ?? p.seasons[0];

  /**
   * Comme sur une série suivie : cocher un épisode régulier qui n'est pas le premier
   * propose de marquer aussi tous ceux qui le précèdent (rien n'est encore vu ici).
   * Un spécial (saison 0) ne rattrape rien.
   */
  const onPick = (season: number, number: number) => {
    if (season === 0) return cocher({ season, number });
    const avant = p.seasons.filter((s) => s.season_number !== 0 && s.season_number <= season)
      .flatMap((s) => s.episodes.map((e) => ({ s: s.season_number, n: e.episode_number })))
      .filter((e) => e.s < season || e.n < number);
    if (avant.length === 0) return cocher({ season, number });
    setAsk({ season, number, avant: avant.length, saisons: new Set(avant.filter((e) => e.s < season).map((e) => e.s)).size });
  };

  return (
    <div className="media-page">
      <Backdrop path={page.data?.backdrop_path ?? null} />
      <BackLink />
      <div className="detail-head">
        {url && <img className="detail-poster" src={url} alt={p.title ?? ""} />}
        <div className="detail-meta">
          <h2>{p.title}</h2>
          <SeriesFacts page={page.data}
            extra={`${p.n_seasons} saison${p.n_seasons > 1 ? "s" : ""} · ${p.n_episodes} épisodes`} />
          <p className="muted media-infos">Pas encore dans ton suivi</p>
        </div>
        {/* Actions et plateformes : sous le texte à côté de l'affiche sur ordinateur,
            sur toute la largeur sous l'affiche sur mobile (cf. detail.css) */}
        <div className="detail-actions">
          <HeaderActions>
            <MarkAllButton title={p.title ?? "cette série"} pending={track.isPending} onConfirm={() => track.mutate("all")} />
            <ShareButton tmdbId={id} />
            <TrailerLink youtubeKey={page.data?.trailer_key ?? null} />
          </HeaderActions>
          <WatchProviders media="tv" tmdbId={id} />
        </div>
      </div>

      <Synopsis text={p.overview} folded />

      <p className="muted">
        Coche un épisode pour ajouter la série à ton suivi.
      </p>

      {p.seasons.map((s) => (
        <PreviewSeasonBlock
          key={s.season_number}
          s={s}
          open={s.season_number === firstRegular?.season_number}
          pending={track.isPending}
          coches={coches}
          onPick={(number) => onPick(s.season_number, number)}
        />
      ))}

      {ask && (
        <CatchUpModal
          code={episodeCode(ask.season, ask.number)} before={ask.avant} seasons={ask.saisons}
          onOnlyThis={() => cocher({ season: ask.season, number: ask.number })}
          onCatchUp={() => cocher({ season: ask.season, number: ask.number, catchUp: true })}
          onClose={() => setAsk(null)}
        />
      )}

      <SeriesBottom page={page.data} />
    </div>
  );
}

/** Saison repliable, alignée sur l'affichage des séries suivies. */
function PreviewSeasonBlock({ s, open, pending, coches, onPick }: {
  s: PreviewSeason;
  open: boolean;
  pending: boolean;
  coches: Set<string>;
  onPick: (episodeNumber: number) => void;
}) {
  const label = s.season_number === 0 ? "Spéciaux" : `Saison ${s.season_number}`;
  const avecMiniatures = s.episodes.some((e) => e.still_path);
  return (
    <details className="season" open={open}>
      <summary>
        <span>{label} · {s.episodes.length} épisodes</span>
      </summary>
      {s.episodes.map((e) => (
        <div className="ep" key={e.episode_number}>
          {avecMiniatures && <EpisodeStill path={e.still_path} />}
          <span className="num">
            {episodeCode(s.season_number, e.episode_number)}
          </span>
          <span className="ep-name">{e.name}</span>
          {/* Rien n'est encore suivi : le compteur est à 0 (1 le temps que l'ajout
              aboutisse), un clic suffit donc à marquer l'épisode (aucun menu). */}
          <WatchControl
            count={coches.has(`${s.season_number}-${e.episode_number}`) ? 1 : 0}
            kind="episode"
            disabled={pending}
            onComplete={() => onPick(e.episode_number)}
            onRewatch={() => {}}
            onRemoveOne={() => {}}
            onRemoveAll={() => {}}
          />
        </div>
      ))}
    </details>
  );
}
