# API de persistance — Serene

Petite API Express + TypeScript qui persiste les **séances** et les **réglages**
dans un fichier JSON (`server/data/db.json`). Isolée du front (branche
`feature/persistence-api`) : le front Angular n'est pas encore branché dessus.

## Lancer

```bash
cd server
npm install
npm run dev      # rechargement à chaud (tsx watch), port 3001 par défaut
# ou
npm start
```

Port configurable via `PORT` (ex. `PORT=4000 npm run dev`).
`npm run typecheck` vérifie les types sans démarrer.

## Endpoints

Base : `http://localhost:3001`

| Méthode | Route | Description |
|---------|-------|-------------|
| GET | `/api/health` | `{ ok: true }` |
| GET | `/api/sessions` | Liste des séances (plus récentes en tête) |
| POST | `/api/sessions` | Ajoute une séance (corps sans `id`) → renvoie la séance créée (201) |
| PUT | `/api/sessions` | Remplace tout le tableau (corps = `Session[]`) — utilisé par le front |
| DELETE | `/api/sessions/:id` | Supprime une séance (204, ou 404 si absente) |
| GET | `/api/settings` | Réglages courants (`null` si jamais enregistrés) |
| PUT | `/api/settings` | Remplace les réglages (corps = objet `Settings`) |

### Corps d'une séance (POST `/api/sessions`)

```json
{
  "startTime": "2026-06-18T10:00:00.000Z",
  "endTime": "2026-06-18T10:10:00.000Z",
  "duration": 600,
  "completed": true,
  "sound": "birds+rain"
}
```

`startTime`, `endTime` (string) et `duration` (number) sont requis ; `completed`
et `sound` ont des valeurs par défaut.

## Stockage

Fichier `server/data/db.json` (créé au premier écrit), ignoré par git :

```json
{ "sessions": [ ... ], "settings": { ... } | null }
```

## Brancher le front (étape suivante, non incluse)

Le `StorageService` Angular (`src/app/services/storage.service.ts`) pourra appeler
ces endpoints (avec repli sur `localStorage` si l'API est indisponible). Non
réalisé sur cette branche par choix de périmètre.
