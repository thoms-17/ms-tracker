"""Page « Mon profil » : identité du compte et chiffres de sa bibliothèque."""
from __future__ import annotations

from src import db

from .conftest import ALICE, BOB, ep, make_series


def test_profile_of_a_new_account_is_empty(client, sql):
    sql("UPDATE users SET email='alice@example.test', created_at='2026-01-02 10:00:00' WHERE id=1")
    p = client.get("/api/me/profile").json()
    assert p == {"username": "alice", "email": "alice@example.test",
                 "created_at": "2026-01-02T10:00:00", "series_count": 0,
                 "episodes_watched": 0, "movies_watched": 0, "friends_count": 0}


def test_profile_counts_only_my_library(client):
    uuid = make_series(ALICE)
    db.add_episode_watch(ALICE, ep(uuid, 1, 1))
    db.add_episode_watch(ALICE, ep(uuid, 1, 1))        # revu : compte une fois
    db.add_episode_watch(ALICE, ep(uuid, 1, 2))
    db.add_movie_from_tmdb(ALICE, 500, "Film", 2020)    # ajouté sans visionnage
    movie = db.add_movie_from_tmdb(ALICE, 501, "Film vu", 2021)
    db.add_movie_watch(ALICE, movie)
    other = make_series(BOB, tmdb_id=200)               # la bibliothèque de Bob n'entre pas en compte
    db.add_episode_watch(BOB, ep(other, 1, 1, BOB))
    db.request_friend(BOB, "alice")
    db.accept_friend(ALICE, BOB)

    p = client.get("/api/me/profile").json()
    assert (p["series_count"], p["episodes_watched"], p["movies_watched"], p["friends_count"]) == (1, 2, 1, 1)
    assert p["created_at"] is None                       # compte historique sans date


def test_pending_friend_request_is_not_a_friend(client):
    db.request_friend(ALICE, "bob")
    assert client.get("/api/me/profile").json()["friends_count"] == 0
