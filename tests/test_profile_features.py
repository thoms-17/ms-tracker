"""Tests transverses des fonctionnalités du profil (page profil, compte, export,
watchlist, compteurs d'affiche, suppression) : chemins réels de l'API, cas limites."""
from __future__ import annotations

import json

import pytest

from src import db, enrich

from .conftest import ALICE, BOB, ep, make_series


@pytest.fixture
def tmdb(monkeypatch):
    monkeypatch.setattr(enrich, "get_api_key", lambda: "clé")
    monkeypatch.setattr(enrich, "fetch_tv_meta", lambda tmdb_id, key: {
        "title": f"Série {tmdb_id}", "poster_path": "/s.jpg", "first_air_date": "2019-05-01", "year": 2019})
    monkeypatch.setattr(enrich, "fetch_tv_structure", lambda tmdb_id, key: [
        {"season_number": 1, "episodes": [{"episode_number": n, "name": f"E{n}", "runtime": 40,
                                           "air_date": "2019-05-01"} for n in (1, 2)]}])
    monkeypatch.setattr(enrich, "fetch_movie_meta", lambda tmdb_id, key: {
        "title": f"Film {tmdb_id}", "year": 2021, "poster_path": "/m.jpg", "runtime": 100})


def in_list(client, media, tmdb_id):
    return (media, tmdb_id) in [(i["media"], i["tmdb_id"]) for i in client.get("/api/watchlist").json()]


# ------------------------------------------------- watchlist : sortie automatique ---
SERIES_WATCH_ROUTES = {
    "cocher un épisode": lambda c, u: c.post(f"/api/episodes/{ep(u, 1, 1)}/watch"),
    "rattraper": lambda c, u: c.post(f"/api/episodes/{ep(u, 1, 2)}/catch-up"),
    "voir le suivant": lambda c, u: c.post(f"/api/series/{u}/next"),
    "tout vu": lambda c, u: c.post(f"/api/series/{u}/mark-all"),
    "saison vue": lambda c, u: c.post(f"/api/series/{u}/seasons/1/mark?watched=true"),
}


@pytest.mark.parametrize("route", SERIES_WATCH_ROUTES)
def test_every_way_of_watching_a_series_removes_it_from_the_watchlist(client, tmdb, route):
    uuid = make_series(ALICE, tmdb_id=100, seasons={1: 2})
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    SERIES_WATCH_ROUTES[route](client, uuid)
    assert not in_list(client, "tv", 100)


@pytest.mark.parametrize("route", ["rewatch", "seasons/1/rewatch"])
def test_rewatching_a_finished_series_removes_it(client, tmdb, route):
    uuid = make_series(ALICE, tmdb_id=100, seasons={1: 2})
    db.mark_series(ALICE, uuid)
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    client.post(f"/api/series/{uuid}/{route}")
    assert not in_list(client, "tv", 100)


def test_starting_from_the_tmdb_preview_removes_it(client, tmdb):
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    client.post("/api/tmdb/tv/100/track", json={"mark_season": 1, "mark_number": 1})
    assert not in_list(client, "tv", 100)


@pytest.mark.parametrize("how", ["fiche", "bibliothèque"])
def test_watching_a_movie_removes_it(client, tmdb, how):
    client.post("/api/watchlist", json={"media": "movie", "tmdb_id": 500})
    if how == "fiche":
        client.post("/api/tmdb/movie/500/watch")
    else:
        uuid = db.add_movie_from_tmdb(ALICE, 500, "Film", 2021)
        client.post(f"/api/movies/{uuid}/watch")
    assert not in_list(client, "movie", 500)


def test_unwatching_does_not_touch_the_watchlist(client, tmdb):
    """Seul un visionnage retire un titre : en enlever un le laisse dans la liste."""
    uuid = db.add_movie_from_tmdb(ALICE, 500, "Film", 2021)
    db.add_movie_watch(ALICE, uuid)
    db.add_movie_watch(ALICE, uuid)
    client.post("/api/watchlist", json={"media": "movie", "tmdb_id": 500})
    client.delete(f"/api/movies/{uuid}/watch")
    client.delete(f"/api/movies/{uuid}/watches")
    assert in_list(client, "movie", 500)


def test_watching_only_affects_my_watchlist(client, tmdb):
    client.user = BOB
    client.post("/api/watchlist", json={"media": "movie", "tmdb_id": 500})
    client.user = ALICE
    client.post("/api/tmdb/movie/500/watch")
    client.user = BOB
    assert in_list(client, "movie", 500)


def test_removing_a_title_absent_from_the_list_is_harmless(client):
    assert client.delete("/api/watchlist/tv/12345").status_code == 204
    assert client.delete("/api/watchlist/book/1").status_code == 400


