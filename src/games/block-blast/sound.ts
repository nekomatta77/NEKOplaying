const MUTE_STORAGE_KEY = 'neko_block_blast_muted';

type AudioContextCtor = typeof AudioContext;

interface AudioEngine {
  ctx: AudioContext;
  dryBus: GainNode;
  reverbSend: GainNode;
  punchBus: GainNode;
  whiteNoise: AudioBuffer;
  pinkNoise: AudioBuffer;
}

let engine: AudioEngine | null = null;
let mutedCache: boolean | null = null;
let lastHoverTickAt = 0;

/** 14-ступенчатая эйфорическая лидийско-мажорная гамма (C5 -> C7) для нарастающих комбо */
const COMBO_SCALE = [
  523.25, // 1: C5
  587.33, // 2: D5
  659.25, // 3: E5
  783.99, // 4: G5
  880.0, // 5: A5
  987.77, // 6: B5
  1046.5, // 7: C6
  1174.66, // 8: D6
  1318.51, // 9: E6
  1479.98, // 10: F#6
  1567.98, // 11: G6
  1760.0, // 12: A6
  1975.53, // 13: B6
  2093.0, // 14: C7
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

function createWarmSaturationCurve(amount = 2.4): Float32Array<ArrayBuffer> {
  const samples = 512;
  const curve = new Float32Array(samples);
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

function createNoiseBuffer(
  ctx: AudioContext,
  durationSec: number,
  pink: boolean
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      if (!pink) {
        data[i] = white;
      } else {
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    }
  }
  return buffer;
}

/**
 * Процедурный стерео импульс реверберации с ранними отражениями и плавным тёплым хвостом.
 */
function createStereoReverbImpulse(
  ctx: AudioContext,
  durationSec = 1.35,
  decay = 3.1
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const env = Math.pow(1 - t, decay);
      const raw = (Math.random() * 2 - 1) * env;
      // Простой one-pole lowpass для мягкого демпфирования высоких частот в хвосте
      lp = lp * 0.72 + raw * 0.28;
      data[i] = lp;
    }
  }
  return impulse;
}

function getEngine(): AudioEngine | null {
  if (isBlockBlastMuted() || typeof window === 'undefined') return null;

  if (!engine) {
    const win = window as Window & { webkitAudioContext?: AudioContextCtor };
    const Ctor = window.AudioContext || win.webkitAudioContext;
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.16;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.85;
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      const dryBus = ctx.createGain();
      dryBus.gain.value = 1;
      dryBus.connect(masterGain);

      // Шина саб-баса и ударов с лёгкой аналоговой сатурацией
      const shaper = ctx.createWaveShaper();
      shaper.curve = createWarmSaturationCurve(2.2);
      shaper.oversample = '2x';
      const punchBus = ctx.createGain();
      punchBus.gain.value = 1;
      punchBus.connect(shaper);
      shaper.connect(masterGain);

      // Шина студийной стерео-реверберации
      const convolver = ctx.createConvolver();
      convolver.buffer = createStereoReverbImpulse(ctx, 1.35, 3.0);
      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 4400;
      const reverbReturn = ctx.createGain();
      reverbReturn.gain.value = 0.36;
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 1;

      reverbSend.connect(convolver);
      convolver.connect(reverbFilter);
      reverbFilter.connect(reverbReturn);
      reverbReturn.connect(masterGain);

      engine = {
        ctx,
        dryBus,
        reverbSend,
        punchBus,
        whiteNoise: createNoiseBuffer(ctx, 1.2, false),
        pinkNoise: createNoiseBuffer(ctx, 1.2, true),
      };
    } catch {
      return null;
    }
  }

  if (engine.ctx.state === 'suspended') {
    void engine.ctx.resume().catch(() => {});
  }
  return engine;
}

/** Плотное саб-басовое тело удара с быстрым падением высоты (как в топовых аркадах) */
function triggerSubPunch(
  eng: AudioEngine,
  startFreq: number,
  endFreq: number,
  durationSec: number,
  volume: number,
  delaySec = 0
): void {
  const { ctx, punchBus } = eng;
  const start = ctx.currentTime + delaySec;
  const end = start + durationSec;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), end);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(punchBus);

  osc.start(start);
  osc.stop(end + 0.02);
}

