import { useEffect } from "react";
import { CHANGELOG, markNewsSeen } from "../changelog";
import BackLink from "../components/ui/BackLink";
import { NewsList } from "../components/layout/News";

/** Historique complet des nouveautés ; l'ouvrir vaut lecture. */
export default function Nouveautes({ username }: { username: string }) {
  useEffect(() => markNewsSeen(username), [username]);

  return (
    <div className="news-page">
      <BackLink />
      <h2>Nouveautés</h2>
      <p className="muted news-current">Vous utilisez la version {__APP_VERSION__}.</p>
      <NewsList entries={CHANGELOG} />
    </div>
  );
}
