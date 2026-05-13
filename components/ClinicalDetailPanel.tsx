"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Activity, FileText } from "lucide-react";
import type { AcousticFeatures } from "@/lib/types";

type Band = "normal" | "borderline" | "elevated" | "extreme";

interface FeatureSpec {
  key: keyof AcousticFeatures;
  label: string;
  unit?: string;
  decimals: number;
  bands: { max: number; band: Band }[];
  reference: string;
}

// Bands aligned with the /api/analyze system prompt.
// Each band is used to color the indicator and position the marker.
const FEATURES: FeatureSpec[] = [
  {
    key: "shimmer_aprox",
    label: "Approximate shimmer",
    decimals: 3,
    bands: [
      { max: 0.04, band: "normal" },
      { max: 0.10, band: "normal" },
      { max: 0.18, band: "borderline" },
      { max: 1, band: "elevated" },
    ],
    reference: "Relative variability of amplitude frame to frame. High = phonatory instability.",
  },
  {
    key: "pause_ratio",
    label: "Pause ratio",
    unit: "%",
    decimals: 0,
    bands: [
      { max: 0.15, band: "normal" },
      { max: 0.30, band: "normal" },
      { max: 0.45, band: "borderline" },
      { max: 1, band: "elevated" },
    ],
    reference: "% of frames with energy below threshold. High + low speech_rate → fatigue / cognitive load.",
  },
  {
    key: "pitch_variability_aprox",
    label: "Prosody variability",
    decimals: 3,
    bands: [
      { max: 0.05, band: "elevated" },
      { max: 0.10, band: "borderline" },
      { max: 0.20, band: "normal" },
      { max: 1, band: "normal" },
    ],
    reference: "Relative variability of the spectral centroid. Low = monotony, marker of low mood (Quatieri 2012).",
  },
  {
    key: "speech_rate",
    label: "Speech rate",
    unit: " w/s",
    decimals: 2,
    bands: [
      { max: 1.2, band: "elevated" },
      { max: 2.0, band: "borderline" },
      { max: 3.0, band: "normal" },
      { max: 100, band: "normal" },
    ],
    reference: "Words per second. < 1.2 suggests very slow pace; combined with high pauses indicates fatigue.",
  },
  {
    key: "lexical_richness",
    label: "Lexical richness",
    decimals: 2,
    bands: [
      { max: 0.30, band: "elevated" },
      { max: 0.45, band: "borderline" },
      { max: 0.65, band: "normal" },
      { max: 1, band: "normal" },
    ],
    reference: "Unique words / total. Early marker of verbal fluency (MIT CSAIL Framingham).",
  },
  {
    key: "spectral_flatness_mean",
    label: "Spectral flatness",
    decimals: 3,
    bands: [
      { max: 0.20, band: "normal" },
      { max: 0.40, band: "normal" },
      { max: 0.60, band: "borderline" },
      { max: 1, band: "elevated" },
    ],
    reference: "How noise-like the voice is. High + high shimmer → respiratory load (Sonde Health 2024).",
  },
  {
    key: "spectral_centroid_mean",
    label: "Spectral centroid",
    unit: " Hz",
    decimals: 0,
    bands: [
      { max: 800, band: "borderline" },
      { max: 2500, band: "normal" },
      { max: 4000, band: "borderline" },
      { max: 8000, band: "elevated" },
    ],
    reference: "Center of mass of the spectrum. Typical human voice 800-2500 Hz; high + high sharpness → vocal tension.",
  },
  {
    key: "perceptual_sharpness_mean",
    label: "Perceptual sharpness",
    decimals: 3,
    bands: [
      { max: 0.5, band: "normal" },
      { max: 1.5, band: "normal" },
      { max: 2.5, band: "borderline" },
      { max: 5, band: "elevated" },
    ],
    reference: "Psychoacoustic model (Aures). Typical Meyda range 0-4 acum. High = voice perceived as sharp/tense.",
  },
  {
    key: "perceptual_spread_mean",
    label: "Perceptual spread",
    decimals: 3,
    bands: [
      { max: 0.0001, band: "normal" },
      { max: 0.001, band: "normal" },
      { max: 0.005, band: "borderline" },
      { max: 0.05, band: "elevated" },
    ],
    reference: "Perceptual dispersion of spectral energy (Meyda). Support for evaluating vocal tension.",
  },
  {
    key: "energy_mean",
    label: "Mean energy (RMS)",
    decimals: 4,
    bands: [
      { max: 0.02, band: "elevated" },
      { max: 0.05, band: "borderline" },
      { max: 0.30, band: "normal" },
      { max: 1, band: "normal" },
    ],
    reference: "Average signal level. Very low = mic far away, low voice, or silence.",
  },
  {
    key: "energy_std",
    label: "Energy deviation",
    decimals: 4,
    bands: [
      { max: 0.010, band: "normal" },
      { max: 0.030, band: "normal" },
      { max: 0.060, band: "borderline" },
      { max: 1, band: "elevated" },
    ],
    reference: "Variability of energy. High + high shimmer → vocal stress.",
  },
  {
    key: "zcr_mean",
    label: "Zero-crossing rate",
    decimals: 1,
    bands: [
      { max: 30, band: "normal" },
      { max: 100, band: "normal" },
      { max: 200, band: "borderline" },
      { max: 500, band: "elevated" },
    ],
    reference: "Absolute zero-crossing count per 1024-sample frame (Meyda). High = more consonants/noise.",
  },
];

