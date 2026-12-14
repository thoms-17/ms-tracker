import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import Confetti from "../../components/ui/Confetti";
import SearchBar from "../../components/media/SearchBar";
import SeriesCard from "../../components/media/SeriesCard";
import Spinner from "../../components/ui/Spinner";
import { enCours } from "../../utils/enCours";
import { useConfetti } from "../../hooks/ui";
import { DEFAULT_TAB, TABS, tabFromParam, type Tab } from "../../hooks/tabs";
import Discover from "./Discover";
import Prochainement from "./Prochainement";
import Stats from "./Stats";
import VusTab from "./VusTab";

export default function Suivi() {
  // L'onglet actif vit dans l'URL (?tab=…) pour rester synchro avec la barre du bas.
  const [params, setParams] = useSearchParams();
  const tab = tabFromParam(params.get("tab"));
  const setTab = (t: Tab) => setParams(t === DEFAULT_TAB ? {} : { tab: t });
  const series = useQuery({ queryKey: ["series"], queryFn: api.series });
  const movies = useQuery({ queryKey: ["movies"], queryFn: api.movies });

  // Confettis « série terminée » : montés ici (le parent survit à la carte, qui quitte
  // la liste « En cours » une fois complétée) et rendus dans un portail sur <body>.
  const [confetti, celebrate] = useConfetti();

  if (series.isLoading || movies.isLoading) return <Spinner />;
  if (series.error) return <p className="muted">Erreur API — le back FastAPI est-il lancé (port 8000) ?</p>;

  const all = series.data ?? [];
  // Compte sans aucune donnée → on oriente vers la recherche pour démarrer son suivi.
  // Sauf sur « Découvrir » : c'est là que vit la recherche sur mobile (la loupe de la
  // barre du bas y mène), il doit donc s'afficher même pour un compte vide.
  if (all.length === 0 && (movies.data?.length ?? 0) === 0) {
    return tab === "decouvrir" ? <Discover /> : <EmptySuivi />;
  }
  // Ce qu'on regarde en ce moment d'abord, le reste replié en dessous.
  const { recent, stale } = enCours(all);
  const completed = all.filter((s) => s.completion >= 1);
  // Compteur affiché à côté du libellé de certains onglets
  const compteurs: Partial<Record<Tab, string>> = {
    encours: `(${recent.length + stale.length})`,
    vus: `(${completed.length} séries + films)`,
  };

  return (
    <>
      {confetti && <Confetti />}
      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>
            {t.label}{compteurs[t.key] && ` ${compteurs[t.key]}`}
          </button>
        ))}
      </div>

      {tab === "encours" && (
        <>
          <h3 className="section-title">Regardées récemment ({recent.length})</h3>
          {recent.length === 0 ? (
            <p className="muted">Aucune série regardée ces deux dernières semaines.</p>
          ) : (
            <div className="poster-grid">
              {recent.map((s) => <SeriesCard key={s.uuid} s={s} showNext onComplete={celebrate} />)}
            </div>
          )}
          {stale.length > 0 && (
            <details className="section-fold" open>
              <summary className="section-title">Pas regardées depuis un moment ({stale.length})</summary>
              <div className="poster-grid">
                {stale.map((s) => <SeriesCard key={s.uuid} s={s} showNext onComplete={celebrate} />)}
              </div>
            </details>
          )}
        </>
      )}

      {tab === "vus" && <VusTab />}

      {tab === "prochainement" && <Prochainement />}

      {tab === "stats" && <Stats />}

      {tab === "decouvrir" && <Discover />}
    </>
  );
}

/**
 * Accueil d'un compte encore vide : on renvoie vers la recherche. Sur mobile, le
 * header n'a pas de champ de recherche : il est donc repris ici (masqué sur
 * ordinateur, où celui du header suffit).
 */
function EmptySuivi() {
  return (
    <div className="empty-state">
      <h2 className="empty-title">Bienvenue sur MS Tracker</h2>
      <p className="muted">
        Ton suivi est vide. Cherche une série ou un film pour commencer à suivre tes visionnages.
      </p>
      <SearchBar inline />
    </div>
  );
}
