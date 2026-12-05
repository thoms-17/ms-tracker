import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { api, type UnwatchResult } from "../api";
import { signalerEchec } from "../toast";
import type { SeriesDetail } from "../types";
import { IconMinus, IconRepeat } from "./action-icons";
import HeaderActions, { IconAction, UnwatchAction } from "./HeaderActions";
import MarkAllButton from "./MarkAllButton";
import Modal from "./Modal";

type Result = UnwatchResult | { added: number; untracked: boolean };

/**
 * En-tête d'une série suivie : les actions sur toute la série (tout vu, revoir,
 * enlever un visionnage, tout marquer comme non vu), suivies de `children` (partage,
 * bande-annonce). La progression est déjà dite par la barre : pas de bouton d'état.
 * `onDone` reçoit la réponse (une série sortie du suivi y est signalée).
 * Les actions portent sur les épisodes déjà sortis, hors spéciaux.
 */
export default function SeriesWatchActions({ s, onDone, onAllWatched, children }: {
  s: SeriesDetail;
  onDone: (res: Result) => Promise<void> | void;
  /** « Tout vu » a coché des épisodes (déclenche les confettis) */
  onAllWatched?: () => void;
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

  return (
    <HeaderActions>
      {s.passes === 0 && <MarkAllButton title={s.title} pending={busy}
        onConfirm={() => action.mutate(api.markSeriesAll, {
          onSuccess: (res) => { if ("added" in res && res.added > 0) onAllWatched?.(); },
        })} />}
      {s.passes > 0 && (
        <ConfirmAction icon={<IconRepeat />} label="Revoir" title="Revoir toute la série"
          disabled={busy} onConfirm={run((uuid) => api.rewatchSeries(uuid, s.passes))}
          question="Revoir toute la série ?" action="Revoir la série"
          text={<>Un visionnage de plus sera ajouté à chaque épisode déjà sorti de {s.title} (hors
            spéciaux) : la série sera vue {s.passes + 1} fois. Pour un revisionnage en cours, coche
            plutôt les épisodes au fur et à mesure.</>} />
      )}
      {s.passes > 1 && (
        <ConfirmAction icon={<IconMinus />} label="Enlever 1" title="Enlever un visionnage de toute la série"
          disabled={busy} onConfirm={run(api.removeSeriesWatch)}
          question="Enlever un visionnage ?" action="Enlever un visionnage"
          text={<>Le dernier visionnage de {s.title} sera retiré de chaque épisode qui en compte
            le plus (hors spéciaux) : la série sera vue {s.passes - 1} fois.</>} />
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

/** Action sur toute la série (Revoir, Enlever 1), confirmée dans une fenêtre. */
function ConfirmAction({ icon, label, title, disabled, question, text, action, onConfirm }: {
  icon: ReactNode; label: string; title: string; disabled: boolean;
  question: string; text: ReactNode; action: string; onConfirm: () => void;
}) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <IconAction icon={icon} label={label} disabled={disabled} onClick={() => setAsk(true)} title={title} />
      {ask && (
        <Modal onClose={() => setAsk(false)}>
          <h3 className="modal-title">{question}</h3>
          <p className="muted">{text}</p>
          <div className="modal-actions">
            <button className="btn" onClick={() => setAsk(false)}>Annuler</button>
            <button className="btn primary" onClick={() => { onConfirm(); setAsk(false); }}>{action}</button>
          </div>
        </Modal>
      )}
    </>
  );
}
