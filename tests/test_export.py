"""Export JSON des visionnages d'un compte."""
from __future__ import annotations

import datetime as dt

from src import db

from .conftest import ALICE, BOB, ep, make_series

WHEN = dt.datetime(2025, 3, 1, 20, 30)


def test_export_is_a_downloadable_json_file(client):
    r = client.get("/api/me/export")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/json")
    assert r.headers["content-disposition"].startswith('attachment; filename="ms-tracker-')
    data = r.json()
    assert (data["app"], data["format_version"], data["username"]) == ("MS Tracker", 1, "alice")
    assert data["series"] == [] and data["movies"] == []


def test_export_contains_my_watches_with_their_dates(client):
    uuid = make_series(ALICE, tmdb_id=100)
    db.add_episode_watch(ALICE, ep(uuid, 1, 2), when=WHEN)
    db.add_episode_watch(ALICE, ep(uuid, 1, 2), when=WHEN + dt.timedelta(days=1))  # revu
    db.add_episode_watch(ALICE, ep(uuid, 2, 1), when=WHEN)
    make_series(ALICE, tmdb_id=101)                                   # suivie, rien de vu
    movie = db.add_movie_from_tmdb(ALICE, 500, "Un film", 2020)
    db.add_movie_watch(ALICE, movie, when=WHEN)

    data = client.get("/api/me/export").json()
    s100 = next(s for s in data["series"] if s["tmdb_id"] == 100)
    assert s100["episodes"] == [
        {"season": 1, "number": 2, "title": "S1E2", "special": False,
         "watched": ["2025-03-01T20:30:00", "2025-03-02T20:30:00"]},
        {"season": 2, "number": 1, "title": "S2E1", "special": False, "watched": ["2025-03-01T20:30:00"]},
    ]
    assert next(s for s in data["series"] if s["tmdb_id"] == 101)["episodes"] == []
    assert data["movies"][0] | {"added_at": None} == {
        "title": "Un film", "year": 2020, "tmdb_id": 500, "imdb_id": None, "tvdb_id": None,
        "favorite": False, "added_at": None, "watched": ["2025-03-01T20:30:00"]}
    assert data["summary"] == {"series": 2, "episodes_watched": 2, "episode_views": 3,
                               "movies_watched": 1, "movie_views": 1}


def test_export_contains_nothing_from_other_accounts_nor_private_data(client, sql):
    sql("UPDATE users SET email='alice@example.test' WHERE id=1")
    other = make_series(BOB, tmdb_id=200)
    db.add_episode_watch(BOB, ep(other, 1, 1, BOB))
    r = client.get("/api/me/export")
    assert r.json()["series"] == []                          # pas la série de Bob
    raw = r.text
    assert "alice@example.test" not in raw
    assert "series_uuid" not in raw and "user_id" not in raw
