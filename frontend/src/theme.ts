import { useSyncExternalStore } from "react";

/**
 * Thème clair / sombre, réglé par un seul interrupteur (page « Mon profil »).
 *
 * Tant que l'utilisateur n'y a pas touché, l'app prend le thème de l'appareil (et
 * le suit s'il change). Dès qu'il bascule l'interrupteur, son choix est retenu dans
 * ce navigateur (pas sur le compte : il s'applique avant la connexion, sans attendre
 * le serveur) et ne bouge plus.
 *
 * Le script en tête de index.html fait la même chose au chargement, avant tout
 * affichage, pour éviter un flash du mauvais thème : garder les deux d'accord
 * (clé de stockage, couleurs de la barre du navigateur).
 */
export type Theme = "light" | "dark";

const KEY = "ms-theme";
/** Couleur de la barre du navigateur / de la PWA : le fond de page de chaque thème. */
const BAR = { dark: "#08080b", light: "#eef0f4" } as const;
const systemLight = window.matchMedia("(prefers-color-scheme: light)");
const listeners = new Set<() => void>();

/** Choix retenu, ou null : pas encore de choix, on suit l'appareil. */
function read(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : null;
  } catch {
    return null;
  }
}

let chosen = read();
const current = (): Theme => chosen ?? (systemLight.matches ? "light" : "dark");

function apply() {
  const theme = current();
  const root = document.documentElement;
  if (theme === "light") root.dataset.theme = "light";
  else delete root.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[theme]);
  // iOS (appli installée) : texte de la barre d'état blanc en sombre, noir en clair.
  // Lu au lancement : un changement en cours de route s'applique à la prochaine ouverture.
  document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
    ?.setAttribute("content", theme === "light" ? "default" : "black-translucent");
  listeners.forEach((l) => l());
}

/** À appeler une fois au démarrage : suit l'appareil tant qu'aucun choix n'est fait. */
export function initTheme() {
  apply();
  systemLight.addEventListener("change", () => chosen === null && apply());
}

export function setTheme(theme: Theme) {
  chosen = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch { /* stockage indisponible : le choix vaut pour cette session */ }
  apply();
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Le thème affiché, et de quoi le changer. */
export function useTheme() {
  return { theme: useSyncExternalStore(subscribe, current), setTheme };
}
