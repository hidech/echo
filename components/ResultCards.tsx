"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Brain, Wind, Sparkles, CheckCircle2, Info } from "lucide-react";
import type { AcousticFeatures, AnalysisResult } from "@/lib/types";

const indicatorTone: Record<string, string> = {
  low: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  minimal: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  mild: "bg-cyan-500/10 text-cyan-300 border-cyan-500/20",
  moderate: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  high: "bg-rose-500/10 text-rose-300 border-rose-500/20",
  elevated: "bg-rose-500/10 text-rose-300 border-rose-500/20",
};

const indicatorLabel: Record<string, string> = {
  low: "Bajo",
  minimal: "Mínimo",
  mild: "Leve",
  moderate: "Moderado",
  high: "Alto",
  elevated: "Elevado",
};

const CLINICAL_TEXT = {
  mental:
    "Pacientes con depresión muestran prosodia más plana y ratio de pausas elevado. Quatieri et al. en MIT Lincoln Lab (INTERSPEECH 2012) demostraron que el control motor laríngeo se altera por cambios en ganglios basales. Echo mide esto vía variabilidad de F0 y energía.",
  respiratory:
    "La fonación depende del flujo de aire. Shimmer alto y pausas anormales correlacionan con disnea y obstrucción de vía aérea. Sonde Health validó esta categoría con 1.2 millones de muestras de voz publicadas en Frontiers in Psychiatry, 2024.",
  cognitive:
    "La fluidez verbal y riqueza léxica decaen antes que los síntomas visibles de deterioro cognitivo. MIT CSAIL, en colaboración con la cohorte Framingham, identifica estos marcadores como predictores tempranos.",
} as const;

function scoreColor(score: number) {
  if (score >= 80) return "text-emerald-300";
  if (score >= 60) return "text-cyan-300";
  if (score >= 40) return "text-amber-300";
  return "text-rose-300";
}

function Pill({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${tone}`}
    >
      {children}
    </span>
  );
}

function FeatureRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-xs py-1 border-b border-zinc-800/60 last:border-0">
      <span className="text-zinc-400">{label}</span>
      <span className="font-mono tabular-nums text-zinc-200">{value}</span>
    </div>
  );
}

interface CategoryFeatureRow {
  label: string;
  value: string;
}

function MetricsPopoverContent({
  rows,
  clinicalText,
  source,
}: {
  rows: CategoryFeatureRow[];
  clinicalText: string;
  source: "meyda" | "manual";
}) {
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-[10px] uppercase tracking-widest text-cyan-400 font-semibold">
            Cómo lo medimos
          </p>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
              source === "meyda"
                ? "bg-cyan-500/10 text-cyan-300"
                : "bg-amber-500/10 text-amber-300"
            }`}
          >
            {source === "meyda" ? "Meyda" : "fallback"}
          </span>
        </div>
        <div className="space-y-0">
          {rows.map((r) => (
            <FeatureRow key={r.label} label={r.label} value={r.value} />
          ))}
        </div>
      </div>
      <div className="pt-3 border-t border-zinc-800">
        <p className="text-[10px] uppercase tracking-widest text-cyan-400 font-semibold mb-2">
          Lógica clínica
        </p>
        <p className="text-xs text-zinc-300 leading-relaxed">{clinicalText}</p>
      </div>
    </div>
  );
}

function InfoTrigger() {
  return (
    <PopoverTrigger asChild>
      <button
        type="button"
        aria-label="Cómo se calcula este score"
        className="inline-flex items-center justify-center rounded-md p-1 text-zinc-500 hover:text-cyan-300 hover:bg-zinc-800/60 transition-colors"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
    </PopoverTrigger>
  );
}

function buildMentalRows(f: AcousticFeatures): CategoryFeatureRow[] {
  return [
    {
      label: "Variabilidad de F0 (proxy)",
      value: f.pitch_variability_aprox.toFixed(3),
    },
    {
      label: "Ratio de pausas",
      value: `${Math.round(f.pause_ratio * 100)}%`,
    },
    {
      label: "Shimmer (var. amplitud)",
      value: f.shimmer_aprox.toFixed(3),
    },
    {
      label: "Velocidad del habla",
      value: `${f.speech_rate.toFixed(1)} pal/s`,
    },
  ];
}

function buildRespiratoryRows(f: AcousticFeatures): CategoryFeatureRow[] {
  return [
    {
      label: "Spectral flatness",
      value: f.spectral_flatness_mean.toFixed(3),
    },
    {
      label: "Spectral rolloff",
      value: `${Math.round(f.spectral_rolloff_mean)} Hz`,
    },
    {
      label: "Energy mean",
      value: f.energy_mean.toFixed(3),
    },
    {
      label: "Duración total",
      value: `${f.duration_seconds.toFixed(1)}s`,
    },
  ];
}

