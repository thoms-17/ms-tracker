"""Amis et visionnage partagé.

Amitié : une demande (`friendships`, statut 'pending') que le destinataire accepte
('accepted'). Une seule ligne par paire, dans le sens de la demande.

Visionnage partagé : un groupe par série (`watch_groups`, identifié par le `tmdb_id`,
puisque chaque compte a sa propre copie de la série), de 2 personnes ou plus. Un
membre invite un ami (`watch_group_members`, statut 'pending'), qui accepte. Tout
visionnage AJOUTÉ par un membre est recopié chez tous les autres, dans la même
transaction ; les copies reçues ne sont pas renvoyées plus loin (chacun reçoit
directement de l'auteur), et les retraits restent individuels, pour qu'une fausse
manipulation n'efface pas l'historique des autres. Les membres n'ont pas à être
tous amis entre eux : rejoindre le groupe vaut accord.

Règle des passages : un visionnage n'est recopié que si l'autre n'a pas encore vu
l'épisode DANS SON PASSAGE EN COURS (nombre de visionnages complets de la série + 1).
Ainsi celui qui découvre la série fait avancer le revisionnage de l'autre, mais
celui qui rattrape seul ce que l'autre a déjà vu ne lui ajoute pas de faux
revisionnage. Chaque membre peut se mettre en pause (il avance seul : il n'envoie ni
ne reçoit rien) et se mettre au niveau du groupe (`align_share`) : tout ce que les
autres ont vu, ou seulement leur passage en cours quand l'un d'eux revoit la série.

Les copies se correspondent épisode par épisode (saison, numéro) : toutes les
séries suivent la numérotation TMDB. Si l'autre ne suit pas encore la série (ou l'a
quittée), sa copie est recréée à partir de celle de l'auteur du visionnage.
"""
from __future__ import annotations

import datetime as dt
import sqlite3
import uuid as uuidlib

from .connection import NotOwned, connect, now

PENDING, ACCEPTED = "pending", "accepted"


