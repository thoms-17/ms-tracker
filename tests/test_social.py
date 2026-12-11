"""Amis et visionnage partagé : demandes, invitations, recopie des visionnages."""
from __future__ import annotations

import datetime as dt

from src import db, enrich

from .conftest import ALICE, BOB, ep, make_series

CAROL = 3


def day(offset: int) -> str:
    return (dt.date.today() + dt.timedelta(days=offset)).isoformat()


def counts(client, uuid):
    d = client.get(f"/api/series/{uuid}").json()
    return {(e["season_number"], e["episode_number"]): e["watched_count"]
            for s in d["seasons"] for e in s["episodes"]}


def befriend(client, sql):
    """alice et bob deviennent amis (carol existe, sans lien)."""
    sql("INSERT INTO users(username) VALUES ('carol')")
    client.user = ALICE
    assert client.post("/api/friends", json={"username": "Bob"}).json() == {"status": "pending"}
    client.user = BOB
    assert client.post(f"/api/friends/{ALICE}/accept").status_code == 204
    client.user = ALICE


def share(client, tmdb_id=100, align=False):
    """alice invite bob sur la série, bob accepte ; renvoie l'id du partage."""
    client.user = ALICE
    assert client.post("/api/shares", json={"tmdb_id": tmdb_id, "friend_id": BOB}).json() == {"status": "pending"}
    client.user = BOB
    sid = client.get("/api/friends").json()["share_invites"][0]["id"]
    assert client.post(f"/api/shares/{sid}/accept?align={str(align).lower()}").status_code == 200
    client.user = ALICE
    return sid


def watch(client, user, uuid, season, number):
    client.user = user
    assert client.post(f"/api/episodes/{ep(uuid, season, number, user)}/watch").status_code == 204
    client.user = ALICE


def see_all(client, user, uuid, seasons):
    """L'utilisateur a vu ces saisons en entier (avant tout partage)."""
    client.user = user
    for sn in seasons:
        client.post(f"/api/series/{uuid}/seasons/{sn}/mark?watched=true")
    client.user = ALICE


def counts_of(client, user, uuid):
    client.user = user
    c = counts(client, uuid)
    client.user = ALICE
    return c


def test_friend_requests(client, sql):
    sql("INSERT INTO users(username) VALUES ('carol')")
    assert client.post("/api/friends", json={"username": "inconnu"}).status_code == 404
    assert client.post("/api/friends", json={"username": "alice"}).status_code == 400
    assert client.post("/api/friends", json={"username": "bob"}).json() == {"status": "pending"}
    assert client.post("/api/friends", json={"username": "bob"}).status_code == 409
    assert client.get("/api/friends").json()["outgoing"] == [{"user_id": BOB, "username": "bob"}]

    client.user = BOB
    assert client.get("/api/friends").json()["incoming"] == [{"user_id": ALICE, "username": "alice"}]
    # carol ne peut pas accepter une demande qui ne lui est pas adressée
    client.user = CAROL
    assert client.post(f"/api/friends/{ALICE}/accept").status_code == 404
    # bob demande à son tour : vaut acceptation
    client.user = BOB
    assert client.post("/api/friends", json={"username": "alice"}).json() == {"status": "accepted"}
    assert client.get("/api/friends").json()["friends"] == [{"user_id": ALICE, "username": "alice"}]

    assert client.delete(f"/api/friends/{ALICE}").status_code == 204
    assert client.get("/api/friends").json()["friends"] == []


def test_share_needs_friendship(client, sql, monkeypatch):
    make_series(ALICE)
    assert client.post("/api/shares", json={"tmdb_id": 100, "friend_id": BOB}).status_code == 403
    befriend(client, sql)
    monkeypatch.setattr(enrich, "get_api_key", lambda: "clé")
    monkeypatch.setattr(enrich, "fetch_tv_meta", lambda tmdb_id, key: {} if tmdb_id == 999 else
                        {"title": "Pas encore suivie", "poster_path": "/p.jpg"})
    assert client.post("/api/shares", json={"tmdb_id": 999, "friend_id": BOB}).status_code == 404
    # une série pas encore suivie peut être proposée : titre et affiche viennent de TMDB
    assert client.post("/api/shares", json={"tmdb_id": 5, "friend_id": BOB}).json() == {"status": "pending"}
    assert client.post("/api/shares", json={"tmdb_id": 100, "friend_id": BOB}).json() == {"status": "pending"}
    assert client.post("/api/shares", json={"tmdb_id": 100, "friend_id": BOB}).status_code == 409

    client.user = BOB
    invite = client.get("/api/friends").json()["share_invites"]
    assert [(i["title"], i["invited_by"]) for i in invite] == [("Pas encore suivie", "alice"), ("Série 100", "alice")]
    assert client.get("/api/tmdb/tv/100/shares").json() == [
        {"id": invite[1]["id"], "tmdb_id": 100, "title": "Série 100", "poster_path": None,
         "status": "pending", "paused": False, "invited_by": "alice", "ahead": 0,
         "ahead_pass": None,
         "members": [{"user_id": ALICE, "username": "alice", "status": "accepted", "paused": False,
                      "invited_by_me": False, "rewatching": False}]}]


