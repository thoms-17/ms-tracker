// Types alignés sur les schémas Pydantic de l'API (api/schemas.py).
// (À terme, on pourra les générer automatiquement depuis /openapi.json.)

interface NextEpisode {
  season: number;
  number: number;
  name: string | null;
  episode_id: number;
  air_date: string | null;
}

/** Revisionnage en cours : passage n°pass_number, watched/total épisodes revus. */
interface Rewatch {
  pass_number: number;
  watched: number;
  total: number;
}

export interface SeriesSummary {
  uuid: string;
  title: string;
  tmdb_id: number | null;
  poster_path: string | null;
  status: string | null;
  n_watched: number;
  n_episodes: number;
  completion: number;
  total_rewatch: number;
  /** Amis avec qui la série est regardée (visionnage partagé). */
  shared_with?: string[];
  times_watched: number;
  last_watched: string | null;
  /** Dernier visionnage, revisionnages compris. */
  last_activity: string | null;
  next_episode: NextEpisode | null;
  rewatch: Rewatch | null;
  /** À jour, épisode suivant pas encore sorti : la série n'est pas « en cours ». */
  waiting: boolean;
  /** Épisode suivant sorti depuis peu : en tête d'« En cours », avec un badge. */
  new_episode: boolean;
  /** Vue ces 14 derniers jours (ou nouvel épisode) : « Regardées récemment ». */
  recent: boolean;
}

export interface EpisodeItem {
  episode_id: number;
  season_number: number;
  episode_number: number;
  name: string | null;
  watched_count: number;
}

export interface SeasonGroup {
  season_number: number;
  label: string;
  watched: number;
  total: number;
  episodes: EpisodeItem[];
}

export interface SeriesDetail {
  uuid: string;
  title: string;
  poster_path: string | null;
  status: string | null;
  tmdb_id: number | null;
  n_watched: number;
  n_episodes: number;
  completion: number;
  /** Visionnages complets de la série (épisodes réguliers déjà sortis). */
  passes: number;
  /** Plus aucun épisode à venir selon TMDB (série terminée ou annulée). */
  ended: boolean;
  seasons: SeasonGroup[];
}

export interface Provider {
  name: string;
  logo_path: string | null;
}

export interface WatchProviders {
  flatrate: Provider[];
  free: Provider[];
  ads: Provider[];
  rent: Provider[];
  buy: Provider[];
  link: string | null;
}

export interface MovieItem {
  uuid: string;
  title: string;
  year: number | null;
  tmdb_id: number | null;
  poster_path: string | null;
  watched_count: number;
  last_watched: string | null;
}

export interface HistoryItem {
  kind: "episode" | "movie";
  title: string;
  poster_path: string | null;
  uuid: string | null;
  season: number | null;
  number: number | null;
  episode_name: string | null;
  watched_at: string | null;
}

export interface UpcomingItem {
  series_title: string;
  poster_path: string | null;
  season: number;
  number: number;
  name: string | null;
  air_date: string;
  days: number;
}

export interface WatchTime {
  series_min: number;
  movie_min: number;
  total_min: number;
  series_label: string;
  movie_label: string;
  total_label: string;
  coverage: number;
}


/** État de la synchro TMDB (le serveur renvoie aussi un résumé, inutilisé depuis
 * la suppression du bouton manuel). */
export interface SyncStatus {
  running: boolean;
  progress: number;
  last_sync: string | null;
}

export interface SearchItem {
  media_type: "tv" | "movie";
  tmdb_id: number;
  title: string;
  year: string | null;
  poster_path: string | null;
  overview: string | null;
  tracked_uuid: string | null;
  watched_count: number | null;
}

export interface TrendingItem {
  media_type: "tv" | "movie";
  tmdb_id: number;
  title: string | null;
  year: string | null;
  poster_path: string | null;
  overview: string | null;
}

export interface Trending {
  tv: TrendingItem[];
  movie: TrendingItem[];
}

export interface PreviewSeason {
  season_number: number;
  episodes: { episode_number: number; name: string | null; still_path: string | null }[];
}

export interface TmdbSeriesPreview {
  tmdb_id: number;
  title: string | null;
  poster_path: string | null;
  overview: string | null;
  n_seasons: number;
  n_episodes: number;
  seasons: PreviewSeason[];
  tracked_uuid: string | null;
}

export interface CastMember {
  name: string | null;
  character: string | null;
  profile_path: string | null;
}

/** Fiche TMDB d'une série, affichée sur sa page (suivie ou en aperçu). */
export interface TvPage {
  tmdb_id: number;
  backdrop_path: string | null;
  overview: string | null;
  tagline: string | null;
  genres: string[];
  first_year: string | null;
  last_year: string | null;
  /** « Terminée », « En cours de diffusion »… */
  status: string | null;
  ended: boolean;
  networks: string[];
  episode_runtime: number | null;
  vote_average: number | null;
  vote_count: number;
  creators: string[];
  cast: CastMember[];
  trailer_key: string | null;
  /** Séries proches que l'utilisateur ne suit pas. */
  similar: { tmdb_id: number; title: string | null; year: string | null; poster_path: string | null }[];
}