/** Отфильтрованный шумовой транзиент / свуш / раскол камня */
function triggerNoiseBurst(
  eng: AudioEngine,
  pink: boolean,
  filterType: BiquadFilterType,
  startFreq: number,
  endFreq: number,
  q: number,
  durationSec: number,
  volume: number,
  delaySec = 0,
  reverbAmount = 0.1
): void {
  const { ctx, dryBus, reverbSend } = eng;
  const start = ctx.currentTime + delaySec;
  const end = start + durationSec;

  const src = ctx.createBufferSource();
  src.buffer = pink ? eng.pinkNoise : eng.whiteNoise;

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(startFreq, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), end);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.012, durationSec * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dryBus);

  if (reverbAmount > 0) {
    const rev = ctx.createGain();
    rev.gain.value = reverbAmount;
    gain.connect(rev);
    rev.connect(reverbSend);
  }

  const offset = Math.random() * 0.45;
  src.start(start, offset, durationSec + 0.04);
  src.stop(end + 0.03);
}

/**
 * Богатый многослойный FM + детюн голос (стеклянная маримба / хрустальная арфа / калимба).
 */
function triggerCrystalVoice(
  eng: AudioEngine,
  freq: number,
  durationSec: number,
  volume: number,
  delaySec = 0,
  options?: {
    fmRatio?: number;
    fmDepth?: number;
    reverb?: number;
    detuneCents?: number;
    slideToFreq?: number;
    warmthCutoff?: number;
  }
): void {
  const { ctx, dryBus, reverbSend } = eng;
  const start = ctx.currentTime + delaySec;
  const end = start + durationSec;

  const fmRatio = options?.fmRatio ?? 2;
  const fmDepth = options?.fmDepth ?? freq * 0.9;
  const reverbAmt = options?.reverb ?? 0.42;
  const detuneCents = options?.detuneCents ?? 7;
  const warmthCutoff = options?.warmthCutoff ?? Math.min(9500, freq * 4.8);

  // Carrier A + детюн Carrier B для ширины и глубины звука
  const oscA = ctx.createOscillator();
  const oscB = ctx.createOscillator();
  oscA.type = 'sine';
  oscB.type = 'triangle';
  oscA.frequency.setValueAtTime(freq, start);
  oscB.frequency.setValueAtTime(freq, start);
  oscB.detune.value = detuneCents;

  if (options?.slideToFreq) {
    const target = Math.max(40, options.slideToFreq);
    oscA.frequency.exponentialRampToValueAtTime(target, end);
    oscB.frequency.exponentialRampToValueAtTime(target, end);
  }

  // FM-модулятор для сочного стеклянного/деревянного щелчка атаки
  const modOsc = ctx.createOscillator();
  const modGain = ctx.createGain();
  modOsc.type = 'sine';
  modOsc.frequency.setValueAtTime(freq * fmRatio, start);
  modGain.gain.setValueAtTime(fmDepth, start);
  modGain.gain.exponentialRampToValueAtTime(0.01, start + Math.min(0.11, durationSec * 0.4));
  modOsc.connect(modGain);
  modGain.connect(oscA.frequency);

  const mixB = ctx.createGain();
  mixB.gain.value = 0.28;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(Math.min(12000, warmthCutoff * 1.45), start);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(300, warmthCutoff * 0.55),
    end
  );

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(volume, start + 0.008);
  amp.gain.exponentialRampToValueAtTime(volume * 0.42, start + durationSec * 0.35);
  amp.gain.exponentialRampToValueAtTime(0.0001, end);

  oscA.connect(filter);
  oscB.connect(mixB);
  mixB.connect(filter);
  filter.connect(amp);
  amp.connect(dryBus);

  if (reverbAmt > 0) {
    const rev = ctx.createGain();
    rev.gain.value = reverbAmt;
    amp.connect(rev);
    rev.connect(reverbSend);
  }

  oscA.start(start);
  oscB.start(start);
  modOsc.start(start);
  oscA.stop(end + 0.03);
  oscB.stop(end + 0.03);
  modOsc.stop(end + 0.03);
}

/** Тёплый аккордовый пад (для All Clear, смены тем и победы) */
function triggerWarmPad(
  eng: AudioEngine,
  freqs: readonly number[],
  durationSec: number,
  volumePerVoice: number,
  delaySec = 0,
  cutoffStart = 2400,
  cutoffEnd = 900
): void {
  const { ctx, dryBus, reverbSend } = eng;
  const start = ctx.currentTime + delaySec;
  const end = start + durationSec;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(cutoffStart, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(180, cutoffEnd), end);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(volumePerVoice, start + Math.min(0.09, durationSec * 0.25));
  amp.gain.exponentialRampToValueAtTime(0.0001, end);

  filter.connect(amp);
  amp.connect(dryBus);

  const rev = ctx.createGain();
  rev.gain.value = 0.65;
  amp.connect(rev);
  rev.connect(reverbSend);

  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, start);
    osc.detune.value = idx % 2 === 0 ? -6 : 6;
    osc.connect(filter);
    osc.start(start);
    osc.stop(end + 0.03);
  });
}

