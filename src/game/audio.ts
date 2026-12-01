export type SfxId = "move" | "hit" | "pickup" | "ui" | "explosion" | "win" | "lose";
export type MusicMood = 'calm' | 'tension' | 'celebrate' | 'crash';

const MUTE_KEY = "game.muted";
const PROGRESSIONS: Record<MusicMood, number[][]> = {
  calm: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],
  tension: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]],
  celebrate: [[60, 64, 67], [60, 64, 67], [65, 69, 72], [67, 71, 74]],
  crash: [[57, 60, 64], [53, 57, 60], [52, 55, 59], [52, 56, 59]],
};

function readMuted(): boolean {
  try { return localStorage.getItem(MUTE_KEY) === "1"; } catch { return false; }
}
function writeMuted(value: boolean): void {
  try { localStorage.setItem(MUTE_KEY, value ? "1" : "0"); } catch { /* in-memory fallback */ }
}
function frequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private mood: MusicMood = 'calm';
  private disposed = false;
  muted = false;

  private readonly unlock = (): void => {
    this.ensureCtx();
    this.detachUnlock();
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
    this.stopMusic();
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
      this.master.gain.value = this.muted ? 0 : 0.46;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    writeMuted(this.muted);
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.46;
    if (this.muted) this.stopMusic();
    return this.muted;
  }

  sfx(id: SfxId): void {
    if (this.disposed || this.muted) return;
    const ctx = this.ensureCtx();
    if (!this.master) return;
    const t = ctx.currentTime;
    const spec: Record<SfxId, [OscillatorType, number, number, number, number]> = {
      move: ["triangle", 220, 180, 0.08, 0.15],
      hit: ["square", 160, 60, 0.12, 0.3],
      pickup: ["sine", 660, 990, 0.12, 0.25],
      ui: ["sine", 440, 520, 0.05, 0.15],
      explosion: ["sawtooth", 120, 30, 0.4, 0.4],
      win: ["sine", 523, 1046, 0.5, 0.3],
      lose: ["sawtooth", 220, 55, 0.6, 0.3],
    };
    const [type, f0, f1, dur, gain] = spec[id];
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(env).connect(this.master);
    osc.start(t);
    osc.stop(t + dur);
  }

  startMusic(): void {
    if (this.disposed || this.muted) return;
    const ctx = this.ensureCtx();
    if (!this.musicBus) {
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0.72;
      this.musicBus.connect(this.master!);
    }
    if (this.musicTimer !== null) return;
    this.nextNoteTime = ctx.currentTime + 0.08;
    this.musicTimer = window.setInterval(() => this.schedule(), 80);
    this.schedule();
  }

  setMood(mood: MusicMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.step = 0;
    if (this.ctx) this.nextNoteTime = this.ctx.currentTime + 0.06;
    if (this.musicBus && this.ctx) {
      const level = mood === 'crash' ? 0.52 : mood === 'celebrate' ? 0.82 : 0.72;
      this.musicBus.gain.setTargetAtTime(level, this.ctx.currentTime, 0.12);
    }
  }

  private schedule(): void {
    if (!this.ctx || this.disposed) return;
    const tempo = this.mood === 'crash' ? 62 : this.mood === 'celebrate' ? 136 : this.mood === 'tension' ? 112 : 126;
    const duration = 60 / tempo / 2;
    let guard = 0;
    while (this.nextNoteTime < this.ctx.currentTime + 0.24 && guard++ < 12) {
      this.playStep(this.step, this.nextNoteTime, duration);
      this.nextNoteTime += duration;
      this.step++;
    }
  }

  private tone(midi: number, start: number, duration: number, type: OscillatorType, volume: number): void {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency(midi);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env).connect(this.musicBus);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private percussion(kind: 'kick' | 'hat' | 'snare', start: number): void {
    if (!this.ctx || !this.musicBus) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    const isKick = kind === 'kick';
    const duration = kind === 'hat' ? 0.035 : isKick ? 0.12 : 0.09;
    const gain = kind === 'hat' ? 0.008 : isKick ? 0.12 : 0.045;
    osc.type = kind === 'hat' ? 'square' : isKick ? 'sine' : 'triangle';
    const from = kind === 'hat' ? 6200 : isKick ? 130 : 190;
    const to = kind === 'hat' ? 5100 : isKick ? 45 : 95;
    osc.frequency.setValueAtTime(from, start);
    osc.frequency.exponentialRampToValueAtTime(to, start + duration);
    env.gain.setValueAtTime(gain, start);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(env).connect(this.musicBus);
    osc.start(start);
    osc.stop(start + duration);
  }

  private playStep(step: number, time: number, stepDuration: number): void {
    const chord = PROGRESSIONS[this.mood][Math.floor(step / 8) % 4];
    const position = step % 8;
    if (this.mood === 'crash') {
      if (position === 0) {
        this.tone(chord[0] - 24, time, stepDuration * 6, 'sine', 0.065);
        chord.forEach((note, index) => this.tone(note, time + index * 0.04, stepDuration * 6, 'sine', 0.018));
      }
      if (position === 5) this.tone(chord[1], time, stepDuration * 3, 'triangle', 0.018);
      return;
    }
    if (position === 0 || position === 4) this.tone(chord[0] - 24, time, stepDuration * 1.8, 'triangle', 0.075);
    if (this.mood === 'tension') {
      if (position % 2 === 0) this.tone(chord[(position / 2) % 3], time, stepDuration * 1.3, 'triangle', 0.026);
      if (position === 2 || position === 6) this.percussion('hat', time);
      return;
    }
    const isVictory = this.mood === 'celebrate';
    const melody = chord[position % 3] + 12;
    this.tone(melody, time, stepDuration * (isVictory ? 0.95 : 0.75), isVictory ? 'sawtooth' : 'triangle', isVictory ? 0.037 : 0.026);
    if (position === 0 || position === 4 || (isVictory && position === 6)) this.percussion('kick', time);
    if (position === 2 || position === 6) this.percussion('snare', time);
    if (position % 2 === 1 || isVictory) this.percussion('hat', time);
    if (isVictory && (position === 0 || position === 4)) this.tone(chord[2] + 12, time, stepDuration * 2.2, 'square', 0.022);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
    this.musicBus?.disconnect();
    this.musicBus = null;
  }
}
