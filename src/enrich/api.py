"""Recherche TMDB et récupération de structure / durées / affiches (nouveaux titres)."""
from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor

from .client import details, find_by_external, get_json


def search_titles(query: str, key: str | None) -> list[dict]:
    """Recherche multi (séries + films). Renvoie une liste normalisée triée par popularité."""
    if not key or not query.strip():
        return []
    data = get_json("/search/multi", key, query=query, language="fr-FR") or {}
    out = [{**_listed(res, res["media_type"]), "popularity": res.get("popularity", 0)}
           for res in data.get("results", []) if res.get("media_type") in ("tv", "movie")]
    out.sort(key=lambda x: x["popularity"], reverse=True)
    return out[:12]


def _listed(res: dict, media: str) -> dict:
    """Titre d'une liste TMDB (recherche, tendances), sous la forme commune du front."""
    date = res.get("first_air_date") or res.get("release_date") or ""
    return {
        "media_type": media,
        "tmdb_id": res.get("id"),
        "title": res.get("name") or res.get("title"),
        "year": date[:4] if date else None,
        "overview": (res.get("overview") or "")[:180],
        "poster_path": res.get("poster_path"),
    }


def fetch_trending(media: str, key: str | None, window: str = "week") -> list[dict]:
    """Tendances TMDB pour la vitrine publique (media = 'tv' | 'movie')."""
    if not key or media not in ("tv", "movie") or window not in ("day", "week"):
        return []
    data = get_json(f"/trending/{media}/{window}", key, language="fr-FR") or {}
    # vitrine → on ne garde que ce qui a une affiche
    return [_listed(res, media) for res in data.get("results", []) if res.get("poster_path")][:18]


# Cache court des appels TMDB d'une série : l'aperçu lit toutes les saisons, puis
# cocher un premier épisode (qui ajoute la série au suivi) les relit aussitôt, de même
# que les miniatures de la page suivante. Sans ce cache, ces relectures coûtaient
# plusieurs secondes sur une longue série. 10 min : un nouvel épisode annoncé
# apparaît au pire avec ce retard.
_TTL = 600
_seasons: dict[tuple[int, int], tuple[float, list[dict]]] = {}
_tv_details: dict[int, tuple[float, dict]] = {}


def _fresh(entry):
    return entry is not None and time.time() - entry[0] < _TTL


def _tv(tmdb_id: int, key: str) -> dict | None:
    """Fiche TMDB d'une série (gardée 10 min ; un échec n'est pas mis en cache)."""
    hit = _tv_details.get(tmdb_id)
    if _fresh(hit):
        return hit[1]
    det = details(key, tmdb_id, "tv")
    if det:
        _tv_details[tmdb_id] = (time.time(), det)
    return det


def fetch_season_episodes(tmdb_id: int, season_number: int, key: str,
                          fallback_runtime: int | None = None) -> list[dict] | None:
    """Épisodes d'une saison TMDB : [{'episode_number','name','runtime','air_date','still_path'}, ...].

    ``air_date`` vaut '' quand TMDB annonce l'épisode sans date de sortie.
    Renvoie None si la saison n'a pas pu être lue (un échec n'est pas mis en cache).
    """
    hit = _seasons.get((tmdb_id, season_number))
    if _fresh(hit):
        eps = hit[1]
    else:
        data = get_json(f"/tv/{tmdb_id}/season/{season_number}", key, language="fr-FR")
        if data is None:
            return None
        eps = [
            {"episode_number": e.get("episode_number"), "name": e.get("name"),
             "runtime": e.get("runtime"), "air_date": e.get("air_date") or "",
             "still_path": e.get("still_path")}
            for e in data.get("episodes", [])
            if e.get("episode_number") is not None
        ]
        _seasons[(tmdb_id, season_number)] = (time.time(), eps)
    return [{**e, "runtime": e["runtime"] or fallback_runtime} for e in eps]


