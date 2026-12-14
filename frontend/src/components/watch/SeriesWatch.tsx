import { useState } from "react";
import { api } from "../../api/client";
import { useCounterWatch } from "../../hooks/watch";
import ConfirmModal from "../ui/ConfirmModal";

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
  const [ask, setAsk] = useState(false);
  const { shown: n, mutation: rewatch } = useCounterWatch({
    count: passes,
    // `passes` : ce que l'écran affichait (le serveur ne fait rien s'il n'est plus à jour)
    mutationFn: () => api.rewatchSeries(uuid, passes),
    next: (shown) => shown + 1,
    echec: "Échec — série non mise à jour",
  });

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
