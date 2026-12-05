"""Statistiques : temps de visionnage et statistiques détaillées."""
from __future__ import annotations

from fastapi import APIRouter

from src import db, stats

from .. import serializers
from ..deps import Uid
from ..schemas import Stats, WatchTime

router = APIRouter(tags=["stats"])


@router.get("/stats/watch-time", response_model=WatchTime)
def watch_time(user_id: int = Uid):
    wm = stats.watch_minutes(user_id)
    return WatchTime(
        series_min=wm["series_min"], movie_min=wm["movie_min"], total_min=wm["total_min"],
        series_label=stats.format_duration(wm["series_min"]),
        movie_label=stats.format_duration(wm["movie_min"]),
        total_label=stats.format_duration(wm["total_min"]),
        coverage=wm["coverage"],
    )


@router.get("/stats", response_model=Stats)
def statistics(user_id: int = Uid):
    """Statistiques de l'onglet « Stats » : rythme, genres, titres les plus regardés."""
    s = stats.user_statistics(user_id)
    return Stats(**{**s, "dated_since": serializers.iso(s["dated_since"] and db.fmt(s["dated_since"]))})