def test_watches_are_copied_both_ways_creating_the_series_if_needed(client, sql):
    a = make_series(ALICE)
    befriend(client, sql)
    share(client)

    # bob ne suit pas la série : sa copie est créée au premier visionnage d'alice
    client.post(f"/api/episodes/{ep(a, 1, 1)}/watch")
    b = db.series_uuid_by_tmdb(BOB, 100)
    assert b and b != a
    assert [s["shared_with"] for s in client.get("/api/series").json()] == [["bob"]]
    client.user = BOB
    assert counts(client, b) == {(1, 1): 1, (1, 2): 0, (1, 3): 0, (2, 1): 0, (2, 2): 0, (2, 3): 0}

    # dans l'autre sens : bob rattrape jusqu'à S01E03
    client.post(f"/api/episodes/{ep(b, 1, 3, BOB)}/catch-up")
    client.user = ALICE
    assert counts(client, a) == {(1, 1): 1, (1, 2): 1, (1, 3): 1, (2, 1): 0, (2, 2): 0, (2, 3): 0}
    # mêmes dates des deux côtés
    q = ("SELECT e.season_number, e.episode_number, w.watched_at FROM watches w "
         "JOIN episodes e ON e.id = w.episode_id WHERE e.series_uuid=? ORDER BY 1, 2")
    assert sql(q, (a,)) == sql(q, (b,))


# ------------------------------------------------ règle des passages : les cas ---

def test_ahead_and_watching_together_leaves_the_friend_a_gap(client, sql):
    """Alice est en S2, Bob en S1E1 ; ils regardent S2E2 ensemble : coché chez Bob,
    dont le « prochain épisode » reste S1E2 (il n'a pas vu la suite)."""
    a = make_series(ALICE)
    b = make_series(BOB)
    see_all(client, ALICE, a, [1])
    watch(client, ALICE, a, 2, 1)
    befriend(client, sql)
    watch(client, BOB, b, 1, 1)
    share(client)

    watch(client, ALICE, a, 2, 2)
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 0, (1, 3): 0, (2, 1): 0, (2, 2): 1, (2, 3): 0}
    client.user = BOB
    nxt = client.get("/api/series").json()[0]["next_episode"]
    assert (nxt["season"], nxt["number"]) == (1, 2)


def test_behind_catching_up_alone_adds_nothing_to_the_friend(client, sql):
    """Bob rattrape seul ce qu'Alice a déjà vu : ni par rattrapage, ni épisode par
    épisode, Alice ne gagne de faux revisionnage."""
    a = make_series(ALICE)
    see_all(client, ALICE, a, [1])          # série pas finie : son passage en cours est le 1er
    befriend(client, sql)
    share(client)

    b = make_series(BOB)
    watch(client, BOB, b, 1, 1)
    watch(client, BOB, b, 1, 2)
    client.user = BOB
    client.post(f"/api/episodes/{ep(b, 1, 3, BOB)}/catch-up")
    assert counts_of(client, ALICE, a) == {(1, 1): 1, (1, 2): 1, (1, 3): 1, (2, 1): 0, (2, 2): 0, (2, 3): 0}
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 1, (1, 3): 1, (2, 1): 0, (2, 2): 0, (2, 3): 0}


def test_rewatching_with_a_newcomer_advances_both(client, sql):
    """Alice a tout vu et recommence avec Bob qui découvre : chacun fait avancer l'autre,
    et un épisode que Bob revoit seul n'ajoute pas de 3e visionnage à Alice."""
    a = make_series(ALICE, seasons={1: 3})
    see_all(client, ALICE, a, [1])
    befriend(client, sql)
    share(client)

    watch(client, ALICE, a, 1, 1)                      # Alice coche : 2e fois pour elle
    b = db.series_uuid_by_tmdb(BOB, 100)
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 0, (1, 3): 0}
    watch(client, BOB, b, 1, 2)                        # Bob coche : le revisionnage d'Alice avance
    assert counts_of(client, ALICE, a) == {(1, 1): 2, (1, 2): 2, (1, 3): 1}
    watch(client, BOB, b, 1, 1)                        # Bob revoit S1E1 seul
    assert counts_of(client, ALICE, a) == {(1, 1): 2, (1, 2): 2, (1, 3): 1}


