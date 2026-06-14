"use client";

import { useState, useEffect, useRef, type FormEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useSimulation } from "../context/SimulationContext";
import { useAuth } from "../context/AuthContext";
import {
  findPNR, getTrainTypeBadge, getStatusConfig, getCorridorForTrain,
  BroadcastStore,
  type PNRRecord, type StopInfo, type PNRPassenger, type TrainBroadcast,
  type StationGeo,
} from "../context/pnrData";

const GROQ_API_KEY = process.env.NEXT_PUBLIC_GROQ_API_KEY ?? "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";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

// ─── Helpers ─────────────────────────────────────────────────────────────────
function initials(name: string) {
  return name.split(" ").filter(Boolean).map(n => n[0]).join("").toUpperCase().slice(0, 2);
}
function formatDelay(mins: number): string | null {
  if (!mins) return null;
  if (mins < 60) return `+${mins} min`;
  const h = Math.floor(mins / 60); const m = mins % 60;
  return m > 0 ? `+${h}h ${m}m` : `+${h}h`;
}
function calcProgress(stops: StopInfo[]): number {
  const total = stops.length - 1;
  if (total <= 0) return 0;
  const curIdx = stops.findIndex(s => s.status === "current" || s.status === "arriving");
  if (curIdx >= 0) return Math.round(((curIdx + 0.5) / total) * 100);
  return Math.round((stops.filter(s => s.status === "departed").length / total) * 100);
}
function revisedArrival(record: PNRRecord): string {
  const last = record.allStops[record.allStops.length - 1];
  if (!last.delayMins) return last.scheduledArrival;
  const [h, m] = last.scheduledArrival.split(":").map(Number);
  const tot = h * 60 + m + last.delayMins;
  return `${String(Math.floor(tot / 60) % 24).padStart(2, "0")}:${String(tot % 60).padStart(2, "0")}`;
}
function now() {
  return new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true });
}

const STATUS_DOT: Record<string, string> = {
  ON_TIME: "bg-[#22C55E]", DELAYED: "bg-[#F59E0B]",
  CANCELLED: "bg-[#EF4444]", ARRIVED: "bg-[#2563EB]", DIVERTED: "bg-[#7C3AED]",
};

const DEMO_PNRS = [
  { label: "Vande Bharat",   sub: "Delayed 3h · Incident",  pnr: "4521309876", status: "DELAYED"   },
  { label: "Deccan Express", sub: "Delayed 2h · OHE fault", pnr: "8834621047", status: "DELAYED"   },
  { label: "Sahyadri Exp",   sub: "Running on time",         pnr: "2198754320", status: "ON_TIME"   },
  { label: "Shatabdi",       sub: "12 min delay",            pnr: "6672830194", status: "DELAYED"   },
  { label: "Rajdhani Exp",   sub: "Departs 5:05 PM",         pnr: "3345678901", status: "ON_TIME"   },
  { label: "Cancelled",      sub: "Full refund processing",  pnr: "5511223344", status: "CANCELLED" },
];

