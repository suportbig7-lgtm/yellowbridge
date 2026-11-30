import { computeSpatialStageVolume } from '../game/musicCatalog';
import type { StageGrooveStyle, StageTrackDef } from '../game/types';

export type AudioPlaybackMode = 'stage' | 'radio';

/**
 * Unified music engine for Palco Young Fine (spatial) and Rádio Luanda (portable phone).
 * - Strictly single-track active lock (zero overlap between stage and radio).
 * - Supports authorized audio files (`authorizedAudioUrl`) OR a built-in procedural
 *   Hip-Hop / Afro-Rap / Kizomba / Kuduro / Semba instrumental preview tailored for Young Fine.
 * - Stage mode attenuates smoothly with distance; Radio mode plays cleanly anywhere in Angola.
 */
export class StageAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private schedulerTimer: number | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;

  private activeTrack: StageTrackDef | null = null;
  private playbackMode: AudioPlaybackMode = 'stage';
  private playing = false;
  private muted = false;
  private masterVolume = 0.72;
  private radioVolume = 0.68;
  private currentDistance = 999;
  private inStageRegion = false;
  private stepIdx = 0;

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getPlaybackMode(): AudioPlaybackMode {
    return this.playbackMode;
  }

  public getActiveTrack(): StageTrackDef | null {
    return this.activeTrack;
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public getRadioVolume(): number {
    return this.radioVolume;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    this.updateGain();
  }

  public setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.updateGain();
  }

  public setRadioVolume(vol: number) {
    this.radioVolume = Math.max(0, Math.min(1, vol));
    this.updateGain();
  }

  public setSpatialState(distanceMeters: number, inStageRegion: boolean) {
    this.currentDistance = distanceMeters;
    this.inStageRegion = inStageRegion;
    if (this.playbackMode === 'stage') {
      this.updateGain();
      if (!inStageRegion && this.playing && distanceMeters > 45) {
        this.stop();
      }
    }
  }

  private updateGain() {
    if (!this.ctx || !this.masterGain) return;
    let target = 0;
    if (this.playing && !this.muted) {
      if (this.playbackMode === 'radio') {
        target = this.radioVolume;
      } else if (this.inStageRegion) {
        target = computeSpatialStageVolume(this.currentDistance, this.masterVolume);
      }
    }
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.14);
  }

  public playTrack(track: StageTrackDef) {
    this.startWithMode(track, 'stage');
  }

  public playRadioTrack(track: StageTrackDef) {
    this.startWithMode(track, 'radio');
  }

  private startWithMode(track: StageTrackDef, mode: AudioPlaybackMode) {
    // Anti-overlap lock: always clear previous track before starting the new one
    this.stopInternal();

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.playbackMode = mode;
    this.activeTrack = track;
    this.playing = true;
    this.stepIdx = 0;
    this.updateGain();

    const style: StageGrooveStyle = track.grooveStyle ?? 'boom_bap';

    if (track.sourceMode === 'authorized_audio') {
      if (track.authorizedAudioUrl) {
        const audio = new Audio(track.authorizedAudioUrl);
        audio.loop = true;
        audio.crossOrigin = 'anonymous';
        this.mediaSource = ctx.createMediaElementSource(audio);
        this.mediaSource.connect(this.masterGain);
        this.audioEl = audio;
        audio.play().catch(() => {
          this.startProceduralGroove(track.bpm, style);
        });
      }
      // Real @YOUNGFINE YouTube stream drives audio cleanly without procedural synth overlap
      return;
    }

    this.startProceduralGroove(track.bpm, style);
  }

  public triggerFallbackSynth() {
    if (!this.playing || !this.activeTrack || this.schedulerTimer !== null) return;
    const style: StageGrooveStyle = this.activeTrack.grooveStyle ?? 'boom_bap';
    this.startProceduralGroove(this.activeTrack.bpm, style);
  }

  public stop() {
    this.stopInternal();
  }

  private stopInternal() {
    this.playing = false;
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }
    if (this.mediaSource) {
      try {
        this.mediaSource.disconnect();
      } catch {
        // ignore
      }
      this.mediaSource = null;
    }
    this.updateGain();
  }

  private startProceduralGroove(bpm: number, style: StageGrooveStyle) {
    const stepMs = Math.max(105, Math.round((60 / bpm / 4) * 1000));
    this.schedulerTimer = window.setInterval(() => {
      if (!this.playing || this.muted || !this.ctx || !this.masterGain) {
        return;
      }
      if (this.playbackMode === 'stage' && !this.inStageRegion) {
        return;
      }
      if (this.ctx.state !== 'running') return;
      const step = this.stepIdx % 16;
      this.stepIdx += 1;

      const now = this.ctx.currentTime;

      if (style === 'kizomba') {
        // Syncopated Kizomba / Zouk pulse + Young Fine sub
        if (step === 0 || step === 6 || step === 10 || step === 12) this.triggerKick(now);
        if (step === 4 || step === 14) this.triggerSnare(now);
        if (step === 2 || step === 8 || step === 11) this.triggerHat(now, 0.055);
        if (step === 0 || step === 6 || step === 10) {
          const roots = [98.0, 87.31, 73.42, 82.41];
          const barIdx = Math.floor(this.stepIdx / 16) % roots.length;
          this.triggerBass(now, roots[barIdx] * 0.55);
          if (step === 0) this.triggerPadChord(now, roots[barIdx] * 2);
        }
      } else if (style === 'kuduro') {
        // Driving 4-on-the-floor Kuduro + sharp percussion
        if (step === 0 || step === 4 || step === 8 || step === 12) this.triggerKick(now);
        if (step === 3 || step === 6 || step === 10 || step === 14) this.triggerSnare(now);
        if (step % 2 === 1) this.triggerHat(now, 0.07);
        if (step === 0 || step === 8) {
          const roots = [110.0, 123.47, 130.81, 110.0];
          const barIdx = Math.floor(this.stepIdx / 16) % roots.length;
          this.triggerBass(now, roots[barIdx] * 0.5);
          if (step === 0) this.triggerPadChord(now, roots[barIdx] * 2);
        }
      } else if (style === 'semba') {
        // Warm acoustic-style Semba / Cypher groove
        if (step === 0 || step === 5 || step === 8 || step === 13) this.triggerKick(now);
        if (step === 4 || step === 12) this.triggerSnare(now);
        if (step % 2 === 0) this.triggerHat(now, step % 4 === 2 ? 0.065 : 0.04);
        if (step === 0 || step === 8) {
          const roots = [130.81, 110.0, 98.0, 116.54];
          const barIdx = Math.floor(this.stepIdx / 16) % roots.length;
          this.triggerBass(now, roots[barIdx] * 0.5);
          if (step === 0) this.triggerPadChord(now, roots[barIdx] * 2);
        }
      } else if (style === 'trap_nocturno') {
        // Late-night CAOP Afro-Trap cadence
        if (step === 0 || step === 7 || step === 10) this.triggerKick(now);
        if (step === 4 || step === 12) this.triggerSnare(now);
        if (step % 2 === 0 || step === 15) this.triggerHat(now, step === 15 ? 0.08 : 0.045);
        if (step === 0 || step === 7) {
          const roots = [82.41, 73.42, 65.41, 73.42];
          const barIdx = Math.floor(this.stepIdx / 16) % roots.length;
          this.triggerBass(now, roots[barIdx] * 0.6);
          if (step === 0) this.triggerPadChord(now, roots[barIdx] * 2);
        }
      } else {
        // Boom-bap / Afro-Rap Kick on steps 0, 3, 6, 10
        if (step === 0 || step === 3 || step === 6 || step === 10) {
          this.triggerKick(now);
        }
        // Crisp Snare/Clap on steps 4 and 12
        if (step === 4 || step === 12) {
          this.triggerSnare(now);
        }
        // Closed Hi-hat on even 16ths
        if (step % 2 === 0) {
          this.triggerHat(now, step % 4 === 2 ? 0.08 : 0.045);
        }
        // Sub-808 & minor chord stab progression
        if (step === 0 || step === 8) {
          const chordRoots = [110.0, 98.0, 87.31, 98.0]; // A2 - G2 - F2 - G2
          const barIdx = Math.floor(this.stepIdx / 16) % chordRoots.length;
          this.triggerBass(now, chordRoots[barIdx] * 0.5);
          if (step === 0) {
            this.triggerPadChord(now, chordRoots[barIdx] * 2);
          }
        }
      }
    }, stepMs);
  }

  private triggerKick(now: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  private triggerSnare(now: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.1);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private triggerHat(now: number, level: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(6400, now);
    g.gain.setValueAtTime(level, now);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 0.035);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  private triggerBass(now: number, freq: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.45);
  }

  private triggerPadChord(now: number, rootFreq: number) {
    if (!this.ctx || !this.masterGain) return;
    const intervals = [1, 1.1892, 1.4983]; // minor triad
    for (const ratio of intervals) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(rootFreq * ratio, now);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(950, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.58);
    }
  }

  public dispose() {
    this.stopInternal();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
