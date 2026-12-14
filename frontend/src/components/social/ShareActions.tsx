import { useState } from "react";
import { api } from "../../api/client";
import { useSocialAction } from "../../hooks/social";
import type { ShareGroup } from "../../api/types";
import { IconCatchUp, IconCheck, IconLeave, IconPause, IconPlay, IconX } from "../ui/action-icons";
import ConfirmModal from "../ui/ConfirmModal";
import { IconAction } from "../ui/HeaderActions";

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
  const accept = useSocialAction(({ align, current }: { align: boolean; current?: boolean }) =>
    api.acceptShare(g.id, align, current), "Échec — invitation non acceptée");
  const align = useSocialAction((current: boolean) => api.alignShare(g.id, current),
    "Échec — mise au niveau non enregistrée");
  const pause = useSocialAction((p: boolean) => api.pauseShare(g.id, p), "Échec — groupe non modifié");
  const leave = useSocialAction(() => api.endShare(g.id), "Échec — groupe non modifié");
  const close = () => setAsk(null);
  const n = g.ahead;
  const autres = memberNames(g);
  // Un membre revoit la série : il a tout vu une fois, on propose aussi de ne rattraper
  // que son visionnage en cours (np), sans marquer toute la série.
  const np = g.ahead_pass;
  const revoient = activeMembers(g).filter((m) => m.rewatching).map((m) => m.username);
  const qui = revoient.join(", ");
  const verbe = (un: string, plusieurs: string) => (revoient.length > 1 ? plusieurs : un);
  const enCours = np !== null && np > 0 && np < n;
  const revisionnage = np === null ? null : np === 0
    ? ` ${qui} ${verbe("revoit", "revoient")} la série et n'${verbe("a", "ont")} encore rien revu dans ce visionnage.`
    : ` ${qui} ${verbe("revoit", "revoient")} la série : ${np} de ces épisodes ${np > 1 ? "sont" : "est"} vu${pluriel(np)} dans le visionnage en cours.`;

  if (g.status === "pending") {
    return (
      <div className="round-actions">
        <IconAction compact icon={<IconCheck size={18} />} label="Rejoindre" tone="primary" disabled={accept.isPending}
          onClick={() => (n > 0 ? setAsk("join") : accept.mutate({ align: false }))} />
        <IconAction compact icon={<IconX />} label="Refuser" onClick={() => leave.mutate(undefined)} />
        {ask === "join" && (
          <ConfirmModal title="Partir du même point ?" onClose={close}
            action={enCours ? `Visionnage en cours (${np})` : "Me mettre au niveau"}
            onConfirm={() => accept.mutate({ align: true, current: enCours })}
            alt={enCours ? { label: `Tout marquer (${n})`, onClick: () => accept.mutate({ align: true }) } : undefined}
            secondary={{ label: "Rejoindre seulement", onClick: () => accept.mutate({ align: false }) }}>
            Le groupe a vu {n} épisode{pluriel(n)} que tu n'as pas vu{pluriel(n)}.{revisionnage} Veux-tu{" "}
            {enCours ? "rattraper" : n > 1 ? "les marquer comme vus" : "le marquer comme vu"} pour démarrer au même endroit ?
          </ConfirmModal>
        )}
      </div>
    );
  }

  return (
    <div className="round-actions">
      {n > 0 && (
        <IconAction compact icon={<IconCatchUp />} label="Rattraper" badge={np ?? n} disabled={align.isPending}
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
        <ConfirmModal title="Rattraper le groupe ?" onClose={close}
          action={enCours ? `Visionnage en cours (${np})` : `Marquer ${n} épisode${pluriel(n)}`}
          onConfirm={() => align.mutate(enCours)}
          alt={enCours ? { label: `Tout marquer (${n})`, onClick: () => align.mutate(false) } : undefined}>
          {n} épisode{pluriel(n)} vu{pluriel(n)} par les autres membres et pas par toi.{revisionnage}{" "}
          Rien n'est ajouté chez eux.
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