def fetch_tv_structure(tmdb_id: int, key: str) -> list[dict]:
    """Saisons + épisodes (avec durée et date de sortie) d'une série TMDB.

    Renvoie [{'season_number': n, 'episodes': [{'episode_number','name','runtime','air_date'}, ...]}, ...]
    (les saisons spéciales, numéro 0, sont incluses). Les saisons sont lues en
    parallèle : une série de 12 saisons ne coûte plus 12 allers-retours successifs.
    """
    det = _tv(tmdb_id, key)
    if not det:
        return []
    fallback = (det.get("episode_run_time") or [None])[0]
    numbers = [s["season_number"] for s in det.get("seasons", []) if s.get("season_number") is not None]
    with ThreadPoolExecutor(max_workers=6) as pool:
        fetched = list(pool.map(lambda sn: fetch_season_episodes(tmdb_id, sn, key, fallback), numbers))
    return [{"season_number": sn, "episodes": eps} for sn, eps in zip(numbers, fetched) if eps]


def _genre_ids(det: dict) -> list[int]:
    return [g["id"] for g in det.get("genres") or [] if g.get("id") is not None]


def fetch_genre_ids(tmdb_id: int, media: str, key: str) -> list[int] | None:
    """Identifiants de genre d'un titre (media : 'tv' | 'movie'), ou None si TMDB ne répond pas."""
    det = details(key, tmdb_id, media)
    return None if det is None else _genre_ids(det)


def fetch_tv_meta(tmdb_id: int, key: str) -> dict:
    """Métadonnées d'une série : titre, affiche, synopsis, nb saisons/épisodes."""
    det = _tv(tmdb_id, key) or {}
    return {
        "title": det.get("name"),
        "poster_path": det.get("poster_path"),
        "overview": det.get("overview") or "",
        "n_seasons": det.get("number_of_seasons"),
        "n_episodes": det.get("number_of_episodes"),
        "first_air_date": det.get("first_air_date"),
        "year": _year_int(det.get("first_air_date")),
        "genre_ids": _genre_ids(det),
    }


def fetch_movie_meta(tmdb_id: int, key: str) -> dict:
    det = details(key, tmdb_id, "movie") or {}
    return {
        "title": det.get("title"),
        "year": _year_int(det.get("release_date")),
        "runtime": det.get("runtime"),
        "poster_path": det.get("poster_path"),
        "genre_ids": _genre_ids(det),
    }


def fetch_poster(tmdb_id: int, media: str, key: str) -> str | None:
    """Chemin d'affiche TMDB (ex. '/abc.jpg'), ou None si indisponible."""
    det = details(key, tmdb_id, media)
    return det.get("poster_path") if det else None


def fetch_series_updates(tmdb_id: int, key: str) -> dict:
    """Détails « vivants » d'une série : nb d'épisodes total, statut, prochain épisode à venir."""
    det = get_json(f"/tv/{tmdb_id}", key, language="fr-FR")
    if det is None:
        return {}
    return {
        "number_of_episodes": det.get("number_of_episodes") or 0,
        "status": det.get("status"),
        "next_episode_to_air": det.get("next_episode_to_air"),
        "last_episode_to_air": det.get("last_episode_to_air"),
        "genre_ids": _genre_ids(det),
        "seasons": [s["season_number"] for s in det.get("seasons", []) if s.get("season_number") is not None],
    }


def fetch_watch_providers(media: str, tmdb_id: int, key: str, country: str = "FR") -> dict:
    """Plateformes de visionnage (JustWatch via TMDB) pour un pays. media : 'tv' | 'movie'."""
    empty = {"flatrate": [], "free": [], "ads": [], "rent": [], "buy": [], "link": None}
    data = get_json(f"/{media}/{tmdb_id}/watch/providers", key)
    if data is None:
        return empty
    fr = data.get("results", {}).get(country, {})

    def norm(cat):
        return [{"name": p["provider_name"], "logo_path": p.get("logo_path")} for p in fr.get(cat, [])]

    return {
        "flatrate": norm("flatrate"), "free": norm("free"), "ads": norm("ads"),
        "rent": norm("rent"), "buy": norm("buy"), "link": fr.get("link"),
    }


