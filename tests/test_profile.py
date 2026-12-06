"""Page « Mon profil » : identité du compte et chiffres de sa bibliothèque."""
from __future__ import annotations

import pytest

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


# ------------------------------------------------------------- changer de pseudo ---
def test_change_username(client, sql):
    r = client.post("/api/me/username", json={"username": "  Alicia "})
    assert r.status_code == 200 and r.json() == {"username": "Alicia"}
    assert sql("SELECT username FROM users WHERE id=1") == [("Alicia",)]


def test_username_must_be_free_whatever_the_case(client, sql):
    r = client.post("/api/me/username", json={"username": "BOB"})
    assert r.status_code == 409
    assert sql("SELECT username FROM users WHERE id=1") == [("alice",)]


def test_changing_only_the_case_of_my_username_is_allowed(client):
    assert client.post("/api/me/username", json={"username": "Alice"}).json() == {"username": "Alice"}


@pytest.mark.parametrize("name", ["", "   ", "x" * 31])
def test_username_length_is_checked(client, name):
    assert client.post("/api/me/username", json={"username": name}).status_code == 400


def test_registration_refuses_a_username_differing_only_by_case(base):
    token = db.create_invite(ALICE)
    with pytest.raises(db.RegistrationError) as e:
        db.register_user(token, "ALICE", "x@example.test", "motdepasse")
    assert e.value.code == "username_taken"


# ----------------------------------------------------- changer de mot de passe ---
@pytest.fixture
def logged_in(client):
    """Alice connectée pour de vrai (cookie), plus une autre session sur un autre appareil."""
    from api import main
    from api.routers import auth
    auth._password_fails.clear()
    main.app.dependency_overrides.clear()
    db.set_password(ALICE, "ancien-mdp")
    assert client.post("/api/auth/login", json={"username": "alice", "password": "ancien-mdp"}).status_code == 200
    other = db.create_session(ALICE)
    return client, other


def test_change_password_keeps_this_session_and_closes_the_others(logged_in):
    client, other = logged_in
    r = client.post("/api/me/password", json={"current_password": "ancien-mdp", "new_password": "nouveau-mdp"})
    assert r.status_code == 200
    assert client.get("/api/me").status_code == 200          # cet appareil reste connecté
    assert db.user_id_for_session(other) is None              # l'autre est déconnecté
    assert db.verify_credentials("alice", "nouveau-mdp") == ALICE
    assert db.verify_credentials("alice", "ancien-mdp") is None


def test_change_password_needs_the_current_one(logged_in):
    client, other = logged_in
    r = client.post("/api/me/password", json={"current_password": "faux", "new_password": "nouveau-mdp"})
    assert r.status_code == 400
    assert db.verify_credentials("alice", "ancien-mdp") == ALICE
    assert db.user_id_for_session(other) == ALICE             # rien n'a bougé


def test_new_password_must_be_long_enough(logged_in):
    client, _ = logged_in
    r = client.post("/api/me/password", json={"current_password": "ancien-mdp", "new_password": "court"})
    assert r.status_code == 400
    assert db.verify_credentials("alice", "ancien-mdp") == ALICE


def test_too_many_wrong_current_passwords_are_blocked(logged_in):
    client, _ = logged_in
    for _ in range(5):
        client.post("/api/me/password", json={"current_password": "faux", "new_password": "nouveau-mdp"})
    r = client.post("/api/me/password", json={"current_password": "ancien-mdp", "new_password": "nouveau-mdp"})
    assert r.status_code == 429
