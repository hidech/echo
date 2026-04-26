import type { AcousticFeatures } from "./types";

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function mean(arr: number[]) {
  if (arr.length === 0) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr: number[], m: number) {
  if (arr.length === 0) return 0;
  const v = arr.reduce((acc, x) => acc + (x - m) ** 2, 0) / arr.length;
  return Math.sqrt(v);
}

function lexicalRichness(transcript: string): number {
  const words = transcript
    .toLowerCase()
    .replace(/[.,;:¿?¡!"()\-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 0;
  return new Set(words).size / words.length;
}

export function computeRmsFromTimeDomain(buffer: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) {
    const v = buffer[i] - 128;
    sum += v * v;
  }
  return Math.sqrt(sum / buffer.length) / 128;
}

/**
 * Manual fallback when Meyda is not available.
 * Spectral and perceptual fields are filled with 0 — frontend should hide them
 * if `source === "manual"` (or just show what we have).
 */
export function computeFeatures(
  rmsSamples: number[],
  durationSeconds: number,
  transcript: string
): AcousticFeatures {
  const energy_mean = mean(rmsSamples);
  const energy_std = std(rmsSamples, energy_mean);

  const silenceThreshold = energy_mean * 0.3;
  const pauseFrames = rmsSamples.filter((r) => r < silenceThreshold).length;
  const pause_ratio =
    rmsSamples.length > 0 ? pauseFrames / rmsSamples.length : 0;

  const shimmer_aprox = clamp(
    energy_std / Math.max(energy_mean, 0.001),
    0.01,
    0.15
  );
  const pitch_variability_aprox = clamp(energy_std * 4, 0.05, 0.5);

  const wordCount = transcript.trim()
    ? transcript.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const speech_rate =
    durationSeconds > 0 ? wordCount / durationSeconds : 0;

  return {
    duration_seconds: Number(durationSeconds.toFixed(2)),
    energy_mean: Number(energy_mean.toFixed(4)),
    energy_std: Number(energy_std.toFixed(4)),
    pause_ratio: Number(pause_ratio.toFixed(3)),
    shimmer_aprox: Number(shimmer_aprox.toFixed(4)),
    spectral_centroid_mean: 0,
    spectral_centroid_std: 0,
    spectral_flatness_mean: 0,
    spectral_rolloff_mean: 0,
    pitch_variability_aprox: Number(pitch_variability_aprox.toFixed(4)),
    perceptual_spread_mean: 0,
    perceptual_sharpness_mean: 0,
    zcr_mean: 0,
    speech_rate: Number(speech_rate.toFixed(2)),
    lexical_richness: Number(lexicalRichness(transcript).toFixed(3)),
    source: "manual",
  };
}
