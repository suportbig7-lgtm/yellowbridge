// 100% procedural Web Audio API sound & subtle Angolan marimba groove (zero external MP3 dependencies)
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private grooveTimer: number | null = null;
  private stepIdx = 0;

  // Pentatonic warm marimba/semba-inspired notes (Hz)
  private readonly pattern = [261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 293.66, 392.0];

  public unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (mute) {
      this.stopAmbient();
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public startAmbient() {
    if (this.muted || this.grooveTimer !== null) return;
    this.unlock();
    this.grooveTimer = window.setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const freq = this.pattern[this.stepIdx % this.pattern.length];
      this.stepIdx++;
      this.playMarimbaNote(freq, 0.032, 0.28);
    }, 480);
  }

  public stopAmbient() {
    if (this.grooveTimer !== null) {
      clearInterval(this.grooveTimer);
      this.grooveTimer = null;
    }
  }

  private playMarimbaNote(freq: number, volume: number, duration: number) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCoinChime() {
    if (this.muted) return;
    this.unlock();
    this.playMarimbaNote(587.33, 0.07, 0.16);
    setTimeout(() => this.playMarimbaNote(880.0, 0.07, 0.24), 75);
  }

  public playInteract() {
    if (this.muted) return;
    this.unlock();
    this.playMarimbaNote(440, 0.055, 0.14);
  }

  public playFootstep() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const pitch = 95 + Math.random() * 18;
    this.playMarimbaNote(pitch, 0.02, 0.06);
  }

  public dispose() {
    this.stopAmbient();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
