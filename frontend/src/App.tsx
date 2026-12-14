import { useEffect } from "react";
import { Link, Route, Routes } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "./api/client";
import { clearPersistedCache } from "./api/persist";
import { useMe } from "./api/queries";
import AutoSync from "./components/layout/AutoSync";
import BottomNav from "./components/layout/BottomNav";
import OfflineGate from "./components/layout/OfflineGate";
import SearchBar from "./components/media/SearchBar";
import Spinner from "./components/ui/Spinner";
import Toast from "./components/ui/Toast";
import UserMenu from "./components/layout/UserMenu";
import { NewsButton, NewsPopup } from "./components/layout/News";
import Landing from "./pages/auth/Landing";
import Register from "./pages/auth/Register";
import VerifyEmail from "./pages/auth/VerifyEmail";
import ResetPassword from "./pages/auth/ResetPassword";
import Suivi from "./pages/suivi/Suivi";
import SeriesDetail from "./pages/SeriesDetail";
import SeriesPreview from "./pages/SeriesPreview";
import MoviePreview from "./pages/MoviePreview";
import Friends from "./pages/Friends";
import Nouveautes from "./pages/Nouveautes";
import Profile from "./pages/Profile";
import Watchlist from "./pages/Watchlist";

export default function App() {
  const qc = useQueryClient();
  const me = useMe();

  // Session expirée en cours d'usage (401 sur une requête) → repasse au login.
  // On efface aussi la copie locale : plus de session valide, plus de raison de
  // garder l'historique sur l'appareil (un autre compte pourrait s'y connecter).
  useEffect(() => {
    const onUnauth = () => {
      qc.setQueryData(["me"], null);
      clearPersistedCache();
    };
    window.addEventListener("auth:unauthorized", onUnauth);
    return () => window.removeEventListener("auth:unauthorized", onUnauth);
  }, [qc]);

  if (me.isLoading) return <Spinner full />;
  // Échec réseau (≠ 401) : on ne déconnecte pas l'utilisateur pour autant.
  // Sans ça, un simple réveil hors ligne renverrait vers l'écran de connexion.
  if (me.error && !(me.error instanceof ApiError && me.error.status === 401)) {
    return <OfflineGate onRetry={() => me.refetch()} pending={me.isFetching} />;
  }
  if (!me.data) {
    // Non connecté : vitrine + pages publiques d'inscription / vérification d'email.
    return (
      <Routes>
        <Route path="/register/:token" element={<Register />} />
        <Route path="/verify/:token" element={<VerifyEmail />} />
        <Route path="/reset/:token" element={<ResetPassword />} />
        <Route path="*" element={<Landing />} />
      </Routes>
    );
  }

  return (
    <>
      <header>
        <Link to="/"><h1>MS Tracker</h1></Link>
        <SearchBar />
        <div className="header-end">
          <NewsButton username={me.data.username} />
          <UserMenu username={me.data.username} />
        </div>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Suivi />} />
          <Route path="/series/:uuid" element={<SeriesDetail />} />
          <Route path="/tmdb/tv/:tmdbId" element={<SeriesPreview />} />
          <Route path="/tmdb/movie/:tmdbId" element={<MoviePreview />} />
          <Route path="/amis" element={<Friends />} />
          <Route path="/profil" element={<Profile />} />
          <Route path="/watchlist" element={<Watchlist />} />
          <Route path="/nouveautes" element={<Nouveautes username={me.data.username} />} />
        </Routes>
      </main>
      <BottomNav />
      <Toast />
      <NewsPopup username={me.data.username} />
      <AutoSync />
    </>
  );
}