class SocialError(Exception):
    """Demande impossible (message affichable) ; `status` = code HTTP conseillé."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


# ------------------------------------------------------------------ amis ---

def _friendship(conn, a: int, b: int):
    """(demandeur, destinataire, statut) de la relation entre a et b, ou None."""
    return conn.execute(
        "SELECT requester_id, addressee_id, status FROM friendships "
        "WHERE (requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?)",
        (a, b, b, a)).fetchone()


def are_friends(conn, a: int, b: int) -> bool:
    f = _friendship(conn, a, b)
    return bool(f) and f[2] == ACCEPTED


def request_friend(user_id: int, username: str) -> str:
    """Envoie une demande d'ami par pseudo exact. Renvoie 'pending' ou 'accepted'.

    Si l'autre m'avait déjà envoyé une demande, la mienne vaut acceptation.
    """
    with connect() as conn:
        row = conn.execute(
            "SELECT id FROM users WHERE username = ? COLLATE NOCASE AND COALESCE(is_active, 1) = 1",
            (username.strip(),)).fetchone()
        if not row:
            raise SocialError("Aucun compte ne porte ce pseudo", 404)
        other = row[0]
        if other == user_id:
            raise SocialError("Tu ne peux pas t'ajouter toi-même")
        f = _friendship(conn, user_id, other)
        if f and f[2] == ACCEPTED:
            raise SocialError("Vous êtes déjà amis", 409)
        if f and f[0] == user_id:
            raise SocialError("Demande déjà envoyée", 409)
        if f:  # demande en sens inverse : on l'accepte
            conn.execute("UPDATE friendships SET status=? WHERE requester_id=? AND addressee_id=?",
                         (ACCEPTED, other, user_id))
            return ACCEPTED
        conn.execute("INSERT INTO friendships(requester_id, addressee_id, status, created_at) "
                     "VALUES (?,?,?,?)", (user_id, other, PENDING, now()))
        return PENDING


def accept_friend(user_id: int, requester_id: int) -> None:
    with connect() as conn:
        cur = conn.execute(
            "UPDATE friendships SET status=? WHERE requester_id=? AND addressee_id=? AND status=?",
            (ACCEPTED, requester_id, user_id, PENDING))
        if not cur.rowcount:
            raise NotOwned()


def remove_friend(user_id: int, other_id: int) -> None:
    """Refuse, annule ou retire une amitié.

    Annule aussi les invitations de groupe échangées entre eux, et dissout les groupes
    dont ils étaient les deux seuls membres. Un groupe plus large continue : ses
    membres n'ont pas à être tous amis.
    """
    with connect() as conn:
        cur = conn.execute(
            "DELETE FROM friendships WHERE (requester_id=? AND addressee_id=?) "
            "OR (requester_id=? AND addressee_id=?)", (user_id, other_id, other_id, user_id))
        if not cur.rowcount:
            raise NotOwned()
        groups = [r[0] for r in conn.execute(
            "SELECT group_id FROM watch_group_members WHERE status=? AND "
            "((user_id=? AND invited_by=?) OR (user_id=? AND invited_by=?))",
            (PENDING, user_id, other_id, other_id, user_id))]
        conn.execute(
            "DELETE FROM watch_group_members WHERE status=? AND "
            "((user_id=? AND invited_by=?) OR (user_id=? AND invited_by=?))",
            (PENDING, user_id, other_id, other_id, user_id))
        both = conn.execute(
            "SELECT a.group_id FROM watch_group_members a JOIN watch_group_members b "
            "ON b.group_id = a.group_id AND b.user_id=? AND b.status=? "
            "WHERE a.user_id=? AND a.status=?", (other_id, ACCEPTED, user_id, ACCEPTED)).fetchall()
        for (gid,) in both:
            if _count(conn, gid, ACCEPTED) == 2:
                conn.execute("DELETE FROM watch_groups WHERE id=?", (gid,))
        for gid in groups:
            _cleanup(conn, gid)


def social_overview(user_id: int) -> dict:
    """Amis, demandes reçues / envoyées, invitations de groupe reçues, groupes actifs."""
    with connect() as conn:
        rel = conn.execute(
            """
            SELECT u.id, u.username, f.status, f.requester_id = ? AS mine
            FROM friendships f
            JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
            WHERE f.requester_id = ? OR f.addressee_id = ?
            ORDER BY u.username COLLATE NOCASE
            """, (user_id,) * 4).fetchall()
        groups = [_group_view(conn, user_id, gid) for (gid,) in conn.execute(
            "SELECT g.id FROM watch_groups g JOIN watch_group_members m ON m.group_id = g.id "
            "WHERE m.user_id=? ORDER BY g.title COLLATE NOCASE", (user_id,))]

    def person(r):
        return {"user_id": r[0], "username": r[1]}
    return {
        "friends": [person(r) for r in rel if r[2] == ACCEPTED],
        "incoming": [person(r) for r in rel if r[2] == PENDING and not r[3]],
        "outgoing": [person(r) for r in rel if r[2] == PENDING and r[3]],
        "share_invites": [g for g in groups if g["status"] == PENDING],
        "shared": [g for g in groups if g["status"] == ACCEPTED],
    }


# ---------------------------------------------------- visionnage partagé ---

def _count(conn, group_id: int, status: str) -> int:
    return conn.execute("SELECT COUNT(*) FROM watch_group_members WHERE group_id=? AND status=?",
                        (group_id, status)).fetchone()[0]


def _cleanup(conn, group_id: int) -> None:
    """Dissout un groupe devenu inutile : plus aucun membre, ou un seul membre et
    plus personne d'invité (il n'y a plus personne avec qui regarder)."""
    members, pending = _count(conn, group_id, ACCEPTED), _count(conn, group_id, PENDING)
    if members == 0 or (members == 1 and pending == 0):
        conn.execute("DELETE FROM watch_groups WHERE id=?", (group_id,))


def _membership(conn, user_id: int, tmdb_id: int, status: str = ACCEPTED):
    """(id du groupe, en pause) du groupe de l'utilisateur pour cette série, ou None."""
    return conn.execute(
        "SELECT g.id, m.paused FROM watch_groups g JOIN watch_group_members m ON m.group_id = g.id "
        "WHERE g.tmdb_id=? AND m.user_id=? AND m.status=?", (tmdb_id, user_id, status)).fetchone()


def _member(conn, user_id: int, group_id: int, status: str | None = None):
    """(tmdb_id, statut) de l'appartenance de l'utilisateur au groupe ; NotOwned sinon."""
    row = conn.execute(
        "SELECT g.tmdb_id, m.status FROM watch_groups g JOIN watch_group_members m ON m.group_id = g.id "
        "WHERE g.id=? AND m.user_id=?", (group_id, user_id)).fetchone()
    if not row or (status and row[1] != status):
        raise NotOwned()
    return row


