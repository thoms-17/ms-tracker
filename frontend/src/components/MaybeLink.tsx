import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/**
 * Lien interne si `to` est connu, simple bloc sinon (ex. film sans fiche TMDB).
 * `as` : balise du bloc (même classe, donc même rendu).
 */
export default function MaybeLink({ to, className, children, as = "div" }: {
  to: string | null; className?: string; children: ReactNode; as?: "div" | "span";
}) {
  if (to) return <Link to={to} className={className}>{children}</Link>;
  const Tag = as;
  return <Tag className={className}>{children}</Tag>;
}
