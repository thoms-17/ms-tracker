/**
 * Sous-onglets d'une page (Vus : Séries / Films / Historique ; Watchlist) : texte
 * centré, l'onglet actif souligné, un nombre en petit à côté du libellé si `count`.
 * L'état vit chez l'appelant (en général dans l'URL, via useUrlChoice).
 */
export default function SubTabs<T extends string>({ label, value, onChange, tabs }: {
  /** Nom de l'ensemble d'onglets, lu par les lecteurs d'écran. */
  label: string;
  value: T;
  onChange: (v: T) => void;
  tabs: { value: T; label: string; count?: number }[];
}) {
  return (
    <div className="subtabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={t.value === value}
          className={t.value === value ? "active" : ""} onClick={() => onChange(t.value)}>
          {t.label}
          {t.count !== undefined && <span className="subtab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