def _others_seen(conn, user_id: int, group_id: int, tmdb_id: int) -> list[tuple]:
    """Pour chaque autre membre actif qui suit la série : (id, uuid de sa copie, passage
    en cours, épisodes vus). Un épisode vu = (saison, numéro, nom, durée, diffusion,
    vu dans le passage en cours ?)."""
    out = []
    for member, src in conn.execute(
            "SELECT m.user_id, s.series_uuid FROM series s JOIN watch_group_members m "
            "ON m.user_id = s.user_id WHERE m.group_id=? AND m.status=? AND m.user_id != ? "
            "AND s.tmdb_id=? ORDER BY m.user_id", (group_id, ACCEPTED, user_id, tmdb_id)).fetchall():
        current, counts = _current_pass(conn, src)
        seen = [(*r[1:], counts[r[0]] >= current) for r in conn.execute(
            "SELECT id, season_number, episode_number, name, runtime, air_date FROM episodes "
            "WHERE series_uuid=? ORDER BY season_number, episode_number", (src,))
            if counts.get(r[0], 0) > 0]
        out.append((member, src, current, seen))
    return out


def _never_seen(conn, user_id: int, tmdb_id: int, others: list[tuple], current_pass: bool) -> list[tuple]:
    """Épisodes vus par au moins un autre membre (dans son passage en cours, avec
    `current_pass`) et jamais vus par `user_id`, sans doublon."""
    mine = {(r[0], r[1]) for r in conn.execute(
        "SELECT e.season_number, e.episode_number FROM episodes e JOIN series s "
        "ON s.series_uuid = e.series_uuid WHERE s.user_id=? AND s.tmdb_id=? "
        "AND EXISTS (SELECT 1 FROM watches w WHERE w.episode_id = e.id)", (user_id, tmdb_id))}
    out = []
    for _, _, _, seen in others:
        for ep in seen:
            if (ep[0], ep[1]) not in mine and (ep[5] or not current_pass):
                mine.add((ep[0], ep[1]))
                out.append(ep)
    return out


def _group_view(conn, user_id: int, group_id: int) -> dict:
    """Un groupe vu par l'un de ses membres (ou invités) : les autres, et sa propre place."""
    tmdb_id, title, poster = conn.execute(
        "SELECT tmdb_id, title, poster_path FROM watch_groups WHERE id=?", (group_id,)).fetchone()
    rows = conn.execute(
        "SELECT m.user_id, u.username, m.status, m.paused, m.invited_by FROM watch_group_members m "
        "JOIN users u ON u.id = m.user_id WHERE m.group_id=? "
        "ORDER BY m.status = 'pending', u.username COLLATE NOCASE", (group_id,)).fetchall()
    me = next(r for r in rows if r[0] == user_id)
    others = _others_seen(conn, user_id, group_id, tmdb_id)
    rewatching = {o[0] for o in others if o[2] > 1}
    names = {r[0]: r[1] for r in rows}
    inviter = me[4] and (names.get(me[4]) or conn.execute(
        "SELECT username FROM users WHERE id=?", (me[4],)).fetchone()[0])
    return {
        "id": group_id, "tmdb_id": tmdb_id, "title": title, "poster_path": poster or None,
        "status": me[2], "paused": bool(me[3]), "invited_by": inviter or None,
        "ahead": len(_never_seen(conn, user_id, tmdb_id, others, False)),
        # un membre revoit la série : on peut ne rattraper que son visionnage en cours
        "ahead_pass": len(_never_seen(conn, user_id, tmdb_id, others, True)) if rewatching else None,
        "members": [{"user_id": r[0], "username": r[1], "status": r[2], "paused": bool(r[3]),
                     "invited_by_me": r[4] == user_id, "rewatching": r[0] in rewatching}
                    for r in rows if r[0] != user_id],
    }


def shared_with(user_id: int) -> dict[int, list[str]]:
    """Pour chaque série (tmdb_id) regardée en groupe : les pseudos des autres membres
    actifs. Rien pour un membre en pause (il avance seul)."""
    with connect() as conn:
        rows = conn.execute(
            """
            SELECT g.tmdb_id, u.username
            FROM watch_group_members me
            JOIN watch_groups g ON g.id = me.group_id
            JOIN watch_group_members o ON o.group_id = g.id AND o.user_id != me.user_id
            JOIN users u ON u.id = o.user_id
            WHERE me.user_id = ? AND me.status = ? AND me.paused = 0 AND o.status = ? AND o.paused = 0
            ORDER BY u.username COLLATE NOCASE
            """, (user_id, ACCEPTED, ACCEPTED)).fetchall()
    out: dict[int, list[str]] = {}
    for tmdb_id, username in rows:
        out.setdefault(tmdb_id, []).append(username)
    return out


