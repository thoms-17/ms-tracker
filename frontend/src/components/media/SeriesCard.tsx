import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client";
import { episodeCode } from "../../utils/format";
import { avancer } from "../../utils/progression";
import { refreshAfterWatch } from "../../api/refresh";
import { useOptimisticWatch } from "../../hooks/watch";
import type { SeriesSummary } from "../../api/types";
import ConfirmModal from "../ui/ConfirmModal";
import { IconCheck } from "../ui/action-icons";
import PosterCard from "./PosterCard";

/**
 * Carte d'une série dans « En cours » : l'affiche commune (PosterCard) avec ses
 * pastilles (nouvel épisode, revisionnage, groupe), la progression, et le bouton
 * pilule qui marque l'épisode suivant comme vu. Ni compteur ni signet : la série est en cours
 * (PosterCard les masque d'elle-même).
 */
export default function SeriesCard({ s, showNext, onComplete }: {
  s: SeriesSummary; showNext?: boolean; onComplete?: () => void;
}) {
  const qc = useQueryClient();
  // Dans « En cours », un revisionnage affiche la progression de CE passage.
  const rw = showNext ? s.rewatch : null;
  // ?? [] : une liste gardée en cache sur l'appareil avant cette version n'a pas le champ
  const avec = s.shared_with ?? [];
  const [vus, total] = rw ? [rw.watched, rw.total] : [s.n_watched, s.n_episodes];
  // Ce que la carte affiche au clic : si un membre du groupe vient de cocher cet épisode
  // (carte pas encore relue), le serveur ignore le clic au lieu de cocher le suivant
  // ou de compter un faux revisionnage.
  type Shown = { episodeId?: number; rewatchPass?: number };
  const next = useOptimisticWatch<SeriesSummary[], unknown, Shown>({
    // revisionnage : +1 visionnage sur le prochain épisode du passage (déjà vu, donc
    // pas « le prochain non vu » que choisit markNext) ; il en compte pass - 1
    mutationFn: ({ episodeId, rewatchPass }) => (rewatchPass && episodeId
      ? api.watchEpisode(episodeId, rewatchPass - 1)
      : api.markNext(s.uuid, episodeId)),
    queryKey: ["series"],
    // La progression avance tout de suite ; l'épisode suivant, lui, n'est connu que
    // du serveur : le bouton reste désactivé jusqu'à la relecture.
    update: (list) => list.map((x) => (x.uuid === s.uuid ? avancer(x, !!rw) : x)),
    echec: "Échec — visionnage non enregistré",
    // Ce visionnage était-il le dernier (de la série ou du passage) ? → confettis.
    onSuccess: () => { if (total > 0 && vus + 1 >= total) onComplete?.(); },
  });
  // Épisode suivant (onglet « En cours » seulement), coché par le bouton pilule.
  const code = showNext && s.next_episode ? episodeCode(s.next_episode.season, s.next_episode.number) : null;
  const [askDismiss, setAskDismiss] = useState(false);
  const dismiss = useMutation({
    mutationFn: () => api.dismissRewatch(s.uuid),
    onSuccess: () => refreshAfterWatch(qc),
  });
  return (
    <>
      <PosterCard
        item={{ media: "tv", tmdbId: s.tmdb_id, uuid: s.uuid, title: s.title, posterPath: s.poster_path }}
        to={`/series/${s.uuid}`} watchable bookmark
        overlay={(showNext && s.new_episode) || rw || avec.length > 0 ? (
          // Pastilles empilées en bas de l'affiche : le haut reste aux boutons (×, signet).
          <div className="pcard-badges">
            {showNext && s.new_episode && <span className="new-badge">Nouvel épisode</span>}
            {rw && <span className="new-badge rewatch-badge">Revisionnage</span>}
            {avec.length > 0 && (
              <span className="new-badge shared-badge" title={`Avec ${avec.join(", ")}`}>Avec {avec.join(", ")}</span>
            )}
          </div>
        ) : undefined}
        onDismiss={rw ? () => setAskDismiss(true) : undefined} dismissLabel="Retirer d'En cours"
        footer={<>
          {/* Sous le titre : la progression, puis le bouton qui marque l'épisode suivant comme vu */}
          <div className="pcard-progress">
            <div className="bar"><span style={{ width: `${total > 0 ? Math.min((vus / total) * 100, 100) : 0}%` }} /></div>
            <span className="pcard-sub">{vus}/{total}</span>
          </div>
          {code && s.next_episode && (
            <button type="button" className={`ep-pill${next.isPending ? " pending" : ""}`}
              disabled={next.isPending} aria-label={`Marquer ${code} comme vu`}
              title={`Marquer ${code}${s.next_episode.name ? ` « ${s.next_episode.name} »` : ""} comme vu`}
              onClick={() => next.mutate({ episodeId: s.next_episode?.episode_id, rewatchPass: rw?.pass_number })}>
              <span className="ep-pill-code">{code}</span>
              <span className="ep-pill-check"><IconCheck size={14} /></span>
            </button>
          )}
        </>}
      />
      {askDismiss && rw && (
        <ConfirmModal title={<>Retirer {s.title} d'« En cours » ?</>} action="Retirer"
          onConfirm={() => dismiss.mutate()} onClose={() => setAskDismiss(false)}>
          La série disparaît d'ici jusqu'à ce que tu revoies un épisode.
          Tes visionnages restent enregistrés et la série reste dans « Vus ».
        </ConfirmModal>
      )}
    </>
  );
}
