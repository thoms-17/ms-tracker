import type { ReactNode } from "react";
import { Link } from "react-router-dom";

/** Carte centrée des pages publiques (inscription, vérification d'email, mot de passe). */
export function AuthCard({ children }: { children: ReactNode }) {
  return <div className="login-wrap"><div className="login-card">{children}</div></div>;
}

/** Message de fin ou d'erreur d'une page publique, avec un bouton vers l'accueil. */
export function AuthMessage({ title, children, action, primary = false }: {
  title: ReactNode; children: ReactNode; action: string; primary?: boolean;
}) {
  return (
    <>
      <h1 className="login-title">{title}</h1>
      <p className="login-sub">{children}</p>
      <Link to="/" className={`btn${primary ? " primary" : ""} login-submit login-link`}>{action}</Link>
    </>
  );
}
