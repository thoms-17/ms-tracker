import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, posterUrl, type UnwatchResult } from "../api";
import BackLink from "../components/BackLink";
import Confetti from "../components/Confetti";
import EpisodeStill from "../components/EpisodeStill";
import SeriesWatchActions from "../components/SeriesWatchActions";
import CatchUpModal from "../components/CatchUpModal";
import { SeriesBottom, SeriesFacts, useTvPage } from "../components/SeriesExtras";
import ShareButton from "../components/ShareButton";
import Spinner from "../components/Spinner";
import { Backdrop, Synopsis, TrailerLink } from "../components/TmdbExtras";
import { episodeCode } from "../format";
import { refreshAfterWatch } from "../refresh";
import { useOptimisticWatch } from "../watch";
import WatchControl from "../components/WatchControl";
import WatchProviders from "../components/WatchProviders";
import type { EpisodeItem, SeasonGroup, SeriesDetail as Detail } from "../types";

/** Retard de visionnage avant un épisode : épisodes concernés, et saisons traversées. */
type Retard = { total: number; saisons: number; ids: number[] };

/**
 * Applique localement un changement de compteur sur un ou plusieurs épisodes,
 * et met à jour les agrégats affichés (compteur de saison, progression série).
 *
 * Les agrégats sont ajustés **par delta** plutôt que recalculés : le serveur
 * exclut les spéciaux (saison 0) de la progression de la série ; les agréger par
 * delta garde le front aligné sur ses règles sans les dupliquer.
 */
function majEpisodes(d: Detail, ids: Set<number>, calc: (n: number) => number): Detail {
  let deltaSerie = 0;
  const seasons = d.seasons.map((se) => {
    if (!se.episodes.some((e) => ids.has(e.episode_id))) return se;
    let deltaSaison = 0;
    const episodes = se.episodes.map((e) => {
      if (!ids.has(e.episode_id)) return e;
      const avant = e.watched_count;
      const apres = Math.max(0, calc(avant));
      if (avant === 0 && apres > 0) {
        deltaSaison += 1;
        if (se.season_number !== 0) deltaSerie += 1;
      } else if (avant > 0 && apres === 0) {
        deltaSaison -= 1;
        if (se.season_number !== 0) deltaSerie -= 1;
      }
      return { ...e, watched_count: apres };
    });
    return { ...se, episodes, watched: se.watched + deltaSaison };
  });
  const n_watched = d.n_watched + deltaSerie;
  return {
    ...d,
    seasons,
    n_watched,
    completion: d.n_episodes > 0 ? n_watched / d.n_episodes : d.completion,
  };
}

/** Mutation optimiste sur des épisodes de la série `uuid` (voir useOptimisticWatch). */
function useEpisodesWatch<TVar = void>(
  uuid: string, ids: number[], calc: (n: number) => number,
  mutationFn: (v: TVar) => Promise<unknown>, echec: string,
  onDone: (res?: unknown) => Promise<void> | void,
) {
  return useOptimisticWatch<Detail, unknown, TVar>({
    mutationFn, queryKey: ["series", uuid],
    update: (d) => majEpisodes(d, new Set(ids), calc), echec, onDone,
  });
}