def resolve_tmdb_id(imdb_id, tvdb_id, media: str, key: str) -> int | None:
    """Trouve l'ID TMDB d'un titre depuis ses identifiants externes."""
    found = None
    if imdb_id:
        found = find_by_external(key, str(imdb_id), "imdb_id", media)
    if not found and tvdb_id:
        found = find_by_external(key, str(tvdb_id), "tvdb_id", media)
    return found["id"] if found else None


# Mots-clés TMDB qui décrivent la forme d'une œuvre, pas son contenu : ils ne disent
# rien d'un goût et rapprocheraient à tort des titres sans rapport.
_NOISE_KEYWORDS = {
    "aftercreditsstinger", "duringcreditsstinger", "sequel", "prequel", "remake", "reboot",
    "spin off", "miniseries", "anthology", "woman director", "live action remake",
}


def fetch_features(media: str, tmdb_id: int, key: str) -> dict | None:
    """Caractéristiques d'un titre pour les recommandations : identifiants TMDB de ses
    genres, mots-clés, acteurs principaux et créateurs. None si TMDB ne répond pas."""
    det = get_json(f"/{media}/{tmdb_id}", key, append_to_response="keywords,credits")
    if det is None:
        return None
    keywords = det.get("keywords") or {}
    keywords = keywords.get("results") or keywords.get("keywords") or []  # séries / films
    credits = det.get("credits") or {}
    crew = [c for c in credits.get("crew", []) if c.get("job") == "Director"] + (det.get("created_by") or [])
    return {
        "genre": _genre_ids(det),
        "keyword": [k["id"] for k in keywords if k.get("name") not in _NOISE_KEYWORDS][:20],
        "cast": [c["id"] for c in credits.get("cast", [])[:5]],
        "crew": [c["id"] for c in crew[:3]],
    }


def fetch_recommendations(media: str, tmdb_id: int, key: str) -> list[dict]:
    """Titres que TMDB rapproche de celui-ci (même type), normalisés. Liste vide en cas d'échec."""
    data = get_json(f"/{media}/{tmdb_id}/recommendations", key, language="fr-FR") or {}
    out = []
    for res in data.get("results", []):
        date = res.get("first_air_date") or res.get("release_date") or ""
        out.append({
            "tmdb_id": res.get("id"),
            "title": res.get("name") or res.get("title"),
            "year": date[:4] or None,
            "overview": (res.get("overview") or "")[:180],
            "poster_path": res.get("poster_path"),
            "vote_average": res.get("vote_average") or 0,
            "vote_count": res.get("vote_count") or 0,
        })
    return out


def _year(date: str | None) -> str | None:
    return (date or "")[:4] or None


def _year_int(date: str | None) -> int | None:
    """'2019-05-01' → 2019 (None si la date est absente ou illisible)."""
    y = (date or "")[:4]
    return int(y) if y.isdigit() else None


def _trailer(videos: list[dict]) -> str | None:
    """Clé YouTube de la bande-annonce : en français si elle existe, sinon en anglais."""
    trailers = [v for v in videos if v.get("site") == "YouTube" and v.get("type") == "Trailer"]
    for lang in ("fr", "en", None):
        for v in trailers:
            if lang is None or v.get("iso_639_1") == lang:
                return v.get("key")
    return None


def _cast_member(name: str | None, character: str | None, profile_path: str | None) -> dict:
    # TMDB laisse les rôles en anglais : « (voice) » est la seule mention courante à traduire
    return {"name": name, "character": (character or "").replace("(voice)", "(voix)") or None,
            "profile_path": profile_path}


