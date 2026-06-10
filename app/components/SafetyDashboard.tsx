"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import SafetyResultsPanel, { type SafetyReport } from "./SafetyResultsPanel";

type SpeechRecognitionInstance = EventTarget & {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventType) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
};

type SpeechRecognitionEventType = {
  results: SpeechRecognitionResultList;
};

declare const webkitSpeechRecognition: {
  new (): SpeechRecognitionInstance;
};

type InputMode = "text" | "image" | "audio" | "video";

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
  };
  ruleOverridesApplied?: string[];
}

interface FeedbackState {
  type: "positive" | "negative" | null;
  submitted: boolean;
}

const EXAMPLE_INCIDENTS = [
  "Train delayed by 90 minutes at Platform 3",
  "Smoke detected near Coach B3 of the Shatabdi Express",
  "Passenger fainted on Platform 2 near the ticket counter",
  "Signal failure at Andheri station — all trains held",
  "Unauthorized person spotted near the high-speed rail tracks",
];

const MAX_INPUT_LENGTH = 10000;
const MAX_IMAGE_DIMENSION = 1280;
const IMAGE_COMPRESSION_QUALITY = 0.7;

async function compressBase64Image(base64: string, maxWidth = MAX_IMAGE_DIMENSION, quality = IMAGE_COMPRESSION_QUALITY): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(maxWidth / img.width, 1);
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(img, 0, 0, w, h);
      resolve(c.toDataURL("image/jpeg", quality).split(",")[1]);
    };
    img.onerror = () => reject(new Error("Failed to decode image"));
    img.src = `data:image/jpeg;base64,${base64}`;
  });
}

const STORAGE_KEY = "railsathi:safety:lastResult";

