/**
 * Synthesises the royalty-free background music and sound effects used by
 * every reel. Pure maths, no samples, no downloads, no paid APIs.
 *
 *   npm run audio:fx
 *
 * Output: public/audio/sfx/*.wav and public/audio/music/neon-pulse.mp3
 */
import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { SAMPLE_RATE as SR, makeNoise, normalize, writeWav } from "./lib/wav";

const ROOT = join(import.meta.dirname, "..", "public", "audio");
const TAU = Math.PI * 2;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const buf = (seconds: number) => new Float32Array(Math.ceil(seconds * SR));

/** One-pole low-pass filter, in place, with a cutoff that may change over time. */
const lowpass = (x: Float32Array, cutoff: (t: number) => number) => {
  let y = 0;
  for (let i = 0; i < x.length; i++) {
    const a = 1 - Math.exp((-TAU * cutoff(i / SR)) / SR);
    y += a * (x[i] - y);
    x[i] = y;
  }
  return x;
};
const highpass = (x: Float32Array, cutoff: number) => {
  const copy = Float32Array.from(x);
  lowpass(copy, () => cutoff);
  for (let i = 0; i < x.length; i++) x[i] -= copy[i];
  return x;
};

// ---------------------------------------------------------------- effects
const sfx: Record<string, () => Float32Array> = {
  whoosh: () => {
    const noise = makeNoise(11);
    const d = 0.6;
    const x = buf(d);
    for (let i = 0; i < x.length; i++) x[i] = noise();
    lowpass(x, (t) => 300 + 5000 * Math.sin((t / d) * Math.PI));
    for (let i = 0; i < x.length; i++) x[i] *= Math.pow(Math.sin((i / x.length) * Math.PI), 1.6);
    return x;
  },
  pop: () => {
    const d = 0.14;
    const x = buf(d);
    let phase = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      phase += (TAU * (900 * Math.exp(-t * 30) + 260)) / SR;
      x[i] = Math.sin(phase) * Math.exp(-t * 32);
    }
    return x;
  },
  click: () => {
    const noise = makeNoise(5);
    const x = buf(0.05);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      x[i] = (noise() * 0.6 + Math.sin(TAU * 2200 * t) * 0.6) * Math.exp(-t * 180);
    }
    return x;
  },
  typing: () => {
    const noise = makeNoise(21);
    const x = buf(1.4);
    let t0 = 0.02;
    let k = 0;
    while (t0 < 1.3) {
      const start = Math.floor(t0 * SR);
      const pitch = 1600 + ((k * 397) % 900);
      for (let i = 0; i < SR * 0.04 && start + i < x.length; i++) {
        const t = i / SR;
        x[start + i] += (noise() * 0.5 + Math.sin(TAU * pitch * t) * 0.5) * Math.exp(-t * 160);
      }
      k++;
      t0 += 0.055 + (((k * 7919) % 100) / 100) * 0.06;
    }
    return x;
  },
  ding: () => {
    const x = buf(1.3);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      x[i] =
        (Math.sin(TAU * 1318.5 * t) * 0.6 + Math.sin(TAU * 1975.5 * t) * 0.3 + Math.sin(TAU * 3520 * t) * 0.1 * Math.exp(-t * 10)) *
        Math.exp(-t * 3.2) *
        Math.min(1, t * 400);
    }
    return x;
  },
  rise: () => {
    const noise = makeNoise(31);
    const d = 0.9;
    const x = buf(d);
    let phase = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      phase += (TAU * (180 + 1100 * Math.pow(t / d, 2))) / SR;
      const env = Math.pow(t / d, 1.5) * Math.min(1, (d - t) * 25);
      x[i] = (Math.sin(phase) * 0.5 + Math.sin(phase * 2.01) * 0.2 + noise() * 0.12) * env;
    }
    return x;
  },
  blip: () => {
    const x = buf(0.16);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      const f = t < 0.06 ? 880 : 1318.5;
      x[i] = Math.tanh(Math.sin(TAU * f * t) * 2.2) * 0.5 * Math.exp(-(t % 0.06) * 30) * Math.min(1, t * 800);
    }
    return x;
  },
  impact: () => {
    const noise = makeNoise(41);
    const d = 0.9;
    const x = buf(d);
    let phase = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      phase += (TAU * (40 + 110 * Math.exp(-t * 14))) / SR;
      x[i] = Math.tanh(Math.sin(phase) * 1.6) * Math.exp(-t * 4.5) + noise() * 0.5 * Math.exp(-t * 30);
    }
    return lowpass(x, () => 2500);
  },
  glitch: () => {
    const noise = makeNoise(51);
    const x = buf(0.45);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      const gate = Math.floor(t * 40) % 3 !== 1 ? 1 : 0;
      const crush = Math.round(Math.sin(TAU * (300 + Math.floor(t * 20) * 140) * t) * 4) / 4;
      x[i] = (crush * 0.6 + noise() * 0.35) * gate * Math.exp(-t * 3);
    }
    return x;
  },
  send: () => {
    const d = 0.22;
    const x = buf(d);
    let phase = 0;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      phase += (TAU * (420 + 1500 * (t / d))) / SR;
      x[i] = Math.sin(phase) * Math.sin((t / d) * Math.PI);
    }
    return x;
  },
};

