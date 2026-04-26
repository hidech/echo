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
        "Tu voz muestra un patrón estable con leves marcadores de tensión. La energía y prosodia están dentro de un rango saludable.",
      actionable_steps: [
        "Realiza 4 minutos de respiración cuadrada (4-4-4-4) antes de tu próxima reunión.",
        "Programa un descanso visual cada 90 minutos en las próximas 4 horas.",
        "Hidrátate: dos vasos de agua en los próximos 30 minutos.",
      ],
    },
    respiratory_voice: {
      score: rand(70, 92),
      summary:
        "Capacidad respiratoria adecuada. Articulación clara y sin signos de fatiga vocal significativa.",
    },
    cognitive_performance: {
      score: rand(68, 90),
      summary:
        "Discurso coherente y bien estructurado. Velocidad y pausas dentro del rango óptimo de procesamiento.",
    },
    cross_insights: [
      "La prosodia rica y la fluidez verbal son indicadores favorables de bienestar global.",
    ],
  };
}
