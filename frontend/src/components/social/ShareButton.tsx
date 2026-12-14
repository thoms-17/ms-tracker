import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { useMe } from "../../api/queries";
import { useSocial, useSocialAction } from "../../hooks/social";
import type { ShareGroup } from "../../api/types";
import { IconAction } from "../ui/HeaderActions";
import { IconUserPlus, IconUsers, IconX } from "../ui/action-icons";
import Modal from "../ui/Modal";
import Avatar from "../ui/Avatar";
import ShareActions, { activeMembers, memberNames } from "./ShareActions";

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

function ShareModal({ tmdbId, groups, onClose }: { tmdbId: number; groups: ShareGroup[]; onClose: () => void }) {
  const social = useSocial();
  const me = useMe();
  const invite = useSocialAction((friendId: number) => api.inviteToShare(tmdbId, friendId),
    "Échec — invitation non envoyée");
  const cancel = useSocialAction(({ g, user }: { g: number; user: number }) => api.cancelInvite(g, user),
    "Échec — invitation non annulée");

  const mine = groups.find((g) => g.status === "accepted");
  const invites = groups.filter((g) => g.status === "pending");
  const inGroup = new Set(mine?.members.map((m) => m.user_id));
  const friends = social.data?.friends ?? [];
  const toInvite = friends.filter((f) => !inGroup.has(f.user_id));
  const moi = me.data?.username ?? "Moi";

  return (
    <Modal onClose={onClose}>
      <div className="share-head">
        <h3 className="modal-title">Watch together</h3>
        <button className="share-close" onClick={onClose} aria-label="Fermer"><IconX /></button>
      </div>
      <p className="muted share-hint">
        Ce qu'un membre coche est coché chez tous les autres. Décocher reste personnel.
      </p>

      {invites.map((g) => (
        <div className="share-invite" key={g.id}>
          <Avatar name={g.invited_by ?? "?"} />
          <span className="share-who">
            <strong>{g.invited_by}</strong> t'invite
            {memberNames(g) && <span className="muted">avec {memberNames(g)}</span>}
          </span>
          <ShareActions g={g} />
        </div>
      ))}

      {mine && (
        <>
          <h4 className="share-section">Le groupe · {activeMembers(mine).length + 1}</h4>
          <div className="share-me">
            <Avatar name={moi} />
            <span className="share-who">
              Toi{mine.paused && <span className="chip paused">en pause</span>}
            </span>
            <ShareActions g={mine} />
          </div>
          {mine.members.map((m) => (
            <div className="share-member" key={m.user_id}>
              <Avatar name={m.username} small />
              <span className="share-who">
                {m.username}
                {m.status === "pending" && <span className="chip pending">invité</span>}
                {m.status === "accepted" && m.paused && <span className="chip paused">en pause</span>}
              </span>
              {m.status === "pending" && m.invited_by_me && (
                <IconAction compact icon={<IconX />} label="Annuler" disabled={cancel.isPending}
                  title={`Annuler l'invitation de ${m.username}`}
                  onClick={() => cancel.mutate({ g: mine.id, user: m.user_id })} />
              )}
            </div>
          ))}
        </>
      )}

      <h4 className="share-section">{mine ? "Inviter d'autres amis" : "Inviter des amis"}</h4>
      {friends.length === 0 ? (
        <p className="muted share-empty">
          Tu n'as pas encore d'ami. <Link to="/amis" onClick={onClose}>Ajouter un ami</Link>
        </p>
      ) : toInvite.length === 0 ? (
        <p className="muted share-empty">Tous tes amis font déjà partie du groupe.</p>
      ) : (
        <div className="share-scroll">
          {toInvite.map((f) => (
            <div className="share-member" key={f.user_id}>
              <Avatar name={f.username} small />
              <span className="share-who">{f.username}</span>
              <IconAction compact icon={<IconUserPlus />} label="Inviter" tone="primary" disabled={invite.isPending}
                title={`Inviter ${f.username}`} onClick={() => invite.mutate(f.user_id)} />
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
