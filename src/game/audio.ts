export type SfxId = "move" | "hit" | "pickup" | "ui" | "explosion" | "win" | "lose" | "quack";
export type MusicMood = 'calm' | 'tension' | 'celebrate' | 'crash';

const MUTE_KEY = "game.muted";
const MUSIC_SOURCES: Record<MusicMood, string> = {
  calm: '/audio/bgm-happy.mp3',
  tension: '/audio/bgm-happy.mp3',
  celebrate: '/audio/bgm-victory.mp3',
  crash: '/audio/bgm-sad.mp3',
};

function readMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; }
}
function writeMuted(value: boolean): void {
  try { localStorage.setItem(MUTE_KEY, value ? "1" : "0"); } catch { /* in-memory fallback */ }
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicElement: HTMLAudioElement | null = null;
  private cueElement: HTMLAudioElement | null = null;
  private currentCue = '';
  private pendingCue = '';
  private interacted = false;
  private cueError = '';
  private mood: MusicMood = 'calm';
  private disposed = false;
  muted = false;

  private readonly unlock = (): void => {
    this.interacted = true;
    this.ensureCtx();
    this.detachUnlock();
    if (this.pendingCue) {
      const cue = this.pendingCue;
      this.pendingCue = '';
      this.playCue(cue);
    }
  };

  constructor() {
    this.muted = readMuted();
    window.addEventListener("pointerdown", this.unlock);
    window.addEventListener("keydown", this.unlock);
  }

  private detachUnlock(): void {
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.detachUnlock();
    this.pendingCue = '';
    this.stopMusic();
    this.stopCue();
    this.master?.disconnect();
    this.master = null;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx && ctx.state !== "closed") void ctx.close();
  }

  private ensureCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.58;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    writeMuted(this.muted);
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.58;
    if (this.musicElement) this.musicElement.volume = this.muted ? 0 : this.musicVolume();
    if (this.muted) {
      this.stopMusic();
      this.stopCue();
    }
    return this.muted;
  }

  private playQuack(): void {
    const ctx = this.ensureCtx();
    if (!this.master) return;
    for (const delay of [0, 0.17]) {
      const start = ctx.currentTime + delay;
      const oscillator = ctx.createOscillator();
      const envelope = ctx.createGain();
      oscillator.type = 'sawtooth';
      oscillator.frequency.setValueAtTime(520, start);
      oscillator.frequency.exponentialRampToValueAtTime(260, start + 0.13);
      envelope.gain.setValueAtTime(0.001, start);
      envelope.gain.exponentialRampToValueAtTime(0.24, start + 0.015);
      envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      oscillator.connect(envelope).connect(this.master);
      oscillator.start(start);
      oscillator.stop(start + 0.15);
    }
  }

  sfx(id: SfxId): void {
    if (this.disposed || this.muted) return;
    if (id === 'quack') {
      this.playQuack();
      return;
    }
    const ctx = this.ensureCtx();
    if (!this.master) return;
    const time = ctx.currentTime;
    const spec: Record<SfxId, [OscillatorType, number, number, number, number]> = {
      move: ["triangle", 220, 180, 0.08, 0.15],
      hit: ["square", 160, 60, 0.12, 0.3],
      pickup: ["sine", 660, 990, 0.12, 0.25],
      ui: ["sine", 440, 520, 0.05, 0.15],
      explosion: ["sawtooth", 120, 30, 0.4, 0.4],
      win: ["sine", 523, 1046, 0.5, 0.3],
      lose: ["sawtooth", 220, 55, 0.6, 0.3],
      quack: ["sawtooth", 520, 260, 0.14, 0.24],
    };
    const [type, from, to, duration, gain] = spec[id];
    const oscillator = ctx.createOscillator();
    const envelope = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, time);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), time + duration);
    envelope.gain.setValueAtTime(gain, time);
    envelope.gain.exponentialRampToValueAtTime(0.001, time + duration);
    oscillator.connect(envelope).connect(this.master);
    oscillator.start(time);
    oscillator.stop(time + duration);
  }

  playCue(cue: string): void {
    if (this.disposed || this.muted || !cue) return;
    if (!this.interacted) {
      this.pendingCue = cue;
      return;
    }
    if (this.currentCue === cue && this.cueElement && !this.cueElement.paused) return;
    this.stopCue();
    this.currentCue = cue;
    this.cueElement = new Audio(`/audio/cues/${cue}.mp3`);
    this.cueElement.preload = 'auto';
    this.cueElement.volume = 0.24;
    this.cueError = '';
    this.cueElement.onplaying = () => { this.cueError = ''; };
    this.cueElement.onerror = () => { this.cueError = `无法播放 ${cue}`; };
    void this.cueElement.play().catch((error: unknown) => {
      this.pendingCue = cue;
      this.cueError = error instanceof Error ? error.message : String(error);
    });
  }

  getCueState(): { cue: string; state: string; src: string; currentTime: number; error: string; readyState: number; networkState: number; mediaError: number } {
    return {
      cue: this.currentCue,
      state: this.cueElement && !this.cueElement.paused ? 'playing' : 'stopped',
      src: this.cueElement?.src ?? '',
      currentTime: this.cueElement?.currentTime ?? 0,
      error: this.cueError,
      readyState: this.cueElement?.readyState ?? 0,
      networkState: this.cueElement?.networkState ?? 0,
      mediaError: this.cueElement?.error?.code ?? 0,
    };
  }

  stopCue(): void {
    this.cueElement?.pause();
    this.cueElement = null;
    this.currentCue = '';
    this.pendingCue = '';
  }

  private musicVolume(): number {
    return this.mood === 'crash' ? 0.34 : this.mood === 'tension' ? 0.5 : 0.76;
  }

  private ensureMusicElement(): HTMLAudioElement {
    if (!this.musicElement) {
      this.musicElement = new Audio(MUSIC_SOURCES[this.mood]);
      this.musicElement.loop = true;
      this.musicElement.preload = 'auto';
    }
    return this.musicElement;
  }

  startMusic(): void {
    if (this.disposed || this.muted) return;
    const element = this.ensureMusicElement();
    const source = MUSIC_SOURCES[this.mood];
    if (!element.src.endsWith(source)) element.src = source;
    element.volume = this.musicVolume();
    if (element.paused) void element.play().catch(() => undefined);
  }

  setMood(mood: MusicMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    if (!this.musicElement || this.muted) return;
    this.musicElement.pause();
    this.musicElement.src = MUSIC_SOURCES[mood];
    this.musicElement.currentTime = 0;
    this.musicElement.volume = this.musicVolume();
    void this.musicElement.play().catch(() => undefined);
  }

  getMusicState(): { mood: MusicMood; state: string; src: string; volume: number } {
    return {
      mood: this.mood,
      state: this.musicElement && !this.musicElement.paused ? 'playing' : 'stopped',
      src: this.musicElement?.src ?? '',
      volume: this.musicElement?.volume ?? 0,
    };
  }

  stopMusic(): void {
    this.musicElement?.pause();
  }
}
