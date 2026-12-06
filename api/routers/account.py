"""Compte de l'utilisateur connecté : export de ses données, suppression du compte."""
from __future__ import annotations

import datetime as dt
import json

from fastapi import APIRouter, Response

from src import db

from .. import deps
from ..deps import Uid
from ..schemas import AccountDeleteRequest
from .auth import account_error, password_attempt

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
    try:
        with password_attempt(user_id):
            db.delete_account(user_id, body.password)
    except db.RegistrationError as e:
        raise account_error(e, "Suppression du compte impossible.")
    deps.clear_session_cookie(response)
