"""Compte de l'utilisateur connecté : export de ses données, suppression du compte."""
from __future__ import annotations

import datetime as dt
import json

from fastapi import APIRouter, HTTPException, Response

from src import db

from .. import deps
from ..deps import Uid
from ..schemas import AccountDeleteRequest
from .auth import _MAX_FAILS, _password_fails, _record_fail, _recent_fails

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


@router.post("/me/delete", status_code=204)
def delete_account(body: AccountDeleteRequest, response: Response, user_id: int = Uid):
    """Supprime définitivement le compte et toutes ses données (mot de passe exigé).

    Les essais de mot de passe comptent avec ceux du changement de mot de passe.
    """
    if _recent_fails(user_id, _password_fails) >= _MAX_FAILS:
        raise HTTPException(429, "Trop de tentatives. Réessaie dans quelques minutes.")
    try:
        db.delete_account(user_id, body.password)
    except db.RegistrationError:
        _record_fail(user_id, _password_fails)
        raise HTTPException(400, "Mot de passe incorrect.")
    _password_fails.pop(user_id, None)
    deps.clear_session_cookie(response)
