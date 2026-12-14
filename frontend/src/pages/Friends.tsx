import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError, posterUrl } from "../api/client";
import BackLink from "../components/ui/BackLink";
import ConfirmModal from "../components/ui/ConfirmModal";
import Avatar from "../components/ui/Avatar";
import ShareActions, { memberNames } from "../components/social/ShareActions";
import Spinner from "../components/ui/Spinner";
import { useSocial, useSocialAction } from "../hooks/social";
import type { Person, ShareGroup } from "../api/types";

/**
 * Amis et visionnages partagés : ajouter un ami par son pseudo, répondre aux
 * demandes et aux invitations, arrêter un partage.
 */
export default function Friends() {
  const social = useSocial();
  const accept = useSocialAction(api.acceptFriend, "Échec — demande non acceptée");
  const remove = useSocialAction(api.removeFriend, "Échec — action non enregistrée");

  if (social.isLoading) return <Spinner />;
  const s = social.data;
  if (!s) return <p className="muted">Impossible de charger tes amis.</p>;

  return (
    <div className="friends-page">
      <BackLink />
      <h2>Amis</h2>
      <AddFriend />

      {s.incoming.length > 0 && (
        <section>
          <h3 className="section-title">Demandes reçues</h3>
          {s.incoming.map((p) => (
            <PersonRow key={p.user_id} p={p}>
              <button className="btn primary" onClick={() => accept.mutate(p.user_id)}>Accepter</button>
              <button className="btn" onClick={() => remove.mutate(p.user_id)}>Refuser</button>
            </PersonRow>
          ))}
        </section>
      )}

      {s.share_invites.length > 0 && (
        <section>
          <h3 className="section-title">Invitations à un groupe</h3>
          {s.share_invites.map((g) => (
            <ShareRow key={g.id} g={g} label={<><strong>{g.invited_by}</strong> t'invite
              {memberNames(g) && ` · avec ${memberNames(g)}`}</>}>
              <ShareActions g={g} />
            </ShareRow>
          ))}
        </section>
      )}

      <section>
        <h3 className="section-title">Mes amis ({s.friends.length})</h3>
        {s.friends.length === 0 ? (
          <p className="muted">Ajoute un ami avec son pseudo pour regarder des séries ensemble.</p>
        ) : s.friends.map((p) => (
          <PersonRow key={p.user_id} p={p}>
            <ConfirmButton label="Retirer" onConfirm={() => remove.mutate(p.user_id)}
              title={`Retirer ${p.username} de tes amis ?`}
              question="Vos invitations en attente tombent, et un groupe où vous n'êtes que tous les deux s'arrête." />
          </PersonRow>
        ))}
        {s.outgoing.map((p) => (
          <PersonRow key={p.user_id} p={p} note="demande envoyée">
            <button className="btn" onClick={() => remove.mutate(p.user_id)}>Annuler</button>
          </PersonRow>
        ))}
      </section>

      {s.shared.length > 0 && (
        <section>
          <h3 className="section-title">Mes groupes</h3>
          <p className="muted friends-hint">
            Chaque épisode coché par un membre du groupe est aussi coché chez les autres, sauf
            s'ils l'ont déjà vu dans leur passage en cours. Décocher reste personnel.
            « Pause » : tu avances seul. Pour inviter quelqu'un, ouvre la série.
          </p>
          {s.shared.map((g) => (
            <ShareRow key={g.id} g={g}
              label={<>{memberNames(g) ? <>avec <strong>{memberNames(g)}</strong></> : "invitations en attente"}
                {g.paused && " · en pause"}</>}>
              <ShareActions g={g} />
            </ShareRow>
          ))}
        </section>
      )}
    </div>
  );
}

function AddFriend() {
  const [pseudo, setPseudo] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const add = useSocialAction(api.requestFriend, "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const nom = pseudo.trim();
    if (!nom) return;
    setMessage(null);
    add.mutate(nom, {
      onSuccess: (res) => {
        setPseudo("");
        setMessage({ ok: true, texte: (res as { status: string }).status === "accepted"
          ? `${nom} t'avait déjà demandé : vous êtes amis !` : `Demande envoyée à ${nom}.` });
      },
      // Le refus (pseudo inconnu, déjà amis…) s'affiche sous le champ, pas en toast.
      onError: (err) => setMessage({ ok: false, texte: err instanceof ApiError ? err.message : "Échec de l'envoi" }),
    });
  };

  return (
    <form className="friend-add" onSubmit={submit}>
      <input
        value={pseudo} onChange={(e) => setPseudo(e.target.value)} placeholder="Pseudo de ton ami"
        autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Pseudo de ton ami"
      />
      <button className="btn primary" type="submit" disabled={add.isPending || !pseudo.trim()}>Ajouter</button>
      {message && <p className={message.ok ? "friend-msg muted" : "friend-msg error"}>{message.texte}</p>}
    </form>
  );
}

function PersonRow({ p, note, children }: { p: Person; note?: string; children: React.ReactNode }) {
  return (
    <div className="friend-row">
      <Avatar name={p.username} />
      <span className="friend-name">{p.username}{note && <span className="muted"> · {note}</span>}</span>
      <span className="friend-actions">{children}</span>
    </div>
  );
}

function ShareRow({ g, label, children }: { g: ShareGroup; label: React.ReactNode; children: React.ReactNode }) {
  const url = posterUrl(g.poster_path);
  return (
    <div className="friend-row">
      {/* L'aperçu TMDB bascule sur la page de la série si elle est déjà suivie. */}
      <Link to={`/tmdb/tv/${g.tmdb_id}`} className="friend-share">
        {url ? <img src={url} alt="" /> : <span className="friend-poster-empty" />}
        <span className="friend-name">
          {g.title}<br /><span className="muted">{label}</span>
        </span>
      </Link>
      <span className="friend-actions">{children}</span>
    </div>
  );
}

/** Bouton d'une action qui casse un lien : demande confirmation avant d'agir. */
function ConfirmButton({ label, title, question, onConfirm }: {
  label: string; title: string; question: string; onConfirm: () => void;
}) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <button className="btn" onClick={() => setAsk(true)}>{label}</button>
      {ask && (
        <ConfirmModal title={title} action={label} tone="danger" onConfirm={onConfirm}
          onClose={() => setAsk(false)}>
          {question}
        </ConfirmModal>
      )}
    </>
  );
}
