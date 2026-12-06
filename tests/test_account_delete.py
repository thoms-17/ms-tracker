"""Suppression du compte : tout disparaît, rien chez les autres ; mot de passe exigé."""
from __future__ import annotations

import pytest

from src import db

from .conftest import ALICE, BOB, ep, make_series

CAROL = 3
PASSWORD = "mot-de-passe"


@pytest.fixture
def people(base, sql):
    """alice, bob et carol, amis deux à deux ; alice a un mot de passe."""
    sql("INSERT INTO users(username) VALUES ('carol')")
    db.set_password(ALICE, PASSWORD)
    for a, b in ((ALICE, BOB), (ALICE, CAROL), (BOB, CAROL)):
        db.request_friend(a, db.get_username(b))
        db.accept_friend(b, a)


def group(owner: int, tmdb_id: int, *members: int) -> int:
    """Groupe de `owner` pour la série, rejoint par `members` ; renvoie son id."""
    for m in members:
        db.invite_to_share(owner, tmdb_id, m, title=f"Série {tmdb_id}")
    gid = None
    with db.connect() as conn:
        gid = conn.execute("SELECT id FROM watch_groups WHERE tmdb_id=?", (tmdb_id,)).fetchone()[0]
    for m in members:
        db.accept_share(m, gid)
    return gid


def rows_of(sql, user_id: int) -> dict[str, int]:
    """Lignes encore liées à un utilisateur, table par table."""
    q = {
        "users": "SELECT COUNT(*) FROM users WHERE id=?",
        "sessions": "SELECT COUNT(*) FROM sessions WHERE user_id=?",
        "series": "SELECT COUNT(*) FROM series WHERE user_id=?",
        "movies": "SELECT COUNT(*) FROM movies WHERE user_id=?",
        "meta": "SELECT COUNT(*) FROM meta WHERE user_id=?",
        "watchlist": "SELECT COUNT(*) FROM watchlist WHERE user_id=?",
        "recommendations": "SELECT COUNT(*) FROM recommendations WHERE user_id=?",
        "dismissed": "SELECT COUNT(*) FROM dismissed_recos WHERE user_id=?",
        "friendships": "SELECT COUNT(*) FROM friendships WHERE ? IN (requester_id, addressee_id)",
        "groups": "SELECT COUNT(*) FROM watch_group_members WHERE ? IN (user_id, invited_by)",
        "invites": "SELECT COUNT(*) FROM invites WHERE created_by=?",
    }
    return {k: sql(v, (user_id,))[0][0] for k, v in q.items()}


def test_deleting_removes_everything_of_the_account(client, sql, people):
    uuid = make_series(ALICE, tmdb_id=100)
    db.add_episode_watch(ALICE, ep(uuid, 1, 1))
    movie = db.add_movie_from_tmdb(ALICE, 500, "Film", 2020)
    db.add_movie_watch(ALICE, movie)
    db.set_meta(ALICE, "clé", "valeur")
    db.add_to_watchlist(ALICE, "tv", 200, "Série", 2020, None)
    db.replace_recommendations(ALICE, [{"media": "tv", "tmdb_id": 300, "title": "Reco", "year": None,
                                        "poster_path": None, "overview": None, "because": []}])
    db.dismiss_recommendation(ALICE, "movie", 301)
    db.create_session(ALICE)
    db.create_invite(ALICE)
    watches_before = sql("SELECT COUNT(*) FROM watches")[0][0]

    assert client.post("/api/me/delete", json={"password": PASSWORD}).status_code == 204

    assert set(rows_of(sql, ALICE).values()) == {0}
    assert sql("SELECT COUNT(*) FROM episodes WHERE series_uuid=?", (uuid,)) == [(0,)]
    assert sql("SELECT COUNT(*) FROM watches")[0][0] == watches_before - 2


def test_other_accounts_keep_their_data(client, sql, people):
    """Bob regardait la série avec Alice : il garde sa copie et ses visionnages."""
    mine = make_series(ALICE, tmdb_id=100)
    gid = group(ALICE, 100, BOB)
    db.add_episode_watch(ALICE, ep(mine, 1, 1))            # recopié chez Bob
    bob_uuid = db.series_uuid_by_tmdb(BOB, 100)
    other = make_series(BOB, tmdb_id=101)
    db.add_episode_watch(BOB, ep(other, 1, 1, BOB))
    bob_before = rows_of(sql, BOB)

    client.post("/api/me/delete", json={"password": PASSWORD})

    after = rows_of(sql, BOB)
    assert after["series"] == bob_before["series"] == 2
    assert after["friendships"] == bob_before["friendships"] - 1   # seulement l'amitié avec Alice
    assert sql("SELECT COUNT(*) FROM watches w JOIN episodes e ON e.id = w.episode_id "
               "WHERE e.series_uuid IN (?,?)", (bob_uuid, other)) == [(2,)]
    assert sql("SELECT COUNT(*) FROM watch_groups WHERE id=?", (gid,)) == [(0,)]  # groupe à deux : dissous


def test_a_larger_group_goes_on_without_the_account(client, sql, people):
    make_series(ALICE, tmdb_id=100)
    gid = group(ALICE, 100, BOB, CAROL)
    client.post("/api/me/delete", json={"password": PASSWORD})
    assert sql("SELECT user_id FROM watch_group_members WHERE group_id=? ORDER BY user_id", (gid,)) == [(BOB,), (CAROL,)]
    assert sql("SELECT COUNT(*) FROM watch_group_members WHERE invited_by=?", (ALICE,)) == [(0,)]


def test_pending_invitations_sent_by_the_account_are_cancelled(client, sql, people):
    make_series(ALICE, tmdb_id=100)
    gid = group(ALICE, 100, BOB)
    db.invite_to_share(ALICE, 100, CAROL)                  # Carol n'a pas encore répondu
    client.post("/api/me/delete", json={"password": PASSWORD})
    assert sql("SELECT COUNT(*) FROM watch_group_members WHERE user_id=?", (CAROL,)) == [(0,)]
    assert sql("SELECT COUNT(*) FROM watch_groups WHERE id=?", (gid,)) == [(0,)]  # Bob reste seul


def test_wrong_password_deletes_nothing(client, sql, people):
    make_series(ALICE, tmdb_id=100)
    before = rows_of(sql, ALICE)
    assert client.post("/api/me/delete", json={"password": "faux"}).status_code == 400
    assert rows_of(sql, ALICE) == before


def test_deleted_account_is_logged_out_and_cannot_log_in(client, people):
    from api import main
    from api.routers import auth
    auth._password_fails.clear()
    main.app.dependency_overrides.clear()                  # vrai cookie de session
    assert client.post("/api/auth/login", json={"username": "alice", "password": PASSWORD}).status_code == 200
    r = client.post("/api/me/delete", json={"password": PASSWORD})
    assert r.status_code == 204 and 'tvtime_session=""' in r.headers.get("set-cookie", "")
    assert client.get("/api/me").status_code == 401
    assert client.post("/api/auth/login", json={"username": "alice", "password": PASSWORD}).status_code == 401
