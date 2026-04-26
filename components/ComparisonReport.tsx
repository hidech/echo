"use client";

import { useState } from "react";
import {
  Brain,
  Wind,
  Sparkles,
  CheckCircle2,
  ArrowUp,
  ArrowDown,
  Minus,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Trash2,
  Quote,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CrossInsightsCard } from "@/components/CrossInsightsCard";
import type { AcousticFeatures, AnalysisResult } from "@/lib/types";

type DimensionKey = "mental" | "respiratory" | "cognitive";

interface ProfileSide {
  label: string;
  result: AnalysisResult;
  features: AcousticFeatures;
  transcript: string;
  savedAt?: number;
}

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

function scoreColor(score: number) {
  if (score >= 80) return "text-emerald-300";
  if (score >= 60) return "text-cyan-300";
  if (score >= 40) return "text-amber-300";
  return "text-rose-300";
}

function delta(current: number, saved: number) {
  const value = current - saved;
  if (value > 0) {
    return {
      value,
      sign: "up" as const,
      color: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
      label: `+${value} ↑`,
    };
  }
  if (value < 0) {
    return {
      value,
      sign: "down" as const,
      color: "bg-rose-500/10 text-rose-300 border-rose-500/20",
      label: `${value} ↓`,
    };
  }
  return {
    value: 0,
    sign: "flat" as const,
    color: "bg-zinc-800/60 text-zinc-400 border-zinc-700",
    label: "Sin cambio",
  };
}

function truncateLabel(label: string, max = 14) {
  if (label.length <= max) return { display: label, full: label };
  return { display: `${label.slice(0, max - 1)}…`, full: label };
}

const DIMENSIONS: {
  key: DimensionKey;
  title: string;
  Icon: typeof Brain;
  delayMs: number;
}[] = [
  { key: "mental", title: "Bienestar mental", Icon: Brain, delayMs: 0 },
  { key: "respiratory", title: "Salud respiratoria", Icon: Wind, delayMs: 120 },
  { key: "cognitive", title: "Desempeño cognitivo", Icon: Sparkles, delayMs: 240 },
];

function getScore(result: AnalysisResult, key: DimensionKey) {
  if (key === "mental") return result.mental_wellbeing.score;
  if (key === "respiratory") return result.respiratory_voice.score;
  return result.cognitive_performance.score;
}

function getSummary(result: AnalysisResult, key: DimensionKey) {
  if (key === "mental") return result.mental_wellbeing.summary;
  if (key === "respiratory") return result.respiratory_voice.summary;
  return result.cognitive_performance.summary;
}

function HeroCard({
  dimension,
  saved,
  current,
}: {
  dimension: (typeof DIMENSIONS)[number];
  saved: ProfileSide;
  current: ProfileSide;
}) {
  const { Icon, title, delayMs } = dimension;
  const savedScore = getScore(saved.result, dimension.key);
  const currentScore = getScore(current.result, dimension.key);
  const d = delta(currentScore, savedScore);
  const savedTrunc = truncateLabel(saved.label, 12);
  const currentTrunc = truncateLabel(current.label, 12);

  return (
    <div
      className="card-in rounded-2xl border border-cyan-500/25 bg-zinc-950/60 backdrop-blur-sm shadow-lg shadow-cyan-500/5 p-6"
      style={{ animationDelay: `${delayMs}ms` }}
    >
      <div className="flex items-center gap-2 mb-5">
        <div className="rounded-lg bg-cyan-500/10 p-2 border border-cyan-500/20">
          <Icon className="h-4 w-4 text-cyan-300" />
        </div>
        <p className="text-sm font-semibold text-zinc-100 tracking-tight">
          {title}
        </p>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        <div className="flex flex-col items-center text-center min-w-0">
          <span
            className={`text-5xl font-semibold tabular-nums ${scoreColor(savedScore)}`}
          >
            {savedScore}
          </span>
          <span
            className="mt-2 text-xs text-zinc-500 truncate max-w-full"
            title={savedTrunc.full}
          >
            {savedTrunc.display}
          </span>
        </div>
        <div className="h-16 w-px bg-zinc-800" aria-hidden="true" />
        <div className="flex flex-col items-center text-center min-w-0">
          <span
            className={`text-5xl font-semibold tabular-nums ${scoreColor(currentScore)}`}
          >
            {currentScore}
          </span>
          <span
            className="mt-2 text-xs text-zinc-500 truncate max-w-full"
            title={currentTrunc.full}
          >
            {currentTrunc.display}
          </span>
        </div>
      </div>

      <div className="mt-5 flex justify-center">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${d.color}`}
          aria-label={`Diferencia: ${d.label}`}
        >
          {d.sign === "up" && <ArrowUp className="h-3 w-3" />}
          {d.sign === "down" && <ArrowDown className="h-3 w-3" />}
          {d.sign === "flat" && <Minus className="h-3 w-3" />}
          {d.sign === "flat" ? "Sin cambio" : `${d.value > 0 ? "+" : ""}${d.value} pts`}
        </span>
      </div>
    </div>
  );
}

function MentalIndicators({
  result,
}: {
  result: AnalysisResult;
}) {
  const ind = result.mental_wellbeing.indicators;
  return (
    <div className="flex flex-wrap gap-1.5">
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${indicatorTone[ind.stress]}`}
      >
        Estrés: {indicatorLabel[ind.stress]}
      </span>
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${indicatorTone[ind.fatigue]}`}
      >
        Fatiga: {indicatorLabel[ind.fatigue]}
      </span>
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${indicatorTone[ind.depression_risk]}`}
      >
        Ánimo: {indicatorLabel[ind.depression_risk]}
      </span>
    </div>
  );
}

