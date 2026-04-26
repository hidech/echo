"use client";

import { useMemo } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { TrendingUp } from "lucide-react";
import type { AnalysisResult } from "@/lib/types";

const LABELS = ["Lun", "Mar", "Mié", "Jue", "Hoy"];

function clamp(v: number) {
  return Math.max(40, Math.min(100, Math.round(v)));
}

function buildHistory(result: AnalysisResult) {
  const m = result.mental_wellbeing.score;
  const r = result.respiratory_voice.score;
  const c = result.cognitive_performance.score;

  // Plausible history that drifts toward the current scores.
  const drift = (target: number, idx: number, salt: number) => {
    const offset = (4 - idx) * 3;
    const noise = ((idx * 13 + salt * 7) % 11) - 5;
    return clamp(target - offset + noise);
  };

  return LABELS.map((day, i) =>
    i === 4
      ? { day, mental: m, respiratory: r, cognitive: c }
      : {
          day,
          mental: drift(m, i, 1),
          respiratory: drift(r, i, 2),
          cognitive: drift(c, i, 3),
        }
  );
}

const TOOLTIP_STYLE = {
  background: "#0a0a0b",
  border: "1px solid #27272a",
  borderRadius: 10,
  color: "#f4f4f5",
  fontSize: 12,
};

export function EvolutionChart({ result }: { result: AnalysisResult }) {
  const data = useMemo(() => buildHistory(result), [result]);
  return (
    <Card
      className="card-in w-full max-w-3xl"
      style={{ animationDelay: "480ms" }}
    >
      <CardHeader>
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-cyan-500/10 p-2 border border-cyan-500/20">
            <TrendingUp className="h-4 w-4 text-cyan-300" />
          </div>
          <CardTitle>Tu evolución (últimos 5 días)</CardTitle>
        </div>
        <CardDescription className="mt-2">
          Datos históricos simulados — Echo recurrente desbloquea esta vista.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={data}
              margin={{ top: 8, right: 16, bottom: 8, left: -16 }}
            >
              <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
              <XAxis
                dataKey="day"
                stroke="#52525b"
                tick={{ fill: "#a1a1aa", fontSize: 12 }}
                axisLine={{ stroke: "#27272a" }}
                tickLine={{ stroke: "#27272a" }}
              />
              <YAxis
                stroke="#52525b"
                tick={{ fill: "#a1a1aa", fontSize: 12 }}
                domain={[40, 100]}
                axisLine={{ stroke: "#27272a" }}
                tickLine={{ stroke: "#27272a" }}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: "#a1a1aa" }}
                cursor={{ stroke: "#3f3f46", strokeDasharray: "3 3" }}
              />
              <Legend
                wrapperStyle={{ fontSize: 12, color: "#a1a1aa" }}
                iconType="circle"
              />
              <Line
                type="monotone"
                dataKey="mental"
                stroke="#22d3ee"
                strokeWidth={2}
                dot={{ r: 3, fill: "#22d3ee" }}
                activeDot={{ r: 5 }}
                name="Mental"
              />
              <Line
                type="monotone"
                dataKey="respiratory"
                stroke="#34d399"
                strokeWidth={2}
                dot={{ r: 3, fill: "#34d399" }}
                activeDot={{ r: 5 }}
                name="Respiratoria"
              />
              <Line
                type="monotone"
                dataKey="cognitive"
                stroke="#fbbf24"
                strokeWidth={2}
                dot={{ r: 3, fill: "#fbbf24" }}
                activeDot={{ r: 5 }}
                name="Cognitiva"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