def series_shares(user_id: int, tmdb_id: int) -> list[dict]:
    """Groupes d'une série qui concernent l'utilisateur : le sien, puis les invitations reçues."""
    with connect() as conn:
        ids = conn.execute(
            "SELECT g.id FROM watch_groups g JOIN watch_group_members m ON m.group_id = g.id "
            "WHERE g.tmdb_id=? AND m.user_id=? ORDER BY m.status = 'pending', g.id",
            (tmdb_id, user_id)).fetchall()
        return [_group_view(conn, user_id, gid) for (gid,) in ids]


def invite_to_share(user_id: int, tmdb_id: int, friend_id: int,
                    title: str | None = None, poster_path: str | None = None) -> str:
    """Invite un ami dans son groupe pour cette série (créé au besoin). Renvoie le statut.

    La série n'a pas besoin d'être suivie : on peut inviter avant de commencer.
    `title` / `poster_path` (lus sur TMDB par l'appelant) servent alors à afficher
    l'invitation ; pour une série suivie, ceux de la base priment.
    Si l'ami m'avait déjà invité dans son groupe, l'invitation vaut acceptation.
    """
    with connect() as conn:
        if not are_friends(conn, user_id, friend_id):
            raise SocialError("Vous n'êtes pas amis", 403)
        mine = _membership(conn, user_id, tmdb_id)
        theirs = _membership(conn, friend_id, tmdb_id)
        name = conn.execute("SELECT username FROM users WHERE id=?", (friend_id,)).fetchone()[0]

        if mine is None and theirs is not None:
            invited = conn.execute(
                "SELECT 1 FROM watch_group_members WHERE group_id=? AND user_id=? AND status=?",
                (theirs[0], user_id, PENDING)).fetchone()
            if invited:  # il m'avait invité : je rejoins son groupe
                _join(conn, user_id, theirs[0], tmdb_id)
                return ACCEPTED
        if theirs is not None:
            if mine is not None and theirs[0] == mine[0]:
                raise SocialError(f"{name} fait déjà partie du groupe", 409)
            raise SocialError(f"{name} regarde déjà cette série avec un autre groupe", 409)

        if mine is None:
            s = conn.execute("SELECT title, poster_path FROM series WHERE tmdb_id=? AND user_id=?",
                             (tmdb_id, user_id)).fetchone() or (title, poster_path)
            if not s[0]:
                raise SocialError("Série introuvable", 404)
            gid = conn.execute(
                "INSERT INTO watch_groups(tmdb_id, title, poster_path, created_at) VALUES (?,?,?,?)",
                (tmdb_id, s[0], s[1], now())).lastrowid
            conn.execute("INSERT INTO watch_group_members(group_id, user_id, status, created_at) "
                         "VALUES (?,?,?,?)", (gid, user_id, ACCEPTED, now()))
        else:
            gid = mine[0]
            if conn.execute("SELECT 1 FROM watch_group_members WHERE group_id=? AND user_id=?",
                            (gid, friend_id)).fetchone():
                raise SocialError("Invitation déjà envoyée", 409)
        conn.execute(
            "INSERT INTO watch_group_members(group_id, user_id, status, invited_by, created_at) "
            "VALUES (?,?,?,?,?)", (gid, friend_id, PENDING, user_id, now()))
        return PENDING


def _join(conn, user_id: int, group_id: int, tmdb_id: int) -> None:
    """Fait d'un invité un membre ; ses autres invitations pour la série tombent
    (un seul groupe par série)."""
    if _membership(conn, user_id, tmdb_id) is not None:
        raise SocialError("Tu regardes déjà cette série avec un groupe : quitte-le d'abord", 409)
    conn.execute("UPDATE watch_group_members SET status=? WHERE group_id=? AND user_id=?",
                 (ACCEPTED, group_id, user_id))
    others = [r[0] for r in conn.execute(
        "SELECT m.group_id FROM watch_group_members m JOIN watch_groups g ON g.id = m.group_id "
        "WHERE g.tmdb_id=? AND m.user_id=? AND m.status=?", (tmdb_id, user_id, PENDING))]
    for gid in others:
        conn.execute("DELETE FROM watch_group_members WHERE group_id=? AND user_id=?", (gid, user_id))
        _cleanup(conn, gid)


