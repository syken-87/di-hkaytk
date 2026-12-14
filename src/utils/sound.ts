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
