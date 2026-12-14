import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "./client";

/**
 * Compte connecté (null après déconnexion). Lu une fois puis gardé : seuls la connexion
 * et la déconnexion le changent.
 */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: api.me,
    staleTime: Infinity,
    // Au réveil de la PWA (iOS), la 1re requête part souvent avant que le réseau
    // soit prêt. Un échec réseau ne veut pas dire « déconnecté » : on réessaie.
    // Seul un 401 est une vraie fin de session → inutile d'insister.
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 401) && failureCount < 3,
    retryDelay: (n) => Math.min(1000 * 2 ** n, 5000),
  });
}

/** Tendances TMDB de la semaine (vitrine publique et onglet « Découvrir »). */
export function useTrending() {
  return useQuery({
    queryKey: ["trending"],
    queryFn: api.trending,
    staleTime: 60 * 60 * 1000, // 1 h (aligné sur le cache back)
  });
}