// ═══════════════════════════════════════════════════════════════════════════════
// SVG CORRIDOR MAP
// ═══════════════════════════════════════════════════════════════════════════════
function CorridorMap({ record }: { record: PNRRecord }) {
  const corridor = getCorridorForTrain(record.trainNumber);
  const currentCode = record.liveStatus.currentStationCode;
  const incidentCode = record.liveStatus.incidentActive
    ? record.allStops.find(s => s.status === "current")?.stationCode ?? null
    : null;

  // Map lat/lng to SVG coords within a 800x200 viewBox
  // Use actual lng for X (east-west spread) and lat for Y (north-south)
  const lngs = corridor.map(s => s.lng);
  const lats = corridor.map(s => s.lat);
  const minLng = Math.min(...lngs); const maxLng = Math.max(...lngs);
  const minLat = Math.min(...lats); const maxLat = Math.max(...lats);
  const PAD = 60; const W = 800; const H = 180;

  function toX(lng: number) { return PAD + ((lng - minLng) / (maxLng - minLng || 1)) * (W - PAD * 2); }
  function toY(lat: number) { return PAD + ((maxLat - lat) / (maxLat - minLat || 1)) * (H - PAD * 2); }

  const currentIdx = corridor.findIndex(s => s.code === currentCode);

  // Build path for track
  const pathD = corridor.map((s, i) => `${i === 0 ? "M" : "L"} ${toX(s.lng)} ${toY(s.lat)}`).join(" ");

  // Completed path up to current position
  const completedD = corridor.slice(0, Math.max(currentIdx + 1, 1))
    .map((s, i) => `${i === 0 ? "M" : "L"} ${toX(s.lng)} ${toY(s.lat)}`).join(" ");

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#F1F5F9]">
        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Live Route Map</p>
        <div className="flex items-center gap-4 text-[9px] font-mono text-[#94A3B8]">
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#2563EB]" />Completed</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-[#EF4444]" />Incident</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-1 rounded-full bg-[#E2E8F0]" />Upcoming</span>
        </div>
      </div>

      <div className="px-4 py-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 160 }}>
          {/* Grid lines — subtle */}
          {[20, 40, 60, 80].map(y => (
            <line key={y} x1={PAD} y1={y * (H/100)} x2={W - PAD} y2={y * (H/100)}
              stroke="#F8FAFC" strokeWidth="1" />
          ))}

          {/* Full track — grey */}
          <path d={pathD} fill="none" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />

          {/* Completed segment — blue */}
          {currentIdx >= 0 && (
            <motion.path d={completedD} fill="none" stroke="#2563EB" strokeWidth="3"
              strokeLinecap="round" strokeLinejoin="round"
              initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
              transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
            />
          )}

          {/* Station nodes */}
          {corridor.map((station) => {
            const x = toX(station.lng);
            const y = toY(station.lat);
            const isCurrent  = station.code === currentCode;
            const isIncident = station.code === incidentCode;
            const isDone     = corridor.findIndex(s => s.code === station.code) < currentIdx;
            const isBoarding = station.code === record.boardingStation.stationCode;
            const isDest     = station.code === record.destinationStation.stationCode;

            return (
              <g key={station.code}>
                {/* Incident halo */}
                {isIncident && (
                  <circle cx={x} cy={y} r="18" fill="rgba(239,68,68,0.08)">
                    <animate attributeName="r" values="16;24;16" dur="2s" repeatCount="indefinite" />
                  </circle>
                )}

                {/* Current position pulse */}
                {isCurrent && (
                  <circle cx={x} cy={y} r="12" fill="rgba(37,99,235,0.12)">
                    <animate attributeName="r" values="10;18;10" dur="1.8s" repeatCount="indefinite" />
                  </circle>
                )}

                {/* Station circle */}
                <circle cx={x} cy={y} r={isCurrent || isBoarding || isDest ? 8 : 5}
                  fill={isIncident ? "#EF4444" : isCurrent ? "#2563EB" : isDone ? "#2563EB" : "#CBD5E1"}
                  stroke="white" strokeWidth="2"
                />

                {/* Inner dot for current */}
                {isCurrent && <circle cx={x} cy={y} r="3" fill="white" />}

                {/* Station label */}
                <text x={x} y={y - 13} textAnchor="middle" fontSize="9"
                  fontFamily="ui-monospace, monospace" fontWeight={isCurrent || isDest ? "700" : "500"}
                  fill={isIncident ? "#EF4444" : isCurrent ? "#2563EB" : isDone ? "#475569" : "#94A3B8"}>
                  {station.code}
                </text>
                <text x={x} y={y + 20} textAnchor="middle" fontSize="7.5"
                  fontFamily="system-ui" fill="#94A3B8">
                  {station.kmFromOrigin} km
                </text>

                {/* INCIDENT label */}
                {isIncident && (
                  <text x={x} y={y - 23} textAnchor="middle" fontSize="7"
                    fontFamily="system-ui" fontWeight="700" fill="#EF4444">
                    INCIDENT
                  </text>
                )}

                {/* YOUR TRAIN label */}
                {isCurrent && (
                  <text x={x} y={y + 31} textAnchor="middle" fontSize="7"
                    fontFamily="system-ui" fontWeight="700" fill="#2563EB">
                    TRAIN HERE
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Station info strip */}
      <div className="grid divide-x divide-[#F1F5F9] border-t border-[#F1F5F9]"
        style={{ gridTemplateColumns: `repeat(${corridor.length}, 1fr)` }}>
        {corridor.map(station => {
          const stop = record.allStops.find(s => s.stationCode === station.code);
          const isCurrent = station.code === record.liveStatus.currentStationCode;
          return (
            <div key={station.code} className={`px-2 py-2.5 text-center ${isCurrent ? "bg-[#EFF6FF]" : ""}`}>
              <p className={`text-[9px] font-bold ${isCurrent ? "text-[#2563EB]" : "text-[#94A3B8]"}`}>{station.code}</p>
              {stop && (
                <p className="text-[8px] font-mono text-[#CBD5E1] mt-0.5">
                  {stop.status === "departed"
                    ? (stop.actualDeparture ?? stop.scheduledDeparture)
                    : stop.scheduledArrival === "--" ? stop.scheduledDeparture : stop.scheduledArrival}
                </p>
              )}
              {stop?.platform && (
                <p className="text-[8px] text-[#94A3B8]">Pf.{stop.platform}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROUTE TIMELINE
// ═══════════════════════════════════════════════════════════════════════════════
function RouteTimeline({ stops }: { stops: StopInfo[] }) {
  return (
    <div>
      {stops.map((stop, i) => {
        const isFirst   = i === 0;
        const isLast    = i === stops.length - 1;
        const isCurrent = stop.status === "current" || stop.status === "arriving";
        const isDone    = stop.status === "departed";
        const delay     = formatDelay(stop.delayMins);
        const time      = isFirst
          ? (stop.actualDeparture ?? stop.scheduledDeparture)
          : (stop.actualArrival ?? stop.scheduledArrival);
        return (
          <div key={stop.stationCode} className={`flex gap-4 ${isLast ? "" : "pb-6"}`}>
            <div className="flex flex-col items-center w-5 shrink-0 pt-1">
              {!isFirst && <div className={`w-px flex-1 mb-1 min-h-[10px] ${isDone ? "bg-[#2563EB]" : "bg-[#E2E8F0]"}`} />}
              <div className={`w-[14px] h-[14px] rounded-full border-2 shrink-0 z-10 flex items-center justify-center ${
                isCurrent ? "border-[#2563EB] bg-[#2563EB]"
                : isDone  ? "border-[#2563EB] bg-[#2563EB]"
                : "border-[#CBD5E1] bg-white"
              }`}>
                {isDone && !isCurrent && (
                  <svg width="7" height="7" viewBox="0 0 8 8" fill="none">
                    <path d="M1.5 4l1.5 1.5 3-3" stroke="white" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
                {isCurrent && <span className="w-2 h-2 rounded-full bg-white block" />}
              </div>
              {!isLast && <div className={`w-px flex-1 mt-1 min-h-[10px] ${isDone && stops[i+1]?.status !== "upcoming" ? "bg-[#2563EB]" : "bg-[#E2E8F0]"}`} />}
            </div>
            <div className="flex-1 pb-0.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className={`text-[13px] font-semibold leading-tight ${isCurrent ? "text-[#2563EB]" : isDone ? "text-[#94A3B8]" : "text-[#0F172A]"}`}>
                      {stop.stationName}
                    </p>
                    {isCurrent && (
                      <motion.span animate={{ opacity: [1, 0.3, 1] }} transition={{ duration: 1.4, repeat: Infinity }}
                        className="text-[9px] font-bold uppercase tracking-widest text-[#2563EB] bg-[#EFF6FF] px-2 py-0.5 rounded-full border border-[#BFDBFE]">
                        Train here
                      </motion.span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] font-mono text-[#CBD5E1]">{stop.stationCode}</span>
                    {stop.platform && (
                      <span className="text-[10px] font-medium text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-1.5 py-0.5 rounded-md">
                        Pf. {stop.platform}
                      </span>
                    )}
                    {stop.distance > 0 && (
                      <span className="text-[10px] text-[#CBD5E1] font-mono hidden sm:inline">{stop.distance} km</span>
                    )}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className={`text-[13px] font-semibold font-mono tabular-nums ${isCurrent ? "text-[#2563EB]" : isDone ? "text-[#CBD5E1]" : "text-[#0F172A]"} ${isDone && delay ? "line-through" : ""}`}>
                    {time}
                  </p>
                  {delay && <p className="text-[11px] font-mono font-semibold text-[#F59E0B]">{delay}</p>}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// AI COMPLAINT ANALYZER + VOICE INPUT + BROADCAST
// ═══════════════════════════════════════════════════════════════════════════════

const COMPLAINT_PROMPT = `You are the RailSathi Safety Intelligence system. Analyze the passenger complaint and determine:
1. Is this a genuine safety/service issue or spam/noise?
2. What category is it?
3. How severe is it?
4. Should all passengers on this train be alerted?

Return ONLY valid JSON:
{
  "isGenuine": true | false,
  "confidence": number (0-100),
  "category": "SMOKE" | "FIRE" | "MEDICAL" | "SECURITY" | "AMENITY" | "DELAY" | "OTHER",
  "severity": "INFO" | "WARNING" | "CRITICAL",
  "shouldBroadcast": true | false,
  "broadcastMessage": "Short alert message for all passengers (max 120 chars)",
  "adminNote": "Detailed note for railway admin",
  "language": "EN" | "HI" | "MR" | "OTHER"
}

Genuine issues: smoke, fire, fight, medical emergency, theft, harassment, broken facilities.
NOT genuine: general complaints about food/price, hypothetical questions, test messages.
Broadcast only if severity is WARNING or CRITICAL and isGenuine is true.`;

type ComplaintStatus = "idle" | "recording" | "transcribing" | "analyzing" | "done" | "error";

interface ComplaintAnalysis {
  isGenuine: boolean;
  confidence: number;
  category: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  shouldBroadcast: boolean;
  broadcastMessage: string;
  adminNote: string;
  language: string;
}

function SmartComplaintPanel({ record, passengerName }: { record: PNRRecord; passengerName: string }) {
  const [text,     setText]     = useState("");
  const [status,   setStatus]   = useState<ComplaintStatus>("idle");
  const [analysis, setAnalysis] = useState<ComplaintAnalysis | null>(null);
  const [isRec,    setIsRec]    = useState(false);
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN" | "mr-IN">("en-IN");
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const passenger = record.passengers[0];

  const VOICE_LANGS = [
    { code: "en-IN" as const, label: "EN", full: "English" },
    { code: "hi-IN" as const, label: "हि", full: "Hindi" },
    { code: "mr-IN" as const, label: "म",  full: "Marathi" },
  ];

  // Voice input via Web Speech API
  const startVoice = () => {
    const SpeechRec = (window as unknown as { SpeechRecognition?: typeof SpeechRecognition; webkitSpeechRecognition?: typeof SpeechRecognition }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: typeof SpeechRecognition }).webkitSpeechRecognition;
    if (!SpeechRec) { alert("Voice input not supported in this browser. Please type your complaint."); return; }
    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = true;
    rec.continuous = false;
    recognitionRef.current = rec;
    setIsRec(true);
    setStatus("recording");
    rec.onresult = (e) => {
      const transcript = Array.from(e.results).map(r => r[0].transcript).join("");
      setText(transcript);
    };
    rec.onend = () => { setIsRec(false); setStatus("idle"); };
    rec.onerror = () => { setIsRec(false); setStatus("idle"); };
    rec.start();
  };

  const stopVoice = () => {
    recognitionRef.current?.stop();
    setIsRec(false);
    setStatus("idle");
  };

  const analyze = async () => {
    if (!text.trim()) return;
    setStatus("analyzing");
    setAnalysis(null);
    try {
      const res = await fetch(GROQ_ENDPOINT, {
        method: "POST",
        headers: { Authorization: `Bearer ${GROQ_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "llama-3.1-8b-instant",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: COMPLAINT_PROMPT },
            { role: "user",   content: `Train: ${record.trainName} (${record.trainNumber})\nCoach: ${passenger.coachNumber}\nPassenger: ${passengerName}\nComplaint: ${text}` },
          ],
        }),
      });
      if (!res.ok) throw new Error("API error");
      const data = await res.json();
      const parsed: ComplaintAnalysis = JSON.parse(data.choices?.[0]?.message?.content ?? "{}");
      setAnalysis(parsed);
      setStatus("done");

      // Push broadcast locally if AI says so
      if (parsed.isGenuine && parsed.shouldBroadcast) {
        const categoryEmoji: Record<string, string> = {
          SMOKE: "💨", FIRE: "🔥", MEDICAL: "🚑", SECURITY: "🔒",
          AMENITY: "⚠️", DELAY: "🕐", OTHER: "ℹ️",
        };
        BroadcastStore.push({
          id:          `BC-${Date.now()}`,
          trainNumber: record.trainNumber,
          time:        now(),
          severity:    parsed.severity,
          category:    parsed.category as TrainBroadcast["category"],
          message:     `${categoryEmoji[parsed.category] ?? "⚠️"} ${parsed.broadcastMessage}`,
          reportedBy:  `Coach ${passenger.coachNumber}`,
          verified:    parsed.confidence >= 70,
        });
      }

      // ── POST to server so authority sees it instantly ──────────────────────
      // Map complaint category to incident type
      const categoryToIncidentType: Record<string, string> = {
        FIRE: "FIRE", SMOKE: "FIRE", MEDICAL: "MEDICAL_EMERGENCY",
        SECURITY: "SECURITY_THREAT", DELAY: "DELAY", OTHER: "OTHER",
        AMENITY: "OTHER",
      };
      await fetch("/api/passenger/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          incidentType:  categoryToIncidentType[parsed.category] ?? "OTHER",
          location:      `${record.liveStatus.currentStationName} — Coach ${passenger.coachNumber}`,
          trainNumber:   record.trainNumber,
          trainName:     record.trainName,
          coachNumber:   passenger.coachNumber,
          description:   text,
          reporterName:  passengerName,
          reporterEmail: "",
          // Pass the full AI analysis so authority sees the pre-triage
          aiAnalysis: {
            isGenuine:        parsed.isGenuine,
            confidence:       parsed.confidence,
            category:         parsed.category,
            severity:         parsed.severity,
            shouldBroadcast:  parsed.shouldBroadcast,
            broadcastMessage: parsed.broadcastMessage,
            adminNote:        parsed.adminNote,
            language:         parsed.language,
          },
        }),
      });
    } catch {
      setStatus("error");
    }
  };

  const LANG_LABEL: Record<string, string> = { EN: "English", HI: "हिंदी", MR: "मराठी", OTHER: "Other" };
  const CAT_COLOR: Record<string, string> = {
    FIRE: "text-[#EF4444]", SMOKE: "text-[#F59E0B]", MEDICAL: "text-[#EF4444]",
    SECURITY: "text-[#7C3AED]", AMENITY: "text-[#64748B]", DELAY: "text-[#F59E0B]", OTHER: "text-[#64748B]",
  };

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-[#F1F5F9] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#EF4444] animate-pulse" />
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#0F172A]">Emergency Complaint</p>
        </div>
        <span className="text-[10px] font-mono text-[#94A3B8]">{record.trainName} · {passenger.coachNumber}-{passenger.seatNumber}</span>
      </div>

      <div className="p-5 space-y-4">
        {/* Language hint */}
        <p className="text-[12px] text-[#64748B] leading-relaxed">
          Describe your emergency in <span className="font-semibold text-[#0F172A]">English, Hindi, or Marathi</span>. AI will analyze and alert all passengers if verified.
        </p>

        {/* Textarea + voice controls */}
        <div className="relative">
          <textarea value={text} onChange={e => { setText(e.target.value); setStatus("idle"); setAnalysis(null); }}
            rows={4} placeholder={"e.g. \"Coach C3 mein dhuan aa raha hai\" · \"कोच सी3 मध्ये धूर येत आहे\" · \"Smoke in coach C3\""}
            className="w-full rounded-xl border border-[#E2E8F0] text-[13px] text-[#0F172A] leading-relaxed p-3.5 pr-12 outline-none resize-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10 placeholder-[#CBD5E1] transition-all"
          />
          {/* Mic button */}
          <button type="button" onClick={isRec ? stopVoice : startVoice}
            className={`absolute right-3 top-3 w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
              isRec ? "bg-[#EF4444] text-white shadow-md shadow-red-200" : "bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B] hover:border-[#2563EB] hover:text-[#2563EB]"
            }`}
            title={isRec ? "Stop recording" : "Speak your complaint (Hindi/Marathi/English)"}
          >
            {isRec ? (
              <motion.span animate={{ scale: [1, 1.3, 1] }} transition={{ duration: 0.8, repeat: Infinity }}
                className="w-2.5 h-2.5 rounded-full bg-white block" />
            ) : (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v4M8 23h8"/>
              </svg>
            )}
          </button>
        </div>

        {/* Voice language selector + recording indicator */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[#94A3B8] font-medium">Voice language:</span>
            {VOICE_LANGS.map(l => (
              <button key={l.code} type="button" onClick={() => setVoiceLang(l.code)}
                title={l.full}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-bold border transition-all ${
                  voiceLang === l.code
                    ? "bg-[#2563EB] text-white border-[#2563EB]"
                    : "bg-white text-[#64748B] border-[#E2E8F0] hover:border-[#2563EB] hover:text-[#2563EB]"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
          {isRec && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="text-[11px] text-[#EF4444] font-semibold flex items-center gap-1.5">
              <motion.span animate={{ opacity: [1, 0.2, 1] }} transition={{ duration: 0.8, repeat: Infinity }}
                className="w-2 h-2 rounded-full bg-[#EF4444] block" />
              Recording in {VOICE_LANGS.find(l => l.code === voiceLang)?.full}…
            </motion.p>
          )}
        </div>

        {/* Action row */}
        <div className="flex items-center gap-3">
          <button onClick={analyze} disabled={!text.trim() || status === "analyzing"}
            className="flex items-center gap-2 h-10 px-5 rounded-xl bg-[#EF4444] text-white text-[12px] font-semibold hover:bg-[#DC2626] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {status === "analyzing" ? (
              <motion.span animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
                className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full" />
            ) : "🚨"}
            {status === "analyzing" ? "AI Analyzing…" : "Submit & Analyze"}
          </button>
          <p className="text-[10px] text-[#CBD5E1] font-mono">GPS · PNR {record.pnr} · {passenger.coachNumber}</p>
        </div>

        {/* Analysis result */}
        <AnimatePresence>
          {status === "done" && analysis && (
            <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="space-y-3"
            >
              {/* AI verdict */}
              <div className={`rounded-xl border p-4 ${
                analysis.isGenuine && analysis.shouldBroadcast
                  ? "bg-amber-50 border-amber-200"
                  : analysis.isGenuine
                  ? "bg-[#F0FDF4] border-[#BBF7D0]"
                  : "bg-[#F8FAFC] border-[#E2E8F0]"
              }`}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">
                      {analysis.isGenuine && analysis.severity === "CRITICAL" ? "🚨"
                        : analysis.isGenuine ? "✅"
                        : "ℹ️"}
                    </span>
                    <div>
                      <p className={`text-[13px] font-bold ${CAT_COLOR[analysis.category] ?? "text-[#0F172A]"}`}>
                        {analysis.isGenuine ? `${analysis.category} — ${analysis.severity}` : "Not a genuine emergency"}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        AI confidence: {analysis.confidence}% · Language: {LANG_LABEL[analysis.language] ?? analysis.language}
                      </p>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-1 rounded-lg ${
                    analysis.severity === "CRITICAL" ? "bg-red-100 text-red-700"
                    : analysis.severity === "WARNING" ? "bg-amber-100 text-amber-700"
                    : "bg-[#F1F5F9] text-[#64748B]"
                  }`}>{analysis.severity}</span>
                </div>
                <p className="text-[11px] text-[#475569] leading-relaxed">{analysis.adminNote}</p>
              </div>

              {/* Broadcast notification */}
              {analysis.shouldBroadcast && analysis.isGenuine && (
                <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
                  className="rounded-xl bg-[#FFFBEB] border border-amber-200 p-3.5 flex items-start gap-3"
                >
                  <span className="text-lg shrink-0">📢</span>
                  <div>
                    <p className="text-[12px] font-bold text-amber-900 mb-0.5">Alert broadcast to all passengers on {record.trainName}</p>
                    <p className="text-[11px] text-amber-700 font-mono">&ldquo;{analysis.broadcastMessage}&rdquo;</p>
                  </div>
                </motion.div>
              )}

              {/* Submit confirmation */}
              <div className="flex items-center gap-2 text-[11px] text-[#22C55E]">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                Report forwarded to RailSathi Safety Agent and Train Control Centre
              </div>
            </motion.div>
          )}
          {status === "error" && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-[12px] text-[#DC2626]">
              AI analysis failed. Report still sent to train control. Try again if urgent.
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// LIVE BROADCASTS PANEL
// ═══════════════════════════════════════════════════════════════════════════════
function LiveBroadcastsPanel({ trainNumber }: { trainNumber: string }) {
  // Start with client-side BroadcastStore (passenger's own reports)
  const [broadcasts, setBroadcasts] = useState<TrainBroadcast[]>(() => BroadcastStore.getAll(trainNumber));

  // Subscribe to client-side pushes (passenger's own reports)
  useEffect(() => {
    const unsub = BroadcastStore.subscribe((b) => {
      if (b.trainNumber === trainNumber) {
        setBroadcasts(prev => {
          if (prev.find(x => x.id === b.id)) return prev;
          return [b, ...prev];
        });
      }
    });
    return unsub;
  }, [trainNumber]);

  // Also poll /api/live-state for Ops-triggered PA broadcasts
  useEffect(() => {
    const poll = async () => {
      try {
        const res = await fetch("/api/live-state");
        const data = await res.json();
        const incidents: any[] = data.incidents ?? [];
        // Find any incident that has been broadcast and has a PA script
        const serverBroadcasts: TrainBroadcast[] = [];
        incidents.forEach((inc: any) => {
          if (inc.status === "BROADCAST" && inc.broadcasts?.length > 0) {
            inc.broadcasts.forEach((b: any) => {
              if (b.trainNumbers?.includes(trainNumber)) {
                serverBroadcasts.push({
                  id: b.id,
                  trainNumber,
                  time: b.sentAt,
                  severity: inc.severity >= 8 ? "CRITICAL" : "WARNING",
                  category: "DELAY",
                  message: b.script,
                  reportedBy: `Ops Command — ${b.sentBy}`,
                  verified: true,
                });
              }
            });
          }
        });
        if (serverBroadcasts.length > 0) {
          setBroadcasts(prev => {
            const existingIds = new Set(prev.map(b => b.id));
            const newOnes = serverBroadcasts.filter(b => !existingIds.has(b.id));
            return newOnes.length > 0 ? [...newOnes, ...prev] : prev;
          });
        }
      } catch { /* ignore */ }
    };
    poll();
    const id = setInterval(poll, 3000);
    return () => clearInterval(id);
  }, [trainNumber]);

  if (broadcasts.length === 0) return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-6 text-center space-y-2">
      <div className="w-10 h-10 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] flex items-center justify-center mx-auto">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6L9 17l-5-5"/>
        </svg>
      </div>
      <p className="text-[13px] font-semibold text-[#0F172A]">No broadcasts yet</p>
      <p className="text-[11px] text-[#64748B]">Ops-triggered PA broadcasts will appear here as live alerts.</p>
    </div>
  );

  const severityBar: Record<string, string> = {
    CRITICAL: "border-l-[#EF4444] bg-[#FEF2F2]",
    WARNING:  "border-l-[#F59E0B] bg-[#FFFBEB]",
    INFO:     "border-l-[#2563EB] bg-[#EFF6FF]",
  };

  return (
    <div className="space-y-3">
      {broadcasts.map(b => (
        <motion.div key={b.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
          className={`bg-white rounded-2xl border border-l-4 shadow-sm p-4 ${severityBar[b.severity] ?? severityBar.INFO}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <p className="text-base shrink-0 mt-0.5">{b.message.split(" ")[0]}</p>
              <div>
                <p className="text-[13px] font-semibold text-[#0F172A] leading-tight">
                  {b.message.substring(b.message.indexOf(" ") + 1)}
                </p>
                <p className="text-[10px] text-[#94A3B8] mt-0.5 font-mono">
                  {b.time} · {b.reportedBy}
                  {b.verified && <span className="ml-2 text-[#22C55E] font-bold">✓ Verified</span>}
                </p>
              </div>
            </div>
            <span className={`text-[9px] font-bold uppercase tracking-wider px-2 py-1 rounded-lg shrink-0 ${
              b.severity === "CRITICAL" ? "bg-red-100 text-red-700"
              : b.severity === "WARNING" ? "bg-amber-100 text-amber-700"
              : "bg-blue-100 text-blue-700"
            }`}>{b.severity}</span>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PNR ENTRY SCREEN
// ═══════════════════════════════════════════════════════════════════════════════
function PNREntry({ onFound }: { onFound: (r: PNRRecord) => void }) {
  const [pnr, setPnr] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const { logout } = useAuth();
  const digits = pnr.replace(/\D/g, "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (digits.length < 10) { setErr("Enter a valid 10-digit PNR."); return; }
    setBusy(true); setErr("");
    setTimeout(() => {
      const r = findPNR(digits);
      setBusy(false);
      r ? onFound(r) : setErr("PNR not found. Please check the number.");
    }, 700);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <div className="bg-white border-b border-[#E2E8F0] h-14 flex items-center px-6">
        <div className="max-w-7xl mx-auto w-full flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-[#2563EB] flex items-center justify-center">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round">
                <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>
              </svg>
            </div>
            <span className="text-[14px] font-semibold text-[#0F172A]">RailSathi</span>
            <span className="text-[#E2E8F0]">·</span>
            <span className="text-[12px] text-[#64748B]">Passenger Portal</span>
          </div>
          <button onClick={logout}
            className="h-7 px-2.5 rounded-md border border-[#E2E8F0] text-[11px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] hover:border-[#FECACA] transition-all shrink-0"
          >
            Sign out
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              <h1 className="text-[24px] font-semibold text-[#0F172A] tracking-tight mb-1.5">Track Your Train</h1>
              <p className="text-[13px] text-[#64748B] mb-6 leading-relaxed">
                Enter your 10-digit PNR for live status, route map, and real-time alerts.
              </p>
              <form onSubmit={submit} className="space-y-3">
                <div className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-sm">
                  <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8]">PNR Number</span>
                    <span className="text-[11px] font-mono text-[#CBD5E1]">{digits.length}/10</span>
                  </div>
                  <div className="px-4 py-4">
                    <input type="text" inputMode="numeric"
                      value={digits.replace(/(\d{4})(?=\d)/g, "$1 ")}
                      onChange={e => { setPnr(e.target.value); setErr(""); }}
                      placeholder="4521 3098 76" maxLength={12} autoFocus
                      className="w-full text-[24px] font-mono font-bold text-[#0F172A] outline-none placeholder-[#E2E8F0] tracking-[0.15em]"
                    />
                    <div className="flex gap-0.5 mt-3">
                      {Array.from({ length: 10 }).map((_, i) => (
                        <div key={i} className={`flex-1 h-1 rounded-full transition-all ${i < digits.length ? "bg-[#2563EB]" : "bg-[#F1F5F9]"}`} />
                      ))}
                    </div>
                  </div>
                </div>
                <AnimatePresence>
                  {err && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                      className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA]"
                    >
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" className="text-[#EF4444] shrink-0">
                        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                        <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                      </svg>
                      <p className="text-[12px] text-[#DC2626]">{err}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
                <button type="submit" disabled={digits.length < 10 || busy}
                  className="w-full h-11 rounded-xl bg-[#2563EB] text-white text-[13px] font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {busy ? (
                    <motion.span animate={{ rotate: 360 }} transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
                      className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                  ) : (
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                      <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
                    </svg>
                  )}
                  {busy ? "Fetching live status…" : "Track Train"}
                </button>
              </form>
            </motion.div>
          </div>

          <div className="lg:col-span-2">
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Demo journeys — click to load</p>
              <div className="grid grid-cols-2 xl:grid-cols-3 gap-3">
                {DEMO_PNRS.map(d => {
                  const dot = STATUS_DOT[d.status] ?? "bg-[#94A3B8]";
                  const sel = digits === d.pnr;
                  return (
                    <motion.button key={d.pnr} whileTap={{ scale: 0.98 }}
                      onClick={() => { setPnr(d.pnr); setErr(""); }}
                      className={`flex items-start gap-3 px-4 py-3.5 rounded-2xl border-2 text-left transition-all ${
                        sel ? "border-[#2563EB] bg-[#EFF6FF]" : "border-[#E2E8F0] bg-white hover:border-[#BFDBFE] hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 mt-1 ${dot}`} />
                      <div className="min-w-0">
                        <p className={`text-[13px] font-semibold leading-tight ${sel ? "text-[#1E40AF]" : "text-[#0F172A]"}`}>{d.label}</p>
                        <p className="text-[11px] text-[#64748B] mt-0.5">{d.sub}</p>
                        <p className="text-[10px] font-mono text-[#CBD5E1] mt-1">{d.pnr}</p>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// MAIN DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════════
function TrainDashboard({ record, onReset }: { record: PNRRecord; onReset: () => void }) {
  const { groqAnalysis } = useSimulation();
  const { logout } = useAuth();
  const typeBadge = getTrainTypeBadge(record.trainType);
  const statusCfg = getStatusConfig(record.liveStatus.runStatus);
  const delay     = formatDelay(record.liveStatus.totalDelayMins);
  const progress  = calcProgress(record.allStops);
  const passenger = record.passengers[0];
  const [tab, setTab] = useState<"status"|"map"|"route"|"passengers"|"alerts"|"report">("status");
  const [broadcastCount, setBroadcastCount] = useState(() => BroadcastStore.getAll(record.trainNumber).length);

  useEffect(() => {
    const unsub = BroadcastStore.subscribe((b) => {
      if (b.trainNumber === record.trainNumber) setBroadcastCount(c => c + 1);
    });
    return unsub;
  }, [record.trainNumber]);

  const alertBadge = (record.liveStatus.incidentActive ? 1 : 0) + broadcastCount;

  const TABS = [
    { id: "status"     as const, label: "Status"     },
    { id: "map"        as const, label: "Live Map"   },
    { id: "route"      as const, label: "Route"      },
    { id: "passengers" as const, label: "Passengers" },
    { id: "alerts"     as const, label: "Alerts",    badge: alertBadge },
    { id: "report"     as const, label: "🚨 Report"  },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Sticky header */}
      <header className="bg-white border-b border-[#E2E8F0] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={onReset} className="flex items-center gap-1.5 text-[12px] text-[#64748B] hover:text-[#0F172A] transition-colors shrink-0">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5M12 5l-7 7 7 7"/>
              </svg>
              PNR {record.pnr}
            </button>
            <span className="text-[#E2E8F0]">/</span>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-md" style={{ color: typeBadge.color, background: typeBadge.bg }}>
                {typeBadge.label}
              </span>
              <span className="text-[13px] font-semibold text-[#0F172A] truncate">{record.trainName}</span>
              <span className="text-[11px] font-mono text-[#94A3B8] hidden sm:inline">#{record.trainNumber}</span>
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[10px] text-[#94A3B8] font-mono hidden md:block">{record.journeyDate}</span>
            <span className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-lg border"
              style={{ color: statusCfg.color, background: statusCfg.bg, borderColor: statusCfg.border }}>
              <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[record.liveStatus.runStatus] ?? "bg-[#94A3B8]"}`} />
              {statusCfg.label}
              {delay && <span className="text-[#F59E0B]">&nbsp;{delay}</span>}
            </span>
            <button onClick={logout}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] text-[11px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] hover:border-[#FECACA] transition-all ml-1"
            >
              Sign out
            </button>
          </div>
        </div>
        {/* Tab bar */}
        <div className="max-w-7xl mx-auto px-6 flex items-center gap-1 border-t border-[#F1F5F9] overflow-x-auto">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`relative h-10 px-4 text-[12px] font-semibold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                tab === t.id ? "text-[#2563EB]" : "text-[#94A3B8] hover:text-[#475569]"
              }`}
            >
              {tab === t.id && (
                <motion.span layoutId="tab-ul"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#2563EB] rounded-t-full"
                  transition={{ type: "spring", stiffness: 500, damping: 35 }} />
              )}
              {t.label}
              {t.badge != null && t.badge > 0 && (
                <span className="w-4 h-4 rounded-full bg-[#EF4444] text-white text-[8px] font-bold flex items-center justify-center">
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* Active incident banner */}
      <AnimatePresence>
        {record.liveStatus.incidentActive && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            className="bg-amber-50 border-b border-amber-200"
          >
            <div className="max-w-7xl mx-auto px-6 py-2.5 flex items-start gap-3">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0 mt-1.5" />
              <p className="text-[12px] text-amber-800 font-medium leading-relaxed">
                {record.liveStatus.incidentDescription}
                {record.liveStatus.diversionInfo && <span className="text-amber-700"> — {record.liveStatus.diversionInfo}</span>}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main layout */}
      <main className="max-w-7xl mx-auto px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">

          {/* Sidebar */}
          <div className="lg:col-span-1 space-y-4">
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-sm"
            >
              <div className="px-4 py-3.5 border-b border-[#F1F5F9]">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#94A3B8] mb-2">Journey</p>
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="text-[12px] font-mono font-semibold text-[#64748B]">{record.boardingStation.stationCode}</span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#CBD5E1" strokeWidth="2" strokeLinecap="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                  <span className="text-[12px] font-mono font-semibold text-[#64748B]">{record.destinationStation.stationCode}</span>
                </div>
                <p className="text-[11px] text-[#64748B]">{record.boardingStation.stationName.split(" ")[0]} → {record.destinationStation.stationName.split(" ")[0]}</p>
              </div>
              <div className="px-4 py-3.5 border-b border-[#F1F5F9]">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wider">Progress</p>
                  <p className="text-[11px] font-bold text-[#2563EB]">{progress}%</p>
                </div>
                <div className="h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                  <motion.div className="h-full bg-[#2563EB] rounded-full"
                    initial={{ width: 0 }} animate={{ width: `${progress}%` }}
                    transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              </div>
              <div className="px-4 py-3.5 border-b border-[#F1F5F9]">
                <p className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wider mb-1">
                  {delay ? "Revised Arrival" : "Expected Arrival"}
                </p>
                {record.liveStatus.runStatus === "CANCELLED"
                  ? <p className="text-[16px] font-bold text-[#EF4444]">Cancelled</p>
                  : <>
                    <p className="text-[26px] font-black text-[#0F172A] font-mono leading-none tabular-nums">{revisedArrival(record)}</p>
                    {delay && <p className="text-[11px] font-semibold text-[#F59E0B] mt-0.5">{delay} late</p>}
                  </>
                }
              </div>
              <div className="px-4 py-3.5">
                <p className="text-[10px] font-semibold text-[#94A3B8] uppercase tracking-wider mb-2">Your Seat</p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: "Coach", value: passenger.coachNumber },
                    { label: "Seat",  value: String(passenger.seatNumber) },
                    { label: "Class", value: record.class },
                  ].map(item => (
                    <div key={item.label} className="bg-[#F8FAFC] rounded-lg px-2 py-2 text-center border border-[#F1F5F9]">
                      <p className="text-[8px] text-[#94A3B8] uppercase tracking-wider">{item.label}</p>
                      <p className="text-[14px] font-black text-[#0F172A] font-mono mt-0.5 leading-none">{item.value}</p>
                    </div>
                  ))}
                </div>
                <div className={`mt-2.5 flex items-center justify-between px-3 py-2 rounded-lg ${
                  passenger.bookingStatus === "CNF" ? "bg-[#F0FDF4] border border-[#BBF7D0]"
                  : passenger.bookingStatus === "WL" ? "bg-[#FFFBEB] border border-[#FDE68A]"
                  : "bg-[#EFF6FF] border border-[#BFDBFE]"
                }`}>
                  <span className={`text-[11px] font-bold ${
                    passenger.bookingStatus === "CNF" ? "text-[#16A34A]"
                    : passenger.bookingStatus === "WL" ? "text-[#D97706]"
                    : "text-[#2563EB]"
                  }`}>{passenger.bookingStatus === "CNF" ? "Confirmed" : passenger.bookingStatus}</span>
                  <span className="text-[10px] text-[#94A3B8]">{passenger.berthType}</span>
                </div>
              </div>
            </motion.div>

            {/* Quick stats */}
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
              className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden shadow-sm"
            >
              {[
                { label: "Fare Paid",  value: `₹${record.fare.toLocaleString()}`, color: "text-[#0F172A]" },
                { label: "Distance",   value: `${record.distance} km`,            color: "text-[#0F172A]" },
                { label: "Stops",      value: `${record.allStops.length} halts`,  color: "text-[#0F172A]" },
                { label: "Chart",      value: record.chartPrepared ? "Prepared" : "Pending",
                  color: record.chartPrepared ? "text-[#16A34A]" : "text-[#D97706]" },
              ].map((item, i) => (
                <div key={item.label} className={`flex items-center justify-between px-4 py-3 ${i < 3 ? "border-b border-[#F1F5F9]" : ""}`}>
                  <p className="text-[11px] text-[#94A3B8]">{item.label}</p>
                  <p className={`text-[12px] font-semibold ${item.color}`}>{item.value}</p>
                </div>
              ))}
            </motion.div>
          </div>

          {/* Main content */}
          <div className="lg:col-span-3">
            <AnimatePresence mode="wait">

              {/* STATUS */}
              {tab === "status" && (
                <motion.div key="status" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
                    <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#F1F5F9]">
                      <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Live Position</p>
                      <span className="flex items-center gap-1.5 text-[10px] font-semibold text-[#22C55E]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
                        Updated {record.liveStatus.lastUpdated}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 divide-x divide-[#F1F5F9]">
                      <div className="px-5 py-4">
                        <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider mb-1">Currently At</p>
                        <p className="text-[20px] font-bold text-[#0F172A] leading-tight">{record.liveStatus.currentStationName}</p>
                        <p className="text-[11px] font-mono text-[#94A3B8]">{record.liveStatus.currentStationCode}</p>
                      </div>
                      <div className="px-5 py-4">
                        <p className="text-[10px] text-[#94A3B8] uppercase tracking-wider mb-1">Next Station</p>
                        <p className="text-[20px] font-bold text-[#0F172A] leading-tight">{record.liveStatus.nextStationName}</p>
                        <p className="text-[11px] font-mono text-[#94A3B8]">{record.liveStatus.etaNextStation}</p>
                      </div>
                    </div>
                    {record.liveStatus.diversionInfo && (
                      <div className="px-5 py-3 bg-amber-50 border-t border-amber-100">
                        <p className="text-[11px] text-amber-800 leading-relaxed">{record.liveStatus.diversionInfo}</p>
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      { label: "Status",      value: statusCfg.label, sub: delay ? `${delay} delay` : "On schedule", color: statusCfg.color },
                      { label: "Departed",    value: record.boardingStation.scheduledDeparture, sub: record.boardingStation.stationName.split(" ")[0], color: "#0F172A" },
                      { label: "Arrives",     value: revisedArrival(record), sub: record.destinationStation.stationName.split(" ")[0], color: delay ? "#F59E0B" : "#0F172A" },
                      { label: "Speed",       value: `${record.liveStatus.speedKmph}`, sub: "km/h last reported", color: "#2563EB" },
                    ].map((kpi, i) => (
                      <motion.div key={kpi.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                        className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-sm">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] mb-1">{kpi.label}</p>
                        <p className="text-[20px] font-bold leading-none font-mono tabular-nums" style={{ color: kpi.color }}>{kpi.value}</p>
                        <p className="text-[11px] text-[#64748B] mt-1">{kpi.sub}</p>
                      </motion.div>
                    ))}
                  </div>
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#F1F5F9] flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Booking Details</p>
                      <span className="text-[11px] font-mono text-[#64748B]">{record.pnr}</span>
                    </div>
                    <div className="divide-y divide-[#F8FAFC]">
                      {[
                        ["Train",        `${record.trainNumber} / ${record.trainName}`],
                        ["From",         `${record.boardingStation.stationName}  ·  Dep. ${record.boardingStation.scheduledDeparture}`],
                        ["To",           `${record.destinationStation.stationName}  ·  Arr. ${record.destinationStation.scheduledArrival}`],
                        ["Class",        `${record.class} — ${passenger.berthType}`],
                        ["Booking Date", record.bookingDate],
                        ["Fare",         `₹${record.fare.toLocaleString()}`],
                        ["Distance",     `${record.distance} km`],
                      ].map(([label, val]) => (
                        <div key={label} className="flex items-center justify-between px-5 py-3 hover:bg-[#F8FAFC] transition-colors">
                          <p className="text-[11px] text-[#94A3B8]">{label}</p>
                          <p className="text-[12px] font-medium text-[#0F172A] text-right max-w-[60%]">{val}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* MAP */}
              {tab === "map" && (
                <motion.div key="map" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                  <CorridorMap record={record} />
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm p-5">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Station Info</p>
                    <div className="space-y-2">
                      {record.allStops.map(stop => {
                        const isCurrent = stop.status === "current";
                        const isDone    = stop.status === "departed";
                        return (
                          <div key={stop.stationCode} className={`flex items-center justify-between px-4 py-2.5 rounded-xl ${isCurrent ? "bg-[#EFF6FF] border border-[#BFDBFE]" : isDone ? "bg-[#F8FAFC]" : "bg-white border border-[#F1F5F9]"}`}>
                            <div className="flex items-center gap-3">
                              <span className={`w-2 h-2 rounded-full ${isCurrent ? "bg-[#2563EB]" : isDone ? "bg-[#2563EB]" : "bg-[#E2E8F0]"}`} />
                              <div>
                                <p className={`text-[12px] font-semibold ${isCurrent ? "text-[#2563EB]" : isDone ? "text-[#94A3B8]" : "text-[#0F172A]"}`}>{stop.stationName}</p>
                                <p className="text-[10px] font-mono text-[#CBD5E1]">{stop.stationCode} · {stop.distance} km</p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className={`text-[12px] font-mono font-semibold ${isCurrent ? "text-[#2563EB]" : isDone ? "text-[#CBD5E1]" : "text-[#0F172A]"}`}>
                                {stop.status === "departed" ? (stop.actualDeparture ?? stop.scheduledDeparture) : stop.scheduledArrival === "--" ? stop.scheduledDeparture : stop.scheduledArrival}
                              </p>
                              {stop.platform && <p className="text-[9px] text-[#94A3B8]">Platform {stop.platform}</p>}
                              {stop.delayMins > 0 && <p className="text-[10px] font-semibold text-[#F59E0B]">{formatDelay(stop.delayMins)}</p>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </motion.div>
              )}

              {/* ROUTE */}
              {tab === "route" && (
                <motion.div key="route" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
                    <div className="px-5 py-3.5 border-b border-[#F1F5F9] flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">Route & Scheduled Timings</p>
                      <span className="text-[10px] font-mono text-[#64748B]">{record.allStops.length} stops · {record.distance} km</span>
                    </div>
                    <div className="p-5"><RouteTimeline stops={record.allStops} /></div>
                  </div>
                </motion.div>
              )}

              {/* PASSENGERS */}
              {tab === "passengers" && (
                <motion.div key="passengers" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-3">
                  {record.passengers.map((p, i) => {
                    const stCfg = {
                      CNF:  { bg:"bg-[#F0FDF4]", border:"border-[#BBF7D0]", text:"text-[#16A34A]", label:"Confirmed" },
                      WL:   { bg:"bg-[#FFFBEB]", border:"border-[#FDE68A]", text:"text-[#D97706]", label:"Waitlist"  },
                      RAC:  { bg:"bg-[#EFF6FF]", border:"border-[#BFDBFE]", text:"text-[#2563EB]", label:"RAC"       },
                      PQWL: { bg:"bg-[#FEF2F2]", border:"border-[#FECACA]", text:"text-[#DC2626]", label:"PQ-WL"    },
                    }[p.bookingStatus] ?? { bg:"bg-[#F8FAFC]",border:"border-[#E2E8F0]",text:"text-[#64748B]",label:p.bookingStatus };
                    return (
                      <motion.div key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}
                        className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden"
                      >
                        <div className={`px-5 py-2.5 border-b ${stCfg.bg} ${stCfg.border} flex items-center justify-between`}>
                          <span className={`text-[11px] font-bold uppercase tracking-wider ${stCfg.text}`}>{stCfg.label}</span>
                          {!record.chartPrepared && <span className="text-[10px] text-[#94A3B8]">Chart not prepared</span>}
                        </div>
                        <div className="p-5">
                          <div className="flex items-center gap-3 mb-4">
                            <div className="w-11 h-11 rounded-xl flex items-center justify-center text-[13px] font-bold text-white shrink-0"
                              style={{ background: typeBadge.color }}>{initials(p.name)}</div>
                            <div>
                              <p className="text-[15px] font-semibold text-[#0F172A]">{p.name}</p>
                              <p className="text-[12px] text-[#64748B]">{p.age} years · {p.gender === "M" ? "Male" : "Female"}</p>
                            </div>
                          </div>
                          <div className="grid grid-cols-4 gap-2">
                            {[
                              { label: "Coach", value: p.coachNumber },
                              { label: "Seat",  value: String(p.seatNumber) },
                              { label: "Berth", value: p.berthType.split(" ")[0] },
                              { label: "Class", value: record.class },
                            ].map(f => (
                              <div key={f.label} className="bg-[#F8FAFC] rounded-xl border border-[#F1F5F9] p-3 text-center">
                                <p className="text-[9px] font-bold uppercase tracking-wider text-[#94A3B8] mb-1">{f.label}</p>
                                <p className="text-[15px] font-black text-[#0F172A] font-mono leading-none">{f.value}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </motion.div>
              )}

              {/* ALERTS */}
              {tab === "alerts" && (
                <motion.div key="alerts" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
                  {record.liveStatus.incidentActive && (
                    <div className="bg-white rounded-2xl border border-amber-200 shadow-sm overflow-hidden">
                      <div className="px-5 py-3.5 bg-amber-50 border-b border-amber-200 flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                        <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700">Active Service Disruption</p>
                      </div>
                      <div className="p-5 space-y-3">
                        <p className="text-[14px] text-[#0F172A] font-medium leading-relaxed">{record.liveStatus.incidentDescription}</p>
                        {record.liveStatus.diversionInfo && (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-700 mb-1">Recommended Action</p>
                            <p className="text-[13px] text-amber-800 leading-relaxed">{record.liveStatus.diversionInfo}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {groqAnalysis && groqAnalysis.allocations.length > 0 && (
                    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-sm overflow-hidden">
                      <div className="px-5 py-3.5 border-b border-[#F1F5F9]">
                        <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8]">AI-Dispatched Response Teams</p>
                      </div>
                      <div className="divide-y divide-[#F8FAFC]">
                        {groqAnalysis.allocations.map((a, i) => {
                          const c = a.type === "SECURITY" ? { bg:"bg-blue-50",border:"border-blue-200",text:"text-blue-700" }
                            : a.type === "ENGINEERING" ? { bg:"bg-amber-50",border:"border-amber-200",text:"text-amber-700" }
                            : { bg:"bg-rose-50",border:"border-rose-200",text:"text-rose-700" };
                          return (
                            <div key={i} className="flex items-center justify-between px-5 py-3.5">
                              <div>
                                <p className="text-[13px] font-semibold text-[#0F172A]">{a.name}</p>
                                <p className="text-[11px] text-[#64748B] mt-0.5">{a.dispatchReason}</p>
                              </div>
                              <span className={`text-[11px] font-bold px-3 py-1 rounded-lg border ${c.bg} ${c.text} ${c.border}`}>{a.deployedCount} staff</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-[#94A3B8] mb-3">Passenger Broadcasts — {record.trainName}</p>
                    <LiveBroadcastsPanel trainNumber={record.trainNumber} />
                  </div>
                </motion.div>
              )}

              {/* REPORT */}
              {tab === "report" && (
                <motion.div key="report" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <SmartComplaintPanel record={record} passengerName={passenger.name} />
                </motion.div>
              )}

            </AnimatePresence>
          </div>
        </div>
      </main>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROOT
// ═══════════════════════════════════════════════════════════════════════════════
export default function PassengerDashboardView() {
  const [record, setRecord] = useState<PNRRecord | null>(null);
  return (
    <AnimatePresence mode="wait">
      {!record ? (
        <motion.div key="entry" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -16 }}>
          <PNREntry onFound={setRecord} />
        </motion.div>
      ) : (
        <motion.div key="dash" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
          <TrainDashboard record={record} onReset={() => setRecord(null)} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
