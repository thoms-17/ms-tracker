/** Position d'un épisode : saison (0 = spéciaux) et numéro. */
export type EpisodePos = { season: number; number: number };

/**
 * Épisodes réguliers placés avant `cible` dans l'ordre de diffusion (saisons précédentes
 * incluses), parmi `items`, et le nombre de saisons précédentes qu'ils traversent. Un
 * spécial (saison 0) n'est jamais compté, et n'a rien avant lui : rattraper des épisodes
 * au passage serait inattendu.
 */
export function episodesAvant<T>(items: T[], pos: (x: T) => EpisodePos, cible: EpisodePos): {
  avant: T[]; saisons: number;
} {
  if (cible.season === 0) return { avant: [], saisons: 0 };
  const avant = items.filter((x) => {
    const p = pos(x);
    return p.season !== 0 && (p.season < cible.season || (p.season === cible.season && p.number < cible.number));
  });
  const saisons = new Set(avant.map(pos).filter((p) => p.season < cible.season).map((p) => p.season)).size;
  return { avant, saisons };
}
