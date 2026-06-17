# Mixeur de compositions sonores — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformer l'app d'un lecteur d'un seul son d'ambiance en un mixeur multi-couches où plusieurs ambiances jouent simultanément, chacune avec son propre volume, sous un volume général.

**Architecture:** `AudioService` passe d'un buffer/`masterGain` unique à un pipeline indépendant par couche (`bufferSource → filtres → layerGain → masterGain`). L'ancien `genForest` est éclaté en couches `birds`/`leaves`/`creek` ; les grillons sont extraits du feu. L'UI `SoundPickerComponent` est remplacée par un `MixerComponent` (présentationnel, contrôlé) réutilisé dans le timer et les réglages. Le modèle de données passe de `defaultSound: string` à `defaultComposition: CompositionLayer[]`.

**Tech Stack:** Angular 17+ standalone, Ionic, Web Audio API, TypeScript, localStorage.

**Contraintes projet (IMPORTANT) :**
- **Pas de framework de test** dans ce dépôt. La vérification de chaque tâche se fait par `npx tsc --noEmit -p tsconfig.app.json` (zéro erreur) **et** une écoute manuelle (`npm start` → onglet timer). Aucune tâche n'introduit de tests unitaires.
- **Ne jamais committer automatiquement.** L'utilisateur committe via TortoiseGit. Les étapes « Commit » sont des **jalons** : signaler à l'utilisateur qu'un point de commit est atteint, ne pas lancer `git commit`.
- SCSS **dans des fichiers `.scss` séparés** (jamais de styles inline).

---

## Structure des fichiers

| Fichier | Responsabilité | Action |
|---|---|---|
| `src/app/models/session.model.ts` | Types `CompositionLayer`, `Settings.defaultComposition`, `Session.sound` | Modifier |
| `src/app/services/session.service.ts` | Migration `defaultSound`→`defaultComposition` dans `SettingsService.load` | Modifier |
| `src/app/services/audio.service.ts` | Catalogue `LAYERS`/`LayerId` + moteur multi-couches + générateurs éclatés | Modifier (gros) |
| `src/app/components/mixer/mixer.component.ts` | Composant mixeur présentationnel (contrôlé) | Créer |
| `src/app/components/mixer/mixer.component.scss` | Styles du mixeur | Créer |
| `src/app/components/sound-picker/*` | Ancien picker mono | Supprimer |
| `src/app/pages/timer/timer.page.ts` | Câblage mixeur live + volume général + résumé de session | Modifier |
| `src/app/pages/settings/settings.page.ts` | Éditeur de composition par défaut (réutilise `MixerComponent`) | Modifier |
| `src/app/app.component.ts` | Applique la composition par défaut au démarrage | Modifier |

---

## Task 1 : Modèle de données (composition)

**Files:**
- Modify: `src/app/models/session.model.ts`
- Modify: `src/app/services/session.service.ts` (`SettingsService.load`)

- [ ] **Step 1: Ajouter le type `CompositionLayer` et remplacer `defaultSound`**

Dans `src/app/models/session.model.ts`, remplacer `defaultSound: string;` (dans `Settings`) et la valeur de `DEFAULT_SETTINGS` :

```ts
export interface CompositionLayer {
  id: string;
  volume: number;
}
```

Dans l'interface `Settings`, remplacer la ligne `defaultSound: string;` par :

```ts
  defaultComposition: CompositionLayer[];
```

Dans `DEFAULT_SETTINGS`, remplacer `defaultSound: 'silence',` par :

```ts
  defaultComposition: [{ id: 'birds', volume: 0.8 }],
```

(`Session.sound: string` reste inchangé : il stockera un résumé type `"birds+rain"`.)

- [ ] **Step 2: Migration dans `SettingsService.load`**

Dans `src/app/services/session.service.ts`, méthode `load()`, remplacer le corps par une version qui migre un ancien `defaultSound` :

```ts
  async load(): Promise<void> {
    const data = await this.storage.get<Partial<Settings> & { defaultSound?: string }>(SETTINGS_KEY);
    const merged: Settings = { ...DEFAULT_SETTINGS, ...data } as Settings;
    // Migration: ancien réglage mono `defaultSound` → `defaultComposition`.
    if (data && 'defaultSound' in data && !data.defaultComposition) {
      const old = data.defaultSound;
      merged.defaultComposition = old && old !== 'silence' ? [{ id: old, volume: 0.8 }] : [];
      delete (merged as Partial<Settings> & { defaultSound?: string }).defaultSound;
    }
    this.settings$.next(merged);
    this.applyTheme(merged.theme);
  }
```

- [ ] **Step 3: Vérifier la compilation**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: des erreurs UNIQUEMENT dans les fichiers qui référencent encore `defaultSound` (`settings.page.ts`) — elles seront corrigées en Task 7. Aucune erreur dans `session.model.ts` / `session.service.ts`.

- [ ] **Step 4: Jalon commit (manuel via TortoiseGit)** — « data model: defaultComposition ».

---

