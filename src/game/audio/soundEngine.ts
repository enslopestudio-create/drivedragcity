import { ExhaustType, GameSettings } from '../types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineRunning = false;

  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;

  private settings: GameSettings = {
    masterVolume: 0.7,
    engineVolume: 0.55,
    sfxVolume: 0.75,
    muted: false,
    autoWeather: true,
    manualWeather: 'CERAH',
    particleDensity: 'HIGH',
    graphicsQuality: 'HD',
    showTouchControls: true,
  };

  public init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.engineGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.engineGain.connect(this.masterGain);
    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this.applySettings(this.settings);
    this.setupEngineNodes();
    this.setupRainAmbience();
  }

  public applySettings(next: GameSettings) {
    this.settings = { ...next };
    if (!this.ctx || !this.masterGain || !this.engineGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const master = next.muted ? 0 : next.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.05);
    this.engineGain.gain.setTargetAtTime(next.engineVolume * 0.28, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(next.sfxVolume * 0.65, now, 0.05);
  }

  private setupEngineNodes() {
    if (!this.ctx || !this.engineGain || this.engineRunning) return;
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineFilter = this.ctx.createBiquadFilter();

    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2.type = 'triangle';
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 240;

    const subGain = this.ctx.createGain();
    subGain.gain.value = 0;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);

    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineRunning = true;
    this.engineGain.gain.value = 0;
  }

  private setupRainAmbience() {
    if (!this.ctx || !this.sfxGain) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.08;
    }
    this.rainSource = this.ctx.createBufferSource();
    this.rainSource.buffer = buffer;
    this.rainSource.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.6;

    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;

    this.rainSource.connect(filter);
    filter.connect(this.rainGain);
    this.rainGain.connect(this.sfxGain);
    this.rainSource.start();
  }

  public updateEngine(
    active: boolean,
    speedRatio: number,
    exhaustType: ExhaustType,
    boosting: boolean,
    isRaining: boolean
  ) {
    if (!this.ctx || !this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter) return;
    const now = this.ctx.currentTime;

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(isRaining && !this.settings.muted ? 0.35 : 0, now, 0.4);
    }

    if (!active || this.settings.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    let baseFreq = 52;
    let maxFreq = 165;
    let filterMax = 580;

    switch (exhaustType) {
      case 'matic':
        this.engineOsc1.type = 'triangle';
        this.engineOsc2.type = 'sine';
        baseFreq = 58;
        maxFreq = 148;
        filterMax = 450;
        break;
      case '2tak':
        this.engineOsc1.type = 'sawtooth';
        this.engineOsc2.type = 'square';
        baseFreq = 72;
        maxFreq = 260;
        filterMax = 1150;
        break;
      case '4tak':
        this.engineOsc1.type = 'sawtooth';
        this.engineOsc2.type = 'triangle';
        baseFreq = 54;
        maxFreq = 215;
        filterMax = 880;
        break;
      case 'trail':
        this.engineOsc1.type = 'square';
        this.engineOsc2.type = 'triangle';
        baseFreq = 44;
        maxFreq = 155;
        filterMax = 620;
        break;
      case 'hyper':
        this.engineOsc1.type = 'sawtooth';
        this.engineOsc2.type = 'sawtooth';
        baseFreq = 80;
        maxFreq = 320;
        filterMax = 1600;
        break;
    }

    const clamped = Math.max(0, Math.min(1.2, speedRatio));
    const freq = baseFreq + (maxFreq - baseFreq) * clamped + (boosting ? 45 : 0);
    this.engineOsc1.frequency.setTargetAtTime(freq, now, 0.04);
    this.engineOsc2.frequency.setTargetAtTime(freq * 1.5, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(220 + filterMax * clamped + (boosting ? 500 : 0), now, 0.05);

    const vol = this.settings.engineVolume * (0.14 + clamped * 0.14 + (boosting ? 0.08 : 0));
    this.engineGain.gain.setTargetAtTime(vol, now, 0.06);
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', vol = 0.25, slideTo?: number) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playHorn() {
    this.init();
    this.tone(420, 0.14, 'sawtooth', 0.22);
    setTimeout(() => this.tone(525, 0.22, 'sawtooth', 0.24), 40);
  }

  public playPunch(isHit = false) {
    this.init();
    if (isHit) {
      this.tone(165, 0.11, 'square', 0.35, 52);
      this.tone(95, 0.14, 'triangle', 0.4, 38);
    } else {
      this.tone(240, 0.08, 'sine', 0.16, 90);
    }
  }

  public playHurt() {
    this.init();
    this.tone(150, 0.18, 'sawtooth', 0.32, 65);
  }

  public playNosPop() {
    this.init();
    this.tone(190, 0.18, 'sawtooth', 0.28, 70);
    setTimeout(() => this.tone(360, 0.22, 'triangle', 0.2, 620), 30);
  }

  public playThunder() {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    this.tone(72, 0.9, 'sawtooth', 0.35, 28);
    setTimeout(() => this.tone(54, 1.1, 'triangle', 0.32, 24), 120);
  }

  public playCountdown(go = false) {
    this.init();
    if (go) {
      this.tone(880, 0.42, 'square', 0.3);
      setTimeout(() => this.tone(1174, 0.45, 'triangle', 0.28), 60);
    } else {
      this.tone(440, 0.18, 'square', 0.24);
    }
  }

  public playCashOrUpgrade() {
    this.init();
    this.tone(740, 0.1, 'triangle', 0.24);
    setTimeout(() => this.tone(987, 0.14, 'triangle', 0.26), 75);
    setTimeout(() => this.tone(1318, 0.2, 'sine', 0.25), 150);
  }

  public playQuestComplete() {
    this.init();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, 0.26, 'triangle', 0.26), idx * 95);
    });
  }

  public playGrandEndingFanfare() {
    this.init();
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.5, 1567.98];
    fanfare.forEach((n, idx) => {
      setTimeout(() => {
        this.tone(n, 0.42, 'triangle', 0.28);
        this.tone(n * 0.5, 0.42, 'sine', 0.2);
      }, idx * 165);
    });
  }

  public playUiClick() {
    this.init();
    this.tone(620, 0.05, 'sine', 0.12, 420);
  }
}

export const soundEngine = new SoundEngine();