// =========================================================================
// ПУБЛИЧНЫЕ ИГРОВЫЕ ЗВУКИ
// =========================================================================

/** Мягкий тактильный «чпок-подъём» при взятии фигуры из лотка */
export function playBlockPickupSound(): void {
  const eng = getEngine();
  if (!eng) return;

  triggerCrystalVoice(eng, 370, 0.095, 0.14, 0, {
    slideToFreq: 540,
    fmRatio: 2,
    fmDepth: 160,
    reverb: 0.22,
  });
  triggerNoiseBurst(eng, true, 'bandpass', 1800, 2600, 2.2, 0.025, 0.045, 0, 0.08);
}

/** Невесомый магнитный микро-клик при переходе фигуры на новую клетку сетки */
export function playBlockHoverTick(): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (now - lastHoverTickAt < 45) return;
  lastHoverTickAt = now;

  const eng = getEngine();
  if (!eng) return;

  triggerNoiseBurst(eng, false, 'bandpass', 1550, 1200, 3.2, 0.012, 0.032, 0, 0.05);
  triggerSubPunch(eng, 420, 240, 0.018, 0.032, 0);
}

/** Сочный физический деревянно-керамический «ТОК» при постановке фигуры */
export function playBlockPlaceSound(cellsCount = 3): void {
  const eng = getEngine();
  if (!eng) return;

  const pitchScale = Math.max(0.84, 1.08 - cellsCount * 0.03);
  // 1. Плотный саб-удар
  triggerSubPunch(eng, 165 * pitchScale, 48, 0.085, 0.34, 0);
  // 2. Тёплый деревянный корпус
  triggerCrystalVoice(eng, 265 * pitchScale, 0.09, 0.17, 0, {
    slideToFreq: 168 * pitchScale,
    fmRatio: 1.5,
    fmDepth: 190,
    reverb: 0.18,
    warmthCutoff: 900,
  });
  // 3. Чёткий тактильный транзиент касания
  triggerNoiseBurst(eng, true, 'bandpass', 1900, 950, 1.8, 0.022, 0.11, 0, 0.12);
  triggerHaptic(12);
}

/** Мягкий двойной глухой отказ (никакого резкого писка!) */
export function playBlockInvalidSound(): void {
  const eng = getEngine();
  if (!eng) return;

  triggerSubPunch(eng, 145, 92, 0.06, 0.16, 0);
  triggerSubPunch(eng, 118, 76, 0.075, 0.14, 0.055);
  triggerNoiseBurst(eng, true, 'lowpass', 520, 260, 1.2, 0.04, 0.05, 0, 0.05);
}

/**
 * Мощный, сочный и музыкальный звук очистки линий и комбо:
 * саб-бас удар + воздушный свуш + хрустальный FM-аккорд, растущий по гамме комбо.
 */