def accept_share(user_id: int, group_id: int, align: bool = False, current_pass: bool = False) -> int:
    """Accepte une invitation reçue ; avec `align`, se met aussitôt au niveau du groupe
    (voir `_align` pour `current_pass`).

    Renvoie le nombre d'épisodes marqués par la mise au niveau.
    """
    with connect() as conn:
        tmdb_id, _ = _member(conn, user_id, group_id, PENDING)
        _join(conn, user_id, group_id, tmdb_id)
        return _align(conn, user_id, group_id, current_pass) if align else 0


def align_share(user_id: int, group_id: int, current_pass: bool = False) -> int:
    """Marque comme vus les épisodes que les autres membres ont vus et pas moi."""
    with connect() as conn:
        _member(conn, user_id, group_id, ACCEPTED)
        return _align(conn, user_id, group_id, current_pass)


def _align(conn, user_id: int, group_id: int, current_pass: bool = False) -> int:
    """Mise au niveau : un visionnage (daté de maintenant) sur chaque épisode qu'au moins
    un autre membre a vu et que je n'ai jamais vu. Rien n'est recopié chez les autres.

    `current_pass` : seulement les épisodes vus dans le passage en cours de chacun. Qui
    revoit une série déjà finie a tout vu une fois : on rejoint alors son revisionnage
    là où il en est, sans marquer toute la série.
    """
    tmdb_id = conn.execute("SELECT tmdb_id FROM watch_groups WHERE id=?", (group_id,)).fetchone()[0]
    others = _others_seen(conn, user_id, group_id, tmdb_id)
    if not others:
        return 0
    mine = _partner_copy(conn, user_id, tmdb_id, others[0][1])
    at = now()
    todo = _never_seen(conn, user_id, tmdb_id, others, current_pass)
    for season, number, name, runtime, air_date, _ in todo:
        ep_id = _episode(conn, mine, season, number, name, runtime, air_date)
        conn.execute("INSERT INTO watches(target_type, episode_id, watched_at) VALUES ('episode',?,?)",
                     (ep_id, at))
    return len(todo)


def set_share_paused(user_id: int, group_id: int, paused: bool) -> None:
    """Se met en pause (avance seul : n'envoie ni ne reçoit rien) ou reprend."""
    with connect() as conn:
        _member(conn, user_id, group_id, ACCEPTED)
        conn.execute("UPDATE watch_group_members SET paused=? WHERE group_id=? AND user_id=?",
                     (int(paused), group_id, user_id))


def end_share(user_id: int, group_id: int) -> None:
    """Quitte le groupe, ou refuse l'invitation. Les autres continuent ensemble."""
    with connect() as conn:
        _member(conn, user_id, group_id)
        conn.execute("DELETE FROM watch_group_members WHERE group_id=? AND user_id=?", (group_id, user_id))
        _cleanup(conn, group_id)


def cancel_invite(user_id: int, group_id: int, invitee_id: int) -> None:
    """Annule une invitation en attente envoyée par l'utilisateur."""
    with connect() as conn:
        cur = conn.execute(
            "DELETE FROM watch_group_members WHERE group_id=? AND user_id=? AND status=? AND invited_by=?",
            (group_id, invitee_id, PENDING, user_id))
        if not cur.rowcount:
            raise NotOwned()
        _cleanup(conn, group_id)


# ------------------------------------------------------------ propagation ---

def last_watch_id(conn: sqlite3.Connection) -> int:
    """Repère pris AVANT une écriture : les visionnages d'id supérieur sont les nouveaux."""
    return conn.execute("SELECT COALESCE(MAX(id), 0) FROM watches").fetchone()[0]


def _partners(conn, user_id: int, tmdb_id: int) -> list[int]:
    """Autres membres actifs du groupe de l'utilisateur pour cette série (aucun si lui
    ou eux sont en pause)."""
    g = _membership(conn, user_id, tmdb_id)
    if g is None or g[1]:
        return []
    return [r[0] for r in conn.execute(
        "SELECT user_id FROM watch_group_members WHERE group_id=? AND user_id != ? "
        "AND status=? AND paused = 0", (g[0], user_id, ACCEPTED))]


