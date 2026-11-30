import { getPlatformBridge } from '../platform/bridge.ts';

const MUTE_KEY = 'rigged_sfx_muted_v1';

/**
 * Procedural zero-asset Web Audio API synthesizer.
 * Lazily creates and unlocks AudioContext on the first user gesture
 * for reliable playback on iOS Safari and WKWebView.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private _muted = false;

  constructor() {
    this._muted = getPlatformBridge().getStorage(MUTE_KEY) === '1';
  }

  get muted(): boolean {
    return this._muted;
  }

  setMuted(muted: boolean): void {
    this._muted = muted;
    getPlatformBridge().setStorage(MUTE_KEY, muted ? '1' : '0');
  }

  toggleMute(): boolean {
    this.setMuted(!this._muted);
    if (!this._muted) {
      this.unlock();
      this.playClick();
    }
    return this._muted;
  }

  /**
   * Must be invoked inside a pointerdown / touchstart / keydown gesture.
   */
  unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    // Silent 1-sample ping helps unlock stubborn iOS WKWebView audio sessions.
    try {
      const buf = this.ctx.createBuffer(1, 1, 22050);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.ctx.destination);
      src.start(0);
    } catch {
      // Ignore
    }
  }

  private ensureReady(): AudioContext | null {
    if (this._muted) return null;
    if (!this.ctx) return null;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.4);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    delay = 0,
  ): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  private playNoise(duration: number, filterFreq: number, volume: number, delay = 0): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.015);
  }

  playJump(gravityFlipped = false, pitchMult = 1): void {
    const m = Math.max(0.5, Math.min(2.2, pitchMult));
    if (gravityFlipped) {
      this.playTone('triangle', 460 * m, 240 * m, 0.11, 0.14);
    } else {
      this.playTone('triangle', 220 * m, 520 * m, 0.11, 0.14);
    }
  }

  playLand(): void {
    this.playTone('sine', 120, 58, 0.055, 0.08);
    this.playNoise(0.04, 420, 0.04);
  }

  playDeath(cause?: string): void {
    if (cause === 'anvil') {
      this.playAnvilBonk();
      this.playTone('sawtooth', 180, 55, 0.22, 0.14, 0.03);
      return;
    }
    // Comedic pop + splat
    this.playTone('square', 360, 95, 0.14, 0.15);
    this.playTone('sine', 520, 140, 0.09, 0.12, 0.02);
    this.playNoise(0.14, 900, 0.16, 0.01);
  }

  playGhostShake(): void {
    this.playTone('square', 160, 130, 0.04, 0.07);
    this.playTone('square', 190, 145, 0.04, 0.06, 0.045);
  }

  playGhostVanish(): void {
    this.playTone('sine', 340, 110, 0.12, 0.12);
    this.playNoise(0.09, 1200, 0.09);
  }

  playDoorScurry(): void {
    // Cheeky cartoon tip-toe scurry arpeggio
    const notes = [523, 659, 784, 659, 880, 1046];
    notes.forEach((freq, idx) => {
      this.playTone('triangle', freq, freq * 1.06, 0.055, 0.12, idx * 0.042);
    });
  }

  playAnvilDrop(): void {
    this.playTone('sine', 640, 210, 0.14, 0.09);
  }

  playAnvilBonk(): void {
    // Heavy metallic anvil clang + bass shockwave
    this.playTone('sine', 135, 38, 0.24, 0.28);
    this.playTone('square', 420, 390, 0.09, 0.11);
    this.playTone('triangle', 860, 790, 0.11, 0.08);
    this.playNoise(0.16, 650, 0.2);
  }

  playSpikeGlint(): void {
    this.playTone('sine', 1320, 1980, 0.065, 0.09);
  }

  playSpikePop(): void {
    this.playTone('sawtooth', 260, 880, 0.07, 0.12);
    this.playNoise(0.06, 2600, 0.12);
  }

  playGravityFlip(toInverted: boolean): void {
    if (toInverted) {
      this.playTone('sine', 240, 760, 0.18, 0.14);
      this.playTone('triangle', 360, 980, 0.15, 0.08, 0.02);
    } else {
      this.playTone('sine', 760, 240, 0.18, 0.14);
      this.playTone('triangle', 980, 360, 0.15, 0.08, 0.02);
    }
  }

  playSpringBoing(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.34);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(28, now);
    lfoGain.gain.setValueAtTime(55, now);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.38);
    lfo.stop(now + 0.38);
  }

  playWin(): void {
    // Cheeky arcade victory fanfare
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone('triangle', n, n * 1.01, i === 3 ? 0.28 : 0.095, 0.15, i * 0.075);
      this.playTone('square', n * 0.5, n * 0.5, i === 3 ? 0.24 : 0.08, 0.05, i * 0.075);
    });
  }

  playCheckpoint(): void {
    // Crisp uplifting emerald 2-note flag chime
    this.playTone('triangle', 587.33, 592, 0.1, 0.14, 0);
    this.playTone('triangle', 880, 888, 0.22, 0.16, 0.08);
    this.playTone('sine', 1174.66, 1180, 0.16, 0.08, 0.12);
  }

  playPopWall(): void {
    // Snappy smug Kaizo block pop
    this.playTone('square', 280, 620, 0.065, 0.14);
    this.playTone('triangle', 420, 210, 0.08, 0.11, 0.03);
  }

  playFakeExitTease(): void {
    // Starts like the real victory fanfare before cutting out!
    this.playTone('triangle', 523.25, 526, 0.08, 0.14, 0);
    this.playTone('triangle', 659.25, 663, 0.08, 0.14, 0.065);
  }

  playRecordScratch(): void {
    // Hilarious cartoon vinyl record-scratch betrayal
    this.playTone('sawtooth', 980, 140, 0.16, 0.18, 0);
    this.playTone('sawtooth', 220, 740, 0.09, 0.13, 0.07);
    this.playTone('square', 180, 75, 0.18, 0.14, 0.13);
    this.playNoise(0.16, 1800, 0.18, 0);
  }

  playDartFire(): void {
    this.playTone('sawtooth', 720, 240, 0.09, 0.12);
    this.playNoise(0.08, 3000, 0.13);
  }

  playControlFlip(): void {
    this.playTone('sine', 420, 280, 0.08, 0.13, 0);
    this.playTone('sine', 280, 560, 0.11, 0.13, 0.07);
  }

  playStoneSlide(): void {
    this.playTone('sine', 110, 62, 0.24, 0.16);
    this.playNoise(0.22, 340, 0.16);
  }

  playRingSpawn(): void {
    // Rising crimson lock-on warning siren
    this.playTone('sawtooth', 260, 680, 0.22, 0.13, 0);
    this.playTone('triangle', 520, 880, 0.16, 0.1, 0.08);
  }

  playRingTick(urgency: number): void {
    // Escalating radar/heartbeat pulse as the spike ring closes in
    const u = Math.max(0, Math.min(1, urgency));
    const freq = 300 + u * 520;
    this.playTone('triangle', freq, freq * 0.72, 0.055, 0.07 + u * 0.07);
  }

  playRingPhase(): void {
    // Ethereal cyan shimmer when spikes pass harmlessly through a cloaked player!
    this.playTone('sine', 740, 1480, 0.2, 0.14, 0);
    this.playTone('triangle', 1110, 1760, 0.22, 0.1, 0.04);
  }

  playRingDissolve(): void {
    this.playTone('sine', 540, 180, 0.14, 0.1);
  }

  playTetherLatch(): void {
    // Crisp metallic latch-click + spring tick
    this.playTone('square', 820, 460, 0.045, 0.12, 0);
    this.playTone('triangle', 340, 520, 0.06, 0.1, 0.025);
  }

  playTetherStretch(tension = 0.85): void {
    // Subtle pitch-rising rubber creak pulse
    const t = Math.max(0, Math.min(1, (tension - 0.75) / 0.25));
    const freq = 180 + t * 260;
    this.playTone('sawtooth', freq, freq * 1.12, 0.055, 0.055 + t * 0.04);
  }

  playTetherYoink(): void {
    // Punchy low-to-high rubber-band twang (140Hz -> 480Hz -> 190Hz) + cartoon whoosh
    this.playTone('triangle', 140, 480, 0.11, 0.2, 0);
    this.playTone('triangle', 480, 190, 0.16, 0.16, 0.09);
    this.playNoise(0.14, 1500, 0.14, 0.02);
  }

  playScissorsSnip(): void {
    // Crisp metallic double-click + high 1400Hz ping
    this.playNoise(0.05, 3600, 0.16, 0);
    this.playTone('triangle', 1400, 1620, 0.09, 0.14, 0.015);
    this.playNoise(0.04, 4200, 0.13, 0.055);
  }

  playScissorsDull(): void {
    // Dull metallic clank + sad cartoon bonk
    this.playTone('square', 220, 150, 0.09, 0.14, 0);
    this.playTone('sawtooth', 165, 92, 0.22, 0.16, 0.07);
    this.playNoise(0.07, 900, 0.12, 0);
  }

  playPinballBump(combo = 1): void {
    // Classic arcade pinball solenoid thump (180Hz -> 60Hz) + rising metallic bell chime!
    const bellHz = 880 * Math.pow(1.18, Math.min(5, Math.max(0, combo - 1)));
    this.playTone('sine', 180, 60, 0.06, 0.24, 0);
    this.playTone('triangle', bellHz, bellHz * 1.03, 0.16, 0.18, 0.005);
    this.playTone('sine', bellHz * 2, bellHz * 1.98, 0.14, 0.1, 0.01);
  }

  playSizeGrow(isMega = false): void {
    // Pitch-down heavy inflate boom
    this.playTone('sawtooth', isMega ? 260 : 320, isMega ? 62 : 90, isMega ? 0.28 : 0.2, 0.18, 0);
    this.playTone('sine', 140, 52, 0.22, 0.22, 0.03);
  }

  playSizeShrink(): void {
    // Squeaky cartoon pitch-up shrink whistle
    this.playTone('triangle', 380, 1180, 0.16, 0.16, 0);
    this.playTone('sine', 620, 1520, 0.12, 0.1, 0.03);
  }

  playSizeSike(): void {
    // Record-scratch + evil mega-inflate boom!
    this.playNoise(0.08, 2200, 0.18, 0);
    this.playTone('sawtooth', 540, 70, 0.3, 0.22, 0.05);
    this.playTone('square', 160, 48, 0.24, 0.18, 0.08);
  }

  playDoorTooBig(): void {
    // Comedic buzzer / stuck squeak!
    this.playTone('sawtooth', 165, 130, 0.1, 0.16, 0);
    this.playTone('sawtooth', 145, 110, 0.14, 0.16, 0.09);
  }

  playCrackedFloorBreak(): void {
    // Heavy stone crunch
    this.playNoise(0.16, 650, 0.24, 0);
    this.playTone('triangle', 150, 46, 0.18, 0.22, 0);
  }

  playWindWhoosh(): void {
    // Breezy gust swoosh
    this.playNoise(0.22, 1350, 0.14, 0);
  }

  playJumpEmpty(): void {
    // Dry hollow empty-click + dull buzzer when out of jumps!
    this.playTone('square', 170, 120, 0.08, 0.15, 0);
    this.playTone('sawtooth', 125, 95, 0.11, 0.12, 0.05);
  }

  playJumpTaxSpent(): void {
    // Subtle crisp coin-tick on jump spend
    this.playTone('sine', 740, 520, 0.04, 0.07, 0);
  }

  playJumpTokenCollect(): void {
    // Bright arcade coin-chime!
    this.playTone('triangle', 988, 1318, 0.1, 0.16, 0);
    this.playTone('sine', 1318, 1760, 0.16, 0.14, 0.06);
  }

  playTaxAudit(): void {
    // Record-scratch + evil cash-register cha-ching / alarm!
    this.playNoise(0.08, 2400, 0.18, 0);
    this.playTone('square', 880, 440, 0.12, 0.16, 0.04);
    this.playTone('sawtooth', 260, 96, 0.24, 0.2, 0.1);
  }

  playShadowSpawn(): void {
    // Low eerie reverse-sweep (90Hz -> 320Hz) + dark filtered smoke whoosh!
    this.playTone('sawtooth', 90, 320, 0.18, 0.18, 0);
    this.playNoise(0.2, 620, 0.16, 0.02);
  }

  playShadowBaited(): void {
    // Crisp violet smoke pop + cheeky ding when Mirror Twin is baited into spikes!
    this.playNoise(0.09, 1400, 0.14, 0);
    this.playTone('triangle', 660, 1180, 0.14, 0.15, 0.02);
  }

  playIceReveal(): void {
    // Crisp crystalline frost chime (1200 -> 1800 -> 2400Hz) + ice crackle!
    this.playTone('sine', 1200, 1800, 0.09, 0.14, 0);
    this.playTone('sine', 1800, 2400, 0.12, 0.12, 0.05);
    this.playNoise(0.08, 3200, 0.1, 0);
  }

  playIceSkid(): void {
    // Subtle high-pass skate-scrape on ice
    this.playNoise(0.06, 2900, 0.06, 0);
  }

  playFlashFreeze(): void {
    // Crystalline radial freeze-crack wave!
    this.playNoise(0.16, 3600, 0.16, 0);
    this.playTone('triangle', 1560, 620, 0.16, 0.16, 0);
    this.playTone('sine', 1980, 2640, 0.2, 0.14, 0.05);
  }

  playCurlingShatter(): void {
    // Crunchy crystal ice block shatter!
    this.playNoise(0.18, 2200, 0.2, 0);
    this.playTone('triangle', 920, 260, 0.14, 0.16, 0);
    this.playTone('sine', 1480, 880, 0.1, 0.1, 0.04);
  }

  playDollWarning(): void {
    // Cheerful toy-marimba double pip (660Hz, 880Hz) for "FREEZE SOON!"
    this.playTone('triangle', 660, 660, 0.075, 0.14, 0);
    this.playTone('triangle', 880, 880, 0.09, 0.15, 0.085);
  }

  playDollOpen(): void {
    // Crisp cartoon chime-snap (1046Hz) + gentle toy thump for "DON'T MOVE!!"
    this.playTone('triangle', 1046, 1080, 0.12, 0.17, 0);
    this.playTone('sine', 160, 85, 0.1, 0.14, 0);
  }

  playDollClose(): void {
    // Cheerful soft green-light chime ("GO!")
    this.playTone('sine', 587, 880, 0.11, 0.12, 0);
  }

  playDollFakeBlink(): void {
    // Cheeky brief green chime ("GO?")
    this.playTone('sine', 659, 880, 0.08, 0.11, 0);
  }

  playDollReopen(): void {
    // Playful cartoon record-scratch + cheeky high wink-ding ("SIKE!! PEEKING!!")
    this.playNoise(0.08, 2600, 0.15, 0);
    this.playTone('triangle', 1175, 1568, 0.14, 0.17, 0.04);
  }

  playDollZap(): void {
    // Punchy retro arcade cartoon laser pew (1200Hz -> 260Hz) + bright comic star-ding!
    this.playTone('sawtooth', 1200, 260, 0.18, 0.19, 0);
    this.playTone('triangle', 1568, 2093, 0.14, 0.14, 0.08);
  }

  playDecoySqueak(): void {
    // Adorable rubber-ducky toy squeak (580Hz -> 1120Hz -> 740Hz, 0.09s)
    this.playTone('sine', 580, 1120, 0.045, 0.11, 0);
    this.playTone('sine', 1120, 740, 0.045, 0.09, 0.045);
  }

  playDecoyRearm(): void {
    // Sharp metallic snap-pop when a Devil-Pack decoy spike rearms!
    this.playTone('sawtooth', 420, 980, 0.08, 0.14, 0);
  }

  playHudSnap(): void {
    // Metallic bolt-pop + cartoon boing spring when a HUD pill detaches!
    this.playTone('triangle', 340, 620, 0.06, 0.15, 0);
    this.playTone('triangle', 620, 260, 0.08, 0.14, 0.06);
  }

  playHudBonk(): void {
    // Heavy comedic bass thud + crisp UI-click echo when a HUD pill slams down!
    this.playTone('sine', 150, 48, 0.18, 0.22, 0);
    this.playTone('triangle', 740, 460, 0.04, 0.09, 0.02);
  }

  playClick(): void {
    this.playTone('triangle', 640, 420, 0.032, 0.07);
  }
}

export const soundEngine = new SoundEngine();
