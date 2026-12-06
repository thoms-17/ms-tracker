"""« À regarder plus tard » : ajout, retrait, et sortie automatique une fois commencé."""
from __future__ import annotations

import pytest

from src import db, enrich

from .conftest import ALICE, BOB, ep, make_series
from .test_social import befriend, share, watch


@pytest.fixture
def tmdb(monkeypatch):
    """TMDB simulé : la série 100, le film 500 ; 999 n'existe pas."""
    monkeypatch.setattr(enrich, "get_api_key", lambda: "clé")
    monkeypatch.setattr(enrich, "fetch_tv_meta", lambda tmdb_id, key: {} if tmdb_id == 999 else
                        {"title": f"Série {tmdb_id}", "poster_path": "/s.jpg", "first_air_date": "2019-05-01"})
    monkeypatch.setattr(enrich, "fetch_movie_meta", lambda tmdb_id, key: {} if tmdb_id == 999 else
                        {"title": f"Film {tmdb_id}", "year": 2021, "poster_path": "/m.jpg"})


def items(client):
    return [(i["media"], i["tmdb_id"]) for i in client.get("/api/watchlist").json()]


def test_add_list_and_remove(client, tmdb):
    assert client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100}).status_code == 204
    assert client.post("/api/watchlist", json={"media": "movie", "tmdb_id": 500}).status_code == 204
    assert client.post("/api/watchlist", json={"media": "movie", "tmdb_id": 500}).status_code == 204  # sans doublon

    lst = client.get("/api/watchlist").json()
    assert [(i["media"], i["tmdb_id"]) for i in lst] == [("movie", 500), ("tv", 100)]  # derniers ajouts d'abord
    assert lst[1] | {"added_at": None} == {"media": "tv", "tmdb_id": 100, "title": "Série 100",
                                           "year": 2019, "poster_path": "/s.jpg", "added_at": None}

    assert client.delete("/api/watchlist/tv/100").status_code == 204
    assert items(client) == [("movie", 500)]


def test_watchlist_is_personal(client, tmdb):
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    client.user = BOB
    assert items(client) == []


def test_bad_requests(client, tmdb):
    assert client.post("/api/watchlist", json={"media": "book", "tmdb_id": 1}).status_code == 400
    assert client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 999}).status_code == 404
    assert items(client) == []


def test_a_title_already_seen_can_be_kept_to_watch_again(client, tmdb):
    uuid = make_series(ALICE, tmdb_id=100, seasons={1: 2})
    db.mark_series(ALICE, uuid)
    movie = db.add_movie_from_tmdb(ALICE, 500, "Film", 2021)
    db.add_movie_watch(ALICE, movie)
    assert client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100}).status_code == 204
    assert client.post("/api/watchlist", json={"media": "movie", "tmdb_id": 500}).status_code == 204
    assert items(client) == [("movie", 500), ("tv", 100)]


def test_watching_again_removes_it_from_the_list(client, tmdb):
    """Série finie et film vu, gardés pour plus tard : les revoir les retire."""
    uuid = make_series(ALICE, tmdb_id=100, seasons={1: 2})
    db.mark_series(ALICE, uuid)
    movie = db.add_movie_from_tmdb(ALICE, 500, "Film", 2021)
    db.add_movie_watch(ALICE, movie)
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    client.post("/api/watchlist", json={"media": "movie", "tmdb_id": 500})
    db.add_episode_watch(ALICE, ep(uuid, 1, 1))        # revisionnage commencé
    db.add_movie_watch(ALICE, movie)                   # film revu
    assert items(client) == []


def test_following_a_series_without_watching_keeps_it(client, tmdb):
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    make_series(ALICE, tmdb_id=100)                    # ajoutée, rien de vu
    assert items(client) == [("tv", 100)]


def test_starting_a_series_removes_it_from_the_list(client, tmdb):
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 101})
    uuid = make_series(ALICE, tmdb_id=100)
    db.add_episode_watch(ALICE, ep(uuid, 1, 1))
    assert items(client) == [("tv", 101)]


def test_watching_a_movie_removes_it_from_the_list(client, tmdb):
    client.post("/api/watchlist", json={"media": "movie", "tmdb_id": 500})
    movie = db.add_movie_from_tmdb(ALICE, 500, "Film", 2021)
    assert items(client) == [("movie", 500)]          # ajouté à la bibliothèque, pas encore vu
    db.add_movie_watch(ALICE, movie)
    assert items(client) == []


def test_series_copied_by_a_watch_group_leaves_the_list(client, sql, tmdb):
    """Bob a la série en « plus tard » ; Alice la partage avec lui et coche un épisode."""
    befriend(client, sql)
    uuid = make_series(ALICE, tmdb_id=100)
    client.user = BOB
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    share(client, align=False)
    watch(client, ALICE, uuid, 1, 1)
    client.user = BOB
    assert items(client) == []


def test_list_goes_away_with_the_account(base, sql):
    db.add_to_watchlist(ALICE, "tv", 100, "Série", 2019, None)
    with db.connect() as conn:                          # clés étrangères actives
        conn.execute("DELETE FROM users WHERE id=1")
    assert sql("SELECT COUNT(*) FROM watchlist") == [(0,)]
