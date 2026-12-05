import { useState, type ReactNode } from "react";
import { api } from "../api";
import { useSocialAction } from "../social";
import type { ShareGroup } from "../types";
import { IconCatchUp, IconCheck, IconLeave, IconPause, IconResume, IconX } from "./action-icons";
import Modal from "./Modal";

const pluriel = (n: number) => (n > 1 ? "s" : "");

/** Pseudos des autres membres du groupe (invités en attente exclus). */
export function memberNames(g: ShareGroup): string {
  return g.members.filter((m) => m.status === "accepted").map((m) => m.username).join(", ");
}

/** Pastille ronde à l'initiale du pseudo ; teinte stable par personne, pour les distinguer. */
export function Avatar({ name, small = false }: { name: string; small?: boolean }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className={`avatar${small ? " small" : ""}`} aria-hidden="true"
      style={{ background: `linear-gradient(160deg, hsl(${h} 62% 52%), hsl(${h} 62% 38%))` }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Petite action ronde à icône, libellé court dessous (lisible aussi au doigt, sans survol). */
export function RoundAction({ icon, label, title, onClick, tone, disabled, badge }: {
  icon: ReactNode; label: string; title?: string; onClick: () => void;
  tone?: "primary" | "danger"; disabled?: boolean; badge?: number;
}) {
  return (
    <button type="button" className={`round-action${tone ? ` ${tone}` : ""}`} onClick={onClick}
      disabled={disabled} title={title ?? label} aria-label={title ?? label}>
      <span className="round-circle">
        {icon}
        {badge ? <span className="round-badge">{badge}</span> : null}
      </span>
      <span className="round-label">{label}</span>
    </button>
  );
}

/** Fenêtre de confirmation : question, explication, et le bouton qui agit. */
function Confirm({ title, children, action, tone = "primary", onConfirm, onClose, extra }: {
  title: string; children: ReactNode; action: string; tone?: "primary" | "danger";
  onConfirm: () => void; onClose: () => void; extra?: ReactNode;
}) {
  return (
    <Modal onClose={onClose}>
      <h3 className="modal-title">{title}</h3>
      <p className="muted">{children}</p>
      <div className="modal-actions">
        {extra ?? <button className="btn" onClick={onClose}>Annuler</button>}
        <button className={`btn ${tone}`} onClick={() => { onConfirm(); onClose(); }}>{action}</button>
      </div>
    </Modal>
  );
}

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

  if (g.status === "pending") {
    return (
      <div className="round-actions">
        <RoundAction icon={<IconCheck size={18} />} label="Rejoindre" tone="primary" disabled={accept.isPending}
          onClick={() => (n > 0 ? setAsk("join") : accept.mutate(false))} />
        <RoundAction icon={<IconX />} label="Refuser" onClick={() => leave.mutate(undefined)} />
        {ask === "join" && (
          <Confirm title="Partir du même point ?" action="Me mettre au niveau" onClose={close}
            onConfirm={() => accept.mutate(true)}
            extra={<button className="btn" onClick={() => { accept.mutate(false); close(); }}>Rejoindre seulement</button>}>
            Le groupe a vu {n} épisode{pluriel(n)} que tu n'as pas vu{pluriel(n)}. Veux-tu{" "}
            {n > 1 ? "les" : "le"} marquer comme vu{pluriel(n)} pour démarrer au même endroit ?
          </Confirm>
        )}
      </div>
    );
  }

  return (
    <div className="round-actions">
      {n > 0 && (
        <RoundAction icon={<IconCatchUp />} label="Rattraper" badge={n} disabled={align.isPending}
          title={`Rattraper le groupe : ${n} épisode${pluriel(n)} vu${pluriel(n)} par les autres`}
          onClick={() => setAsk("align")} />
      )}
      <RoundAction icon={g.paused ? <IconResume /> : <IconPause />} label={g.paused ? "Reprendre" : "Pause"}
        disabled={pause.isPending} onClick={() => pause.mutate(!g.paused)}
        title={g.paused ? "Reprendre : recevoir et envoyer de nouveau les épisodes cochés"
          : "Pause : avancer seul, sans rien envoyer ni recevoir"} />
      <RoundAction icon={<IconLeave />} label="Quitter" tone="danger" onClick={() => setAsk("leave")}
        title="Quitter le groupe" />
      {ask === "align" && (
        <Confirm title="Rattraper le groupe ?" action={`Marquer ${n} épisode${pluriel(n)}`} onClose={close}
          onConfirm={() => align.mutate(undefined)}>
          {n} épisode{pluriel(n)} vu{pluriel(n)} par les autres membres et pas par toi
          {n > 1 ? " seront marqués" : " sera marqué"} comme vu{pluriel(n)}. Rien n'est ajouté chez eux.
        </Confirm>
      )}
      {ask === "leave" && (
        <Confirm title="Quitter le groupe ?" action="Quitter" tone="danger" onClose={close}
          onConfirm={() => leave.mutate(undefined)}>
          Tes épisodes cochés restent les tiens, mais plus rien ne sera synchronisé.
          {memberNames(g) ? ` ${memberNames(g)} continuer${g.members.filter((m) => m.status === "accepted").length > 1 ? "ont" : "a"} sans toi.` : ""}
        </Confirm>
      )}
    </div>
  );
}
