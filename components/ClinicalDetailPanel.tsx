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

// Bandas alineadas con el system prompt de /api/analyze.
// Cada band se usa para colorear el indicador y posicionar el marcador.
const FEATURES: FeatureSpec[] = [
  {
    key: "shimmer_aprox",
    label: "Shimmer aproximado",
    decimals: 3,
    bands: [
      { max: 0.04, band: "normal" },
      { max: 0.10, band: "normal" },
      { max: 0.18, band: "borderline" },
      { max: 1, band: "elevated" },
    ],
    reference: "Variabilidad relativa de la amplitud frame a frame. Alto = inestabilidad fonatoria.",
  },
  {
    key: "pause_ratio",
    label: "Ratio de pausas",
    unit: "%",
    decimals: 0,
    bands: [
      { max: 0.15, band: "normal" },
      { max: 0.30, band: "normal" },
      { max: 0.45, band: "borderline" },
      { max: 1, band: "elevated" },
    ],
    reference: "% de frames con energía bajo el umbral. Alto + speech_rate bajo → fatiga / carga cognitiva.",
  },
  {
    key: "pitch_variability_aprox",
    label: "Variabilidad de prosodia",
    decimals: 3,
    bands: [
      { max: 0.05, band: "elevated" },
      { max: 0.10, band: "borderline" },
      { max: 0.20, band: "normal" },
      { max: 1, band: "normal" },
    ],
    reference: "Variabilidad relativa del centroide espectral. Bajo = monotonía, marcador de bajo ánimo (Quatieri 2012).",
  },
  {
    key: "speech_rate",
    label: "Velocidad del habla",
    unit: " pal/s",
    decimals: 2,
    bands: [
      { max: 1.2, band: "elevated" },
      { max: 2.0, band: "borderline" },
      { max: 3.0, band: "normal" },
      { max: 100, band: "normal" },
    ],
    reference: "Palabras por segundo. < 1.2 sugiere ritmo muy lento; en combinación con pausas altas indica fatiga.",
  },
  {
    key: "lexical_richness",
    label: "Riqueza léxica",
    decimals: 2,
    bands: [
      { max: 0.30, band: "elevated" },
      { max: 0.45, band: "borderline" },
      { max: 0.65, band: "normal" },
      { max: 1, band: "normal" },
    ],
    reference: "Palabras únicas / total. Marcador temprano de fluidez verbal (MIT CSAIL Framingham).",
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
    reference: "Cuán parecida a ruido es la voz. Alto + shimmer alto → carga respiratoria (Sonde Health 2024).",
  },
  {
    key: "spectral_centroid_mean",
    label: "Centroide espectral",
    unit: " Hz",
    decimals: 0,
    bands: [
      { max: 800, band: "borderline" },
      { max: 2500, band: "normal" },
      { max: 4000, band: "borderline" },
      { max: 8000, band: "elevated" },
    ],
    reference: "Centro de masa del espectro. Voz humana típica 800-2500 Hz; alto + sharpness alta → tensión vocal.",
  },
  {
    key: "perceptual_sharpness_mean",
    label: "Sharpness perceptual",
    decimals: 3,
    bands: [
      { max: 0.5, band: "normal" },
      { max: 1.5, band: "normal" },
      { max: 2.5, band: "borderline" },
      { max: 5, band: "elevated" },
    ],
    reference: "Modelo psicoacústico (Aures). Rango Meyda típico 0-4 acum. Alto = voz percibida como afilada/tensa.",
  },
  {
    key: "perceptual_spread_mean",
    label: "Spread perceptual",
    decimals: 3,
    bands: [
      { max: 0.0001, band: "normal" },
      { max: 0.001, band: "normal" },
      { max: 0.005, band: "borderline" },
      { max: 0.05, band: "elevated" },
    ],
    reference: "Dispersión perceptual de la energía espectral (Meyda). Soporte para evaluar tensión vocal.",
  },
  {
    key: "energy_mean",
    label: "Energía media (RMS)",
    decimals: 4,
    bands: [
      { max: 0.02, band: "elevated" },
      { max: 0.05, band: "borderline" },
      { max: 0.30, band: "normal" },
      { max: 1, band: "normal" },
    ],
    reference: "Volumen promedio de la señal. Muy bajo = mic lejos, voz baja, o silencio.",
  },
  {
    key: "energy_std",
    label: "Desviación de energía",
    decimals: 4,
    bands: [
      { max: 0.010, band: "normal" },
      { max: 0.030, band: "normal" },
      { max: 0.060, band: "borderline" },
      { max: 1, band: "elevated" },
    ],
    reference: "Variabilidad de la energía. Alto + shimmer alto → estrés vocal.",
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
    reference: "Conteo absoluto de cruces por cero por frame de 1024 muestras (Meyda). Alto = más consonantes/ruido.",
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
    label: "atención",
  },
  elevated: {
    dot: "bg-amber-400",
    text: "text-amber-300",
    bar: "bg-amber-500/60",
    label: "elevado",
  },
  extreme: {
    dot: "bg-rose-400",
    text: "text-rose-300",
    bar: "bg-rose-500/60",
    label: "muy elevado",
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
  const unit = (spec.unit ?? "").replace(/^ /, " "); // non-breaking space so "1.30 pal/s" doesn't wrap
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
              Modo clínico
            </span>
            <span className="block text-xs text-zinc-500 mt-0.5">
              Detalle de las 12 features acústicas + bandas de referencia
            </span>
          </span>
        </span>
        <span className="flex items-center gap-2 text-zinc-400">
          <span className="text-xs uppercase tracking-widest">
            {open ? "Cerrar" : "Ver detalle"}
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
              Fuente: {features.source === "meyda" ? "Meyda 5.x" : "AnalyserNode (fallback)"} ·
              duración {features.duration_seconds.toFixed(1)}s
            </p>
          </div>
          <div className="hidden md:grid grid-cols-[1.3fr_1.1fr_1.4fr] gap-5 pb-2 mb-1 border-b border-zinc-800/60">
            <span className="text-[10px] uppercase tracking-widest text-zinc-500">
              Feature
            </span>
            <span className="text-[10px] uppercase tracking-widest text-zinc-500">
              Tu valor
            </span>
            <span className="text-[10px] uppercase tracking-widest text-zinc-500">
              Bandas de referencia
            </span>
          </div>
          <div className="space-y-0">
            {FEATURES.map((spec) => {
              const value = features[spec.key] as number;
              return <FeatureRow key={spec.key} spec={spec} value={value} />;
            })}
          </div>
          <div className="mt-5 pt-4 border-t border-zinc-800 text-[11px] text-zinc-500 leading-relaxed">
            <span className="text-cyan-300 font-medium">Cómo leer:</span>{" "}
            La barra muestra el rango total de la feature dividido en bandas
            (verde = normal, cyan = atención, ámbar = elevado, rojo = fuera de
            rango). El círculo blanco marca tu valor. Las bandas se basan en
            literatura de procesamiento de habla; no constituyen diagnóstico
            clínico.
          </div>
        </div>
      )}
    </div>
  );
}
