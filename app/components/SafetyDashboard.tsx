"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import SafetyResultsPanel, { type SafetyReport } from "./SafetyResultsPanel";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

type SpeechRecognitionInstance = EventTarget & {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventType) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionEventType = {
  results: SpeechRecognitionResultList;
};

declare const webkitSpeechRecognition: { new (): SpeechRecognitionInstance };
declare const SpeechRecognition: { new (): SpeechRecognitionInstance };

type InputMode = "text" | "image" | "audio" | "video";

interface ModalityExtras {
  fileName?: string;
  captureMethod?: "upload" | "camera" | "recording";
  audioTranscript?: string;
  audioDurationSeconds?: number;
  videoFrameCount?: number;
  videoDurationSeconds?: number;
  imageWidth?: number;
  imageHeight?: number;
}

interface ApiResponse {
  success: boolean;
  data?: SafetyReport;
  error?: { code: string; message: string };
  executionInfo?: {
    agentVersion: string;
    modelUsed: string;
    latencyMs: number;
    tokenUsage: { prompt: number; completion: number; total: number };
    attemptCount: number;
    reasoningPassMs?: number;
    synthesisPassMs?: number;
    totalPasses?: number;
  };
  ruleOverridesApplied?: string[];
  agentUpgrades?: string[];
}

interface FeedbackState {
  type: "positive" | "negative" | null;
  submitted: boolean;
}

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

const EXAMPLE_INCIDENTS: { text: string; severity: "critical" | "high" | "medium" | "low" }[] = [
  { text: "Fire and smoke coming from Coach B3 of Rajdhani Express on Platform 2 — passengers screaming", severity: "critical" },
  { text: "Man collapsed unconscious near the ticket counter on Platform 1, not responding", severity: "critical" },
  { text: "Signal failure at Andheri station — all northbound trains stopped, platforms overflowing", severity: "high" },
  { text: "Suspicious unattended bag near Platform 4 entry gate, been there 20 minutes", severity: "high" },
  { text: "Train delayed by 90 minutes at Platform 3, 400+ passengers waiting in heat", severity: "medium" },
  { text: "Platform 2 dangerously crowded, people being pushed toward track edge during boarding", severity: "critical" },
  { text: "OHE wire sparking near Platform 6 — train stopped, passengers nervous", severity: "high" },
  { text: "Unauthorized person spotted walking on tracks near Dadar station outbound side", severity: "high" },
];

const MAX_INPUT_LENGTH = 10000;
const MAX_IMAGE_DIMENSION = 1400;
const IMAGE_QUALITY = 0.75;
const STORAGE_KEY = "railsathi:safety:v2:lastResult";

const SEVERITY_COLORS = {
  critical: "#DC2626",
  high: "#EF4444",
  medium: "#F59E0B",
  low: "#22C55E",
};

// ─────────────────────────────────────────────
// Image compression
// ─────────────────────────────────────────────

async function compressImage(
  base64: string,
  maxWidth = MAX_IMAGE_DIMENSION,
  quality = IMAGE_QUALITY
): Promise<{ compressed: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(maxWidth / img.width, 1);
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d")!.drawImage(img, 0, 0, w, h);
      resolve({
        compressed: canvas.toDataURL("image/jpeg", quality).split(",")[1],
        width: w,
        height: h,
      });
    };
    img.onerror = () => reject(new Error("Image decode failed"));
    img.src = `data:image/jpeg;base64,${base64}`;
  });
}

// ─────────────────────────────────────────────
// Video frame extraction — multiple frames for better coverage
// ─────────────────────────────────────────────

function extractFrameFromVideo(
  src: string,
  timeSeconds: number
): Promise<{ base64: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.crossOrigin = "anonymous";
    const timeout = setTimeout(() => reject(new Error("Frame extraction timeout")), 10000);

    v.onloadedmetadata = () => {
      v.currentTime = Math.min(timeSeconds, v.duration - 0.1);
    };
    v.onseeked = () => {
      clearTimeout(timeout);
      const c = document.createElement("canvas");
      c.width = Math.min(v.videoWidth, MAX_IMAGE_DIMENSION);
      const scale = c.width / v.videoWidth;
      c.height = Math.round(v.videoHeight * scale);
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      resolve({
        base64: c.toDataURL("image/jpeg", IMAGE_QUALITY).split(",")[1],
        width: c.width,
        height: c.height,
      });
    };
    v.onerror = () => { clearTimeout(timeout); reject(new Error("Video load failed")); };
    v.src = src;
  });
}

// ─────────────────────────────────────────────
// Speech recognition helper
// ─────────────────────────────────────────────

function getSpeechRecognition(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === "undefined") return null;
  if (typeof SpeechRecognition !== "undefined") return SpeechRecognition;
  if (typeof webkitSpeechRecognition !== "undefined") return webkitSpeechRecognition;
  return null;
}