function buildCognitiveRows(f: AcousticFeatures): CategoryFeatureRow[] {
  return [
    {
      label: "Velocidad del habla",
      value: `${f.speech_rate.toFixed(1)} pal/s`,
    },
    {
      label: "Riqueza léxica",
      value: f.lexical_richness.toFixed(2),
    },
    {
      label: "Ratio de pausas",
      value: `${Math.round(f.pause_ratio * 100)}%`,
    },
    {
      label: "Spectral centroid",
      value: `${Math.round(f.spectral_centroid_mean)} Hz`,
    },
  ];
}

export function ResultCards({
  result,
  features,
}: {
  result: AnalysisResult;
  features: AcousticFeatures;
}) {
  const { mental_wellbeing, respiratory_voice, cognitive_performance } = result;
  const source = features.source;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 w-full">
      <Card className="card-in" style={{ animationDelay: "0ms" }}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-cyan-500/10 p-2 border border-cyan-500/20">
                <Brain className="h-4 w-4 text-cyan-300" />
              </div>
              <CardTitle>Bienestar mental</CardTitle>
              <Popover>
                <InfoTrigger />
                <PopoverContent>
                  <MetricsPopoverContent
                    rows={buildMentalRows(features)}
                    clinicalText={CLINICAL_TEXT.mental}
                    source={source}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <span
              className={`text-3xl font-semibold tabular-nums ${scoreColor(
                mental_wellbeing.score
              )}`}
            >
              {mental_wellbeing.score}
            </span>
          </div>
          <Progress value={mental_wellbeing.score} className="mt-2" />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <Pill tone={indicatorTone[mental_wellbeing.indicators.stress]}>
              Estrés: {indicatorLabel[mental_wellbeing.indicators.stress]}
            </Pill>
            <Pill tone={indicatorTone[mental_wellbeing.indicators.fatigue]}>
              Fatiga: {indicatorLabel[mental_wellbeing.indicators.fatigue]}
            </Pill>
            <Pill
              tone={indicatorTone[mental_wellbeing.indicators.depression_risk]}
            >
              Ánimo:{" "}
              {indicatorLabel[mental_wellbeing.indicators.depression_risk]}
            </Pill>
          </div>
          <CardDescription>{mental_wellbeing.summary}</CardDescription>
          <div className="space-y-2 pt-2 border-t border-zinc-800">
            <p className="text-xs uppercase tracking-wider text-zinc-500 font-medium">
              Acciones recomendadas
            </p>
            <ul className="space-y-2">
              {mental_wellbeing.actionable_steps.map((step, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2 text-sm text-zinc-300"
                >
                  <CheckCircle2 className="h-4 w-4 text-cyan-400 mt-0.5 shrink-0" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>

      <Card className="card-in" style={{ animationDelay: "120ms" }}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-cyan-500/10 p-2 border border-cyan-500/20">
                <Wind className="h-4 w-4 text-cyan-300" />
              </div>
              <CardTitle>Salud respiratoria</CardTitle>
              <Popover>
                <InfoTrigger />
                <PopoverContent>
                  <MetricsPopoverContent
                    rows={buildRespiratoryRows(features)}
                    clinicalText={CLINICAL_TEXT.respiratory}
                    source={source}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <span
              className={`text-3xl font-semibold tabular-nums ${scoreColor(
                respiratory_voice.score
              )}`}
            >
              {respiratory_voice.score}
            </span>
          </div>
          <Progress value={respiratory_voice.score} className="mt-2" />
        </CardHeader>
        <CardContent>
          <CardDescription>{respiratory_voice.summary}</CardDescription>
        </CardContent>
      </Card>

      <Card className="card-in" style={{ animationDelay: "240ms" }}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="rounded-lg bg-cyan-500/10 p-2 border border-cyan-500/20">
                <Sparkles className="h-4 w-4 text-cyan-300" />
              </div>
              <CardTitle>Desempeño cognitivo</CardTitle>
              <Popover>
                <InfoTrigger />
                <PopoverContent>
                  <MetricsPopoverContent
                    rows={buildCognitiveRows(features)}
                    clinicalText={CLINICAL_TEXT.cognitive}
                    source={source}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <span
              className={`text-3xl font-semibold tabular-nums ${scoreColor(
                cognitive_performance.score
              )}`}
            >
              {cognitive_performance.score}
            </span>
          </div>
          <Progress value={cognitive_performance.score} className="mt-2" />
        </CardHeader>
        <CardContent>
          <CardDescription>{cognitive_performance.summary}</CardDescription>
        </CardContent>
      </Card>
    </div>
  );
}