export default function SeriesDetail() {
  const { uuid = "" } = useParams();
  const qc = useQueryClient();
  const nav = useNavigate();
  const detail = useQuery({ queryKey: ["series", uuid], queryFn: () => api.seriesDetail(uuid) });
  const page = useTvPage(detail.data?.tmdb_id ?? null);

  // Confettis quand la série vient d'être terminée (transition non-terminée → terminée),
  // et après « Tout vu » (même si des épisodes annoncés restent à sortir), y compris
  // depuis l'aperçu, qui l'indique en arrivant ici (state.confetti).
  const location = useLocation();
  const [confetti, setConfetti] = useState(
    () => !!(location.state as { confetti?: boolean } | null)?.confetti
      && !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (!confetti) return;
    const t = setTimeout(() => setConfetti(false), 4000);
    return () => clearTimeout(t);
  }, [confetti]);
  const celebrate = () => {
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) setConfetti(true);
  };
  const wasComplete = useRef<boolean | null>(null);
  const d = detail.data;
  const isComplete = !!d && d.n_episodes > 0 && d.n_watched >= d.n_episodes;
  useEffect(() => {
    if (!d) return; // on n'arme le suivi qu'une fois les données chargées
    const was = wasComplete.current;
    wasComplete.current = isComplete;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (was === false && isComplete && !reduced) setConfetti(true);
  }, [isComplete, d]);

  /** `res` : réponse de la mutation ; seuls les retraits renvoient un UnwatchResult. */
  const refresh = (res?: unknown) => {
    if (!(res as UnwatchResult | null | undefined)?.untracked) return refreshAfterWatch(qc);
    // Plus aucun épisode vu : le serveur a retiré la série du suivi. On retourne sur
    // son aperçu TMDB (d'où l'on peut la recocher), sans relire ce détail disparu.
    const tmdbId = detail.data?.tmdb_id;
    refreshAfterWatch(qc, ["series", uuid]);
    if (tmdbId) qc.removeQueries({ queryKey: ["tvPreview", tmdbId] }); // sinon redirige ici
    nav(tmdbId ? `/tmdb/tv/${tmdbId}` : "/", { replace: true });
    setTimeout(() => qc.removeQueries({ queryKey: ["series", uuid], exact: true }));
  };

  if (detail.isLoading) return <Spinner />;
  if (detail.error || !detail.data) return <p className="muted">Série introuvable.</p>;
  const s = detail.data;
  const url = posterUrl(s.poster_path, true);
  const nextSeason = s.seasons.find((se) => se.season_number !== 0 && se.watched < se.total)?.season_number;

  // Tous les épisodes réguliers de la série, dans l'ordre de diffusion. Le
  // rattrapage traverse les saisons : il faut donc raisonner sur l'ensemble,
  // pas sur la seule saison affichée.
  const reguliers = s.seasons
    .filter((se) => se.season_number !== 0)
    .flatMap((se) => se.episodes);

  /** Épisodes réguliers non vus situés avant celui-ci (saisons précédentes incluses). */
  const avantNonVus = (e: EpisodeItem): Retard => {
    if (e.season_number === 0) return { total: 0, saisons: 0, ids: [] }; // un spécial ne rattrape rien
    const avant = reguliers.filter(
      (x) =>
        x.watched_count === 0 &&
        (x.season_number < e.season_number ||
          (x.season_number === e.season_number && x.episode_number < e.episode_number)),
    );
    return {
      total: avant.length,
      saisons: new Set(
        avant.filter((x) => x.season_number < e.season_number).map((x) => x.season_number),
      ).size,
      ids: avant.map((x) => x.episode_id),
    };
  };

  return (
    <div className="media-page">
      {confetti && <Confetti />}
      <Backdrop path={page.data?.backdrop_path ?? null} />
      <BackLink />
      <div className="detail-head">
        {url ? <img className="detail-poster" src={url} alt={s.title} /> : null}
        <div className="detail-meta">
          <h2>{s.title}</h2>
          <SeriesFacts page={page.data} />
          {/* Violette : tout est vu et la série est terminée pour de bon. Bleue sinon,
              y compris quand tout est vu mais que la suite est annoncée. */}
          <div className={`bar${isComplete && s.ended ? " done" : ""}`} style={{ maxWidth: 320 }}>
            <span style={{ width: `${Math.min(s.completion * 100, 100)}%` }} />
          </div>
          <p className="muted">
            {s.n_watched}/{s.n_episodes} épisodes réguliers ({Math.round(s.completion * 100)} %)
          </p>
        </div>
        {/* Actions et plateformes : sous le texte à côté de l'affiche sur ordinateur,
            sur toute la largeur sous l'affiche sur mobile (cf. detail.css) */}
        <div className="detail-actions">
          <SeriesWatchActions s={s} onDone={refresh} onAllWatched={celebrate}>
            {s.tmdb_id && <ShareButton tmdbId={s.tmdb_id} />}
            <TrailerLink youtubeKey={page.data?.trailer_key ?? null} />
          </SeriesWatchActions>
          {s.tmdb_id && <WatchProviders media="tv" tmdbId={s.tmdb_id} />}
        </div>
      </div>

      <Synopsis text={page.data?.overview ?? null} folded />

      {s.seasons.map((se) => (
        <Season
          key={se.season_number}
          uuid={uuid}
          se={se}
          open={se.season_number === nextSeason}
          withStills={!!s.tmdb_id}
          avantNonVus={avantNonVus}
          onChange={refresh}
        />
      ))}

      <SeriesBottom page={page.data} />
    </div>
  );
}

