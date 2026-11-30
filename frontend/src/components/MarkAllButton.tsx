import { MainAction } from "./HeaderActions";

/**
 * « Tout marquer comme vu » : coche d'un coup tous les épisodes déjà sortis d'une série
 * (pratique pour remplir son compte). Confirmation par un second appui, l'action
 * n'étant pas anodine à défaire épisode par épisode.
 */
export default function MarkAllButton({ pending, onConfirm }: { pending: boolean; onConfirm: () => void }) {
  return (
    <MainAction done={false} label="Tout marquer comme vu" confirm="Confirmer : tout marquer"
      disabled={pending} onClick={onConfirm}
      title="Coche tous les épisodes déjà sortis (hors spéciaux)" />
  );
}
