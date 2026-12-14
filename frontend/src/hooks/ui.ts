import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Ferme un menu / une boîte de dialogue dès que la page défile.
 *
 * Indispensable pour les popovers ancrés à un élément (menu profil, menu de
 * visionnage) : leur position est calculée une fois à l'ouverture, un défilement
 * les décrocherait visuellement de leur bouton.
 *
 * `capture: true` intercepte aussi les défilements de conteneurs internes, que
 * l'écoute classique sur window ne verrait pas (l'événement scroll ne remonte pas).
 * `passive: true` : on n'annule jamais le défilement, on l'observe seulement.
 */
export function useCloseOnScroll(onClose: () => void, active = true) {
  useEffect(() => {
    if (!active) return;
    const handler = () => onClose();
    window.addEventListener("scroll", handler, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", handler, { capture: true });
  }, [onClose, active]);
}

/**
 * Ferme une boîte de dialogue, un menu ou une liste à la touche Échap. La fonction la
 * plus récente est toujours appelée, sans réabonnement à chaque rendu.
 */
export function useEscape(onEscape: () => void, active = true) {
  const latest = useRef(onEscape);
  latest.current = onEscape;
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") latest.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Confettis temporaires (~4 s, durée de l'animation). `celebrate()` les lance, sauf si
 * l'utilisateur a demandé à réduire les animations ; `initial` : lancés dès l'arrivée.
 */
export function useConfetti(initial = false): [boolean, () => void] {
  const [on, setOn] = useState(() => initial && !reducedMotion());
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setOn(false), 4000);
    return () => clearTimeout(t);
  }, [on]);
  const celebrate = useCallback(() => { if (!reducedMotion()) setOn(true); }, []);
  return [on, celebrate];
}

/**
 * Remonte en haut de la page quand `key` change : d'un titre à l'autre (saga, séries
 * similaires), c'est la même page qui reste montée.
 */
export function useScrollTopOn(key: unknown) {
  useEffect(() => { window.scrollTo(0, 0); }, [key]);
}