// ---------------------------------------------------------------- music
/** 45 s synthwave-style loop: pad, arpeggio, sub bass, soft kick and hats. */
const music = () => {
  const bpm = 100;
  const beat = 60 / bpm;
  const seconds = 48;
  const L = buf(seconds);
  const R = buf(seconds);
  const noise = makeNoise(77);
  // Am - F - C - G, two bars each
  const chords = [
    [57, 60, 64],
    [53, 57, 60],
    [48, 52, 55],
    [55, 59, 62],
  ];
  const barLen = beat * 4;
  const chordAt = (t: number) => chords[Math.floor(t / (barLen * 2)) % chords.length];

  const add = (ch: Float32Array, start: number, wave: (t: number) => number, length: number, gain: number) => {
    const s = Math.floor(start * SR);
    for (let i = 0; i < length * SR && s + i < ch.length; i++) ch[s + i] += wave(i / SR) * gain;
  };

  // Pad: detuned sines with a slow swell per chord.
  const pad = buf(seconds);
  for (let i = 0; i < pad.length; i++) {
    const t = i / SR;
    const chord = chordAt(t);
    const inChord = (t % (barLen * 2)) / (barLen * 2);
    const env = Math.min(1, inChord * 6) * (0.75 + 0.25 * Math.sin(TAU * 0.25 * t));
    let v = 0;
    for (const n of chord) {
      const f = midi(n);
      v += Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.004 * t) + 0.25 * Math.sin(TAU * f * 2.002 * t);
    }
    pad[i] = (v / 6) * env;
  }
  lowpass(pad, () => 1400);
  for (let i = 0; i < pad.length; i++) {
    L[i] += pad[i] * 0.22;
    R[i] += pad[i] * 0.22;
  }

  // Arpeggio: 16th notes over the chord, an octave up, with a stereo echo.
  const sixteenth = beat / 4;
  for (let k = 0; k * sixteenth < seconds; k++) {
    const t = k * sixteenth;
    if (t < barLen * 2) continue; // let the intro breathe
    const chord = chordAt(t);
    const note = chord[[0, 1, 2, 1][k % 4]] + 12 + (k % 8 >= 4 ? 12 : 0);
    const f = midi(note);
    const pluck = (x: number) => (Math.sin(TAU * f * x) * 0.7 + Math.sin(TAU * f * 2 * x) * 0.2) * Math.exp(-x * 14);
    const pan = k % 2 === 0 ? 0.7 : 0.4;
    add(L, t, pluck, 0.4, 0.12 * pan);
    add(R, t, pluck, 0.4, 0.12 * (1 - pan + 0.3));
    add(R, t + beat * 0.75, pluck, 0.4, 0.04);
    add(L, t + beat * 1.5, pluck, 0.4, 0.025);
  }

  // Sub bass on eighth notes, kick on every beat, hats on the off-beat.
  for (let k = 0; k * (beat / 2) < seconds; k++) {
    const t = k * (beat / 2);
    const f = midi(chordAt(t)[0] - 12);
    const bass = (x: number) => Math.sin(TAU * f * x) * Math.exp(-x * 5) * Math.min(1, x * 200);
    add(L, t, bass, beat / 2, 0.16);
    add(R, t, bass, beat / 2, 0.16);
    if (t < barLen * 2) continue;
    if (k % 2 === 0) {
      const kick = (x: number) => Math.sin(TAU * (45 * x + (75 / 18) * (1 - Math.exp(-x * 18)))) * Math.exp(-x * 9);
      add(L, t, kick, 0.4, 0.3);
      add(R, t, kick, 0.4, 0.3);
    } else {
      const hat = buf(0.08);
      for (let i = 0; i < hat.length; i++) hat[i] = noise() * Math.exp(-(i / SR) * 60);
      highpass(hat, 6000);
      add(L, t, (x) => hat[Math.min(hat.length - 1, Math.floor(x * SR))], 0.08, 0.06);
      add(R, t, (x) => hat[Math.min(hat.length - 1, Math.floor(x * SR))], 0.08, 0.07);
    }
  }
  return normalize([L, R], 0.8);
};

for (const [name, make] of Object.entries(sfx)) {
  const out = join(ROOT, "sfx", `${name}.wav`);
  writeWav(out, normalize([make()], 0.9));
  console.log("sfx  ", out);
}

const wav = join(ROOT, "music", "neon-pulse.wav");
writeWav(wav, music());
const mp3 = wav.replace(/\.wav$/, ".mp3");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-codec:a", "libmp3lame", "-b:a", "192k", mp3]);
rmSync(wav);
console.log("music", mp3);
