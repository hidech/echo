"use client";

import type { MeydaFrame } from "@/lib/types";

const BAR_COUNT = 28;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export function Waveform({
  active,
  liveFrame,
}: {
  active: boolean;
  liveFrame?: MeydaFrame | null;
}) {
  // Map RMS to a 0..1 amplitude. With our 3x gain boost upstream, voice-level
  // RMS lands somewhere around 0.05..0.3 range. Map that to visible bar heights.
  const rms = liveFrame?.rms ?? 0;
  const amplitude = clamp(rms / 0.25, 0, 1);

  return (
    <div
      className="flex items-end justify-center gap-1.5 h-24 w-full max-w-md"
      aria-label={
        active
          ? `Nivel de señal: ${(amplitude * 100).toFixed(0)}%`
          : "Sin señal"
      }
    >
      {Array.from({ length: BAR_COUNT }).map((_, i) => {
        // Each bar has a different "shape" so the waveform isn't a flat block.
        // We use a sine-ish wave indexed by position, scaled by amplitude.
        const positional = 0.4 + 0.6 * Math.abs(Math.sin((i / BAR_COUNT) * Math.PI * 2 + i));
        const heightPct = active
          ? 8 + amplitude * positional * 88
          : 8 + ((i * 5) % 12);
        const isLive = active && amplitude > 0.02;
        return (
          <span
            key={i}
            className={
              isLive
                ? "w-1.5 rounded-full bg-gradient-to-t from-cyan-500 to-cyan-300 transition-all duration-100"
                : active
                ? "w-1.5 rounded-full bg-zinc-700 transition-all duration-200"
                : "w-1.5 rounded-full bg-zinc-800"
            }
            style={{
              height: `${heightPct.toFixed(1)}%`,
            }}
          />
        );
      })}
    </div>
  );
}