export function playBlockClearSound(linesCleared: number, combo: number): void {
  const eng = getEngine();
  if (!eng) return;

  const scaleIdx = Math.max(0, Math.min(COMBO_SCALE.length - 1, combo - 1));
  const root = COMBO_SCALE[scaleIdx];
  const power = Math.min(4, Math.max(1, linesCleared));

  // 1. Физический саб-бас дроп (на 3-4 линиях ощутимо мощнее)
  triggerSubPunch(eng, 130 + power * 10, 38, 0.14 + power * 0.03, 0.28 + power * 0.06, 0);

  // 2. Сочный воздушный свуш схлопывания линий
  triggerNoiseBurst(
    eng,
    true,
    'bandpass',
    700,
    2400 + power * 450,
    1.4,
    0.16 + power * 0.03,
    0.1 + power * 0.025,
    0,
    0.35
  );

  // 3. Хрустальная гармония по количеству очищенных линий
  if (power === 1) {
    triggerCrystalVoice(eng, root, 0.34, 0.24, 0, {
      fmRatio: 2,
      fmDepth: root * 0.85,
      reverb: 0.45,
    });
    triggerCrystalVoice(eng, root * 2, 0.28, 0.09, 0.03, {
      fmRatio: 3,
      fmDepth: root * 0.6,
      reverb: 0.55,
    });
    triggerHaptic(18);
  } else if (power === 2) {
    const notes = [root, root * 1.25, root * 1.5];
    notes.forEach((f, i) => {
      triggerCrystalVoice(eng, f, 0.42, 0.21, i * 0.026, {
        fmRatio: 2,
        fmDepth: f * 0.9,
        reverb: 0.5,
      });
    });
    triggerHaptic([16, 20, 22]);
  } else if (power === 3) {
    const notes = [root, root * 1.25, root * 1.5, root * 1.875];
    notes.forEach((f, i) => {
      triggerCrystalVoice(eng, f, 0.54, 0.2, i * 0.028, {
        fmRatio: 2,
        fmDepth: f * 1.05,
        reverb: 0.58,
      });
    });
    triggerWarmPad(eng, [root * 0.5, root], 0.45, 0.1, 0.02, 2000, 750);
    triggerHaptic([20, 22, 30]);
  } else {
    // 4+ линий: эпичный Maj9 каскад + искра + мощный бас
    const notes = [root, root * 1.25, root * 1.5, root * 1.875, root * 2.25];
    notes.forEach((f, i) => {
      triggerCrystalVoice(eng, f, 0.66, 0.19, i * 0.03, {
        fmRatio: 2.5,
        fmDepth: f * 1.15,
        reverb: 0.65,
      });
    });
    triggerWarmPad(eng, [root * 0.5, root * 0.75, root], 0.62, 0.12, 0.02, 2800, 900);
    triggerNoiseBurst(eng, false, 'highpass', 4800, 7200, 1.0, 0.22, 0.06, 0.04, 0.6);
    triggerHaptic([24, 24, 34, 24, 42]);
  }
}

/** Хруст раскола каменных блоков при сгорании линии */
export function playStoneBreakSound(count = 1): void {
  const eng = getEngine();
  if (!eng) return;

  const bursts = Math.min(4, Math.max(1, count));
  triggerSubPunch(eng, 145, 52, 0.11, 0.24, 0);
  for (let i = 0; i < bursts; i += 1) {
    const delay = i * 0.032;
    triggerNoiseBurst(
      eng,
      false,
      'bandpass',
      2200 + i * 380,
      950,
      3.4,
      0.065,
      0.16,
      delay,
      0.28
    );
  }
}

/** Кинематографическая эйфорическая фанфара All Clear */
export function playAllClearSound(): void {
  const eng = getEngine();
  if (!eng) return;

  triggerSubPunch(eng, 115, 36, 0.42, 0.44, 0);
  triggerWarmPad(eng, [261.63, 329.63, 392.0, 493.88], 1.1, 0.13, 0.04, 3400, 1100);
  triggerNoiseBurst(eng, false, 'highpass', 4200, 8200, 1.0, 0.45, 0.07, 0.06, 0.75);

  const waterfall = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98, 2093.0];
  waterfall.forEach((f, idx) => {
    triggerCrystalVoice(eng, f, 0.72, 0.18, idx * 0.048, {
      fmRatio: 2,
      fmDepth: f * 0.9,
      reverb: 0.72,
    });
  });
  triggerHaptic([28, 30, 38, 30, 58]);
}

/** Энергетический запуск атаки на соперника в Дуэли */
export function playAttackSentSound(count = 1): void {
  const eng = getEngine();
  if (!eng) return;

  triggerSubPunch(eng, 160, 58, 0.14, 0.3, 0);
  triggerNoiseBurst(eng, true, 'bandpass', 420, 2600, 2.6, 0.22, 0.15, 0, 0.38);
  triggerCrystalVoice(eng, 440, 0.24, 0.2, 0.02, {
    slideToFreq: 780 + count * 80,
    fmRatio: 3,
    fmDepth: 600,
    reverb: 0.45,
  });
  triggerHaptic([16, 18, 26]);
}

/** Стильный тактический сонар входящей угрозы (без дешёвого 8-bit писка) */
export function playAttackIncomingSound(count = 1): void {
  const eng = getEngine();
  if (!eng) return;

  triggerSubPunch(eng, 105, 44, 0.18, 0.32, 0);
  triggerSubPunch(eng, 105, 44, 0.2, 0.28, 0.15);
  triggerCrystalVoice(eng, 466.16, 0.22, 0.18, 0, {
    fmRatio: 1.5,
    fmDepth: 260,
    reverb: 0.5,
    warmthCutoff: 1800,
  });
  triggerCrystalVoice(eng, 440 - count * 8, 0.28, 0.19, 0.14, {
    fmRatio: 1.5,
    fmDepth: 320,
    reverb: 0.55,
    warmthCutoff: 1600,
  });
  triggerHaptic([32, 42, 32]);
}

