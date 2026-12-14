import { useSyncExternalStore } from "react";

/**
 * Nouveautés de chaque version, de la plus récente à la plus ancienne.
 *
 * À chaque release (`make release V=X.Y.Z`), ajouter une entrée EN TÊTE avec le même
 * numéro que le tag : c'est elle que la popup montre au premier chargement qui suit.
 * Le texte s'adresse aux utilisateurs : ce qu'ils voient changer, pas le détail technique.
 */
export type ChangeKind = "new" | "improve" | "fix";
export type ChangelogEntry = {
  version: string;
  date: string; // AAAA-MM-JJ
  items: { kind: ChangeKind; text: string }[];
};

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: "1.18.5",
    date: "2026-12-14",
    items: [
      { kind: "improve", text: "« En cours » : sous chaque série, un bouton indique le prochain épisode. Touchez-le pour le marquer comme vu. La progression est juste au-dessus." },
      { kind: "improve", text: "« En cours » : les étiquettes « Nouvel épisode », « Revisionnage » et « Avec… » sont regroupées en bas de l'affiche et ne cachent plus la croix." },
      { kind: "improve", text: "Sur téléphone, les affiches occupent toute la largeur de l'écran et les séries sont mieux séparées les unes des autres." },
      { kind: "improve", text: "« Vus » : nouveaux onglets Séries, Films et Historique. Le tri et le choix grille ou liste passent en icônes, et le filtre s'efface d'un geste avec la croix." },
      { kind: "improve", text: "La Watchlist adopte les mêmes onglets Séries et Films." },
    ],
  },
  {
    version: "1.18.0",
    date: "2026-12-11",
    items: [
      { kind: "new", text: "Thème clair : passez du sombre au clair avec l'interrupteur de « Mon profil ». Au premier lancement, l'application prend le thème de votre téléphone." },
      { kind: "improve", text: "Groupes de visionnage : si un membre revoit une série qu'il a déjà finie, vous pouvez rattraper seulement là où il en est dans ce nouveau visionnage, plutôt que toute la série." },
    ],
  },
  {
    version: "1.17.0",
    date: "2026-12-06",
    items: [
      { kind: "new", text: "Page « Mon profil », accessible depuis votre avatar : votre bibliothèque en chiffres et les réglages de votre compte." },
      { kind: "new", text: "Modifiez votre pseudo et votre mot de passe depuis le profil. Un œil permet d'afficher le mot de passe que vous tapez." },
      { kind: "new", text: "Watchlist : ajoutez une série ou un film à regarder plus tard grâce au signet présent sur les affiches et les fiches. Le titre quitte la liste dès que vous le regardez. Elle a sa page, avec un onglet Séries et un onglet Films." },
      { kind: "new", text: "Depuis une affiche, cochez un film avec « + », changez son nombre de visionnages ou lancez le revisionnage d'une série, sans ouvrir sa page." },
      { kind: "new", text: "Exportez tous vos visionnages (séries, épisodes et films, avec leurs dates) dans un fichier." },
      { kind: "new", text: "Vous pouvez supprimer votre compte depuis le profil. Toutes vos données sont alors effacées." },
      { kind: "improve", text: "Les affiches ont la même taille partout dans l'application, avec des boutons identiques." },
    ],
  },
  {
    version: "1.16.0",
    date: "2026-12-05",
    items: [
      { kind: "new", text: "Une fenêtre présente les nouveautés après chaque mise à jour de l'application." },
      { kind: "new", text: "L'historique des nouveautés est accessible à tout moment depuis l'icône ✦ en haut de l'écran." },
    ],
  },
  {
    version: "1.15.0",
    date: "2026-12-05",
    items: [
      { kind: "new", text: "Groupes de visionnage : regardez une série à plusieurs, ce qu'un membre coche est aussi coché chez les autres." },
      { kind: "new", text: "« Rattraper » : marquez d'un coup les épisodes déjà vus par les autres membres du groupe." },
      { kind: "improve", text: "Fenêtre de gestion du groupe et boutons plus lisibles." },
    ],
  },
  {
    version: "1.14.1",
    date: "2026-11-30",
    items: [{ kind: "fix", text: "Corrections sur les boutons des pages séries et films." }],
  },
  {
    version: "1.14.0",
    date: "2026-11-30",
    items: [
      { kind: "improve", text: "Nouveaux boutons d'action sur les pages séries et films." },
      { kind: "fix", text: "Un nouveau compte peut rechercher films et séries depuis tous les écrans." },
      { kind: "fix", text: "Le premier épisode d'une série se coche sans attendre." },
    ],
  },
  {
    version: "1.13.0",
    date: "2026-11-25",
    items: [
      { kind: "new", text: "Amis : ajoutez vos amis avec leur pseudo." },
      { kind: "new", text: "Partage de séries avec vos amis." },
    ],
  },
  {
    version: "1.12.0",
    date: "2026-11-20",
    items: [
      { kind: "new", text: "Miniature de chaque épisode dans les pages séries." },
      { kind: "improve", text: "Pages séries et films repensées." },
      { kind: "new", text: "Barre de progression violette quand une série est définitivement terminée." },
      { kind: "fix", text: "Le retour arrière depuis l'onglet « Vus » ramène au bon endroit." },
    ],
  },
  {
    version: "1.11.0",
    date: "2026-11-15",
    items: [
      { kind: "new", text: "Onglet « Découvrir » avec des recommandations « Pour toi »." },
      { kind: "improve", text: "Recherche en haut de « Découvrir » et tuiles de temps dans les stats." },
    ],
  },
  {
    version: "1.10.0",
    date: "2026-11-15",
    items: [
      { kind: "new", text: "Onglet « Stats » : vos genres préférés et vos titres les plus revus." },
    ],
  },
];

