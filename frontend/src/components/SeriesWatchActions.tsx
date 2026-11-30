import type { ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, type UnwatchResult } from "../api";
import { signalerEchec } from "../toast";
import type { SeriesDetail } from "../types";
import { IconMinus, IconRepeat } from "./action-icons";
import HeaderActions, { IconAction, MainAction, UnwatchAction } from "./HeaderActions";

type Result = UnwatchResult | { added: number; untracked: boolean };

/**
 * En-tête d'une série suivie : l'état « Série vue N fois » (ou « Tout marquer comme
 * vu »), puis directement les actions sur toute la série (revoir, enlever un
 * visionnage, tout marquer comme non vu), suivies de `children` (partage,
 * bande-annonce). `onDone` reçoit la réponse (une série sortie du suivi y est signalée).
 * Les actions portent sur les épisodes déjà sortis, hors spéciaux.
 */
export default function SeriesWatchActions({ s, onDone, children }: {
  s: SeriesDetail;
  onDone: (res: Result) => Promise<void> | void;
  children?: ReactNode;
}) {
  const action = useMutation({
    mutationFn: (fn: (uuid: string) => Promise<Result>) => fn(s.uuid),
    onSuccess: (res) => {
      if ("added" in res && res.added === 0) signalerEchec(null, "Tous les épisodes déjà sortis sont vus");
      return onDone(res);
    },
    onError: (e) => signalerEchec(e, "Échec — série non mise à jour"),
  });
  const run = (fn: (uuid: string) => Promise<Result>) => () => action.mutate(fn);
  const busy = action.isPending;

  const main = s.passes > 0 ? (
    <MainAction done label={s.passes > 1 ? `Série vue ${s.passes} fois` : "Série vue"} />
  ) : (
    <MainAction done={false} label="Tout marquer comme vu" confirm="Confirmer : tout marquer"
      disabled={busy} onClick={run(api.markSeriesAll)}
      title="Coche tous les épisodes déjà sortis (hors spéciaux)" />
  );

  return (
    <HeaderActions main={main}>
      {s.passes > 0 && (
        <IconAction icon={<IconRepeat />} label="Revoir" confirm="Confirmer" disabled={busy}
          onClick={run(api.rewatchSeries)} title="Revoir toute la série : +1 sur chaque épisode sorti" />
      )}
      {s.passes > 1 && (
        <IconAction icon={<IconMinus />} label="Enlever 1" disabled={busy}
          onClick={run(api.removeSeriesWatch)} title="Enlever un visionnage de toute la série" />
      )}
      {s.n_watched > 0 && (
        <UnwatchAction disabled={busy} onConfirm={run(api.unwatchSeries)}
          question="Tout marquer comme non vu ?"
          text={<>Tous tes visionnages de {s.title} seront effacés, spéciaux compris, et la série
            quittera ton suivi. Cette action ne se défait pas.</>} />
      )}
      {children}
    </HeaderActions>
  );
}
