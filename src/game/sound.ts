export type SoundName = 'success' | 'unlock';

const TONES: Record<SoundName, number[]> = {
  success: [523.25, 659.25, 783.99],
  unlock: [659.25, 880, 1046.5],
};

let context: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === 'undefined' || !window.AudioContext) return null;
  context ??= new window.AudioContext();
  return context;
}

export function playSound(name: SoundName): void {
  const ctx = audioContext();
  if (!ctx) return;
  const start = ctx.currentTime;
  TONES[name].forEach((frequency, index) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start + index * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.15, start + index * 0.09 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + index * 0.09 + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start + index * 0.09);
    osc.stop(start + index * 0.09 + 0.2);
  });
}
