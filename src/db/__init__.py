"""Base SQLite : source de vérité modifiable de l'application.

Modèle : chaque visionnage est une ligne dans `watches`. Le nombre de visionnages
d'un épisode/film = nombre de lignes → les revisionnages illimités sont natifs.

Le package est découpé par responsabilité (connexion, schéma/migrations, lectures,
mutations, TMDB). Ce module réexporte l'API publique (les imports ci-dessous) : les
appelants utilisent simplement `from src import db` puis `db.tracked_series()`, etc.
"""
from __future__ import annotations

from .auth import (RegistrationError, change_password, change_username, password_matches,
                   create_email_token, create_invite,
                   create_reset_token, create_session, delete_session,
                   delete_user_sessions, get_active_user_by_email, get_invite,
                   list_users, purge_expired_sessions, register_user,
                   reset_password, reset_token_valid, set_active, set_email,
                   set_password, user_id_for_session, verify_credentials,
                   verify_email_token)
from .account import delete_account
from .export import export_user_data
from .watchlist import add_to_watchlist, remove_from_watchlist, watchlist_items
from .connection import DB_PATH, NotOwned, connect, fmt, now
from .mutations import (add_episode_watch, add_movie_watch, catch_up_episode,
                        dismiss_rewatch, mark_season, mark_series,
                        remove_series_watch, rewatch_series,
                        set_series_unwatched, remove_last_episode_watch,
                        remove_last_movie_watch, remove_season_watch,
                        rewatch_season, set_episode_unwatched, set_meta,
                        set_movie_unwatched)
from .queries import (episode_id_of, get_meta, get_user_id, get_username,
                      movie_by_tmdb, movie_views_by_tmdb,
                      next_unwatched_episode,
                      recent_watches,
                      series_uuid_by_tmdb, titles, tracked_episodes, tracked_series,
                      upcoming_episodes, user_profile, watch_log, watch_minutes,
                      watched_movies)
from .reco import (cached_features, dismiss_recommendation, dismissed_keys,
                   library_keys, recommendations, replace_recommendations,
                   save_features)
from .schema import get_or_create_user, init_db
from .social import (SocialError, accept_friend, accept_share, align_share,
                     cancel_invite, end_share, invite_to_share, remove_friend, request_friend,
                     series_shares, set_share_paused, shared_with,
                     social_overview)
from .tmdb import (add_movie_from_tmdb, add_series_from_tmdb,
                   refresh_series_from_tmdb, sync_genres, sync_images,
                   sync_updates)
