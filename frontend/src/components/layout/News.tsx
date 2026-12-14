import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  formatNewsDate, KIND_LABEL, markNewsSeen, useUnseenNews, type ChangelogEntry,
} from "../../changelog";
import Modal from "../ui/Modal";

/** Liste des nouveautés, version par version (popup et page d'historique). */
export function NewsList({ entries }: { entries: ChangelogEntry[] }) {
  return (
    <div className="news-list">
      {entries.map((e) => (
        <section key={e.version} className="news-entry">
          <div className="news-entry-head">
            <strong>Version {e.version}</strong>
            <span className="muted">{formatNewsDate(e.date)}</span>
          </div>
          <ul>
            {e.items.map((it, i) => (
              <li key={i}>
                <span className={`news-kind ${it.kind}`}>{KIND_LABEL[it.kind]}</span>
                <span>{it.text}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const IconSparkle = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
    <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
  </svg>
);

/** Bouton « Nouveautés » du header, à côté du profil ; un point signale du non-lu. */
export function NewsButton({ username }: { username: string }) {
  const unseen = useUnseenNews(username).length > 0;
  const active = useLocation().pathname === "/nouveautes";
  return (
    <Link
      to="/nouveautes" className={`news-btn${active ? " active" : ""}`}
      title="Nouveautés" aria-label={unseen ? "Nouveautés (non lues)" : "Nouveautés"}
    >
      <IconSparkle />
      {unseen && <span className="notif-dot" />}
    </Link>
  );
}

/**
 * Popup affichée au premier chargement qui suit une nouvelle version. Toute
 * fermeture (bouton, Échap, clic à côté) vaut lecture : elle ne revient pas.
 */
export function NewsPopup({ username }: { username: string }) {
  const unseen = useUnseenNews(username);
  const nav = useNavigate();
  const onPage = useLocation().pathname === "/nouveautes";
  const show = unseen.length > 0 && !onPage;
  const close = () => markNewsSeen(username);

  if (!show) return null;
  // Pas de fermeture au défilement : la liste des nouveautés peut défiler.
  return (
    <Modal onClose={close} className="modal news-modal" closeOnScroll={false} labelledBy="news-title">
      <div className="news-modal-icon"><IconSparkle size={26} /></div>
      <h3 className="modal-title" id="news-title">Quoi de neuf ?</h3>
      <div className="news-modal-body">
        {/* Plusieurs versions manquées : les 3 dernières, le reste est dans l'historique. */}
        <NewsList entries={unseen.slice(0, 3)} />
      </div>
      <div className="modal-actions">
        <button className="btn" onClick={() => { close(); nav("/nouveautes"); }}>
          Tout l'historique
        </button>
        <button className="btn primary" onClick={close} autoFocus>C'est noté</button>
      </div>
    </Modal>
  );
}
