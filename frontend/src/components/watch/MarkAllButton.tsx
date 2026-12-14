import { IconCheck } from "../ui/action-icons";
import { ConfirmIconAction } from "../ui/HeaderActions";

/**
 * « Tout vu » : coche d'un coup tous les épisodes déjà sortis d'une série (pratique
 * pour remplir son compte). Même bouton sur l'aperçu et sur une série suivie.
 */
export default function MarkAllButton({ title, pending, onConfirm }: {
  title: string; pending: boolean; onConfirm: () => void;
}) {
  return (
    <ConfirmIconAction icon={<IconCheck />} label="Tout vu" title="Tout marquer comme vu" disabled={pending}
      question="Tu as vu toute la série ?" action="Tout marquer" onConfirm={onConfirm}
      text={<>Tous les épisodes déjà sortis de {title} seront marqués comme vus. Ceux que tu as
        déjà vus ne sont pas recomptés ; les spéciaux et les épisodes pas encore sortis restent
        à cocher.</>} />
  );
}
