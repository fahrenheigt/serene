# Mixeur de compositions sonores — Design

Date : 2026-06-16
Statut : validé (design), prêt pour plan d'implémentation

## Contexte

L'app (Angular/Ionic) joue **un seul son d'ambiance à la fois**. `AudioService`
génère un buffer Web Audio par son (`gen*`), le route via un `connectFilter` +
`buildLFOs`, puis un unique `masterGain`. `play(sound)` arrête tout et joue le
nouveau son. L'UI (`SoundPickerComponent`) est en sélection unique ; `timer.page`
appelle `audio.play()` et pilote un volume global ; `settings.page` stocke un
`defaultSound: string` ; `session.sound: string`.

## Objectif

Passer à un **mixeur de compositions multi-couches** : plusieurs ambiances jouent
simultanément, chacune activable/désactivable avec **son propre volume**, sous un
**volume général**. Les oiseaux de forêt sont la couche de base typique. Mixeur
**global** : n'importe quelles couches peuvent se combiner.

En parallèle : retirer le vent/bruissement de la base forêt (devient une couche),
et rendre les oiseaux encore plus naturels.

## Architecture — moteur audio (`AudioService`)

Approche retenue : **un pipeline indépendant par couche** (rejet du buffer
pré-mixé, qui interdit le réglage de volume en direct).

Chaque couche active :

```
bufferSource (loop) → connectFilter(layer) → layerGain → masterGain → destination
                    + buildLFOs(layer) (vers layerGain.gain le cas échéant)
```

État interne :

- `private layers = new Map<LayerId, { nodes: AudioNode[]; gain: GainNode }>()`
- `private masterGain: GainNode` (volume général)
- `masterVolume: number`, et un volume mémorisé par couche.

API publique :

- `setLayer(id: LayerId, on: boolean): void` — crée/démarre ou arrête/détruit le
  pipeline de la couche.
- `setLayerVolume(id: LayerId, v: number): void` — règle `layerGain.gain`.
- `setMasterVolume(v: number): void`
- `activeLayers(): LayerId[]`, `isLayerOn(id): boolean`, `layerVolume(id): number`
- `applyComposition(comp: { id: LayerId; volume: number }[]): void` — applique un
  ensemble de couches (utilisé au démarrage / restauration du défaut).
- `stopAll(): void`

Notes :

- `connectFilter` et `buildLFOs` sont déjà indexés par identifiant de son : ils
  sont réutilisés par couche (la cible des LFO devient le `layerGain` de la
  couche, pas le master).
- La génération de buffer (45 s, crossfade loop) reste inchangée, invoquée par
  couche à l'activation.
- Les chimes/tick (`playChimeUp/Down`, `playTick`, `previewChime`) restent tels
  quels (indépendants du mixeur).

## Catalogue de couches

On éclate l'actuel « Forêt » et on expose chaque ambiance comme couche :

| id | Label | Source générateur |
|----|-------|-------------------|
| `birds` | Oiseaux | nouveau `genBirds` (extrait de `genForest`) |
| `leaves` | Feuillages / vent léger | nouveau `genLeaves` (Layer 2 de la forêt) |
| `rain` | Pluie | `genRain` |
| `crickets` | Grillons | nouveau `genCrickets` (extrait de `genFire`) |
| `creek` | Ruisseau | nouveau `genCreek` (extrait de `genForest`) |
| `ocean` | Océan | `genOcean` |
| `fire` | Feu de camp | `genFire` (sans les grillons) |
| `wind` | Vent (rafales) | `genWind` |
| `brown-noise` | Bruit brun | `genBrownNoise` |
| `white-noise` | Bruit rose | `genPinkNoise` |

- `genForest` est supprimé/remplacé : ses composantes deviennent `birds`,
  `leaves`, `creek` (couches séparées).
- `genFire` perd sa couche grillons (déplacée dans `genCrickets`).
- `AMBIENT_SOUNDS` est remplacé par un catalogue `LAYERS: { id, label, desc,
  icon? }[]`. `silence` disparaît (mixeur vide = silence).

## Données

- `Settings.defaultSound: string` → `defaultComposition: { id: LayerId; volume:
  number }[]`. Migration : un `defaultSound` existant ('forest', 'rain'…) devient
  `[{ id, volume: 1 }]` ; `'silence'` → `[]`.
- `Session.sound: string` : on y stocke un résumé lisible de la composition
  (ids actifs joints, ex. `"birds+rain"`) pour l'historique.
- Le service de stockage/réglages persiste `defaultComposition` ; la composition
  courante est restaurée au lancement.

## UI — le picker devient un mixeur

`SoundPickerComponent` → mixeur dans le même bottom-sheet :

```
┌─────────────────────────────┐
│  Composition           ✕    │
│  Volume général  ──●─────    │
│ ───────────────────────────  │
│ 🐦 Oiseaux        [ON ●] ──●──│
│ 🍃 Feuillages     [ON ●] ─●───│
│ 🌧️ Pluie          [off ]      │
│ 🦗 Grillons       [ON ●] ──●─ │
│ 💧 Ruisseau       [off ]      │
│ 🌊 Océan          [off ]      │
│ 🔥 Feu de camp    [off ]      │
└─────────────────────────────┘
```

- Chaque ligne : nom + interrupteur ; quand actif, un curseur de volume de couche
  apparaît.
- Volume général en haut du sheet.
- Le bouton d'ouverture résume la composition (nombre de couches ou libellés).
- `timer.page` : `selectSound` disparaît au profit d'événements
  `toggleLayer(id)` / `setLayerVolume(id, v)` / `setMasterVolume(v)` reliés à
  `AudioService`. Le slider de volume existant devient le volume général.
- `settings.page` : l'option « Ambiance par défaut » (sélection unique) devient
  l'édition de la **composition par défaut**, en réutilisant le **même composant
  mixeur** (couches + volumes) que sur l'écran timer.
- SCSS dans des fichiers `.scss` séparés (pas de styles inline).

## Oiseaux plus naturels (tâche dédiée, non architecturale)

- **Phrasé / timing** : regrouper les chants en bouffées avec de vrais silences ;
  occasionnelle **réponse** entre deux oiseaux (call-and-response léger).
- **Variété de timbre par cri** : varier le contenu harmonique / la richesse d'un
  cri à l'autre (certains plus purs, d'autres plus riches), en plus de la
  distance + réverbération déjà en place.

## Hors périmètre (v1)

- Pas de **bibliothèque de compositions nommées** sauvegardables/rappelables : on
  persiste uniquement la composition courante comme défaut. Évolution future
  possible.
- Pas de changement aux chimes/tick ni au déroulé de la séance.

## Vérification

- `npx tsc --noEmit -p tsconfig.app.json` sans erreur.
- Lancement de l'app : activer/désactiver plusieurs couches simultanément,
  vérifier le réglage de volume par couche **en direct** (sans coupure) et le
  volume général ; vérifier la persistance de la composition par défaut ; vérifier
  que l'historique de séance enregistre la composition.