function ProfileColumn({
  profile,
  dimensionKey,
}: {
  profile: ProfileSide;
  dimensionKey: DimensionKey;
}) {
  const score = getScore(profile.result, dimensionKey);
  const summary = getSummary(profile.result, dimensionKey);
  const truncated = truncateLabel(profile.label, 22);

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
      <div className="flex items-start justify-between gap-3">
        <p
          className="text-sm font-semibold text-zinc-100 truncate"
          title={truncated.full}
        >
          {truncated.display}
        </p>
        <span
          className={`text-3xl font-semibold tabular-nums leading-none ${scoreColor(score)}`}
        >
          {score}
        </span>
      </div>
      <div className="h-px w-full bg-zinc-800" />
      {dimensionKey === "mental" ? (
        <>
          <MentalIndicators result={profile.result} />
          <p className="text-sm text-zinc-400 leading-relaxed">{summary}</p>
          <div className="space-y-2 pt-2 border-t border-zinc-800">
            <p className="text-xs uppercase tracking-wider text-zinc-500 font-medium">
              Acciones recomendadas
            </p>
            <ul className="space-y-2">
              {profile.result.mental_wellbeing.actionable_steps.map((step, i) => (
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
        </>
      ) : (
        <p className="text-sm text-zinc-400 leading-relaxed">{summary}</p>
      )}
    </div>
  );
}

function DimensionRow({
  dimension,
  saved,
  current,
}: {
  dimension: (typeof DIMENSIONS)[number];
  saved: ProfileSide;
  current: ProfileSide;
}) {
  const { Icon, title, delayMs } = dimension;
  return (
    <div
      className="card-in w-full rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 sm:p-7"
      style={{ animationDelay: `${delayMs}ms` }}
    >
      <div className="flex items-center gap-2 mb-5">
        <div className="rounded-lg bg-cyan-500/10 p-2 border border-cyan-500/20">
          <Icon className="h-4 w-4 text-cyan-300" />
        </div>
        <h3 className="text-base font-semibold text-zinc-100 tracking-tight">
          {title}
        </h3>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <ProfileColumn profile={saved} dimensionKey={dimension.key} />
        <ProfileColumn profile={current} dimensionKey={dimension.key} />
      </div>
    </div>
  );
}

function CrossInsightsSection({
  saved,
  current,
}: {
  saved: ProfileSide;
  current: ProfileSide;
}) {
  const savedInsights = saved.result.cross_insights ?? [];
  const currentInsights = current.result.cross_insights ?? [];
  const savedHas = savedInsights.length > 0;
  const currentHas = currentInsights.length > 0;

  if (!savedHas && !currentHas) return null;

  return (
    <div className="w-full flex flex-col gap-3">
      <p className="text-xs uppercase tracking-widest text-cyan-400 font-semibold">
        Insights cruzados de cada perfil
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
        <ProfileInsights label={saved.label} insights={savedInsights} />
        <ProfileInsights label={current.label} insights={currentInsights} />
      </div>
    </div>
  );
}

function ProfileInsights({
  label,
  insights,
}: {
  label: string;
  insights: string[];
}) {
  const truncated = truncateLabel(label, 28);
  if (insights.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/20 p-6 flex flex-col items-start gap-2">
        <p className="text-xs uppercase tracking-widest text-zinc-500" title={truncated.full}>
          {truncated.display}
        </p>
        <p className="text-sm text-zinc-500">
          Sin insights cruzados disponibles.
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs uppercase tracking-widest text-zinc-400" title={truncated.full}>
        {truncated.display}
      </p>
      <CrossInsightsCard insights={insights} />
    </div>
  );
}

function TranscriptsSection({
  saved,
  current,
}: {
  saved: ProfileSide;
  current: ProfileSide;
}) {
  const [open, setOpen] = useState(false);
  const savedHas = saved.transcript.trim().length > 0;
  const currentHas = current.transcript.trim().length > 0;
  if (!savedHas && !currentHas) return null;

  return (
    <div className="w-full flex flex-col items-center gap-4">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setOpen((v) => !v)}
        className="rounded-full"
      >
        {open ? (
          <ChevronUp className="h-4 w-4" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}
        {open ? "Ocultar transcripciones" : "Ver transcripciones"}
      </Button>
      {open && (
        <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          {savedHas && (
            <TranscriptCard label={saved.label} transcript={saved.transcript} />
          )}
          {currentHas && (
            <TranscriptCard label={current.label} transcript={current.transcript} />
          )}
        </div>
      )}
    </div>
  );
}

function TranscriptCard({
  label,
  transcript,
}: {
  label: string;
  transcript: string;
}) {
  const truncated = truncateLabel(label, 28);
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
      <div className="flex items-center gap-2 mb-3">
        <Quote className="h-4 w-4 text-cyan-400" />
        <p
          className="text-xs uppercase tracking-widest text-zinc-500 font-medium truncate"
          title={truncated.full}
        >
          {truncated.display}
        </p>
      </div>
      <p className="text-zinc-300 leading-relaxed text-sm">{transcript}</p>
    </div>
  );
}

export function ComparisonReport({
  current,
  saved,
  onClose,
  onClearSaved,
  onReset,
}: {
  current: ProfileSide;
  saved: ProfileSide;
  onClose: () => void;
  onClearSaved: () => void;
  onReset: () => void;
}) {
  const savedTime = saved.savedAt
    ? new Date(saved.savedAt).toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  const subtitle = savedTime
    ? `${saved.label} (${savedTime}) vs ${current.label}`
    : `${saved.label} vs ${current.label}`;

  return (
    <div className="w-full flex flex-col items-center gap-10">
      <div className="text-center max-w-2xl">
        <p className="text-xs uppercase tracking-widest text-cyan-400 mb-2">
          Comparación de perfiles
        </p>
        <h2 className="text-3xl sm:text-4xl font-semibold text-zinc-50 mb-3">
          Dos voces, dos perfiles
        </h2>
        <p
          className="text-zinc-400 text-sm"
          aria-label={`Comparación entre ${saved.label} y ${current.label}`}
        >
          {subtitle}
        </p>
      </div>

      <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-5">
        {DIMENSIONS.map((dim) => (
          <HeroCard
            key={dim.key}
            dimension={dim}
            saved={saved}
            current={current}
          />
        ))}
      </div>

      <div className="w-full flex flex-col gap-6">
        {DIMENSIONS.map((dim) => (
          <DimensionRow
            key={dim.key}
            dimension={dim}
            saved={saved}
            current={current}
          />
        ))}
      </div>

      <CrossInsightsSection saved={saved} current={current} />

      <TranscriptsSection saved={saved} current={current} />

      <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
        <Button variant="secondary" onClick={onClose} className="rounded-full">
          Volver a reporte único
        </Button>
        <Button variant="ghost" onClick={onClearSaved} className="rounded-full">
          <Trash2 className="h-4 w-4" />
          Borrar perfil guardado
        </Button>
        <Button variant="ghost" onClick={onReset} className="rounded-full">
          <RotateCcw className="h-4 w-4" />
          Nueva sesión
        </Button>
      </div>
    </div>
  );
}
