"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Mic,
  RotateCcw,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  Quote,
  Save,
  ArrowLeftRight,
  Trash2,
  Headphones,
} from "lucide-react";
import { Waveform } from "@/components/Waveform";
import { ResultCards } from "@/components/ResultCards";
import { LiveFeaturesStrip } from "@/components/LiveFeaturesStrip";
import { EvolutionChart } from "@/components/EvolutionChart";
import { CrossInsightsCard } from "@/components/CrossInsightsCard";
import { ClinicalDetailPanel } from "@/components/ClinicalDetailPanel";
import { ComparisonReport } from "@/components/ComparisonReport";
import { computeFeatures, computeRmsFromTimeDomain } from "@/lib/audioFeatures";
import {
  startMeydaCapture,
  computeFeaturesFromMeyda,
  type MeydaCaptureHandle,
} from "@/lib/meydaCapture";
import {
  startSpeechRecognition,
  type SpeechHandle,
} from "@/lib/speechRecognition";
import type {
  AcousticFeatures,
  AnalysisResult,
  MeydaFrame,
} from "@/lib/types";

type Stage =
  | "idle"
  | "recording"
  | "analyzing"
  | "result"
  | "mic-error"
  | "analyze-error";

type CaptureMode = "mic" | "system" | "demo";

type ActiveCapture = "mic-only" | "system-only" | "mic-system" | "demo";

interface SavedProfile {
  label: string;
  result: AnalysisResult;
  features: AcousticFeatures;
  transcript: string;
  savedAt: number;
}

const RECORD_SECONDS = 30;
const SAMPLE_INTERVAL_MS = 100;
const LIVE_FRAME_FLUSH_MS = 80;
const SAVED_PROFILE_KEY = "echo_saved_profile";
const DEMO_AUDIO_PATH = "/demo-audio.mp3";
const MODEL_LABEL = "GPT-4o + Whisper + Meyda";

const ANALYZING_STEPS = [
  "Procesando audio...",
  "Extrayendo biomarcadores acústicos...",
  "Generando reporte...",
];

const ANALYZING_STEPS_WITH_WHISPER = [
  "Procesando audio...",
  "Transcribiendo con Whisper...",
  "Extrayendo biomarcadores acústicos...",
  "Generando reporte...",
];

interface MeydaAccCopy {
  rms: number[];
  zcr: number[];
  spectralCentroid: number[];
  spectralFlatness: number[];
  spectralRolloff: number[];
  perceptualSpread: number[];
  perceptualSharpness: number[];
  loudness: number[];
  energy: number[];
}

function snapshotAccumulator(handle: MeydaCaptureHandle): MeydaAccCopy {
  const acc = handle.getAccumulator();
  return {
    rms: acc.rms.slice(),
    zcr: acc.zcr.slice(),
    spectralCentroid: acc.spectralCentroid.slice(),
    spectralFlatness: acc.spectralFlatness.slice(),
    spectralRolloff: acc.spectralRolloff.slice(),
    perceptualSpread: acc.perceptualSpread.slice(),
    perceptualSharpness: acc.perceptualSharpness.slice(),
    loudness: acc.loudness.slice(),
    energy: acc.energy.slice(),
  };
}

