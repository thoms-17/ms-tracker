import type { SeriesSummary, SeriesDetail as Detail } from "../api/types";

/** Mises à jour optimistes de la progression, appliquées au cache avant la réponse du serveur. */

/** La série après un épisode de plus : du passage en cours (revisionnage) ou de la série. */
export function avancer(s: SeriesSummary, revisionnage: boolean): SeriesSummary {
  if (revisionnage && s.rewatch) {
    const watched = s.rewatch.watched + 1;
    // passage terminé : plus de revisionnage en cours, la carte quitte « En cours »
    return { ...s, rewatch: watched >= s.rewatch.total ? null : { ...s.rewatch, watched } };
  }
  const n_watched = s.n_watched + 1;
  return { ...s, n_watched, completion: s.n_episodes > 0 ? n_watched / s.n_episodes : s.completion };
}

/**
 * Applique localement un changement de compteur sur un ou plusieurs épisodes,
 * et met à jour les agrégats affichés (compteur de saison, progression série).
 *
 * Les agrégats sont ajustés **par delta** plutôt que recalculés : le serveur
 * exclut les spéciaux (saison 0) de la progression de la série ; les agréger par
 * delta garde le front aligné sur ses règles sans les dupliquer.
 */
export function majEpisodes(d: Detail, ids: Set<number>, calc: (n: number) => number): Detail {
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
