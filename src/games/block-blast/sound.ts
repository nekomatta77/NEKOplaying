const MUTE_STORAGE_KEY = 'neko_block_blast_muted';

type AudioContextCtor = typeof AudioContext;

let audioCtx: AudioContext | null = null;
let mutedCache: boolean | null = null;

// Нарастающая пентатоническая гамма для комбо (C5 -> A6)
const PENTATONIC_SCALE = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
  1174.66, // D6
  1318.51, // E6
  1567.98, // G6
  1760.0, // A6
] as const;

export function isBlockBlastMuted(): boolean {
  if (mutedCache !== null) return mutedCache;
  if (typeof window === 'undefined') return false;
  try {
    mutedCache = window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    mutedCache = false;
  }
  return mutedCache;
}

export function setBlockBlastMuted(muted: boolean): void {
  mutedCache = muted;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Безопасно для приватных режимов
  }
}

export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator === 'undefined') return;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Не все браузеры разрешают вибрацию
  }
}

function getAudioContext(): AudioContext | null {
  if (isBlockBlastMuted() || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const win = window as Window & { webkitAudioContext?: AudioContextCtor };
    const Ctor = window.AudioContext || win.webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'triangle',
  volume = 0.09,
  delaySec = 0,
  slideToFreq?: number
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const start = ctx.currentTime + delaySec;
  const end = start + durationSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideToFreq) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, slideToFreq),
      end
    );
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(end + 0.02);
}

export function playBlockPickupSound(): void {
  playTone(340, 0.06, 'sine', 0.05, 0, 440);
}

export function playBlockPlaceSound(): void {
  playTone(195, 0.075, 'triangle', 0.08, 0, 125);
  triggerHaptic(10);
}

export function playBlockInvalidSound(): void {
  playTone(150, 0.09, 'sawtooth', 0.05, 0, 110);
}

/**
 * Нарастающая пентатоническая нота по уровню комбо + сочный аккорд на мульти-очистке (2/3/4+ линии).
 */
export function playBlockClearSound(linesCleared: number, combo: number): void {
  const idx = Math.max(0, Math.min(PENTATONIC_SCALE.length - 1, combo - 1));
  const root = PENTATONIC_SCALE[idx];

  playTone(root, 0.22, 'triangle', 0.11, 0, root * 1.03);

  if (linesCleared >= 2) {
    playTone(root * 1.25, 0.26, 'sine', 0.08, 0.035);
  }
  if (linesCleared >= 3) {
    playTone(root * 1.5, 0.3, 'triangle', 0.085, 0.07);
    triggerHaptic([18, 25, 28]);
  } else {
    triggerHaptic(16);
  }
  if (linesCleared >= 4) {
    playTone(root * 2, 0.36, 'sine', 0.09, 0.1);
  }
}

export function playAllClearSound(): void {
  const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  chord.forEach((f, idx) => {
    playTone(f, 0.38, 'triangle', 0.095, idx * 0.055);
  });
  triggerHaptic([25, 35, 35, 35, 55]);
}

export function playAttackSentSound(): void {
  playTone(320, 0.12, 'sawtooth', 0.06, 0, 620);
  playTone(480, 0.15, 'triangle', 0.07, 0.06, 860);
}

export function playAttackIncomingSound(): void {
  playTone(260, 0.14, 'square', 0.045, 0, 180);
  playTone(220, 0.18, 'square', 0.045, 0.12, 150);
  triggerHaptic([35, 40, 35]);
}

export function playAttackBlockedSound(): void {
  playTone(587.33, 0.14, 'triangle', 0.09, 0, 880);
  playTone(880, 0.22, 'sine', 0.09, 0.07);
  triggerHaptic(22);
}

export function playStoneLandedSound(): void {
  playTone(135, 0.18, 'square', 0.07, 0, 72);
  triggerHaptic([40, 20, 40]);
}

export function playQuestCompleteSound(): void {
  playTone(659.25, 0.14, 'triangle', 0.09, 0);
  playTone(783.99, 0.14, 'triangle', 0.09, 0.06);
  playTone(1046.5, 0.26, 'sine', 0.1, 0.12);
  triggerHaptic([18, 20, 28]);
}

export function playVictorySound(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((f, idx) => {
    playTone(f, 0.34, 'triangle', 0.1, idx * 0.08);
  });
}

export function playGameOverSound(): void {
  playTone(320, 0.22, 'sawtooth', 0.06, 0, 220);
  playTone(220, 0.32, 'sawtooth', 0.06, 0.18, 140);
}