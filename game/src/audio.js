// Tiny WebAudio synth: every sound is generated, nothing is loaded.
// A soft pentatonic pluck for cards, a thump for hits, a chime arpeggio
// for resonance chains and the win/loss stingers.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { type = 'sine', dur = 0.18, gain = 0.12, delay = 0, slide = 0 } = {}) {
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise({ dur = 0.16, gain = 0.1, delay = 0, freq = 900 } = {}) {
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export const sfx = {
  draw() { noise({ dur: 0.09, gain: 0.05, freq: 2400 }); },
  select() { tone(880, { type: 'triangle', dur: 0.09, gain: 0.06 }); },
  play(family) {
    const base = { ember: 392, tide: 329.63, grove: 293.66, gale: 493.88 }[family] ?? 392;
    tone(base, { type: 'triangle', dur: 0.22, gain: 0.13 });
    tone(base * 1.5, { type: 'sine', dur: 0.26, gain: 0.09, delay: 0.05 });
    noise({ dur: 0.08, gain: 0.04, freq: 1800 });
  },
  resonance(chain) {
    for (let i = 0; i < Math.min(chain + 1, 5); i++) {
      tone(PENTA[i], { type: 'sine', dur: 0.3, gain: 0.1, delay: i * 0.07 });
    }
  },
  attack() { noise({ dur: 0.14, gain: 0.09, freq: 700 }); tone(180, { type: 'sawtooth', dur: 0.14, gain: 0.05, slide: -90 }); },
  hit() { tone(120, { type: 'sine', dur: 0.2, gain: 0.16, slide: -55 }); noise({ dur: 0.1, gain: 0.07, freq: 500 }); },
  shield() { tone(1318.5, { type: 'triangle', dur: 0.24, gain: 0.1 }); tone(1760, { dur: 0.2, gain: 0.06, delay: 0.04 }); },
  heal() { tone(659.25, { dur: 0.24, gain: 0.08 }); tone(987.77, { dur: 0.3, gain: 0.08, delay: 0.09 }); },
  die() { tone(330, { type: 'triangle', dur: 0.34, gain: 0.11, slide: -190 }); },
  turn() { tone(587.33, { type: 'triangle', dur: 0.16, gain: 0.08 }); },
  error() { tone(196, { type: 'square', dur: 0.12, gain: 0.045 }); },
  win() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      tone(f, { type: 'triangle', dur: 0.5, gain: 0.12, delay: i * 0.13 }));
  },
  lose() {
    [392, 329.63, 261.63, 196].forEach((f, i) =>
      tone(f, { type: 'triangle', dur: 0.55, gain: 0.11, delay: i * 0.17 }));
  },
};
