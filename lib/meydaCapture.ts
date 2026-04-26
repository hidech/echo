"use client";

import Meyda, { type MeydaFeaturesObject } from "meyda";
import type { AcousticFeatures, MeydaFrame } from "./types";

interface MeydaAccumulator {
  rms: number[];
  zcr: number[];
  spectralCentroid: number[];
  spectralFlatness: number[];
  spectralRolloff: number[];
  perceptualSpread: number[];
  perceptualSharpness: number[];
  loudness: number[];
  energy: number[];
}

export interface MeydaCaptureHandle {
  stop: () => void;
  isAvailable: boolean;
  getAccumulator: () => MeydaAccumulator;
}

function emptyAccumulator(): MeydaAccumulator {
  return {
    rms: [],
    zcr: [],
    spectralCentroid: [],
    spectralFlatness: [],
    spectralRolloff: [],
    perceptualSpread: [],
    perceptualSharpness: [],
    loudness: [],
    energy: [],
  };
}

export function startMeydaCapture(
  audioContext: AudioContext,
  source: AudioNode,
  onFrame?: (frame: MeydaFrame) => void
): MeydaCaptureHandle {
  const acc = emptyAccumulator();
  let analyzer: ReturnType<typeof Meyda.createMeydaAnalyzer> | null = null;

  // Meyda returns spectralCentroid as a BIN INDEX (0..bufferSize/2), not Hz.
  // Convert to Hz: hz = (bin * sampleRate) / bufferSize.
  const BUFFER_SIZE = 1024;
  const binToHz = (bin: number) =>
    (bin * audioContext.sampleRate) / BUFFER_SIZE;

  try {
    analyzer = Meyda.createMeydaAnalyzer({
      audioContext,
      source,
      bufferSize: BUFFER_SIZE,
      featureExtractors: [
        "rms",
        "zcr",
        "spectralCentroid",
        "spectralFlatness",
        "spectralRolloff",
        "perceptualSpread",
        "perceptualSharpness",
        "loudness",
        "energy",
      ],
      callback: (features: Partial<MeydaFeaturesObject>) => {
        if (!features) return;
        // typeof NaN === "number" so we MUST also check Number.isFinite,
        // otherwise NaN/Infinity from silent or degenerate frames pollute means.
        const pushIfFinite = (arr: number[], v: unknown) => {
          if (typeof v === "number" && Number.isFinite(v)) arr.push(v);
        };
        pushIfFinite(acc.rms, features.rms);
        pushIfFinite(acc.zcr, features.zcr);
        // spectralCentroid: Meyda returns BIN INDEX. Convert to Hz so downstream
        // (LLM, ClinicalDetailPanel) operates on a real human-readable unit.
        if (
          typeof features.spectralCentroid === "number" &&
          Number.isFinite(features.spectralCentroid)
        ) {
          acc.spectralCentroid.push(binToHz(features.spectralCentroid));
        }
        pushIfFinite(acc.spectralFlatness, features.spectralFlatness);
        pushIfFinite(acc.spectralRolloff, features.spectralRolloff);
        pushIfFinite(acc.perceptualSpread, features.perceptualSpread);
        pushIfFinite(acc.perceptualSharpness, features.perceptualSharpness);
        if (features.loudness)
          pushIfFinite(acc.loudness, features.loudness.total);
        pushIfFinite(acc.energy, features.energy);

        if (onFrame) {
          const centroidBin =
            typeof features.spectralCentroid === "number"
              ? features.spectralCentroid
              : 0;
          onFrame({
            rms: typeof features.rms === "number" ? features.rms : 0,
            spectralCentroid: binToHz(centroidBin),
            spectralFlatness:
              typeof features.spectralFlatness === "number"
                ? features.spectralFlatness
                : 0,
          });
        }
      },
    });
    analyzer.start();
  } catch (e) {
    console.warn("Meyda failed to initialize, falling back:", e);
    return { stop: () => {}, isAvailable: false, getAccumulator: () => acc };
  }

  return {
    stop: () => {
      try {
        analyzer?.stop();
      } catch {}
    },
    isAvailable: true,
    getAccumulator: () => acc,
  };
}

function mean(arr: number[]) {
  if (arr.length === 0) return 0;
  return arr.reduce((s, x) => s + x, 0) / arr.length;
}

function std(arr: number[]) {
  if (arr.length === 0) return 0;
  const m = mean(arr);
  return Math.sqrt(mean(arr.map((x) => (x - m) ** 2)));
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

function wordCount(transcript: string) {
  return transcript.trim() ? transcript.trim().split(/\s+/).filter(Boolean).length : 0;
}

export function computeFeaturesFromMeyda(
  acc: MeydaAccumulator,
  durationSeconds: number,
  transcript: string
): AcousticFeatures {
  const energy_mean = mean(acc.rms);
  const energy_std = std(acc.rms);
  const silenceThreshold = energy_mean * 0.3;
  const pause_ratio =
    acc.rms.length > 0
      ? acc.rms.filter((v) => v < silenceThreshold).length / acc.rms.length
      : 0;

  const spectral_centroid_mean = mean(acc.spectralCentroid);
  const spectral_centroid_std = std(acc.spectralCentroid);
  const spectral_flatness_mean = mean(acc.spectralFlatness);
  const spectral_rolloff_mean = mean(acc.spectralRolloff);

  const shimmer_aprox =
    energy_std / Math.max(energy_mean, 0.001);
  const pitch_variability_aprox =
    spectral_centroid_std / Math.max(spectral_centroid_mean, 0.001);

  const perceptual_spread_mean = mean(acc.perceptualSpread);
  const perceptual_sharpness_mean = mean(acc.perceptualSharpness);
  const zcr_mean = mean(acc.zcr);

  const wc = wordCount(transcript);
  const speech_rate = durationSeconds > 0 ? wc / durationSeconds : 0;

  // Final safety: any NaN/Infinity that slipped through becomes 0.
  const safe = (v: number, decimals: number) =>
    Number.isFinite(v) ? Number(v.toFixed(decimals)) : 0;

  return {
    duration_seconds: safe(durationSeconds, 2),
    energy_mean: safe(energy_mean, 4),
    energy_std: safe(energy_std, 4),
    pause_ratio: safe(pause_ratio, 3),
    shimmer_aprox: safe(shimmer_aprox, 4),
    spectral_centroid_mean: safe(spectral_centroid_mean, 2),
    spectral_centroid_std: safe(spectral_centroid_std, 2),
    spectral_flatness_mean: safe(spectral_flatness_mean, 4),
    spectral_rolloff_mean: safe(spectral_rolloff_mean, 2),
    pitch_variability_aprox: safe(pitch_variability_aprox, 4),
    perceptual_spread_mean: safe(perceptual_spread_mean, 3),
    perceptual_sharpness_mean: safe(perceptual_sharpness_mean, 3),
    zcr_mean: safe(zcr_mean, 4),
    speech_rate: safe(speech_rate, 2),
    lexical_richness: safe(lexicalRichness(transcript), 3),
    source: "meyda",
  };
}
