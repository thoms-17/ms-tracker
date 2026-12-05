import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useSocial, useSocialAction } from "../social";
import type { ShareGroup } from "../types";
import { IconAction } from "./HeaderActions";
import { IconUsers } from "./action-icons";
import Modal from "./Modal";
import ShareActions, { memberNames } from "./ShareActions";

/**
 * « Watch together » sur la page d'une série : le groupe avec qui on la regarde, et
 * une fenêtre pour inviter des amis, gérer sa place dans le groupe ou répondre à une
 * invitation.
 */
export default function ShareButton({ tmdbId }: { tmdbId: number }) {
  const [open, setOpen] = useState(false);
  const groups = useQuery({ queryKey: ["shares", tmdbId], queryFn: () => api.seriesShares(tmdbId) });
  const mine = groups.data?.find((g) => g.status === "accepted");
  const avec = mine ? memberNames(mine) : "";
  return (
    <>
      <IconAction icon={<IconUsers />} onClick={() => setOpen(true)}
        label={avec ? (mine!.paused ? "En pause" : `Avec ${avec}`) : "Watch together"}
        title={avec ? `Regardée avec ${avec}${mine!.paused ? " (en pause)" : ""}` : "Regarder avec des amis"}
        badge={avec ? (mine!.paused ? "off" : "on") : undefined} />
      {open && <ShareModal tmdbId={tmdbId} groups={groups.data ?? []} onClose={() => setOpen(false)} />}
    </>
  );
}

const initiale = (nom: string) => nom.slice(0, 1).toUpperCase();

function ShareModal({ tmdbId, groups, onClose }: { tmdbId: number; groups: ShareGroup[]; onClose: () => void }) {
  const social = useSocial();
  const invite = useSocialAction((friendId: number) => api.inviteToShare(tmdbId, friendId),
    "Échec — invitation non envoyée");
  const cancel = useSocialAction(({ g, user }: { g: number; user: number }) => api.cancelInvite(g, user),
    "Échec — invitation non annulée");

  const mine = groups.find((g) => g.status === "accepted");
  const invites = groups.filter((g) => g.status === "pending");
  const inGroup = new Set(mine?.members.map((m) => m.user_id));
  const toInvite = (social.data?.friends ?? []).filter((f) => !inGroup.has(f.user_id));

  return (
    <Modal onClose={onClose}>
      <h3 className="modal-title">Watch together</h3>
      <p className="muted">
        Chaque épisode coché par un membre du groupe est aussi coché chez les autres, sauf s'ils
        l'ont déjà vu dans leur passage en cours. Décocher reste personnel. « Pause » : tu avances seul.
      </p>

      {invites.map((g) => (
        <div className="share-list" key={g.id}>
          <div className="friend-row">
            <span className="avatar">{initiale(g.invited_by ?? "?")}</span>
            <span className="friend-name">
              <strong>{g.invited_by}</strong> t'invite
              {memberNames(g) && <span className="muted"> · avec {memberNames(g)}</span>}
            </span>
            <span className="friend-actions"><ShareActions g={g} /></span>
          </div>
        </div>
      ))}

      {mine && (
        <>
          <h4 className="share-section">Le groupe</h4>
          <div className="share-list">
            {mine.members.map((m) => (
              <div className="friend-row" key={m.user_id}>
                <span className="avatar">{initiale(m.username)}</span>
                <span className="friend-name">
                  {m.username}
                  {m.status === "pending" && <span className="muted"> · invité</span>}
                  {m.status === "accepted" && m.paused && <span className="muted"> · en pause</span>}
                </span>
                <span className="friend-actions">
                  {m.status === "pending" && m.invited_by_me && (
                    <button className="btn" disabled={cancel.isPending}
                      onClick={() => cancel.mutate({ g: mine.id, user: m.user_id })}>Annuler</button>
                  )}
                </span>
              </div>
            ))}
          </div>
          <div className="share-mine">
            <span className="muted">{mine.paused ? "Tu es en pause" : "Toi"}</span>
            <span className="friend-actions"><ShareActions g={mine} /></span>
          </div>
        </>
      )}

      <h4 className="share-section">{mine ? "Inviter d'autres amis" : "Inviter des amis"}</h4>
      {(social.data?.friends.length ?? 0) === 0 ? (
        <p className="muted">
          Tu n'as pas encore d'ami. <Link to="/amis" onClick={onClose}>Ajouter un ami</Link>
        </p>
      ) : toInvite.length === 0 ? (
        <p className="muted">Tous tes amis font déjà partie du groupe.</p>
      ) : (
        <div className="share-list">
          {toInvite.map((f) => (
            <div className="friend-row" key={f.user_id}>
              <span className="avatar">{initiale(f.username)}</span>
              <span className="friend-name">{f.username}</span>
              <span className="friend-actions">
                <button className="btn primary" disabled={invite.isPending}
                  onClick={() => invite.mutate(f.user_id)}>Inviter</button>
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="modal-actions">
        <button className="btn" onClick={onClose}>Fermer</button>
      </div>
    </Modal>
  );
}
