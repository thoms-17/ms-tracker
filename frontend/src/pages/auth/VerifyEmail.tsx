import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { AuthCard, AuthMessage } from "../../components/account/AuthCard";

/** Vérification d'email via lien reçu par mail : /verify/:token */
export default function VerifyEmail() {
  const { token = "" } = useParams();
  // useQuery (et non useMutation) : React Query dédoublonne l'appel, ce qui évite
  // que le double-montage de StrictMode ne consomme le token deux fois.
  const verify = useQuery({
    queryKey: ["verify", token],
    queryFn: () => api.verifyEmail(token),
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  });

  return (
    <AuthCard>
      {verify.isLoading && <p className="muted">Vérification en cours…</p>}
      {verify.isError && (
        <AuthMessage title="Lien invalide" action="Retour à l'accueil">
          Ce lien de vérification est invalide ou a expiré.
        </AuthMessage>
      )}
      {verify.isSuccess && (
        <AuthMessage title="Email vérifié" action="Se connecter" primary>
          Ton compte <strong>{verify.data.username}</strong> est activé. Tu peux maintenant te connecter.
        </AuthMessage>
      )}
    </AuthCard>
  );
}