const BAND_STYLE: Record<Band, { dot: string; text: string; bar: string; label: string }> = {
  normal: {
    dot: "bg-emerald-400",
    text: "text-emerald-300",
    bar: "bg-emerald-500/60",
    label: "normal",
  },
  borderline: {
    dot: "bg-cyan-400",
    text: "text-cyan-300",
    bar: "bg-cyan-500/60",
    label: "attention",
  },
  elevated: {
    dot: "bg-amber-400",
    text: "text-amber-300",
    bar: "bg-amber-500/60",
    label: "elevated",
  },
  extreme: {
    dot: "bg-rose-400",
    text: "text-rose-300",
    bar: "bg-rose-500/60",
    label: "very elevated",
  },
};

function classifyBand(value: number, spec: FeatureSpec): Band {
  for (const b of spec.bands) {
    if (value <= b.max) return b.band;
  }
  return "extreme";
}

function formatValue(value: number, spec: FeatureSpec): string {
  if (!Number.isFinite(value)) return "—";
  const num =
    spec.unit === "%"
      ? `${(value * 100).toFixed(spec.decimals)}`
      : value.toFixed(spec.decimals);
  const unit = (spec.unit ?? "").replace(/^ /, " "); // non-breaking space so "1.30 w/s" doesn't wrap
  return `${num}${unit}`;
}

