"""Export des données de visionnage d'un compte (fichier JSON téléchargeable).

Le fichier se suffit à lui-même : titres et identifiants publics (TMDB, IMDb, TVDB)
plutôt que les identifiants internes de la base, pour pouvoir être relu ailleurs ou
réimporté un jour. Rien de sensible : ni email, ni mot de passe, ni amis.
"""
from __future__ import annotations

import datetime as dt

from .connection import connect

FORMAT_VERSION = 1


def _iso(v: str | None) -> str | None:
    """'AAAA-MM-JJ HH:MM:SS' → ISO 8601 (la valeur telle quelle si illisible)."""
    if not v:
        return None
    try:
        return dt.datetime.fromisoformat(v).isoformat()
    except ValueError:
        return v


def export_user_data(user_id: int) -> dict:
    with connect() as conn:
        username = conn.execute("SELECT username FROM users WHERE id=?", (user_id,)).fetchone()[0]
        series_rows = conn.execute(
            "SELECT series_uuid, title, tmdb_id, imdb_id, tvdb_id, is_favorite, created_at "
            "FROM series WHERE user_id=? ORDER BY title COLLATE NOCASE", (user_id,)).fetchall()
        ep_rows = conn.execute(
            "SELECT e.series_uuid, e.season_number, e.episode_number, e.name, e.is_specials, w.watched_at "
            "FROM episodes e JOIN series s ON s.series_uuid = e.series_uuid "
            "JOIN watches w ON w.episode_id = e.id AND w.target_type = 'episode' "
            "WHERE s.user_id=? ORDER BY e.season_number, e.episode_number, w.watched_at", (user_id,)).fetchall()
        movie_rows = conn.execute(
            "SELECT uuid, title, year, tmdb_id, imdb_id, tvdb_id, is_favorite, created_at "
            "FROM movies WHERE user_id=? ORDER BY title COLLATE NOCASE", (user_id,)).fetchall()
        mw_rows = conn.execute(
            "SELECT w.movie_uuid, w.watched_at FROM watches w JOIN movies m ON m.uuid = w.movie_uuid "
            "WHERE m.user_id=? AND w.target_type = 'movie' ORDER BY w.watched_at", (user_id,)).fetchall()

    # Épisodes vus, regroupés par série puis par épisode (un visionnage = une date).
    episodes: dict[str, dict[tuple[int, int], dict]] = {}
    for uuid, season, number, name, special, watched_at in ep_rows:
        ep = episodes.setdefault(uuid, {}).setdefault((season, number), {
            "season": season, "number": number, "title": name,
            "special": bool(special), "watched": []})
        ep["watched"].append(_iso(watched_at))

    series = [{
        "title": title, "tmdb_id": tmdb_id, "imdb_id": imdb_id, "tvdb_id": tvdb_id,
        "favorite": bool(fav), "added_at": _iso(created),
        "episodes": list(episodes.get(uuid, {}).values()),
    } for uuid, title, tmdb_id, imdb_id, tvdb_id, fav, created in series_rows]

    movie_watches: dict[str, list] = {}
    for uuid, watched_at in mw_rows:
        movie_watches.setdefault(uuid, []).append(_iso(watched_at))
    movies = [{
        "title": title, "year": year, "tmdb_id": tmdb_id, "imdb_id": imdb_id, "tvdb_id": tvdb_id,
        "favorite": bool(fav), "added_at": _iso(created), "watched": movie_watches.get(uuid, []),
    } for uuid, title, year, tmdb_id, imdb_id, tvdb_id, fav, created in movie_rows]

    return {
        "app": "MS Tracker",
        "format_version": FORMAT_VERSION,
        "exported_at": dt.datetime.now().replace(microsecond=0).isoformat(),
        "username": username,
        "summary": {
            "series": len(series),
            "episodes_watched": sum(len(s["episodes"]) for s in series),
            "episode_views": len(ep_rows),
            "movies_watched": sum(1 for m in movies if m["watched"]),
            "movie_views": len(mw_rows),
        },
        "series": series,
        "movies": movies,
    }