function Season({ uuid, se, open, withStills, avantNonVus, onChange }: {
  uuid: string;
  se: SeasonGroup;
  open: boolean;
  withStills: boolean;
  avantNonVus: (e: EpisodeItem) => Retard;
  onChange: (res?: unknown) => Promise<void> | void;
}) {
  const s = se.season_number;
  const ids = se.episodes.map((e) => e.episode_id);
  const echec = "Échec — saison non mise à jour";
  // « vue » ne complète que les épisodes à zéro ; « revu » ajoute un passage à tous
  const markWatched = useEpisodesWatch(uuid, ids, (n) => n || 1, () => api.markSeason(uuid, s, true), echec, onChange);
  const markUnwatched = useEpisodesWatch(uuid, ids, () => 0, () => api.markSeason(uuid, s, false), echec, onChange);
  // `passes` affiché au clic : ignoré par le serveur si un membre du groupe vient de relancer la saison
  const rewatch = useEpisodesWatch(uuid, ids, (n) => n + 1,
    (shown: number) => api.rewatchSeason(uuid, s, shown), echec, onChange);
  const removeOne = useEpisodesWatch(uuid, ids, (n) => n - 1, () => api.removeSeasonWatch(uuid, s), echec, onChange);
  const done = se.watched === se.total;
  // Nombre de visionnages complets de la saison = min des compteurs de ses épisodes.
  const comptes = se.episodes.map((e) => e.watched_count);
  const passes = comptes.length ? Math.min(...comptes) : 0;
  // Miniatures : chargées à la première ouverture de la saison, gardées ensuite.
  const [ouverte, setOuverte] = useState(open);
  const stills = useQuery({
    queryKey: ["stills", uuid, s],
    queryFn: () => api.seasonStills(uuid, s),
    enabled: withStills && ouverte,
    staleTime: 24 * 60 * 60 * 1000,
    select: (rows) => new Map(rows.map((r) => [r.episode_id, r.still_path])),
  });
  // Saison sans aucune miniature (numérotation divergente, épisodes à venir) : pas de colonne vide.
  const avecMiniatures = (stills.data?.size ?? 0) > 0;
  return (
    <details className="season" open={open} onToggle={(e) => setOuverte(e.currentTarget.open)}>
      <summary>
        <span>{se.label} · {se.watched}/{se.total} vus{done ? " · complète" : ""}</span>
        <span className="season-actions" onClick={(e) => e.preventDefault()}>
          <WatchControl
            count={passes}
            kind="season"
            onComplete={() => markWatched.mutate()}
            onRewatch={() => rewatch.mutate(passes)}
            onRemoveOne={() => removeOne.mutate()}
            onRemoveAll={() => markUnwatched.mutate()}
          />
        </span>
      </summary>
      {se.episodes.map((e) => (
        <Episode key={e.episode_id} uuid={uuid} e={e} retard={avantNonVus(e)} onChange={onChange}
          still={avecMiniatures ? stills.data!.get(e.episode_id) ?? null : undefined} />
      ))}
    </details>
  );
}

function Episode({ uuid, e, retard, onChange, still }: {
  uuid: string; e: EpisodeItem; retard: Retard; onChange: (res?: unknown) => Promise<void> | void;
  /** Miniature : `undefined` = la saison n'en affiche pas ; `null` = cadre vide. */
  still?: string | null;
}) {
  const id = e.episode_id;
  const echec = "Échec — visionnage non enregistré";
  // compteur affiché au clic : si un membre du groupe vient de cocher l'épisode (écran
  // pas encore relu), le serveur ignore le clic au lieu de compter un faux revisionnage
  const add = useEpisodesWatch(uuid, [id], (n) => n + 1,
    (shown: number) => api.watchEpisode(id, shown), echec, onChange);
  // les précédents non vus passent à 1, l'épisode ciblé est incrémenté
  const catchUp = useEpisodesWatch(
    uuid, [...retard.ids, id], (n) => n + 1, () => api.catchUpEpisode(id), echec, onChange);
  const removeOne = useEpisodesWatch(uuid, [id], (n) => n - 1, () => api.removeEpisodeWatch(id), echec, onChange);
  const removeAll = useEpisodesWatch(uuid, [id], () => 0, () => api.unwatchEpisode(id), echec, onChange);
  const [ask, setAsk] = useState(false); // propose de rattraper les précédents
  const num = episodeCode(e.season_number, e.episode_number);

  const onComplete = () => {
    if (retard.total > 0) setAsk(true); // des épisodes avant celui-ci ne sont pas vus
    else add.mutate(e.watched_count);
  };

  return (
    <div className={`ep${e.watched_count > 0 ? " seen" : ""}`}>
      {still !== undefined && <EpisodeStill path={still} />}
      <span className="num">{num}</span>
      <span className="ep-name">{e.name}</span>
      <WatchControl
        count={e.watched_count}
        kind="episode"
        onComplete={onComplete}
        onRewatch={() => add.mutate(e.watched_count)}
        onRemoveOne={() => removeOne.mutate()}
        onRemoveAll={() => removeAll.mutate()}
      />
      {ask && (
        <CatchUpModal
          code={num} before={retard.total} seasons={retard.saisons}
          onOnlyThis={() => add.mutate(e.watched_count)} onCatchUp={() => catchUp.mutate()}
          onClose={() => setAsk(false)}
        />
      )}
    </div>
  );
}