export default function Home() {
  const [stage, setStage] = useState<Stage>("idle");
  const [captureMode, setCaptureMode] = useState<CaptureMode>("mic");
  const [activeCapture, setActiveCapture] = useState<ActiveCapture>("mic-only");
  const [captureWarning, setCaptureWarning] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(RECORD_SECONDS);
  const [micError, setMicError] = useState<string | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [features, setFeatures] = useState<AcousticFeatures | null>(null);
  const [transcript, setTranscript] = useState<string>("");
  const [speechSupported, setSpeechSupported] = useState<boolean>(true);
  const [analyzingStep, setAnalyzingStep] = useState(0);
  const [savedProfile, setSavedProfile] = useState<SavedProfile | null>(null);
  const [comparing, setComparing] = useState(false);
  const [liveFrame, setLiveFrame] = useState<MeydaFrame | null>(null);
  const [analyzedAt, setAnalyzedAt] = useState<Date | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const systemStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rmsSamplesRef = useRef<number[]>([]);
  const sampleIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const meydaHandleRef = useRef<MeydaCaptureHandle | null>(null);
  const speechHandleRef = useRef<SpeechHandle | null>(null);
  const finalTranscriptRef = useRef<string>("");
  const recordStartRef = useRef<number>(0);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blobChunksRef = useRef<Blob[]>([]);
  const analyzingStepIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null
  );
  const latestFrameRef = useRef<MeydaFrame | null>(null);
  const liveFrameIntervalRef = useRef<ReturnType<typeof setInterval> | null>(
    null
  );
  const demoAudioRef = useRef<HTMLAudioElement | null>(null);
  const demoBlobRef = useRef<Blob | null>(null);
  // Mirror of captureMode that's always up-to-date (React state is async and
  // setTimeout closures would capture stale values otherwise).
  const captureModeRef = useRef<CaptureMode>("mic");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(SAVED_PROFILE_KEY);
      if (raw) setSavedProfile(JSON.parse(raw) as SavedProfile);
    } catch {}
    return () => {
      cleanupRecording();
      cleanupAnalyzingSteps();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function cleanupRecording() {
    if (tickRef.current) clearInterval(tickRef.current);
    if (stopTimeoutRef.current) clearTimeout(stopTimeoutRef.current);
    if (sampleIntervalRef.current) clearInterval(sampleIntervalRef.current);
    tickRef.current = null;
    stopTimeoutRef.current = null;
    sampleIntervalRef.current = null;

    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    mediaRecorderRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (systemStreamRef.current) {
      systemStreamRef.current.getTracks().forEach((t) => t.stop());
      systemStreamRef.current = null;
    }

    if (meydaHandleRef.current) {
      meydaHandleRef.current.stop();
      meydaHandleRef.current = null;
    }

    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {}
      audioCtxRef.current = null;
    }
    analyserRef.current = null;

    if (speechHandleRef.current) {
      speechHandleRef.current.stop();
      speechHandleRef.current = null;
    }

    if (liveFrameIntervalRef.current) {
      clearInterval(liveFrameIntervalRef.current);
      liveFrameIntervalRef.current = null;
    }
    latestFrameRef.current = null;
    setLiveFrame(null);

    if (demoAudioRef.current) {
      try {
        demoAudioRef.current.pause();
        demoAudioRef.current.removeAttribute("src");
        demoAudioRef.current.load();
      } catch {}
      demoAudioRef.current = null;
    }
    demoBlobRef.current = null;
  }

  function cleanupAnalyzingSteps() {
    if (analyzingStepIntervalRef.current) {
      clearInterval(analyzingStepIntervalRef.current);
      analyzingStepIntervalRef.current = null;
    }
  }

  async function handleStart() {
    setMicError(null);
    setAnalyzeError(null);
    setResult(null);
    setFeatures(null);
    setTranscript("");
    setComparing(false);
    setSecondsLeft(RECORD_SECONDS);
    setCaptureWarning(null);
    setRecordedAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    rmsSamplesRef.current = [];
    finalTranscriptRef.current = "";
    blobChunksRef.current = [];

    // Step 1: try to capture system audio via getDisplayMedia.
    // Chrome shows a screen/tab picker. If the user ticks "Share audio" we get
    // pristine system audio (Meet, Zoom, YouTube, anything). If they cancel
    // or don't tick audio, we silently continue with just the mic.
    let sysStream: MediaStream | null = null;
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        audio: true,
        video: true,
      });
      const audioTracks = displayStream.getAudioTracks();
      if (audioTracks.length > 0) {
        // Drop video tracks immediately; we only want audio for analysis.
        displayStream.getVideoTracks().forEach((t) => t.stop());
        sysStream = new MediaStream(audioTracks);
        console.info(
          "[echo] Audio del sistema capturado:",
          audioTracks.map((t) => t.label)
        );
      } else {
        // User shared but didn't tick audio. Stop everything, continue with mic only.
        displayStream.getTracks().forEach((t) => t.stop());
        console.info(
          "[echo] No se compartió audio del sistema (no tildaron 'Compartir audio'). Sigo con mic solo."
        );
      }
    } catch (e) {
      // User cancelled the dialog or something blocked it. That's fine — continue with mic.
      console.info("[echo] Sin captura de sistema (cancelado o no disponible). Sigo con mic.", e);
      sysStream = null;
    }

    // Step 2: try the mic. With echo cancellation OFF so it can also pick up
    // speakers acoustically as a backup if system audio capture didn't work.
    let micStream: MediaStream | null = null;
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      console.info("[echo] Mic abierto sin echoCancellation.");
    } catch (e) {
      console.warn("[echo] No se pudo abrir el micrófono:", e);
      micStream = null;
    }

    // Step 3: if neither opened, bail with a demo escape.
    if (!micStream && !sysStream) {
      setMicError(
        "No detectamos audio (ni mic ni sistema). Probá con audio de demo."
      );
      setStage("mic-error");
      return;
    }

    // Decide downstream transcription path: if we got system audio, we MUST go
    // through Whisper (Web Speech can't read non-mic streams). Otherwise mic-only
    // can use the faster Web Speech.
    const mode: "mic" | "system" = sysStream ? "system" : "mic";
    captureModeRef.current = mode;
    setCaptureMode(mode);

    streamRef.current = micStream;
    systemStreamRef.current = sysStream;

    try {
      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      // Wait for resume to actually complete. Some Chrome configs return
      // suspended even after a user gesture and need an explicit resume.
      if (audioCtx.state !== "running") {
        try {
          await audioCtx.resume();
        } catch {}
      }
      console.info(
        "[echo] AudioContext state:",
        audioCtx.state,
        "sampleRate:",
        audioCtx.sampleRate
      );

      const micSource = micStream
        ? audioCtx.createMediaStreamSource(micStream)
        : null;
      const sysSource = sysStream
        ? audioCtx.createMediaStreamSource(sysStream)
        : null;

      let meydaSource: AudioNode;
      let recorderStream: MediaStream;
      let active: ActiveCapture;
      let warning: string | null = null;

      // Apply a 3x gain boost on the final mix. Tab audio and Meet calls
      // often come quiet — boosting helps Whisper transcribe and gives the
      // waveform / live features visible signal level.
      const GAIN_BOOST = 3;

      if (micSource && sysSource) {
        const merger = audioCtx.createGain();
        merger.gain.value = GAIN_BOOST;
        micSource.connect(merger);
        sysSource.connect(merger);
        meydaSource = merger;
        const dest = audioCtx.createMediaStreamDestination();
        merger.connect(dest);
        recorderStream = dest.stream;
        active = "mic-system";
      } else if (micSource) {
        const boost = audioCtx.createGain();
        boost.gain.value = GAIN_BOOST;
        micSource.connect(boost);
        meydaSource = boost;
        const dest = audioCtx.createMediaStreamDestination();
        boost.connect(dest);
        recorderStream = dest.stream;
        active = "mic-only";
        if (mode === "system") {
          warning = "No detectamos audio del sistema, capturando solo tu mic.";
        }
      } else {
        const boost = audioCtx.createGain();
        boost.gain.value = GAIN_BOOST;
        sysSource!.connect(boost);
        meydaSource = boost;
        const dest = audioCtx.createMediaStreamDestination();
        boost.connect(dest);
        recorderStream = dest.stream;
        active = "system-only";
        warning = "No detectamos micrófono, capturando solo audio del sistema.";
      }

      // CRITICAL FIX for Linux Chrome: getDisplayMedia audio sometimes won't
      // flow through Web Audio unless the graph is connected to the actual
      // hardware destination. We connect to audioCtx.destination through a
      // gain-zero node so nothing is audible (no feedback) but the graph stays
      // "active" and pulls data through.
      const silentTap = audioCtx.createGain();
      silentTap.gain.value = 0;
      meydaSource.connect(silentTap);
      silentTap.connect(audioCtx.destination);

      setActiveCapture(active);
      setCaptureWarning(warning);

      const meyda = startMeydaCapture(audioCtx, meydaSource, (frame) => {
        latestFrameRef.current = frame;
      });
      meydaHandleRef.current = meyda;

      // Parallel AnalyserNode-based RMS sampler — runs ALWAYS, not just when
      // Meyda fails. Acts as redundant signal path: if Meyda's ScriptProcessor
      // returns 0 RMS (Chrome bug, source not pulling), we can still see the
      // real level via getByteTimeDomainData.
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      meydaSource.connect(analyser);
      analyserRef.current = analyser;
      const analyserBuffer = new Uint8Array(analyser.fftSize);
      sampleIntervalRef.current = setInterval(() => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(analyserBuffer);
        const rms = computeRmsFromTimeDomain(analyserBuffer);
        rmsSamplesRef.current.push(rms);
        // If Meyda's last frame says RMS is 0 but AnalyserNode disagrees,
        // overwrite the visible live frame with the AnalyserNode value so
        // the user at least sees the real signal level.
        const meydaFrame = latestFrameRef.current;
        if (rms > 0.001 && (!meydaFrame || meydaFrame.rms < 0.0005)) {
          latestFrameRef.current = {
            rms,
            spectralCentroid: meydaFrame?.spectralCentroid ?? 0,
            spectralFlatness: meydaFrame?.spectralFlatness ?? 0,
          };
        }
      }, SAMPLE_INTERVAL_MS);

      liveFrameIntervalRef.current = setInterval(() => {
        if (latestFrameRef.current) setLiveFrame(latestFrameRef.current);
      }, LIVE_FRAME_FLUSH_MS);

      const recorder = new MediaRecorder(recorderStream);
      mediaRecorderRef.current = recorder;
      // Always collect chunks so we can offer audio replay on the result screen,
      // regardless of mode. System/demo also use the blob for Whisper.
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) blobChunksRef.current.push(e.data);
      };
      recorder.start();

      // Always start Web Speech for live interim transcription. It only listens
      // to the default mic, but with echoCancellation OFF the mic also catches
      // speaker output acoustically — so during a system-audio capture the user
      // still sees something live. The FINAL transcript in system mode comes
      // from Whisper later (better quality), which overwrites this one.
      const speech = startSpeechRecognition((finalText) => {
        finalTranscriptRef.current = finalText;
        setTranscript(finalText);
      });
      speechHandleRef.current = speech;
      setSpeechSupported(speech.isAvailable);

      recordStartRef.current = performance.now();
      setStage("recording");

      tickRef.current = setInterval(() => {
        setSecondsLeft((s) => Math.max(0, s - 1));
      }, 1000);

      stopTimeoutRef.current = setTimeout(() => {
        finishRecording();
      }, RECORD_SECONDS * 1000);
    } catch (e) {
      console.error(e);
      const message =
        e instanceof Error
          ? e.message
          : "No pude inicializar el procesamiento de audio.";
      setMicError(message);
      setStage("mic-error");
      cleanupRecording();
    }
  }

  async function handleStartDemoAudio() {
    captureModeRef.current = "demo";
    setCaptureMode("demo");
    setActiveCapture("demo");
    setCaptureWarning(null);
    setMicError(null);
    setAnalyzeError(null);
    setResult(null);
    setFeatures(null);
    setTranscript("");
    setComparing(false);
    setSecondsLeft(RECORD_SECONDS);
    rmsSamplesRef.current = [];
    finalTranscriptRef.current = "";
    blobChunksRef.current = [];

    try {
      const fileRes = await fetch(DEMO_AUDIO_PATH);
      if (!fileRes.ok) {
        throw new Error(
          `No encontré el audio de demo en ${DEMO_AUDIO_PATH}. Subí el archivo a /public.`
        );
      }
      const blob = await fileRes.blob();
      demoBlobRef.current = blob;
      const blobUrl = URL.createObjectURL(blob);

      const audio = new Audio(blobUrl);
      audio.crossOrigin = "anonymous";
      demoAudioRef.current = audio;

      await new Promise<void>((resolve, reject) => {
        audio.addEventListener(
          "canplaythrough",
          () => resolve(),
          { once: true }
        );
        audio.addEventListener(
          "error",
          () =>
            reject(
              new Error(
                "No pude decodificar el audio de demo. ¿Es un archivo de audio válido?"
              )
            ),
          { once: true }
        );
        audio.load();
      });

      const audioCtx = new AudioContext();
      audioCtxRef.current = audioCtx;
      if (audioCtx.state === "suspended") {
        try {
          await audioCtx.resume();
        } catch {}
      }

      const source = audioCtx.createMediaElementSource(audio);
      // Connect to destination so it's audible during the demo.
      source.connect(audioCtx.destination);

      const meyda = startMeydaCapture(audioCtx, source, (frame) => {
        latestFrameRef.current = frame;
      });
      meydaHandleRef.current = meyda;

      liveFrameIntervalRef.current = setInterval(() => {
        if (latestFrameRef.current) setLiveFrame(latestFrameRef.current);
      }, LIVE_FRAME_FLUSH_MS);

      if (!meyda.isAvailable) {
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 2048;
        source.connect(analyser);
        analyserRef.current = analyser;
        const buffer = new Uint8Array(analyser.fftSize);
        sampleIntervalRef.current = setInterval(() => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteTimeDomainData(buffer);
          rmsSamplesRef.current.push(computeRmsFromTimeDomain(buffer));
        }, SAMPLE_INTERVAL_MS);
      }

      // We already have the blob for Whisper — stash it as the only "chunk".
      blobChunksRef.current = [blob];

      audio.onended = () => {
        finishRecording();
      };

      await audio.play();
      recordStartRef.current = performance.now();
      const totalSeconds = Math.max(
        1,
        Math.round(audio.duration || RECORD_SECONDS)
      );
      setSecondsLeft(totalSeconds);
      setStage("recording");

      tickRef.current = setInterval(() => {
        setSecondsLeft((s) => Math.max(0, s - 1));
      }, 1000);

      // Safety stop in case 'ended' doesn't fire.
      stopTimeoutRef.current = setTimeout(() => {
        finishRecording();
      }, (totalSeconds + 2) * 1000);
    } catch (e) {
      console.error(e);
      const message =
        e instanceof Error
          ? e.message
          : "No pude cargar el audio de demo.";
      setMicError(message);
      setStage("mic-error");
      cleanupRecording();
    }
  }

  function finishRecording() {
    const elapsedMs = performance.now() - recordStartRef.current;
    const durationSeconds = Math.max(0.1, elapsedMs / 1000);

    const meyda = meydaHandleRef.current;
    const meydaAccCopy =
      meyda && meyda.isAvailable ? snapshotAccumulator(meyda) : null;
    const manualSamples = !meydaAccCopy ? rmsSamplesRef.current.slice() : null;

    // Read mode from ref because this runs inside a setTimeout closure that
    // would otherwise see the stale captureMode from when handleStart was invoked.
    const mode = captureModeRef.current;
    console.info("[echo] finishRecording — mode:", mode);

    if (mode === "system" || mode === "demo") {
      // Need to grab the recorded blob, then transcribe with Whisper, then analyze.
      const recorder = mediaRecorderRef.current;
      const finalize = () => {
        const blob = new Blob(blobChunksRef.current, {
          type: blobChunksRef.current[0]?.type || "audio/webm",
        });
        // Save URL for audio replay on result screen.
        setRecordedAudioUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return blob.size > 0 ? URL.createObjectURL(blob) : null;
        });
        cleanupRecording();
        setStage("analyzing");
        startAnalyzingSteps();
        runTranscribeAndAnalyze(
          blob,
          durationSeconds,
          meydaAccCopy,
          manualSamples
        );
      };
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = finalize;
        try {
          recorder.stop();
        } catch {
          finalize();
        }
      } else {
        finalize();
      }
    } else {
      const finalTranscript = finalTranscriptRef.current;
      // Build audio URL from accumulated chunks for replay.
      const recorder = mediaRecorderRef.current;
      const buildBlobAndProceed = () => {
        if (blobChunksRef.current.length > 0) {
          const blob = new Blob(blobChunksRef.current, {
            type: blobChunksRef.current[0]?.type || "audio/webm",
          });
          setRecordedAudioUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return blob.size > 0 ? URL.createObjectURL(blob) : null;
          });
        }
        cleanupRecording();
        const computed = meydaAccCopy
          ? computeFeaturesFromMeyda(meydaAccCopy, durationSeconds, finalTranscript)
          : computeFeatures(manualSamples ?? [], durationSeconds, finalTranscript);

        setFeatures(computed);
        setTranscript(finalTranscript);
        setStage("analyzing");
        startAnalyzingSteps();
        runAnalyze(computed, finalTranscript);
      };
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = buildBlobAndProceed;
        try {
          recorder.stop();
        } catch {
          buildBlobAndProceed();
        }
        return;
      }
      buildBlobAndProceed();
    }
  }

  function startAnalyzingSteps() {
    setAnalyzingStep(0);
    cleanupAnalyzingSteps();
    const mode = captureModeRef.current;
    const usesWhisper = mode === "system" || mode === "demo";
    analyzingStepIntervalRef.current = setInterval(() => {
      const total = usesWhisper
        ? ANALYZING_STEPS_WITH_WHISPER.length
        : ANALYZING_STEPS.length;
      setAnalyzingStep((s) => Math.min(s + 1, total - 1));
    }, 700);
  }

  async function runTranscribeAndAnalyze(
    blob: Blob,
    durationSeconds: number,
    meydaAccCopy: MeydaAccCopy | null,
    manualSamples: number[] | null
  ) {
    setAnalyzeError(null);
    let whisperTranscript = "";

    console.info(
      "[echo] Enviando a /api/transcribe — blob:",
      `${(blob.size / 1024).toFixed(1)} KB`,
      "type:",
      blob.type,
      "duration:",
      `${durationSeconds.toFixed(1)}s`
    );

    try {
      const fd = new FormData();
      fd.append("audio", blob, "echo-recording.webm");
      const res = await fetch("/api/transcribe", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as
        | { transcript: string }
        | { error: string };
      if (!res.ok) {
        const msg =
          "error" in json && json.error
            ? json.error
            : `Error ${res.status} en la transcripción.`;
        throw new Error(msg);
      }
      whisperTranscript = "transcript" in json ? json.transcript : "";
      console.info(
        "[echo] Whisper devolvió:",
        whisperTranscript ? `"${whisperTranscript.slice(0, 80)}..."` : "(VACÍO)"
      );

      // Fallback: if Whisper returned empty but Web Speech captured something
      // from the mic during recording, use that. Common case in Linux when
      // getDisplayMedia returns a silent audio track for non-tab captures.
      if (!whisperTranscript.trim() && finalTranscriptRef.current.trim()) {
        console.info(
          "[echo] Whisper vacío — usando transcript de Web Speech del mic como fallback."
        );
        whisperTranscript = finalTranscriptRef.current.trim();
      }
    } catch (e) {
      cleanupAnalyzingSteps();
      const message =
        e instanceof Error ? e.message : "Error en la transcripción.";
      setAnalyzeError(message);
      setStage("analyze-error");
      // Save partial features so retry doesn't need a new recording.
      const partial = meydaAccCopy
        ? computeFeaturesFromMeyda(meydaAccCopy, durationSeconds, "")
        : computeFeatures(manualSamples ?? [], durationSeconds, "");
      setFeatures(partial);
      return;
    }

    // Now compute features WITH the real transcript so speech_rate / lexical_richness are accurate.
    const computed = meydaAccCopy
      ? computeFeaturesFromMeyda(meydaAccCopy, durationSeconds, whisperTranscript)
      : computeFeatures(manualSamples ?? [], durationSeconds, whisperTranscript);

    setFeatures(computed);
    setTranscript(whisperTranscript);
    await runAnalyze(computed, whisperTranscript);
  }

  async function runAnalyze(
    featuresArg: AcousticFeatures,
    transcriptArg: string
  ) {
    setAnalyzeError(null);
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          features: featuresArg,
          transcript: transcriptArg,
        }),
      });

      const json = (await res.json()) as AnalysisResult | { error: string };

      if (!res.ok) {
        const msg =
          "error" in json && json.error
            ? json.error
            : `Error ${res.status} llamando al modelo.`;
        throw new Error(msg);
      }

      cleanupAnalyzingSteps();
      const ts = new Date();
      console.group(
        `[echo] /api/analyze respuesta @ ${ts.toLocaleTimeString("es-ES")}`
      );
      console.log("Features enviadas:", featuresArg);
      console.log("Transcript enviado:", transcriptArg);
      console.log("Respuesta GPT-5-mini:", json);
      console.groupEnd();
      setResult(json as AnalysisResult);
      setAnalyzedAt(ts);
      setStage("result");
    } catch (e) {
      cleanupAnalyzingSteps();
      const message =
        e instanceof Error ? e.message : "Error inesperado al analizar.";
      setAnalyzeError(message);
      setStage("analyze-error");
    }
  }

  function handleRetryAnalyze() {
    if (!features) {
      handleReset();
      return;
    }
    setStage("analyzing");
    startAnalyzingSteps();
    runAnalyze(features, transcript);
  }

  function handleReset() {
    cleanupRecording();
    cleanupAnalyzingSteps();
    captureModeRef.current = "mic";
    setResult(null);
    setFeatures(null);
    setTranscript("");
    setMicError(null);
    setAnalyzeError(null);
    setSecondsLeft(RECORD_SECONDS);
    setSpeechSupported(true);
    setComparing(false);
    setAnalyzedAt(null);
    setActiveCapture("mic-only");
    setCaptureWarning(null);
    setRecordedAudioUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setStage("idle");
  }

  function handleSaveProfile() {
    if (!result || !features) return;
    const defaultLabel = captureMode === "system" ? "Doctora" : "Mi perfil";
    const label =
      window.prompt("¿Cómo querés llamar a este perfil?", defaultLabel) ||
      defaultLabel;
    const profile: SavedProfile = {
      label,
      result,
      features,
      transcript,
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(SAVED_PROFILE_KEY, JSON.stringify(profile));
      setSavedProfile(profile);
    } catch (e) {
      console.error("No se pudo guardar perfil:", e);
    }
  }

  function handleClearSavedProfile() {
    try {
      localStorage.removeItem(SAVED_PROFILE_KEY);
    } catch {}
    setSavedProfile(null);
    setComparing(false);
  }

  const analyzingStepsForMode =
    captureMode === "system" ? ANALYZING_STEPS_WITH_WHISPER : ANALYZING_STEPS;

  return (
    <main className="flex-1 flex flex-col items-center w-full">
      <header className="w-full max-w-6xl px-6 pt-8 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-cyan-400 to-cyan-600 flex items-center justify-center shadow-lg shadow-cyan-500/30">
            <span className="text-zinc-950 font-bold text-sm">E</span>
          </div>
          <span className="text-xl font-semibold tracking-tight">Echo</span>
          <span className="hidden sm:inline text-xs text-zinc-500 ml-3 border-l border-zinc-800 pl-3">
            Screening de salud por voz
          </span>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-zinc-400">
          <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" />
          30 segundos · Sin hardware
        </span>
      </header>

      <section className="flex-1 w-full max-w-6xl px-6 py-10 flex flex-col items-center justify-center">
        {stage === "idle" && (
          <IdleView
            onStart={handleStart}
            savedProfile={savedProfile}
            onClearSaved={handleClearSavedProfile}
          />
        )}
        {stage === "recording" && (
          <RecordingView
            mode={captureMode}
            activeCapture={activeCapture}
            captureWarning={captureWarning}
            secondsLeft={secondsLeft}
            interimTranscript={transcript}
            liveFrame={liveFrame}
            onStop={finishRecording}
          />
        )}
        {stage === "analyzing" && (
          <AnalyzingView steps={analyzingStepsForMode} stepIdx={analyzingStep} />
        )}
        {stage === "result" && result && features && (
          <ResultView
            result={result}
            features={features}
            transcript={transcript}
            speechSupported={speechSupported}
            captureMode={captureMode}
            activeCapture={activeCapture}
            analyzedAt={analyzedAt}
            savedProfile={savedProfile}
            comparing={comparing}
            recordedAudioUrl={recordedAudioUrl}
            onToggleCompare={() => setComparing((v) => !v)}
            onSaveProfile={handleSaveProfile}
            onClearSaved={handleClearSavedProfile}
            onReset={handleReset}
          />
        )}
        {stage === "mic-error" && (
          <ErrorView
            title="No pudimos grabar"
            message={micError ?? "Algo salió mal."}
            actionLabel="Usar audio de demo"
            onAction={handleStartDemoAudio}
            secondaryLabel="Volver"
            onSecondary={handleReset}
          />
        )}
        {stage === "analyze-error" && (
          <ErrorView
            title="No pudimos generar el reporte"
            message={analyzeError ?? "Error desconocido."}
            actionLabel="Reintentar análisis"
            onAction={handleRetryAnalyze}
            secondaryLabel="Volver a empezar"
            onSecondary={handleReset}
          />
        )}
      </section>

      <footer className="w-full max-w-6xl px-6 py-6 text-center text-xs text-zinc-600">
        Echo es una herramienta de screening, no de diagnóstico clínico.
      </footer>
    </main>
  );
}

