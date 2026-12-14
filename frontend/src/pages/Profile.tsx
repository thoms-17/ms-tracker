import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { DeleteAccountModal, PasswordModal, UsernameModal, useExportData } from "../components/account/AccountModals";
import { IconBulb, IconMoon } from "../components/ui/action-icons";
import Avatar from "../components/ui/Avatar";
import BackLink from "../components/ui/BackLink";
import Spinner from "../components/ui/Spinner";
import Switch from "../components/ui/Switch";
import { tabHref } from "../hooks/tabs";
import { useTheme } from "../hooks/theme";
import { useWatchlist } from "../hooks/watchlist";

const nombre = (n: number) => n.toLocaleString("fr-FR");

/** "2026-01-02T10:00:00" → "janvier 2026". */
const moisAnnee = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

/**
 * Page « Mon profil » : qui je suis, ce que contient ma bibliothèque, les réglages
 * du compte (pseudo, mot de passe), l'apparence (thème clair / sombre ; au départ, celui de l'appareil) et l'export des données, avec des liens vers les
 * amis, la watchlist et les stats ; tout en bas, la suppression du compte.
 */
export default function Profile() {
  const profile = useQuery({ queryKey: ["profile"], queryFn: api.profile });
  const watchTime = useQuery({ queryKey: ["watchTime"], queryFn: api.watchTime });
  const watchlist = useWatchlist().data;
  const [editing, setEditing] = useState<"username" | "password" | "delete" | null>(null);
  const exporter = useExportData();
  const { theme, setTheme } = useTheme();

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

      <section>
        <h3 className="section-title">Mon compte</h3>
        <div className="profile-links">
          <button type="button" className="profile-link" onClick={() => setEditing("username")}>
            <span>Pseudo</span>
            <span className="muted profile-value">{p.username} ›</span>
          </button>
          <button type="button" className="profile-link" onClick={() => setEditing("password")}>
            <span>Mot de passe</span>
            <span className="muted">Modifier ›</span>
          </button>
        </div>
      </section>

      <section>
        <h3 className="section-title">Apparence</h3>
        <div className="profile-links">
          <div className="profile-link profile-setting">
            <span>{theme === "light" ? "Thème clair" : "Thème sombre"}</span>
            <Switch tone="theme" label={theme === "light" ? "Passer en sombre" : "Passer en clair"}
              checked={theme === "light"} onChange={(on) => setTheme(on ? "light" : "dark")}
              icon={theme === "light" ? <IconBulb size={15} /> : <IconMoon size={14} />} />
          </div>
        </div>
      </section>

      <section>
        <h3 className="section-title">Mes données</h3>
        <div className="profile-links">
          <button type="button" className="profile-link" disabled={exporter.isPending}
            onClick={() => exporter.mutate()}>
            <span>
              Exporter mes visionnages
              <span className="muted profile-hint">Séries, épisodes et films, avec leurs dates · fichier JSON</span>
            </span>
            <span className="muted">{exporter.isPending ? "Préparation…" : "Télécharger ›"}</span>
          </button>
        </div>
      </section>

      <section className="profile-links">
        <Link to="/amis" className="profile-link">
          <span>Amis</span>
          <span className="muted">{p.friends_count > 0 ? nombre(p.friends_count) : "Ajouter"} ›</span>
        </Link>
        <Link to="/watchlist" className="profile-link">
          <span>Watchlist</span>
          <span className="muted">{watchlist?.length ? nombre(watchlist.length) : ""} ›</span>
        </Link>
        <Link to={tabHref("stats")} className="profile-link">
          <span>Mes statistiques</span>
          <span className="muted">›</span>
        </Link>
      </section>

      <section>
        <h3 className="section-title">Zone sensible</h3>
        <div className="profile-links">
          <button type="button" className="profile-link danger" onClick={() => setEditing("delete")}>
            <span>
              Supprimer mon compte
              <span className="muted profile-hint">Définitif : toutes tes données seront effacées</span>
            </span>
            <span>›</span>
          </button>
        </div>
      </section>

      {editing === "username" && <UsernameModal current={p.username} onClose={() => setEditing(null)} />}
      {editing === "password" && <PasswordModal onClose={() => setEditing(null)} />}
      {editing === "delete" && <DeleteAccountModal username={p.username} onClose={() => setEditing(null)} />}
    </div>
  );
}