def test_friend_who_finished_joins_mid_series(client, sql):
    """Alice en est à S1E2 ; Bob a tout vu et la rejoint là où elle en est : chaque
    épisode regardé ensemble lui compte un visionnage de plus, dans les deux sens,
    sans rien recocher en arrière."""
    a = make_series(ALICE, seasons={1: 3, 2: 2})
    b = make_series(BOB, seasons={1: 3, 2: 2})
    watch(client, ALICE, a, 1, 1)
    watch(client, ALICE, a, 1, 2)
    see_all(client, BOB, b, [1, 2])
    befriend(client, sql)
    sid = share(client)                                # invitée par Alice : rien à rattraper pour Bob
    client.user = BOB
    assert client.get("/api/tmdb/tv/100/shares").json()[0]["ahead"] == 0

    watch(client, ALICE, a, 1, 3)                      # Alice coche
    watch(client, BOB, b, 2, 1)                        # Bob coche, depuis chez lui
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 1, (1, 3): 2, (2, 1): 2, (2, 2): 1}
    assert counts_of(client, ALICE, a) == {(1, 1): 1, (1, 2): 1, (1, 3): 1, (2, 1): 1, (2, 2): 0}
    # pour Alice, la série n'est pas un revisionnage : Bob, lui, garde sa série finie
    client.user = BOB
    s = client.get("/api/series").json()[0]
    assert (s["completion"], s["rewatch"]) == (1.0, None)
    # en sens inverse (invitation de Bob), Alice se verrait proposer de « rattraper »
    # tout ce que Bob a vu, ou son revisionnage en cours (rien : il le commence)
    client.user = ALICE
    assert client.get("/api/tmdb/tv/100/shares").json()[0]["ahead"] == 1   # S2E2, vu par Bob seul
    assert sid


def test_both_finished_and_rewatching_together(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    b = make_series(BOB, seasons={1: 2})
    see_all(client, ALICE, a, [1])
    see_all(client, BOB, b, [1])
    befriend(client, sql)
    share(client)
    watch(client, ALICE, a, 1, 1)
    assert counts_of(client, BOB, b) == {(1, 1): 2, (1, 2): 1}
    watch(client, BOB, b, 1, 2)
    assert counts_of(client, ALICE, a) == {(1, 1): 2, (1, 2): 2}


def test_season_and_catch_up_follow_the_pass_rule(client, sql):
    a = make_series(ALICE, seasons={1: 3})
    b = make_series(BOB, seasons={1: 3})
    befriend(client, sql)
    watch(client, BOB, b, 1, 1)                        # vu seul, avant le partage
    share(client)
    client.post(f"/api/series/{a}/seasons/1/mark?watched=true")
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 1, (1, 3): 1}   # S1E1 pas recompté


def test_announced_episodes_do_not_hide_a_finished_series(client, sql):
    """Une saison annoncée (pas encore sortie) ne fait pas croire qu'Alice n'a jamais
    fini la série : quand Bob découvre S1E1, c'est bien un revisionnage pour elle."""
    a = make_series(ALICE, seasons={1: 2, 2: 1}, air_dates={(2, 1): day(30)})
    see_all(client, ALICE, a, [1])
    befriend(client, sql)
    share(client)
    b = make_series(BOB, seasons={1: 2, 2: 1})
    watch(client, BOB, b, 1, 1)
    assert counts_of(client, ALICE, a) == {(1, 1): 2, (1, 2): 1, (2, 1): 0}


def test_specials_are_shared_too(client, sql):
    a = make_series(ALICE, seasons={0: 1, 1: 1})
    befriend(client, sql)
    share(client)
    watch(client, ALICE, a, 1, 1)
    watch(client, ALICE, a, 0, 1)
    assert counts_of(client, BOB, db.series_uuid_by_tmdb(BOB, 100)) == {(0, 1): 1, (1, 1): 1}


# ------------------------------------------------------------- pause ---

def test_pause_lets_each_one_advance_alone(client, sql):
    a = make_series(ALICE, seasons={1: 3})
    b = make_series(BOB, seasons={1: 3})
    befriend(client, sql)
    sid = share(client)

    assert client.post(f"/api/shares/{sid}/pause?paused=true").status_code == 204
    shared = client.get("/api/friends").json()["shared"][0]
    assert shared["paused"] is True
    watch(client, ALICE, a, 1, 1)                      # Alice avance seule
    assert counts_of(client, BOB, b) == {(1, 1): 0, (1, 2): 0, (1, 3): 0}
    assert [s["shared_with"] for s in client.get("/api/series").json()] == [[]]   # pas de tag en pause

    client.user = BOB                                  # la pause est personnelle : Bob n'y peut rien
    assert client.post(f"/api/shares/{sid}/pause?paused=false").status_code == 204
    watch(client, ALICE, a, 1, 2)
    assert counts_of(client, BOB, b) == {(1, 1): 0, (1, 2): 0, (1, 3): 0}
    watch(client, BOB, b, 1, 3)                        # ni dans un sens ni dans l'autre
    assert counts_of(client, ALICE, a)[(1, 3)] == 0

    assert client.post(f"/api/shares/{sid}/pause?paused=false").status_code == 204   # Alice reprend
    watch(client, ALICE, a, 1, 2)
    assert counts_of(client, BOB, b) == {(1, 1): 0, (1, 2): 1, (1, 3): 1}

    client.user = CAROL
    assert client.post(f"/api/shares/{sid}/pause?paused=true").status_code == 404


def test_a_pending_invitation_cannot_be_paused(client, sql):
    make_series(ALICE)
    befriend(client, sql)
    client.post("/api/shares", json={"tmdb_id": 100, "friend_id": BOB})
    client.user = BOB
    sid = client.get("/api/friends").json()["share_invites"][0]["id"]
    assert client.post(f"/api/shares/{sid}/pause").status_code == 404