/** Энергетическое парирование («дзинь!») при блокировке или отражении атаки */
export function playAttackBlockedSound(reflected = false): void {
  const eng = getEngine();
  if (!eng) return;

  triggerSubPunch(eng, 210, 80, 0.1, 0.24, 0);
  triggerNoiseBurst(eng, false, 'bandpass', 2600, 4800, 3.0, 0.08, 0.1, 0, 0.4);
  triggerCrystalVoice(eng, 880, 0.36, 0.22, 0, {
    fmRatio: 2.75,
    fmDepth: 1200,
    reverb: 0.58,
  });

  if (reflected) {
    triggerCrystalVoice(eng, 1174.66, 0.42, 0.2, 0.045, {
      fmRatio: 2,
      fmDepth: 800,
      reverb: 0.62,
    });
    triggerCrystalVoice(eng, 1567.98, 0.5, 0.18, 0.09, {
      fmRatio: 2,
      fmDepth: 750,
      reverb: 0.68,
    });
    triggerHaptic([22, 24, 38]);
  } else {
    triggerCrystalVoice(eng, 1318.51, 0.34, 0.16, 0.05, {
      fmRatio: 2,
      fmDepth: 500,
      reverb: 0.5,
    });
    triggerHaptic(24);
  }
}

/** Тяжёлый сейсмический удар падения каменных блоков */
export function playStoneLandedSound(count = 1): void {
  const eng = getEngine();
  if (!eng) return;

  triggerSubPunch(eng, 128, 30, 0.26, 0.48, 0);
  triggerNoiseBurst(eng, true, 'lowpass', 480, 110, 1.4, 0.24, 0.26, 0, 0.3);
  const hits = Math.min(3, Math.max(1, count));
  for (let i = 0; i < hits; i += 1) {
    triggerNoiseBurst(
      eng,
      false,
      'bandpass',
      1350 - i * 160,
      620,
      2.6,
      0.06,
      0.16,
      i * 0.042,
      0.22
    );
  }
  triggerHaptic([45, 25, 45]);
}

/** Искристый аккорд выполнения микро-задания */
export function playQuestCompleteSound(): void {
  const eng = getEngine();
  if (!eng) return;

  triggerSubPunch(eng, 145, 65, 0.12, 0.2, 0);
  const notes = [783.99, 987.77, 1174.66, 1567.98];
  notes.forEach((f, idx) => {
    triggerCrystalVoice(eng, f, 0.42, 0.18, idx * 0.045, {
      fmRatio: 2,
      fmDepth: f * 0.85,
      reverb: 0.56,
    });
  });
  triggerHaptic([16, 18, 28]);
}

/** Атмосферное сияние при открытии новой визуальной темы доски */
export function playThemeUnlockSound(): void {
  const eng = getEngine();
  if (!eng) return;

  triggerWarmPad(eng, [392.0, 493.88, 587.33, 783.99], 0.85, 0.11, 0, 2600, 1000);
  triggerCrystalVoice(eng, 1174.66, 0.6, 0.13, 0.08, {
    fmRatio: 2,
    fmDepth: 450,
    reverb: 0.72,
  });
}

/** Торжественная фанфара победы */
export function playVictorySound(): void {
  const eng = getEngine();
  if (!eng) return;

  triggerSubPunch(eng, 110, 48, 0.35, 0.34, 0);
  triggerWarmPad(eng, [261.63, 329.63, 392.0], 0.6, 0.12, 0, 2200, 900);
  triggerWarmPad(eng, [329.63, 392.0, 523.25, 659.25], 1.1, 0.13, 0.24, 3000, 1100);

  const arp = [523.25, 659.25, 783.99, 1046.5, 1318.51];
  arp.forEach((f, idx) => {
    triggerCrystalVoice(eng, f, 0.62, 0.18, idx * 0.07, {
      fmRatio: 2,
      fmDepth: f * 0.85,
      reverb: 0.66,
    });
  });
}

/** Благородный мягкий спад при завершении ходов */
export function playGameOverSound(): void {
  const eng = getEngine();
  if (!eng) return;

  triggerSubPunch(eng, 120, 46, 0.32, 0.26, 0);
  const notes = [392.0, 329.63, 261.63];
  notes.forEach((f, idx) => {
    triggerCrystalVoice(eng, f, 0.42, 0.16, idx * 0.11, {
      fmRatio: 1.5,
      fmDepth: 140,
      reverb: 0.55,
      warmthCutoff: 1100,
    });
  });
}