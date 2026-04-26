"use client";

import type { MeydaFrame } from "@/lib/types";

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function MiniBar({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-2.5">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] uppercase tracking-widest text-zinc-500 font-medium">
          {label}
        </span>
        <span className="text-[10px] font-mono tabular-nums text-zinc-400">
          {hint}
        </span>
      </div>
      <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-cyan-500 to-cyan-300 transition-all duration-100 ease-out"
          style={{ width: `${value.toFixed(0)}%` }}
        />
      </div>
    </div>
  );
}

export function LiveFeaturesStrip({ frame }: { frame: MeydaFrame | null }) {
  const rms = frame?.rms ?? 0;
  const centroid = frame?.spectralCentroid ?? 0;
  const flatness = frame?.spectralFlatness ?? 0;

  // centroid is now in Hz (converted upstream in meydaCapture).
  // Voice spectral centroid typically lives in 500..3000 Hz; map that range to 0..100%.
  const energyPct = (clamp(rms, 0, 0.25) / 0.25) * 100;
  const pitchPct =
    centroid > 200
      ? (clamp(centroid - 500, 0, 2500) / 2500) * 100
      : 0;
  const clarityPct = (1 - clamp(flatness, 0, 0.5) / 0.5) * 100;

  return (
    <div className="grid grid-cols-3 gap-3 w-full max-w-md mt-6">
      <MiniBar label="Energía" value={energyPct} hint={rms.toFixed(3)} />
      <MiniBar
        label="Pitch"
        value={pitchPct}
        hint={centroid > 50 ? `${Math.round(centroid)}Hz` : "—"}
      />
      <MiniBar
        label="Claridad"
        value={clarityPct}
        hint={(1 - flatness).toFixed(2)}
      />
    </div>
  );
}