/** Compare deux numéros X.Y.Z : négatif si a < b, 0 si égaux, positif si a > b. */
function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

// --- Dernière version vue, par compte, sur cet appareil ------------------------
const key = (username: string) => `news-seen:${username}`;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Marque toutes les nouveautés actuelles comme vues pour ce compte. */
export function markNewsSeen(username: string) {
  const latest = CHANGELOG[0]?.version;
  if (!latest) return;
  try {
    localStorage.setItem(key(username), latest);
  } catch {
    /* stockage indisponible (navigation privée) : la popup reviendra, tant pis */
  }
  listeners.forEach((fn) => fn());
}

/** Compte supprimé : oublie aussi ce qu'il avait vu des nouveautés sur cet appareil. */
export function forgetNewsSeen(username: string) {
  try {
    localStorage.removeItem(key(username));
  } catch {
    /* stockage indisponible : rien à effacer */
  }
}

/** Après un changement de pseudo : garde ce qui a déjà été vu (sinon la popup reviendrait). */
export function renameNewsSeen(oldName: string, newName: string) {
  try {
    const seen = localStorage.getItem(key(oldName));
    if (seen !== null) localStorage.setItem(key(newName), seen);
    localStorage.removeItem(key(oldName));
  } catch {
    /* stockage indisponible : rien à reporter */
  }
  listeners.forEach((fn) => fn());
}

/**
 * Nouveautés pas encore vues par ce compte. Jamais rien vu (nouveau compte, nouvel
 * appareil) → seulement la dernière version, pour ne pas déverser tout l'historique.
 */
export function useUnseenNews(username: string): ChangelogEntry[] {
  const seen = useSyncExternalStore(subscribe, () => {
    try {
      return localStorage.getItem(key(username));
    } catch {
      return null;
    }
  });
  if (seen === null) return CHANGELOG.slice(0, 1);
  return CHANGELOG.filter((e) => compareVersions(e.version, seen) > 0);
}

export const KIND_LABEL: Record<ChangeKind, string> = {
  new: "Nouveau",
  improve: "Amélioré",
  fix: "Corrigé",
};

export const formatNewsDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
