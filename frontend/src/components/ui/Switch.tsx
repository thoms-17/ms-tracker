import type { ReactNode } from "react";

/**
 * Interrupteur (role="switch"). `icon` : dessin dans la pastille ; `tone="theme"` :
 * piste ambrée allumée, sombre éteinte (interrupteur clair / sombre).
 */
export default function Switch({ checked, onChange, label, disabled, icon, tone }: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  icon?: ReactNode;
  tone?: "theme";
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} title={label}
      disabled={disabled} className={`switch${tone ? ` ${tone}` : ""}`} onClick={() => onChange(!checked)}>
      <span className="switch-knob">{icon}</span>
    </button>
  );
}