function IdleView({
  onStart,
  savedProfile,
  onClearSaved,
}: {
  onStart: () => void;
  savedProfile: SavedProfile | null;
  onClearSaved: () => void;
}) {
  return (
    <div className="flex flex-col items-center text-center max-w-2xl mx-auto">
      <span className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/60 px-3 py-1 text-xs text-zinc-400 mb-6">
        <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 animate-pulse" />
        Beta · Disponible en español
      </span>
      <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-zinc-50 mb-4">
        Tu voz revela más de lo que crees
      </h1>
      <p className="text-zinc-400 text-base sm:text-lg max-w-xl mb-10 leading-relaxed">
        Habla 30 segundos sobre cualquier tema. Echo analiza biomarcadores
        acústicos y devuelve un reporte de tu bienestar mental, respiratorio y
        cognitivo.
      </p>
      <Button
        size="xl"
        onClick={onStart}
        className="echo-pulse rounded-full px-12"
      >
        <Mic className="h-6 w-6" />
        Hablar 30 segundos
      </Button>
      <p className="text-xs text-zinc-500 mt-6 max-w-md mx-auto">
        Captura tu mic <span className="text-zinc-400">+</span> audio del sistema
        (Meet, Zoom, YouTube). Si compartís audio en el diálogo del navegador,
        Echo también procesa la voz que sale por tus parlantes.
      </p>

      {savedProfile && (
        <div className="mt-10 w-full max-w-md flex items-center justify-between rounded-lg border border-cyan-500/20 bg-cyan-500/5 px-4 py-3">
          <div className="text-left">
            <p className="text-xs text-cyan-300 font-medium">
              Perfil guardado
            </p>
            <p className="text-sm text-zinc-200">
              {savedProfile.label} · listo para comparar
            </p>
          </div>
          <button
            type="button"
            onClick={onClearSaved}
            className="text-zinc-500 hover:text-rose-300 transition-colors p-1"
            aria-label="Borrar perfil guardado"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

function RecordingView({
  mode,
  activeCapture,
  captureWarning,
  secondsLeft,
  interimTranscript,
  liveFrame,
  onStop,
}: {
  mode: CaptureMode;
  activeCapture: ActiveCapture;
  captureWarning: string | null;
  secondsLeft: number;
  interimTranscript: string;
  liveFrame: MeydaFrame | null;
  onStop: () => void;
}) {
  const progress = ((RECORD_SECONDS - secondsLeft) / RECORD_SECONDS) * 100;
  return (
    <div className="flex flex-col items-center text-center w-full max-w-xl">
      <div className="flex items-center justify-between gap-3 w-full mb-8">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
          <span className="text-sm uppercase tracking-widest text-zinc-400">
            {mode === "system"
              ? "Capturando audio"
              : mode === "demo"
              ? "Reproduciendo audio de demo"
              : "Grabando"}
          </span>
        </div>
        <CaptureBadge activeCapture={activeCapture} captureMode={mode} />
      </div>
      {captureWarning && (
        <div className="w-full max-w-md mb-6 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs text-amber-200/80 flex items-start gap-2 text-left">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{captureWarning}</span>
        </div>
      )}
      <div className="text-7xl sm:text-8xl font-mono font-semibold tabular-nums text-zinc-50 mb-8">
        00:{secondsLeft.toString().padStart(2, "0")}
      </div>
      <Waveform active liveFrame={liveFrame} />
      <LiveFeaturesStrip frame={liveFrame} />
      <div className="w-full max-w-md mt-6 h-1 bg-zinc-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-cyan-500 to-cyan-300 transition-all duration-1000 ease-linear"
          style={{ width: `${progress}%` }}
        />
      </div>
      {interimTranscript ? (
        <div className="mt-6 w-full max-w-xl rounded-xl border border-zinc-800 bg-zinc-900/40 px-5 py-4 min-h-[3.5rem]">
          <p className="text-[10px] uppercase tracking-widest text-cyan-400 font-semibold mb-2">
            Transcripción en vivo
          </p>
          <p className="text-sm text-zinc-200 italic leading-relaxed">
            &ldquo;{interimTranscript}&rdquo;
          </p>
        </div>
      ) : mode === "system" ? (
        <p className="text-zinc-500 text-sm mt-6 max-w-md">
          Cualquier voz que esté sonando en parlantes/auriculares y en tu mic
          quedará registrada. La transcripción aparece a medida que se detecte.
        </p>
      ) : (
        <p className="text-zinc-500 text-sm mt-6 max-w-md">
          Cuéntanos cómo estuvo tu día, qué te preocupa o qué te emociona. No
          hay respuestas correctas.
        </p>
      )}
      <Button variant="ghost" onClick={onStop} className="mt-6">
        Detener ahora
      </Button>
    </div>
  );
}

function AnalyzingView({
  steps,
  stepIdx,
}: {
  steps: readonly string[];
  stepIdx: number;
}) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="relative h-20 w-20 mb-6">
        <Loader2 className="h-20 w-20 text-cyan-400 animate-spin" />
      </div>
      <h2 className="text-2xl font-semibold text-zinc-100 mb-6">
        Analizando tu voz
      </h2>
      <ul className="space-y-2 text-sm">
        {steps.map((step, i) => {
          const reached = i <= stepIdx;
          const active = i === stepIdx;
          return (
            <li
              key={step}
              className={`flex items-center gap-2 transition-all ${
                reached ? "text-zinc-200" : "text-zinc-600"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  active
                    ? "bg-cyan-400 animate-pulse"
                    : reached
                    ? "bg-cyan-500"
                    : "bg-zinc-700"
                }`}
              />
              {step}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ResultView({
  result,
  features,
  transcript,
  speechSupported,
  captureMode,
  activeCapture,
  analyzedAt,
  savedProfile,
  comparing,
  recordedAudioUrl,
  onToggleCompare,
  onSaveProfile,
  onClearSaved,
  onReset,
}: {
  result: AnalysisResult;
  features: AcousticFeatures;
  transcript: string;
  speechSupported: boolean;
  captureMode: CaptureMode;
  activeCapture: ActiveCapture;
  analyzedAt: Date | null;
  savedProfile: SavedProfile | null;
  comparing: boolean;
  recordedAudioUrl: string | null;
  onToggleCompare: () => void;
  onSaveProfile: () => void;
  onClearSaved: () => void;
  onReset: () => void;
}) {
  if (comparing && savedProfile) {
    return (
      <ComparisonView
        current={{
          label:
            captureMode === "system" ? "Captura mic + sistema" : "Sesión actual",
          result,
          features,
          transcript,
        }}
        saved={savedProfile}
        onClose={onToggleCompare}
        onClearSaved={onClearSaved}
        onReset={onReset}
      />
    );
  }

  return (
    <div className="w-full flex flex-col items-center gap-8">
      <div className="text-center max-w-2xl">
        <div className="flex items-center justify-center gap-2 mb-2 flex-wrap">
          <p className="text-xs uppercase tracking-widest text-cyan-400">
            Reporte listo
          </p>
          <CaptureBadge activeCapture={activeCapture} captureMode={captureMode} />
        </div>
        <h2 className="text-3xl sm:text-4xl font-semibold text-zinc-50 mb-3">
          Esto detectamos en la voz
        </h2>
        <p className="text-zinc-400 text-sm">
          Resultados aproximados de screening. No reemplazan una valoración
          profesional.
        </p>
      </div>

      <ResultMetaStrip
        analyzedAt={analyzedAt}
        durationSeconds={features.duration_seconds}
      />

      <ResultCards result={result} features={features} />

      <CrossInsightsCard insights={result.cross_insights ?? []} />

      {recordedAudioUrl && (
        <div className="w-full max-w-3xl rounded-xl border border-zinc-800 bg-zinc-900/40 px-5 py-4 card-in flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-cyan-500/10 p-2 border border-cyan-500/20">
              <Headphones className="h-4 w-4 text-cyan-300" />
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-100">
                Reproducir tu grabación
              </p>
              <p className="text-xs text-zinc-500 mt-0.5">
                Escuchá exactamente lo que se analizó.
              </p>
            </div>
          </div>
          <audio
            controls
            src={recordedAudioUrl}
            className="flex-1 min-w-[260px] h-9"
          />
        </div>
      )}

      <ClinicalDetailPanel features={features} />

      <EvolutionChart result={result} />

      <div
        className="w-full max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 sm:p-8 card-in"
        style={{ animationDelay: "360ms" }}
      >
        <div className="flex items-center gap-2 mb-3">
          <Quote className="h-4 w-4 text-cyan-400" />
          <p className="text-xs uppercase tracking-widest text-zinc-500 font-medium">
            {captureMode === "system"
              ? "Lo que se dijo (Whisper)"
              : "Lo que dijiste"}
          </p>
        </div>
        {transcript ? (
          <p className="text-zinc-300 leading-relaxed text-base">
            {transcript}
          </p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-amber-300/90">
              No detectamos voz en el audio capturado.
            </p>
            <div className="text-xs font-mono text-zinc-500 bg-zinc-950/60 rounded-md px-3 py-2 border border-zinc-800/60">
              <span className="text-zinc-400">Energy mean:</span>{" "}
              <span
                className={
                  features.energy_mean < 0.02
                    ? "text-rose-400"
                    : features.energy_mean < 0.05
                    ? "text-amber-400"
                    : "text-emerald-400"
                }
              >
                {features.energy_mean.toFixed(4)}
              </span>
              {features.energy_mean < 0.02 && (
                <span className="text-rose-400/70">
                  {" "}
                  (señal casi nula → fue silencio)
                </span>
              )}
              {features.energy_mean >= 0.02 && features.energy_mean < 0.05 && (
                <span className="text-amber-400/70">
                  {" "}
                  (señal muy baja → subí el volumen)
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 leading-relaxed">
              {features.energy_mean < 0.02
                ? captureMode === "system"
                  ? "El audio capturado fue casi silencio. En Linux, getDisplayMedia solo trae audio real cuando elegís una PESTAÑA (no \"Pantalla\" ni \"Ventana\") Y tildás \"Compartir audio de pestaña\". Verificá también: parlantes audibles, mic no muteado."
                  : "El mic capturó casi silencio. Hablá más cerca, verificá que no esté muteado, o subí el input gain del sistema."
                : "Hubo señal pero ni Whisper ni Web Speech detectaron palabras. Probá hablar más fuerte y articular más claro."}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 mt-2">
        <Button variant="secondary" onClick={onSaveProfile} className="rounded-full">
          <Save className="h-4 w-4" />
          Guardar como referencia
        </Button>
        {savedProfile && (
          <Button onClick={onToggleCompare} className="rounded-full">
            <ArrowLeftRight className="h-4 w-4" />
            Comparar con {savedProfile.label}
          </Button>
        )}
        <Button variant="ghost" onClick={onReset} className="rounded-full">
          <RotateCcw className="h-4 w-4" />
          Volver a empezar
        </Button>
      </div>
    </div>
  );
}

function ComparisonView({
  current,
  saved,
  onClose,
  onClearSaved,
  onReset,
}: {
  current: {
    label: string;
    result: AnalysisResult;
    features: AcousticFeatures;
    transcript: string;
  };
  saved: SavedProfile;
  onClose: () => void;
  onClearSaved: () => void;
  onReset: () => void;
}) {
  return (
    <ComparisonReport
      current={current}
      saved={saved}
      onClose={onClose}
      onClearSaved={onClearSaved}
      onReset={onReset}
    />
  );
}

function CaptureBadge({
  activeCapture,
  captureMode,
}: {
  activeCapture: ActiveCapture;
  captureMode: CaptureMode;
}) {
  let label: string;
  let tone: "cyan" | "amber" | "zinc";

  if (captureMode === "demo" || activeCapture === "demo") {
    label = "Audio de demo";
    tone = "zinc";
  } else if (activeCapture === "mic-system") {
    label = "Mic + Sistema";
    tone = "cyan";
  } else if (activeCapture === "system-only") {
    label = "Solo sistema";
    tone = "amber";
  } else {
    label = "Solo mic";
    tone = captureMode === "system" ? "amber" : "cyan";
  }

  const toneClasses =
    tone === "cyan"
      ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
      : tone === "amber"
      ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
      : "border-zinc-700 bg-zinc-800/60 text-zinc-300";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide ${toneClasses}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
}

function ResultMetaStrip({
  analyzedAt,
  durationSeconds,
}: {
  analyzedAt: Date | null;
  durationSeconds: number;
}) {
  const dateLabel = analyzedAt
    ? analyzedAt.toLocaleDateString("es-ES", {
        day: "2-digit",
        month: "short",
      })
    : null;
  const timeLabel = analyzedAt
    ? analyzedAt.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;
  const durationLabel = `${durationSeconds.toFixed(0).padStart(2, "0")}s de audio analizado`;

  return (
    <div className="text-[11px] text-zinc-500 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 -mt-4">
      {dateLabel && timeLabel && (
        <>
          <span>
            Análisis del {dateLabel} · {timeLabel}
          </span>
          <span className="text-zinc-700">·</span>
        </>
      )}
      <span>{durationLabel}</span>
      <span className="text-zinc-700">·</span>
      <span>Procesado por {MODEL_LABEL}</span>
    </div>
  );
}

function ErrorView({
  title,
  message,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <div className="flex flex-col items-center text-center max-w-md">
      <div className="rounded-full bg-rose-500/10 border border-rose-500/20 p-3 mb-4">
        <AlertTriangle className="h-6 w-6 text-rose-300" />
      </div>
      <h2 className="text-2xl font-semibold text-zinc-100 mb-3">{title}</h2>
      <p className="text-zinc-400 mb-6">{message}</p>
      <div className="flex flex-col sm:flex-row gap-3">
        <Button onClick={onAction}>{actionLabel}</Button>
        {secondaryLabel && onSecondary && (
          <Button variant="ghost" onClick={onSecondary}>
            {secondaryLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
