import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { refreshAfterWatch } from "../refresh";
import { signalerEchec } from "../toast";
import ConfirmModal from "./ConfirmModal";

/** Explication de « Revoir toute la série » (en-tête de la série et affiches). */
export function RewatchSeriesText({ title, passes }: { title: string; passes: number }) {
  return (
    <>Un visionnage de plus sera ajouté à chaque épisode déjà sorti de {title} (hors
      spéciaux) : la série sera vue {passes + 1} fois. Pour un revisionnage en cours, coche
      plutôt les épisodes au fur et à mesure.</>
  );
}

/**
 * Compteur de visionnages cliquable d'une série vue en entier, sur ses affiches
 * (Vus, « Tes plus revus ») : même bouton rond que pour les films ; un clic propose
 * de revoir toute la série.
 */
export default function SeriesWatch({ uuid, title, passes }: { uuid: string; title: string; passes: number }) {
  const qc = useQueryClient();
  const [ask, setAsk] = useState(false);
  // Valeur affichée en attendant la relecture ; oubliée dès que le serveur répond.
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => setShown(null), [passes]);

  const rewatch = useMutation({
    // `passes` : ce que l'écran affichait (le serveur ne fait rien s'il n'est plus à jour)
    mutationFn: () => api.rewatchSeries(uuid, passes),
    onMutate: () => setShown(passes + 1),
    onError: (e) => {
      setShown(null);
      signalerEchec(e, "Échec — série non mise à jour");
    },
    onSettled: () => refreshAfterWatch(qc),
  });
  const n = shown ?? passes;

  return (
    <>
      <button
        type="button" className="watch-btn on" disabled={rewatch.isPending}
        onClick={() => setAsk(true)}
        aria-label={`Vue ${n} fois — revoir toute la série`} title={`Vue ${n} fois — revoir toute la série`}
      >
        {n}
      </button>
      {ask && (
        <ConfirmModal title="Revoir toute la série ?" action="Revoir la série"
          onConfirm={() => rewatch.mutate()} onClose={() => setAsk(false)}>
          <RewatchSeriesText title={title} passes={passes} />
        </ConfirmModal>
      )}
    </>
  );
}
