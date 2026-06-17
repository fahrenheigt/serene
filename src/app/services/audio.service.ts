import { Injectable } from '@angular/core';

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

@Injectable({ providedIn: 'root' })
export class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private layers = new Map<LayerId, { gain: GainNode; nodes: AudioNode[] }>();
  private volumes = new Map<LayerId, number>();
  masterVolume = 0.5;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  // --- Chime styles ---

  private static readonly CHIMES: Record<string, {
    up: number[]; down: number[]; spacing: number; decay: number;
    harmonics: [number, number][]; wave: OscillatorType;
  }> = {
    crystal: {
      up: [523.25, 659.25, 783.99, 1046.50],
      down: [1046.50, 783.99, 659.25, 523.25],
      spacing: 0.4, decay: 2.2, wave: 'sine',
      harmonics: [[1, 0.12], [1.5, 0.03], [2, 0.02]],
    },
    tibetan: {
      up: [174.61, 261.63, 349.23, 440],
      down: [440, 349.23, 261.63, 174.61],
      spacing: 0.7, decay: 3.5, wave: 'sine',
      harmonics: [[1, 0.1], [2.01, 0.06], [3.03, 0.04], [4.07, 0.02]],
    },
    wood: {
      up: [440, 554.37, 659.25, 880],
      down: [880, 659.25, 554.37, 440],
      spacing: 0.25, decay: 0.6, wave: 'triangle',
      harmonics: [[1, 0.15], [2.8, 0.05], [5.2, 0.02]],
    },
    wind: {
      up: [392, 523.25, 783.99, 1046.50],
      down: [1046.50, 783.99, 523.25, 392],
      spacing: 0.6, decay: 3, wave: 'sine',
      harmonics: [[1, 0.08], [1.002, 0.08], [2, 0.015]],
    },
    bell: {
      up: [523.25, 783.99, 1046.50, 1567.98],
      down: [1567.98, 1046.50, 783.99, 523.25],
      spacing: 0.5, decay: 4, wave: 'sine',
      harmonics: [[1, 0.1], [2.09, 0.06], [3.14, 0.03], [5.94, 0.015]],
    },
  };

  playChimeUp(style = 'crystal'): void {
    const c = AudioService.CHIMES[style] ?? AudioService.CHIMES['crystal'];
    this.playChime(c.up, c);
  }

  playChimeDown(style = 'crystal'): void {
    const c = AudioService.CHIMES[style] ?? AudioService.CHIMES['crystal'];
    this.playChime(c.down, c);
  }

  playTick(): void {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    for (const [freq, amp] of [[660, 0.08], [1320, 0.03]] as [number, number][]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      env.gain.setValueAtTime(amp, t);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(env);
      env.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    }
  }

  previewChime(style: string): void {
    const c = AudioService.CHIMES[style] ?? AudioService.CHIMES['crystal'];
    const preview = [...c.up, ...c.down];
    this.playChime(preview, c);
  }

  private playChime(notes: number[], c: { spacing: number; decay: number; harmonics: [number, number][]; wave: OscillatorType }): void {
    const ctx = this.ensureContext();
    const t = ctx.currentTime;
    for (let i = 0; i < notes.length; i++) {
      const start = t + i * c.spacing;
      for (const [mult, amp] of c.harmonics) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = c.wave;
        osc.frequency.value = notes[i] * mult;
        env.gain.setValueAtTime(0, start);
        env.gain.linearRampToValueAtTime(amp, start + 0.06);
        env.gain.exponentialRampToValueAtTime(0.001, start + c.decay);
        osc.connect(env);
        env.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + c.decay);
      }
    }
  }

  // --- Layer mixer ---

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

  // --- Filtering ---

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
        { type: 'lowpass', freq: 7000, q: 0.3 },
        { type: 'highpass', freq: 250, q: 0.3 },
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

  // --- LFOs (per layer, modulating that layer's gain) ---

  private buildLFOs(ctx: AudioContext, id: LayerId, target: GainNode, nodes: AudioNode[]): void {
    if (id === 'rain') this.addLFO(ctx, 0.02, 0.04, target, nodes);
    if (id === 'brown-noise') this.addLFO(ctx, 0.015, 0.06, target, nodes);
    if (id === 'white-noise') this.addLFO(ctx, 0.025, 0.05, target, nodes);
    if (id === 'leaves') this.addLFO(ctx, 0.03, 0.06, target, nodes);
    // birds, creek, crickets, ocean, wind, fire: dynamics already in the buffer.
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

  // --- Brown noise ---

  private genBrownNoise(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    let vL = 0, vR = 0;
    // Two decorrelated random walks
    for (let i = 0; i < len; i++) {
      vL += (Math.random() * 2 - 1) * 0.012;
      vR += (Math.random() * 2 - 1) * 0.012;
      vL *= 0.999;
      vR *= 0.999;
      vL = Math.max(-1, Math.min(1, vL));
      vR = Math.max(-1, Math.min(1, vR));
      L[i] = vL;
      R[i] = vR;
    }
    // Extra warmth: gentle smoothing
    this.smooth(L, 2);
    this.smooth(R, 2);
    // Subtle stereo drift via slow sine panning
    for (let i = 0; i < len; i++) {
      const pan = 0.5 + 0.15 * Math.sin(2 * Math.PI * i / (sr * 13.7));
      const mono = (L[i] + R[i]) * 0.5;
      L[i] = mono * pan + L[i] * (1 - pan);
      R[i] = mono * (1 - pan) + R[i] * pan;
    }
  }

  // --- Pink noise (Voss-McCartney algorithm) ---

  private genPinkNoise(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const rows = 16;

    for (let ch = 0; ch < 2; ch++) {
      const data = ch === 0 ? L : R;
      const state = new Float32Array(rows);
      let runningSum = 0;
      for (let r = 0; r < rows; r++) {
        state[r] = Math.random() * 2 - 1;
        runningSum += state[r];
      }

      for (let i = 0; i < len; i++) {
        const lsb = i & 1;
        // Find which row to update using trailing zeros of counter
        let k = i;
        let row = 0;
        while ((k & 1) === 0 && row < rows - 1) {
          k >>= 1;
          row++;
        }
        runningSum -= state[row];
        state[row] = Math.random() * 2 - 1;
        runningSum += state[row];
        data[i] = (runningSum / rows + (Math.random() * 2 - 1)) * 0.12;
      }
    }
    // Stereo widening
    for (let i = 0; i < len; i++) {
      const mid = (L[i] + R[i]) * 0.5;
      const side = (L[i] - R[i]) * 0.5;
      L[i] = mid + side * 1.3;
      R[i] = mid - side * 1.3;
    }
  }

  // --- Rain ---

  private genRain(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const PI2 = 2 * Math.PI;

    // Organic intensity drift — the rain gently ebbs and flows instead of
    // sitting at one fixed level (incommensurate periods avoid an obvious loop).
    const drift = (t: number): number =>
      0.84 + 0.11 * Math.sin(PI2 * t / 19.3) + 0.05 * Math.sin(PI2 * t / 31.7 + 1.7);

    // Layer 1 — steady rain bed
    for (let i = 0; i < len; i++) {
      L[i] = Math.random() * 2 - 1;
      R[i] = Math.random() * 2 - 1;
    }
    this.smooth(L, 6);
    this.smooth(R, 6);
    for (let i = 0; i < len; i++) {
      const d = drift(i / sr);
      L[i] *= 0.3 * d;
      R[i] *= 0.3 * d;
    }

    // Layer 2 — droplets with tonal "plop" component
    this.scatterDrops(L, R, sr, len, { count: 1800, lenMin: 15, lenMax: 70, ampMin: 0.008, ampMax: 0.035, decay: 7 });
    this.scatterDrops(L, R, sr, len, { count: 700, lenMin: 70, lenMax: 220, ampMin: 0.025, ampMax: 0.07, decay: 22 });
    this.scatterDrops(L, R, sr, len, { count: 180, lenMin: 180, lenMax: 450, ampMin: 0.035, ampMax: 0.09, decay: 55 });
    this.scatterDrops(L, R, sr, len, { count: 35, lenMin: 450, lenMax: 1100, ampMin: 0.05, ampMax: 0.11, decay: 140 });

    // Tonal plops on larger drops (puddle resonance)
    this.scatterPlops(L, R, sr, len, 80, 300, 600);

    // Layer 3 — trickle streams with filtered noise
    const streamCount = 3 + Math.floor(Math.random() * 3);
    for (let s = 0; s < streamCount; s++) {
      const start = Math.floor(Math.random() * (len - sr * 5));
      const duration = Math.floor((2 + Math.random() * 4) * sr);
      const amp = 0.012 + Math.random() * 0.018;
      const pan = 0.2 + Math.random() * 0.6;
      const freq = 0.3 + Math.random() * 0.4;
      for (let j = 0; j < duration && start + j < len; j++) {
        const env = Math.sin((j / duration) * Math.PI);
        const wobble = 1 + 0.3 * Math.sin(2 * Math.PI * freq * j / sr);
        const n = (Math.random() * 2 - 1) * amp * env * wobble;
        L[start + j] += n * pan;
        R[start + j] += n * (1 - pan);
      }
    }

    // Layer 4 — roof texture (very subtle high-freq patter)
    const roofL = new Float32Array(len);
    const roofR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      roofL[i] = Math.random() * 2 - 1;
      roofR[i] = Math.random() * 2 - 1;
    }
    this.smooth(roofL, 1);
    this.smooth(roofR, 1);
    for (let i = 0; i < len; i++) {
      const d = drift(i / sr);
      L[i] += roofL[i] * 0.025 * d;
      R[i] += roofR[i] * 0.025 * d;
    }

    // Layer 5 — distant thunder (0-2, with crack + rumble)
    const thunderCount = Math.floor(Math.random() * 3);
    for (let t = 0; t < thunderCount; t++) {
      const pos = Math.floor(Math.random() * (len - sr * 6));
      // Crack: short bright burst
      const crackLen = Math.floor((0.1 + Math.random() * 0.15) * sr);
      const crackAmp = 0.04 + Math.random() * 0.03;
      for (let j = 0; j < crackLen && pos + j < len; j++) {
        const env = Math.exp(-j / (crackLen * 0.15));
        const n = (Math.random() * 2 - 1) * crackAmp * env;
        L[pos + j] += n;
        R[pos + j] += n * 0.8;
      }
      // Rumble: long low roll
      const rumbleStart = pos + crackLen;
      const rumbleLen = Math.floor((2.5 + Math.random() * 3) * sr);
      const rumbleAmp = 0.025 + Math.random() * 0.02;
      for (let j = 0; j < rumbleLen && rumbleStart + j < len; j++) {
        const env = Math.sin((j / rumbleLen) * Math.PI);
        const n = (Math.random() * 2 - 1) * rumbleAmp * env * env;
        L[rumbleStart + j] += n;
        R[rumbleStart + j] += n * 0.7;
      }
    }
  }

  private scatterDrops(
    L: Float32Array, R: Float32Array, sr: number, len: number,
    p: { count: number; lenMin: number; lenMax: number; ampMin: number; ampMax: number; decay: number },
  ): void {
    for (let d = 0; d < p.count; d++) {
      const dropLen = p.lenMin + Math.floor(Math.random() * (p.lenMax - p.lenMin));
      const pos = Math.floor(Math.random() * (len - dropLen - 1));
      const amp = p.ampMin + Math.random() * (p.ampMax - p.ampMin);
      const pan = Math.random();
      const decayVar = p.decay * (0.6 + Math.random() * 0.8);
      for (let j = 0; j < dropLen; j++) {
        const atk = j < 3 ? j / 3 : 1;          // 3-sample onset removes the click
        const env = Math.exp(-j / decayVar) * atk;
        const n = (Math.random() * 2 - 1) * amp * env;
        L[pos + j] += n * pan;
        R[pos + j] += n * (1 - pan);
      }
    }
  }

  // Tonal plops: damped sine bursts simulating water surface resonance
  private scatterPlops(L: Float32Array, R: Float32Array, sr: number, len: number,
    count: number, freqMin: number, freqMax: number): void {
    for (let d = 0; d < count; d++) {
      const plopLen = Math.floor((0.02 + Math.random() * 0.04) * sr);
      const pos = Math.floor(Math.random() * (len - plopLen - 1));
      const freq = freqMin + Math.random() * (freqMax - freqMin);
      const amp = 0.01 + Math.random() * 0.02;
      const pan = Math.random();
      const decay = plopLen * 0.2;
      // Water-surface resonance falls in pitch as it settles.
      const freqEnd = freq * (0.6 + Math.random() * 0.2);
      let phase = 0;
      for (let j = 0; j < plopLen; j++) {
        const p = j / plopLen;
        const env = Math.exp(-j / decay);
        phase += 2 * Math.PI * (freq + (freqEnd - freq) * p) / sr;
        const n = Math.sin(phase) * amp * env;
        L[pos + j] += n * pan;
        R[pos + j] += n * (1 - pan);
      }
    }
  }

  // --- Ocean ---

  private genOcean(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const PI2 = 2 * Math.PI;

    // --- Distant surf bed — the constant roar of the sea, gently breathing ---
    // A deep brown-noise roar plus a softer mid "wash" layer, modulated by a
    // slow, NON-periodic swell so it has life without a mechanical pulse. The
    // wave rhythm itself comes from the discrete breaking waves below, not here,
    // so there's only ever one coherent wave cadence.
    const roarL = new Float32Array(len);
    const roarR = new Float32Array(len);
    this.genBrownNoise(roarL, roarR, sr);
    this.smooth(roarL, 2);
    this.smooth(roarR, 2);

    const washL = new Float32Array(len);
    const washR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      washL[i] = Math.random() * 2 - 1;
      washR[i] = Math.random() * 2 - 1;
    }
    this.smooth(washL, 4);
    this.smooth(washR, 4);

    // Slow organic swell of the whole sea (mean-reverting random walk, never zero)
    const swell = new Float32Array(len);
    let sv = 0.5;
    for (let i = 0; i < len; i++) {
      sv += (0.5 - sv) * 0.000004 + (Math.random() * 2 - 1) * 0.001;
      sv = Math.max(0.2, Math.min(0.9, sv));
      swell[i] = sv;
    }
    this.smooth(swell, 2);

    for (let i = 0; i < len; i++) {
      const s = 0.7 + 0.3 * swell[i];    // mostly constant — the steady deep roar dominates
      L[i] = roarL[i] * 0.45 * s + washL[i] * 0.08 * s;
      R[i] = roarR[i] * 0.45 * s + washR[i] * 0.08 * s;
    }

    // Near breaking waves — the foreground rhythm: a fairly regular period with
    // a slight ±10% jitter so it stays natural.
    const wavePeriod = 6.5 + Math.random() * 2;   // ~6.5–8.5s base period
    let wt = 1 + Math.random() * 2;
    while (wt * sr < len - sr * 5) {
      this.addBreakingWave(L, R, sr, len, Math.floor(wt * sr), { maxBright: 0.3 + Math.random() * 0.1 });
      wt += wavePeriod * (0.9 + Math.random() * 0.2);
    }

    // Distant breaking waves — quieter, darker and near-centered, breaking at
    // irregular times further out. They fill the gaps between the near waves so
    // the surf feels like a wide, living sea rather than one wave at a time.
    let dt = Math.random() * 2;
    while (dt * sr < len - sr * 4) {
      this.addBreakingWave(L, R, sr, len, Math.floor(dt * sr), {
        gain: 0.3 + Math.random() * 0.15,
        maxBright: 0.2 + Math.random() * 0.12,
        sweep: 0.08 + Math.random() * 0.1,
      });
      dt += 2 + Math.random() * 2.5;
    }

    // (Shoreline lapping is now produced by each breaking wave's wash + fizz,
    // so the old uniformly-scattered "clapotis" layer is gone — it was placing
    // random bursts in the troughs between waves, disconnected from the surf.)

    // Layer 7 — sub-bass undertow
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const rumble = (
        Math.sin(PI2 * 0.033 * t)
        + Math.sin(PI2 * 0.051 * t) * 0.6
        + Math.sin(PI2 * 0.077 * t) * 0.3
      ) * 0.015;
      L[i] += rumble;
      R[i] += rumble;
    }

    // Layer 8 — distant gulls (sparse, soft, airy) for the seaside feel
    const gullGroups = Math.random() < 0.85 ? 1 + Math.floor(Math.random() * 3) : 0;
    for (let g = 0; g < gullGroups; g++) {
      const pos = Math.floor(Math.random() * (len - sr * 2));
      const pan = Math.random();
      const f0 = 900 + Math.random() * 500;
      const cries = 2 + Math.floor(Math.random() * 3);
      let off = 0;
      for (let c = 0; c < cries; c++) {
        const dur = Math.floor((0.18 + Math.random() * 0.12) * sr);
        this.renderSyllable(L, R, sr, len, pos + off, dur,
          0.015 + Math.random() * 0.008, pan,
          (p) => f0 * (1 + 0.25 * Math.sin(p * Math.PI) - 0.12 * p),
          { vibratoRate: 14, vibratoDepth: 0.03, harmonic2: 0.25, harmonic3: 0.12, attack: 0.15 });
        off += dur + Math.floor((0.12 + Math.random() * 0.15) * sr);
      }
    }
  }

  // One breaking wave: a build-up swell, a broadband crash, then a long wash
  // that sweeps across the stereo field and drains back with sandy fizz.
  private addBreakingWave(
    L: Float32Array, R: Float32Array, sr: number, len: number, pos: number,
    opts: { gain?: number; maxBright?: number; sweep?: number } = {},
  ): void {
    const { gain = 1, maxBright = 0.9, sweep = 0.5 } = opts;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const amp = (0.045 + Math.random() * 0.04) * gain;
    const buildLen = Math.floor((2.2 + Math.random() * 1.0) * sr);
    const crashLen = Math.floor((0.4 + Math.random() * 0.25) * sr);
    const washLen = Math.floor((2.5 + Math.random() * 2.0) * sr);
    const total = buildLen + crashLen + washLen;

    // One continuous noise stream whose LOUDNESS and BRIGHTNESS both evolve
    // through three stages, so the cycle is clearly audible:
    //   • approach — a deep low roll swelling in (dark, heavily filtered)
    //   • break    — a broadband crash at the peak (opens up to `maxBright`)
    //   • wash     — foam hissing out, then settling back to dark
    // `a` is a one-pole low-pass coefficient (low = dark, high = bright); `comp`
    // normalizes the level so the dark roll stays as present as the bright crash.
    const peakA = Math.max(0.06, maxBright);
    // Deep centered sub-rumble (very low one-pole cutoff) that gives the wave
    // physical weight: it builds with the approach, is full at the break, then
    // fades through the wash. Centered (added equally to L/R) since low bass is
    // non-directional.
    const subA = 0.004;
    const subComp = Math.sqrt((2 - subA) / subA);
    const subGain = 0.22;
    let lpL = 0, lpR = 0, sub = 0;
    for (let j = 0; j < total && pos + j < len; j++) {
      let ampE: number;
      let a: number;
      let lowE: number;
      if (j < buildLen) {
        const p = j / buildLen;
        ampE = Math.pow(p, 2.5) * 0.32;  // light arrival — stays quiet, just a hint
        a = 0.01 + 0.03 * p;             // dark, low roll
        lowE = Math.pow(p, 2);           // sub builds smoothly into the spill
      } else if (j < buildLen + crashLen) {
        const p = (j - buildLen) / crashLen;
        ampE = p < 0.5 ? 0.32 + 0.28 * (p / 0.5) : 0.6 - 0.05 * ((p - 0.5) / 0.5);
        a = 0.06 + (peakA - 0.06) * Math.min(1, p / 0.5);
        lowE = 1;
      } else {
        const p = (j - buildLen - crashLen) / washLen;
        ampE = 0.55 * Math.pow(1 - p, 1.4);
        a = 0.06 + (peakA - 0.06) * Math.pow(1 - p, 1.2);
        lowE = Math.pow(1 - p, 2);
      }
      lpL += a * ((Math.random() * 2 - 1) - lpL);
      lpR += a * ((Math.random() * 2 - 1) - lpR);
      sub += subA * ((Math.random() * 2 - 1) - sub);
      const e = ampE * amp * Math.sqrt((2 - a) / a);
      const low = sub * subComp * lowE * amp * subGain;
      const pan = 0.5 + dir * sweep * (0.5 - j / total);
      L[pos + j] += lpL * e * pan + low;
      R[pos + j] += lpR * e * (1 - pan) + low;
    }

    // Sandy fizz — fine grains during the wash, soft sine windows (foam, not ticks)
    const washStart = buildLen + crashLen;
    const fizzCount = Math.floor((250 + Math.random() * 200) * gain);
    for (let f = 0; f < fizzCount; f++) {
      const off = washStart + Math.floor(Math.random() * washLen);
      const fp = pos + off;
      if (fp >= len - 200) continue;
      const env = Math.pow(1 - (off - washStart) / washLen, 1.5);
      const grainLen = 40 + Math.floor(Math.random() * 80);
      const ga = (0.004 + Math.random() * 0.005) * env * gain;
      const pan = Math.random();
      for (let j = 0; j < grainLen && fp + j < len; j++) {
        const n = (Math.random() * 2 - 1) * ga * Math.sin((j / grainLen) * Math.PI);
        L[fp + j] += n * pan;
        R[fp + j] += n * (1 - pan);
      }
    }
  }

  // --- Birds (forest base layer) ---

  private genBirds(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    // The session's "cast": a handful of distinct birds, each with a FIXED voice
    // (species, pitch, distance, position). Calls draw from this cast so the same
    // individuals recur and answer one another — a coherent ecosystem rather than
    // a stream of unrelated random tones.
    const castSize = 4 + Math.floor(Math.random() * 4);
    const cast: { species: number; base: number; distance: number; pan: number; richness: number }[] = [];
    for (let i = 0; i < castSize; i++) {
      cast.push({
        species: Math.floor(Math.random() * 10),
        base: 1900 + Math.random() * 1700,
        distance: Math.random(),
        pan: Math.random(),
        richness: 0.6 + Math.random() * 0.8,
      });
    }
    // Schedule call events across the buffer; a bird often gets an answer from
    // another shortly after.
    const total = len / sr;
    let t = 0.5 + Math.random() * 2;
    while (t < total - 5) {
      const bird = cast[Math.floor(Math.random() * cast.length)];
      this.addBirdCall(L, R, sr, len, bird, Math.floor(t * sr));
      if (Math.random() < 0.35) {
        const other = cast[Math.floor(Math.random() * cast.length)];
        this.addBirdCall(L, R, sr, len, other, Math.floor((t + 0.6 + Math.random() * 1.2) * sr));
      }
      t += 1.5 + Math.random() * 3.5;
    }
  }

  // --- Leaves (light foliage rustle) ---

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
    // Two noise bands (soft body + finer papery top) with gentle independent
    // left/right drift, for a living rustle rather than a flat hiss.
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
    this.smooth(leafL, 2);
    this.smooth(leafR, 2);
    this.smooth(fineL, 1);
    this.smooth(fineR, 1);
    for (let i = 0; i < len; i++) {
      const env = breezeAt(i / sr);
      const shimL = 0.8 + 0.2 * Math.sin(PI2f * i / (sr * 3.1));
      const shimR = 0.8 + 0.2 * Math.sin(PI2f * i / (sr * 3.7) + 1.3);
      L[i] = (leafL[i] * 0.05 + fineL[i] * 0.022) * env * shimL;
      R[i] = (leafR[i] * 0.05 + fineR[i] * 0.022) * env * shimR;
    }
  }

  // --- Creek (distant water trickle) ---

  private genCreek(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const PI2 = 2 * Math.PI;

    // 1 — light, bright trickle bed: filtered noise (water filing over rocks),
    // gently drifting and kept low so the bubbling carries the sound.
    const bedL = new Float32Array(len);
    const bedR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      bedL[i] = Math.random() * 2 - 1;
      bedR[i] = Math.random() * 2 - 1;
    }
    this.smooth(bedL, 2);
    this.smooth(bedR, 2);
    const drift = new Float32Array(len);
    let dv = 0.85;
    for (let i = 0; i < len; i++) {
      dv += (0.85 - dv) * 0.00002 + (Math.random() * 2 - 1) * 0.0015;
      dv = Math.max(0.65, Math.min(1, dv));
      drift[i] = dv;
    }
    this.smooth(drift, 1);
    for (let i = 0; i < len; i++) {
      L[i] = bedL[i] * 0.018 * drift[i];
      R[i] = bedR[i] * 0.018 * drift[i];
    }

    // 2 — dense bubbling: countless little water resonances across the spectrum
    // (deep "glou", mid burbles, high tinkles). Each is a short sine "blip" whose
    // pitch RISES — the real acoustic signature of a water bubble / drip — softly
    // windowed. Their overlap makes a lively brook running over stones.
    const bubbles = 2600 + Math.floor(Math.random() * 1200);
    for (let b = 0; b < bubbles; b++) {
      const pos = Math.floor(Math.random() * (len - 4000));
      const band = Math.random();
      const freq = band < 0.25 ? 250 + Math.random() * 350    // deep glug
                 : band < 0.7  ? 700 + Math.random() * 900    // burble
                 :               1600 + Math.random() * 2200; // high tinkle
      const blen = Math.floor((0.008 + Math.random() * 0.025) * sr);
      const fEnd = freq * (1.1 + Math.random() * 0.3);        // rises in pitch
      const amp = (0.004 + Math.random() * 0.006) * (band < 0.25 ? 1.2 : band < 0.7 ? 1 : 0.7);
      const pan = Math.random();
      let phase = 0;
      for (let j = 0; j < blen && pos + j < len; j++) {
        const p = j / blen;
        const env = Math.sin(p * Math.PI);
        phase += PI2 * (freq + (fEnd - freq) * p) / sr;
        const n = Math.sin(phase) * amp * env;
        L[pos + j] += n * pan;
        R[pos + j] += n * (1 - pan);
      }
    }
  }

  // Emit one bird call: pick a species, then place its phrase of syllables.
  private addBirdCall(
    L: Float32Array, R: Float32Array, sr: number, len: number,
    bird: { species: number; base: number; distance: number; pan: number; richness: number },
    at: number,
  ): void {
    // This bird's fixed voice, with only tiny per-call variation, so the same
    // individual stays recognisable through the session.
    const distance = bird.distance;
    const amp = 0.012 + 0.04 * (1 - distance);
    const richness = bird.richness;
    const base = bird.base * (0.98 + Math.random() * 0.04);
    const species = bird.species;

    // Render the whole call dry and mono into a scratch buffer; it gets mixed
    // into the forest (with reflections) at the end for a sense of space.
    const callMax = Math.floor(sr * 3.5);
    const cM = new Float32Array(callMax);
    let offset = 0;
    const place = (
      durSec: number, a: number, freqAt: (p: number) => number,
      opts: { vibratoRate?: number; vibratoDepth?: number; harmonic2?: number; harmonic3?: number; attack?: number; swell?: boolean },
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
    const gap = (sec: number): void => { offset += Math.floor(sec * sr); };
    // A short bright "tchik" — a high resonator rung by noise (not a sine), for
    // dry non-melodic calls (chips, chatter) that real birds also make.
    const chip = (durSec: number, a: number, freq: number, r: number): void => {
      const dur = Math.floor(durSec * sr);
      const w = 2 * Math.PI * freq / sr;
      const a1 = 2 * r * Math.cos(w);
      const a2 = -r * r;
      const norm = (1 - r) * a;
      const exc = Math.floor(0.003 * sr);
      let y1 = 0, y2 = 0;
      for (let j = 0; j < dur && offset + j < callMax; j++) {
        const x = j < exc ? (Math.random() * 2 - 1) : 0;
        const y = a1 * y1 + a2 * y2 + x;
        y2 = y1; y1 = y;
        cM[offset + j] += y * norm;
      }
      offset += dur;
    };

    switch (species) {
      case 0: { // Whistle — smooth arched or gliding pure notes
        const notes = 1 + Math.floor(Math.random() * 3);
        for (let n = 0; n < notes; n++) {
          const f0 = base * (0.9 + Math.random() * 0.2);
          const arc = Math.random() < 0.5;
          const ratio = 0.82 + Math.random() * 0.5;
          place(0.12 + Math.random() * 0.18, amp,
            (p) => arc ? f0 * (1 + 0.16 * Math.sin(p * Math.PI)) : f0 * (1 + (ratio - 1) * p),
            { vibratoRate: 13, vibratoDepth: 0.012, harmonic2: 0.06, attack: 0.2 });
          gap(0.06 + Math.random() * 0.12);
        }
        break;
      }
      case 1: { // Chirp — quick rising sweeps, repeated
        const reps = 2 + Math.floor(Math.random() * 4);
        for (let n = 0; n < reps; n++) {
          const f0 = base * (0.95 + Math.random() * 0.25);
          place(0.04 + Math.random() * 0.05, amp,
            (p) => f0 * (0.7 + 0.6 * p),
            { harmonic2: 0.09, attack: 0.1 });
          gap(0.05 + Math.random() * 0.08);
        }
        break;
      }
      case 2: { // Trill — fast warble of many tiny notes
        const reps = 6 + Math.floor(Math.random() * 10);
        const f0 = base * (0.9 + Math.random() * 0.2);
        const span = 0.1 + Math.random() * 0.14;
        for (let n = 0; n < reps; n++) {
          place(0.025 + Math.random() * 0.02, amp * 0.85,
            (p) => f0 * (1 + span * Math.sin(p * Math.PI)),
            { harmonic2: 0.05, attack: 0.2 });
          gap(0.012 + Math.random() * 0.012);
        }
        break;
      }
      case 3: { // Two-tone — alternating high/low (cuckoo-like)
        const reps = 2 + Math.floor(Math.random() * 3);
        const hi = base * (0.95 + Math.random() * 0.15);
        const lo = hi * (0.7 + Math.random() * 0.12);
        for (let n = 0; n < reps; n++) {
          const f = n % 2 === 0 ? hi : lo;
          place(0.1 + Math.random() * 0.1, amp,
            () => f,
            { vibratoRate: 10, vibratoDepth: 0.008, harmonic2: 0.07, attack: 0.25 });
          gap(0.08 + Math.random() * 0.1);
        }
        break;
      }
      case 5: { // Descending whinny — a fast trill tumbling DOWN in pitch as a
        // series of distinct short notes (screech-owl / woodpecker whinny). A
        // continuous glide sounds like a synth sweep; discrete tumbling notes,
        // each organic, sound like a real bird.
        const notes = 9 + Math.floor(Math.random() * 9);
        const ratio = 0.4 + Math.random() * 0.25;        // total descent over the phrase
        const step = Math.pow(ratio, 1 / notes);
        let f = base * (1.1 + Math.random() * 0.25);
        for (let n = 0; n < notes; n++) {
          const nf = f;
          place(0.03 + Math.random() * 0.025, amp * (0.85 + Math.random() * 0.3),
            (p) => nf * (1 + 0.05 * Math.sin(p * Math.PI)),
            { harmonic2: 0.1, harmonic3: 0.04, attack: 0.2 });
          gap(0.012 + Math.random() * 0.022);
          f *= step * (0.97 + Math.random() * 0.06);     // step down, slightly irregular
        }
        break;
      }
      case 6: { // Repeated couplet — tight two-note motif, repeated (great tit "ti-tu")
        const reps = 2 + Math.floor(Math.random() * 3);
        const hi = base * (1 + Math.random() * 0.15);
        const lo = hi * (0.8 + Math.random() * 0.06);
        for (let n = 0; n < reps; n++) {
          place(0.07 + Math.random() * 0.03, amp,
            () => hi, { vibratoRate: 12, vibratoDepth: 0.01, harmonic2: 0.08, attack: 0.18 });
          gap(0.02 + Math.random() * 0.02);
          place(0.08 + Math.random() * 0.03, amp * 0.9,
            () => lo, { vibratoRate: 12, vibratoDepth: 0.01, harmonic2: 0.08, attack: 0.18 });
          gap(0.1 + Math.random() * 0.08);
        }
        break;
      }
      case 7: { // Soft hoot / coo — breathy low swelling notes (owl / dove). The
        // crescendo–decrescendo swell + hollow (low-harmonic) timbre are what
        // make a "whoo-OO" sound real rather than a flat organ note.
        const f0 = base * (0.2 + Math.random() * 0.04);
        const notes = 2 + Math.floor(Math.random() * 2);
        for (let n = 0; n < notes; n++) {
          place(0.4 + Math.random() * 0.3, amp * 1.15,
            (p) => f0 * (1 + 0.08 * Math.sin(p * Math.PI)),
            { vibratoRate: 7, vibratoDepth: 0.012, harmonic2: 0.1, harmonic3: 0.03, attack: 0.3, swell: true });
          gap(0.18 + Math.random() * 0.15);
        }
        break;
      }
      case 8: { // Chip series — short bright "tchik" notes, repeated (sparrow-like)
        const reps = 3 + Math.floor(Math.random() * 5);
        const freq = 2800 + Math.random() * 1800;
        for (let n = 0; n < reps; n++) {
          chip(0.02 + Math.random() * 0.02, amp * 0.9, freq * (0.92 + Math.random() * 0.16), 0.99 + Math.random() * 0.006);
          gap(0.08 + Math.random() * 0.14);
        }
        break;
      }
      case 9: { // Dry rattle — a fast burst of tiny chips (chatter/alarm)
        const reps = 8 + Math.floor(Math.random() * 12);
        const freq = 2500 + Math.random() * 1500;
        for (let n = 0; n < reps; n++) {
          chip(0.012 + Math.random() * 0.01, amp * 0.7, freq * (0.95 + Math.random() * 0.1), 0.988 + Math.random() * 0.006);
          gap(0.02 + Math.random() * 0.025);
        }
        break;
      }
      default: { // Warble — mixed gliding notes with vibrato
        const notes = 3 + Math.floor(Math.random() * 4);
        for (let n = 0; n < notes; n++) {
          const f0 = base * (0.8 + Math.random() * 0.5);
          const dir = Math.random() < 0.5 ? -1 : 1;
          place(0.05 + Math.random() * 0.1, amp,
            (p) => f0 * (1 + dir * 0.15 * p),
            { vibratoRate: 18, vibratoDepth: 0.02, harmonic2: 0.06, attack: 0.15 });
          gap(0.03 + Math.random() * 0.06);
        }
      }
    }

    // Mix the dry call + a few darker, time-spread forest reflections into the
    // main buffer — the reverberant space is what makes the bird sound real.
    const usedLen = Math.min(offset + Math.floor(sr * 0.3), callMax);
    if (usedLen <= 0) return;
    // Distance dulls the highs of the dry call (far birds lose brightness).
    const dryCoeff = 0.35 + 0.65 * (1 - distance);
    let dc = 0;
    for (let j = 0; j < usedLen; j++) {
      dc += dryCoeff * (cM[j] - dc);
      cM[j] = dc;
    }
    const cLP = new Float32Array(usedLen);
    let lp = 0;
    for (let j = 0; j < usedLen; j++) {
      lp += 0.25 * (cM[j] - lp);   // darker copy for the reflections
      cLP[j] = lp;
    }
    const dstPos = Math.max(0, Math.min(at, len - callMax - 1));
    const callPan = Math.max(0, Math.min(1, bird.pan + (Math.random() - 0.5) * 0.08));
    for (let j = 0; j < usedLen; j++) {
      const di = dstPos + j;
      if (di >= len) break;
      L[di] += cM[j] * callPan;
      R[di] += cM[j] * (1 - callPan);
    }
    // Farther birds are relatively more reverberant (more reflection vs dry).
    const reflMul = 1 + distance;
    for (const r of [{ delay: 0.035, gain: 0.4 }, { delay: 0.09, gain: 0.24 }, { delay: 0.17, gain: 0.14 }, { delay: 0.28, gain: 0.08 }]) {
      const d = Math.floor(r.delay * sr);
      const rp = Math.random();
      for (let j = 0; j < usedLen; j++) {
        const di = dstPos + d + j;
        if (di >= len) break;
        L[di] += cLP[j] * r.gain * reflMul * rp;
        R[di] += cLP[j] * r.gain * reflMul * (1 - rp);
      }
    }
  }

  // Synthesize a single bird syllable using a phase accumulator so the pitch
  // can glide continuously within the note (the key to a natural, non-robotic sound).
  private renderSyllable(
    L: Float32Array, R: Float32Array, sr: number, len: number,
    pos: number, durSamples: number, amp: number, pan: number,
    freqAt: (p: number) => number,
    opts: { vibratoRate?: number; vibratoDepth?: number; harmonic2?: number; harmonic3?: number; attack?: number; swell?: boolean },
  ): void {
    if (pos < 0 || pos + durSamples >= len) return;
    const { vibratoRate = 0, vibratoDepth = 0, harmonic2 = 0, harmonic3 = 0, attack = 0.15, swell = false } = opts;
    const PI2 = 2 * Math.PI;
    let phase = 0;
    let jitter = 0;                              // slow random-walk pitch drift
    let prevN = 0;                               // for high-passed breath noise
    const vibPhase0 = Math.random() * PI2;       // de-sync vibrato between calls
    const vibFadeIn = 0.25 + Math.random() * 0.2; // vibrato eases in after onset
    const vibRateDrift = 0.85 + Math.random() * 0.3; // each call's vibrato slightly different
    const amRate = 18 + Math.random() * 26;       // fast amplitude flutter
    const amDepth = 0.05 + Math.random() * 0.09;
    const amPhase0 = Math.random() * PI2;
    // Fast, fine pitch warble on EVERY note — birds never hold a perfectly steady
    // pitch, and this is the main cure for the synthetic/"digital" quality.
    const warbleRate = 24 + Math.random() * 22;
    const warbleDepth = 0.004 + Math.random() * 0.006;
    const warblePhase0 = Math.random() * PI2;
    // Gentle vocal formant (a parallel 2-pole resonance) gives the tone some body
    // rather than a bare sine; emphasised as the moving pitch crosses it.
    const formantF = 1800 + Math.random() * 1600;
    const fr = 0.9;
    const fa1 = 2 * fr * Math.cos(PI2 * formantF / sr);
    const fa2 = -fr * fr;
    let fy1 = 0, fy2 = 0;
    for (let j = 0; j < durSamples; j++) {
      const p = j / durSamples;
      // Eased attack, smooth tapered decay — avoids the clicky/linear edges.
      let env = swell
        ? Math.pow(Math.sin(p * Math.PI), 1.2)   // crescendo–decrescendo (hoot / coo)
        : (p < attack
            ? Math.sin((p / attack) * Math.PI * 0.5)
            : Math.pow(1 - (p - attack) / (1 - attack), 1.4));
      // Fast amplitude flutter (faded in) — a living shimmer, never dead-steady.
      env *= 1 + amDepth * Math.min(1, p / 0.2) * Math.sin(amPhase0 + PI2 * amRate * j / sr);
      // Micro-instability: a tiny bounded random walk keeps the pitch organic.
      jitter += (Math.random() * 2 - 1) * 0.0009;
      jitter *= 0.995;
      const vibAmt = vibratoDepth > 0 ? vibratoDepth * Math.min(1, p / vibFadeIn) : 0;
      const warble = warbleDepth * Math.sin(warblePhase0 + PI2 * warbleRate * j / sr);
      const vib = 1 + vibAmt * Math.sin(vibPhase0 + PI2 * vibratoRate * vibRateDrift * j / sr) + jitter + warble;
      phase += PI2 * freqAt(p) * vib / sr;
      // Harmonics are brighter at the attack and mellow toward the tail.
      const hEnv = 0.5 + 0.5 * (1 - p);
      let s = Math.sin(phase);
      if (harmonic2) s += Math.sin(phase * 2) * harmonic2 * hEnv;
      if (harmonic3) s += Math.sin(phase * 3) * harmonic3 * hEnv;
      // Parallel formant resonance — a subtle vocal body over the pure tone.
      const fy = fa1 * fy1 + fa2 * fy2 + (1 - fr) * s;
      fy2 = fy1; fy1 = fy;
      s += fy * 0.35;
      s *= amp * env;
      // A breath of high-passed air over the tone — real bird whistles aren't
      // pure sines; this thin noise gives them life without sounding hissy.
      const wn = Math.random() * 2 - 1;
      s += (wn - prevN) * amp * 0.06 * env;
      prevN = wn;
      L[pos + j] += s * pan;
      R[pos + j] += s * (1 - pan);
    }
    // Onset breath transient — a faint airy "chiff" at the note's attack.
    const tLen = Math.min(Math.floor(durSamples * 0.3), Math.floor(sr * 0.01));
    const tAmp = amp * 0.2;
    for (let j = 0; j < tLen; j++) {
      const e = 1 - j / tLen;
      const n = (Math.random() * 2 - 1) * tAmp * e * e;
      L[pos + j] += n * pan;
      R[pos + j] += n * (1 - pan);
    }
  }

  // --- Wind ---

  private genWind(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    const PI2 = 2 * Math.PI;

    // Organic gust envelope — a mean-reverting random walk instead of fixed
    // periodic sines, so the wind swells and fades at irregular, never-repeating
    // intervals. The same envelope drives every layer (base, whistle, leaves)
    // so they rise and fall together like real wind.
    const gust = new Float32Array(len);
    let v = 0.45;
    for (let i = 0; i < len; i++) {
      v += (0.45 - v) * 0.000008 + (Math.random() * 2 - 1) * 0.0014;
      v = Math.max(0.05, Math.min(1, v));
      gust[i] = v;
    }
    this.smooth(gust, 2);

    // Layer 1 — deep wind base (heavily smoothed brown noise), shaped by gusts
    this.genBrownNoise(L, R, sr);
    this.smooth(L, 6);
    this.smooth(R, 6);
    for (let i = 0; i < len; i++) {
      const env = 0.2 + gust[i];
      L[i] *= env;
      R[i] *= env;
    }

    // Layer 2 — high-freq whistling, strongest at the peak of a gust
    const whistleL = new Float32Array(len);
    const whistleR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      whistleL[i] = Math.random() * 2 - 1;
      whistleR[i] = Math.random() * 2 - 1;
    }
    this.smooth(whistleL, 1);
    this.smooth(whistleR, 1);
    for (let i = 0; i < len; i++) {
      const g = gust[i] * gust[i];
      L[i] += whistleL[i] * g * 0.05;
      R[i] += whistleR[i] * g * 0.05;
    }

    // Layer 3 — leaf rustle through the trees, driven by the same gusts:
    // a soft continuous shush plus granular flutter that picks up in gusts.
    const leafL = new Float32Array(len);
    const leafR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      leafL[i] = Math.random() * 2 - 1;
      leafR[i] = Math.random() * 2 - 1;
    }
    this.smooth(leafL, 2);
    this.smooth(leafR, 2);
    for (let i = 0; i < len; i++) {
      const g = gust[i];
      L[i] += leafL[i] * 0.045 * g;
      R[i] += leafR[i] * 0.045 * g;
    }
    // Granular flutter — individual leaves, denser when the wind picks up.
    const flutterCount = 6000 + Math.floor(Math.random() * 4000);
    for (let f = 0; f < flutterCount; f++) {
      const pos = Math.floor(Math.random() * (len - 400));
      const g = gust[pos];
      if (Math.random() > g) continue;
      const grainLen = 30 + Math.floor(Math.random() * 120);
      const amp = (0.005 + Math.random() * 0.009) * g;
      const pan = Math.random();
      for (let j = 0; j < grainLen; j++) {
        const ge = Math.sin((j / grainLen) * Math.PI);
        const n = (Math.random() * 2 - 1) * amp * ge;
        L[pos + j] += n * pan;
        R[pos + j] += n * (1 - pan);
      }
    }

    // Layer 4 — subtle low rumble
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const rumble = (Math.sin(PI2 * 0.04 * t) + Math.sin(PI2 * 0.067 * t) * 0.5) * 0.02;
      L[i] += rumble;
      R[i] += rumble;
    }
  }

  // --- Fire ---

  private genFire(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;

    // --- Layer A: a barely-there low warmth (NOT a bed) ---
    // Heavily-smoothed brown noise, kept very quiet so it's felt more than
    // heard. Anything louder/brighter here reads as wind, which we don't want —
    // the crackles (and crickets) carry the sound.
    const bodyL = new Float32Array(len);
    const bodyR = new Float32Array(len);
    this.genBrownNoise(bodyL, bodyR, sr);
    this.smooth(bodyL, 6);
    this.smooth(bodyR, 6);

    const flick = new Float32Array(len);
    let fv = 0.6;
    for (let i = 0; i < len; i++) {
      fv += (0.6 - fv) * 0.00003 + (Math.random() * 2 - 1) * 0.006;
      fv = Math.max(0.25, Math.min(1, fv));
      flick[i] = fv;
    }
    this.smooth(flick, 1);

    for (let i = 0; i < len; i++) {
      L[i] = bodyL[i] * 0.025;   // steady warmth, no swell (the swell read as wind)
      R[i] = bodyR[i] * 0.025;
    }

    // --- Layer B: crackles — short bright snaps in irregular flurries ---
    // Amplitude is cubed, so it's mostly tiny ticks with the occasional sharp
    // snap. ~30% carry a brief woody resonance. They come in clusters (a log
    // settling) over a sparse continuous background.
    // Each crackle gets its OWN brightness and decay (via a per-crackle one-pole
    // filter), so the population varies from dull "tok" to bright "tss" instead
    // of being identical white-noise bursts — that uniformity sounded digital.
    // A single sharp micro-impulse. Its brightness `cb` and pan are passed in so
    // every tick of one crackle shares the same timbre and spot.
    const tick = (pos: number, amp: number, cb: number, pan: number): void => {
      if (pos < 1 || pos > len - sr * 0.02) return;
      // Same grain variety as the sizzle bed: mostly sharp ticks, some longer
      // grains with a soft attack — avoids a uniform, digital click.
      const long = Math.random() < 0.35;
      const glen = long ? 18 + Math.floor(Math.random() * 50) : 3 + Math.floor(Math.random() * 12);
      const comp = Math.sqrt((2 - cb) / cb);
      const atk = long ? 0.3 : 0;
      const dec = long ? 0.45 : 0.22;
      let lp = 0;
      for (let j = 0; j < glen && pos + j < len; j++) {
        const p = j / glen;
        const env = p < atk ? p / atk : Math.exp(-(p - atk) / dec);
        lp += cb * ((Math.random() * 2 - 1) - lp);
        const n = lp * comp * amp * env;
        L[pos + j] += n * pan;
        R[pos + j] += n * (1 - pan);
      }
    };
    // A crackle is a quick STUTTER of micro-ticks (wood fibres tearing in a
    // rapid roll), not a single click — that roll is what makes it read as
    // crackling. Bigger crackles roll longer and may leave a faint ember sizzle.
    // A short woody resonance: a 2-pole resonator rung by a brief NOISE burst.
    // Because it's noise-excited (not a pure sine) it reads as a wooden "tok",
    // never a water "bloop" — this woodiness is the strongest naturalness cue.
    const woodKnock = (pos: number, amp: number, freq: number, pan: number): void => {
      if (pos < 1 || pos > len - sr * 0.07) return;
      const w = 2 * Math.PI * freq / sr;
      const r = 0.96 + Math.random() * 0.03;
      const a1 = 2 * r * Math.cos(w);
      const a2 = -r * r;
      const norm = (1 - r) * amp;
      let y1 = 0, y2 = 0;
      const dur = Math.floor(0.06 * sr);
      for (let j = 0; j < dur && pos + j < len; j++) {
        const x = j < 30 ? (Math.random() * 2 - 1) : 0;
        const y = a1 * y1 + a2 * y2 + x;
        y2 = y1; y1 = y;
        L[pos + j] += y * norm * pan;
        R[pos + j] += y * norm * (1 - pan);
      }
    };
    const emitCrackle = (pos: number, amp: number): void => {
      if (pos < 1 || pos > len - sr * 0.06) return;
      const pan = 0.3 + Math.random() * 0.4;
      const cb = 0.25 + Math.random() * 0.7;          // timbre: low = dull, high = bright
      const ticks = 1 + Math.floor(Math.random() * (amp > 0.06 ? 5 : 3));
      let at = pos;
      for (let t = 0; t < ticks; t++) {
        tick(at, amp * (0.5 + Math.random() * 0.5) * (1 - t * 0.12), cb, pan);
        at += 1 + Math.floor(Math.random() * 0.006 * sr);   // 0–6 ms between micro-ticks
        if (at > len - 200) break;
      }
      // Woody resonance — only on the not-too-small crackles, and not too often
      // (a real fire has relatively few audible "toks").
      if (amp > 0.04 && Math.random() < 0.28) {
        const freq = Math.max(120, 150 + Math.random() * 800 - amp * 300);
        woodKnock(pos, amp * (0.4 + Math.random() * 0.5), freq, pan);
      }
      if (amp > 0.07 && Math.random() < 0.4) {
        const tailLen = Math.floor((0.02 + Math.random() * 0.05) * sr);
        let lp = 0;
        for (let j = 0; j < tailLen && pos + j < len; j++) {
          lp += 0.5 * ((Math.random() * 2 - 1) - lp);
          const n = lp * amp * 0.12 * Math.exp(-j / (tailLen * 0.4));
          L[pos + j] += n * pan;
          R[pos + j] += n * (1 - pan);
        }
      }
    };

    // Continuous combustion sizzle — a dense bed of ember grains, the
    // ever-present "frying" of a fire. Mixing grain sizes, brightness and attack
    // (sharp tiny ticks + softer longer "fff" grains, some warm/dark) avoids the
    // uniform, digital fizz that identical clicks produce. Kept steady (±10%).
    const sizzleCount = 13000 + Math.floor(Math.random() * 4000);
    for (let s = 0; s < sizzleCount; s++) {
      const pos = Math.floor(Math.random() * (len - 4000));
      const f = 0.9 + 0.1 * flick[pos];
      const long = Math.random() < 0.4;
      const glen = long ? 20 + Math.floor(Math.random() * 70) : 3 + Math.floor(Math.random() * 12);
      const cb = 0.2 + Math.random() * 0.7;
      const comp = Math.sqrt((2 - cb) / cb);
      const amp = (long ? 0.0018 + Math.random() * 0.003 : 0.003 + Math.random() * 0.005) * f;
      const pan = Math.random();
      const atk = long ? 0.35 : 0;
      let lp = 0;
      for (let j = 0; j < glen && pos + j < len; j++) {
        const p = j / glen;
        const env = p < atk ? p / atk : Math.exp(-(p - atk) / 0.45);
        lp += cb * ((Math.random() * 2 - 1) - lp);
        const n = lp * comp * amp * env;
        L[pos + j] += n * pan;
        R[pos + j] += n * (1 - pan);
      }
    }

    const clusterCount = 35 + Math.floor(Math.random() * 25);
    for (let cl = 0; cl < clusterCount; cl++) {
      const center = Math.floor(Math.random() * len);
      const inCluster = 2 + Math.floor(Math.random() * 4);
      const spread = (0.03 + Math.random() * 0.2) * sr;
      for (let k = 0; k < inCluster; k++) {
        const pos = center + Math.floor((Math.random() * 2 - 1) * spread);
        emitCrackle(pos, 0.04 + 0.24 * Math.pow(Math.random(), 3));
      }
    }
    const bgCrackles = 100 + Math.floor(Math.random() * 80);
    for (let c = 0; c < bgCrackles; c++) {
      emitCrackle(Math.floor(Math.random() * len), 0.02 + 0.13 * Math.pow(Math.random(), 3));
    }

    // --- Layer C: occasional pops — a bright snap plus a low pitched thump ---
    const popCount = 5 + Math.floor(Math.random() * 6);
    for (let p = 0; p < popCount; p++) {
      const pos = Math.floor(Math.random() * (len - sr));
      emitCrackle(pos, 0.16 + Math.random() * 0.12);
      // A dull low thud (heavily low-passed noise, NOT a tone — a clean sine
      // here sounded like a water "bloop").
      const thumpLen = Math.floor((0.02 + Math.random() * 0.04) * sr);
      const pan = 0.4 + Math.random() * 0.2;
      const thumpAmp = 0.05 + Math.random() * 0.04;
      let lp = 0;
      for (let j = 0; j < thumpLen && pos + j < len; j++) {
        const env = Math.exp(-j / (thumpLen * 0.3));
        lp += 0.02 * ((Math.random() * 2 - 1) - lp);
        const n = lp * 9.9 * thumpAmp * env;
        L[pos + j] += n * pan;
        R[pos + j] += n * (1 - pan);
      }
    }
  }

  // --- Crickets (evening chirping) ---

  private genCrickets(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;
    // A cast of distinct crickets, each a fixed individual: its own pitch,
    // position and song type (continuous trill vs rhythmic chirps).
    const cast = 2 + Math.floor(Math.random() * 3);
    for (let v = 0; v < cast; v++) {
      const baseFreq = 3900 + Math.random() * 1300;
      const pan = (v + Math.random()) / cast;            // spread across the stereo field
      const amp = 0.025 + Math.random() * 0.05;          // varied intensity (near / far)
      const trill = Math.random() < 0.15;                 // mostly rhythmic chirpers
      const pulseGap = 0.014 + Math.random() * 0.01;
      const pulsesPerChirp = trill ? Infinity : 2 + Math.floor(Math.random() * 4);
      const chirpGap = 0.35 + Math.random() * 0.45;       // clear silence between chirps
      // Each pulse is a noise-excited 2-pole resonance — a raspy tonal "zik",
      // not a pure sine. A touch lower `r` = a bit more rasp.
      const r = 0.988 + Math.random() * 0.005;
      const exc = Math.floor((0.0015 + Math.random() * 0.001) * sr);

      // Slow organic drift — a real cricket isn't a perfect clock: its tempo,
      // loudness and pitch wander gently over time.
      let rateDrift = 0, lvlDrift = 0, pitchDrift = 0, chirpAccent = 1;

      let t = Math.random() * 0.5;
      let pulseInChirp = 0;
      while (t * sr < len - sr) {
        const off = Math.floor(t * sr);
        rateDrift = Math.max(-0.12, Math.min(0.12, rateDrift * 0.99 + (Math.random() * 2 - 1) * 0.004));
        lvlDrift = Math.max(-0.3, Math.min(0.25, lvlDrift * 0.99 + (Math.random() * 2 - 1) * 0.006));
        pitchDrift = Math.max(-0.02, Math.min(0.02, pitchDrift * 0.99 + (Math.random() * 2 - 1) * 0.0015));

        // Per-pulse pitch wobble + slow drift (organic, never dead-steady).
        const freq = baseFreq * (1 + pitchDrift + (Math.random() * 2 - 1) * 0.008);
        const w = 2 * Math.PI * freq / sr;
        const a1 = 2 * r * Math.cos(w);
        const a2 = -r * r;

        // Rhythmic chirps swell in and out; trills stay even (drift carries them).
        if (pulseInChirp === 0) chirpAccent = 0.7 + Math.random() * 0.55;   // each chirp varies in loudness
        const chirpEnv = trill ? 1 : 0.55 + 0.45 * Math.sin((pulseInChirp / pulsesPerChirp) * Math.PI);
        const pulseLen = Math.floor((0.006 + Math.random() * 0.004) * sr);
        const pamp = amp * (1 + lvlDrift) * chirpAccent * chirpEnv * (0.85 + Math.random() * 0.3) * (1 - r);
        let y1 = 0, y2 = 0;
        for (let j = 0; j < pulseLen && off + j < len; j++) {
          const x = j < exc ? (Math.random() * 2 - 1) : 0;
          const y = a1 * y1 + a2 * y2 + x;
          y2 = y1; y1 = y;
          const env = Math.sin((j / pulseLen) * Math.PI);
          const s = y * pamp * env;
          L[off + j] += s * pan;
          R[off + j] += s * (1 - pan);
        }
        pulseInChirp++;
        if (pulseInChirp >= pulsesPerChirp) {
          pulseInChirp = 0;
          t += chirpGap * (1 + rateDrift) * (0.95 + Math.random() * 0.1);
        } else {
          t += pulseGap * (1 + rateDrift) * (0.95 + Math.random() * 0.1);
        }
      }
    }
  }

  // --- Utilities ---

  private smooth(data: Float32Array, passes: number): void {
    for (let p = 0; p < passes; p++) {
      for (let i = 1; i < data.length; i++) {
        data[i] = data[i] * 0.35 + data[i - 1] * 0.65;
      }
    }
  }

  private crossfadeLoop(data: Float32Array, sr: number, seconds = 4): void {
    const fade = Math.floor(sr * seconds);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      // Equal-power crossfade for smoother transition
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      data[i] = data[i] * fadeIn + data[data.length - fade + i] * fadeOut;
    }
  }
}