function FeatureRow({ spec, value }: { spec: FeatureSpec; value: number }) {
  const band = classifyBand(value, spec);
  const style = BAND_STYLE[band];

  // Build a horizontal range bar with band markers.
  // We use the spec.bands cumulative as the scale, capped at last band's max
  // (or twice the value if extreme).
  const lastBand = spec.bands[spec.bands.length - 1];
  const scaleMax =
    lastBand.max === 1
      ? Math.max(spec.bands[spec.bands.length - 2].max * 1.5, value * 1.2)
      : Math.max(lastBand.max, value * 1.05);

  const markerPct = Math.min(100, Math.max(0, (value / scaleMax) * 100));

  return (
    <div className="grid grid-cols-1 md:grid-cols-[1.3fr_1.1fr_1.4fr] gap-3 md:gap-5 py-3 border-b border-zinc-800/60 last:border-0">
      <div>
        <p className="text-sm font-medium text-zinc-100">{spec.label}</p>
        <p className="text-xs text-zinc-500 leading-relaxed mt-1">
          {spec.reference}
        </p>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <span className="font-mono tabular-nums text-base text-zinc-100 whitespace-nowrap">
          {formatValue(value, spec)}
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider whitespace-nowrap ${style.text} bg-zinc-800/50 border border-zinc-700/60`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
          {style.label}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <div className="relative flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden">
          {/* segmented background by band */}
          <div className="absolute inset-0 flex">
            {spec.bands.map((b, i) => {
              const prev = i === 0 ? 0 : spec.bands[i - 1].max;
              const segMax = Math.min(b.max, scaleMax);
              const widthPct = ((segMax - prev) / scaleMax) * 100;
              if (widthPct <= 0) return null;
              return (
                <div
                  key={i}
                  className={`${BAND_STYLE[b.band].bar} h-full opacity-30`}
                  style={{ width: `${widthPct}%` }}
                />
              );
            })}
          </div>
          {/* user value marker */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-zinc-50"
            style={{ left: `calc(${markerPct.toFixed(1)}% - 1px)` }}
          />
          <div
            className={`absolute -top-1 -bottom-1 w-2.5 rounded-full ring-2 ring-zinc-950 ${style.dot}`}
            style={{ left: `calc(${markerPct.toFixed(1)}% - 5px)` }}
          />
        </div>
      </div>
    </div>
  );
}

export function ClinicalDetailPanel({
  features,
}: {
  features: AcousticFeatures;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="w-full max-w-3xl">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/40 hover:bg-zinc-900/70 transition-colors px-5 py-4"
      >
        <span className="flex items-center gap-3">
          <div className="rounded-lg bg-cyan-500/10 p-2 border border-cyan-500/20">
            <Activity className="h-4 w-4 text-cyan-300" />
          </div>
          <span className="text-left">
            <span className="block text-sm font-semibold text-zinc-100">
              Clinical mode
            </span>
            <span className="block text-xs text-zinc-500 mt-0.5">
              Detail of the 12 acoustic features + reference bands
            </span>
          </span>
        </span>
        <span className="flex items-center gap-2 text-zinc-400">
          <span className="text-xs uppercase tracking-widest">
            {open ? "Close" : "View detail"}
          </span>
          {open ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </span>
      </button>

      {open && (
        <div className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/40 px-5 sm:px-6 py-5 card-in">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-zinc-800">
            <FileText className="h-4 w-4 text-cyan-400" />
            <p className="text-xs uppercase tracking-widest text-zinc-500 font-medium">
              Source: {features.source === "meyda" ? "Meyda 5.x" : "AnalyserNode (fallback)"} ·
              duration {features.duration_seconds.toFixed(1)}s
            </p>
          </div>
          <div className="hidden md:grid grid-cols-[1.3fr_1.1fr_1.4fr] gap-5 pb-2 mb-1 border-b border-zinc-800/60">
            <span className="text-[10px] uppercase tracking-widest text-zinc-500">
              Feature
            </span>
            <span className="text-[10px] uppercase tracking-widest text-zinc-500">
              Your value
            </span>
            <span className="text-[10px] uppercase tracking-widest text-zinc-500">
              Reference bands
            </span>
          </div>
          <div className="space-y-0">
            {FEATURES.map((spec) => {
              const value = features[spec.key] as number;
              return <FeatureRow key={spec.key} spec={spec} value={value} />;
            })}
          </div>
          <div className="mt-5 pt-4 border-t border-zinc-800 text-[11px] text-zinc-500 leading-relaxed">
            <span className="text-cyan-300 font-medium">How to read this:</span>{" "}
            The bar shows the feature's total range split into bands (green =
            normal, cyan = attention, amber = elevated, red = out of range).
            The white circle marks your value. The bands are based on
            speech-processing literature; they do not constitute a clinical
            diagnosis.
          </div>
        </div>
      )}
    </div>
  );
}
