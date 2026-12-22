/**
 * The thin WebAudio adapter. It owns no sound design: layers, tracks and
 * levels come from the pure modules. It talks to a structural `Ctx`, so unit
 * tests inject a fake and never need a browser.
 *
 * No audio before the first tap (DR-092): nothing is created until `unlock()`
 * runs inside the user gesture; every call before that is remembered or dropped.
 */
import { envelope, type Layer } from './layers';
import { DUCK_RAMP_S, LIMITER, levels, type MixSettings } from './mix';
import { buildTrack, loopSeconds, scheduleLoop, type Track } from './music';
import { type SfxName, sfxLayers, UI_SFX } from './sfx';

export interface Param {
  value: number;
  setValueAtTime(v: number, t: number): unknown;
  linearRampToValueAtTime(v: number, t: number): unknown;
  cancelScheduledValues(t: number): unknown;
}
export interface Node {
  connect(to: Node): unknown;
  disconnect(): unknown;
}
export interface GainN extends Node {
  gain: Param;
}
export interface OscN extends Node {
  type: string;
  frequency: Param;
  start(t: number): unknown;
  stop(t: number): unknown;
}
export interface FilterN extends Node {
  type: string;
  frequency: Param;
  Q: Param;
}
export interface SourceN extends Node {
  buffer: unknown;
  loop: boolean;
  start(t: number): unknown;
  stop(t: number): unknown;
}
export interface LimiterN extends Node {
  threshold: Param;
  knee: Param;
  ratio: Param;
  attack: Param;
  release: Param;
}
export interface Ctx {
  readonly currentTime: number;
  readonly state: string;
  onstatechange: ((e: never) => unknown) | null;
  readonly destination: Node;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  createGain(): GainN;
  createOscillator(): OscN;
  createBiquadFilter(): FilterN;
  createBufferSource(): SourceN;
  createDynamicsCompressor(): LimiterN;
  createBuffer(
    channels: number,
    length: number,
    rate: number,
  ): { getChannelData(c: number): Float32Array };
}

export interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

export const LOOKAHEAD_S = 1.5;
export const PUMP_MS = 250;
const SFX_RAMP_S = 0.02;
const NOISE_SECONDS = 1;
/** An old track fades this long before it is cut, so a switch does not click. */
export const FADE_S = 0.03;

/** A browser may refuse to start or stop its audio device; the game goes on without sound. */
const quiet = (p: Promise<void>) => void p.catch(() => {});

export class AudioEngine {
  private ctx: Ctx | null = null;
  private sfxBus: GainN | null = null;
  private musicBus: GainN | null = null;
  private noiseBuf: unknown = null;
  private settings: MixSettings = { music: 70, sfx: 80, muted: false };
  private ducked = false;
  private wantTrack: string | null = null;
  private track: Track | null = null;
  private trackBus: GainN | null = null;
  private nextLoopAt = 0;
  private timer: unknown = null;
  /** The last track's bus, fading out until `fadeEnd`. */
  private fading: GainN | null = null;
  private fadeEnd = 0;
  /** We put the context to sleep ourselves (`suspend`). */
  private asleep = false;
  /** The context has run once, so a stop now is the system's doing. */
  private hasRun = false;
  /** The system stopped the sound: a call, or another app took it (DR-171 "audio interruption"). */
  onInterrupted: (() => void) | null = null;

  constructor(
    private readonly make: () => Ctx | null,
    private readonly timers: Timers,
    private readonly tracks: (id: string) => Track = (id) => {
      const [kind, n] = id.split('-');
      return buildTrack(Number(n), kind === 'boss');
    },
  ) {}

  get unlocked(): boolean {
    return this.ctx !== null;
  }

  /** False before the first tap, while asleep, and when the system interrupted the sound. */
  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** The id of the music that plays, or null. */
  get playing(): string | null {
    return this.track ? this.wantTrack : null;
  }

  /** Call from inside the first tap: creates the context, wakes iOS, plays the "pop". */
  unlock(): void {
    if (this.ctx) {
      quiet(this.ctx.resume());
      return;
    }
    const ctx = this.make();
    if (!ctx) return;
    this.ctx = ctx;
    ctx.onstatechange = () => {
      if (ctx.state === 'running') this.hasRun = true;
      else if (this.hasRun && !this.asleep) this.onInterrupted?.();
    };
    quiet(ctx.resume());
    // iOS needs a buffer played inside the gesture before it will make sound.
    const wake = ctx.createBufferSource();
    wake.buffer = ctx.createBuffer(1, 1, 22050);
    wake.connect(ctx.destination);
    wake.start(0);
    this.sfxBus = ctx.createGain();
    this.musicBus = ctx.createGain();
    // A cluster over boss music sums past full scale: the limiter keeps it from crackling.
    const limiter = ctx.createDynamicsCompressor();
    for (const [p, v] of Object.entries(LIMITER)) limiter[p as keyof typeof LIMITER].value = v;
    limiter.connect(ctx.destination);
    this.sfxBus.connect(limiter);
    this.musicBus.connect(limiter);
    this.noiseBuf = this.makeNoise(ctx);
    this.applyLevels(0);
    this.playSfx('pop');
    if (this.wantTrack) this.startTrack(this.wantTrack);
  }

  setSettings(s: MixSettings): void {
    this.settings = { ...s };
    this.applyLevels(SFX_RAMP_S);
  }

  /** Pause: music ducks to 25% in 150 ms (J56). */
  setDucked(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    this.applyLevels(DUCK_RAMP_S);
  }

  get isDucked(): boolean {
    return this.ducked;
  }