function TabButton({ mode, active, icon, label, onClick }: { mode: InputMode; active: boolean; icon: string; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-[12px] font-semibold transition-all duration-200 ${active ? "bg-primary text-white shadow-sm" : "text-muted hover:text-fg hover:bg-hover-bg"}`}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
      {label}
    </button>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-5">
      <div className="relative w-16 h-16">
        <motion.div className="absolute inset-0 rounded-full border-2 border-primary/20" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} />
        <motion.div className="absolute inset-0 rounded-full border-2 border-primary border-t-transparent" animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }} />
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div className="w-6 h-6 rounded-lg bg-primary/10 flex items-center justify-center" animate={{ scale: [1, 1.1, 1] }} transition={{ duration: 1.5, repeat: Infinity }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
          </motion.div>
        </div>
      </div>
      <div className="flex flex-col items-center gap-2">
        <p className="text-[15px] font-semibold text-fg">Safety Agent Analyzing</p>
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => <motion.div key={i} className="w-1.5 h-1.5 rounded-full bg-primary" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }} />)}
        </div>
        <p className="text-[11px] text-subtle">Evaluating severity, risk, impact, and urgency</p>
      </div>
    </div>
  );
}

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
  const [autoDismissTimer, setAutoDismissTimer] = useState<ReturnType<typeof setTimeout> | null>(null);

  const [imageData, setImageData] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [audioData, setAudioData] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [videoData, setVideoData] = useState<string | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);

  const [recording, setRecording] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as { report: SafetyReport; apiResponse: ApiResponse; timestamp: number };
        const age = Date.now() - parsed.timestamp;
        if (age < 3600000) {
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

  useEffect(() => {
    return () => {
      if (cameraStream) cameraStream.getTracks().forEach((t) => t.stop());
      if (recognitionRef.current) recognitionRef.current.abort();
      if (autoDismissTimer) clearTimeout(autoDismissTimer);
    };
  }, [cameraStream, autoDismissTimer]);

  const persistResult = useCallback((rep: SafetyReport, resp: ApiResponse) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        report: rep,
        apiResponse: resp,
        timestamp: Date.now(),
      }));
    } catch {}
  }, []);

  const analyze = useCallback(async (incidentText: string, base64Image?: string) => {
    setLoading(true);
    setError(null);
    setReport(null);
    setApiResponse(null);
    setProcessingTime(null);
    setFeedback({ type: null, submitted: false });

    const startTime = performance.now();

    try {
      let imageToSend = base64Image;
      if (base64Image) {
        try {
          imageToSend = await compressBase64Image(base64Image);
        } catch {
          imageToSend = base64Image;
        }
      }

      const body: Record<string, string> = { incident: incidentText, language };
      if (imageToSend) body.image = imageToSend;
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
        setError(json.error?.message ?? "Assessment failed");
        if (autoDismissTimer) clearTimeout(autoDismissTimer);
        const timer = setTimeout(() => setError(null), 8000);
        setAutoDismissTimer(timer);
        return;
      }
      setReport(json.data);
      persistResult(json.data, json);
    } catch {
      setError("Failed to connect to the safety agent. Check your connection and try again.");
      if (autoDismissTimer) clearTimeout(autoDismissTimer);
      const timer = setTimeout(() => setError(null), 8000);
      setAutoDismissTimer(timer);
    } finally {
      setLoading(false);
    }
  }, [autoDismissTimer, persistResult, language]);

  const handleSubmitText = () => {
    if (!textInput.trim() || loading) return;
    analyze(textInput.trim());
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      handleSubmitText();
    }
  };

  const handleExampleClick = (t: string) => {
    setTextInput(t);
    setMode("text");
    analyze(t);
  };

  const buildIncidentText = useCallback((mediaContext: string): string => {
    const trimmed = textInput.trim();
    if (trimmed && mediaContext) return `${trimmed}\n\n${mediaContext}`;
    return trimmed || mediaContext;
  }, [textInput]);

  const handleImageUpload = (file: File) => {
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      const data = e.target?.result as string;
      setImageData(data);
      const base64 = data.split(",")[1];
      analyze(buildIncidentText(`Image analysis of railway incident: ${file.name}`), base64);
    };
    reader.readAsDataURL(file);
  };

  const openCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      setCameraStream(stream);
      setCapturing(true);
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch { setError("Camera access denied."); }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const v = videoRef.current; const c = canvasRef.current;
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    const data = c.toDataURL("image/jpeg", 0.9);
    setImageData(data);
    cameraStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null); setCapturing(false);
    const base64 = data.split(",")[1];
    analyze(buildIncidentText("Real-time photo capture of railway incident"), base64);
  };

  const cancelCamera = () => {
    cameraStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null); setCapturing(false);
  };

  const startAudioRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: BlobPart[] = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = async () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        setAudioBlob(blob);
        setAudioData(URL.createObjectURL(blob));
        stream.getTracks().forEach((t) => t.stop());

        if (typeof webkitSpeechRecognition !== "undefined") {
          const sr = new webkitSpeechRecognition();
          const localeMap: Record<string, string> = { en: "en-US", hi: "hi-IN", mr: "mr-IN" };
          sr.lang = localeMap[language] ?? "en-US"; sr.interimResults = false; sr.maxAlternatives = 1;
          recognitionRef.current = sr;
          sr.onresult = (event) => {
            const t = event.results[0][0].transcript;
            setTranscript(t);
            analyze(buildIncidentText(`Audio transcript of railway incident: ${t}`));
          };
          sr.onerror = () => {
            const t = "Audio recording captured — analyzing audio context";
            setTranscript(t);
            analyze(buildIncidentText(t));
          };
          try { sr.start(); } catch { analyze(buildIncidentText("Audio recording captured — analyzing audio")); }
        } else {
          analyze(buildIncidentText("Audio recording captured — analyzing audio"));
        }
      };
      mr.start();
      setRecording(true);
    } catch { setError("Microphone access denied."); }
  };

  const stopAudioRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const handleAudioUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const data = e.target?.result as string;
      setAudioData(data);
      setAudioBlob(file);
      analyze(buildIncidentText(`Audio incident report: ${file.name}`));
    };
    reader.readAsDataURL(file);
  };

  const startVideoRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: true });
      setCameraStream(stream);
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCapturing(true);

      const chunks: BlobPart[] = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = () => {
        const blob = new Blob(chunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        setVideoData(url);
        setVideoFile(new File([blob], "incident-recording.webm", { type: "video/webm" }));
        stream.getTracks().forEach((t) => t.stop());
        setCameraStream(null); setCapturing(false);
        extractFrameFromBlob(blob);
      };
      mr.start();
      setRecording(true);
    } catch { setError("Camera/microphone access denied."); }
  };

  const stopVideoRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const extractFrameFromBlob = (blob: Blob) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      v.currentTime = 1;
      v.onseeked = () => {
        const c = document.createElement("canvas");
        c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext("2d")!.drawImage(v, 0, 0);
        const data = c.toDataURL("image/jpeg", 0.8);
        const base64 = data.split(",")[1];
        setImageData(data);
        analyze(buildIncidentText("Video recording of railway incident — key frame analysis"), base64);
      };
    };
    v.src = URL.createObjectURL(blob);
  };

  const handleVideoUpload = (file: File) => {
    const url = URL.createObjectURL(file);
    setVideoData(url);
    setVideoFile(file);

    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      v.currentTime = 1;
      v.onseeked = () => {
        const c = document.createElement("canvas");
        c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext("2d")!.drawImage(v, 0, 0);
        const data = c.toDataURL("image/jpeg", 0.8);
        const base64 = data.split(",")[1];
        analyze(buildIncidentText(`Video incident report: ${file.name}`), base64);
      };
    };
    v.src = url;
  };

  const resetAnalysis = () => {
    setReport(null); setLoading(false); setError(null);
    setImageData(null); setImageFile(null); setAudioData(null); setAudioBlob(null);
    setVideoData(null); setVideoFile(null); setTranscript(""); setTextInput("");
    setCapturing(false); setRecording(false);
    setProcessingTime(null); setApiResponse(null);
    setFeedback({ type: null, submitted: false });
    cameraStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null);
    localStorage.removeItem(STORAGE_KEY);
  };

  const handleFeedback = (type: "positive" | "negative") => {
    if (feedback.submitted) return;
    setFeedback({ type, submitted: true });
  };

  const retryAnalysis = () => {
    if (textInput.trim()) {
      analyze(textInput.trim());
    }
  };

  const charsRemaining = MAX_INPUT_LENGTH - textInput.length;
  const isOverLimit = charsRemaining < 0;
  const currentMediaPreview = mode === "image" ? imageData : mode === "video" ? videoData : mode === "audio" ? audioData : undefined;
  const hasMedia = mode === "image" ? !!imageData : mode === "audio" ? !!audioData : mode === "video" ? !!videoData : false;

  return (
    <div className="max-w-5xl mx-auto">
      <div className="rounded-2xl border border-border bg-card-bg shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-fg">Safety Agent</h2>
              <p className="text-[11px] text-muted">Incident Intelligence Engine — Multi-modal Analysis</p>
            </div>
          </div>
        </div>

        <div className="px-5 pt-4 pb-2 border-b border-border">
          <div className="flex items-center gap-2 flex-wrap">
            <TabButton mode="text" active={mode === "text"} onClick={() => setMode("text")} icon="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" label="Text" />
            <TabButton mode="image" active={mode === "image"} onClick={() => setMode("image")} icon="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" label="Image" />
            <TabButton mode="audio" active={mode === "audio"} onClick={() => setMode("audio")} icon="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m-4-8h8" label="Audio" />
            <TabButton mode="video" active={mode === "video"} onClick={() => setMode("video")} icon="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" label="Video" />
          </div>
          <div className="flex items-center gap-1 mt-2 pt-2 border-t border-border">
            <span className="text-[10px] text-subtle font-medium mr-1">Language:</span>
            {(["en", "hi", "mr"] as const).map((lang) => (
              <button key={lang} onClick={() => setLanguage(lang)} className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${language === lang ? "bg-primary text-white shadow-sm" : "text-muted hover:text-fg hover:bg-hover-bg"}`}>
                {lang === "en" ? "English" : lang === "hi" ? "हिन्दी" : "मराठी"}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5">
          {!loading && !report && (
            <AnimatePresence mode="wait">
              <motion.div key={mode} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
                <div className="space-y-4">
                  <div>
                    <textarea
                      ref={textareaRef}
                      value={textInput}
                      onChange={(e) => setTextInput(e.target.value.slice(0, MAX_INPUT_LENGTH))}
                      onKeyDown={handleKeyDown}
                      placeholder={
                        mode === "text" ? "Describe the railway incident in detail…" :
                        mode === "image" ? "Describe what the image shows — location, visible hazards, train details, crowd, etc.…" :
                        mode === "audio" ? "Describe what this audio recording contains — incident type, location, any context…" :
                        "Describe what this video shows — location, incident type, visible conditions…"
                      }
                      rows={3}
                      className="w-full resize-none rounded-xl border border-border bg-bg px-4 py-3 text-[13px] text-fg placeholder:text-subtle focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20 transition-colors"
                    />
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-3">
                        <button onClick={() => setShowExamples(!showExamples)} className="text-[11px] text-muted hover:text-primary transition-colors font-medium">
                          {showExamples ? "Hide examples" : "Example incidents"}
                        </button>
                        <span className={`text-[10px] font-medium tabular-nums ${isOverLimit ? "text-red" : "text-subtle"}`}>
                          {textInput.length}/{MAX_INPUT_LENGTH}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {mode !== "text" && !hasMedia && (
                          <span className="text-[10px] text-subtle">{mode === "image" ? "Upload an image" : mode === "audio" ? "Upload or record audio" : "Upload or record video"} below</span>
                        )}
                        {mode === "text" && (
                          <button onClick={handleSubmitText} disabled={!textInput.trim() || isOverLimit} className="relative h-9 px-5 rounded-xl bg-primary text-white text-[12px] font-semibold flex items-center gap-2 overflow-hidden hover:bg-primary-hover active:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                            <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full hover:translate-x-full transition-transform duration-700 pointer-events-none" />
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
                            Assess Incident
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-[9px] text-subtle mt-1.5 pl-0.5">
                      {mode === "text" ? "Press Ctrl+Enter to submit" : "Describe the situation above, then {media mode} below"}
                    </p>
                    <AnimatePresence>
                      {showExamples && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
                          <div className="pt-3 pb-1 flex flex-wrap gap-1.5">
                            {EXAMPLE_INCIDENTS.map((t) => (
                              <button key={t} onClick={() => handleExampleClick(t)} className="px-2.5 py-1.5 rounded-lg border border-border bg-bg text-[11px] text-muted hover:border-primary/30 hover:bg-primary-bg hover:text-primary transition-all">
                                {t.length > 50 ? t.slice(0, 50) + "…" : t}
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {mode === "image" && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-border bg-bg cursor-pointer hover:border-primary/40 hover:bg-primary-bg transition-all group">
                          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleImageUpload(e.target.files[0])} />
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors"><path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                          <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors">Upload Image</span>
                        </label>
                        <button onClick={openCamera} disabled={capturing} className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-border bg-bg hover:border-primary/40 hover:bg-primary-bg transition-all group disabled:opacity-50">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors"><path d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                          <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors">Capture Photo</span>
                        </button>
                      </div>

                      {capturing && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="rounded-xl overflow-hidden border border-border">
                          <video ref={videoRef} autoPlay playsInline className="w-full max-h-64 object-cover" />
                          <div className="flex gap-2 p-3 bg-bg">
                            <button onClick={capturePhoto} className="flex-1 h-9 rounded-lg bg-primary text-white text-[12px] font-semibold hover:bg-primary-hover transition-colors">Capture & Analyze</button>
                            <button onClick={cancelCamera} className="h-9 px-4 rounded-lg border border-border text-[12px] font-medium text-muted hover:bg-hover-bg transition-colors">Cancel</button>
                          </div>
                        </motion.div>
                      )}

                      {imageData && !capturing && (
                        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="rounded-xl overflow-hidden border border-border">
                          <img src={imageData} alt="Captured" className="w-full max-h-64 object-contain bg-bg" />
                        </motion.div>
                      )}
                    </div>
                  )}

                  {mode === "audio" && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-border bg-bg cursor-pointer hover:border-primary/40 hover:bg-primary-bg transition-all group">
                          <input type="file" accept="audio/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleAudioUpload(e.target.files[0])} />
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors"><path d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" /></svg>
                          <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors">Upload Audio</span>
                        </label>
                        <button onClick={recording ? stopAudioRecording : startAudioRecording} disabled={loading} className={`flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed transition-all group disabled:opacity-50 ${recording ? "border-[#EF4444] bg-[#FEF2F2] dark:bg-red-bg" : "border-border bg-bg hover:border-primary/40 hover:bg-primary-bg"}`}>
                          {recording ? (
                            <>
                              <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 0.8, repeat: Infinity }} className="w-10 h-10 rounded-full bg-[#EF4444]/10 flex items-center justify-center">
                                <div className="w-4 h-4 rounded-sm bg-[#EF4444]" />
                              </motion.div>
                              <span className="text-[11px] text-red mt-1.5 font-semibold">Recording…</span>
                              <span className="text-[9px] text-red/70">Tap to stop</span>
                            </>
                          ) : (
                            <>
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors"><path d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m-4-8h8" /></svg>
                              <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors">Record Audio</span>
                            </>
                          )}
                        </button>
                      </div>

                      {transcript && (
                        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="p-3 rounded-xl bg-bg border border-border">
                          <p className="text-[9px] font-bold uppercase tracking-widest text-subtle mb-1">Transcript</p>
                          <p className="text-[13px] text-fg">{transcript}</p>
                        </motion.div>
                      )}

                      {audioData && !recording && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3 p-3 rounded-xl bg-bg border border-border">
                          <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
                          </div>
                          <audio src={audioData} controls className="flex-1 h-8" />
                        </motion.div>
                      )}
                    </div>
                  )}

                  {mode === "video" && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-border bg-bg cursor-pointer hover:border-primary/40 hover:bg-primary-bg transition-all group">
                          <input type="file" accept="video/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleVideoUpload(e.target.files[0])} />
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors"><path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                          <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors">Upload Video</span>
                        </label>
                        <button onClick={recording ? stopVideoRecording : startVideoRecording} disabled={loading} className={`flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed transition-all group disabled:opacity-50 ${recording ? "border-[#EF4444] bg-[#FEF2F2] dark:bg-red-bg" : "border-border bg-bg hover:border-primary/40 hover:bg-primary-bg"}`}>
                          {recording ? (
                            <>
                              <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 0.8, repeat: Infinity }} className="w-10 h-10 rounded-full bg-[#EF4444]/10 flex items-center justify-center">
                                <div className="w-4 h-4 rounded-sm bg-[#EF4444]" />
                              </motion.div>
                              <span className="text-[11px] text-red mt-1.5 font-semibold">Recording…</span>
                              <span className="text-[9px] text-red/70">Tap to stop</span>
                            </>
                          ) : (
                            <>
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--subtle)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[var(--primary)] transition-colors"><path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                              <span className="text-[11px] text-subtle mt-1.5 group-hover:text-primary transition-colors">Record Video</span>
                            </>
                          )}
                        </button>
                      </div>

                      {capturing && mode === "video" && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="rounded-xl overflow-hidden border border-border">
                          <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-64 object-cover" />
                        </motion.div>
                      )}

                      {videoData && !recording && !capturing && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl overflow-hidden border border-border">
                          <video src={videoData} controls className="w-full max-h-64" />
                        </motion.div>
                      )}
                    </div>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          )}

          {loading && <LoadingState />}

          {error && !loading && !report && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
              <div className="flex items-center gap-3 p-4 rounded-xl bg-[#FEF2F2] dark:bg-red-bg border border-[#FECACA] dark:border-red-border">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--red)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
                <div className="flex-1">
                  <p className="text-[13px] text-[#991B1B] dark:text-red font-medium">{error}</p>
                  {processingTime && (
                    <p className="text-[11px] text-[#991B1B]/70 dark:text-red/70 mt-0.5">Failed after {processingTime}ms</p>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                {textInput.trim() && (
                  <button onClick={retryAnalysis} className="h-8 px-4 rounded-lg bg-primary text-white text-[11px] font-semibold hover:bg-primary-hover transition-colors flex items-center gap-1.5">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M1 4v6h6M23 20v-6h-6" /><path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15" /></svg>
                    Retry
                  </button>
                )}
                <button onClick={resetAnalysis} className="h-8 px-4 rounded-lg border border-border text-[11px] font-medium text-muted hover:bg-hover-bg transition-colors">Try again</button>
              </div>
            </motion.div>
          )}

          {!loading && !error && (report || apiResponse?.data) && (
            <SafetyResultsPanel
              report={(report ?? apiResponse!.data)!}
              inputType={mode}
              mediaPreview={currentMediaPreview ?? undefined}
              onReset={resetAnalysis}
              executionInfo={apiResponse?.executionInfo ?? undefined}
              ruleOverridesApplied={apiResponse?.ruleOverridesApplied ?? undefined}
              feedback={feedback}
              onFeedback={handleFeedback}
            />
          )}
        </div>
      </div>
    </div>
  );
}
