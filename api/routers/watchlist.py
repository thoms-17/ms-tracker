"""« À regarder plus tard » : liste de titres TMDB à commencer."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from src import db, enrich

from .. import serializers
from ..deps import Uid
from ..schemas import WatchlistAdd, WatchlistItem
from .discover import _key, _media

router = APIRouter(tags=["à regarder plus tard"])


@router.get("/watchlist", response_model=list[WatchlistItem])
def get_watchlist(user_id: int = Uid):
    return [WatchlistItem(**{**it, "added_at": serializers.iso(it["added_at"])})
            for it in db.watchlist_items(user_id)]


@router.post("/watchlist", status_code=204)
def add(body: WatchlistAdd, user_id: int = Uid):
    """Ajoute un titre, même déjà vu (pour le revoir) ; titre, année et affiche viennent
    de TMDB (pas du client)."""
    media = _media(body.media)
    fetch = enrich.fetch_tv_meta if media == "tv" else enrich.fetch_movie_meta
    meta = fetch(body.tmdb_id, _key())
    if not meta.get("title"):
        raise HTTPException(404, "Titre introuvable sur TMDB")
    db.add_to_watchlist(user_id, media, body.tmdb_id, meta["title"], meta.get("year"), meta.get("poster_path"))


@router.delete("/watchlist/{media}/{tmdb_id}", status_code=204)
def remove(media: str, tmdb_id: int, user_id: int = Uid):
    db.remove_from_watchlist(user_id, _media(media), tmdb_id)