def _partner_copy(conn, partner: int, tmdb_id: int, source_uuid: str) -> str:
    """uuid de la série chez le partenaire ; la crée depuis la copie source si absente."""
    row = conn.execute("SELECT series_uuid FROM series WHERE tmdb_id=? AND user_id=?",
                       (tmdb_id, partner)).fetchone()
    if row:
        return row[0]
    su = str(uuidlib.uuid4())
    conn.execute(
        "INSERT INTO series(series_uuid, user_id, title, status, tmdb_id, poster_path, genres, "
        " tmdb_status, next_air_date, next_ep_season, next_ep_number, next_ep_name, created_at, source) "
        "SELECT ?, ?, title, status, tmdb_id, poster_path, genres, tmdb_status, next_air_date, "
        " next_ep_season, next_ep_number, next_ep_name, ?, 'shared' FROM series WHERE series_uuid=?",
        (su, partner, now(), source_uuid))
    conn.execute(
        "INSERT INTO episodes(series_uuid, season_number, episode_number, name, runtime, air_date) "
        "SELECT ?, season_number, episode_number, name, runtime, air_date FROM episodes WHERE series_uuid=?",
        (su, source_uuid))
    return su


def _episode(conn, series_uuid: str, season: int, number: int, name, runtime, air_date) -> int:
    """id de l'épisode dans cette copie ; l'ajoute s'il manque (synchro pas encore passée)."""
    ep = conn.execute("SELECT id FROM episodes WHERE series_uuid=? AND season_number=? AND episode_number=?",
                      (series_uuid, season, number)).fetchone()
    if ep:
        return ep[0]
    return conn.execute(
        "INSERT INTO episodes(series_uuid, season_number, episode_number, name, runtime, air_date) "
        "VALUES (?,?,?,?,?,?)", (series_uuid, season, number, name, runtime, air_date)).lastrowid


def _current_pass(conn, series_uuid: str) -> tuple[int, dict[int, int]]:
    """(passage en cours, visionnages par épisode) d'une copie de série.

    Passage en cours = visionnages complets + 1, les visionnages complets étant le
    minimum des compteurs des épisodes réguliers DÉJÀ SORTIS : une saison annoncée
    mais pas diffusée ne doit pas faire croire que la série n'a jamais été finie.
    """
    today = dt.date.today().isoformat()
    rows = conn.execute(
        "SELECT e.id, e.season_number, e.air_date, COUNT(w.id) FROM episodes e "
        "LEFT JOIN watches w ON w.episode_id = e.id WHERE e.series_uuid=? GROUP BY e.id",
        (series_uuid,)).fetchall()
    counts = {r[0]: r[3] for r in rows}
    aired = [r[3] for r in rows
             if r[1] != 0 and (r[2] is None or (r[2] != "" and r[2][:10] <= today))]
    return (min(aired) if aired else 0) + 1, counts


def share_new_watches(conn, user_id: int, series_uuid: str, since: int) -> None:
    """Recopie chez les autres membres du groupe les visionnages de la série ajoutés après `since`,
    selon la règle des passages (voir l'en-tête du module)."""
    tmdb_id = conn.execute("SELECT tmdb_id FROM series WHERE series_uuid=?", (series_uuid,)).fetchone()
    if not tmdb_id or not tmdb_id[0]:
        return
    partners = _partners(conn, user_id, tmdb_id[0])
    if not partners:
        return
    new = conn.execute(
        "SELECT e.season_number, e.episode_number, e.name, e.runtime, e.air_date, w.watched_at "
        "FROM watches w JOIN episodes e ON e.id = w.episode_id "
        "WHERE w.id > ? AND e.series_uuid = ? ORDER BY w.id", (since, series_uuid)).fetchall()
    if not new:
        return
    for partner in partners:
        su = _partner_copy(conn, partner, tmdb_id[0], series_uuid)
        # passage évalué AVANT la recopie : un lot (saison, rattrapage) ne le décale pas en route
        current, counts = _current_pass(conn, su)
        for season, number, name, runtime, air_date, at in new:
            ep_id = _episode(conn, su, season, number, name, runtime, air_date)
            if counts.get(ep_id, 0) >= current:
                continue  # déjà vu dans son passage en cours : pas de faux revisionnage
            conn.execute("INSERT INTO watches(target_type, episode_id, watched_at) VALUES ('episode',?,?)",
                         (ep_id, at))
            counts[ep_id] = counts.get(ep_id, 0) + 1
