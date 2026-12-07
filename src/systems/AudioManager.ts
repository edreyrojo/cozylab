import type { Material } from '../types/level';
import { SaveManager } from './SaveManager';

/** Efectos retro generados con Web Audio API (osciladores y ruido filtrado). */
export class AudioManager {
  private ctx?: AudioContext;
  private master?: GainNode;
  private noiseBuf?: AudioBuffer;
  private ambient?: { gain: GainNode; nodes: AudioNode[] };
  private _muted = SaveManager.muted;

  /** Llamar dentro de un gesto del usuario (los navegadores móviles lo exigen). */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this._muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  get muted(): boolean { return this._muted; }
  set muted(v: boolean) {
    this._muted = v;
    SaveManager.muted = v;
    if (this.master) this.master.gain.value = v ? 0 : 0.5;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.25, slideTo?: number, delay = 0): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  private noise(dur: number, filter: BiquadFilterType, freq: number, vol = 0.3, sweepTo?: number, delay = 0): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }

  carton(): void { this.noise(0.1, 'bandpass', 900, 0.4, 350); }
  vidrio(): void { this.tone(2600, 0.28, 'sine', 0.16); this.tone(3900, 0.2, 'sine', 0.09, undefined, 0.012); }
  plastico(): void { this.tone(320, 0.09, 'sine', 0.3, 120); }
  papel(): void { this.noise(0.08, 'highpass', 2500, 0.2); }
  metal(): void { this.tone(1200, 0.14, 'triangle', 0.2, 800); }
  cajon(): void { this.noise(0.22, 'lowpass', 500, 0.4, 150); this.tone(90, 0.2, 'sine', 0.15, 60); }
  error(): void { this.tone(190, 0.16, 'sine', 0.14, 140); }
  place(m: Material): void { this[m](); }

  /** Maullido corto de Kika. */
  meow(): void {
    this.tone(520, 0.16, 'triangle', 0.16, 760);
    this.tone(780, 0.14, 'sine', 0.08, 600, 0.05);
    this.noise(0.05, 'bandpass', 1200, 0.04, 900);
  }

  /** Lápiz sobre papel para los dibujos de E. */
  pencil(): void {
    this.noise(0.12, 'highpass', 3200, 0.16, 5200);
    this.noise(0.06, 'highpass', 4200, 0.09, 6000, 0.07);
  }

  /** Ronroneo muy suave. */
  purr(): void {
    this.tone(88, 0.45, 'sine', 0.07, 82);
    this.tone(176, 0.4, 'triangle', 0.035, 168, 0.02);
  }

  /** Ambiente cálido de laboratorio, solo en el menú. */
  startAmbient(): void {
    if (!this.ctx || !this.master || this.ambient) return;
    const g = this.ctx.createGain();
    g.gain.value = 0.018;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const o1 = this.ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 110;
    const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 110.4;
    const o3 = this.ctx.createOscillator(); o3.type = 'sine'; o3.frequency.value = 164.8;
    const lfo = this.ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.1;
    const lfoGain = this.ctx.createGain(); lfoGain.gain.value = 0.004;
    lfo.connect(lfoGain); lfoGain.connect(g.gain);
    o1.connect(filter); o2.connect(filter); o3.connect(filter); filter.connect(g); g.connect(this.master);
    o1.start(); o2.start(); o3.start(); lfo.start();
    this.ambient = { gain: g, nodes: [o1, o2, o3, lfo, filter, lfoGain] };
  }

  stopAmbient(): void {
    if (!this.ambient) return;
    this.ambient.nodes.forEach(n => {
      try { (n as OscillatorNode).stop?.(); } catch { /* no es un oscilador */ }
      n.disconnect();
    });
    this.ambient.gain.disconnect();
    this.ambient = undefined;
  }

  victoria(): void { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.38, 'triangle', 0.22, undefined, i * 0.14)); }
}

export const audio = new AudioManager();
