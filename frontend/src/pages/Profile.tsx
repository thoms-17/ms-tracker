import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import Avatar from "../components/Avatar";
import BackLink from "../components/BackLink";
import Spinner from "../components/Spinner";
import { tabHref } from "../tabs";

const nombre = (n: number) => n.toLocaleString("fr-FR");

/** "2026-01-02T10:00:00" → "janvier 2026". */
const moisAnnee = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

/**
 * Page « Mon profil » : qui je suis et ce que contient ma bibliothèque.
 * Accueillera ensuite les réglages du compte (pseudo, mot de passe), l'export des
 * données, la liste « À regarder plus tard » et la suppression du compte.
 */
export default function Profile() {
  const profile = useQuery({ queryKey: ["profile"], queryFn: api.profile });
  const watchTime = useQuery({ queryKey: ["watchTime"], queryFn: api.watchTime });

  if (profile.isLoading) return <Spinner />;
  const p = profile.data;
  if (!p) return <p className="muted">Impossible de charger ton profil.</p>;

  return (
    <div className="profile-page">
      <BackLink />

      <section className="profile-hero">
        <Avatar name={p.username} large />
        <div className="profile-id">
          <h2>{p.username}</h2>
          {p.email && <div className="muted">{p.email}</div>}
          {p.created_at && <div className="muted profile-since">Membre depuis {moisAnnee(p.created_at)}</div>}
        </div>
      </section>

      <section>
        <h3 className="section-title">Ma bibliothèque</h3>
        <div className="stats">
          <div className="stat">
            <div className="label">Séries suivies</div>
            <div className="value">{nombre(p.series_count)}</div>
          </div>
          <div className="stat">
            <div className="label">Épisodes vus</div>
            <div className="value">{nombre(p.episodes_watched)}</div>
          </div>
          <div className="stat">
            <div className="label">Films vus</div>
            <div className="value">{nombre(p.movies_watched)}</div>
          </div>
          {watchTime.data && (
            <div className="stat total">
              <div className="label">Temps devant l'écran</div>
              <div className="value">{watchTime.data.total_label}</div>
            </div>
          )}
        </div>
      </section>

      <section className="profile-links">
        <Link to="/amis" className="profile-link">
          <span>Amis</span>
          <span className="muted">{p.friends_count > 0 ? nombre(p.friends_count) : "Ajouter"} ›</span>
        </Link>
        <Link to={tabHref("stats")} className="profile-link">
          <span>Mes statistiques</span>
          <span className="muted">›</span>
        </Link>
      </section>
    </div>
  );
}
