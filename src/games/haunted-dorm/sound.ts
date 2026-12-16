let audioCtx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let muted = false;

let lastShotAt = 0;
let lastHitAt = 0;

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
    compressor.ratio.value = 4;

    masterBus = audioCtx.createGain();
    masterBus.gain.value = 0.78;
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
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(out);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playDormBuildSound(): void {
  tone(392, 0.09, 'triangle', 0.16, 0, 523);
  tone(587.33, 0.14, 'sine', 0.15, 0.055, 784);
}

export function playDormRepairSound(): void {
  tone(440, 0.08, 'sine', 0.13, 0, 660);
  tone(660, 0.15, 'triangle', 0.14, 0.07, 880);
}

export function playDormShotSound(isCryo = false): void {
  const now = performance.now();
  if (now - lastShotAt < 95) return;
  lastShotAt = now;

  if (isCryo) {
    tone(920, 0.09, 'sine', 0.06, 0, 520);
  } else {
    tone(520, 0.06, 'triangle', 0.07, 0, 210);
  }
}

export function playDormDoorHitSound(): void {
  const now = performance.now();
  if (now - lastHitAt < 200) return;
  lastHitAt = now;

  tone(135, 0.12, 'sine', 0.24, 0, 46);
  tone(220, 0.06, 'triangle', 0.1, 0, 90);
}

export function playDormRoarSound(): void {
  tone(190, 0.32, 'sawtooth', 0.09, 0, 72);
  tone(135, 0.38, 'triangle', 0.18, 0.03, 52);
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