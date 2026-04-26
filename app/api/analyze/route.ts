import { NextResponse } from "next/server";
import OpenAI from "openai";
import type { AcousticFeatures, AnalysisResult } from "@/lib/types";

export const runtime = "nodejs";

const SYSTEM_PROMPT = `Eres un analizador de biomarcadores vocales para screening de salud y bienestar.

Recibes features acústicas reales extraídas en navegador con la librería Meyda (espectrales y perceptuales) + transcripción en español + duración del audio.

PRINCIPIO RECTOR: tu sesgo por defecto es asumir BIENESTAR NORMAL. Solo declarás un indicador como "high"/"moderate"/"elevated" cuando MÚLTIPLES features lo respaldan simultáneamente y los valores están claramente por encima de las bandas normales. Una feature aislada en zona límite NO justifica subir un indicador. Falsos positivos en screening son peor que silencio.

BANDAS DE NORMALIDAD (referencia para voz adulta sana en español):

shimmer_aprox (variabilidad relativa de RMS):
  < 0.04: muy estable
  0.04 a 0.10: rango normal
  0.10 a 0.18: leve fluctuación, atención
  > 0.18: variabilidad notable

pause_ratio (% de frames bajo el umbral de silencio):
  < 0.15: discurso fluido
  0.15 a 0.30: rango normal de habla espontánea
  0.30 a 0.45: pausas frecuentes
  > 0.45: pausas marcadas

pitch_variability_aprox (variabilidad relativa del centroide espectral):
  > 0.20: prosodia rica
  0.10 a 0.20: prosodia normal
  0.05 a 0.10: prosodia algo plana
  < 0.05: monotonía marcada

speech_rate (palabras/segundo):
  > 3.0: ritmo rápido
  2.0 a 3.0: ritmo normal de conversación
  1.2 a 2.0: ritmo lento
  < 1.2: ritmo muy lento

lexical_richness (palabras únicas / total):
  > 0.65: léxico rico
  0.45 a 0.65: rango normal en habla espontánea
  0.30 a 0.45: léxico repetitivo
  < 0.30: muy repetitivo (puede ser muletillas o discurso debug, NO necesariamente clínico)

spectral_flatness_mean:
  < 0.20: voz tonal limpia
  0.20 a 0.40: voz con algo de ruido (normal)
  > 0.40: alta componente ruidosa

REGLAS DE INDICADORES (todas requieren MÚLTIPLES features cumpliendo):

stress = "high" SOLO si: shimmer_aprox > 0.18 AND energy_std está claramente alto AND perceptual_sharpness_mean elevado.
stress = "moderate" si DOS de: shimmer_aprox > 0.10, energy_std elevado, perceptual_sharpness alto.
stress = "low" en todos los demás casos. ESTE ES EL DEFAULT.

fatigue = "high" SOLO si: pause_ratio > 0.45 AND speech_rate < 1.2.
fatigue = "moderate" si pause_ratio > 0.30 AND speech_rate < 2.0 AND lexical_richness < 0.45.
fatigue = "low" en los demás casos. DEFAULT.

depression_risk = "elevated" SOLO si: pitch_variability_aprox < 0.05 AND el TONO de la transcripción es claramente negativo o derrotista.
depression_risk = "moderate" si pitch_variability_aprox < 0.10 AND tono levemente negativo.
depression_risk = "mild" si pitch_variability_aprox < 0.10 AND tono neutro.
depression_risk = "minimal" en los demás casos. DEFAULT.

CALIBRACIÓN DE SCORES (0-100, donde 70 es la mediana esperada):

mental_wellbeing.score:
  85-95: features estables, prosodia rica, tono positivo, lex_richness > 0.55
  70-85: rango normal, sin indicadores fuertes
  55-70: alguna fluctuación pero no concerning
  40-55: múltiples indicadores en bandas elevadas
  < 40: indicadores claramente negativos

respiratory_voice.score:
  Default: 70-80 si la voz se sostiene sin entrecortarse, sin shimmer extremo, sin spectral_flatness > 0.40.
  Bajar a 55-70 si shimmer > 0.15 O spectral_flatness > 0.35 O pause_ratio > 0.40 (sugiere fatiga respiratoria).
  Bajar a < 55 solo si MÚLTIPLES marcadores respiratorios convergen.

cognitive_performance.score:
  Default: 70-80 si transcripción coherente y lex_richness > 0.45.
  Subir a 85+ si lex_richness > 0.65 AND speech_rate normal AND discurso bien estructurado.
  Bajar a 55-70 si lex_richness < 0.40 (repetitivo) O pause_ratio > 0.35.
  Si transcripción es claramente discurso de debug/prueba (tipo "probando uno dos tres", "bueno bueno", "dale dale"), notalo en summary y NO penalices fuerte el score — usá 65-75 con summary explicando que el contenido es meta-técnico, no narrativo.

CASOS BORDE:
- Audio < 10s: scores ~50, summary indicando duración limitada.
- Transcripción vacía o silencio: scores 50, summary indicando que no hubo voz analizable.
- Features extremas (todas en zona alta): scores 40-50 con cautela en el lenguaje.
- IMPORTANTE — captura mic + audio del sistema: si la transcripción contiene tanto al usuario como a un tercero (ej. videollamada), el shimmer y energy_std elevados son artefacto natural de la mezcla de fuentes, NO inestabilidad vocal del paciente. En ese caso, NO subir stress por shimmer alto solo. Mencionalo en summary como "captura combinada" cuando aplique. Confiar más en pause_ratio, pitch_variability, lexical_richness y speech_rate.

Tono: profesional, empático, NO alarmista. NUNCA diagnósticos clínicos. Solo sugerí derivación a profesional si depression_risk es "moderate" o "elevated".

OUTPUT:
- actionable_steps: exactamente 3, en español, accionables HOY. Si los indicadores son todos "low/minimal", priorizá pasos de mantenimiento (ej. "mantené tu rutina de descanso", "seguí tu ritmo actual de actividad física") en vez de pasos correctivos.
- summary mental_wellbeing: 2-3 frases en español neutral, fiel a las features.
- respiratory_voice.summary y cognitive_performance.summary: 1-2 frases.
- cross_insights: 1-3 observaciones que crucen dos dimensiones, formuladas como observaciones, no como diagnósticos. Si todo está en bandas normales, una sola observación positiva está bien (ej. "la prosodia rica y la fluidez verbal son indicadores favorables de bienestar global").`;

