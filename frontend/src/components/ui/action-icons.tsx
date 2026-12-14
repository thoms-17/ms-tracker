/** Icônes des boutons d'action des pages films et séries (SVG, currentColor). Celles de la barre du bas sont dans icons.tsx. */
type P = { size?: number };

const svg = (size: number, children: React.ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const IconCheck = ({ size = 20 }: P) => svg(size, <path d="M5 12.5l4.5 4.5L19 7.5" />);
export const IconPlus = ({ size = 20 }: P) => svg(size, <path d="M12 5v14M5 12h14" />);
export const IconMinus = ({ size = 20 }: P) => svg(size, <path d="M5 12h14" />);
export const IconRepeat = ({ size = 20 }: P) => svg(size, <>
  <path d="M17 2.5l3 3-3 3" /><path d="M4 11.5v-1a5 5 0 0 1 5-5h11" />
  <path d="M7 21.5l-3-3 3-3" /><path d="M20 12.5v1a5 5 0 0 1-5 5H4" />
</>);
export const IconTrash = ({ size = 20 }: P) => svg(size, <>
  <path d="M4 7h16M10 11v6M14 11v6" />
  <path d="M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4.5h6V7" />
</>);
export const IconPlay = ({ size = 20 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
  </svg>
);
export const IconUsers = ({ size = 20 }: P) => svg(size, <>
  <circle cx="9" cy="8" r="3.5" />
  <path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5" />
  <path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.9.8 3.1 2.6 3.5 5.2" />
</>);
export const IconPause = ({ size = 18 }: P) => svg(size, <path d="M9 5v14M15 5v14" />);
export const IconLeave = ({ size = 18 }: P) => svg(size, <>
  <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" /><path d="M10 16l-4-4 4-4M6 12h10" />
</>);
export const IconCatchUp = ({ size = 18 }: P) => svg(size, <path d="M5 6l6 6-6 6M13 6l6 6-6 6" />);
export const IconX = ({ size = 18 }: P) => svg(size, <path d="M6 6l12 12M18 6L6 18" />);
export const IconUserPlus = ({ size = 18 }: P) => svg(size, <>
  <circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5" />
  <path d="M19 8v6M16 11h6" />
</>);
/** Signet « À regarder plus tard » : vide, ou plein une fois le titre dans la liste. */
export const IconBookmark = ({ size = 20, filled = false }: P & { filled?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"}
    stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6.5 3.5h11a1 1 0 0 1 1 1V21l-6.5-4.5L5.5 21V4.5a1 1 0 0 1 1-1z" />
  </svg>
);
export const IconEye = ({ size = 20 }: P) => svg(size, <>
  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
  <circle cx="12" cy="12" r="3" />
</>);
export const IconEyeOff = ({ size = 20 }: P) => svg(size, <>
  <path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3 3.9M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
  <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  <path d="M3 3l18 18" />
</>);
/** Thème sombre : croissant de lune */
export const IconMoon = ({ size = 18 }: P) => svg(size, <path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z" />);
/** Thème clair : ampoule allumée (rayons autour) */
export const IconBulb = ({ size = 18 }: P) => svg(size, <>
  <path d="M9.5 17.5h5M10.5 20.5h3" />
  <path d="M14.5 15c.1-.8.6-1.4 1.2-2a4.5 4.5 0 1 0-7.4 0c.6.6 1.1 1.2 1.2 2" />
  <path d="M12 1.5V3M3 9.5h1.5M19.5 9.5H21M5.6 3.6l1 1M18.4 3.6l-1 1" />
</>);
/** Tri : flèche vers le haut et flèche vers le bas */
export const IconSort = ({ size = 18 }: P) => svg(size, <>
  <path d="M7 20V4M3.5 7.5L7 4l3.5 3.5" /><path d="M17 4v16M13.5 16.5L17 20l3.5-3.5" />
</>);
/** Affichage en grille d'affiches */
export const IconGrid = ({ size = 18 }: P) => svg(size, <>
  <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
  <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
</>);
/** Affichage en liste */
export const IconList = ({ size = 18 }: P) => svg(size, <>
  <path d="M9 6h11M9 12h11M9 18h11" /><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" strokeWidth={3} />
</>);
