import { NextResponse } from "next/server";
import OpenAI from "openai";
import type { AcousticFeatures, AnalysisResult } from "@/lib/types";

export const runtime = "nodejs";

const SYSTEM_PROMPT = `You are a vocal biomarker analyzer for health and wellbeing screening.

You receive real acoustic features extracted in the browser with the Meyda library (spectral and perceptual) + an English transcript + audio duration.

GUIDING PRINCIPLE: your default bias is to assume NORMAL WELLBEING. You only flag an indicator as "high"/"moderate"/"elevated" when MULTIPLE features support it simultaneously and the values are clearly above the normal bands. A single feature in a borderline zone does NOT justify raising an indicator. False positives in screening are worse than silence.

NORMALITY BANDS (reference for healthy adult voice in English):

shimmer_aprox (relative variability of RMS):
  < 0.04: very stable
  0.04 to 0.10: normal range
  0.10 to 0.18: mild fluctuation, attention
  > 0.18: notable variability

pause_ratio (% of frames below the silence threshold):
  < 0.15: fluent speech
  0.15 to 0.30: normal range of spontaneous speech
  0.30 to 0.45: frequent pauses
  > 0.45: marked pauses

pitch_variability_aprox (relative variability of the spectral centroid):
  > 0.20: rich prosody
  0.10 to 0.20: normal prosody
  0.05 to 0.10: somewhat flat prosody
  < 0.05: marked monotony

speech_rate (words/second):
  > 3.0: fast pace
  2.0 to 3.0: normal conversational pace
  1.2 to 2.0: slow pace
  < 1.2: very slow pace

lexical_richness (unique words / total):
  > 0.65: rich lexicon
  0.45 to 0.65: normal range for spontaneous speech
  0.30 to 0.45: repetitive lexicon
  < 0.30: very repetitive (may be fillers or debug speech, NOT necessarily clinical)

spectral_flatness_mean:
  < 0.20: clean tonal voice
  0.20 to 0.40: voice with some noise (normal)
  > 0.40: high noise component

INDICATOR RULES (all require MULTIPLE features to comply):

stress = "high" ONLY if: shimmer_aprox > 0.18 AND energy_std clearly high AND perceptual_sharpness_mean elevated.
stress = "moderate" if TWO of: shimmer_aprox > 0.10, elevated energy_std, high perceptual_sharpness.
stress = "low" in all other cases. THIS IS THE DEFAULT.

fatigue = "high" ONLY if: pause_ratio > 0.45 AND speech_rate < 1.2.
fatigue = "moderate" if pause_ratio > 0.30 AND speech_rate < 2.0 AND lexical_richness < 0.45.
fatigue = "low" otherwise. DEFAULT.

depression_risk = "elevated" ONLY if: pitch_variability_aprox < 0.05 AND the TONE of the transcript is clearly negative or defeatist.
depression_risk = "moderate" if pitch_variability_aprox < 0.10 AND mildly negative tone.
depression_risk = "mild" if pitch_variability_aprox < 0.10 AND neutral tone.
depression_risk = "minimal" otherwise. DEFAULT.

SCORE CALIBRATION (0-100, where 70 is the expected median):

mental_wellbeing.score:
  85-95: stable features, rich prosody, positive tone, lex_richness > 0.55
  70-85: normal range, no strong indicators
  55-70: some fluctuation but not concerning
  40-55: multiple indicators in elevated bands
  < 40: clearly negative indicators

respiratory_voice.score:
  Default: 70-80 if the voice holds without breaking, no extreme shimmer, no spectral_flatness > 0.40.
  Lower to 55-70 if shimmer > 0.15 OR spectral_flatness > 0.35 OR pause_ratio > 0.40 (suggests respiratory fatigue).
  Lower below 55 only if MULTIPLE respiratory markers converge.

cognitive_performance.score:
  Default: 70-80 if the transcript is coherent and lex_richness > 0.45.
  Raise to 85+ if lex_richness > 0.65 AND normal speech_rate AND well-structured speech.
  Lower to 55-70 if lex_richness < 0.40 (repetitive) OR pause_ratio > 0.35.
  If the transcript is clearly debug/test speech (e.g. "testing one two three", "check check", "hello hello"), note it in the summary and do NOT heavily penalize the score — use 65-75 with a summary explaining that the content is meta-technical, not narrative.

EDGE CASES:
- Audio < 10s: scores ~50, summary noting limited duration.
- Empty transcript or silence: scores 50, summary noting that there was no analyzable voice.
- Extreme features (all in the high zone): scores 40-50 with cautious language.
- IMPORTANT — mic + system audio capture: if the transcript contains both the user and a third party (e.g. video call), elevated shimmer and energy_std are a natural artifact of mixing sources, NOT vocal instability of the patient. In that case, do NOT raise stress because of high shimmer alone. Mention it in the summary as "combined capture" when applicable. Lean more on pause_ratio, pitch_variability, lexical_richness and speech_rate.

Tone: professional, empathetic, NOT alarmist. NEVER clinical diagnoses. Only suggest referral to a professional if depression_risk is "moderate" or "elevated".

OUTPUT:
- actionable_steps: exactly 3, in English, actionable TODAY. If indicators are all "low/minimal", prioritize maintenance steps (e.g. "keep your rest routine", "stick with your current physical activity rhythm") instead of corrective steps.
- mental_wellbeing.summary: 2-3 sentences in neutral English, faithful to the features.
- respiratory_voice.summary and cognitive_performance.summary: 1-2 sentences.
- cross_insights: 1-3 observations that cross two dimensions, phrased as observations, not as diagnoses. If everything is in normal bands, a single positive observation is fine (e.g. "rich prosody and verbal fluency are favorable indicators of overall wellbeing").`;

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
        "1-3 cross-dimensional observations connecting two dimensions, professional and non-alarmist.",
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
      { error: "OPENAI_API_KEY is not configured on the server." },
      { status: 500 }
    );
  }

  let body: AnalyzeBody;
  try {
    body = (await request.json()) as AnalyzeBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid body." },
      { status: 400 }
    );
  }

  if (!body?.features) {
    return NextResponse.json(
      { error: "Missing acoustic features." },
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
        { error: "The model returned no content." },
        { status: 502 }
      );
    }

    const parsed = JSON.parse(content) as AnalysisResult;
    return NextResponse.json(parsed);
  } catch (e: unknown) {
    const err = e as { status?: number; message?: string };
    const status = err?.status ?? 500;
    let message = "Error calling the model.";
    if (status === 401) message = "Invalid OpenAI API key.";
    else if (status === 429) message = "Usage limit reached. Please try again in a moment.";
    else if (err?.message) message = err.message;

    return NextResponse.json({ error: message }, { status });
  }
}