/** Autre film affiché sur la page d'un film (saga, films proches). */
export interface MovieLink {
  tmdb_id: number;
  title: string | null;
  year: string | null;
  poster_path: string | null;
  watched_count: number;
  uuid: string | null;  // le film dans la bibliothèque, s'il a été vu
}

export interface TmdbMoviePreview {
  tmdb_id: number;
  title: string | null;
  year: number | null;
  poster_path: string | null;
  runtime: number | null;
  watched_count: number;
  uuid: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  overview: string | null;
  tagline: string | null;
  genres: string[];
  /** Note TMDB sur 10. */
  vote_average: number | null;
  vote_count: number;
  directors: string[];
  cast: CastMember[];
  /** Vidéo YouTube de la bande-annonce. */
  trailer_key: string | null;
  /** Saga, par ordre de sortie, le film affiché compris. */
  collection: { name: string | null; parts: MovieLink[] } | null;
  /** Films proches que l'utilisateur n'a pas vus. */
  similar: MovieLink[];
}

/** Visionnages datés d'une période (année, mois ou jour de la semaine). */
export interface StatsPeriod {
  episodes: number;
  movies: number;
  minutes: number;
}

export interface StatsTitle {
  uuid: string;
  title: string | null;
  poster_path: string | null;
  tmdb_id: number | null;
  minutes: number;
  /** Visionnages (épisodes cochés pour une série), revisionnages compris. */
  views: number;
}

export interface Stats {
  minutes: number;
  views: number;
  /** Visionnages enregistrés en lot, sans date réelle : absents du rythme. */
  undated_views: number;
  dated_since: string | null;
  years: (StatsPeriod & { year: number })[];
  /** Les 12 derniers mois ('AAAA-MM'), mois vides compris. */
  months: (StatsPeriod & { month: string })[];
  /** 0 = lundi … 6 = dimanche. */
  weekdays: (StatsPeriod & { day: number })[];
  genres: { name: string; minutes: number; titles: number }[];
  titles_with_genres: number;
  titles_watched: number;
  top_series: StatsTitle[];
  top_movies: StatsTitle[];
}

/** Suggestion « Pour toi » ; `because` : titres de l'utilisateur qui l'ont inspirée. */
export interface Recommendation {
  media_type: "tv" | "movie";
  tmdb_id: number;
  title: string | null;
  year: string | null;
  poster_path: string | null;
  overview: string | null;
  because: string[];
}

export interface Recommendations {
  tv: Recommendation[];
  movie: Recommendation[];
}

// ------------------------------------------------------- À regarder plus tard ---
export interface WatchlistItem {
  media: "tv" | "movie";
  tmdb_id: number;
  title: string | null;
  year: number | null;
  poster_path: string | null;
  added_at: string | null;
}

// ------------------------------------------------------------------- profil ---
/** Page « Mon profil » (GET /me/profile). */
export interface Profile {
  username: string;
  email: string | null;
  created_at: string | null;   // ISO ; absent pour les comptes historiques
  series_count: number;
  episodes_watched: number;
  movies_watched: number;
  friends_count: number;
}

// ------------------------------------------------- amis et visionnage partagé ---
export interface Person {
  user_id: number;
  username: string;
}

/** Un autre membre (ou invité) d'un groupe de visionnage. */
interface GroupMember {
  user_id: number;
  username: string;
  status: "pending" | "accepted";
  paused: boolean;          // en pause : avance seul
  invited_by_me: boolean;   // invitation envoyée par moi (annulable)
  rewatching: boolean;      // revoit la série (passage en cours > 1)
}

/** Groupe de visionnage d'une série (2 personnes ou plus), vu par moi. */
export interface ShareGroup {
  id: number;
  tmdb_id: number;
  title: string | null;
  poster_path: string | null;
  status: "pending" | "accepted"; // ma place : invité ou membre
  paused: boolean;                // je suis en pause
  invited_by: string | null;      // qui m'a invité
  ahead: number;                  // épisodes vus par un autre membre et jamais par moi
  ahead_pass: number | null;      // dont vus dans leur visionnage en cours (null : personne ne revoit la série)
  members: GroupMember[];         // les autres
}

export interface Social {
  friends: Person[];
  incoming: Person[];        // demandes d'ami reçues
  outgoing: Person[];        // demandes envoyées, en attente
  share_invites: ShareGroup[]; // invitations à un groupe reçues
  shared: ShareGroup[];       // groupes dont je suis membre
}