## Task 2 : Moteur multi-couches dans `AudioService`

**Files:**
- Modify: `src/app/services/audio.service.ts`

But : remplacer l'état et l'API mono par un moteur de couches. Conserver intégralement les `gen*`, `chain`, `connectFilter`, `buildLFOs`, `addLFO`, `smooth`, `crossfadeLoop`, les chimes et `playTick` (adaptations ciblées seulement).

- [ ] **Step 1: Remplacer le type/catalogue exporté en tête de fichier**

Remplacer le bloc `export type AmbientSound = ...` et `export const AMBIENT_SOUNDS = [...]` par :

```ts
export type LayerId =
  | 'birds' | 'leaves' | 'creek' | 'crickets'
  | 'rain' | 'ocean' | 'fire' | 'wind'
  | 'brown-noise' | 'white-noise';

export interface LayerInfo { id: LayerId; label: string; desc: string; }

export const LAYERS: LayerInfo[] = [
  { id: 'birds',       label: 'Oiseaux',      desc: 'Chants d’oiseaux dans les bois' },
  { id: 'leaves',      label: 'Feuillages',   desc: 'Bruissement léger des feuilles' },
  { id: 'creek',       label: 'Ruisseau',     desc: 'Filet d’eau au loin' },
  { id: 'crickets',    label: 'Grillons',     desc: 'Chant de grillons, le soir' },
  { id: 'rain',        label: 'Pluie',        desc: 'Gouttelettes et averse' },
  { id: 'ocean',       label: 'Océan',        desc: 'Vagues et ressac' },
  { id: 'fire',        label: 'Feu de camp',  desc: 'Crépitements de bois' },
  { id: 'wind',        label: 'Vent',         desc: 'Rafales et souffles' },
  { id: 'brown-noise', label: 'Bruit brun',   desc: 'Grave et enveloppant' },
  { id: 'white-noise', label: 'Bruit rose',   desc: 'Doux et uniforme' },
];
```

- [ ] **Step 2: Remplacer l'état de la classe et `ensureContext`**

Remplacer les champs `private nodes`, `currentSound`, `volume` par l'état multi-couches (garder `ctx`, `masterGain`) :

```ts
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private layers = new Map<LayerId, { gain: GainNode; nodes: AudioNode[] }>();
  private volumes = new Map<LayerId, number>();
  masterVolume = 0.5;
```

Adapter `ensureContext` pour utiliser `masterVolume` :

```ts
  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') { this.ctx.resume(); }
    return this.ctx;
  }
```

- [ ] **Step 3: Supprimer `play()` et `stop()` mono, ajouter l'API de couches**

Supprimer les méthodes `play(sound)`, `stop()`, `setVolume(v)` existantes. Les remplacer par :

```ts
  // --- Layer mixer API ---

  isLayerOn(id: LayerId): boolean { return this.layers.has(id); }
  layerVolume(id: LayerId): number { return this.volumes.get(id) ?? 0.8; }
  activeLayers(): LayerId[] { return [...this.layers.keys()]; }

  currentComposition(): { id: LayerId; volume: number }[] {
    return this.activeLayers().map(id => ({ id, volume: this.layerVolume(id) }));
  }

  setMasterVolume(v: number): void {
    this.masterVolume = v;
    if (this.masterGain) this.masterGain.gain.value = v;
  }

  setLayer(id: LayerId, on: boolean): void {
    if (on && !this.layers.has(id)) this.startLayer(id);
    else if (!on && this.layers.has(id)) this.stopLayer(id);
  }

  setLayerVolume(id: LayerId, v: number): void {
    this.volumes.set(id, v);
    const l = this.layers.get(id);
    if (l) l.gain.gain.value = v;
  }

  applyComposition(comp: { id: string; volume: number }[]): void {
    const wanted = new Set(comp.map(c => c.id));
    for (const id of this.activeLayers()) {
      if (!wanted.has(id)) this.stopLayer(id);
    }
    for (const c of comp) {
      const id = c.id as LayerId;
      if (!LAYERS.some(l => l.id === id)) continue;
      this.volumes.set(id, c.volume);
      if (!this.layers.has(id)) this.startLayer(id);
      else this.setLayerVolume(id, c.volume);
    }
  }

  stopAll(): void {
    for (const id of this.activeLayers()) this.stopLayer(id);
  }

  private startLayer(id: LayerId): void {
    const ctx = this.ensureContext();
    const sr = ctx.sampleRate;
    const seconds = 45;
    const buffer = ctx.createBuffer(2, sr * seconds, sr);
    const L = buffer.getChannelData(0);
    const R = buffer.getChannelData(1);
    this.generate(id, L, R, sr);
    this.crossfadeLoop(L, sr, 4);
    this.crossfadeLoop(R, sr, 4);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const nodes: AudioNode[] = [source];

    const filtered = this.connectFilter(ctx, source, id, nodes);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(this.volumes.get(id) ?? 0.8, ctx.currentTime + 1.5);
    filtered.connect(gain);
    gain.connect(this.masterGain!);
    nodes.push(gain);

    this.buildLFOs(ctx, id, gain, nodes);
    source.start();
    this.layers.set(id, { gain, nodes });
  }

  private stopLayer(id: LayerId): void {
    const l = this.layers.get(id);
    if (!l) return;
    for (const n of l.nodes) {
      try {
        if (n instanceof AudioBufferSourceNode || n instanceof OscillatorNode) n.stop();
        n.disconnect();
      } catch { /* already stopped */ }
    }
    this.layers.delete(id);
  }

  private generate(id: LayerId, L: Float32Array, R: Float32Array, sr: number): void {
    switch (id) {
      case 'brown-noise': this.genBrownNoise(L, R, sr); break;
      case 'white-noise': this.genPinkNoise(L, R, sr); break;
      case 'rain': this.genRain(L, R, sr); break;
      case 'ocean': this.genOcean(L, R, sr); break;
      case 'birds': this.genBirds(L, R, sr); break;
      case 'leaves': this.genLeaves(L, R, sr); break;
      case 'creek': this.genCreek(L, R, sr); break;
      case 'crickets': this.genCrickets(L, R, sr); break;
      case 'wind': this.genWind(L, R, sr); break;
      case 'fire': this.genFire(L, R, sr); break;
    }
  }
```

