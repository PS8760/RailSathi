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

const EXAMPLE_INCIDENTS = [
  "Train delayed by 90 minutes at Platform 3",
  "Smoke detected near Coach B3 of the Shatabdi Express",
  "Passenger fainted on Platform 2 near the ticket counter",
  "Signal failure at Andheri station — all trains held",
  "Unauthorized person spotted near the high-speed rail tracks",
];

function TabButton({ mode, active, icon, label, onClick }: { mode: InputMode; active: boolean; icon: string; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-[12px] font-semibold transition-all duration-200 ${active ? "bg-[#2563EB] text-white shadow-sm" : "text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"}`}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
      {label}
    </button>
  );
}

function LoadingState() {
  return (
    <div className="flex flex-col items-center justify-center py-16 gap-5">
      <div className="relative w-16 h-16">
        <motion.div className="absolute inset-0 rounded-full border-2 border-[#2563EB]/20" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }} />
        <motion.div className="absolute inset-0 rounded-full border-2 border-[#2563EB] border-t-transparent" animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }} />
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div className="w-6 h-6 rounded-lg bg-[#2563EB]/10 flex items-center justify-center" animate={{ scale: [1, 1.1, 1] }} transition={{ duration: 1.5, repeat: Infinity }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
          </motion.div>
        </div>
      </div>
      <div className="flex flex-col items-center gap-2">
        <p className="text-[15px] font-semibold text-[#0F172A]">Safety Agent Analyzing</p>
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => <motion.div key={i} className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }} />)}
        </div>
        <p className="text-[11px] text-[#94A3B8]">Evaluating severity, risk, impact, and urgency</p>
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

  useEffect(() => {
    return () => {
      if (cameraStream) cameraStream.getTracks().forEach((t) => t.stop());
      if (recognitionRef.current) recognitionRef.current.abort();
    };
  }, [cameraStream]);

  const analyze = useCallback(async (incidentText: string, base64Image?: string) => {
    setLoading(true); setError(null); setReport(null);
    try {
      const body: Record<string, string> = { incident: incidentText };
      if (base64Image) body.image = base64Image;
      const res = await fetch("/api/agents/safety", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!json.success || !json.data) { setError(json.error?.message ?? "Assessment failed"); return; }
      setReport(json.data);
    } catch { setError("Failed to connect to the safety agent."); }
    finally { setLoading(false); }
  }, []);

  const handleSubmitText = () => {
    if (!textInput.trim() || loading) return;
    analyze(textInput.trim());
  };

  const handleExampleClick = (t: string) => {
    setTextInput(t); setMode("text"); analyze(t);
  };

  const handleImageUpload = (file: File) => {
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = (e) => {
      const data = e.target?.result as string;
      setImageData(data);
      const base64 = data.split(",")[1];
      analyze(`Image analysis of railway incident: ${file.name}`, base64);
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
    analyze(`Real-time photo capture of railway incident`, base64);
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
          sr.lang = "en-US"; sr.interimResults = false; sr.maxAlternatives = 1;
          recognitionRef.current = sr;
          sr.onresult = (event) => {
            const t = event.results[0][0].transcript;
            setTranscript(t);
            analyze(`Audio transcript of railway incident: ${t}`);
          };
          sr.onerror = () => {
            const t = "Audio recording captured — analyzing audio context";
            setTranscript(t);
            analyze(t);
          };
          try { sr.start(); } catch { analyze("Audio recording captured — analyzing audio"); }
        } else {
          analyze("Audio recording captured — analyzing audio");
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
      analyze(`Audio incident report: ${file.name}`);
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
        analyze("Video recording of railway incident — key frame analysis", base64);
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
        analyze(`Video incident report: ${file.name}`, base64);
      };
    };
    v.src = url;
  };

  const resetAnalysis = () => {
    setReport(null); setLoading(false); setError(null);
    setImageData(null); setImageFile(null); setAudioData(null); setAudioBlob(null);
    setVideoData(null); setVideoFile(null); setTranscript(""); setTextInput("");
    setCapturing(false); setRecording(false);
    cameraStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null);
  };

  const currentMediaPreview = mode === "image" ? imageData : mode === "video" ? videoData : mode === "audio" ? audioData : undefined;
  const hasMedia = mode === "image" ? !!imageData : mode === "audio" ? !!audioData : mode === "video" ? !!videoData : false;

  return (
    <div className="max-w-5xl mx-auto">
      <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/10 flex items-center justify-center">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-[#0F172A]">Safety Agent</h2>
              <p className="text-[11px] text-[#64748B]">Incident Intelligence Engine — Multi-modal Analysis</p>
            </div>
          </div>
        </div>

        <div className="px-5 pt-4 pb-2 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-2 flex-wrap">
            <TabButton mode="text" active={mode === "text"} onClick={() => setMode("text")} icon="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" label="Text" />
            <TabButton mode="image" active={mode === "image"} onClick={() => setMode("image")} icon="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" label="Image" />
            <TabButton mode="audio" active={mode === "audio"} onClick={() => setMode("audio")} icon="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m-4-8h8" label="Audio" />
            <TabButton mode="video" active={mode === "video"} onClick={() => setMode("video")} icon="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" label="Video" />
          </div>
        </div>

        <div className="p-5">
          {!loading && !report && (
            <AnimatePresence mode="wait">
              <motion.div key={mode} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
                {mode === "text" && (
                  <div>
                    <textarea value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder="Describe the railway incident in detail…" rows={4}
                      className="w-full resize-none rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]/20 transition-colors"
                    />
                    <div className="flex items-center justify-between mt-3">
                      <button onClick={() => setShowExamples(!showExamples)} className="text-[11px] text-[#64748B] hover:text-[#2563EB] transition-colors font-medium">
                        {showExamples ? "Hide examples" : "Example incidents"}
                      </button>
                      <button onClick={handleSubmitText} disabled={!textInput.trim()} className="relative h-9 px-5 rounded-xl bg-[#2563EB] text-white text-[12px] font-semibold flex items-center gap-2 overflow-hidden hover:bg-[#1D4ED8] active:bg-[#1E40AF] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                        <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full hover:translate-x-full transition-transform duration-700 pointer-events-none" />
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
                        Assess Incident
                      </button>
                    </div>
                    <AnimatePresence>
                      {showExamples && (
                        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
                          <div className="pt-3 pb-1 flex flex-wrap gap-1.5">
                            {EXAMPLE_INCIDENTS.map((t) => (
                              <button key={t} onClick={() => handleExampleClick(t)} className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-[11px] text-[#475569] hover:border-[#2563EB]/30 hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-all">
                                {t.length > 50 ? t.slice(0, 50) + "…" : t}
                              </button>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                {mode === "image" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] transition-all group">
                        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleImageUpload(e.target.files[0])} />
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[#2563EB] transition-colors"><path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        <span className="text-[11px] text-[#94A3B8] mt-1.5 group-hover:text-[#2563EB] transition-colors">Upload Image</span>
                      </label>
                      <button onClick={openCamera} disabled={capturing} className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] transition-all group disabled:opacity-50">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[#2563EB] transition-colors"><path d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" /><path d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                        <span className="text-[11px] text-[#94A3B8] mt-1.5 group-hover:text-[#2563EB] transition-colors">Capture Photo</span>
                      </button>
                    </div>

                    {capturing && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="rounded-xl overflow-hidden border border-[#E2E8F0]">
                        <video ref={videoRef} autoPlay playsInline className="w-full max-h-64 object-cover" />
                        <div className="flex gap-2 p-3 bg-[#F8FAFC]">
                          <button onClick={capturePhoto} className="flex-1 h-9 rounded-lg bg-[#2563EB] text-white text-[12px] font-semibold hover:bg-[#1D4ED8] transition-colors">Capture & Analyze</button>
                          <button onClick={cancelCamera} className="h-9 px-4 rounded-lg border border-[#E2E8F0] text-[12px] font-medium text-[#64748B] hover:bg-[#F1F5F9] transition-colors">Cancel</button>
                        </div>
                      </motion.div>
                    )}

                    {imageData && !capturing && (
                      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="rounded-xl overflow-hidden border border-[#E2E8F0]">
                        <img src={imageData} alt="Captured" className="w-full max-h-64 object-contain bg-[#F8FAFC]" />
                      </motion.div>
                    )}
                  </div>
                )}

                {mode === "audio" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] transition-all group">
                        <input type="file" accept="audio/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleAudioUpload(e.target.files[0])} />
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[#2563EB] transition-colors"><path d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" /></svg>
                        <span className="text-[11px] text-[#94A3B8] mt-1.5 group-hover:text-[#2563EB] transition-colors">Upload Audio</span>
                      </label>
                      <button onClick={recording ? stopAudioRecording : startAudioRecording} disabled={loading} className={`flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed transition-all group disabled:opacity-50 ${recording ? "border-[#EF4444] bg-[#FEF2F2]" : "border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF]"}`}>
                        {recording ? (
                          <>
                            <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 0.8, repeat: Infinity }} className="w-10 h-10 rounded-full bg-[#EF4444]/10 flex items-center justify-center">
                              <div className="w-4 h-4 rounded-sm bg-[#EF4444]" />
                            </motion.div>
                            <span className="text-[11px] text-[#EF4444] mt-1.5 font-semibold">Recording…</span>
                            <span className="text-[9px] text-[#EF4444]/70">Tap to stop</span>
                          </>
                        ) : (
                          <>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[#2563EB] transition-colors"><path d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m-4-8h8" /></svg>
                            <span className="text-[11px] text-[#94A3B8] mt-1.5 group-hover:text-[#2563EB] transition-colors">Record Audio</span>
                          </>
                        )}
                      </button>
                    </div>

                    {transcript && (
                      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <p className="text-[9px] font-bold uppercase tracking-widest text-[#94A3B8] mb-1">Transcript</p>
                        <p className="text-[13px] text-[#0F172A]">{transcript}</p>
                      </motion.div>
                    )}

                    {audioData && !recording && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <div className="w-9 h-9 rounded-xl bg-[#2563EB]/10 flex items-center justify-center">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
                        </div>
                        <audio src={audioData} controls className="flex-1 h-8" />
                      </motion.div>
                    )}
                  </div>
                )}

                {mode === "video" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed border-[#E2E8F0] bg-[#F8FAFC] cursor-pointer hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] transition-all group">
                        <input type="file" accept="video/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleVideoUpload(e.target.files[0])} />
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[#2563EB] transition-colors"><path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        <span className="text-[11px] text-[#94A3B8] mt-1.5 group-hover:text-[#2563EB] transition-colors">Upload Video</span>
                      </label>
                      <button onClick={recording ? stopVideoRecording : startVideoRecording} disabled={loading} className={`flex flex-col items-center justify-center h-32 rounded-xl border-2 border-dashed transition-all group disabled:opacity-50 ${recording ? "border-[#EF4444] bg-[#FEF2F2]" : "border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF]"}`}>
                        {recording ? (
                          <>
                            <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 0.8, repeat: Infinity }} className="w-10 h-10 rounded-full bg-[#EF4444]/10 flex items-center justify-center">
                              <div className="w-4 h-4 rounded-sm bg-[#EF4444]" />
                            </motion.div>
                            <span className="text-[11px] text-[#EF4444] mt-1.5 font-semibold">Recording…</span>
                            <span className="text-[9px] text-[#EF4444]/70">Tap to stop</span>
                          </>
                        ) : (
                          <>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="group-hover:stroke-[#2563EB] transition-colors"><path d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                            <span className="text-[11px] text-[#94A3B8] mt-1.5 group-hover:text-[#2563EB] transition-colors">Record Video</span>
                          </>
                        )}
                      </button>
                    </div>

                    {capturing && mode === "video" && (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="rounded-xl overflow-hidden border border-[#E2E8F0]">
                        <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-64 object-cover" />
                      </motion.div>
                    )}

                    {videoData && !recording && !capturing && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-xl overflow-hidden border border-[#E2E8F0]">
                        <video src={videoData} controls className="w-full max-h-64" />
                      </motion.div>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}

          {loading && <LoadingState />}

          {error && !loading && !report && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" /></svg>
              <p className="text-[13px] text-[#991B1B] font-medium">{error}</p>
            </motion.div>
          )}

          {!loading && !error && report && (
            <SafetyResultsPanel report={report} inputType={mode} mediaPreview={currentMediaPreview ?? undefined} onReset={resetAnalysis} />
          )}
        </div>
      </div>
    </div>
  );
}
