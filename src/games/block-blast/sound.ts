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

    // Мастер-компрессор + выход для плотного аркадного звука без перегруза
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.14;

    masterBus = audioCtx.createGain();
    masterBus.gain.value = 0.85;

    masterBus.connect(compressor);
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
  const length = Math.floor(ctx.sampleRate * 0.4);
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
 * Саб-басовый удар (физическая «тяжесть» блока и взрыва линий).
 */
function triggerSubPunch(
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
  osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(out);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Фильтрованный шумовой транзиент (тактильный щелчок / всплеск энергии).
 */
function triggerNoiseBurst(
  ctx: AudioContext,
  out: GainNode,
  filterType: BiquadFilterType,
  startFreq: number,
  endFreq: number,
  q: number,
  duration: number,
  volume: number,
  delay = 0
): void {
  const now = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(startFreq, now);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(80, endFreq),
    now + duration
  );

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(out);

  src.start(now);
  src.stop(now + duration + 0.02);
}

/**
 * Тёплый многослойный музыкальный плак (маримба / глянцевый синт с фильтром).
 */
function triggerWarmPluck(
  ctx: AudioContext,
  out: GainNode,
  freq: number,
  duration: number,
  volume: number,
  delay = 0
): void {
  const now = ctx.currentTime + delay;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(Math.min(5200, freq * 5.2), now);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(320, freq * 1.4),
    now + duration
  );

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.009);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  // Основной тёплый тон + слегка расстроенный обертон для объёма
  const oscMain = ctx.createOscillator();
  oscMain.type = 'triangle';
  oscMain.frequency.setValueAtTime(freq, now);

  const oscBody = ctx.createOscillator();
  oscBody.type = 'sine';
  oscBody.frequency.setValueAtTime(freq * 1.003, now);

  const oscSparkle = ctx.createOscillator();
  oscSparkle.type = 'sine';
  oscSparkle.frequency.setValueAtTime(freq * 2, now);

  const sparkleGain = ctx.createGain();
  sparkleGain.gain.setValueAtTime(0.22, now);
  sparkleGain.gain.exponentialRampToValueAtTime(0.01, now + duration * 0.6);

  oscMain.connect(filter);
  oscBody.connect(filter);
  oscSparkle.connect(sparkleGain);
  sparkleGain.connect(filter);

  filter.connect(gain);
  gain.connect(out);

  oscMain.start(now);
  oscBody.start(now);
  oscSparkle.start(now);

  oscMain.stop(now + duration + 0.03);
  oscBody.stop(now + duration + 0.03);
  oscSparkle.stop(now + duration + 0.03);
}

/** Мягкий приятный «поп» при взятии фигуры */
export function playPickupSound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  triggerSubPunch(ctx, out, 210, 440, 0.055, 0.14);
  triggerNoiseBurst(ctx, out, 'bandpass', 2200, 3200, 2.2, 0.022, 0.06);
}

/** Мощный, плотный тактильный «стук + бас» при установке блока на поле */
export function playPlaceSound(cellCount = 3): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  // Чем крупнее фигура, тем глубже и тяжелее бас
  const weightBoost = Math.min(1.25, 0.9 + cellCount * 0.05);

  // 1. Плотный саб-бас
  triggerSubPunch(ctx, out, 165, 44, 0.13, 0.42 * weightBoost);
  // 2. Деревянно-глянцевый корпус удара
  triggerWarmPluck(ctx, out, 220, 0.075, 0.2);
  // 3. Чёткий глянцевый щелчок поверхности
  triggerNoiseBurst(ctx, out, 'bandpass', 1800, 900, 1.4, 0.028, 0.16);
}

/** Приглушённый мягкий отказ (без неприятного визга) */
export function playInvalidSound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  triggerSubPunch(ctx, out, 130, 72, 0.09, 0.2);
  triggerSubPunch(ctx, out, 105, 62, 0.11, 0.16, 0.07);
}

/** Сочный взрыв линий с нарастающей энергией на комбо */
export function playClearSound(linesCount: number, combo: number): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  // 1. Мощный удар в грудь + энергетический всплеск
  const punchPower = Math.min(0.62, 0.4 + linesCount * 0.07 + combo * 0.03);
  triggerSubPunch(ctx, out, 150, 36, 0.22, punchPower);
  triggerNoiseBurst(
    ctx,
    out,
    'bandpass',
    750,
    3600,
    0.9,
    0.18 + Math.min(0.14, linesCount * 0.04),
    0.18
  );

  // 2. Гармоничная пентатоническая прогрессия, плавно растущая от комбо (без режущих верхов)
  const scale = [
    261.63, // C4
    293.66, // D4
    329.63, // E4
    392.0,  // G4
    440.0,  // A4
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
  ];

  const baseIdx = Math.min(scale.length - 4, Math.max(0, combo - 1));
  const chordSteps = linesCount >= 3 ? [0, 2, 3, 5] : linesCount === 2 ? [0, 2, 4] : [0, 2, 3];

  chordSteps.forEach((step, idx) => {
    const note = scale[Math.min(scale.length - 1, baseIdx + step)];
    triggerWarmPluck(ctx, out, note, 0.34, 0.22, idx * 0.045);
  });

  // 3. Дополнительный тёплый аккорд-подложка на мульти-клирах и сериях комбо x2+
  if (linesCount >= 2 || combo >= 2) {
    const root = scale[baseIdx];
    triggerWarmPluck(ctx, out, root * 0.5, 0.42, 0.24, 0.02);
    triggerWarmPluck(ctx, out, root * 1.5, 0.38, 0.16, 0.06);
  }
}

/** Эпичный фейерверк при полной очистке поля ALL CLEAR */
export function playAllClearSound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  triggerSubPunch(ctx, out, 170, 34, 0.32, 0.65);
  triggerNoiseBurst(ctx, out, 'bandpass', 600, 4800, 0.8, 0.34, 0.24);

  const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
  notes.forEach((freq, idx) => {
    triggerWarmPluck(ctx, out, freq, 0.48, 0.22, idx * 0.05);
  });
}

/** Отсчёт 3-2-1 и мощный старт GO! */
export function playCountdownTick(isStart = false): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  if (isStart) {
    triggerSubPunch(ctx, out, 150, 46, 0.18, 0.45);
    triggerWarmPluck(ctx, out, 392.0, 0.28, 0.22, 0);
    triggerWarmPluck(ctx, out, 523.25, 0.34, 0.24, 0.04);
  } else {
    triggerSubPunch(ctx, out, 130, 68, 0.07, 0.2);
    triggerWarmPluck(ctx, out, 293.66, 0.12, 0.14, 0);
  }
}

/** Глубокое мягкое завершение при отсутствии ходов */
export function playEliminatedSound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  triggerSubPunch(ctx, out, 150, 42, 0.3, 0.36);
  triggerWarmPluck(ctx, out, 311.13, 0.26, 0.18, 0);
  triggerWarmPluck(ctx, out, 261.63, 0.34, 0.18, 0.12);
  triggerWarmPluck(ctx, out, 196.0, 0.45, 0.2, 0.24);
}

/** Фанфары финала и пьедестала */
export function playVictorySound(): void {
  const audio = ensureAudio();
  if (!audio) return;
  const { ctx, out } = audio;

  triggerSubPunch(ctx, out, 140, 44, 0.24, 0.44);
  const fanfare = [329.63, 392.0, 523.25, 659.25];
  fanfare.forEach((freq, idx) => {
    triggerWarmPluck(ctx, out, freq, 0.44, 0.22, idx * 0.085);
  });
  triggerWarmPluck(ctx, out, 261.63, 0.55, 0.2, 0.255);
}