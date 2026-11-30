// Synthesised sound effects: every sound is built from oscillators and
// filtered noise at run time, so the game ships no audio files at all.
// All functions are safe to call before any gesture (they stay silent) and
// in a headless test run with no audio device (they no-op).
let audioContext = null;
let masterGain = null;
let muted = false;

function ensureContext() {
  if (typeof window === 'undefined') return null;
  if (audioContext) return audioContext;
  const Ctor = window.AudioContext ?? window.webkitAudioContext;
  if (!Ctor) return null;
  audioContext = new Ctor();
  masterGain = audioContext.createGain();
  masterGain.gain.value = muted ? 0 : 0.35;
  masterGain.connect(audioContext.destination);
  return audioContext;
}

/** Call from the first key or pointer gesture: browsers need one. */
export function unlockAudio() {
  const ctx = ensureContext();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export function toggleMute() {
  muted = !muted;
  if (masterGain && audioContext) masterGain.gain.value = muted ? 0 : 0.35;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, duration, type, volume, slideTo) {
  const ctx = ensureContext();
  if (!ctx || !masterGain) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + duration);
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start();
  osc.stop(ctx.currentTime + duration + 0.02);
}

function noiseBurst(duration, volume, filterFreq) {
  const ctx = ensureContext();
  if (!ctx || !masterGain) return;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  source.start();
}

export const sfx = {
  chop() { noiseBurst(0.09, 0.5, 900); tone(140, 0.08, 'triangle', 0.25, 70); },
  pickup() { tone(660, 0.09, 'sine', 0.3, 990); },
  craft() { tone(523, 0.12, 'triangle', 0.3); tone(784, 0.16, 'triangle', 0.25); },
  cook() { noiseBurst(0.25, 0.25, 1400); tone(392, 0.2, 'sine', 0.2, 587); },
  eat() { tone(330, 0.1, 'sine', 0.25, 220); tone(262, 0.12, 'sine', 0.2, 196); },
  hurt() { tone(110, 0.25, 'sawtooth', 0.4, 55); noiseBurst(0.12, 0.3, 500); },
  wolfHit() { tone(220, 0.12, 'square', 0.2, 110); },
  howl() { tone(620, 0.9, 'sine', 0.16, 880); tone(880, 0.7, 'sine', 0.1, 620); },
  boarSnort() { tone(180, 0.15, 'sawtooth', 0.25, 90); },
  beaconLit() { tone(262, 0.4, 'triangle', 0.3); tone(392, 0.5, 'triangle', 0.3); tone(523, 0.7, 'triangle', 0.3); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.3), i * 160)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'sine', 0.25), i * 200)); },
  click() { tone(440, 0.06, 'sine', 0.2); },
};
