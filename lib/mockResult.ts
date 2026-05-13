import type { AnalysisResult } from "./types";

export function buildMockResult(): AnalysisResult {
  const rand = (min: number, max: number) =>
    Math.floor(min + Math.random() * (max - min));

  return {
    mental_wellbeing: {
      score: rand(62, 88),
      indicators: {
        stress: "moderate",
        fatigue: "low",
        depression_risk: "minimal",
      },
      summary:
        "Your voice shows a stable pattern with mild markers of tension. Energy and prosody sit within a healthy range.",
      actionable_steps: [
        "Do 4 minutes of box breathing (4-4-4-4) before your next meeting.",
        "Schedule a visual break every 90 minutes for the next 4 hours.",
        "Hydrate: two glasses of water in the next 30 minutes.",
      ],
    },
    respiratory_voice: {
      score: rand(70, 92),
      summary:
        "Adequate respiratory capacity. Clear articulation and no signs of significant vocal fatigue.",
    },
    cognitive_performance: {
      score: rand(68, 90),
      summary:
        "Coherent and well-structured speech. Pace and pauses within the optimal processing range.",
    },
    cross_insights: [
      "Rich prosody and verbal fluency are favorable indicators of overall wellbeing.",
    ],
  };
}
