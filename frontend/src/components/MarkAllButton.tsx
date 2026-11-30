import { useState } from "react";
import { IconCheck } from "./action-icons";
import { IconAction } from "./HeaderActions";
import Modal from "./Modal";

/**
 * « Tout vu » : coche d'un coup tous les épisodes déjà sortis d'une série (pratique
 * pour remplir son compte). Action rare : simple icône parmi les autres, pas de grand
 * bouton. Confirmée dans une fenêtre, l'action n'étant pas anodine à défaire.
 */
export default function MarkAllButton({ title, pending, onConfirm }: {
  title: string; pending: boolean; onConfirm: () => void;
}) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <IconAction icon={<IconCheck />} label="Tout vu" disabled={pending}
        onClick={() => setAsk(true)} title="Tout marquer comme vu" />
      {ask && (
        <Modal onClose={() => setAsk(false)}>
          <h3 className="modal-title">Tu as vu toute la série ?</h3>
          <p className="muted">
            Tous les épisodes déjà sortis de {title} seront marqués comme vus. Ceux que tu as
            déjà vus ne sont pas recomptés ; les spéciaux et les épisodes pas encore sortis
            restent à cocher.
          </p>
          <div className="modal-actions">
            <button className="btn" onClick={() => setAsk(false)}>Annuler</button>
            <button className="btn primary" onClick={() => { onConfirm(); setAsk(false); }}>Tout marquer</button>
          </div>
        </Modal>
      )}
    </>
  );
}
