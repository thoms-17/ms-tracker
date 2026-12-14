import { describe, expect, it } from "vitest";
import type { SeriesSummary } from "../api/types";
import { enCours } from "./enCours";

function serie(uuid: string, over: Partial<SeriesSummary> = {}): SeriesSummary {
  return {
    uuid, title: uuid, tmdb_id: null, poster_path: null, status: null,
    n_watched: 3, n_episodes: 10, completion: 0.3, total_rewatch: 0, times_watched: 0,
    last_watched: null, last_activity: null, next_episode: null, rewatch: null,
    waiting: false, new_episode: false, recent: true,
    ...over,
  };
}
const uuids = (l: SeriesSummary[]) => l.map((s) => s.uuid);

describe("enCours : quelles séries", () => {
  it("garde une série commencée et pas terminée", () => {
    expect(uuids(enCours([serie("a")]).recent)).toEqual(["a"]);
  });

  it("écarte une série pas commencée", () => {
    expect(enCours([serie("a", { n_watched: 0, completion: 0 })]).recent).toEqual([]);
  });

  it("écarte une série terminée", () => {
    expect(enCours([serie("a", { n_watched: 10, completion: 1 })]).recent).toEqual([]);
  });

  it("écarte une série qui attend un épisode pas encore sorti", () => {
    expect(enCours([serie("a", { waiting: true })]).recent).toEqual([]);
  });

  it("garde un revisionnage récent, même d'une série terminée", () => {
    const rw = { pass_number: 2, watched: 1, total: 10 };
    expect(uuids(enCours([serie("a", { completion: 1, rewatch: rw, recent: true })]).recent)).toEqual(["a"]);
  });

  it("écarte un revisionnage abandonné (pas récent) d'une série terminée", () => {
    const rw = { pass_number: 2, watched: 1, total: 10 };
    const r = enCours([serie("a", { completion: 1, rewatch: rw, recent: false })]);
    expect([...r.recent, ...r.stale]).toEqual([]);
  });
});

describe("enCours : répartition et ordre", () => {
  it("sépare les séries récentes des autres", () => {
    const r = enCours([serie("a", { recent: false }), serie("b")]);
    expect(uuids(r.recent)).toEqual(["b"]);
    expect(uuids(r.stale)).toEqual(["a"]);
  });

  it("met les nouveaux épisodes en tête, le plus récemment sorti d'abord", () => {
    const next = (air_date: string) => ({ season: 1, number: 4, name: null, episode_id: 1, air_date });
    const r = enCours([
      serie("vieux", { last_activity: "2026-12-10T20:00:00" }),
      serie("nouveau-ancien", { new_episode: true, next_episode: next("2026-12-01") }),
      serie("nouveau-recent", { new_episode: true, next_episode: next("2026-12-12") }),
    ]);
    expect(uuids(r.recent)).toEqual(["nouveau-recent", "nouveau-ancien", "vieux"]);
  });

  it("trie ensuite par dernière activité, la plus récente d'abord", () => {
    const r = enCours([
      serie("a", { last_activity: "2026-12-01T20:00:00" }),
      serie("b", { last_activity: "2026-12-10T20:00:00" }),
      serie("c", { last_activity: null }),
    ]);
    expect(uuids(r.recent)).toEqual(["b", "a", "c"]);
  });
});
