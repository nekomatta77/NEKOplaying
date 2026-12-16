let audioCtx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let muted = false;

let lastShotAt = 0;
let lastHitAt = 0;
let lastCoinAt = 0;

function ensureAudio(): { ctx: AudioContext; out: GainNode } | null {
  if (muted || typeof window === 'undefined') return null;

  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;

    audioCtx = new Ctor();

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.ratio.value = 4.5;

    masterBus = audioCtx.createGain();
    masterBus.gain.value = 0.8;
    masterBus.connect(compressor);
    compressor.connect(audioCtx.destination);
  }

  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }

  if (!masterBus) return null;
  return { ctx: audioCtx, out: masterBus };
}

export function setDormMuted(next: boolean): void {
  muted = next;
}

export function isDormMuted(): boolean {
  return muted;
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  delay = 0,
  endFreq?: number
): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (typeof endFreq === 'number') {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(28, endFreq),
      now + duration
    );
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(out);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playDormLockBedSound(): void {
  tone(180, 0.1, 'triangle', 0.22, 0, 95);
  tone(440, 0.11, 'sine', 0.14, 0.05, 587);
  tone(659.25, 0.18, 'sine', 0.15, 0.11, 880);
}

export function playDormBuildSound(): void {
  tone(392, 0.08, 'triangle', 0.15, 0, 523);
  tone(587.33, 0.14, 'sine', 0.15, 0.05, 784);
}

export function playDormCoinSound(): void {
  const now = performance.now();
  if (now - lastCoinAt < 180) return;
  lastCoinAt = now;

  tone(880, 0.06, 'sine', 0.06, 0, 1175);
}

export function playDormRepairSound(): void {
  tone(440, 0.08, 'sine', 0.13, 0, 660);
  tone(660, 0.15, 'triangle', 0.14, 0.07, 880);
}

export function playDormShotSound(level = 1): void {
  const now = performance.now();
  if (now - lastShotAt < 90) return;
  lastShotAt = now;

  if (level >= 7) {
    tone(780, 0.08, 'sine', 0.07, 0, 260);
  } else if (level >= 4) {
    tone(620, 0.07, 'triangle', 0.07, 0, 220);
  } else {
    tone(480, 0.06, 'triangle', 0.07, 0, 180);
  }
}

export function playDormDoorHitSound(): void {
  const now = performance.now();
  if (now - lastHitAt < 190) return;
  lastHitAt = now;

  tone(135, 0.13, 'sine', 0.24, 0, 44);
  tone(220, 0.06, 'triangle', 0.1, 0, 88);
}

export function playDormEmpSound(): void {
  tone(640, 0.32, 'sawtooth', 0.09, 0, 75);
  tone(320, 0.4, 'sine', 0.16, 0.04, 52);
}

export function playDormRoarSound(): void {
  tone(195, 0.34, 'sawtooth', 0.09, 0, 68);
  tone(130, 0.42, 'triangle', 0.18, 0.03, 48);
}

export function playDormEliminatedSound(): void {
  tone(310, 0.22, 'sawtooth', 0.09, 0, 140);
  tone(180, 0.34, 'triangle', 0.15, 0.12, 65);
}

export function playDormWinSound(): void {
  const notes = [392, 523.25, 659.25, 783.99];
  notes.forEach((f, idx) => {
    tone(f, 0.32, 'triangle', 0.15, idx * 0.08);
  });
}

export function playDormLoseSound(): void {
  tone(330, 0.22, 'triangle', 0.15, 0, 260);
  tone(246, 0.34, 'triangle', 0.16, 0.14, 165);
}