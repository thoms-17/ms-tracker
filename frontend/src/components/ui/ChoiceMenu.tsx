import { useCallback, useState, type ReactNode } from "react";
import { useCloseOnScroll, useEscape } from "../../hooks/ui";
import { IconCheck } from "./action-icons";

/**
 * Bouton rond à icône qui ouvre un menu de choix exclusifs (ex. le tri de « Vus ») :
 * le choix courant est coché, et `dot` pose une pastille sur l'icône pour signaler
 * un réglage différent de celui par défaut.
 */
export default function ChoiceMenu<T extends string>({ icon, label, value, options, onChange, dot }: {
  icon: ReactNode; label: string; value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void; dot?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  // Menu ancré au bouton : un défilement le décrocherait.
  useCloseOnScroll(close, open);
  useEscape(close, open);

  return (
    <div className="choice-menu">
      <button type="button" className={`tool-btn${open ? " active" : ""}`} onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label}>
        {icon}
        {dot && <span className="tool-dot" />}
      </button>
      {open && (
        <>
          <div className="menu-backdrop" onClick={close} />
          <div className="choice-pop" role="menu" aria-label={label}>
            <div className="choice-head">{label}</div>
            {options.map((o) => (
              <button key={o.value} type="button" role="menuitemradio" aria-checked={o.value === value}
                className={`menu-item${o.value === value ? " checked" : ""}`}
                onClick={() => { onChange(o.value); close(); }}>
                <span>{o.label}</span>
                {o.value === value && <IconCheck size={16} />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
