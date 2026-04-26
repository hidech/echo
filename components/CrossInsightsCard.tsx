"use client";

import { Sparkles } from "lucide-react";

export function CrossInsightsCard({ insights }: { insights: string[] }) {
  if (!insights || insights.length === 0) return null;
  return (
    <div
      className="w-full max-w-3xl rounded-2xl p-[1px] bg-gradient-to-r from-cyan-500 via-cyan-400 to-emerald-500 card-in"
      style={{ animationDelay: "300ms" }}
    >
      <div className="rounded-2xl bg-zinc-950/90 backdrop-blur-sm p-6 sm:p-7">
        <div className="flex items-center gap-2 mb-4">
          <div className="rounded-lg bg-gradient-to-br from-cyan-500/20 to-emerald-500/20 p-2 border border-cyan-500/30">
            <Sparkles className="h-4 w-4 text-cyan-300" />
          </div>
          <p className="text-sm font-semibold text-zinc-100 tracking-tight">
            Insights cruzados
          </p>
          <span className="text-[10px] uppercase tracking-widest text-cyan-400 ml-auto">
            Detectado por Echo
          </span>
        </div>
        <ul className="space-y-3">
          {insights.map((insight, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 text-sm text-zinc-200 leading-relaxed"
            >
              <span className="mt-2 h-1.5 w-1.5 rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 shrink-0" />
              <span>{insight}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
