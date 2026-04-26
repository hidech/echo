export type StressLevel = "low" | "moderate" | "high";
export type FatigueLevel = "low" | "moderate" | "high";
export type DepressionRisk = "minimal" | "mild" | "moderate" | "elevated";

export interface MentalWellbeing {
  score: number;
  indicators: {
    stress: StressLevel;
    fatigue: FatigueLevel;
    depression_risk: DepressionRisk;
  };
  summary: string;
  actionable_steps: string[];
}

export interface SimpleScore {
  score: number;
  summary: string;
}

export interface AnalysisResult {
  mental_wellbeing: MentalWellbeing;
  respiratory_voice: SimpleScore;
  cognitive_performance: SimpleScore;
  cross_insights: string[];
}

export interface MeydaFrame {
  rms: number;
  spectralCentroid: number;
  spectralFlatness: number;
}

export interface AcousticFeatures {
  duration_seconds: number;
  // RMS / energy
  energy_mean: number;
  energy_std: number;
  pause_ratio: number;
  shimmer_aprox: number;
  // Spectral (Meyda)
  spectral_centroid_mean: number;
  spectral_centroid_std: number;
  spectral_flatness_mean: number;
  spectral_rolloff_mean: number;
  pitch_variability_aprox: number;
  // Perceptual (Meyda)
  perceptual_spread_mean: number;
  perceptual_sharpness_mean: number;
  // Texture
  zcr_mean: number;
  // Speech
  speech_rate: number;
  lexical_richness: number;
  // Provenance
  source: "meyda" | "manual";
}
