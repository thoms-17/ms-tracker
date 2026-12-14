import type {
  HistoryItem,
  MovieItem,
  Profile,
  Recommendations,
  SearchItem,
  SeriesDetail,
  ShareGroup,
  SeriesSummary,
  Social,
  Stats,
  SyncStatus,
  TmdbMoviePreview,
  TmdbSeriesPreview,
  TvPage,
  Trending,
  UpcomingItem,
  WatchProviders,
  WatchlistItem,
  WatchTime,
} from "./types";

const BASE = "/api";

/** Erreur HTTP portant le code (pour distinguer 401/429/…). */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type UnwatchResult = { untracked: boolean };

/** Paramètre d'URL facultatif : « ?nom=valeur », ou rien si la valeur est absente. */
const opt = (name: string, value: number | undefined) => (value === undefined ? "" : `?${name}=${value}`);

/** Options d'une requête POST au corps JSON. */
const jsonBody = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Appel à l'API ; lève une ApiError (message du serveur) si la réponse n'est pas OK. */
async function call(path: string, init?: RequestInit): Promise<Response> {
  // credentials:"include" → le cookie de session accompagne chaque requête.
  const r = await fetch(BASE + path, { credentials: "include", ...init });
  if (!r.ok) {
    // 401 en cours de session (expirée) → prévient le gate d'auth.
    if (r.status === 401) window.dispatchEvent(new Event("auth:unauthorized"));
    let detail = `${r.status} ${r.statusText}`;
    try {
      const body = await r.json();
      if (body?.detail && typeof body.detail === "string") detail = body.detail;
    } catch { /* pas de corps JSON */ }
    throw new ApiError(r.status, detail);
  }
  return r;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await call(path, init);
  // 204 No Content (mutations) : pas de corps → ne pas tenter de parser du JSON.
  if (r.status === 204 || r.headers.get("content-length") === "0") return null as T;
  const ct = r.headers.get("content-type") ?? "";
  return (ct.includes("application/json") ? await r.json() : null) as T;
}

/**
 * Télécharge un fichier renvoyé par l'API (export JSON). Passe par fetch plutôt que
 * par un lien : le service worker de la PWA répondrait la page de l'app à une navigation.
 */
async function download(path: string, fallbackName: string): Promise<void> {
  const r = await call(path);
  const name = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // laisse le temps au navigateur
}