def fetch_movie_page(tmdb_id: int, key: str) -> dict | None:
    """Tout ce qu'affiche la page d'un film, en deux appels TMDB au plus (fiche avec
    casting, vidéos et films proches ; puis la saga s'il appartient à une collection).
    None si la fiche ne répond pas."""
    det = get_json(f"/movie/{tmdb_id}", key, language="fr-FR",
                   append_to_response="credits,videos,recommendations", include_video_language="fr,en")
    if det is None:
        return None

    credits = det.get("credits") or {}
    page = {
        "title": det.get("title"),
        "year": _year_int(det.get("release_date")),
        "release_date": det.get("release_date") or None,
        "runtime": det.get("runtime"),
        "poster_path": det.get("poster_path"),
        "backdrop_path": det.get("backdrop_path"),
        "overview": det.get("overview") or None,
        "tagline": det.get("tagline") or None,
        "genre_ids": _genre_ids(det),
        "vote_average": det.get("vote_average") or None,
        "vote_count": det.get("vote_count") or 0,
        "directors": [c["name"] for c in credits.get("crew", []) if c.get("job") == "Director"][:3],
        "cast": [_cast_member(c.get("name"), c.get("character"), c.get("profile_path"))
                 for c in credits.get("cast", [])[:12]],
        "trailer_key": _trailer((det.get("videos") or {}).get("results", [])),
        "similar": [{"tmdb_id": m.get("id"), "title": m.get("title"), "year": _year(m.get("release_date")),
                     "poster_path": m.get("poster_path")}
                    for m in (det.get("recommendations") or {}).get("results", []) if m.get("poster_path")][:18],
        "collection": None,
    }

    coll = det.get("belongs_to_collection")
    if coll and coll.get("id"):
        parts = (get_json(f"/collection/{coll['id']}", key, language="fr-FR") or {}).get("parts", [])
        # Ordre de sortie ; les films sans date (annoncés) en dernier.
        parts.sort(key=lambda m: m.get("release_date") or "9999")
        if len(parts) > 1:
            page["collection"] = {"name": coll.get("name"), "parts": [
                {"tmdb_id": m.get("id"), "title": m.get("title"), "year": _year(m.get("release_date")),
                 "poster_path": m.get("poster_path")} for m in parts]}
    return page


# Statut TMDB d'une série → libellé affiché
_TV_STATUS = {
    "Returning Series": "En cours de diffusion", "Ended": "Terminée", "Canceled": "Annulée",
    "In Production": "En production", "Planned": "Annoncée", "Pilot": "Pilote",
}


def fetch_tv_page(tmdb_id: int, key: str) -> dict | None:
    """Fiche d'une série pour sa page, en un seul appel TMDB (avec casting de toutes les
    saisons, vidéos et séries proches). None si la fiche ne répond pas."""
    det = get_json(f"/tv/{tmdb_id}", key, language="fr-FR",
                   append_to_response="aggregate_credits,videos,recommendations", include_video_language="fr,en")
    if det is None:
        return None

    # Casting de toute la série (et non de la dernière saison seulement), dans l'ordre TMDB
    cast = []
    for c in (det.get("aggregate_credits") or {}).get("cast", [])[:12]:
        roles = c.get("roles") or [{}]
        cast.append(_cast_member(c.get("name"), roles[0].get("character"), c.get("profile_path")))
    # TMDB ne renseigne presque plus la durée type : on se rabat sur le dernier épisode diffusé
    runtimes = det.get("episode_run_time") or [(det.get("last_episode_to_air") or {}).get("runtime")]
    return {
        "backdrop_path": det.get("backdrop_path"),
        "overview": det.get("overview") or None,
        "tagline": det.get("tagline") or None,
        "genre_ids": _genre_ids(det),
        "first_year": _year(det.get("first_air_date")),
        "last_year": _year(det.get("last_air_date")),
        "status": _TV_STATUS.get(det.get("status") or "", det.get("status")),
        "ended": det.get("status") in ("Ended", "Canceled"),
        "networks": [n["name"] for n in det.get("networks", []) if n.get("name")][:3],
        "episode_runtime": runtimes[0] or None,
        "vote_average": det.get("vote_average") or None,
        "vote_count": det.get("vote_count") or 0,
        "creators": [c["name"] for c in det.get("created_by", []) if c.get("name")][:3],
        "cast": cast,
        "trailer_key": _trailer((det.get("videos") or {}).get("results", [])),
        "similar": [{"tmdb_id": m.get("id"), "title": m.get("name"), "year": _year(m.get("first_air_date")),
                     "poster_path": m.get("poster_path")}
                    for m in (det.get("recommendations") or {}).get("results", []) if m.get("poster_path")][:18],
    }
