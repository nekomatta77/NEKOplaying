let audioCtx: AudioContext | null = null;
let masterBus: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = false;

function ensureAudio(): { ctx: AudioContext; out: GainNode } | null {
  if (muted || typeof window === 'undefined') return null;

  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;

    audioCtx = new Ctor();

    // Тёплый мастер-тракт: мягкий high-shelf, чтобы звук никогда не резал слух на динамиках телефона
    const warmth = audioCtx.createBiquadFilter();
    warmth.type = 'highshelf';
    warmth.frequency.value = 3800;
    warmth.gain.value = -3;

    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 20;
    compressor.ratio.value = 4.5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.16;

    masterBus = audioCtx.createGain();
    masterBus.gain.value = 0.88;

    masterBus.connect(warmth);
    warmth.connect(compressor);
    compressor.connect(audioCtx.destination);
  }

  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }

  if (!masterBus) return null;
  return { ctx: audioCtx, out: masterBus };
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.35);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

export function setBlockBlastMuted(nextMuted: boolean): void {
  muted = nextMuted;
}

export function isBlockBlastMuted(): boolean {
  return muted;
}

/**
 * Бархатистый ударный корпус (резонансный деревянно-акриловый «тук» из Block Blast).
 */
function playWoodBody(
  ctx: AudioContext,
  out: GainNode,
  startFreq: number,
  endFreq: number,
  duration: number,
  volume: number,
  delay = 0
): void {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(32, endFreq), now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(out);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Фирменная глянцевая маримба / калимба: мягкая атака + хрустальный обертон без визга.
 */
function playMarimbaNote(
  ctx: AudioContext,
  out: GainNode,
  freq: number,
  duration: number,
  volume: number,
  delay = 0
): void {
  const now = ctx.currentTime + delay;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.9;
  lp.frequency.setValueAtTime(Math.min(4400, freq * 4.5), now);
  lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.3), now + duration);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(volume, now + 0.007);
  env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  // Основная нота (чистый синус — идеально ложится на слух как в мобильной аркаде)
  const fundamental = ctx.createOscillator();
  fundamental.type = 'sine';
  fundamental.frequency.setValueAtTime(freq, now);

  // Второй мягкий голос для живого объёма
  const chorus = ctx.createOscillator();
  chorus.type = 'triangle';
  chorus.frequency.setValueAtTime(freq * 1.0025, now);

  const chorusGain = ctx.createGain();
  chorusGain.gain.setValueAtTime(0.28, now);
  chorusGain.gain.exponentialRampToValueAtTime(0.02, now + duration * 0.65);

  // Четвёртый обертон (эффект удара молоточка по деревянной пластинке маримбы)
  const mallet = ctx.createOscillator();
  mallet.type = 'sine';
  mallet.frequency.setValueAtTime(freq * 3.98, now);

  const malletGain = ctx.createGain();
  malletGain.gain.setValueAtTime(0.14, now);
  malletGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.min(0.065, duration * 0.35));

  fundamental.connect(lp);
  chorus.connect(chorusGain);
  chorusGain.connect(lp);
  mallet.connect(malletGain);
  malletGain.connect(lp);

  lp.connect(env);
  env.connect(out);

  fundamental.start(now);
  chorus.start(now);
  mallet.start(now);

  fundamental.stop(now + duration + 0.03);
  chorus.stop(now + duration + 0.03);
  mallet.stop(now + duration + 0.03);
}

/**
 * Короткий бархатный «шёпот»/щелчок поверхности (без грязи).
 */
function playSoftTapNoise(
  ctx: AudioContext,
  out: GainNode,
  freqStart: number,
  freqEnd: number,
  duration: number,
  volume: number,
  delay = 0
): void {
  const now = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(freqStart, now);
  filter.frequency.exponentialRampToValueAtTime(Math.max(150, freqEnd), now + duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);

  src.start(now);
  src.stop(now + duration + 0.02);
}

/** Мягкий приятный «блуп» при взятии фигуры из лотка */
export function playPickupSound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  playWoodBody(ctx, out, 280, 540, 0.055, 0.16);
  playMarimbaNote(ctx, out, 587.33, 0.07, 0.09);
}