// ─────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────

function TabButton({ active, icon, label, badge, onClick }: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  badge?: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`relative flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-[12px] font-semibold transition-all duration-200 ${
        active ? "bg-primary text-white shadow-sm" : "text-muted hover:text-fg hover:bg-hover-bg"
      }`}
    >
      {icon}
      {label}
      {badge && (
        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${active ? "bg-white/20 text-white" : "bg-primary/10 text-primary"}`}>
          {badge}
        </span>
      )}
    </button>
  );
}

function LoadingState({ modality }: { modality: InputMode }) {
  const phases = [
    { label: "Parsing incident", detail: `Processing ${modality} input` },
    { label: "Expert reasoning", detail: "Analyzing hazard chain" },
    { label: "Safety synthesis", detail: "Generating response plan" },
    { label: "Rules validation", detail: "Applying safety policy" },
  ];
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const timings = [1200, 3500, 7000];
    const timers = timings.map((ms, i) =>
      setTimeout(() => setPhase(i + 1), ms)
    );
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center py-14 gap-6">
      <div className="relative w-16 h-16">
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-primary/15"
          animate={{ scale: [1, 1.2, 1] }}
          transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute inset-0 rounded-full border-2 border-primary border-t-transparent"
          animate={{ rotate: 360 }}
          transition={{ duration: 0.9, repeat: Infinity, ease: "linear" }}
        />
        <div className="absolute inset-0 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        </div>
      </div>

      <div className="flex flex-col items-center gap-1.5">
        <p className="text-[15px] font-semibold text-fg">Advanced Safety Analysis</p>
        <AnimatePresence mode="wait">
          <motion.p
            key={phase}
            className="text-[12px] font-medium text-primary"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.3 }}
          >
            {phases[Math.min(phase, phases.length - 1)].label}
          </motion.p>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.p
            key={`detail-${phase}`}
            className="text-[11px] text-subtle"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            {phases[Math.min(phase, phases.length - 1)].detail}
          </motion.p>
        </AnimatePresence>
      </div>

      {/* Phase progress dots */}
      <div className="flex items-center gap-2">
        {phases.map((p, i) => (
          <motion.div
            key={p.label}
            className="flex items-center gap-1.5"
          >
            <motion.div
              className={`w-2 h-2 rounded-full transition-colors duration-500 ${
                i < phase ? "bg-green" : i === phase ? "bg-primary" : "bg-border"
              }`}
              animate={i === phase ? { scale: [1, 1.4, 1] } : {}}
              transition={{ duration: 0.8, repeat: Infinity }}
            />
            {i < phases.length - 1 && (
              <motion.div
                className="w-6 h-0.5 rounded-full"
                style={{ backgroundColor: i < phase ? "var(--green)" : "var(--border)" }}
                animate={{ scaleX: i < phase ? 1 : 0.3 }}
                transition={{ duration: 0.4 }}
              />
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────

export default function SafetyDashboard() {
  const [mode, setMode] = useState<InputMode>("text");
  const [textInput, setTextInput] = useState("");
  const [report, setReport] = useState<SafetyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showExamples, setShowExamples] = useState(false);
  const [processingTime, setProcessingTime] = useState<number | null>(null);
  const [apiResponse, setApiResponse] = useState<ApiResponse | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>({ type: null, submitted: false });
  const [language, setLanguage] = useState<"en" | "hi" | "mr">("en");

  const [imageData, setImageData] = useState<string | null>(null);
  const [audioData, setAudioData] = useState<string | null>(null);
  const [videoData, setVideoData] = useState<string | null>(null);
  const [transcript, setTranscript] = useState("");
  const [transcriptStatus, setTranscriptStatus] = useState<"idle" | "listening" | "done" | "failed">("idle");
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [capturing, setCapturing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [modalityExtras, setModalityExtras] = useState<ModalityExtras>({});
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const errorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Restore last result from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as { report: SafetyReport; apiResponse: ApiResponse; timestamp: number };
        if (Date.now() - parsed.timestamp < 3_600_000) {
          setReport(parsed.report);
          setApiResponse(parsed.apiResponse);
          if (parsed.apiResponse.executionInfo?.latencyMs) {
            setProcessingTime(parsed.apiResponse.executionInfo.latencyMs);
          }
        } else {
          localStorage.removeItem(STORAGE_KEY);
        }
      }
    } catch {}
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cameraStream?.getTracks().forEach((t) => t.stop());
      recognitionRef.current?.abort();
      if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, [cameraStream]);

  const showError = useCallback((msg: string, duration = 10000) => {
    setError(msg);
    if (errorTimerRef.current) clearTimeout(errorTimerRef.current);
    errorTimerRef.current = setTimeout(() => setError(null), duration);
  }, []);

  const persistResult = useCallback((rep: SafetyReport, resp: ApiResponse) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ report: rep, apiResponse: resp, timestamp: Date.now() }));
    } catch {}
  }, []);

  // ── Core analyze function ────────────────────────────────────────────
  const analyze = useCallback(async (
    incidentText: string,
    base64Image?: string,
    inputMode: InputMode = mode,
    extras: ModalityExtras = {}
  ) => {
    if (!incidentText.trim() && !base64Image) return;

    setLoading(true);
    setError(null);
    setReport(null);
    setApiResponse(null);
    setProcessingTime(null);
    setFeedback({ type: null, submitted: false });

    const startTime = performance.now();

    try {
      let compressedImage: string | undefined;
      let imageWidth: number | undefined;
      let imageHeight: number | undefined;

      if (base64Image) {
        try {
          const result = await compressImage(base64Image);
          compressedImage = result.compressed;
          imageWidth = result.width;
          imageHeight = result.height;
        } catch {
          compressedImage = base64Image;
        }
      }

      const finalExtras = {
        ...extras,
        ...(imageWidth ? { imageWidth, imageHeight } : {}),
      };

      const body: Record<string, unknown> = {
        incident: incidentText.trim(),
        language,
        modality: inputMode,
        modalityExtras: finalExtras,
      };
      if (compressedImage) body.image = compressedImage;

      const res = await fetch("/api/agents/safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const json: ApiResponse = await res.json();
      const elapsed = Math.round(performance.now() - startTime);
      setProcessingTime(elapsed);
      setApiResponse(json);

      if (!json.success || !json.data) {
        const errCode = json.error?.code;
        const errMsg = json.error?.message ?? "Assessment failed";
        if (errCode === "RATE_LIMITED") {
          showError("Groq API rate limit reached. Switch to a lighter model or wait a bit. (Free tier: ~100K tokens/day)", 15000);
        } else {
          showError(errMsg);
        }
        return;
      }

      setReport(json.data);
      persistResult(json.data, json);
    } catch (err) {
      const msg = err instanceof TypeError && err.message === "Failed to fetch"
        ? "Cannot reach the safety agent. Make sure the Python backend is running on port 8001."
        : "Failed to connect to the safety agent. Check your connection and try again.";
      showError(msg, 12000);
    } finally {
      setLoading(false);
    }
  }, [mode, language, showError, persistResult]);

  const handleSubmitText = useCallback(() => {
    if (!textInput.trim() || loading) return;
    analyze(textInput.trim(), undefined, "text", {});
  }, [textInput, loading, analyze]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSubmitText();
    }
  };

  const handleExampleClick = (text: string) => {
    setTextInput(text);
    setMode("text");
    analyze(text, undefined, "text", {});
  };

  // ── Image handlers ──────────────────────────────────────────────────
  const handleImageFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setImageData(dataUrl);
      const base64 = dataUrl.split(",")[1];
      const description = textInput.trim() || "Railway incident captured in uploaded image";
      const extras: ModalityExtras = {
        fileName: file.name,
        captureMethod: "upload",
      };
      setModalityExtras(extras);
      analyze(description, base64, "image", extras);
    };
    reader.readAsDataURL(file);
  }, [textInput, analyze]);

  const openCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      setCameraStream(stream);
      setCapturing(true);
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      showError("Camera access denied. Please allow camera permission and try again.");
    }
  }, [showError]);

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const v = videoRef.current;
    const c = canvasRef.current;
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    const dataUrl = c.toDataURL("image/jpeg", 0.9);
    setImageData(dataUrl);
    cameraStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null);
    setCapturing(false);
    const base64 = dataUrl.split(",")[1];
    const description = textInput.trim() || "Real-time camera capture of railway incident at scene";
    const extras: ModalityExtras = {
      captureMethod: "camera",
      imageWidth: v.videoWidth,
      imageHeight: v.videoHeight,
    };
    setModalityExtras(extras);
    analyze(description, base64, "image", extras);
  }, [cameraStream, textInput, analyze]);

  const cancelCamera = useCallback(() => {
    cameraStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null);
    setCapturing(false);
  }, [cameraStream]);

  // ── Audio handlers ──────────────────────────────────────────────────
  const startAudioRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const chunks: BlobPart[] = [];
      const mr = new MediaRecorder(stream, { mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm" });
      mediaRecorderRef.current = mr;

      let durationSecs = 0;
      recordingTimerRef.current = setInterval(() => {
        durationSecs++;
        setRecordingDuration(durationSecs);
      }, 1000);

      mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };

      mr.onstop = async () => {
        if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
        stream.getTracks().forEach((t) => t.stop());

        const blob = new Blob(chunks, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setAudioData(url);
        setRecordingDuration(0);

        // Attempt speech recognition
        const SR = getSpeechRecognition();
        if (SR) {
          setTranscriptStatus("listening");
          const sr = new SR();
          const localeMap: Record<string, string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
          sr.lang = localeMap[language] ?? "en-IN";
          sr.interimResults = false;
          sr.maxAlternatives = 1;
          recognitionRef.current = sr;

          let transcriptText = "";

          sr.onresult = (event) => {
            transcriptText = Array.from(event.results)
              .map((r) => r[0].transcript)
              .join(" ")
              .trim();
          };

          sr.onend = () => {
            if (transcriptText) {
              setTranscript(transcriptText);
              setTranscriptStatus("done");
              const extras: ModalityExtras = {
                captureMethod: "recording",
                audioTranscript: transcriptText,
                audioDurationSeconds: durationSecs,
              };
              setModalityExtras(extras);
              const desc = textInput.trim()
                ? `${textInput.trim()}\n\nVoice report: "${transcriptText}"`
                : `Voice report: "${transcriptText}"`;
              analyze(desc, undefined, "audio", extras);
            } else {
              setTranscriptStatus("failed");
              const extras: ModalityExtras = {
                captureMethod: "recording",
                audioDurationSeconds: durationSecs,
              };
              setModalityExtras(extras);
              const desc = textInput.trim() || "Audio recording submitted — voice report, no transcript available";
              analyze(desc, undefined, "audio", extras);
            }
          };

          sr.onerror = () => {
            setTranscriptStatus("failed");
            const extras: ModalityExtras = {
              captureMethod: "recording",
              audioDurationSeconds: durationSecs,
            };
            setModalityExtras(extras);
            const desc = textInput.trim() || "Audio recording submitted — voice report, transcription not available";
            analyze(desc, undefined, "audio", extras);
          };

          try {
            sr.start();
            // Auto-stop recognition after 15s to prevent hanging
            setTimeout(() => { try { sr.stop(); } catch {} }, 15000);
          } catch {
            setTranscriptStatus("failed");
            const extras: ModalityExtras = { captureMethod: "recording", audioDurationSeconds: durationSecs };
            setModalityExtras(extras);
            analyze(textInput.trim() || "Audio recording submitted", undefined, "audio", extras);
          }
        } else {
          // No speech recognition available
          setTranscriptStatus("failed");
          const extras: ModalityExtras = { captureMethod: "recording", audioDurationSeconds: durationSecs };
          setModalityExtras(extras);
          const desc = textInput.trim() || "Audio recording submitted — voice incident report";
          analyze(desc, undefined, "audio", extras);
        }
      };

      mr.start(250); // collect chunks every 250ms
      setRecording(true);
    } catch {
      showError("Microphone access denied. Please allow microphone permission.");
    }
  }, [language, textInput, analyze, showError]);

  const stopAudioRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state !== "inactive") {
      mediaRecorderRef.current?.stop();
    }
    setRecording(false);
  }, []);

  const handleAudioUpload = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    setAudioData(url);
    const extras: ModalityExtras = { fileName: file.name, captureMethod: "upload" };
    setModalityExtras(extras);
    const desc = textInput.trim() || `Audio incident report: ${file.name}`;
    analyze(desc, undefined, "audio", extras);
  }, [textInput, analyze]);

  // ── Video handlers ──────────────────────────────────────────────────
  const startVideoRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 } },
        audio: true,
      });
      setCameraStream(stream);
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCapturing(true);

      const chunks: BlobPart[] = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      let durationSecs = 0;
      recordingTimerRef.current = setInterval(() => {
        durationSecs++;
        setRecordingDuration(durationSecs);
      }, 1000);

      mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      mr.onstop = async () => {
        if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        setCameraStream(null);
        setCapturing(false);
        setRecordingDuration(0);

        const blob = new Blob(chunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        setVideoData(url);

        // Extract frame from recorded video
        try {
          const { base64 } = await extractFrameFromVideo(url, Math.min(1, durationSecs * 0.3));
          const extras: ModalityExtras = {
            captureMethod: "recording",
            videoDurationSeconds: durationSecs,
            videoFrameCount: 1,
          };
          setModalityExtras(extras);
          const desc = textInput.trim() || "Live video recording of railway incident";
          analyze(desc, base64, "video", extras);
        } catch {
          const extras: ModalityExtras = { captureMethod: "recording", videoDurationSeconds: durationSecs };
          setModalityExtras(extras);
          analyze(textInput.trim() || "Live video recording of railway incident", undefined, "video", extras);
        }
      };

      mr.start(500);
      setRecording(true);
    } catch {
      showError("Camera/microphone access denied.");
    }
  }, [textInput, analyze, showError]);

  const stopVideoRecording = useCallback(() => {
    if (mediaRecorderRef.current?.state !== "inactive") {
      mediaRecorderRef.current?.stop();
    }
    setRecording(false);
  }, []);

  const handleVideoUpload = useCallback(async (file: File) => {
    const url = URL.createObjectURL(file);
    setVideoData(url);

    // Extract up to 3 frames at different points for better coverage
    const frameTimestamps = [1, 3, 6]; // seconds
    let bestFrame: string | undefined;
    let frameCount = 0;

    for (const t of frameTimestamps) {
      try {
        const { base64 } = await extractFrameFromVideo(url, t);
        if (!bestFrame) bestFrame = base64; // use first successful frame
        frameCount++;
      } catch {
        break; // video may be shorter than this timestamp
      }
    }

    const extras: ModalityExtras = {
      fileName: file.name,
      captureMethod: "upload",
      videoFrameCount: frameCount || 1,
    };
    setModalityExtras(extras);

    const desc = textInput.trim() || `Video incident report: ${file.name}`;
    analyze(desc, bestFrame, "video", extras);
  }, [textInput, analyze]);

  // ── Reset ────────────────────────────────────────────────────────────
  const resetAnalysis = useCallback(() => {
    setReport(null);
    setLoading(false);
    setError(null);
    setImageData(null);
    setAudioData(null);
    setVideoData(null);
    setTranscript("");
    setTranscriptStatus("idle");
    setTextInput("");
    setCapturing(false);
    setRecording(false);
    setRecordingDuration(0);
    setProcessingTime(null);
    setApiResponse(null);
    setModalityExtras({});
    setFeedback({ type: null, submitted: false });
    cameraStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null);
    localStorage.removeItem(STORAGE_KEY);
  }, [cameraStream]);

  const retryAnalysis = useCallback(() => {
    if (textInput.trim()) analyze(textInput.trim(), undefined, "text", {});
  }, [textInput, analyze]);

  // ── Derived state ─────────────────────────────────────────────────────
  const isOverLimit = textInput.length > MAX_INPUT_LENGTH;
  const currentMediaPreview =
    mode === "image" ? imageData ?? undefined
    : mode === "video" ? videoData ?? undefined
    : mode === "audio" ? audioData ?? undefined
    : undefined;
  const hasMedia =
    mode === "image" ? !!imageData
    : mode === "audio" ? !!audioData
    : mode === "video" ? !!videoData
    : false;

  return (
    <div className="max-w-5xl mx-auto">
      <div className="rounded-2xl border border-border bg-card-bg shadow-sm overflow-hidden">

        {/* Header */}
        <div className="px-5 py-4 border-b border-border">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <div>
                <h2 className="text-[15px] font-bold text-fg">Advanced Safety Agent</h2>
                <p className="text-[11px] text-muted">Multi-modal · Chain-of-thought reasoning · Life-safety focused</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-green animate-pulse" />
              <span className="text-[10px] text-green font-semibold">Active</span>
            </div>
          </div>
        </div>

        {/* Mode + language tabs */}
        <div className="px-5 pt-3.5 pb-2.5 border-b border-border space-y-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <TabButton
              active={mode === "text"}
              onClick={() => setMode("text")}
              label="Text"
              icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>}
            />
            <TabButton
              active={mode === "image"}
              onClick={() => setMode("image")}
              label="Image"
              badge="AI Vision"
              icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>}
            />
            <TabButton
              active={mode === "audio"}
              onClick={() => setMode("audio")}
              label="Audio"
              badge="Voice"
              icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m-4-8h8" /></svg>}
            />
            <TabButton
              active={mode === "video"}
              onClick={() => setMode("video")}
              label="Video"
              badge="Frames"
              icon={<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>}
            />
          </div>

          <div className="flex items-center gap-1.5 pt-1.5 border-t border-border">
            <span className="text-[10px] text-subtle font-medium mr-0.5">Language:</span>
            {(["en", "hi", "mr"] as const).map((lang) => (
              <button
                key={lang}
                onClick={() => setLanguage(lang)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                  language === lang ? "bg-primary text-white shadow-sm" : "text-muted hover:text-fg hover:bg-hover-bg"
                }`}
              >
                {lang === "en" ? "English" : lang === "hi" ? "हिन्दी" : "मराठी"}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="p-5">

          {/* ── Input state ── */}
          {!loading && !report && (
            <AnimatePresence mode="wait">
              <motion.div
                key={mode}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="space-y-4"
              >
                {/* Text input (visible in all modes) */}
                <div>
                  <textarea
                    ref={textareaRef}
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value.slice(0, MAX_INPUT_LENGTH))}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      mode === "text"
                        ? "Describe the railway incident — what happened, where, who is affected…"
                        : mode === "image"
                        ? "Describe what the image shows — platform, crowd, smoke, damage, train details…"
                        : mode === "audio"
                        ? "Optional: add context about what this recording contains — location, incident type…"
                        : "Describe what the video shows — location, what is happening, visible hazards…"
                    }
                    rows={mode === "text" ? 4 : 2}
                    className="w-full resize-none rounded-xl border border-border bg-bg px-4 py-3 text-[13px] text-fg placeholder:text-subtle focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors"
                  />
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setShowExamples(!showExamples)}
                        className="text-[11px] text-muted hover:text-primary transition-colors font-medium"
                      >
                        {showExamples ? "Hide examples" : "Example incidents"}
                      </button>
                      <span className={`text-[10px] font-medium tabular-nums ${isOverLimit ? "text-red" : "text-subtle"}`}>
                        {textInput.length}/{MAX_INPUT_LENGTH}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {mode === "text" && (
                        <button
                          onClick={handleSubmitText}
                          disabled={!textInput.trim() || isOverLimit}
                          className="relative h-9 px-5 rounded-xl bg-primary text-white text-[12px] font-semibold flex items-center gap-2 overflow-hidden hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
                          Assess Incident
                        </button>
                      )}
                      {mode !== "text" && !hasMedia && (
                        <span className="text-[10px] text-subtle">
                          {mode === "image" ? "Upload or capture image below"
                          : mode === "audio" ? "Record or upload audio below"
                          : "Record or upload video below"}
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-[9px] text-subtle mt-1">
                    {mode === "text" ? "⌘↵ or Ctrl+Enter to submit · Chain-of-thought reasoning · 4-pass analysis" : "Add optional context above, then provide media below"}
                  </p>

                  {/* Example incidents */}
                  <AnimatePresence>
                    {showExamples && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="pt-3 flex flex-wrap gap-1.5">
                          {EXAMPLE_INCIDENTS.map((ex) => (
                            <button
                              key={ex.text}
                              onClick={() => handleExampleClick(ex.text)}
                              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-bg text-[11px] text-muted hover:border-primary/30 hover:bg-primary-bg hover:text-primary transition-all"
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: SEVERITY_COLORS[ex.severity] }}
                              />
                              {ex.text.length > 55 ? ex.text.slice(0, 55) + "…" : ex.text}
                            </button>
                          ))}
                        </div>
                        <p className="text-[9px] text-subtle mt-2 pl-0.5">
                          Dot color indicates severity: <span style={{ color: SEVERITY_COLORS.critical }}>●</span> critical&nbsp;
                          <span style={{ color: SEVERITY_COLORS.high }}>●</span> high&nbsp;
                          <span style={{ color: SEVERITY_COLORS.medium }}>●</span> medium
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* ── Image mode ── */}
                {mode === "image" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-border bg-bg cursor-pointer hover:border-primary/40 hover:bg-primary-bg transition-all group">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*,image/heic,image/heif"
                          className="hidden"
                          onChange={(e) => e.target.files?.[0] && handleImageFile(e.target.files[0])}
                        />
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors">
                          <path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                        <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors font-medium">Upload Image</span>
                        <span className="text-[9px] text-subtle/60 mt-0.5">JPG, PNG, HEIC</span>
                      </label>

                      <button
                        onClick={openCamera}
                        disabled={capturing}
                        className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-border bg-bg hover:border-primary/40 hover:bg-primary-bg transition-all group disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors">
                          <path d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                          <path d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors font-medium">Capture Photo</span>
                        <span className="text-[9px] text-subtle/60 mt-0.5">High-res AI vision</span>
                      </button>
                    </div>

                    {capturing && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="rounded-xl overflow-hidden border border-border"
                      >
                        <video ref={videoRef} autoPlay playsInline className="w-full max-h-64 object-cover" />
                        <canvas ref={canvasRef} className="hidden" />
                        <div className="flex gap-2 p-3 bg-bg">
                          <button onClick={capturePhoto} className="flex-1 h-9 rounded-lg bg-primary text-white text-[12px] font-semibold hover:bg-primary-hover transition-colors">
                            Capture & Analyze
                          </button>
                          <button onClick={cancelCamera} className="h-9 px-4 rounded-lg border border-border text-[12px] font-medium text-muted hover:bg-hover-bg transition-colors">
                            Cancel
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {imageData && !capturing && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.96 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className="rounded-xl overflow-hidden border border-border relative group"
                      >
                        <img src={imageData} alt="Incident" className="w-full max-h-64 object-contain bg-bg" />
                        <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => { setImageData(null); if (fileInputRef.current) fileInputRef.current.value = ""; }}
                            className="h-7 px-2.5 rounded-lg bg-bg/90 border border-border text-[10px] font-medium text-muted hover:text-red transition-colors"
                          >
                            Remove
                          </button>
                        </div>
                      </motion.div>
                    )}

                    <p className="text-[10px] text-subtle">
                      Image is analyzed using AI vision — smoke, fire, crowd density, infrastructure damage, and safety hazards are detected.
                    </p>
                  </div>
                )}

                {/* ── Audio mode ── */}
                {mode === "audio" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-border bg-bg cursor-pointer hover:border-primary/40 hover:bg-primary-bg transition-all group">
                        <input
                          type="file"
                          accept="audio/*,.m4a,.mp3,.wav,.ogg,.aac"
                          className="hidden"
                          onChange={(e) => e.target.files?.[0] && handleAudioUpload(e.target.files[0])}
                        />
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors">
                          <path d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                        </svg>
                        <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors font-medium">Upload Audio</span>
                        <span className="text-[9px] text-subtle/60 mt-0.5">MP3, WAV, M4A, AAC</span>
                      </label>

                      <button
                        onClick={recording ? stopAudioRecording : startAudioRecording}
                        disabled={loading}
                        className={`flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed transition-all disabled:opacity-50 ${
                          recording
                            ? "border-[#EF4444] bg-[#FEF2F2] dark:bg-red-bg"
                            : "border-border bg-bg hover:border-primary/40 hover:bg-primary-bg group"
                        }`}
                      >
                        {recording ? (
                          <>
                            <motion.div
                              animate={{ scale: [1, 1.15, 1] }}
                              transition={{ duration: 0.8, repeat: Infinity }}
                              className="w-10 h-10 rounded-full bg-[#EF4444]/10 flex items-center justify-center"
                            >
                              <div className="w-4 h-4 rounded-sm bg-[#EF4444]" />
                            </motion.div>
                            <span className="text-[11px] text-red mt-2 font-bold">
                              {recordingDuration > 0 ? `${recordingDuration}s recording` : "Recording…"}
                            </span>
                            <span className="text-[9px] text-red/70 mt-0.5">Tap to stop & analyze</span>
                          </>
                        ) : (
                          <>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors">
                              <path d="M12 1a3 3 0 00-3 3v8a3 3 0 006 0V4a3 3 0 00-3-3z" />
                              <path d="M19 10v2a7 7 0 01-14 0v-2" />
                              <line x1="12" y1="19" x2="12" y2="23" />
                              <line x1="8" y1="23" x2="16" y2="23" />
                            </svg>
                            <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors font-medium">Record Voice</span>
                            <span className="text-[9px] text-subtle/60 mt-0.5">Auto-transcribed</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Transcript status */}
                    {transcriptStatus !== "idle" && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`p-3 rounded-xl border ${
                          transcriptStatus === "done"
                            ? "bg-bg border-green/30"
                            : transcriptStatus === "listening"
                            ? "bg-primary/5 border-primary/20"
                            : "bg-hover-bg border-border"
                        }`}
                      >
                        <div className="flex items-center gap-2 mb-1">
                          {transcriptStatus === "listening" && (
                            <motion.div
                              animate={{ opacity: [1, 0.3, 1] }}
                              transition={{ duration: 0.8, repeat: Infinity }}
                              className="w-2 h-2 rounded-full bg-primary"
                            />
                          )}
                          <p className="text-[9px] font-bold uppercase tracking-widest text-subtle">
                            {transcriptStatus === "listening" ? "Transcribing speech…"
                              : transcriptStatus === "done" ? "Transcript"
                              : "Transcript unavailable"}
                          </p>
                        </div>
                        {transcript && (
                          <p className="text-[13px] text-fg leading-relaxed">"{transcript}"</p>
                        )}
                        {transcriptStatus === "failed" && !transcript && (
                          <p className="text-[11px] text-muted">
                            Speech recognition not available. Assessment uses audio context description.
                          </p>
                        )}
                      </motion.div>
                    )}

                    {audioData && !recording && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="flex items-center gap-3 p-3 rounded-xl bg-bg border border-border"
                      >
                        <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M9 18V5l12-2v13" />
                            <circle cx="6" cy="18" r="3" />
                            <circle cx="18" cy="16" r="3" />
                          </svg>
                        </div>
                        <audio src={audioData} controls className="flex-1 h-8 min-w-0" />
                      </motion.div>
                    )}

                    <p className="text-[10px] text-subtle">
                      Voice reports are automatically transcribed and analyzed. Describe what you see while recording for best results.
                    </p>
                  </div>
                )}

                {/* ── Video mode ── */}
                {mode === "video" && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-border bg-bg cursor-pointer hover:border-primary/40 hover:bg-primary-bg transition-all group">
                        <input
                          type="file"
                          accept="video/*,.mov,.mp4,.webm,.avi"
                          className="hidden"
                          onChange={(e) => e.target.files?.[0] && handleVideoUpload(e.target.files[0])}
                        />
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors">
                          <path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors font-medium">Upload Video</span>
                        <span className="text-[9px] text-subtle/60 mt-0.5">MP4, MOV, WebM — up to 3 frames</span>
                      </label>

                      <button
                        onClick={recording ? stopVideoRecording : startVideoRecording}
                        disabled={loading}
                        className={`flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed transition-all disabled:opacity-50 ${
                          recording
                            ? "border-[#EF4444] bg-[#FEF2F2] dark:bg-red-bg"
                            : "border-border bg-bg hover:border-primary/40 hover:bg-primary-bg group"
                        }`}
                      >
                        {recording ? (
                          <>
                            <motion.div
                              animate={{ scale: [1, 1.15, 1] }}
                              transition={{ duration: 0.8, repeat: Infinity }}
                              className="w-10 h-10 rounded-full bg-[#EF4444]/10 flex items-center justify-center"
                            >
                              <div className="w-4 h-4 rounded-sm bg-[#EF4444]" />
                            </motion.div>
                            <span className="text-[11px] text-red mt-2 font-bold">
                              {recordingDuration > 0 ? `${recordingDuration}s video` : "Recording…"}
                            </span>
                            <span className="text-[9px] text-red/70 mt-0.5">Tap to stop & analyze</span>
                          </>
                        ) : (
                          <>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors">
                              <path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                            </svg>
                            <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors font-medium">Record Video</span>
                            <span className="text-[9px] text-subtle/60 mt-0.5">Frame extraction + AI analysis</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Live recording preview */}
                    {capturing && mode === "video" && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        className="rounded-xl overflow-hidden border border-[#EF4444]/40"
                      >
                        <div className="relative">
                          <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-64 object-cover" />
                          {recording && (
                            <div className="absolute top-3 left-3 flex items-center gap-2 bg-black/60 rounded-full px-2.5 py-1">
                              <motion.div
                                animate={{ opacity: [1, 0, 1] }}
                                transition={{ duration: 1, repeat: Infinity }}
                                className="w-2 h-2 rounded-full bg-[#EF4444]"
                              />
                              <span className="text-white text-[10px] font-bold">
                                REC {recordingDuration > 0 ? `${recordingDuration}s` : ""}
                              </span>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}

                    {videoData && !recording && !capturing && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="rounded-xl overflow-hidden border border-border"
                      >
                        <video src={videoData} controls className="w-full max-h-64" />
                      </motion.div>
                    )}

                    {modalityExtras.videoFrameCount && modalityExtras.videoFrameCount > 0 && (
                      <div className="flex items-center gap-2 text-[10px] text-subtle">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4" /><circle cx="12" cy="12" r="10" /></svg>
                        {modalityExtras.videoFrameCount} frame{modalityExtras.videoFrameCount > 1 ? "s" : ""} extracted for AI analysis
                      </div>
                    )}

                    <p className="text-[10px] text-subtle">
                      Up to 3 key frames are extracted from uploaded videos. Live recordings capture the critical moment.
                    </p>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}

          {/* ── Loading state ── */}
          {loading && <LoadingState modality={mode} />}

          {/* ── Error state ── */}
          {error && !loading && !report && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              <div className="flex items-start gap-3 p-4 rounded-xl bg-[#FEF2F2] dark:bg-red-bg border border-[#FECACA] dark:border-red-border">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--red)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0">
                  <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                </svg>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] text-[#991B1B] dark:text-red font-medium leading-snug">{error}</p>
                  {processingTime && (
                    <p className="text-[11px] text-[#991B1B]/70 dark:text-red/70 mt-1">Failed after {processingTime}ms</p>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                {(textInput.trim() || hasMedia) && (
                  <button
                    onClick={retryAnalysis}
                    className="h-8 px-4 rounded-lg bg-primary text-white text-[11px] font-semibold hover:bg-primary-hover transition-colors flex items-center gap-1.5"
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 4v6h6M23 20v-6h-6" />
                      <path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" />
                    </svg>
                    Retry
                  </button>
                )}
                <button
                  onClick={resetAnalysis}
                  className="h-8 px-4 rounded-lg border border-border text-[11px] font-medium text-muted hover:bg-hover-bg transition-colors"
                >
                  New incident
                </button>
              </div>
            </motion.div>
          )}

          {/* ── Results state ── */}
          {!loading && !error && (report || apiResponse?.data) && (
            <SafetyResultsPanel
              report={(report ?? apiResponse!.data)!}
              inputType={mode}
              mediaPreview={currentMediaPreview}
              onReset={resetAnalysis}
              executionInfo={apiResponse?.executionInfo}
              ruleOverridesApplied={apiResponse?.ruleOverridesApplied}
              feedback={feedback}
              onFeedback={(type) => {
                if (!feedback.submitted) setFeedback({ type, submitted: true });
              }}
              agentUpgrades={apiResponse?.agentUpgrades}
            />
          )}
        </div>
      </div>
    </div>
  );
}
