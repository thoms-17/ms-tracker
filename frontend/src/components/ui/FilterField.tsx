import { SearchIcon } from "./icons";
import { IconX } from "./action-icons";

/**
 * Champ de filtre d'une liste déjà affichée (≠ la recherche TMDB de l'en-tête) :
 * loupe à gauche, croix pour vider, Échap vide aussi.
 */
export default function FilterField({ value, onChange, placeholder }: {
  value: string; onChange: (v: string) => void; placeholder: string;
}) {
  return (
    <div className="filter-field">
      <SearchIcon />
      <input
        type="search" enterKeyHint="search" value={value} placeholder={placeholder} aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") onChange(""); }}
      />
      {value && (
        <button type="button" className="filter-clear" onClick={() => onChange("")} aria-label="Effacer le filtre" title="Effacer">
          <IconX size={14} />
        </button>
      )}
    </div>
  );
}
