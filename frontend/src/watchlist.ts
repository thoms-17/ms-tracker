import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { enCours } from "./enCours";
import { signalerEchec } from "./toast";
import type { WatchlistItem } from "./types";

/** Titre qu'on peut mettre de côté : de quoi l'afficher aussitôt dans la liste. */
export type WatchlistTarget = Pick<WatchlistItem, "media" | "tmdb_id" | "title" | "poster_path"> & {
  year: number | string | null;
};

const KEY = ["watchlist"];
const same = (a: { media: string; tmdb_id: number }, b: { media: string; tmdb_id: number }) =>
  a.media === b.media && a.tmdb_id === b.tmdb_id;

/**
 * Liste « À regarder plus tard » : seule source de vérité pour tous les signets
 * (fiches, affiches, recherche), qui restent ainsi d'accord entre eux.
 */
export function useWatchlist() {
  return useQuery({ queryKey: KEY, queryFn: api.watchlist, staleTime: 60_000 });
}

/**
 * Peut-on poser un signet sur ce titre ? Un film : toujours (on peut vouloir le revoir).
 * Une série : sauf si elle est « En cours » (même règle que l'onglet) — la mettre de
 * côté n'aurait pas de sens pendant qu'on la regarde.
 */
export function useCanBookmark() {
  const series = useQuery({ queryKey: ["series"], queryFn: api.series, staleTime: 60_000 }).data;
  const enCoursIds = useMemo(() => {
    const { recent, stale } = enCours(series ?? []);
    return new Set([...recent, ...stale].map((s) => s.tmdb_id));
  }, [series]);
  return (t: { media: string; tmdb_id: number }) => t.media === "movie" || !enCoursIds.has(t.tmdb_id);
}

/** Le titre est-il dans la liste ? */
export function useInWatchlist() {
  const list = useWatchlist().data;
  return (t: { media: string; tmdb_id: number }) => !!list?.some((x) => same(x, t));
}

/**
 * Ajoute ou retire un titre. La liste est modifiée à l'avance (le signet change tout
 * de suite, le profil aussi) ; en cas d'échec elle revient en arrière avec un message.
 */
export function useWatchlistToggle() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ target, inList }: { target: WatchlistTarget; inList: boolean }) =>
      inList ? api.removeFromWatchlist(target.media, target.tmdb_id)
        : api.addToWatchlist(target.media, target.tmdb_id),
    onMutate: async ({ target, inList }) => {
      await qc.cancelQueries({ queryKey: KEY });
      const avant = qc.getQueryData<WatchlistItem[]>(KEY);
      qc.setQueryData<WatchlistItem[]>(KEY, (l = []) => inList
        ? l.filter((x) => !same(x, target))
        : [{ ...target, year: target.year ? Number(target.year) || null : null, added_at: new Date().toISOString() },
           ...l.filter((x) => !same(x, target))]);
      return { avant };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(KEY, ctx?.avant);
      signalerEchec(e, "Échec — liste « À regarder plus tard » non modifiée");
    },
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
