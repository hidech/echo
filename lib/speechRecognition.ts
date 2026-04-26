type WSRConstructor = new () => SpeechRecognitionLike;

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    [index: number]: { transcript: string };
    length: number;
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

export interface SpeechHandle {
  stop: () => void;
  isAvailable: boolean;
}

export function startSpeechRecognition(
  onUpdate: (finalTranscript: string, interim: string) => void
): SpeechHandle {
  const w = window as unknown as {
    SpeechRecognition?: WSRConstructor;
    webkitSpeechRecognition?: WSRConstructor;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;

  if (!Ctor) {
    return { stop: () => {}, isAvailable: false };
  }

  const recognition = new Ctor();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = "es-ES";

  let finalTranscript = "";

  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0].transcript;
      if (result.isFinal) {
        finalTranscript += text + " ";
      } else {
        interim += text;
      }
    }
    onUpdate(finalTranscript.trim(), interim.trim());
  };

  recognition.onerror = (event) => {
    if (event.error === "no-speech" || event.error === "aborted") return;
    console.warn("SpeechRecognition error:", event.error);
  };

  recognition.onend = () => {
    // browser auto-stops; we only consume what we got
  };

  try {
    recognition.start();
  } catch (e) {
    console.warn("SpeechRecognition start failed:", e);
    return { stop: () => {}, isAvailable: false };
  }

  return {
    stop: () => {
      try {
        recognition.stop();
      } catch {}
    },
    isAvailable: true,
  };
}
