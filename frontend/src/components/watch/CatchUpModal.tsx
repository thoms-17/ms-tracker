import ConfirmModal from "../ui/ConfirmModal";

/**
 * « Rattraper les épisodes précédents ? » — proposé quand on coche un épisode
 * alors que des épisodes réguliers le précédant ne sont pas vus (série suivie
 * ou aperçu d'une série pas encore suivie).
 *
 * `before` : nombre d'épisodes non vus avant `code` ; `seasons` : combien de
 * saisons précédentes ils traversent (0 = tous dans la même saison).
 */
export default function CatchUpModal({ code, before, seasons, onOnlyThis, onCatchUp, onClose }: {
  code: string;
  before: number;
  seasons: number;
  onOnlyThis: () => void;
  onCatchUp: () => void;
  onClose: () => void;
}) {
  const pluriel = before > 1;
  return (
    <ConfirmModal title="Rattraper les épisodes précédents ?" action={`Marquer les ${before + 1} épisodes`}
      onConfirm={onCatchUp} onClose={onClose} secondary={{ label: `Seulement ${code}`, onClick: onOnlyThis }}>
      {before} épisode{pluriel ? "s" : ""} avant {code} {pluriel ? "ne sont pas vus" : "n'est pas vu"}
      {seasons > 0 && (
        <>, dont {seasons > 1 ? `ceux de ${seasons} saisons précédentes` : "ceux de la saison précédente"}</>
      )}.
      {" "}Veux-tu {pluriel ? "les" : "l'"} marquer comme vu{pluriel ? "s" : ""} aussi ?
    </ConfirmModal>
  );
}
