"""Suppression d'un compte et de toutes ses données.

Définitive, en une seule transaction (tout ou rien). Supprimés :
· ses séries et ses films (épisodes et visionnages suivent par cascade) ;
· ses réglages (`meta`) et les invitations d'inscription qu'il n'a pas vu utiliser ;
· le compte lui-même, et avec lui par cascade : sessions, jetons (email, mot de passe),
  suggestions, amitiés, watchlist, appartenances aux groupes de visionnage.
Les groupes suivent la règle de « quitter le groupe » : ses invitations en attente sont
annulées, et un groupe où il ne reste qu'une personne sans invité est dissous. Les
autres membres gardent leurs propres copies des séries et leurs visionnages.
"""
from __future__ import annotations

from .auth import RegistrationError, password_matches
from .connection import connect
from .social import PENDING, _cleanup


def delete_account(user_id: int, password: str) -> None:
    """Supprime le compte après vérification de son mot de passe.

    Lève RegistrationError('wrong_password') sans rien toucher si le mot de passe est faux.
    """
    if not password_matches(user_id, password):
        raise RegistrationError("wrong_password")
    with connect() as conn:
        groups = [r[0] for r in conn.execute(
            "SELECT DISTINCT group_id FROM watch_group_members WHERE user_id=? OR invited_by=?",
            (user_id, user_id))]
        # invitations à un groupe qu'il avait envoyées et qui attendent encore une réponse
        conn.execute("DELETE FROM watch_group_members WHERE status=? AND invited_by=?", (PENDING, user_id))
        conn.execute("UPDATE watch_group_members SET invited_by=NULL WHERE invited_by=?", (user_id,))

        conn.execute("DELETE FROM series WHERE user_id=?", (user_id,))
        conn.execute("DELETE FROM movies WHERE user_id=?", (user_id,))
        conn.execute("DELETE FROM meta WHERE user_id=?", (user_id,))
        conn.execute("DELETE FROM invites WHERE created_by=? AND used_by IS NULL", (user_id,))
        conn.execute("DELETE FROM users WHERE id=?", (user_id,))  # cascade : le reste

        for gid in groups:
            _cleanup(conn, gid)