# ---------------------------------------------------- mise au niveau ---

def test_align_on_acceptance(client, sql):
    """Bob, en retard, accepte en se mettant au niveau d'Alice : ce qu'il avait vu n'est
    pas recompté, et rien n'est recopié chez Alice."""
    a = make_series(ALICE)
    see_all(client, ALICE, a, [1])
    watch(client, ALICE, a, 2, 1)
    b = make_series(BOB)
    watch(client, BOB, b, 1, 1)
    befriend(client, sql)

    client.post("/api/shares", json={"tmdb_id": 100, "friend_id": BOB})
    client.user = BOB
    invite = client.get("/api/friends").json()["share_invites"][0]
    assert invite["ahead"] == 3                        # S1E2, S1E3, S2E1
    assert client.post(f"/api/shares/{invite['id']}/accept?align=true").json() == {"added": 3}
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 1, (1, 3): 1, (2, 1): 1, (2, 2): 0, (2, 3): 0}
    assert counts_of(client, ALICE, a) == {(1, 1): 1, (1, 2): 1, (1, 3): 1, (2, 1): 1, (2, 2): 0, (2, 3): 0}
    client.user = BOB
    assert client.get("/api/tmdb/tv/100/shares").json()[0]["ahead"] == 0


def test_align_later_and_without_anything_to_catch_up(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    befriend(client, sql)
    sid = share(client)                                # accepté sans mise au niveau
    client.user = BOB
    assert client.post(f"/api/shares/{sid}/align").json() == {"added": 0}   # Alice n'a rien vu
    see_all(client, ALICE, a, [1])                     # (recopié chez Bob : partage actif)
    client.user = BOB
    assert client.post(f"/api/shares/{sid}/align").json() == {"added": 0}
    # Bob ne suit pas la série et Alice si : la mise au niveau crée sa copie
    client.user = ALICE
    client.post(f"/api/shares/{sid}/pause?paused=true")
    b = db.series_uuid_by_tmdb(BOB, 100)
    client.user = BOB
    client.delete(f"/api/series/{b}/seasons/1/watch")  # Bob retire tout : sa copie disparaît
    assert db.series_uuid_by_tmdb(BOB, 100) is None
    assert client.post(f"/api/shares/{sid}/align").json() == {"added": 2}
    assert counts_of(client, BOB, db.series_uuid_by_tmdb(BOB, 100)) == {(1, 1): 1, (1, 2): 1}
    client.user = CAROL
    assert client.post(f"/api/shares/{sid}/align").status_code == 404


def test_removals_stay_individual_and_ending_the_share_stops_copies(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    befriend(client, sql)
    sid = share(client)
    client.post(f"/api/episodes/{ep(a, 1, 1)}/watch")
    b = db.series_uuid_by_tmdb(BOB, 100)

    client.delete(f"/api/episodes/{ep(a, 1, 1)}/watches")   # alice retire : rien chez bob
    client.user = BOB
    assert counts(client, b) == {(1, 1): 1, (1, 2): 0}

    assert client.delete(f"/api/shares/{sid}").status_code == 204
    client.post(f"/api/episodes/{ep(b, 1, 2, BOB)}/watch")
    # alice avait tout retiré (série sortie de son suivi) : le partage arrêté, rien n'est recréé
    assert db.series_uuid_by_tmdb(ALICE, 100) is None


def test_unfriending_ends_shares(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    befriend(client, sql)
    share(client)
    client.delete(f"/api/friends/{BOB}")
    assert client.get("/api/friends").json()["shared"] == []
    client.post(f"/api/episodes/{ep(a, 1, 1)}/watch")
    assert db.series_uuid_by_tmdb(BOB, 100) is None


def test_strangers_cannot_end_a_share(client, sql):
    make_series(ALICE)
    befriend(client, sql)
    sid = share(client)
    client.user = CAROL
    assert client.delete(f"/api/shares/{sid}").status_code == 404


def test_marking_the_whole_series_is_shared_without_recounting(client, sql):
    a = make_series(ALICE, seasons={1: 2, 2: 1})
    b = make_series(BOB, seasons={1: 2, 2: 1})
    befriend(client, sql)
    watch(client, BOB, b, 1, 1)
    share(client)
    assert client.post(f"/api/series/{a}/mark-all").json()["added"] == 3
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 1, (2, 1): 1}


def test_rewatching_the_whole_series_together(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    b = make_series(BOB, seasons={1: 2})
    see_all(client, ALICE, a, [1])
    see_all(client, BOB, b, [1])
    befriend(client, sql)
    share(client)
    client.post(f"/api/series/{a}/rewatch")
    assert counts_of(client, BOB, b) == {(1, 1): 2, (1, 2): 2}
    client.delete(f"/api/series/{a}/watches")            # retrait : personnel
    assert counts_of(client, BOB, b) == {(1, 1): 2, (1, 2): 2}


# ------------------------------------------------------------- groupes ---

DAVE = 4


def friends(client, sql, *pairs):
    """Crée carol et dave puis rend amies les paires données (ids)."""
    sql("INSERT INTO users(username) VALUES ('carol')")
    sql("INSERT INTO users(username) VALUES ('dave')")
    for a, b in pairs:
        sql("INSERT INTO friendships(requester_id, addressee_id, status) VALUES (?,?,'accepted')", (a, b))


def invite(client, by, friend, tmdb_id=100):
    client.user = by
    r = client.post("/api/shares", json={"tmdb_id": tmdb_id, "friend_id": friend})
    client.user = ALICE
    return r.json()["status"] if r.status_code == 200 else r.status_code


def join(client, user, align=False):
    client.user = user
    gid = client.get("/api/friends").json()["share_invites"][0]["id"]
    r = client.post(f"/api/shares/{gid}/accept?align={str(align).lower()}")
    client.user = ALICE
    return gid, r


def group_of(client, user, tmdb_id=100):
    client.user = user
    g = [x for x in client.get(f"/api/tmdb/tv/{tmdb_id}/shares").json() if x["status"] == "accepted"]
    client.user = ALICE
    return g[0] if g else None


def test_a_group_of_three_keeps_everyone_in_sync(client, sql):
    """Bob n'est pas ami avec Carol : dans le groupe d'Alice, ce que chacun coche
    arrive chez les deux autres, sans doublon."""
    a = make_series(ALICE, seasons={1: 3})
    b = make_series(BOB, seasons={1: 3})
    friends(client, sql, (ALICE, BOB), (ALICE, CAROL))
    assert invite(client, ALICE, BOB) == "pending"
    assert invite(client, ALICE, CAROL) == "pending"
    gid, r = join(client, BOB)
    assert r.status_code == 200
    assert join(client, CAROL)[0] == gid                # un seul groupe

    watch(client, BOB, b, 1, 1)
    c = db.series_uuid_by_tmdb(CAROL, 100)              # copie créée chez Carol
    assert counts_of(client, ALICE, a) == {(1, 1): 1, (1, 2): 0, (1, 3): 0}
    assert counts_of(client, CAROL, c) == {(1, 1): 1, (1, 2): 0, (1, 3): 0}   # Bob → Carol, sans être amis
    watch(client, CAROL, c, 1, 2)
    assert counts_of(client, ALICE, a) == {(1, 1): 1, (1, 2): 1, (1, 3): 0}
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 1, (1, 3): 0}
    client.user = BOB
    assert client.get("/api/series").json()[0]["shared_with"] == ["alice", "carol"]
    members = group_of(client, ALICE)["members"]
    assert [(m["username"], m["status"]) for m in members] == [("bob", "accepted"), ("carol", "accepted")]


def test_any_member_can_invite_their_own_friends(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    friends(client, sql, (ALICE, BOB), (BOB, DAVE))
    invite(client, ALICE, BOB)
    join(client, BOB)
    assert invite(client, BOB, DAVE) == "pending"       # Dave est ami de Bob, pas d'Alice
    client.user = DAVE
    inv = client.get("/api/friends").json()["share_invites"][0]
    assert inv["invited_by"] == "bob"
    assert [m["username"] for m in inv["members"]] == ["alice", "bob"]
    join(client, DAVE)
    watch(client, ALICE, a, 1, 1)
    assert counts_of(client, DAVE, db.series_uuid_by_tmdb(DAVE, 100)) == {(1, 1): 1, (1, 2): 0}
    # Alice ne peut pas inviter Dave elle-même (pas amis)
    assert invite(client, ALICE, DAVE) == 403


def test_one_group_per_series(client, sql):
    make_series(ALICE)
    make_series(CAROL)
    friends(client, sql, (ALICE, BOB), (CAROL, BOB), (ALICE, CAROL))
    invite(client, ALICE, BOB)
    join(client, BOB)
    assert invite(client, ALICE, BOB) == 409            # déjà dans le groupe
    assert invite(client, BOB, ALICE) == 409
    assert invite(client, CAROL, BOB) == 409            # Bob a déjà son groupe pour cette série
    # Bob invite Carol : elle rejoint le même groupe, pas un second
    assert invite(client, BOB, CAROL) == "pending"
    assert join(client, CAROL)[1].status_code == 200
    assert len(group_of(client, ALICE)["members"]) == 2
    assert sql("SELECT COUNT(*) FROM watch_groups") == [(1,)]


def test_accepting_a_second_group_is_refused(client, sql):
    """Alice, invitée par Carol, crée entre-temps son propre groupe : elle doit le
    quitter avant de pouvoir rejoindre celui de Carol."""
    make_series(ALICE)
    make_series(CAROL)
    friends(client, sql, (ALICE, BOB), (ALICE, CAROL))
    invite(client, CAROL, ALICE)
    invite(client, ALICE, BOB)                          # Alice crée son groupe avec Bob
    client.user = ALICE
    invites = client.get("/api/friends").json()["share_invites"]
    assert [i["invited_by"] for i in invites] == ["carol"]
    r = client.post(f"/api/shares/{invites[0]['id']}/accept")
    assert r.status_code == 409 and "quitte" in r.json()["detail"]
    # une fois son groupe quitté, elle peut rejoindre Carol (son autre invitation tombe)
    client.delete(f"/api/shares/{group_of(client, ALICE)['id']}")
    client.user = ALICE
    assert client.post(f"/api/shares/{invites[0]['id']}/accept").status_code == 200
    assert [m["username"] for m in group_of(client, ALICE)["members"]] == ["carol"]


def test_invitation_from_a_friend_counts_as_acceptance(client, sql):
    make_series(ALICE)
    friends(client, sql, (ALICE, BOB))
    invite(client, ALICE, BOB)
    assert invite(client, BOB, ALICE) == "accepted"     # Bob l'invite à son tour : il rejoint
    assert group_of(client, BOB)["members"][0]["username"] == "alice"


def test_leaving_keeps_the_others_together(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    b = make_series(BOB, seasons={1: 2})
    friends(client, sql, (ALICE, BOB), (ALICE, CAROL))
    invite(client, ALICE, BOB)
    invite(client, ALICE, CAROL)
    gid, _ = join(client, BOB)
    join(client, CAROL)
    client.user = ALICE
    assert client.delete(f"/api/shares/{gid}").status_code == 204   # Alice part
    watch(client, BOB, b, 1, 1)
    c = db.series_uuid_by_tmdb(CAROL, 100)
    assert counts_of(client, CAROL, c) == {(1, 1): 1, (1, 2): 0}    # Bob et Carol continuent
    assert counts_of(client, ALICE, a) == {(1, 1): 0, (1, 2): 0}    # plus rien pour Alice
    client.user = CAROL
    assert client.delete(f"/api/shares/{gid}").status_code == 204   # dernier duo : le groupe s'éteint
    assert sql("SELECT COUNT(*) FROM watch_groups") == [(0,)]


def test_cancelling_an_invitation_and_lonely_groups(client, sql):
    make_series(ALICE)
    friends(client, sql, (ALICE, BOB), (ALICE, CAROL))
    invite(client, ALICE, BOB)
    invite(client, ALICE, CAROL)
    gid = group_of(client, ALICE)["id"]
    client.user = BOB
    assert client.delete(f"/api/shares/{gid}/members/{CAROL}").status_code == 404   # pas son invitation
    client.user = ALICE
    assert client.delete(f"/api/shares/{gid}/members/{CAROL}").status_code == 204
    assert [m["username"] for m in group_of(client, ALICE)["members"]] == ["bob"]
    client.user = BOB                                   # Bob refuse : plus personne, groupe dissous
    assert client.delete(f"/api/shares/{gid}").status_code == 204
    assert sql("SELECT COUNT(*) FROM watch_groups") == [(0,)]


def test_unfriending_only_ends_a_duo(client, sql):
    make_series(ALICE)
    friends(client, sql, (ALICE, BOB), (ALICE, CAROL))
    invite(client, ALICE, BOB)
    invite(client, ALICE, CAROL)
    gid, _ = join(client, BOB)
    join(client, CAROL)
    client.delete(f"/api/friends/{BOB}")                # groupe à trois : il continue
    assert [m["username"] for m in group_of(client, ALICE)["members"]] == ["bob", "carol"]
    client.user = CAROL
    client.delete(f"/api/shares/{gid}")                 # Carol part : reste Alice et Bob
    client.user = ALICE
    assert [m["username"] for m in group_of(client, ALICE)["members"]] == ["bob"]
    sql("INSERT INTO friendships(requester_id, addressee_id, status) VALUES (?,?,'accepted')", (ALICE, BOB))
    client.delete(f"/api/friends/{BOB}")                # plus qu'un duo : il s'arrête
    assert group_of(client, ALICE) is None


def test_pending_invitations_fall_when_unfriending(client, sql):
    make_series(ALICE)
    friends(client, sql, (ALICE, BOB))
    invite(client, ALICE, BOB)
    client.delete(f"/api/friends/{BOB}")
    client.user = BOB
    assert client.get("/api/friends").json()["share_invites"] == []
    assert sql("SELECT COUNT(*) FROM watch_groups") == [(0,)]


def test_pause_in_a_group_only_concerns_the_paused_member(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    friends(client, sql, (ALICE, BOB), (ALICE, CAROL))
    invite(client, ALICE, BOB)
    invite(client, ALICE, CAROL)
    gid, _ = join(client, BOB)
    join(client, CAROL)
    client.user = CAROL
    client.post(f"/api/shares/{gid}/pause?paused=true")
    watch(client, ALICE, a, 1, 1)
    assert db.series_uuid_by_tmdb(CAROL, 100) is None   # Carol ne reçoit rien
    assert counts_of(client, BOB, db.series_uuid_by_tmdb(BOB, 100)) == {(1, 1): 1, (1, 2): 0}
    client.user = BOB
    assert client.get("/api/series").json()[0]["shared_with"] == ["alice"]   # Carol en pause : pas de tag
    assert [m["paused"] for m in group_of(client, BOB)["members"]] == [False, True]


def test_align_with_the_whole_group(client, sql):
    """Rattraper : tout ce qu'au moins un autre membre a vu et que je n'ai jamais vu."""
    a = make_series(ALICE, seasons={1: 3})
    b = make_series(BOB, seasons={1: 3})
    friends(client, sql, (ALICE, BOB), (ALICE, CAROL))
    watch(client, ALICE, a, 1, 1)
    watch(client, BOB, b, 1, 2)
    invite(client, ALICE, BOB)
    join(client, BOB)
    invite(client, ALICE, CAROL)
    client.user = CAROL
    assert client.get("/api/friends").json()["share_invites"][0]["ahead"] == 2
    _, r = join(client, CAROL, align=True)
    assert r.json() == {"added": 2}
    assert counts_of(client, CAROL, db.series_uuid_by_tmdb(CAROL, 100)) == {(1, 1): 1, (1, 2): 1, (1, 3): 0}
    assert counts_of(client, ALICE, a) == {(1, 1): 1, (1, 2): 0, (1, 3): 0}   # rien recopié


def test_existing_pair_shares_become_groups(tmp_path, monkeypatch):
    """Migration 1.13 → groupes : Alice–Bob et Alice–Carol (acceptés) forment un groupe
    à trois ; l'invitation en attente de Dave rejoint celui d'Alice."""
    import sqlite3
    from src.db import connection
    path = str(tmp_path / "old.db")
    monkeypatch.setattr(connection, "DB_PATH", path)
    conn = sqlite3.connect(path)
    conn.executescript("""
        CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT);
        INSERT INTO users(username) VALUES ('alice'), ('bob'), ('carol'), ('dave');
        CREATE TABLE shared_series (id INTEGER PRIMARY KEY AUTOINCREMENT, tmdb_id INTEGER NOT NULL,
            inviter_id INTEGER NOT NULL, invitee_id INTEGER NOT NULL, status TEXT NOT NULL,
            title TEXT, poster_path TEXT, paused INTEGER DEFAULT 0, created_at TEXT);
        INSERT INTO shared_series(tmdb_id, inviter_id, invitee_id, status, title, paused) VALUES
            (100, 1, 2, 'accepted', 'Série 100', 1),
            (100, 1, 3, 'accepted', 'Série 100', 0),
            (100, 1, 4, 'pending',  'Série 100', 0),
            (200, 2, 3, 'pending',  'Série 200', 0);
    """)
    conn.commit(); conn.close()
    db.init_db()
    db.init_db()                                        # idempotent
    conn = sqlite3.connect(path)
    rows = conn.execute("SELECT g.tmdb_id, m.user_id, m.status, m.paused, m.invited_by FROM watch_groups g "
                        "JOIN watch_group_members m ON m.group_id = g.id ORDER BY 1, 2").fetchall()
    assert conn.execute("SELECT COUNT(*) FROM watch_groups").fetchone()[0] == 2
    assert not conn.execute("SELECT 1 FROM sqlite_master WHERE name='shared_series'").fetchone()
    conn.close()
    assert rows == [
        (100, 1, "accepted", 0, None),                  # un partage actif sur deux : pas en pause
        (100, 2, "accepted", 1, None),                  # son seul partage était en pause
        (100, 3, "accepted", 0, None),
        (100, 4, "pending", 0, 1),
        (200, 2, "accepted", 0, None),
        (200, 3, "pending", 0, 2),
    ]


# --------------------------------------------- écran pas encore actualisé ---

def test_ticking_an_episode_already_received_from_the_group(client, sql):
    """Alice coche E1 ; Bob, dont l'écran montre encore E1 non vu, le coche aussi :
    pas de faux revisionnage chez Bob (le clic voulait dire « vu », c'est déjà le cas)."""
    a = make_series(ALICE, seasons={1: 3})
    b = make_series(BOB, seasons={1: 3})
    befriend(client, sql)
    share(client)
    watch(client, ALICE, a, 1, 1)
    client.user = BOB
    assert client.post(f"/api/episodes/{ep(b, 1, 1, BOB)}/watch?expected=0").status_code == 204
    assert counts_of(client, BOB, b)[(1, 1)] == 1
    # « Revu » sur un écran à jour reste possible
    client.user = BOB
    client.post(f"/api/episodes/{ep(b, 1, 1, BOB)}/watch?expected=1")
    assert counts_of(client, BOB, b)[(1, 1)] == 2


def test_next_episode_button_on_a_stale_card(client, sql):
    """La carte de Bob affiche encore « S01E01 » alors qu'Alice vient de le cocher :
    le bouton ne doit pas cocher S01E02 à la place."""
    a = make_series(ALICE, seasons={1: 3})
    b = make_series(BOB, seasons={1: 3})
    befriend(client, sql)
    share(client)
    client.user = BOB
    shown = client.get("/api/series").json()[0]["next_episode"]["episode_id"]   # S01E01
    watch(client, ALICE, a, 1, 1)
    client.user = BOB
    assert client.post(f"/api/series/{b}/next?episode_id={shown}").status_code == 204
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 0, (1, 3): 0}


def test_rewatching_a_season_or_series_on_a_stale_screen(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    b = make_series(BOB, seasons={1: 2})
    see_all(client, ALICE, a, [1])
    see_all(client, BOB, b, [1])
    befriend(client, sql)
    share(client)
    client.post(f"/api/series/{a}/seasons/1/rewatch?expected=1")       # Alice relance la saison
    assert counts_of(client, BOB, b) == {(1, 1): 2, (1, 2): 2}
    client.user = BOB                                                  # Bob voyait encore « vue 1 fois »
    client.post(f"/api/series/{b}/seasons/1/rewatch?expected=1")
    client.post(f"/api/series/{b}/rewatch?expected=1")
    assert counts_of(client, BOB, b) == {(1, 1): 2, (1, 2): 2}


def test_ticking_from_a_stale_preview_after_the_group_created_the_series(client, sql, monkeypatch):
    """Bob regarde l'aperçu de la série (pas encore suivie) ; Alice coche E1, ce qui crée
    sa copie ; Bob, sans recharger, coche E1 depuis l'aperçu : 1 visionnage, pas 2."""
    a = make_series(ALICE, seasons={1: 3})
    befriend(client, sql)
    share(client)
    monkeypatch.setattr(enrich, "get_api_key", lambda: "clé")
    monkeypatch.setattr(enrich, "fetch_tv_meta", lambda tmdb_id, key: {"title": "Série 100"})
    monkeypatch.setattr(enrich, "fetch_tv_structure", lambda tmdb_id, key: [
        {"season_number": 1, "episodes": [{"episode_number": n, "name": None, "runtime": None,
                                           "air_date": None} for n in (1, 2, 3)]}])
    watch(client, ALICE, a, 1, 1)                      # crée la copie de Bob, E1 coché
    client.user = BOB
    uuid = client.post("/api/tmdb/tv/100/track", json={"mark_season": 1, "mark_number": 1}).json()["uuid"]
    assert counts_of(client, BOB, uuid) == {(1, 1): 1, (1, 2): 0, (1, 3): 0}


def test_join_a_rewatch_where_it_stands(client, sql):
    """Alice a fini la série et la revoit (S1E1–E2 revus) ; Bob la découvre. Il peut
    rattraper tout ce qu'Alice a vu, ou seulement son visionnage en cours."""
    a = make_series(ALICE, seasons={1: 3, 2: 2})
    see_all(client, ALICE, a, [1, 2])
    watch(client, ALICE, a, 1, 1)
    watch(client, ALICE, a, 1, 2)
    befriend(client, sql)
    invite(client, ALICE, BOB)
    client.user = BOB
    g = client.get("/api/friends").json()["share_invites"][0]
    assert (g["ahead"], g["ahead_pass"], g["members"][0]["rewatching"]) == (5, 2, True)

    client.user = BOB
    assert client.post(f"/api/shares/{g['id']}/accept?align=true&current_pass=true").json() == {"added": 2}
    b = db.series_uuid_by_tmdb(BOB, 100)
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 1, (1, 3): 0, (2, 1): 0, (2, 2): 0}
    assert counts_of(client, ALICE, a) == {(1, 1): 2, (1, 2): 2, (1, 3): 1, (2, 1): 1, (2, 2): 1}

    # ensuite, chacun fait avancer l'autre
    watch(client, ALICE, a, 1, 3)
    watch(client, BOB, b, 2, 1)
    assert counts_of(client, BOB, b) == {(1, 1): 1, (1, 2): 1, (1, 3): 1, (2, 1): 1, (2, 2): 0}
    assert counts_of(client, ALICE, a) == {(1, 1): 2, (1, 2): 2, (1, 3): 2, (2, 1): 2, (2, 2): 1}
    g = group_of(client, BOB)
    assert (g["ahead"], g["ahead_pass"]) == (1, 0)      # S2E2 : vu par Alice au 1er passage seulement
    # et tout rattraper reste possible plus tard
    client.user = BOB
    assert client.post(f"/api/shares/{g['id']}/align").json() == {"added": 1}


def test_ahead_pass_only_when_someone_rewatches(client, sql):
    a = make_series(ALICE, seasons={1: 2})
    watch(client, ALICE, a, 1, 1)
    befriend(client, sql)
    invite(client, ALICE, BOB)
    client.user = BOB
    g = client.get("/api/friends").json()["share_invites"][0]
    assert (g["ahead"], g["ahead_pass"], g["members"][0]["rewatching"]) == (1, None, False)
    # current_pass sans revisionnage : même résultat que tout rattraper
    assert client.post(f"/api/shares/{g['id']}/accept?align=true&current_pass=true").json() == {"added": 1}


def test_rewatch_not_started_offers_nothing_of_the_current_pass(client, sql):
    """Alice a fini la série, sans rien revoir encore : rattraper son visionnage en
    cours ne marque rien (Bob part du début avec elle)."""
    a = make_series(ALICE, seasons={1: 2})
    see_all(client, ALICE, a, [1])
    befriend(client, sql)
    invite(client, ALICE, BOB)
    client.user = BOB
    g = client.get("/api/friends").json()["share_invites"][0]
    assert (g["ahead"], g["ahead_pass"]) == (2, 0)
