"""Client TMDB bas niveau : clé API et appels HTTP de base.

Clé API : variable d'environnement `TMDB_API_KEY` (chargée depuis `.env` en dev via
python-dotenv, ou fournie par l'hébergeur en prod). Clé gratuite :
https://www.themoviedb.org/settings/api
"""
from __future__ import annotations

import os

import requests

BASE = "https://api.themoviedb.org/3"


def get_api_key() -> str | None:
    """Clé TMDB depuis la variable d'environnement `TMDB_API_KEY` (voir .env / .env.example)."""
    return os.environ.get("TMDB_API_KEY") or None


def get_json(path: str, key: str, **params) -> dict | None:
    """Appel GET à TMDB (`path` : « /tv/1399 »…). Renvoie le JSON de la réponse, ou None
    si TMDB ne répond pas, répond autre chose que 200 ou renvoie un corps illisible :
    chaque appelant décide alors de sa valeur de repli."""
    try:
        r = requests.get(f"{BASE}{path}", params={"api_key": key, **params}, timeout=10)
        return r.json() if r.status_code == 200 else None
    except requests.RequestException:  # inclut un JSON invalide
        return None


def find_by_external(key: str, external_id: str, source: str, media: str) -> dict | None:
    """Retrouve une fiche TMDB via un id externe (imdb_id / tvdb_id)."""
    data = get_json(f"/find/{external_id}", key, external_source=source)
    results = (data or {}).get(f"{media}_results", [])
    return results[0] if results else None


def details(key: str, tmdb_id: int, media: str) -> dict | None:
    return get_json(f"/{media}/{tmdb_id}", key)
