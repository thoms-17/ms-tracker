import { useEffect, useState } from "react";
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { refreshAfterWatch } from "../api/refresh";
import { signalerEchec } from "./toast";

/**
 * Mutation de visionnage optimiste, partagée par épisodes, saisons, films et cartes.
 *
 * L'affichage bouge dès le clic, sans attendre le serveur : sans ça il attend deux
 * allers-retours (l'écriture, puis la relecture) — plusieurs secondes sur un réseau
 * mobile ou un serveur qui sort de veille. En cas d'échec, l'état précédent est
 * restauré et un message le signale. Dans tous les cas, les données sont ensuite
 * relues : c'est le serveur qui fait foi.
 *
 * La mutation reste « en cours » (`isPending`) jusqu'à la fin de cette relecture :
 * un bouton désactivé pendant ce temps ne peut pas rejouer une action périmée.
 */
export function useOptimisticWatch<TData, TRes = unknown, TVar = void>({
  mutationFn, queryKey, update, echec, onSuccess, onDone,
}: {
  /** `TVar` : ce que l'écran affichait au clic (ex. le compteur), passé à `mutate` —
   *  et non lu dans une fermeture, que la mise à jour optimiste aurait déjà modifiée. */
  mutationFn: (v: TVar) => Promise<TRes>;
  /** Donnée du cache modifiée à l'avance (clé exacte). */
  queryKey: QueryKey;
  /** État attendu après l'action, calculé à partir de l'état affiché. */
  update: (actuel: TData) => TData;
  /** Message affiché si l'action échoue. */
  echec: string;
  onSuccess?: () => void;
  /** Réconciliation après l'action (succès comme échec). Défaut : tout relire. */
  onDone?: (res: TRes | undefined) => Promise<void> | void;
}) {
  const qc = useQueryClient();
  return useMutation<TRes, unknown, TVar, { precedent?: TData }>({
    mutationFn,
    onMutate: async () => {
      // évite qu'une réponse en vol écrase notre écriture
      await qc.cancelQueries({ queryKey, exact: true });
      const precedent = qc.getQueryData<TData>(queryKey);
      if (precedent !== undefined) qc.setQueryData<TData>(queryKey, update(precedent));
      return { precedent };
    },
    onError: (err, _v, ctx) => {
      if (ctx?.precedent !== undefined) qc.setQueryData<TData>(queryKey, ctx.precedent);
      // L'affichage revient en arrière : sans message, l'annulation passerait inaperçue.
      signalerEchec(err, echec);
    },
    onSuccess,
    onSettled: (res) => (onDone ? onDone(res) : refreshAfterWatch(qc)),
  });
}

/**
 * Compteur de visionnages posé sur une affiche (film, série vue en entier), dont la
 * valeur vient de l'écran et non d'une seule donnée du cache : le chiffre bouge dès le
 * clic (`next`), revient en arrière avec un message en cas d'échec, puis l'appli est
 * relue et la valeur du serveur reprend la main.
 */
export function useCounterWatch<TVar = void>({ count, mutationFn, next, echec }: {
  count: number;
  mutationFn: (v: TVar) => Promise<unknown>;
  /** Valeur affichée après l'action, à partir de celle affichée au clic. */
  next: (shown: number, v: TVar) => number;
  echec: string;
}) {
  const qc = useQueryClient();
  // Valeur affichée en attendant la relecture ; oubliée dès que le serveur répond.
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => setPending(null), [count]);
  const shown = pending ?? count;
  const mutation = useMutation({
    mutationFn,
    onMutate: (v: TVar) => setPending(next(shown, v)),
    onError: (e) => {
      setPending(null);
      signalerEchec(e, echec);
    },
    onSettled: () => refreshAfterWatch(qc),
  });
  return { shown, mutation };
}
