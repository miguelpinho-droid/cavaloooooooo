/**
 * Fully synthesized sound: engine hum, tire screech, crashes and UI beeps.
 * No external audio assets required.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOsc: OscillatorNode[] = [];
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  muted = false;
  private rainSrc: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;

  private ensure(): void {
    if (this.ctx) return;
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);

    const len = Math.floor(this.ctx.sampleRate * 1.6);
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    // Looping tire-screech noise bed.
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 950;
    bp.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start();
    this.screechGain = g;
    this.screechFilter = bp;
  }

  /** Must be called from a user gesture. */
  unlock(): void {
    this.ensure();
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.02);
    }
  }

  suspend(): void {
    if (this.ctx && this.ctx.state === "running") void this.ctx.suspend();
  }

  resume(): void {
    this.unlock();
  }

  startEngine(): void {
    this.ensure();
    if (!this.ctx || !this.master || this.engineOsc.length > 0) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 620;
    f.Q.value = 1.1;

    const o1 = this.ctx.createOscillator();
    o1.type = "sawtooth";
    o1.frequency.value = 58;
    const o2 = this.ctx.createOscillator();
    o2.type = "square";
    o2.frequency.value = 29;
    const subGain = this.ctx.createGain();
    subGain.gain.value = 0.45;

    o1.connect(f);
    o2.connect(subGain);
    subGain.connect(f);
    f.connect(g);
    g.connect(this.master);
    o1.start(t);
    o2.start(t);

    this.engineOsc = [o1, o2];
    this.engineGain = g;
    this.engineFilter = f;
  }

  stopEngine(): void {
    for (const o of this.engineOsc) {
      try {
        o.stop();
      } catch {
        /* already stopped */
      }
      try {
        o.disconnect();
      } catch {
        /* noop */
      }
    }
    this.engineOsc = [];
    this.engineGain = null;
    this.engineFilter = null;
    if (this.screechGain && this.ctx) {
      this.screechGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    }
  }

  updateEngine(speedNorm: number, throttle: boolean, driftIntensity: number): void {
    if (!this.ctx || !this.engineGain || this.engineOsc.length === 0) return;
    const t = this.ctx.currentTime;
    const rpm = 56 + speedNorm * 158 + (throttle ? 16 : 0);
    this.engineOsc[0].frequency.setTargetAtTime(rpm, t, 0.06);
    this.engineOsc[1].frequency.setTargetAtTime(rpm * 0.5, t, 0.06);
    this.engineFilter?.frequency.setTargetAtTime(
      480 + speedNorm * 1700 + (throttle ? 320 : 0),
      t,
      0.08,
    );
    this.engineGain.gain.setTargetAtTime(
      0.045 + speedNorm * 0.05 + (throttle ? 0.018 : 0),
      t,
      0.09,
    );
    if (this.screechGain && this.screechFilter) {
      const target = driftIntensity > 0.12 ? Math.min(0.13, driftIntensity * 0.15) : 0;
      this.screechGain.gain.setTargetAtTime(target, t, 0.05);
      this.screechFilter.frequency.setTargetAtTime(680 + driftIntensity * 950, t, 0.08);
    }
  }

  beep(freq = 660, dur = 0.12, type: OscillatorType = "square", vol = 0.14): void {
    this.ensure();
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  countBeep(finalBeep: boolean): void {
    if (finalBeep) {
      this.beep(880, 0.34, "square", 0.16);
      this.beep(1318, 0.22, "sine", 0.1);
    } else {
      this.beep(440, 0.13, "square", 0.12);
    }
  }

  crash(power: number): void {
    this.ensure();
    if (!this.ctx || !this.master || !this.noiseBuffer) return;
    const p = Math.max(0.15, Math.min(1, power));
    const t = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(3200, t);
    lp.frequency.exponentialRampToValueAtTime(280, t + 0.35);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5 * p + 0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + 0.44);

    const o = this.ctx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.3);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.55 * p, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(og);
    og.connect(this.master);
    o.start(t);
    o.stop(t + 0.34);
  }

  setRain(on: boolean): void {
    if (!on) {
      try {
        this.rainSrc?.stop();
      } catch {
        /* noop */
      }
      this.rainGain?.disconnect();
      this.rainSrc = null;
      this.rainGain = null;
      return;
    }
    this.ensure();
    if (!this.ctx || !this.master || !this.noiseBuffer || this.rainSrc) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1400;
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.value = 0.06;
    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    src.start();
    this.rainSrc = src;
    this.rainGain = g;
  }

  uiClick(): void {
    this.beep(720, 0.07, "triangle", 0.11);
  }
}
