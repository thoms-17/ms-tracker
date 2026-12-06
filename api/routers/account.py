"""Compte de l'utilisateur connecté : export de ses données."""
from __future__ import annotations

import datetime as dt
import json

from fastapi import APIRouter, Response

from src import db

from ..deps import Uid

router = APIRouter(tags=["account"])


@router.get("/me/export")
def export_data(user_id: int = Uid):
    """Tous mes visionnages (séries, épisodes, films) dans un fichier JSON à télécharger."""
    body = json.dumps(db.export_user_data(user_id), ensure_ascii=False, indent=2)
    filename = f"ms-tracker-{dt.date.today().isoformat()}.json"
    return Response(
        body, media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{filename}"',
                 "Cache-Control": "no-store"},
    )
