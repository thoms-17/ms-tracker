"""Liste « À regarder plus tard » : des titres TMDB qu'on compte (re)voir.

On peut y garder un titre déjà vu, pour le revoir. Un titre quitte la liste tout seul
dès qu'on en regarde quelque chose : c'est le trigger `watchlist_drop_on_watch` (schema.py)
qui s'en charge, pour tous les chemins d'écriture d'un visionnage.
"""
from __future__ import annotations

from .connection import connect, now


def add_to_watchlist(user_id: int, media: str, tmdb_id: int, title: str | None,
                     year: int | None, poster_path: str | None) -> None:
    """Ajoute un titre (sans effet s'il y est déjà : sa date d'ajout est gardée)."""
    with connect() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO watchlist(user_id, media, tmdb_id, title, year, poster_path, added_at) "
            "VALUES (?,?,?,?,?,?,?)", (user_id, media, tmdb_id, title, year, poster_path, now()))


def remove_from_watchlist(user_id: int, media: str, tmdb_id: int) -> None:
    with connect() as conn:
        conn.execute("DELETE FROM watchlist WHERE user_id=? AND media=? AND tmdb_id=?",
                     (user_id, media, tmdb_id))


def watchlist_items(user_id: int) -> list[dict]:
    """La liste, les derniers ajouts en premier."""
    with connect() as conn:
        rows = conn.execute(
            "SELECT media, tmdb_id, title, year, poster_path, added_at FROM watchlist "
            "WHERE user_id=? ORDER BY added_at DESC, rowid DESC", (user_id,)).fetchall()
    return [{"media": r[0], "tmdb_id": r[1], "title": r[2], "year": r[3],
             "poster_path": r[4], "added_at": r[5]} for r in rows]
