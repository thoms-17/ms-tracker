import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { refreshAfterWatch } from "../refresh";
import { signalerEchec } from "../toast";
import WatchControl from "./WatchControl";

type Op = "add" | "removeOne" | "removeAll";

/**
 * Compteur de visionnages cliquable d'un film, sur n'importe quelle affiche (Vus,
 * « Tes plus revus », saga…) : même bouton rond et même menu que partout
 * (Revu / Enlever un visionnage / Marquer comme non vu).
 *
 * Le chiffre change aussitôt ; l'appli est ensuite relue (listes, fiches, stats).
 * `uuid` : le film dans la bibliothèque (présent dès qu'il a été vu) ; `tmdbId` sert
 * à l'ajouter s'il n'y est pas encore.
 */
export default function MovieWatch({ uuid, tmdbId, count }: {
  uuid: string | null; tmdbId: number | null; count: number;
}) {
  const qc = useQueryClient();
  // Valeur affichée en attendant la relecture ; oubliée dès que le serveur répond.
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => setShown(null), [count]);

  const run = useMutation({
    mutationFn: (op: Op) => {
      if (op === "add") return uuid ? api.watchMovie(uuid) : api.watchMovieFromTmdb(tmdbId!);
      return op === "removeOne" ? api.removeMovieWatch(uuid!) : api.unwatchMovie(uuid!);
    },
    onMutate: (op) => {
      const n = shown ?? count;
      setShown(op === "add" ? n + 1 : op === "removeOne" ? Math.max(0, n - 1) : 0);
    },
    onError: (e) => {
      setShown(null);
      signalerEchec(e, "Échec — visionnage non enregistré");
    },
    onSettled: () => refreshAfterWatch(qc),
  });

  return (
    <WatchControl
      count={shown ?? count} kind="movie" disabled={run.isPending || (!uuid && tmdbId == null)}
      onComplete={() => run.mutate("add")}
      onRewatch={() => run.mutate("add")}
      onRemoveOne={() => run.mutate("removeOne")}
      onRemoveAll={() => run.mutate("removeAll")}
    />
  );
}

/**
 * Compteur d'un film à partir de son id TMDB : visionnages et uuid sont lus dans la
 * liste des films vus (une seule source, relue après chaque visionnage). Non vu : « + »
 * pour le cocher sans ouvrir sa fiche. `fallback` : ce que l'écran sait déjà (film
 * sans id TMDB, ou liste pas encore chargée).
 */
export function MovieCounter({ tmdbId, fallback }: {
  tmdbId: number | null; fallback?: { uuid?: string | null; views?: number };
}) {
  const movies = useQuery({ queryKey: ["movies"], queryFn: api.movies, staleTime: 60_000 }).data;
  const seen = tmdbId != null ? movies?.find((m) => m.tmdb_id === tmdbId) : undefined;
  const count = seen?.watched_count ?? (movies && tmdbId != null ? 0 : fallback?.views ?? 0);
  return <MovieWatch uuid={seen?.uuid ?? fallback?.uuid ?? null} tmdbId={tmdbId} count={count} />;
}
