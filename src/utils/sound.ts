let audioCtx: AudioContext | null = null;
let muted = false;

try {
  if (typeof window !== 'undefined') {
    muted = window.localStorage.getItem('two_lies_muted') === '1';
  }
} catch {
  muted = false;
}

function getContext(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return null;
    audioCtx = new AudioContextCtor();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundMuted(): boolean {
  return muted;
}

export function setSoundMuted(next: boolean): void {
  muted = next;
  try {
    window.localStorage.setItem('two_lies_muted', next ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function playTone(freq: number, duration: number, type: OscillatorType = 'sine', gainValue = 0.06, delay = 0) {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playVoteSound(): void {
  playTone(520, 0.09, 'triangle', 0.06);
  playTone(720, 0.12, 'sine', 0.05, 0.04);
}

export function playPhaseChangeSound(): void {
  playTone(440, 0.14, 'sine', 0.05);
  playTone(659.25, 0.18, 'sine', 0.055, 0.07);
}

export function playRevealSound(): void {
  playTone(523.25, 0.14, 'triangle', 0.06, 0);
  playTone(659.25, 0.16, 'triangle', 0.06, 0.08);
  playTone(783.99, 0.28, 'sine', 0.07, 0.16);
}

export function playTickSound(): void {
  playTone(880, 0.045, 'square', 0.025);
}

// ============================================================
// Liar's Table ("طاولة الكذابين") Web Audio Synth FX
// ============================================================

function playNoiseBurst(duration: number, filterFreq: number, gainValue = 0.06, delay = 0): void {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(filterFreq, now);
  filter.Q.setValueAtTime(1.4, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
}

/** Crisp card snap/slide sound for dealing and placing cards */
export function playCardPlaySound(cardCount = 1): void {
  const count = Math.min(3, Math.max(1, cardCount));
  for (let i = 0; i < count; i++) {
    const delay = i * 0.055;
    playNoiseBurst(0.06, 1800 + i * 240, 0.08, delay);
    playTone(260 + i * 50, 0.05, 'triangle', 0.035, delay);
  }
}

/** Subtle deal shuffle cue at start of each round */
export function playCardDealSound(): void {
  for (let i = 0; i < 4; i++) {
    playNoiseBurst(0.045, 2200 + i * 180, 0.045, i * 0.045);
  }
}

/** Dramatic buzzer/alarm when "راك تخرط!" is pressed */
export function playBluffAlarmSound(): void {
  playTone(190, 0.16, 'sawtooth', 0.075, 0);
  playTone(150, 0.18, 'sawtooth', 0.075, 0.11);
  playTone(580, 0.12, 'square', 0.045, 0);
  playTone(430, 0.24, 'square', 0.05, 0.13);
}

/** Heavy heart-break thud when a player loses a life */
export function playHeartBreakSound(): void {
  const ctx = getContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(145, now);
  osc.frequency.exponentialRampToValueAtTime(42, now + 0.34);
  gain.gain.setValueAtTime(0.18, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.38);

  playNoiseBurst(0.14, 520, 0.09, 0.02);
  playTone(320, 0.16, 'sawtooth', 0.035, 0.06);
  playTone(220, 0.26, 'sawtooth', 0.03, 0.16);
}

/** Celebratory fanfare for "ملك الطابلة" winner screen */
export function playVictoryFanfareSound(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === notes.length - 1 ? 0.55 : 0.18, 'triangle', 0.07, idx * 0.1);
  });
  playTone(783.99, 0.45, 'sine', 0.045, 0.32);
  playTone(1046.5, 0.55, 'sine', 0.05, 0.35);
}

