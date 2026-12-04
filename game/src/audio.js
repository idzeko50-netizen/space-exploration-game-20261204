// Synthesised sound, no audio files: a tiny WebAudio kit — scan ping,
// discovery chime, dock clunk, harvest tick, win arpeggio. Everything is
// guarded: no gesture yet, or no AudioContext, means silence, never a crash.
let context = null;
let muted = false;
let thrustNodes = null;

export function setMuted(value) {
  muted = value;
  if (thrustNodes) stopThrustHum();
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (context) return context;
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    context = new AudioContextClass();
  } catch {
    return null;
  }
  return context;
}

/** Call from the first user gesture so the browser allows sound. */
export function unlockAudio() {
  const ctx = ensureContext();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(frequency, seconds, type, gainValue, when = 0) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + when;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(gainValue, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  } catch {
    // Sound is garnish; a failure here must never stop the game.
  }
}

export function playScan() {
  tone(880, 0.5, 'sine', 0.12);
  tone(1320, 0.4, 'sine', 0.07, 0.08);
}

export function playDiscovery() {
  tone(523, 0.35, 'triangle', 0.14);
  tone(659, 0.35, 'triangle', 0.14, 0.09);
  tone(784, 0.6, 'triangle', 0.14, 0.18);
}

export function playDock() {
  tone(180, 0.25, 'square', 0.08);
  tone(120, 0.3, 'square', 0.08, 0.1);
}

export function playHarvestTick() {
  tone(1040, 0.12, 'sine', 0.06);
}

export function playWin() {
  [523, 659, 784, 1046].forEach((freq, i) => tone(freq, 0.5, 'triangle', 0.13, i * 0.12));
}

export function playLose() {
  tone(330, 0.7, 'sine', 0.1);
  tone(220, 0.9, 'sine', 0.1, 0.2);
}

/** A low engine hum while the ship burns; call every frame with `on`. */
export function setThrustHum(on) {
  if (muted || !on) {
    stopThrustHum();
    return;
  }
  const ctx = ensureContext();
  if (!ctx) return;
  if (thrustNodes) return;
  try {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(55, ctx.currentTime);
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, ctx.currentTime);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    thrustNodes = { oscillator, gain };
  } catch {
    thrustNodes = null;
  }
}

function stopThrustHum() {
  if (!thrustNodes) return;
  try {
    thrustNodes.gain.gain.setValueAtTime(0.0001, context.currentTime);
    thrustNodes.oscillator.stop(context.currentTime + 0.1);
  } catch {
    // Already stopped.
  }
  thrustNodes = null;
}
