import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { enCours } from "../utils/enCours";
import { signalerEchec } from "./toast";
import type { WatchlistItem } from "../api/types";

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
 * Est-elle « En cours » (même règle que l'onglet) ? Une série en cours n'a ni signet
 * (la mettre de côté pendant qu'on la regarde n'a pas de sens) ni compteur sur ses
 * affiches (sa progression y est déjà affichée).
 */
export function useIsEnCours() {
  const series = useQuery({ queryKey: ["series"], queryFn: api.series, staleTime: 60_000 }).data;
  const ids = useMemo(() => {
    const { recent, stale } = enCours(series ?? []);
    return new Set([...recent, ...stale].map((s) => s.tmdb_id));
  }, [series]);
  return (tmdbId: number | null | undefined) => tmdbId != null && ids.has(tmdbId);
}

/**
 * Signet d'un titre : est-il dans la liste, faut-il l'afficher, et de quoi l'y mettre
 * ou l'en retirer. Affiché pour un film toujours (on peut vouloir le revoir), pour une
 * série sauf « En cours » ; déjà dans la liste, toujours (pour pouvoir l'en retirer).
 */
export function useBookmark(target: WatchlistTarget) {
  const inList = !!useWatchlist().data?.some((x) => same(x, target));
  const enCoursNow = useIsEnCours()(target.tmdb_id);
  const toggle = useWatchlistToggle();
  return {
    inList,
    visible: inList || target.media === "movie" || !enCoursNow,
    toggle: () => toggle.mutate({ target, inList }),
  };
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
