import { GameEvent, WorldId } from '../engine/types';

type MusicTrack = 'menu' | WorldId | 'boss' | 'victory';

const TRACK_NOTES: Record<MusicTrack, { tempo: number; wave: OscillatorType; notes: number[] }> = {
  menu: {
    tempo: 220,
    wave: 'triangle',
    notes: [261.6, 329.6, 392.0, 523.3, 493.9, 392.0, 329.6, 392.0, 293.7, 349.2, 440.0, 587.3, 523.3, 440.0, 392.0, 329.6],
  },
  angkor: {
    tempo: 205,
    wave: 'triangle',
    notes: [293.7, 349.2, 440.0, 415.3, 349.2, 329.6, 293.7, 220.0, 293.7, 349.2, 440.0, 523.3, 440.0, 392.0, 349.2, 329.6],
  },
  bavaria: {
    tempo: 230,
    wave: 'sawtooth',
    notes: [220.0, 261.6, 329.6, 311.1, 261.6, 246.9, 220.0, 164.8, 220.0, 261.6, 329.6, 392.0, 349.2, 329.6, 293.7, 246.9],
  },
  tibet: {
    tempo: 245,
    wave: 'sine',
    notes: [392.0, 493.9, 587.3, 659.3, 587.3, 493.9, 440.0, 392.0, 329.6, 392.0, 493.9, 587.3, 523.3, 493.9, 440.0, 392.0],
  },
  boss: {
    tempo: 145,
    wave: 'square',
    notes: [146.8, 146.8, 220.0, 196.0, 174.6, 164.8, 146.8, 130.8, 146.8, 174.6, 220.0, 261.6, 233.1, 220.0, 196.0, 164.8],
  },
  victory: {
    tempo: 180,
    wave: 'triangle',
    notes: [523.3, 659.3, 784.0, 1046.5, 784.0, 880.0, 987.8, 1046.5],
  },
};

/**
 * Zero-dependency Web Audio API 16-bit chiptune / FM synthesizer.
 */
export class RetroAudio {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private currentTrack: MusicTrack | null = null;
  private noteIndex = 0;
  muted = false;
  musicVolume = 0.22;
  sfxVolume = 0.45;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined' || (!window.AudioContext && !(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)) {
      return null;
    }
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    } else if (this.currentTrack) {
      const t = this.currentTrack;
      this.currentTrack = null;
      this.playMusic(t);
    }
  }

  playMusic(track: MusicTrack): void {
    if (this.currentTrack === track && this.musicTimer !== null) return;
    this.stopMusic();
    this.currentTrack = track;
    this.noteIndex = 0;
    if (this.muted) return;

    const spec = TRACK_NOTES[track];
    const tick = () => {
      const ac = this.ensureContext();
      if (!ac || this.muted) return;
      const freq = spec.notes[this.noteIndex % spec.notes.length];
      this.noteIndex++;

      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = spec.wave;
      osc.frequency.setValueAtTime(freq, now);

      const vol = this.musicVolume * (spec.wave === 'square' || spec.wave === 'sawtooth' ? 0.25 : 0.45);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + spec.tempo / 1000 * 0.92);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + spec.tempo / 1000);
    };

    tick();
    this.musicTimer = window.setInterval(tick, spec.tempo);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  playEvent(ev: GameEvent): void {
    const ac = this.ensureContext();
    if (!ac) return;

    switch (ev.type) {
      case 'step':
        this.tone(ac, 140, 95, 0.04, 'triangle', 0.14);
        break;
      case 'vine_cut':
        this.tone(ac, 420, 180, 0.07, 'sawtooth', 0.16);
        break;
      case 'diamond':
        this.arpeggio(ac, [660, 880, 1174], 0.055, 'triangle', 0.35);
        break;
      case 'red_diamond':
      case 'chest':
        this.arpeggio(ac, [587, 740, 880, 1175, 1480], 0.065, 'triangle', 0.42);
        break;
      case 'heart':
        this.arpeggio(ac, [523, 659, 784], 0.07, 'sine', 0.35);
        break;
      case 'push':
        this.tone(ac, 110, 75, 0.09, 'square', 0.18);
        break;
      case 'boulder_land':
        this.tone(ac, 95, 42, 0.13, 'sawtooth', 0.32);
        break;
      case 'ice_slide':
        this.tone(ac, 780, 1180, 0.11, 'sine', 0.2);
        break;
      case 'splash':
        this.tone(ac, 320, 110, 0.18, 'sawtooth', 0.25);
        break;
      case 'switch':
      case 'gate':
        this.arpeggio(ac, [330, 440], 0.06, 'square', 0.22);
        break;
      case 'hammer':
        this.tone(ac, 260, 65, 0.14, 'square', 0.36);
        break;
      case 'hook':
        this.tone(ac, 520, 920, 0.1, 'triangle', 0.28);
        break;
      case 'compass':
        this.arpeggio(ac, [880, 1174, 1318], 0.07, 'sine', 0.3);
        break;
      case 'tool_pickup':
        this.arpeggio(ac, [440, 554, 659, 880, 1108], 0.08, 'triangle', 0.45);
        break;
      case 'checkpoint':
        this.arpeggio(ac, [523, 659, 784, 1046], 0.07, 'sine', 0.38);
        break;
      case 'secret_reveal':
        this.arpeggio(ac, [494, 587, 740, 988, 1175], 0.07, 'triangle', 0.45);
        break;
      case 'shoot':
        this.tone(ac, 580, 220, 0.08, 'sawtooth', 0.16);
        break;
      case 'crush':
        this.tone(ac, 180, 48, 0.18, 'square', 0.36);
        break;
      case 'hurt':
        this.tone(ac, 240, 90, 0.18, 'sawtooth', 0.4);
        break;
      case 'die':
        this.arpeggio(ac, [392, 349, 294, 220, 146], 0.1, 'sawtooth', 0.38);
        break;
      case 'boss_hit':
        this.arpeggio(ac, [200, 140, 320], 0.07, 'square', 0.42);
        break;
      case 'boss_defeat':
        this.arpeggio(ac, [262, 330, 392, 523, 659, 784, 1046], 0.09, 'triangle', 0.5);
        break;
      case 'stage_clear':
      case 'secret_clear':
        this.arpeggio(ac, [523, 659, 784, 1046, 1318], 0.08, 'triangle', 0.45);
        break;
    }
  }

  private tone(
    ac: AudioContext,
    startFreq: number,
    endFreq: number,
    dur: number,
    wave: OscillatorType,
    volScale: number
  ): void {
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);

    const vol = this.sfxVolume * volScale;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private arpeggio(
    ac: AudioContext,
    freqs: number[],
    step: number,
    wave: OscillatorType,
    volScale: number
  ): void {
    const base = ac.currentTime;
    freqs.forEach((f, idx) => {
      const start = base + idx * step;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(f, start);
      const vol = this.sfxVolume * volScale;
      gain.gain.setValueAtTime(vol, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + step * 1.4);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(start);
      osc.stop(start + step * 1.5);
    });
  }
}
