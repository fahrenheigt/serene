import { Injectable } from '@angular/core';

export type AmbientSound = 'silence' | 'brown-noise' | 'white-noise' | 'rain' | 'ocean' | 'forest' | 'wind' | 'fire';

export const AMBIENT_SOUNDS: { id: AmbientSound; label: string; desc: string }[] = [
  { id: 'silence', label: 'Silence', desc: 'Aucun son' },
  { id: 'brown-noise', label: 'Bruit brun', desc: 'Grave et enveloppant' },
  { id: 'white-noise', label: 'Bruit rose', desc: 'Doux et uniforme' },
  { id: 'rain', label: 'Pluie', desc: 'Gouttelettes et tonnerre' },
  { id: 'ocean', label: 'Océan', desc: 'Vagues et ressac' },
  { id: 'forest', label: 'Forêt', desc: 'Oiseaux et feuillage' },
  { id: 'wind', label: 'Vent', desc: 'Souffles et rafales' },
  { id: 'fire', label: 'Feu de camp', desc: 'Crépitements et chaleur' },
];

@Injectable({ providedIn: 'root' })
export class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private nodes: AudioNode[] = [];

  currentSound: AmbientSound = 'silence';
  volume = 0.5;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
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

  // --- Ambient playback ---

  play(sound: AmbientSound): void {
    this.stop();
    this.currentSound = sound;
    if (sound === 'silence') return;

    const ctx = this.ensureContext();
    const sr = ctx.sampleRate;
    const seconds = 45;
    const bufLen = sr * seconds;

    const buffer = ctx.createBuffer(2, bufLen, sr);
    const L = buffer.getChannelData(0);
    const R = buffer.getChannelData(1);

    switch (sound) {
      case 'brown-noise': this.genBrownNoise(L, R, sr); break;
      case 'white-noise': this.genPinkNoise(L, R, sr); break;
      case 'rain': this.genRain(L, R, sr); break;
      case 'ocean': this.genOcean(L, R, sr); break;
      case 'forest': this.genForest(L, R, sr); break;
      case 'wind': this.genWind(L, R, sr); break;
      case 'fire': this.genFire(L, R, sr); break;
    }

    this.crossfadeLoop(L, sr, 4);
    this.crossfadeLoop(R, sr, 4);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    this.nodes.push(source);

    let output: AudioNode = source;
    output = this.connectFilter(ctx, output, sound);

    const fadeIn = ctx.createGain();
    fadeIn.gain.setValueAtTime(0, ctx.currentTime);
    fadeIn.gain.linearRampToValueAtTime(1, ctx.currentTime + 2.5);
    output.connect(fadeIn);
    fadeIn.connect(this.masterGain!);
    this.nodes.push(fadeIn);

    source.start();
    this.buildLFOs(ctx, sound);
  }

  stop(): void {
    for (const n of this.nodes) {
      try {
        if (n instanceof AudioBufferSourceNode || n instanceof OscillatorNode) n.stop();
        n.disconnect();
      } catch { /* already stopped */ }
    }
    this.nodes = [];
    this.currentSound = 'silence';
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.masterGain) {
      this.masterGain.gain.value = v;
    }
  }

  // --- Filtering ---

  private connectFilter(ctx: AudioContext, input: AudioNode, sound: AmbientSound): AudioNode {
    switch (sound) {
      case 'brown-noise': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 200, q: 0.7 },
        { type: 'peaking', freq: 80, q: 0.5 },
      ]);
      case 'white-noise': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 2800, q: 0.2 },
        { type: 'highpass', freq: 120, q: 0.2 },
      ]);
      case 'rain': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 3200, q: 0.3 },
        { type: 'highpass', freq: 120, q: 0.2 },
        { type: 'peaking', freq: 700, q: 0.4 },
      ]);
      case 'ocean': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 4500, q: 0.4 },
        { type: 'highshelf', freq: 3500, q: 0.7, gain: 2 },
        { type: 'peaking', freq: 100, q: 0.6 },
        { type: 'peaking', freq: 300, q: 0.3 },
      ]);
      case 'forest': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 4000, q: 0.3 },
        { type: 'highpass', freq: 100, q: 0.2 },
        { type: 'peaking', freq: 1200, q: 0.4 },
      ]);
      case 'wind': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 2600, q: 0.4 },
        { type: 'peaking', freq: 200, q: 0.5 },
      ]);
      case 'fire': return this.chain(ctx, input, [
        { type: 'lowpass', freq: 5500, q: 0.4 },
        { type: 'highpass', freq: 90, q: 0.3 },
        { type: 'peaking', freq: 2500, q: 0.6, gain: 1 },
      ]);
      default: return input;
    }
  }

  private chain(ctx: AudioContext, input: AudioNode, filters: { type: BiquadFilterType; freq: number; q: number; gain?: number }[]): AudioNode {
    let node = input;
    for (const f of filters) {
      const bq = ctx.createBiquadFilter();
      bq.type = f.type;
      bq.frequency.value = f.freq;
      bq.Q.value = f.q;
      if (f.gain !== undefined) bq.gain.value = f.gain;
      node.connect(bq);
      node = bq;
      this.nodes.push(bq);
    }
    return node;
  }

  // --- LFOs ---

  private buildLFOs(ctx: AudioContext, sound: AmbientSound): void {
    // Ocean dynamics (swell + breaking waves) now live in the buffer, so no
    // periodic master-gain LFO here — it would only add a cyclic pumping.
    if (sound === 'rain') {
      this.addLFO(ctx, 0.02, 0.04);
    }
    if (sound === 'brown-noise') {
      this.addLFO(ctx, 0.015, 0.06);
    }
    if (sound === 'white-noise') {
      this.addLFO(ctx, 0.025, 0.05);
    }
    if (sound === 'forest') {
      this.addLFO(ctx, 0.03, 0.08);
      this.addLFO(ctx, 0.008, 0.04);
    }
    // Wind gusting now lives in the buffer (organic, non-periodic), so no
    // periodic master-gain LFO here — it would only re-add a cyclic swell.
    if (sound === 'fire') {
      this.addLFO(ctx, 0.04, 0.1);
      this.addLFO(ctx, 0.015, 0.06);
    }
  }

  private addLFO(ctx: AudioContext, freq: number, depth: number): void {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = freq;
    lfoGain.gain.value = depth;
    lfo.connect(lfoGain);
    lfoGain.connect(this.masterGain!.gain);
    lfo.start();
    this.nodes.push(lfo, lfoGain);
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

  // --- Forest ---

  private genForest(L: Float32Array, R: Float32Array, sr: number): void {
    const len = L.length;

    // Layer 1 — ambient bed (very soft brown noise = distant rustling)
    const bedL = new Float32Array(len);
    const bedR = new Float32Array(len);
    this.genBrownNoise(bedL, bedR, sr);
    this.smooth(bedL, 4);
    this.smooth(bedR, 4);
    for (let i = 0; i < len; i++) {
      L[i] = bedL[i] * 0.2;
      R[i] = bedR[i] * 0.2;
    }

    // Layer 2 — foliage in a light breeze: a continuous soft shushing that
    // gently swells and recedes, plus granular flutter of individual leaves.
    const PI2f = 2 * Math.PI;

    // Gentle bidirectional drift around a mostly-constant level. Using a full
    // sine (not half-rectified) and a high floor keeps the foliage steady
    // instead of swelling like ocean waves.
    const breeze = [
      { period: 9.7, phase: 0, amp: 0.1 },
      { period: 14.3, phase: 5.2, amp: 0.07 },
      { period: 23.1, phase: 2.6, amp: 0.05 },
    ];
    const breezeAt = (t: number): number => {
      let e = 0.78;
      for (const g of breeze) {
        e += Math.sin(((t + g.phase) / g.period) * PI2f) * g.amp;
      }
      return Math.max(0.45, Math.min(1, e));
    };

    // 2a — continuous leaf bed (smoothed noise softens the harsh hiss, keeps the "shush")
    const leafL = new Float32Array(len);
    const leafR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      leafL[i] = Math.random() * 2 - 1;
      leafR[i] = Math.random() * 2 - 1;
    }
    this.smooth(leafL, 2);
    this.smooth(leafR, 2);
    for (let i = 0; i < len; i++) {
      const env = breezeAt(i / sr);
      L[i] += leafL[i] * 0.03 * env;
      R[i] += leafR[i] * 0.03 * env;
    }

    // 2b — leaf flutter (tiny noise grains giving a constant leafy texture)
    const flutterCount = 5000 + Math.floor(Math.random() * 3000);
    for (let f = 0; f < flutterCount; f++) {
      const pos = Math.floor(Math.random() * (len - 400));
      const env = breezeAt(pos / sr);
      if (Math.random() > env) continue;
      const grainLen = 30 + Math.floor(Math.random() * 120);
      const amp = (0.005 + Math.random() * 0.008) * env;
      const pan = Math.random();
      for (let j = 0; j < grainLen; j++) {
        const ge = Math.sin((j / grainLen) * Math.PI);
        const n = (Math.random() * 2 - 1) * amp * ge;
        L[pos + j] += n * pan;
        R[pos + j] += n * (1 - pan);
      }
    }

    // Layer 3 — birdsong (varied species with smooth frequency glides)
    const birdCount = 18 + Math.floor(Math.random() * 12);
    for (let b = 0; b < birdCount; b++) {
      this.addBirdCall(L, R, sr, len);
    }

    // Layer 4 — distant creek (very subtle continuous trickle)
    const creekL = new Float32Array(len);
    const creekR = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      creekL[i] = Math.random() * 2 - 1;
      creekR[i] = Math.random() * 2 - 1;
    }
    this.smooth(creekL, 2);
    this.smooth(creekR, 2);
    for (let i = 0; i < len; i++) {
      const env = 0.5 + 0.5 * Math.sin(2 * Math.PI * i / (sr * 8.3));
      L[i] += creekL[i] * 0.02 * env;
      R[i] += creekR[i] * 0.02 * env;
    }
  }

  // Emit one bird call: pick a species, then place its phrase of syllables.
  private addBirdCall(L: Float32Array, R: Float32Array, sr: number, len: number): void {
    const pos = Math.floor(Math.random() * (len - sr * 2));
    const pan = Math.random();
    const amp = 0.024 + Math.random() * 0.022;
    // Keep the fundamental mostly under the forest low-pass (4 kHz) for softness.
    const base = 1900 + Math.random() * 1700;
    const species = Math.floor(Math.random() * 8);
    let offset = 0;

    const place = (
      durSec: number, a: number, freqAt: (p: number) => number,
      opts: { vibratoRate?: number; vibratoDepth?: number; harmonic2?: number; harmonic3?: number; attack?: number },
    ): void => {
      const dur = Math.floor(durSec * sr);
      this.renderSyllable(L, R, sr, len, pos + offset, dur, a, pan, freqAt, opts);
      offset += dur;
    };
    const gap = (sec: number): void => { offset += Math.floor(sec * sr); };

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
      case 5: { // Descending cascade — fluid tumbling phrase (blackbird/wren-like)
        const notes = 4 + Math.floor(Math.random() * 4);
        let f = base * (1 + Math.random() * 0.2);
        for (let n = 0; n < notes; n++) {
          const fStart = f;
          const fEnd = f * (0.9 + Math.random() * 0.1);
          place(0.05 + Math.random() * 0.06, amp,
            (p) => fStart * (1 + (fEnd / fStart - 1) * p),
            { vibratoRate: 16, vibratoDepth: 0.015, harmonic2: 0.07, attack: 0.12 });
          gap(0.02 + Math.random() * 0.03);
          f *= 0.86 + Math.random() * 0.08;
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
      case 7: { // Soft coo — low, mellow notes in a lower register (dove-like)
        const f0 = 480 + Math.random() * 260;
        const notes = 2 + Math.floor(Math.random() * 2);
        for (let n = 0; n < notes; n++) {
          place(0.28 + Math.random() * 0.22, amp * 1.1,
            (p) => f0 * (1 + 0.06 * Math.sin(p * Math.PI)),
            { vibratoRate: 6, vibratoDepth: 0.01, harmonic2: 0.18, harmonic3: 0.06, attack: 0.3 });
          gap(0.12 + Math.random() * 0.1);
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
  }

  // Synthesize a single bird syllable using a phase accumulator so the pitch
  // can glide continuously within the note (the key to a natural, non-robotic sound).
  private renderSyllable(
    L: Float32Array, R: Float32Array, sr: number, len: number,
    pos: number, durSamples: number, amp: number, pan: number,
    freqAt: (p: number) => number,
    opts: { vibratoRate?: number; vibratoDepth?: number; harmonic2?: number; harmonic3?: number; attack?: number },
  ): void {
    if (pos < 0 || pos + durSamples >= len) return;
    const { vibratoRate = 0, vibratoDepth = 0, harmonic2 = 0, harmonic3 = 0, attack = 0.15 } = opts;
    const PI2 = 2 * Math.PI;
    let phase = 0;
    let jitter = 0;                              // slow random-walk pitch drift
    const vibPhase0 = Math.random() * PI2;       // de-sync vibrato between calls
    const vibFadeIn = 0.25 + Math.random() * 0.2; // vibrato eases in after onset
    for (let j = 0; j < durSamples; j++) {
      const p = j / durSamples;
      // Eased attack, smooth tapered decay — avoids the clicky/linear edges.
      const env = p < attack
        ? Math.sin((p / attack) * Math.PI * 0.5)
        : Math.pow(1 - (p - attack) / (1 - attack), 1.4);
      // Micro-instability: a tiny bounded random walk keeps the pitch organic.
      jitter += (Math.random() * 2 - 1) * 0.0007;
      jitter *= 0.995;
      const vibAmt = vibratoDepth > 0 ? vibratoDepth * Math.min(1, p / vibFadeIn) : 0;
      const vib = 1 + vibAmt * Math.sin(vibPhase0 + PI2 * vibratoRate * j / sr) + jitter;
      phase += PI2 * freqAt(p) * vib / sr;
      // Harmonics are brighter at the attack and mellow toward the tail.
      const hEnv = 0.5 + 0.5 * (1 - p);
      let s = Math.sin(phase);
      if (harmonic2) s += Math.sin(phase * 2) * harmonic2 * hEnv;
      if (harmonic3) s += Math.sin(phase * 3) * harmonic3 * hEnv;
      s *= amp * env;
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
      const f = 0.5 + 0.5 * flick[i];
      L[i] = bodyL[i] * 0.045 * f;
      R[i] = bodyR[i] * 0.045 * f;
    }

    // --- Layer B: crackles — short bright snaps in irregular flurries ---
    // Amplitude is cubed, so it's mostly tiny ticks with the occasional sharp
    // snap. ~30% carry a brief woody resonance. They come in clusters (a log
    // settling) over a sparse continuous background.
    // Each crackle gets its OWN brightness and decay (via a per-crackle one-pole
    // filter), so the population varies from dull "tok" to bright "tss" instead
    // of being identical white-noise bursts — that uniformity sounded digital.
    const snap = (pos: number, amp: number): void => {
      if (pos < 1 || pos > len - sr * 0.02) return;
      const pan = 0.32 + Math.random() * 0.36;
      const clickLen = 4 + Math.floor(Math.random() * 26);
      const cb = 0.2 + Math.random() * 0.78;          // timbre: low = dull, high = bright
      const comp = Math.sqrt((2 - cb) / cb);
      const decay = clickLen * (0.12 + Math.random() * 0.2);
      let lp = 0;
      for (let j = 0; j < clickLen; j++) {
        lp += cb * ((Math.random() * 2 - 1) - lp);
        const n = lp * comp * amp * Math.exp(-j / decay);
        L[pos + j] += n * pan;
        R[pos + j] += n * (1 - pan);
      }
    };
    const emitCrackle = (pos: number, amp: number): void => {
      snap(pos, amp);
      // A louder snap often tears with a quick secondary tick.
      if (amp > 0.08 && Math.random() < 0.5) {
        snap(pos + 4 + Math.floor(Math.random() * 50), amp * 0.6);
      }
    };

    const clusterCount = 35 + Math.floor(Math.random() * 25);
    for (let cl = 0; cl < clusterCount; cl++) {
      const center = Math.floor(Math.random() * len);
      const inCluster = 2 + Math.floor(Math.random() * 4);
      const spread = (0.03 + Math.random() * 0.2) * sr;
      for (let k = 0; k < inCluster; k++) {
        const pos = center + Math.floor((Math.random() * 2 - 1) * spread);
        emitCrackle(pos, 0.02 + 0.14 * Math.pow(Math.random(), 2));
      }
    }
    const bgCrackles = 100 + Math.floor(Math.random() * 80);
    for (let c = 0; c < bgCrackles; c++) {
      emitCrackle(Math.floor(Math.random() * len), 0.01 + 0.07 * Math.pow(Math.random(), 2));
    }

    // --- Layer C: occasional pops — a bright snap plus a low pitched thump ---
    const popCount = 8 + Math.floor(Math.random() * 8);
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

    // --- Evening crickets — soft, distant, rhythmic chirping (sets the night
    // ambience and replaces any windy bed). 0–2 voices, each a steady chirp of
    // a few buzzy high pulses.
    const cricketVoices = Math.random() < 0.75 ? 1 + Math.floor(Math.random() * 2) : 0;
    for (let v = 0; v < cricketVoices; v++) {
      const freq = 4200 + Math.random() * 900;
      const pan = Math.random();
      const amp = 0.005 + Math.random() * 0.004;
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
