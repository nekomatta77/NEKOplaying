let audioCtx: AudioContext | null = null;
let muted = false;

function getAudioContext(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function setBlockBlastMuted(nextMuted: boolean): void {
  muted = nextMuted;
}

export function isBlockBlastMuted(): boolean {
  return muted;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType,
  gainValue: number,
  delay = 0,
  endFreq?: number
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (typeof endFreq === 'number') {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playPickupSound(): void {
  playTone(420, 0.07, 'sine', 0.1, 0, 620);
}

export function playPlaceSound(): void {
  playTone(190, 0.09, 'triangle', 0.16, 0, 110);
  playTone(520, 0.05, 'sine', 0.06, 0.01, 340);
}

export function playInvalidSound(): void {
  playTone(160, 0.11, 'sawtooth', 0.07, 0, 115);
}

export function playClearSound(linesCount: number, combo: number): void {
  // Пентатоническая шкала, поднимающаяся с ростом комбо — фирменное ощущение Block Blast
  const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
  const baseIdx = Math.min(scale.length - 3, Math.max(0, combo - 1));
  const notes = linesCount >= 2 ? 4 : 3;

  for (let i = 0; i < notes; i += 1) {
    const freq = scale[Math.min(scale.length - 1, baseIdx + i)];
    playTone(freq, 0.22, 'triangle', 0.14, i * 0.045, freq * 1.03);
    playTone(freq * 2, 0.14, 'sine', 0.05, i * 0.045);
  }
}

export function playAllClearSound(): void {
  const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  chord.forEach((freq, idx) => {
    playTone(freq, 0.35, 'triangle', 0.15, idx * 0.055);
  });
}

export function playEliminatedSound(): void {
  playTone(300, 0.22, 'sawtooth', 0.09, 0, 170);
  playTone(210, 0.32, 'triangle', 0.11, 0.14, 95);
}

export function playVictorySound(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(freq, 0.28, 'triangle', 0.13, idx * 0.08);
  });
}