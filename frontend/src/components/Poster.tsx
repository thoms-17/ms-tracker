/**
 * Affiche d'un titre, ou cadre vide de même taille si l'image manque. `url` : déjà
 * construite (posterUrl…) ; `empty` : classe en plus sur le cadre vide (ex. « ph »).
 */
export default function Poster({ url, className, alt = "", empty, lazy = false, emptyAs = "span" }: {
  url: string | null;
  className: string;
  alt?: string;
  empty?: string;
  lazy?: boolean;
  /** Balise du cadre vide (certaines feuilles de style visent un `div`). */
  emptyAs?: "span" | "div";
}) {
  if (url) return <img className={className} src={url} alt={alt} loading={lazy ? "lazy" : undefined} />;
  const Empty = emptyAs;
  return <Empty className={empty ? `${className} ${empty}` : className} />;
}
