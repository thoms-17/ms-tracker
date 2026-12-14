import { describe, expect, it } from "vitest";
import { episodesAvant, type EpisodePos } from "./episodes";

const ep = (season: number, number: number): EpisodePos => ({ season, number });
const pos = (x: EpisodePos) => x;
// S0 (spéciaux) E1, S1 E1-3, S2 E1-2
const serie = [ep(0, 1), ep(1, 1), ep(1, 2), ep(1, 3), ep(2, 1), ep(2, 2)];

describe("episodesAvant", () => {
  it("renvoie les épisodes précédents de la même saison", () => {
    expect(episodesAvant(serie, pos, ep(1, 3))).toEqual({ avant: [ep(1, 1), ep(1, 2)], saisons: 0 });
  });

  it("inclut les saisons précédentes et les compte", () => {
    const r = episodesAvant(serie, pos, ep(2, 2));
    expect(r.avant).toEqual([ep(1, 1), ep(1, 2), ep(1, 3), ep(2, 1)]);
    expect(r.saisons).toBe(1);
  });

  it("ne compte jamais les spéciaux", () => {
    expect(episodesAvant(serie, pos, ep(2, 1)).avant).not.toContainEqual(ep(0, 1));
  });

  it("ne propose rien avant un spécial", () => {
    expect(episodesAvant(serie, pos, ep(0, 1))).toEqual({ avant: [], saisons: 0 });
  });

  it("ne propose rien avant le premier épisode", () => {
    expect(episodesAvant(serie, pos, ep(1, 1))).toEqual({ avant: [], saisons: 0 });
  });

  it("fonctionne avec n'importe quelle forme d'élément", () => {
    const items = [{ s: 1, e: 1, id: "a" }, { s: 1, e: 2, id: "b" }];
    const r = episodesAvant(items, (x) => ({ season: x.s, number: x.e }), ep(1, 2));
    expect(r.avant.map((x) => x.id)).toEqual(["a"]);
  });
});