def test_watchlist_routes_need_a_session(client):
    from api import main
    main.app.dependency_overrides.clear()
    assert client.get("/api/watchlist").status_code == 401
    assert client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 1}).status_code == 401
    assert client.get("/api/me/profile").status_code == 401
    assert client.get("/api/me/export").status_code == 401
    assert client.post("/api/me/delete", json={"password": "x"}).status_code == 401


# --------------------------------------------- données des affiches (compteurs) ---
def test_series_list_gives_the_tmdb_id(client):
    make_series(ALICE, tmdb_id=100)
    assert client.get("/api/series").json()[0]["tmdb_id"] == 100


def test_schema_upgrade_is_idempotent_and_keeps_the_trigger(base, sql):
    db.init_db()
    db.init_db()
    assert sql("SELECT name FROM sqlite_master WHERE type='trigger'") == [("watchlist_drop_on_watch",)]


# --------------------------------------------------------- pseudo et mot de passe ---
def test_new_username_is_used_to_log_in_and_seen_by_friends(client):
    from api import main
    main.app.dependency_overrides.clear()
    db.set_password(ALICE, "motdepasse")
    db.request_friend(BOB, "alice")
    db.accept_friend(ALICE, BOB)
    client.post("/api/auth/login", json={"username": "alice", "password": "motdepasse"})
    assert client.post("/api/me/username", json={"username": "Alicia"}).json() == {"username": "Alicia"}
    assert client.get("/api/me").json() == {"username": "Alicia"}
    assert client.post("/api/auth/login", json={"username": "alice", "password": "motdepasse"}).status_code == 401
    assert client.post("/api/auth/login", json={"username": "Alicia", "password": "motdepasse"}).status_code == 200
    assert [f["username"] for f in db.social_overview(BOB)["friends"]] == ["Alicia"]


def test_changing_the_password_invalidates_a_pending_reset_link(client):
    from api import main
    from api.routers import auth
    auth._password_fails.clear()
    main.app.dependency_overrides.clear()
    db.set_password(ALICE, "ancien-mdp")
    client.post("/api/auth/login", json={"username": "alice", "password": "ancien-mdp"})
    reset = db.create_reset_token(ALICE)
    client.post("/api/me/password", json={"current_password": "ancien-mdp", "new_password": "nouveau-mdp"})
    assert client.get(f"/api/auth/reset/{reset}").json() == {"valid": False}


# ------------------------------------------------------------------------ export ---
def test_export_is_valid_utf8_json_with_accents(client, sql):
    uuid = make_series(ALICE, tmdb_id=100)
    sql("UPDATE series SET title='Les Héritiers « été »' WHERE series_uuid=?", (uuid,))
    r = client.get("/api/me/export")
    assert "Les Héritiers « été »" in r.content.decode("utf-8")
    assert json.loads(r.content)["series"][0]["title"] == "Les Héritiers « été »"
    assert r.headers["cache-control"] == "no-store"


def test_export_summary_matches_the_profile(client):
    uuid = make_series(ALICE, tmdb_id=100)
    for n in (1, 2, 3):
        db.add_episode_watch(ALICE, ep(uuid, 1, n))
    db.add_episode_watch(ALICE, ep(uuid, 1, 1))
    movie = db.add_movie_from_tmdb(ALICE, 500, "Film", 2020)
    db.add_movie_watch(ALICE, movie)
    profile = client.get("/api/me/profile").json()
    summary = client.get("/api/me/export").json()["summary"]
    assert (summary["series"], summary["episodes_watched"], summary["movies_watched"]) == (
        profile["series_count"], profile["episodes_watched"], profile["movies_watched"])


# --------------------------------------------------------------- suppression ---
def test_a_deleted_username_can_be_taken_again(client, sql):
    db.set_password(ALICE, "motdepasse")
    assert client.post("/api/me/delete", json={"password": "motdepasse"}).status_code == 204
    uid, _ = db.register_user(db.create_invite(BOB), "alice", "alice@example.test", "motdepasse")
    assert uid not in (ALICE, BOB)          # nouvel id : rien de l'ancien compte ne revient
    assert sql("SELECT COUNT(*) FROM series WHERE user_id=?", (uid,)) == [(0,)]


def test_deleting_keeps_the_watchlist_of_others(client, tmdb):
    db.set_password(ALICE, "motdepasse")
    client.user = BOB
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    client.user = ALICE
    client.post("/api/watchlist", json={"media": "tv", "tmdb_id": 100})
    client.post("/api/me/delete", json={"password": "motdepasse"})
    client.user = BOB
    assert in_list(client, "tv", 100)


def test_delete_attempts_are_rate_limited(client):
    from api.routers import auth
    auth._password_fails.clear()
    db.set_password(ALICE, "motdepasse")
    for _ in range(5):
        assert client.post("/api/me/delete", json={"password": "faux"}).status_code == 400
    assert client.post("/api/me/delete", json={"password": "motdepasse"}).status_code == 429
    assert db.get_username(ALICE) == "alice"
    auth._password_fails.clear()