export const api = {
  // auth
  me: () => req<{ username: string }>("/me"),
  login: (username: string, password: string) =>
    req<{ username: string }>("/auth/login", jsonBody({ username, password })),
  logout: () => req<void>("/auth/logout", { method: "POST" }),

  // mon compte (page profil)
  profile: () => req<Profile>("/me/profile"),
  changeUsername: (username: string) => req<{ username: string }>("/me/username", jsonBody({ username })),
  changePassword: (current_password: string, new_password: string) =>
    req<{ message: string }>("/me/password", jsonBody({ current_password, new_password })),
  exportData: () => download("/me/export", "ms-tracker.json"),
  deleteAccount: (password: string) => req<void>("/me/delete", jsonBody({ password })),

  // à regarder plus tard
  watchlist: () => req<WatchlistItem[]>("/watchlist"),
  addToWatchlist: (media: WatchlistItem["media"], tmdb_id: number) =>
    req<void>("/watchlist", jsonBody({ media, tmdb_id })),
  removeFromWatchlist: (media: WatchlistItem["media"], tmdb_id: number) =>
    req<void>(`/watchlist/${media}/${tmdb_id}`, { method: "DELETE" }),

  // inscription sur invitation + vérification d'email (public)
  inviteInfo: (token: string) =>
    req<{ valid: boolean; email: string | null }>(`/auth/invite/${token}`),
  register: (invite_token: string, username: string, email: string, password: string) =>
    req<{ message: string }>("/auth/register", jsonBody({ invite_token, username, email, password })),
  verifyEmail: (token: string) =>
    req<{ username: string }>(`/auth/verify/${token}`, { method: "POST" }),

  // mot de passe oublié (public)
  forgotPassword: (email: string) =>
    req<{ message: string }>("/auth/forgot", jsonBody({ email })),
  resetInfo: (token: string) => req<{ valid: boolean }>(`/auth/reset/${token}`),
  resetPassword: (token: string, password: string) =>
    req<{ message: string }>("/auth/reset", jsonBody({ token, password })),

  // vitrine publique (avant connexion)
  trending: () => req<Trending>("/discover/trending"),

  // version du back en cours d'exécution (pour la comparer à celle du front)
  version: () => req<{ version: string; git_sha: string }>("/version"),

  // lectures
  series: () => req<SeriesSummary[]>("/series"),
  seriesDetail: (uuid: string) => req<SeriesDetail>(`/series/${uuid}`),
  movies: () => req<MovieItem[]>("/movies"),
  upcoming: () => req<UpcomingItem[]>("/upcoming"),
  history: (limit = 20) => req<HistoryItem[]>(`/history?limit=${limit}`),
  watchTime: () => req<WatchTime>("/stats/watch-time"),
  stats: () => req<Stats>("/stats"),

  // synchro TMDB (tâche de fond, déclenchée par AutoSync)
  syncStatus: () => req<SyncStatus>("/sync/status"),
  // synchro quotidienne : le serveur ne lance rien si la dernière a moins de 24 h
  autoSync: () => req<{ running: boolean }>("/sync/auto", { method: "POST" }),

  // mutations épisodes / séries
  /** `expected` : compteur affiché au clic ; le serveur ignore le clic s'il a changé
   *  entre-temps (épisode reçu d'un membre du groupe). */
  watchEpisode: (id: number, expected?: number) =>
    req(`/episodes/${id}/watch${opt("expected", expected)}`, { method: "POST" }),
  // marque l'épisode + tous les précédents non vus de la série
  catchUpEpisode: (id: number) => req(`/episodes/${id}/catch-up`, { method: "POST" }),
  // Les retraits renvoient `untracked` : plus aucun visionnage → la série a quitté le suivi.
  removeEpisodeWatch: (id: number) => req<UnwatchResult>(`/episodes/${id}/watch`, { method: "DELETE" }),
  unwatchEpisode: (id: number) => req<UnwatchResult>(`/episodes/${id}/watches`, { method: "DELETE" }),
  /** `episodeId` : l'épisode affiché ; rien n'est fait s'il n'est plus le prochain. */
  markNext: (uuid: string, episodeId?: number) =>
    req(`/series/${uuid}/next${opt("episode_id", episodeId)}`, { method: "POST" }),
  // retire d'« En cours » le revisionnage en cours, jusqu'au prochain épisode coché
  dismissRewatch: (uuid: string) => req(`/series/${uuid}/rewatch/dismiss`, { method: "POST" }),
  markSeriesAll: (uuid: string) =>
    req<{ added: number; untracked: boolean }>(`/series/${uuid}/mark-all`, { method: "POST" }),
  /** `expected` (ici et pour la saison) : visionnages complets affichés au clic. */
  rewatchSeries: (uuid: string, expected?: number) =>
    req<{ added: number; untracked: boolean }>(
      `/series/${uuid}/rewatch${opt("expected", expected)}`, { method: "POST" }),
  removeSeriesWatch: (uuid: string) => req<UnwatchResult>(`/series/${uuid}/watch`, { method: "DELETE" }),
  unwatchSeries: (uuid: string) => req<UnwatchResult>(`/series/${uuid}/watches`, { method: "DELETE" }),
  markSeason: (uuid: string, s: number, watched: boolean) =>
    req<UnwatchResult>(`/series/${uuid}/seasons/${s}/mark?watched=${watched}`, { method: "POST" }),
  rewatchSeason: (uuid: string, s: number, expected?: number) =>
    req(`/series/${uuid}/seasons/${s}/rewatch${opt("expected", expected)}`, { method: "POST" }),
  removeSeasonWatch: (uuid: string, s: number) =>
    req<UnwatchResult>(`/series/${uuid}/seasons/${s}/watch`, { method: "DELETE" }),

  // films
  watchMovie: (uuid: string) => req(`/movies/${uuid}/watch`, { method: "POST" }),
  removeMovieWatch: (uuid: string) => req(`/movies/${uuid}/watch`, { method: "DELETE" }),
  unwatchMovie: (uuid: string) => req(`/movies/${uuid}/watches`, { method: "DELETE" }),

  // suggestions « Pour toi » (recalculées chaque jour par la synchro)
  recommendations: () => req<Recommendations>("/recommendations"),
  dismissRecommendation: (media: "tv" | "movie", tmdbId: number) =>
    req(`/recommendations/${media}/${tmdbId}/dismiss`, { method: "POST" }),

  // découverte TMDB
  search: (q: string) => req<SearchItem[]>(`/search?q=${encodeURIComponent(q)}`),
  tvPreview: (tmdbId: number) => req<TmdbSeriesPreview>(`/tmdb/tv/${tmdbId}`),
  // miniatures des épisodes d'une saison suivie
  seasonStills: (uuid: string, season: number) =>
    req<{ episode_id: number; still_path: string }[]>(`/series/${uuid}/seasons/${season}/stills`),
  // fiche complète (synopsis, casting, bande-annonce, séries proches)
  tvPage: (tmdbId: number) => req<TvPage>(`/tmdb/tv/${tmdbId}/page`),
  /** Suit une série en cochant un épisode (`mark`) ou, avec `"all"`, toute la série. */
  trackSeries: (tmdbId: number, mark?: { season: number; number: number; catchUp?: boolean } | "all") =>
    req<{ uuid: string }>(`/tmdb/tv/${tmdbId}/track`, jsonBody(
        mark === "all" ? { mark_all: true }
          : mark ? { mark_season: mark.season, mark_number: mark.number, catch_up: !!mark.catchUp } : {},
      )),
  moviePreview: (tmdbId: number) => req<TmdbMoviePreview>(`/tmdb/movie/${tmdbId}`),
  watchMovieFromTmdb: (tmdbId: number) =>
    req<{ uuid: string }>(`/tmdb/movie/${tmdbId}/watch`, { method: "POST" }),
  providers: (media: "tv" | "movie", tmdbId: number) =>
    req<WatchProviders>(`/tmdb/${media}/${tmdbId}/providers`),

  // amis et visionnage partagé
  social: () => req<Social>("/friends"),
  requestFriend: (username: string) =>
    req<{ status: "pending" | "accepted" }>("/friends", jsonBody({ username })),
  acceptFriend: (userId: number) => req(`/friends/${userId}/accept`, { method: "POST" }),
  removeFriend: (userId: number) => req(`/friends/${userId}`, { method: "DELETE" }),
  seriesShares: (tmdbId: number) => req<ShareGroup[]>(`/tmdb/tv/${tmdbId}/shares`),
  inviteToShare: (tmdbId: number, friendId: number) =>
    req<{ status: "pending" | "accepted" }>("/shares", jsonBody({ tmdb_id: tmdbId, friend_id: friendId })),
  acceptShare: (id: number, align = false, currentPass = false) =>
    req<{ added: number }>(`/shares/${id}/accept?align=${align}&current_pass=${currentPass}`, { method: "POST" }),
  alignShare: (id: number, currentPass = false) =>
    req<{ added: number }>(`/shares/${id}/align?current_pass=${currentPass}`, { method: "POST" }),
  pauseShare: (id: number, paused: boolean) =>
    req(`/shares/${id}/pause?paused=${paused}`, { method: "POST" }),
  endShare: (id: number) => req(`/shares/${id}`, { method: "DELETE" }),
  cancelInvite: (id: number, userId: number) => req(`/shares/${id}/members/${userId}`, { method: "DELETE" }),
};

/** URL d'une image TMDB à la taille voulue (null si TMDB n'en a pas). */
const tmdbImage = (size: string) => (path: string | null) =>
  path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

const posterSmall = tmdbImage("w185");
const posterBig = tmdbImage("w342");
export const posterUrl = (path: string | null, big = false) => (big ? posterBig : posterSmall)(path);
export const backdropUrl = tmdbImage("w1280");
export const stillUrl = tmdbImage("w300");
export const profileUrl = tmdbImage("w185");
export const logoUrl = tmdbImage("w92");
