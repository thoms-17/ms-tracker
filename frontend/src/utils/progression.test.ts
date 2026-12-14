import { describe, expect, it } from "vitest";
import type { SeasonGroup, SeriesDetail, SeriesSummary } from "../api/types";
import { avancer, majEpisodes } from "./progression";

describe("avancer (carte « En cours »)", () => {
  const base: SeriesSummary = {
    uuid: "a", title: "a", tmdb_id: null, poster_path: null, status: null,
    n_watched: 3, n_episodes: 10, completion: 0.3, total_rewatch: 0, times_watched: 0,
    last_watched: null, last_activity: null, next_episode: null, rewatch: null,
    waiting: false, new_episode: false, recent: true,
  };

  it("ajoute un épisode vu et recalcule la progression", () => {
    const s = avancer(base, false);
    expect(s.n_watched).toBe(4);
    expect(s.completion).toBeCloseTo(0.4);
  });

  it("garde la progression si la série n'a aucun épisode", () => {
    expect(avancer({ ...base, n_watched: 0, n_episodes: 0, completion: 0 }, false).completion).toBe(0);
  });

  it("en revisionnage, avance le passage en cours sans toucher à la série", () => {
    const s = avancer({ ...base, rewatch: { pass_number: 2, watched: 4, total: 10 } }, true);
    expect(s.rewatch).toEqual({ pass_number: 2, watched: 5, total: 10 });
    expect(s.n_watched).toBe(3);
  });

  it("termine le revisionnage au dernier épisode du passage", () => {
    expect(avancer({ ...base, rewatch: { pass_number: 2, watched: 9, total: 10 } }, true).rewatch).toBeNull();
  });

  it("sans revisionnage en cours, avance la série même si on le demande", () => {
    expect(avancer(base, true).n_watched).toBe(4);
  });

  it("ne modifie pas la série d'origine", () => {
    avancer(base, false);
    expect(base.n_watched).toBe(3);
  });
});

describe("majEpisodes (fiche série)", () => {
  // Saison 0 : spécial 100 (non vu). Saison 1 : 1 (vu 1 fois), 2 et 3 (non vus).
  const saison = (season_number: number, counts: [number, number][]): SeasonGroup => ({
    season_number, label: `Saison ${season_number}`, total: counts.length,
    watched: counts.filter(([, c]) => c > 0).length,
    episodes: counts.map(([id, c], i) => ({
      episode_id: id, season_number, episode_number: i + 1, name: null, watched_count: c,
    })),
  });
  const detail: SeriesDetail = {
    uuid: "a", title: "a", poster_path: null, status: null, tmdb_id: null,
    n_watched: 1, n_episodes: 3, completion: 1 / 3, passes: 0, ended: false,
    seasons: [saison(0, [[100, 0]]), saison(1, [[1, 1], [2, 0], [3, 0]])],
  };
  const plus = (n: number) => n + 1;
  const moins = (n: number) => n - 1;
  const compteur = (d: SeriesDetail, id: number) =>
    d.seasons.flatMap((s) => s.episodes).find((e) => e.episode_id === id)!.watched_count;

  it("cocher des épisodes met à jour saison et série", () => {
    const d = majEpisodes(detail, new Set([2, 3]), plus);
    expect(compteur(d, 2)).toBe(1);
    expect(d.seasons[1].watched).toBe(3);
    expect(d.n_watched).toBe(3);
    expect(d.completion).toBe(1);
  });

  it("revoir un épisode déjà vu ne change pas la progression", () => {
    const d = majEpisodes(detail, new Set([1]), plus);
    expect(compteur(d, 1)).toBe(2);
    expect(d.seasons[1].watched).toBe(1);
    expect(d.n_watched).toBe(1);
  });

  it("décocher un épisode vu une fois le retire de la progression", () => {
    const d = majEpisodes(detail, new Set([1]), moins);
    expect(compteur(d, 1)).toBe(0);
    expect(d.seasons[1].watched).toBe(0);
    expect(d.n_watched).toBe(0);
  });

  it("un compteur ne descend jamais sous zéro", () => {
    const d = majEpisodes(detail, new Set([2]), moins);
    expect(compteur(d, 2)).toBe(0);
    expect(d.n_watched).toBe(1);
  });

  it("un spécial compte pour sa saison mais pas pour la série", () => {
    const d = majEpisodes(detail, new Set([100]), plus);
    expect(d.seasons[0].watched).toBe(1);
    expect(d.n_watched).toBe(1);
  });

  it("laisse intactes les saisons non concernées et la donnée d'origine", () => {
    const d = majEpisodes(detail, new Set([2]), plus);
    expect(d.seasons[0]).toBe(detail.seasons[0]);
    expect(compteur(detail, 2)).toBe(0);
  });
});
