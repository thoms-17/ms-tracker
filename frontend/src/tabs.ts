import { useSearchParams } from "react-router-dom";

/** Onglets de l'accueil. L'onglet actif vit dans l'URL (?tab=…), partagée par
 * les onglets du haut (desktop) et la barre de navigation du bas (mobile). */
export type Tab = "encours" | "vus" | "prochainement" | "stats" | "decouvrir";

/**
 * `short` : libellé de la barre du bas, quand le libellé complet n'y tient pas.
 * `bottomNav: false` : absent de la capsule du bas (« Découvrir » y est la loupe, à côté).
 */
export const TABS: { key: Tab; label: string; short?: string; bottomNav?: false }[] = [
  { key: "encours", label: "En cours" },
  { key: "vus", label: "Vus" },
  { key: "prochainement", label: "Prochainement", short: "À venir" },
  { key: "stats", label: "Stats" },
  { key: "decouvrir", label: "Découvrir", bottomNav: false },
];

export const DEFAULT_TAB: Tab = "encours";

/** Valeur de ?tab= → onglet connu (l'onglet par défaut sinon). */
export function tabFromParam(raw: string | null): Tab {
  return TABS.some((t) => t.key === raw) ? (raw as Tab) : DEFAULT_TAB;
}

/** Lien vers un onglet (l'onglet par défaut n'a pas de paramètre). */
export function tabHref(tab: Tab): string {
  return tab === DEFAULT_TAB ? "/" : `/?tab=${tab}`;
}

/**
 * Réglage d'écran porté par l'URL (sous-onglet, tri, affichage…) : en revenant d'une
 * fiche, on retrouve l'écran tel qu'on l'a quitté. La valeur par défaut n'apparaît pas
 * dans l'URL ; une valeur inconnue y est lue comme la valeur par défaut.
 */
export function useUrlChoice<T extends string>(cle: string, valeurs: readonly T[], defaut: T): [T, (v: T) => void] {
  const [params, setParams] = useSearchParams();
  const brut = params.get(cle) as T | null;
  const valeur = brut && valeurs.includes(brut) ? brut : defaut;
  const changer = (v: T) => setParams((p) => {
    if (v === defaut) p.delete(cle); else p.set(cle, v);
    return p;
  }, { replace: true }); // un réglage n'est pas une page : pas d'entrée d'historique
  return [valeur, changer];
}
