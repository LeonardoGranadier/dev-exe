import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playSound, startAmbient, stopAmbient } from './sound';

interface FakeNode {
  connect: (target: unknown) => unknown;
}

const oscillators: FakeOscillator[] = [];
let now = 0;

class FakeParam {
  value = 0;
  setValueAtTime(value: number) {
    this.value = value;
    return this;
  }
  setTargetAtTime() {
    return this;
  }
  exponentialRampToValueAtTime() {
    return this;
  }
}

class FakeGain implements FakeNode {
  gain = new FakeParam();
  connect(target: unknown) {
    return target;
  }
}

class FakeOscillator implements FakeNode {
  type = 'sine';
  frequency = new FakeParam();
  detune = new FakeParam();
  started: number[] = [];
  stopped: number[] = [];
  constructor() {
    oscillators.push(this);
  }
  connect(target: unknown) {
    return target;
  }
  start(at = now) {
    this.started.push(at);
  }
  stop(at: number) {
    this.stopped.push(at);
  }
}

class FakeAudioContext {
  state = 'running';
  destination = {};
  get currentTime() {
    return now;
  }
  createOscillator() {
    return new FakeOscillator();
  }
  createGain() {
    return new FakeGain();
  }
  resume() {
    return Promise.resolve();
  }
}

beforeEach(() => {
  oscillators.length = 0;
  vi.stubGlobal('window', { AudioContext: FakeAudioContext, addEventListener() {}, removeEventListener() {} });
});

afterEach(() => {
  stopAmbient();
  vi.unstubAllGlobals();
});

describe('playSound', () => {
  it('toca o erro com duas notas quadradas descendentes', () => {
    now = 1;
    playSound('error');
    expect(oscillators).toHaveLength(2);
    expect(oscillators.map((o) => o.type)).toEqual(['square', 'square']);
    expect(oscillators.map((o) => o.frequency.value)).toEqual([220, 165]);
    expect(oscillators[1].started[0]).toBeCloseTo(1.14);
  });

  it('limita o som de tecla a um toque por janela curta', () => {
    now = 10;
    playSound('key');
    now = 10.01;
    playSound('key');
    expect(oscillators).toHaveLength(1);
    now = 10.06;
    playSound('key');
    expect(oscillators).toHaveLength(2);
  });

  it('não lança erro e não cria áudio quando não há janela de navegador', () => {
    vi.stubGlobal('window', undefined);
    expect(() => playSound('success')).not.toThrow();
    expect(oscillators).toHaveLength(0);
  });
});

describe('música ambiente', () => {
  it('liga três osciladores senoidais e não duplica ao chamar de novo', () => {
    now = 20;
    startAmbient();
    startAmbient();
    expect(oscillators).toHaveLength(3);
    expect(oscillators.every((o) => o.type === 'sine')).toBe(true);
  });

  it('desliga com fade e agenda a parada dos osciladores', () => {
    now = 30;
    startAmbient();
    const ambient = oscillators.slice(-3);
    stopAmbient();
    stopAmbient();
    expect(ambient.every((o) => o.stopped.length === 1)).toBe(true);
    expect(ambient[0].stopped[0]).toBeGreaterThan(30);
  });

  it('volta a tocar depois de desligar', () => {
    now = 40;
    startAmbient();
    stopAmbient();
    const count = oscillators.length;
    startAmbient();
    expect(oscillators.length).toBe(count + 3);
    stopAmbient();
  });
});
