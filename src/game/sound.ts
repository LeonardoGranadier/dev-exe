export type SoundName = 'success' | 'unlock' | 'notify' | 'error' | 'key';

interface SoundDef {
  wave: OscillatorType;
  notes: number[];
  spacing: number;
  duration: number;
  peak: number;
}

const SOUNDS: Record<SoundName, SoundDef> = {
  success: { wave: 'triangle', notes: [523.25, 659.25, 783.99], spacing: 0.09, duration: 0.18, peak: 0.15 },
  unlock: { wave: 'triangle', notes: [659.25, 880, 1046.5], spacing: 0.09, duration: 0.18, peak: 0.15 },
  notify: { wave: 'sine', notes: [987.77, 1318.5], spacing: 0.12, duration: 0.22, peak: 0.12 },
  error: { wave: 'square', notes: [220, 165], spacing: 0.14, duration: 0.2, peak: 0.05 },
  key: { wave: 'square', notes: [1800], spacing: 0, duration: 0.02, peak: 0.02 },
};

const ATTACK_S = 0.01;
const KEY_MIN_GAP_S = 0.045;
const AMBIENT_NOTES = [110, 164.81, 220];
const AMBIENT_PEAK = 0.02;
const AMBIENT_FADE_IN_S = 1.2;
const AMBIENT_FADE_OUT_S = 0.3;

let context: AudioContext | null = null;
let lastKeyAt = -Infinity;
let ambient: { master: GainNode; oscillators: OscillatorNode[] } | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  context ??= new window.AudioContext();
  if (context.state === 'suspended') void context.resume();
  return context;
}

export function playSound(name: SoundName): void {
  const ctx = audioContext();
  if (!ctx) return;
  const def = SOUNDS[name];
  const start = ctx.currentTime;
  if (name === 'key') {
    if (start - lastKeyAt < KEY_MIN_GAP_S) return;
    lastKeyAt = start;
  }
  def.notes.forEach((frequency, index) => {
    const at = start + index * def.spacing;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = def.wave;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(def.peak, at + ATTACK_S);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + def.duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + def.duration + 0.02);
  });
}

function resumeOnGesture(ctx: AudioContext): void {
  const unlock = () => {
    void ctx.resume();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function startAmbient(): void {
  const ctx = audioContext();
  if (!ctx || ambient) return;
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.setTargetAtTime(AMBIENT_PEAK, ctx.currentTime, AMBIENT_FADE_IN_S / 3);
  master.connect(ctx.destination);
  const oscillators = AMBIENT_NOTES.map((frequency, index) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    osc.detune.value = index * 4;
    osc.connect(master);
    osc.start();
    return osc;
  });
  ambient = { master, oscillators };
  if (ctx.state === 'suspended') resumeOnGesture(ctx);
}

export function stopAmbient(): void {
  const ctx = context;
  if (!ctx || !ambient) return;
  const { master, oscillators } = ambient;
  ambient = null;
  master.gain.setTargetAtTime(0, ctx.currentTime, AMBIENT_FADE_OUT_S / 3);
  oscillators.forEach((osc) => osc.stop(ctx.currentTime + AMBIENT_FADE_OUT_S * 2));
}
