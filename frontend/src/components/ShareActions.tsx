import { useState } from "react";
import { api } from "../api";
import { useSocialAction } from "../social";
import type { ShareGroup } from "../types";
import { IconCatchUp, IconCheck, IconLeave, IconPause, IconPlay, IconX } from "./action-icons";
import ConfirmModal from "./ConfirmModal";
import { IconAction } from "./HeaderActions";

const pluriel = (n: number) => (n > 1 ? "s" : "");

/** Autres membres actifs du groupe (invités en attente exclus). */
export const activeMembers = (g: ShareGroup) => g.members.filter((m) => m.status === "accepted");

/** Leurs pseudos, séparés par des virgules. */
export const memberNames = (g: ShareGroup) => activeMembers(g).map((m) => m.username).join(", ");

/**
 * Mes actions dans un groupe de visionnage (page Amis et fenêtre « Watch together ») :
 * invitation reçue → rejoindre (en proposant de se mettre au niveau) ou refuser ;
 * membre → rattraper le groupe, pause / reprise, quitter.
 */
export default function ShareActions({ g }: { g: ShareGroup }) {
  const [ask, setAsk] = useState<null | "join" | "align" | "leave">(null);
  const accept = useSocialAction((align: boolean) => api.acceptShare(g.id, align), "Échec — invitation non acceptée");
  const align = useSocialAction(() => api.alignShare(g.id), "Échec — mise au niveau non enregistrée");
  const pause = useSocialAction((p: boolean) => api.pauseShare(g.id, p), "Échec — groupe non modifié");
  const leave = useSocialAction(() => api.endShare(g.id), "Échec — groupe non modifié");
  const close = () => setAsk(null);
  const n = g.ahead;
  const autres = memberNames(g);

  if (g.status === "pending") {
    return (
      <div className="round-actions">
        <IconAction compact icon={<IconCheck size={18} />} label="Rejoindre" tone="primary" disabled={accept.isPending}
          onClick={() => (n > 0 ? setAsk("join") : accept.mutate(false))} />
        <IconAction compact icon={<IconX />} label="Refuser" onClick={() => leave.mutate(undefined)} />
        {ask === "join" && (
          <ConfirmModal title="Partir du même point ?" action="Me mettre au niveau" onClose={close}
            onConfirm={() => accept.mutate(true)}
            secondary={{ label: "Rejoindre seulement", onClick: () => accept.mutate(false) }}>
            Le groupe a vu {n} épisode{pluriel(n)} que tu n'as pas vu{pluriel(n)}. Veux-tu{" "}
            {n > 1 ? "les" : "le"} marquer comme vu{pluriel(n)} pour démarrer au même endroit ?
          </ConfirmModal>
        )}
      </div>
    );
  }

  return (
    <div className="round-actions">
      {n > 0 && (
        <IconAction compact icon={<IconCatchUp />} label="Rattraper" badge={n} disabled={align.isPending}
          title={`Rattraper le groupe : ${n} épisode${pluriel(n)} vu${pluriel(n)} par les autres`}
          onClick={() => setAsk("align")} />
      )}
      <IconAction compact icon={g.paused ? <IconPlay size={18} /> : <IconPause />} label={g.paused ? "Reprendre" : "Pause"}
        disabled={pause.isPending} onClick={() => pause.mutate(!g.paused)}
        title={g.paused ? "Reprendre : recevoir et envoyer de nouveau les épisodes cochés"
          : "Pause : avancer seul, sans rien envoyer ni recevoir"} />
      <IconAction compact icon={<IconLeave />} label="Quitter" tone="danger" onClick={() => setAsk("leave")}
        title="Quitter le groupe" />
      {ask === "align" && (
        <ConfirmModal title="Rattraper le groupe ?" action={`Marquer ${n} épisode${pluriel(n)}`} onClose={close}
          onConfirm={() => align.mutate(undefined)}>
          {n} épisode{pluriel(n)} vu{pluriel(n)} par les autres membres et pas par toi
          {n > 1 ? " seront marqués" : " sera marqué"} comme vu{pluriel(n)}. Rien n'est ajouté chez eux.
        </ConfirmModal>
      )}
      {ask === "leave" && (
        <ConfirmModal title="Quitter le groupe ?" action="Quitter" tone="danger" onClose={close}
          onConfirm={() => leave.mutate(undefined)}>
          Tes épisodes cochés restent les tiens, mais plus rien ne sera synchronisé.
          {autres && ` ${autres} continuer${activeMembers(g).length > 1 ? "ont" : "a"} sans toi.`}
        </ConfirmModal>
      )}
    </div>
  );
}
