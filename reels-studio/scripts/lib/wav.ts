import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export const SAMPLE_RATE = 44100;

/** Write 16-bit PCM WAV from one (mono) or two (stereo) float channels in -1..1. */
export const writeWav = (path: string, channels: Float32Array[], sampleRate = SAMPLE_RATE) => {
  const numChannels = channels.length;
  const length = channels[0].length;
  const dataSize = length * numChannels * 2;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * 2, 28);
  buffer.writeUInt16LE(numChannels * 2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const v = Math.max(-1, Math.min(1, channels[c][i]));
      buffer.writeInt16LE(Math.round(v * 32767), offset);
      offset += 2;
    }
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buffer);
};

/** Scale so the loudest sample hits `peak`. */
export const normalize = (channels: Float32Array[], peak = 0.89) => {
  let max = 0;
  for (const ch of channels) for (const v of ch) max = Math.max(max, Math.abs(v));
  if (max === 0) return channels;
  const k = peak / max;
  for (const ch of channels) for (let i = 0; i < ch.length; i++) ch[i] *= k;
  return channels;
};

/** Deterministic noise source so every run produces identical files. */
export const makeNoise = (seed = 1) => {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967295) * 2 - 1;
  };
};