(`genBirds`/`genLeaves`/`genCreek`/`genCrickets` sont créés en Task 3 — la compilation échouera jusque-là, c'est attendu.)

- [ ] **Step 4: Adapter `connectFilter` + `chain` pour écrire dans les nodes de la couche**

Changer la signature de `chain` pour recevoir le tableau `nodes` au lieu de `this.nodes` :

```ts
  private chain(
    ctx: AudioContext, input: AudioNode,
    filters: { type: BiquadFilterType; freq: number; q: number; gain?: number }[],
    nodes: AudioNode[],
  ): AudioNode {
    let node = input;
    for (const f of filters) {
      const bq = ctx.createBiquadFilter();
      bq.type = f.type;
      bq.frequency.value = f.freq;
      bq.Q.value = f.q;
      if (f.gain !== undefined) bq.gain.value = f.gain;
      node.connect(bq);
      node = bq;
      nodes.push(bq);
    }
    return node;
  }
```

Changer `connectFilter` : signature `(ctx, input, id: LayerId, nodes: AudioNode[])`, chaque `return this.chain(ctx, input, [...])` devient `return this.chain(ctx, input, [...], nodes)`. Remplacer le `case 'forest':` par des cas `birds`/`leaves`/`creek`/`crickets`, retirer le `case 'silence'`/`default: return input;` (garder un `default: return input;`). Cas à utiliser :

```ts
  private connectFilter(ctx: AudioContext, input: AudioNode, id: LayerId, nodes: AudioNode[]): AudioNode {
    switch (id) {
      case 'brown-noise': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 200, q: 0.7 },
        { type: 'peaking', freq: 80, q: 0.5 },
      ], nodes);
      case 'white-noise': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 2800, q: 0.2 },
        { type: 'highpass', freq: 120, q: 0.2 },
      ], nodes);
      case 'rain': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 3200, q: 0.3 },
        { type: 'highpass', freq: 120, q: 0.2 },
        { type: 'peaking', freq: 700, q: 0.4 },
      ], nodes);
      case 'ocean': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 4500, q: 0.4 },
        { type: 'highshelf', freq: 3500, q: 0.7, gain: 2 },
        { type: 'peaking', freq: 100, q: 0.6 },
        { type: 'peaking', freq: 300, q: 0.3 },
      ], nodes);
      case 'birds': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 6000, q: 0.3 },
        { type: 'highpass', freq: 200, q: 0.2 },
      ], nodes);
      case 'leaves': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 5000, q: 0.3 },
        { type: 'highpass', freq: 300, q: 0.3 },
      ], nodes);
      case 'creek': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 4000, q: 0.3 },
        { type: 'highpass', freq: 300, q: 0.3 },
      ], nodes);
      case 'crickets': return this.chain(ctx, input, [
        { type: 'highpass', freq: 2500, q: 0.4 },
        { type: 'lowpass', freq: 8000, q: 0.4 },
      ], nodes);
      case 'wind': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 2600, q: 0.4 },
        { type: 'peaking', freq: 200, q: 0.5 },
      ], nodes);
      case 'fire': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 5500, q: 0.4 },
        { type: 'highpass', freq: 90, q: 0.3 },
        { type: 'peaking', freq: 2500, q: 0.6, gain: 1 },
      ], nodes);
      default: return input;
    }
  }
```

- [ ] **Step 5: Adapter `buildLFOs` + `addLFO` pour cibler le gain de la couche**

```ts
  private buildLFOs(ctx: AudioContext, id: LayerId, target: GainNode, nodes: AudioNode[]): void {
    if (id === 'rain') this.addLFO(ctx, 0.02, 0.04, target, nodes);
    if (id === 'brown-noise') this.addLFO(ctx, 0.015, 0.06, target, nodes);
    if (id === 'white-noise') this.addLFO(ctx, 0.025, 0.05, target, nodes);
    if (id === 'leaves') this.addLFO(ctx, 0.03, 0.06, target, nodes);
    // birds, creek, crickets, ocean, wind, fire : dynamique déjà dans le buffer.
  }

  private addLFO(ctx: AudioContext, freq: number, depth: number, target: GainNode, nodes: AudioNode[]): void {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = freq;
    lfoGain.gain.value = depth;
    lfo.connect(lfoGain);
    lfoGain.connect(target.gain);
    lfo.start();
    nodes.push(lfo, lfoGain);
  }
```

- [ ] **Step 6: Vérifier la compilation (partielle attendue)**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: erreurs uniquement pour `genBirds`/`genLeaves`/`genCreek`/`genCrickets` manquants (Task 3) et pour les consommateurs (`timer.page`, `settings.page`, `sound-picker`) traités plus loin. Pas d'erreur dans le corps du moteur lui-même.

- [ ] **Step 7: Jalon commit (manuel)** — « audio: multi-layer engine ».

---

## Task 3 : Éclater les générateurs (forest → birds/leaves/creek ; crickets hors du feu)

**Files:**
- Modify: `src/app/services/audio.service.ts`

- [ ] **Step 1: Créer `genBirds`**

Remplacer la méthode `genForest(...)` entière par `genBirds(...)` ne contenant QUE la couche oiseaux (l'actuelle « Layer 3 » de la forêt) :

```ts
  private genBirds(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const birdCount = 18 + Math.floor(Math.random() * 12);
    for (let b = 0; b < birdCount; b++) {
      this.addBirdCall(L, R, sr, len);
    }
  }
```

(`addBirdCall` et `renderSyllable` existent déjà et restent inchangés ici — modifiés en Task 4.)

- [ ] **Step 2: Créer `genLeaves`**

Ajouter une méthode `genLeaves` reprenant l'actuelle « Layer 2 — foliage » de la forêt (le bloc `breeze`/`breezeAt` + le shush deux bandes sous le commentaire « Continuous foliage shush »). Elle écrit le shush en `=` (pas `+=`, c'est la base de sa couche) :

```ts
  private genLeaves(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const PI2f = 2 * Math.PI;
    const breeze = [
      { period: 9.7, phase: 0, amp: 0.1 },
      { period: 14.3, phase: 5.2, amp: 0.07 },
      { period: 23.1, phase: 2.6, amp: 0.05 },
    ];
    const breezeAt = (t: number): number => {
      let e = 0.78;
      for (const g of breeze) e += Math.sin(((t + g.phase) / g.period) * PI2f) * g.amp;
      return Math.max(0.45, Math.min(1, e));
    };
    const leafL = new Float32Array(len);
    const leafR = new Float32Array(len);
    const fineL = new Float32Array(len);
    const fineR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      leafL[i] = Math.random() * 2 - 1;
      leafR[i] = Math.random() * 2 - 1;
      fineL[i] = Math.random() * 2 - 1;
      fineR[i] = Math.random() * 2 - 1;
    }
    this.smooth(leafL, 2); this.smooth(leafR, 2);
    this.smooth(fineL, 1); this.smooth(fineR, 1);
    for (let i = 0; i < len; i++) {
      const env = breezeAt(i / sr);
      const shimL = 0.8 + 0.2 * Math.sin(PI2f * i / (sr * 3.1));
      const shimR = 0.8 + 0.2 * Math.sin(PI2f * i / (sr * 3.7) + 1.3);
      L[i] = (leafL[i] * 0.05 + fineL[i] * 0.022) * env * shimL;
      R[i] = (leafR[i] * 0.05 + fineR[i] * 0.022) * env * shimR;
    }
  }
```

(Niveaux relevés vs la sous-couche d'avant car `leaves` est désormais une couche autonome avec son propre `layerGain`.)

- [ ] **Step 3: Créer `genCreek`**

Reprendre l'actuelle « Layer 4 — distant creek » de la forêt, en écrivant en `=` :

```ts
  private genCreek(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const creekL = new Float32Array(len);
    const creekR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      creekL[i] = Math.random() * 2 - 1;
      creekR[i] = Math.random() * 2 - 1;
    }
    this.smooth(creekL, 2); this.smooth(creekR, 2);
    for (let i = 0; i < len; i++) {
      const env = 0.5 + 0.5 * Math.sin(2 * Math.PI * i / (sr * 8.3));
      L[i] = creekL[i] * 0.08 * env;
      R[i] = creekR[i] * 0.08 * env;
    }
  }
```

- [ ] **Step 4: Extraire `genCrickets` du feu**

Dans `genFire`, supprimer le bloc « Evening crickets » (la boucle `cricketVoices`). Créer une méthode `genCrickets` autonome (plus de voix, écriture en `=`, niveau relevé) :

```ts
  private genCrickets(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const voices = 3 + Math.floor(Math.random() * 3);
    for (let v = 0; v < voices; v++) {
      const freq = 4200 + Math.random() * 900;
      const pan = Math.random();
      const amp = 0.02 + Math.random() * 0.01;
      const period = 0.3 + Math.random() * 0.25;
      const pulses = 3 + Math.floor(Math.random() * 3);
      let t = Math.random() * period;
      while (t * sr < len - sr) {
        let off = Math.floor(t * sr);
        for (let k = 0; k < pulses; k++) {
          const pulseLen = Math.floor((0.006 + Math.random() * 0.004) * sr);
          let phase = 0;
          for (let j = 0; j < pulseLen && off + j < len; j++) {
            const env = Math.sin((j / pulseLen) * Math.PI);
            phase += 2 * Math.PI * freq / sr;
            const s = (Math.sin(phase) + Math.sin(phase * 2) * 0.3) * amp * env;
            L[off + j] += s * pan;
            R[off + j] += s * (1 - pan);
          }
          off += pulseLen + Math.floor((0.008 + Math.random() * 0.005) * sr);
        }
        t += period * (0.9 + Math.random() * 0.2);
      }
    }
  }
```

- [ ] **Step 5: Vérifier la compilation**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: plus d'erreur dans `audio.service.ts`. Restent les erreurs des consommateurs UI (`timer.page`, `settings.page`, `sound-picker`).

- [ ] **Step 6: Jalon commit (manuel)** — « audio: split forest/fire into layers ».

---

## Task 4 : Oiseaux plus naturels (timbre + phrasé)

**Files:**
- Modify: `src/app/services/audio.service.ts` (`genBirds`, `addBirdCall`)

- [ ] **Step 1: Variété de timbre par cri**

Dans `addBirdCall`, juste après `const amp = ...`, introduire un facteur de richesse harmonique appliqué via une multiplication des harmoniques. Ajouter :

```ts
    const richness = 0.6 + Math.random() * 0.8; // certains cris plus purs, d'autres plus riches
```

Puis, dans la lambda `place`, multiplier les harmoniques transmises par `richness` avant l'appel à `renderSyllable` :

```ts
    const place = (
      durSec: number, a: number, freqAt: (p: number) => number,
      opts: { vibratoRate?: number; vibratoDepth?: number; harmonic2?: number; harmonic3?: number; attack?: number },
    ): void => {
      const dur = Math.floor(durSec * sr);
      const tuned = {
        ...opts,
        harmonic2: (opts.harmonic2 ?? 0) * richness,
        harmonic3: (opts.harmonic3 ?? 0) * richness,
      };
      this.renderSyllable(cM, cM, sr, callMax, offset, dur, a, 0.5, freqAt, tuned);
      offset += dur;
    };
```

- [ ] **Step 2: Phrasé/timing — bouffées + réponses**

Remplacer `genBirds` pour grouper les cris dans le temps (bouffées avec silences) plutôt qu'uniformément, et déclencher occasionnellement une réponse rapprochée. `addBirdCall` place déjà chaque cri à une position aléatoire ; on ajoute un paramètre optionnel de position pour les réponses :

```ts
  private genBirds(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const clusters = 8 + Math.floor(Math.random() * 6);
    for (let c = 0; c < clusters; c++) {
      const at = Math.floor(Math.random() * (len - sr * 5));
      const inCluster = 1 + Math.floor(Math.random() * 3);
      for (let k = 0; k < inCluster; k++) {
        const jitter = Math.floor((Math.random() * 2.5) * sr);
        this.addBirdCall(L, R, sr, len, at + jitter);
      }
      // Réponse occasionnelle d'un autre oiseau peu après.
      if (Math.random() < 0.4) {
        const reply = at + Math.floor((1 + Math.random() * 1.5) * sr);
        this.addBirdCall(L, R, sr, len, reply);
      }
    }
  }
```

Et rendre `addBirdCall` capable de recevoir une position imposée : changer sa signature et le calcul de `dstPos` :

```ts
  private addBirdCall(L: Float32Array, R: Float32Array, sr: number, len: number, at?: number): void {
```

Puis remplacer la ligne `const dstPos = Math.floor(Math.random() * (len - callMax - 1));` par :

```ts
    const dstPos = at !== undefined
      ? Math.max(0, Math.min(at, len - callMax - 1))
      : Math.floor(Math.random() * (len - callMax - 1));
```

- [ ] **Step 3: Vérifier la compilation**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: pas de nouvelle erreur dans `audio.service.ts`.

- [ ] **Step 4: Écoute manuelle (après le câblage UI, Task 6) — note pour plus tard**

À valider à l'oreille une fois l'UI branchée : les oiseaux sonnent variés (timbres différents) et arrivent par petites bouffées avec réponses, sur fond silencieux.

- [ ] **Step 5: Jalon commit (manuel)** — « audio: more natural birds ».

---

## Task 5 : `MixerComponent`

**Files:**
- Create: `src/app/components/mixer/mixer.component.ts`
- Create: `src/app/components/mixer/mixer.component.scss`
- Delete: `src/app/components/sound-picker/sound-picker.component.ts`, `src/app/components/sound-picker/sound-picker.component.scss`

- [ ] **Step 1: Créer le composant (présentationnel, contrôlé)**

`src/app/components/mixer/mixer.component.ts` :

```ts
import { Component, Input, Output, EventEmitter } from '@angular/core';
import { LAYERS, LayerId } from '../../services/audio.service';
import { CompositionLayer } from '../../models/session.model';

@Component({
  selector: 'app-mixer',
  standalone: true,
  template: `
    <button class="sound-btn" (click)="open = true">
      <span class="sound-current">{{ summary }}</span>
      <svg class="sound-chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
    </button>

    @if (open) {
      <div class="backdrop" (click)="open = false"></div>
      <div class="sheet">
        <div class="sheet-title">Composition</div>

        @if (showMaster) {
          <div class="master-row">
            <span class="master-label">Volume général</span>
            <input type="range" min="0" max="1" step="0.05"
              [value]="masterVolume"
              (input)="masterVolumeChange.emit(+$any($event.target).value)" />
          </div>
        }

        @for (l of layers; track l.id) {
          <div class="layer-row" [class.on]="isOn(l.id)">
            <button class="layer-head" (click)="layerToggle.emit({ id: l.id, on: !isOn(l.id) })">
              <div class="layer-info">
                <span class="layer-name">{{ l.label }}</span>
                <span class="layer-desc">{{ l.desc }}</span>
              </div>
              <div class="toggle" [class.checked]="isOn(l.id)"><div class="knob"></div></div>
            </button>
            @if (isOn(l.id)) {
              <input class="layer-vol" type="range" min="0" max="1" step="0.05"
                [value]="volumeOf(l.id)"
                (input)="layerVolumeChange.emit({ id: l.id, volume: +$any($event.target).value })" />
            }
          </div>
        }
      </div>
    }
  `,
  styleUrls: ['./mixer.component.scss'],
})
export class MixerComponent {
  readonly layers = LAYERS;
  @Input() composition: CompositionLayer[] = [];
  @Input() masterVolume = 0.5;
  @Input() showMaster = true;
  @Output() layerToggle = new EventEmitter<{ id: LayerId; on: boolean }>();
  @Output() layerVolumeChange = new EventEmitter<{ id: LayerId; volume: number }>();
  @Output() masterVolumeChange = new EventEmitter<number>();
  open = false;

  isOn(id: LayerId): boolean {
    return this.composition.some(c => c.id === id);
  }

  volumeOf(id: LayerId): number {
    return this.composition.find(c => c.id === id)?.volume ?? 0.8;
  }

  get summary(): string {
    const on = this.composition.map(c => this.layers.find(l => l.id === c.id)?.label).filter(Boolean);
    if (on.length === 0) return 'Silence';
    if (on.length <= 2) return on.join(' + ');
    return `${on.length} sons`;
  }
}
```

- [ ] **Step 2: Créer le SCSS**

`src/app/components/mixer/mixer.component.scss` — partir du contenu de `sound-picker.component.scss` (mêmes classes `.sound-btn`, `.sound-chevron`, `.backdrop`, `.sheet`, `.sheet-title`) et ajouter les styles des nouvelles classes :

```scss
.master-row,
.layer-row { display: flex; flex-direction: column; gap: 0.5rem; }

.master-row {
  flex-direction: row; align-items: center; justify-content: space-between;
  padding: 0.5rem 0 0.75rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  margin-bottom: 0.5rem;
}
.master-row input { flex: 1; margin-left: 1rem; }
.master-label { font-size: 0.85rem; opacity: 0.8; }

.layer-row { padding: 0.4rem 0; }
.layer-head {
  display: flex; align-items: center; justify-content: space-between;
  width: 100%; background: none; border: none; padding: 0.3rem 0;
  color: inherit; cursor: pointer; text-align: left;
}
.layer-info { display: flex; flex-direction: column; }
.layer-name { font-size: 0.95rem; }
.layer-desc { font-size: 0.75rem; opacity: 0.55; }

.toggle {
  width: 42px; height: 24px; border-radius: 12px;
  background: rgba(255, 255, 255, 0.15); position: relative; transition: background 0.2s;
}
.toggle.checked { background: var(--accent, #6ea8fe); }
.toggle .knob {
  position: absolute; top: 3px; left: 3px; width: 18px; height: 18px;
  border-radius: 50%; background: #fff; transition: transform 0.2s;
}
.toggle.checked .knob { transform: translateX(18px); }

.layer-vol { width: 100%; margin-top: 0.25rem; }
```

(Adapter les variables de couleur aux conventions existantes du projet si différentes — voir l'ancien `sound-picker.component.scss`.)

- [ ] **Step 3: Supprimer l'ancien composant**

Supprimer `src/app/components/sound-picker/sound-picker.component.ts` et `src/app/components/sound-picker/sound-picker.component.scss`.

- [ ] **Step 4: Vérifier la compilation**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: erreurs uniquement dans `timer.page.ts` (importe encore `SoundPickerComponent`/`AmbientSound`) — corrigé en Task 6.

- [ ] **Step 5: Jalon commit (manuel)** — « ui: MixerComponent ».

---

## Task 6 : Câblage du timer

**Files:**
- Modify: `src/app/pages/timer/timer.page.ts`

- [ ] **Step 1: Imports**

Remplacer :
```ts
import { AudioService, AmbientSound } from '../../services/audio.service';
...
import { SoundPickerComponent } from '../../components/sound-picker/sound-picker.component';
```
par :
```ts
import { AudioService, LayerId } from '../../services/audio.service';
...
import { MixerComponent } from '../../components/mixer/mixer.component';
```
et dans `imports: [IonContent, SoundPickerComponent]` → `imports: [IonContent, MixerComponent]`.

- [ ] **Step 2: Template — remplacer le bloc ambiance**

Remplacer le bloc `<app-sound-picker ...>` + `.volume-row` (entre `<div class="secondary sound" ...>` et son `</div>`) par :

```html
            <app-mixer
              [composition]="audio.currentComposition()"
              [masterVolume]="audio.masterVolume"
              (layerToggle)="onLayerToggle($event)"
              (layerVolumeChange)="onLayerVolume($event)"
              (masterVolumeChange)="audio.setMasterVolume($event)" />
```

- [ ] **Step 3: Méthodes — remplacer `selectSound`**

Supprimer `selectSound(sound: AmbientSound)`. Ajouter :

```ts
  onLayerToggle(e: { id: LayerId; on: boolean }): void {
    this.audio.setLayer(e.id, e.on);
    this.persistComposition();
  }

  onLayerVolume(e: { id: LayerId; volume: number }): void {
    this.audio.setLayerVolume(e.id, e.volume);
    this.persistComposition();
  }

  private persistComposition(): void {
    this.settings.update({ defaultComposition: this.audio.currentComposition() });
  }
```

- [ ] **Step 4: Découpler l'ambiance du cycle de session**

Dans `startSession()`, supprimer la ligne `this.audio.play(this.audio.currentSound);` (les couches jouent déjà selon le mixeur). Garder `this.audio.playChimeUp(...)`.

Dans `stop()`, supprimer `this.audio.stop();` (l'ambiance reste pilotée par le mixeur).

Dans `tick()` (branche `completed`), supprimer `this.audio.stop();` (garder `this.audio.playChimeDown(...)`).

- [ ] **Step 5: Résumé de composition dans la session sauvegardée**

Dans `saveSession`, remplacer `sound: this.audio.currentSound,` par :

```ts
      sound: this.audio.activeLayers().join('+') || 'silence',
```

- [ ] **Step 6: Vérifier la compilation**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: erreurs uniquement dans `settings.page.ts` (référence `defaultSound`/`soundOptions`).

- [ ] **Step 7: Écoute manuelle**

Run: `npm start` → activer/désactiver plusieurs couches dans le mixeur, régler un volume de couche en direct (pas de coupure), régler le volume général ; lancer une séance et vérifier que l'ambiance continue (chimes au début/fin).

- [ ] **Step 8: Jalon commit (manuel)** — « timer: wire mixer ».

---

## Task 7 : Câblage des réglages (composition par défaut)

**Files:**
- Modify: `src/app/pages/settings/settings.page.ts`

- [ ] **Step 1: Imports + déclarations**

Ajouter l'import du mixeur et retirer la dépendance audio inutile si elle ne sert plus qu'au preview chime (la garder pour `previewChime`) :

```ts
import { MixerComponent } from '../../components/mixer/mixer.component';
import { Settings, CompositionLayer } from '../../models/session.model';
import { LayerId } from '../../services/audio.service';
```
Ajouter `MixerComponent` à `imports: [IonContent, RouterLink, MixerComponent]`.

Supprimer `soundOptions`, le getter `soundLabel`, et l'option `openPicker('defaultSound', ...)`.

- [ ] **Step 2: Template — remplacer l'option « Ambiance par défaut »**

Remplacer le `<div class="option" (click)="openPicker('defaultSound', ...)">...</div>` par une ligne qui ouvre un sheet mixeur dédié :

```html
            <div class="option" (click)="defaultMixerOpen = true">
              <div class="option-text">
                <div class="option-title">Composition par défaut</div>
                <div class="option-val">{{ compositionLabel }}</div>
              </div>
              <svg class="chevron" viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>
            </div>
```

Ajouter, à la fin du template (après les autres `@if` de modale), un mixeur en mode éditeur (sans volume général, pas de preview audio live) :

```html
    @if (defaultMixerOpen) {
      <div class="modal-backdrop" (click)="defaultMixerOpen = false"></div>
      <div class="modal-sheet">
        <app-mixer
          [composition]="cfg.defaultComposition"
          [showMaster]="false"
          (layerToggle)="onDefaultToggle($event)"
          (layerVolumeChange)="onDefaultVolume($event)" />
      </div>
    }
```

Note : `MixerComponent` a son propre bouton/sheet interne ; ici on l'utilise dans une modale. Pour l'éditeur de réglages, on veut afficher directement le contenu. Adapter en ajoutant un `@Input() inline = false;` au `MixerComponent` : quand `inline` est vrai, rendre directement le contenu du `.sheet` sans le bouton ni le backdrop. (Mettre à jour `mixer.component.ts` en conséquence : envelopper le bouton dans `@if (!inline)` et afficher le `.sheet` si `open || inline`.) Utiliser `[inline]="true"` dans le template ci-dessus.

- [ ] **Step 3: Logique de l'éditeur par défaut**

```ts
  defaultMixerOpen = false;

  get compositionLabel(): string {
    const n = this.cfg.defaultComposition.length;
    return n === 0 ? 'Silence' : n === 1 ? '1 son' : `${n} sons`;
  }

  private setDefaultComposition(comp: CompositionLayer[]): void {
    this.settingsService.update({ defaultComposition: comp });
    this.cfg = this.settingsService.current;
  }

  onDefaultToggle(e: { id: LayerId; on: boolean }): void {
    const comp = this.cfg.defaultComposition.filter(c => c.id !== e.id);
    if (e.on) comp.push({ id: e.id, volume: 0.8 });
    this.setDefaultComposition(comp);
  }

  onDefaultVolume(e: { id: LayerId; volume: number }): void {
    const comp = this.cfg.defaultComposition.map(c =>
      c.id === e.id ? { ...c, volume: e.volume } : c);
    this.setDefaultComposition(comp);
  }
```

- [ ] **Step 4: Mettre à jour `MixerComponent` pour le mode `inline`**

Dans `mixer.component.ts` : ajouter `@Input() inline = false;`. Entourer le `<button class="sound-btn">` de `@if (!inline)`. Remplacer `@if (open) {` par `@if (open || inline) {`, et n'afficher `.backdrop` que si `!inline`. Ne pas fermer le sheet (`open = false`) en mode inline.

- [ ] **Step 5: Vérifier la compilation**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: AUCUNE erreur dans tout le projet.

- [ ] **Step 6: Écoute / clic manuel**

Run: `npm start` → Réglages → « Composition par défaut » : cocher des couches + volumes ; relancer l'app et vérifier que la composition est restaurée (après Task 8).

- [ ] **Step 7: Jalon commit (manuel)** — « settings: default composition editor ».

---

## Task 8 : Appliquer la composition par défaut au démarrage

**Files:**
- Modify: `src/app/app.component.ts`

- [ ] **Step 1: Injecter `AudioService` et appliquer la composition après le chargement des réglages**

Dans `src/app/app.component.ts`, après `await this.settingsService.load();` (ligne 24), appliquer la composition par défaut :

```ts
    await this.settingsService.load();
    this.audio.applyComposition(this.settingsService.current.defaultComposition);
    await this.sessionService.load();
```

Ajouter l'injection en haut de la classe : `private readonly audio = inject(AudioService);` (importer `AudioService` et `inject` si nécessaire).

Note (autoplay) : l'`AudioContext` démarre « suspended » tant qu'aucune interaction n'a eu lieu ; les couches deviennent audibles au premier geste utilisateur (ex. tap sur Démarrer, qui appelle déjà `playTick` → `ensureContext().resume()`). Comportement attendu.

- [ ] **Step 2: Vérifier la compilation**

Run: `npx tsc --noEmit -p tsconfig.app.json`
Expected: AUCUNE erreur.

- [ ] **Step 3: Écoute manuelle de bout en bout**

Run: `npm start`
- Régler une composition (ex. Oiseaux + Pluie) dans le mixeur du timer, fermer/relancer l'app → la composition revient.
- Couches simultanées audibles ; volumes par couche + volume général réactifs en direct.
- Démarrer une séance : chime de début, ambiance continue, chime de fin.
- Historique : une séance enregistre un `sound` type `"birds+rain"`.

- [ ] **Step 4: Jalon commit (manuel)** — « app: restore default composition on launch ».

---

## Auto-revue (couverture du spec)

- Moteur pipeline par couche + API `setLayer/setLayerVolume/setMasterVolume/applyComposition/currentComposition/activeLayers/stopAll` → Task 2 ✓
- Catalogue `LAYERS` remplace `AMBIENT_SOUNDS`, suppression de `silence` → Task 2 ✓
- Éclatement forêt (`birds`/`leaves`/`creek`) + extraction `crickets` → Task 3 ✓
- Oiseaux plus naturels (timbre + phrasé) → Task 4 ✓
- UI mixeur (toggle + volume par couche + volume général), réutilisé dans réglages → Tasks 5/6/7 ✓
- Données : `defaultComposition` + migration ; `Session.sound` résumé → Tasks 1/6 ✓
- Restauration au démarrage → Task 8 ✓
- Hors périmètre (presets nommés) → non implémenté, conforme au spec ✓