/** Фирменный приятный «чпок + тёплый стук» при установке блока на доску */
export function playPlaceSound(cellCount = 3): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  const weight = Math.min(1.2, 0.92 + cellCount * 0.045);

  // 1. Тёплый мягкий низ (ощущение веса фигуры)
  playWoodBody(ctx, out, 145, 52, 0.11, 0.34 * weight);
  // 2. Полированный деревянно-акриловый щелчок
  playWoodBody(ctx, out, 460, 210, 0.048, 0.2);
  // 3. Тактильный микро-клик поверхности
  playSoftTapNoise(ctx, out, 1600, 750, 0.024, 0.11);
}

/** Мягкий глухой «тук-тук», если поставить фигуру нельзя */
export function playInvalidSound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  playWoodBody(ctx, out, 160, 95, 0.075, 0.18);
  playWoodBody(ctx, out, 125, 78, 0.095, 0.15, 0.065);
}

/**
 * Оригинальный сочный снос линий и нарастающее комбо:
 * каждая ступень комбо поднимается по мажорной пентатонике, а мульти-клиры рассыпаются каскадом.
 */
export function playClearSound(linesCount: number, combo: number): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  // Мажорная пентатоника (звучит радостно и чисто на любой ступени комбо)
  const pentatonic = [
    329.63, // E4
    392.0,  // G4
    440.0,  // A4
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.0,  // A5
    1046.5, // C6
    1174.66, // D6
  ];

  const baseIdx = Math.min(pentatonic.length - 4, Math.max(0, combo - 1));

  // Глубокий сочный «бум» схлопывания
  const boomPower = Math.min(0.55, 0.32 + linesCount * 0.06 + combo * 0.025);
  playWoodBody(ctx, out, 155, 42, 0.2, boomPower);
  playSoftTapNoise(ctx, out, 900, 3200, 0.15, 0.13);

  // Восходящее хрустальное арпеджио
  const pattern =
    linesCount >= 3
      ? [0, 1, 2, 3, 4]
      : linesCount === 2
        ? [0, 2, 3, 4]
        : [0, 2, 3];

  pattern.forEach((offset, idx) => {
    const freq = pentatonic[Math.min(pentatonic.length - 1, baseIdx + offset)];
    playMarimbaNote(ctx, out, freq, 0.32, 0.21, idx * 0.042);
  });

  // Богатый аккорд-шлейф на комбо x2+ или мульти-клирах
  if (combo >= 2 || linesCount >= 2) {
    const root = pentatonic[baseIdx];
    playMarimbaNote(ctx, out, root * 0.5, 0.42, 0.18, 0.02);
    playMarimbaNote(ctx, out, root * 1.5, 0.36, 0.14, 0.09);
  }
}

/** Волшебный арфовый перелив при полной очистке поля (ALL CLEAR + новый стиль) */
export function playAllClearSound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  playWoodBody(ctx, out, 165, 40, 0.28, 0.52);
  playSoftTapNoise(ctx, out, 700, 4200, 0.26, 0.15);

  const harp = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
  harp.forEach((freq, idx) => {
    playMarimbaNote(ctx, out, freq, 0.5, 0.2, idx * 0.048);
  });
}

/** Приятный отсчёт 3-2-1 и сочный старт */
export function playCountdownTick(isStart = false): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  if (isStart) {
    playWoodBody(ctx, out, 150, 50, 0.16, 0.35);
    playMarimbaNote(ctx, out, 523.25, 0.26, 0.2, 0);
    playMarimbaNote(ctx, out, 659.25, 0.32, 0.22, 0.045);
    playMarimbaNote(ctx, out, 783.99, 0.38, 0.2, 0.09);
  } else {
    playWoodBody(ctx, out, 140, 74, 0.06, 0.15);
    playMarimbaNote(ctx, out, 392.0, 0.12, 0.15);
  }
}

/** Мягкий нисходящий аккорд, когда закончились ходы */
export function playEliminatedSound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  playWoodBody(ctx, out, 140, 46, 0.26, 0.28);
  playMarimbaNote(ctx, out, 392.0, 0.22, 0.17, 0);
  playMarimbaNote(ctx, out, 329.63, 0.26, 0.17, 0.11);
  playMarimbaNote(ctx, out, 261.63, 0.4, 0.18, 0.22);
}

/** Радостные фанфары финала */
export function playVictorySound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  playWoodBody(ctx, out, 150, 48, 0.22, 0.36);
  const fanfare = [392.0, 523.25, 659.25, 783.99];
  fanfare.forEach((freq, idx) => {
    playMarimbaNote(ctx, out, freq, 0.44, 0.2, idx * 0.08);
  });
  playMarimbaNote(ctx, out, 523.25, 0.52, 0.18, 0.24);
}