  playSfx(name: SfxName): void {
    // While Pause freezes the battle only UI sounds play.
    if (this.ducked && !UI_SFX.includes(name)) return;
    this.playLayers(sfxLayers(name), this.sfxBus);
  }

  playLayers(layers: readonly Layer[], bus: GainN | null = this.sfxBus): void {
    if (!this.ctx || !bus) return;
    // A stopped context's clock stands still: cues queued now would all burst out at the restart.
    if (this.hasRun && !this.running) return;
    this.start(this.ctx, layers, bus, this.ctx.currentTime);
  }

  /** The bus ant voices use: the effects bus, so the SFX slider and mute apply. */
  get voiceBus(): GainN | null {
    return this.sfxBus;
  }

  /** Idempotent: asking for the playing track again does nothing. */
  playMusic(id: string): void {
    if (this.wantTrack === id && (this.track !== null || !this.ctx)) return;
    this.wantTrack = id;
    if (this.ctx) this.startTrack(id);
  }

  stopMusic(): void {
    this.wantTrack = null;
    this.endTrack();
  }

  /** Rotate overlay or a hidden page: the whole context sleeps. */
  suspend(): void {
    this.asleep = true;
    if (this.ctx) quiet(this.ctx.suspend());
  }

  wake(): void {
    this.asleep = false;
    if (this.ctx) quiet(this.ctx.resume());
  }

  /** Schedules whole loops until `LOOKAHEAD_S` ahead. Public so tests can drive it. */
  pump(): void {
    const ctx = this.ctx;
    const track = this.track;
    const bus = this.trackBus;
    if (this.fading && ctx && ctx.currentTime >= this.fadeEnd) this.cutFading();
    if (!ctx || !track || !bus) return;
    const len = loopSeconds(track);
    while (this.nextLoopAt < ctx.currentTime + LOOKAHEAD_S) {
      for (const cue of scheduleLoop(track)) {
        this.start(ctx, cue.layers, bus, this.nextLoopAt + cue.at);
      }
      this.nextLoopAt += len;
    }
  }

  private startTrack(id: string): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    this.endTrack();
    this.track = this.tracks(id);
    this.trackBus = ctx.createGain();
    this.trackBus.connect(this.musicBus);
    this.nextLoopAt = ctx.currentTime + 0.05;
    this.pump();
    this.timer = this.timers.set(() => this.pump(), PUMP_MS);
  }

  private endTrack(): void {
    if (this.timer !== null) this.timers.clear(this.timer);
    this.timer = null;
    this.cutFading();
    const old = this.trackBus;
    if (old && this.ctx) {
      const now = this.ctx.currentTime;
      old.gain.setValueAtTime(1, now);
      old.gain.linearRampToValueAtTime(0, now + FADE_S);
      this.fading = old;
      this.fadeEnd = now + FADE_S;
    }
    this.trackBus = null;
    this.track = null;
  }

  private cutFading(): void {
    this.fading?.disconnect();
    this.fading = null;
  }

  private applyLevels(ramp: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.musicBus) return;
    const l = levels(this.settings, this.ducked);
    const now = ctx.currentTime;
    for (const [p, v] of [
      [this.sfxBus.gain, l.sfx],
      [this.musicBus.gain, l.music],
    ] as const) {
      p.cancelScheduledValues(now);
      p.setValueAtTime(p.value, now);
      p.linearRampToValueAtTime(v, now + ramp);
    }
  }

  private makeNoise(ctx: Ctx): unknown {
    const rate = 22050;
    const buf = ctx.createBuffer(1, rate * NOISE_SECONDS, rate);
    const data = buf.getChannelData(0);
    // A tiny LCG: reproducible and independent of every game stream.
    let s = 12345;
    for (let i = 0; i < data.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      data[i] = (s >>> 8) / 8388608 - 1;
    }
    return buf;
  }

  private start(ctx: Ctx, layers: readonly Layer[], bus: GainN, at: number): void {
    for (const l of layers) {
      const g = ctx.createGain();
      const t0 = at + l.t0;
      const end = at + l.t0 + l.dur;
      const pts = envelope(l);
      g.gain.setValueAtTime(0, at + (pts[0]?.t ?? 0));
      for (const p of pts.slice(1)) g.gain.linearRampToValueAtTime(p.v, at + p.t);
      let head: Node;
      if (l.src === 'osc') {
        const o = ctx.createOscillator();
        o.type = l.wave;
        o.frequency.setValueAtTime(l.hz0, t0);
        o.frequency.linearRampToValueAtTime(l.hz1, end);
        o.start(t0);
        o.stop(end + 0.02);
        head = o;
      } else {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuf;
        n.loop = true;
        n.start(t0);
        n.stop(end + 0.02);
        head = n;
      }
      if (l.filter) {
        const f = ctx.createBiquadFilter();
        f.type = l.filter.type;
        f.Q.setValueAtTime(l.filter.q, t0);
        f.frequency.setValueAtTime(l.filter.hz0, t0);
        f.frequency.linearRampToValueAtTime(l.filter.hz1, end);
        head.connect(f);
        head = f;
      }
      head.connect(g);
      g.connect(bus);
    }
  }
}

/** The real AudioContext (with the Safari prefix), or null when the browser has none. */
export function browserContext(): Ctx | null {
  const w = window as unknown as {
    AudioContext?: new () => Ctx;
    webkitAudioContext?: new () => Ctx;
  };
  const C = w.AudioContext ?? w.webkitAudioContext;
  try {
    return C ? new C() : null;
  } catch {
    return null;
  }
}