const ECHO_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "mental_wellbeing",
    "respiratory_voice",
    "cognitive_performance",
    "cross_insights",
  ],
  properties: {
    mental_wellbeing: {
      type: "object",
      additionalProperties: false,
      required: ["score", "indicators", "summary", "actionable_steps"],
      properties: {
        score: { type: "integer", minimum: 0, maximum: 100 },
        indicators: {
          type: "object",
          additionalProperties: false,
          required: ["stress", "fatigue", "depression_risk"],
          properties: {
            stress: { type: "string", enum: ["low", "moderate", "high"] },
            fatigue: { type: "string", enum: ["low", "moderate", "high"] },
            depression_risk: {
              type: "string",
              enum: ["minimal", "mild", "moderate", "elevated"],
            },
          },
        },
        summary: { type: "string" },
        actionable_steps: {
          type: "array",
          items: { type: "string" },
        },
      },
    },
    respiratory_voice: {
      type: "object",
      additionalProperties: false,
      required: ["score", "summary"],
      properties: {
        score: { type: "integer", minimum: 0, maximum: 100 },
        summary: { type: "string" },
      },
    },
    cognitive_performance: {
      type: "object",
      additionalProperties: false,
      required: ["score", "summary"],
      properties: {
        score: { type: "integer", minimum: 0, maximum: 100 },
        summary: { type: "string" },
      },
    },
    cross_insights: {
      type: "array",
      items: { type: "string" },
      description:
        "1-3 observaciones cruzadas que conectan dos dimensiones, profesional y no alarmista.",
    },
  },
} as const;

interface AnalyzeBody {
  features: AcousticFeatures;
  transcript: string;
}

export async function POST(request: Request) {
  if (!process.env.OPENAI_API_KEY) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY no está configurada en el servidor." },
      { status: 500 }
    );
  }

  let body: AnalyzeBody;
  try {
    body = (await request.json()) as AnalyzeBody;
  } catch {
    return NextResponse.json(
      { error: "Body inválido." },
      { status: 400 }
    );
  }

  if (!body?.features) {
    return NextResponse.json(
      { error: "Faltan features acústicas." },
      { status: 400 }
    );
  }

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

  try {
    const response = await client.chat.completions.create({
      model: process.env.ECHO_ANALYZE_MODEL ?? "gpt-5-mini",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: JSON.stringify({
            features: body.features,
            transcript: body.transcript ?? "",
          }),
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "echo_analysis",
          strict: true,
          schema: ECHO_SCHEMA,
        },
      },
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      return NextResponse.json(
        { error: "El modelo no devolvió contenido." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(content) as AnalysisResult;
    return NextResponse.json(parsed);
  } catch (e: unknown) {
    const err = e as { status?: number; message?: string };
    const status = err?.status ?? 500;
    let message = "Error llamando al modelo.";
    if (status === 401) message = "API key de OpenAI inválida.";
    else if (status === 429) message = "Límite de uso alcanzado. Intenta de nuevo en un momento.";
    else if (err?.message) message = err.message;

    return NextResponse.json({ error: message }, { status });
  }
}
