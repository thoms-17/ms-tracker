/** Pastille ronde à l'initiale du pseudo ; teinte stable par personne, pour les distinguer. */
export default function Avatar({ name, small = false, large = false }: {
  name: string; small?: boolean; large?: boolean;
}) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className={`avatar${small ? " small" : ""}${large ? " large" : ""}`} aria-hidden="true"
      style={{ background: `linear-gradient(160deg, hsl(${h} 62% 52%), hsl(${h} 62% 38%))` }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}
