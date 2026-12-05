import { useState } from "react";
import { api } from "../api";
import { useSocialAction } from "../social";
import type { ShareGroup } from "../types";
import Modal from "./Modal";

const pluriel = (n: number) => (n > 1 ? "s" : "");

/** Pseudos des autres membres du groupe (invités en attente exclus). */
export function memberNames(g: ShareGroup): string {
  return g.members.filter((m) => m.status === "accepted").map((m) => m.username).join(", ");
}

/**
 * Mes boutons dans un groupe de visionnage, partagés par la page Amis et la fenêtre
 * « Watch together » : rejoindre (en proposant de se mettre au niveau) ou refuser une
 * invitation ; sinon rattraper le groupe, me mettre en pause / reprendre, quitter.
 */
export default function ShareActions({ g }: { g: ShareGroup }) {
  const [askAlign, setAskAlign] = useState(false);
  const accept = useSocialAction((align: boolean) => api.acceptShare(g.id, align), "Échec — invitation non acceptée");
  const align = useSocialAction(() => api.alignShare(g.id), "Échec — mise au niveau non enregistrée");
  const pause = useSocialAction((p: boolean) => api.pauseShare(g.id, p), "Échec — groupe non modifié");
  const leave = useSocialAction(() => api.endShare(g.id), "Échec — groupe non modifié");

  if (g.status === "pending") {
    return (
      <>
        <button className="btn primary" disabled={accept.isPending}
          onClick={() => (g.ahead > 0 ? setAskAlign(true) : accept.mutate(false))}>Rejoindre</button>
        <button className="btn" onClick={() => leave.mutate(undefined)}>Refuser</button>
        {askAlign && (
          <Modal onClose={() => setAskAlign(false)}>
            <h3 className="modal-title">Partir du même point ?</h3>
            <p className="muted">
              Le groupe a vu {g.ahead} épisode{pluriel(g.ahead)} que tu n'as pas vu{pluriel(g.ahead)}.
              {" "}Veux-tu {g.ahead > 1 ? "les" : "le"} marquer comme vu{pluriel(g.ahead)} pour démarrer au même endroit ?
            </p>
            <div className="modal-actions">
              <button className="btn" onClick={() => { accept.mutate(false); setAskAlign(false); }}>
                Rejoindre seulement
              </button>
              <button className="btn primary" onClick={() => { accept.mutate(true); setAskAlign(false); }}>
                Me mettre au niveau
              </button>
            </div>
          </Modal>
        )}
      </>
    );
  }

  return (
    <>
      {g.ahead > 0 && (
        <button className="btn" disabled={align.isPending}
          title={`Marquer comme vus les ${g.ahead} épisodes vus par le groupe et pas par toi`}
          onClick={() => window.confirm(
            `Marquer comme vu${pluriel(g.ahead)} ${g.ahead} épisode${pluriel(g.ahead)} vu${pluriel(g.ahead)} par le groupe ?`,
          ) && align.mutate(undefined)}>
          Rattraper ({g.ahead})
        </button>
      )}
      <button className="btn" disabled={pause.isPending} onClick={() => pause.mutate(!g.paused)}
        title={g.paused ? "Recevoir et envoyer de nouveau les épisodes cochés" : "Avancer seul : tu n'envoies ni ne reçois rien"}>
        {g.paused ? "Reprendre" : "Pause"}
      </button>
      <button className="btn" onClick={() => window.confirm("Quitter le groupe ? Les autres continueront ensemble.")
        && leave.mutate(undefined)}>
        Quitter
      </button>
    </>
  );
}
