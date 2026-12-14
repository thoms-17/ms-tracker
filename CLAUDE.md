# MS Tracker

Suivi de séries et de films façon TV Time, pour un petit groupe d'amis (accès sur invitation).
En ligne : https://ms-tracker.alwaysdata.net. Répondre en français.

## Stack
- **Back** : FastAPI + SQLite (WAL), Python. `api/` (app, `routers/`, `schemas.py`), `src/db/`
  (schéma + migrations idempotentes dans `schema.py`, lancées par `init_db` au démarrage ;
  `mutations.py`, `social.py`, `auth.py`…), `src/enrich/` (TMDB, avec un cache de 10 min).
- **Front** : React + Vite + TypeScript + TanStack Query, PWA. `frontend/src/` : `pages/`
  (`suivi/` = accueil et ses onglets, `auth/` = connexion), `components/` (`ui/`, `layout/`,
  `media/`, `watch/`, `social/`, `account/`), `api/` (`client.ts` = tous les appels, `types.ts`,
  `queries.ts`, `refresh.ts`), `hooks/` (`watch.ts` = `useOptimisticWatch`, `social.ts`,
  `watchlist.ts`, `ui.ts`…), `utils/` (`format.ts`…). Styles dans `styles/` (base, components, pages, `mobile.css` ≤ 640px), style
  « liquid glass ».

## Commandes
- `make dev` : uvicorn :8000 + Vite :5173, **sans auto-reload** (redémarrer après un changement Python).
- `make test` : tests back (pytest).
- Front : `cd frontend && ./node_modules/.bin/tsc --noEmit -p tsconfig.json && npm run build`
  (puis supprimer `tsconfig.tsbuildinfo`).
- Tests front : `cd frontend && npm test` (Vitest, fichiers `*.test.ts` à côté du code testé ;
  fonctions pures de `utils/`). Lancés aussi par la CI et avant chaque déploiement.
- `make release V=X.Y.Z` : fusion develop → prod, tag, push ; le tag déclenche le déploiement
  GitHub Actions. Vérifier avec `/api/version`. Voir `DEPLOY.md`. Remplir d'abord les
  nouveautés (voir Règles).

## Modèle de données (essentiel)
- Multi-utilisateur : chaque utilisateur a sa propre copie des séries et épisodes ; on les relie
  entre comptes par `tmdb_id` + (saison, numéro).
- Compteur de visionnages par épisode ou film. « Passage » = min des compteurs des épisodes
  réguliers sortis + 1 (revisionnage).
- **Groupes de visionnage** (`watch_groups`, `watch_group_members`) : un groupe par série et par
  personne ; ce qu'un membre coche est recopié chez les membres actifs (pas de renvoi, seulement si
  le destinataire ne l'a pas vu dans son passage en cours) ; décocher reste personnel ; pause
  personnelle ; « Rattraper » = épisodes vus par au moins un autre membre.
- Protection contre un écran pas à jour : le front envoie `expected` (le compteur affiché), et le
  serveur ne fait rien si la valeur ne correspond plus.

## Conventions UI
- Boutons d'en-tête : `components/ui/HeaderActions.tsx` (`MainAction`, `IconAction` avec `compact`,
  `tone` et `badge`, `ConfirmIconAction`). Toute confirmation passe par `ConfirmModal`, jamais par
  `window.confirm` ni par un « cliquer deux fois ».
- Icônes dans `components/ui/action-icons.tsx` ; avatars dans `components/ui/Avatar.tsx`.
- Onglet actif porté par l'URL (`?tab=`).
- Sous-onglets d'une page : `components/ui/SubTabs.tsx` (texte centré, actif souligné) ; menu de
  choix à icône (tri…) : `ChoiceMenu.tsx` ; filtre d'une liste : `FilterField.tsx`.

## Règles
- Ne jamais commiter de données perso : `data/*.db`, `data/backups/`, `tvtime-*.json`, `*.local.md`
  (ignorés par git). Le dépôt est public : pas d'email, de mot de passe ni de nom de compte réel.
- Comptes de test locaux : `data/comptes-test.local.md`.
- Sauvegarder une base SQLite avec `sqlite3 db ".backup fichier"`, jamais `cp`.
- **Nouveautés à chaque nouvelle version** : avant toute release, ajouter EN TÊTE de
  `frontend/src/changelog.ts` une entrée au numéro exact du tag (`version`, `date`, `items`
  étiquetés `new` / `improve` / `fix`), commitée sur develop avant `make release`. C'est elle
  que montre la popup « Quoi de neuf ? » et la page `/nouveautes` ; sans entrée, pas de popup.
  Rédiger pour les utilisateurs (ce qu'ils voient changer, sans détail technique), à partir des
  commits depuis le dernier tag, et faire valider le texte par l'utilisateur.
- Commit, push et release seulement à la demande de l'utilisateur. Les commandes SSH sur le
  serveur de prod, c'est l'utilisateur qui les lance.
