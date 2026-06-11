"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import AuthLayout from "../components/AuthLayout";
import {
  useAuth,
  ROLE_CONFIG,
  AUTHORITY_ROLES,
  type UserRole,
  type SignupData,
} from "../context/AuthContext";
import PageTransition from "../components/PageTransition";

// ─── Who this page serves ─────────────────────────────────────────────────────
// PATH A — PASSENGER: self-registration, account created immediately.
// PATH B — Authority (ADMIN / OPERATIONS_OFFICER / STATION_MANAGER):
//   Their account is pre-created by the railway authority.
//   They claim it here by providing the 5-digit Employee ID issued to them.
//   The backend matches the ID against the existing record and activates login.

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
      {open ? (
        <>
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
        </>
      ) : (
        <path
          d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22"
          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
        />
      )}
    </svg>
  );
}

function PasswordStrength({ pw }: { pw: string }) {
  if (!pw) return null;
  const checks = [
    { ok: pw.length >= 8,          label: "8+ chars"      },
    { ok: /[A-Z]/.test(pw),        label: "Uppercase"     },
    { ok: /[\d!@#$%^&*]/.test(pw), label: "Number/Symbol" },
  ];
  const score  = checks.filter(c => c.ok).length;
  const colors = ["", "#EF4444", "#F59E0B", "#22C55E"];
  return (
    <div className="mt-2">
      <div className="flex gap-1 mb-1.5">
        {[0, 1, 2].map(i => (
          <motion.div
            key={i}
            className="h-1 flex-1 rounded-full"
            animate={{ background: i < score ? colors[score] : "#E2E8F0" }}
            transition={{ duration: 0.3 }}
          />
        ))}
      </div>
      <div className="flex items-center gap-3">
        {checks.map(c => (
          <span key={c.label} className="flex items-center gap-1 text-[10px]" style={{ color: c.ok ? "#22C55E" : "#94A3B8" }}>
            <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
              {c.ok
                ? <path d="M1.5 5l2.5 2.5L8.5 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                : <circle cx="5" cy="5" r="3.5" stroke="currentColor" strokeWidth="1.2" />}
            </svg>
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5 uppercase tracking-wider">
      {children}
    </label>
  );
}

function TextInput({
  type = "text", value, onChange, placeholder, autoComplete, right, error,
}: {
  type?: string; value: string; onChange: (v: string) => void;
  placeholder?: string; autoComplete?: string;
  right?: React.ReactNode; error?: boolean;
}) {
  return (
    <div className="relative">
      <input
        type={type} value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={`w-full h-11 rounded-xl border bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all ${
          right ? "pr-10" : ""
        } ${error
          ? "border-[#EF4444] focus:ring-2 focus:ring-[#EF4444]/15"
          : "border-[#E2E8F0] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
        }`}
      />
      {right && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2">{right}</div>
      )}
    </div>
  );
}

function ErrorBanner({ msg }: { msg: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
      className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]"
    >
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" className="text-[#EF4444] shrink-0">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <p className="text-[13px] text-[#DC2626]">{msg}</p>
    </motion.div>
  );
}

// ─── Path selector ────────────────────────────────────────────────────────────
function PathSelector({ onSelect }: { onSelect: (path: "passenger" | "authority") => void }) {
  return (
    <motion.div
      key="path"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col gap-3"
    >
      <p className="text-[12px] text-[#64748B] text-center mb-1">Who are you signing up as?</p>

      {/* Passenger */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.99 }}
        onClick={() => onSelect("passenger")}
        className="w-full flex items-center gap-4 px-4 py-4 rounded-2xl border-2 border-[#E2E8F0] bg-white hover:border-[#0EA5E9] hover:bg-[#F0F9FF] transition-all text-left group"
      >
        <div className="w-11 h-11 rounded-xl bg-[#0EA5E9]/10 flex items-center justify-center shrink-0">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0EA5E9" strokeWidth="1.8" strokeLinecap="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-semibold text-[#0F172A]">Passenger</p>
          <p className="text-[12px] text-[#64748B] mt-0.5 leading-snug">
            Train updates, delay alerts &amp; platform info
          </p>
        </div>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-[#CBD5E1] group-hover:text-[#0EA5E9] transition-colors shrink-0">
          <path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </motion.button>

      {/* Railway authority */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.99 }}
        onClick={() => onSelect("authority")}
        className="w-full flex items-center gap-4 px-4 py-4 rounded-2xl border-2 border-[#E2E8F0] bg-white hover:border-[#2563EB] hover:bg-[#EFF6FF] transition-all text-left group"
      >
        <div className="w-11 h-11 rounded-xl bg-[#2563EB]/10 flex items-center justify-center shrink-0">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="1.8" strokeLinecap="round">
            <rect x="2" y="7" width="20" height="14" rx="2" />
            <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
            <line x1="12" y1="12" x2="12" y2="16" />
            <line x1="10" y1="14" x2="14" y2="14" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-semibold text-[#0F172A]">Railway Authority Staff</p>
          <p className="text-[12px] text-[#64748B] mt-0.5 leading-snug">
            Operations, Admin, or Station Manager — claim your pre-assigned account
          </p>
        </div>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-[#CBD5E1] group-hover:text-[#2563EB] transition-colors shrink-0">
          <path d="M9 18l6-6-6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </motion.button>

      <p className="text-center text-[13px] text-[#64748B] mt-1">
        Already have an account?{" "}
        <Link href="/login" className="text-[#2563EB] font-semibold hover:text-[#1D4ED8] transition-colors">
          Sign in
        </Link>
      </p>
    </motion.div>
  );
}

// ─── Step indicator ───────────────────────────────────────────────────────────
function Steps({ current, labels }: { current: number; labels: string[] }) {
  return (
    <div className="flex items-center mb-8">
      {labels.map((label, idx) => {
        const s = idx + 1;
        const done = current > s;
        const active = current === s;
        return (
          <div key={s} className={`flex items-center ${idx < labels.length - 1 ? "flex-1" : ""}`}>
            <div className="flex items-center gap-2 shrink-0">
              <motion.div
                animate={{
                  background: done ? "#22C55E" : active ? "#2563EB" : "#E2E8F0",
                  color: current >= s ? "#fff" : "#94A3B8",
                }}
                transition={{ duration: 0.3 }}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold"
              >
                {done
                  ? <svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                  : s}
              </motion.div>
              <span className={`text-[12px] font-semibold transition-colors ${current >= s ? "text-[#0F172A]" : "text-[#94A3B8]"}`}>
                {label}
              </span>
            </div>
            {idx < labels.length - 1 && (
              <div className="flex-1 mx-3">
                <div className="h-px bg-[#E2E8F0] overflow-hidden rounded-full">
                  <motion.div
                    className="h-full bg-[#22C55E] rounded-full"
                    animate={{ width: current > s ? "100%" : "0%" }}
                    transition={{ duration: 0.4 }}
                  />
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PATH A — PASSENGER SIGNUP (2 steps: Account → Done)
// ═══════════════════════════════════════════════════════════════════════════════
function PassengerSignup({ onBack }: { onBack: () => void }) {
  const { signup } = useAuth();
  const router     = useRouter();

  const [name,     setName]     = useState("");
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [confirm,  setConfirm]  = useState("");
  const [showPw,   setShowPw]   = useState(false);
  const [error,    setError]    = useState("");
  const [loading,  setLoading]  = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setError("");
    setLoading(true);
    const data: SignupData = { name, email, password, role: "PASSENGER" };
    const res = await signup(data);
    setLoading(false);
    if (res.success) router.push("/dashboard");
    else setError(res.error ?? "Signup failed.");
  };

  const eyeBtn = (
    <button type="button" onClick={() => setShowPw(v => !v)}
      className="text-[#94A3B8] hover:text-[#475569] transition-colors" aria-label="Toggle password">
      <EyeIcon open={showPw} />
    </button>
  );

  return (
    <motion.form
      key="pax"
      initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.25 }}
      onSubmit={handleSubmit}
      className="flex flex-col gap-5"
      noValidate
    >
      <Steps current={1} labels={["Account", "Done"]} />

      {/* Name */}
      <div>
        <FieldLabel>Full name</FieldLabel>
        <TextInput value={name} onChange={setName} placeholder="Rahul Sharma" autoComplete="name" />
      </div>

      {/* Email */}
      <div>
        <FieldLabel>Email address</FieldLabel>
        <TextInput type="email" value={email} onChange={setEmail} placeholder="you@example.com" autoComplete="email" />
      </div>

      {/* Password */}
      <div>
        <FieldLabel>Password</FieldLabel>
        <TextInput
          type={showPw ? "text" : "password"}
          value={password} onChange={setPassword}
          placeholder="Create a strong password"
          autoComplete="new-password"
          right={eyeBtn}
        />
        <PasswordStrength pw={password} />
      </div>

      {/* Confirm */}
      <div>
        <FieldLabel>Confirm password</FieldLabel>
        <TextInput
          type={showPw ? "text" : "password"}
          value={confirm} onChange={setConfirm}
          placeholder="Repeat password"
          autoComplete="new-password"
          error={!!confirm && password !== confirm}
          right={
            confirm ? (
              password === confirm
                ? <svg width="14" height="14" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                : <svg width="14" height="14" viewBox="0 0 12 12" fill="none"><path d="M2 2l8 8M10 2l-8 8" stroke="#EF4444" strokeWidth="1.5" strokeLinecap="round" /></svg>
            ) : undefined
          }
        />
      </div>

      <AnimatePresence>{error && <ErrorBanner msg={error} />}</AnimatePresence>

      <div className="flex gap-3">
        <button type="button" onClick={onBack}
          className="h-11 flex-1 rounded-xl border border-[#E2E8F0] bg-white text-[14px] font-medium text-[#475569] hover:bg-[#F8FAFC] transition-colors">
          ← Back
        </button>
        <button
          type="submit"
          disabled={loading || !name || !email || !password || !confirm}
          className="h-11 flex-2 rounded-xl bg-[#0EA5E9] text-white text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-[#0284C7] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading
            ? <><motion.span animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
                className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />Creating…</>
            : "Create account →"}
        </button>
      </div>

      <p className="text-center text-[13px] text-[#64748B]">
        Already have an account?{" "}
        <Link href="/login" className="text-[#2563EB] font-semibold hover:text-[#1D4ED8] transition-colors">Sign in</Link>
      </p>
    </motion.form>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PATH B — AUTHORITY STAFF SIGNUP (3 steps: Account → Role & ID → Done)
// ═══════════════════════════════════════════════════════════════════════════════
function AuthoritySignup({ onBack }: { onBack: () => void }) {
  const { signup } = useAuth();
  const router     = useRouter();

  const [step,       setStep]       = useState<1 | 2>(1);
  const [name,       setName]       = useState("");
  const [email,      setEmail]      = useState("");
  const [password,   setPassword]   = useState("");
  const [confirm,    setConfirm]    = useState("");
  const [showPw,     setShowPw]     = useState(false);
  const [role,       setRole]       = useState<UserRole>("OPERATIONS_OFFICER");
  const [employeeId, setEmployeeId] = useState("");
  const [empError,   setEmpError]   = useState("");
  const [error,      setError]      = useState("");
  const [loading,    setLoading]    = useState(false);

  const toStep2 = (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) { setError("Passwords do not match."); return; }
    setError("");
    setStep(2);
  };

  // Validate employee ID: exactly 5 digits
  const validateEmpId = (val: string) => {
    setEmployeeId(val);
    if (val && !/^\d{5}$/.test(val)) setEmpError("Employee ID must be exactly 5 digits.");
    else setEmpError("");
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{5}$/.test(employeeId)) { setEmpError("Employee ID must be exactly 5 digits."); return; }
    setError("");
    setLoading(true);
    const data: SignupData = { name, email, password, role, employeeId };
    const res = await signup(data);
    setLoading(false);
    if (res.success) router.push("/dashboard");
    else setError(res.error ?? "Request failed.");
  };

  const eyeBtn = (
    <button type="button" onClick={() => setShowPw(v => !v)}
      className="text-[#94A3B8] hover:text-[#475569] transition-colors" aria-label="Toggle password">
      <EyeIcon open={showPw} />
    </button>
  );

  return (
    <AnimatePresence mode="wait">

      {/* ── Step 1: Basic account info ── */}
      {step === 1 && (
        <motion.form
          key="auth-s1"
          initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.25 }}
          onSubmit={toStep2}
          className="flex flex-col gap-5"
          noValidate
        >
          <Steps current={1} labels={["Account", "Role & ID"]} />

          <div>
            <FieldLabel>Full name</FieldLabel>
            <TextInput value={name} onChange={setName} placeholder="Arjun Mehta" autoComplete="name" />
          </div>

          <div>
            <FieldLabel>Work email</FieldLabel>
            <TextInput type="email" value={email} onChange={setEmail} placeholder="you@railsathi.in" autoComplete="email" />
          </div>

          <div>
            <FieldLabel>Password</FieldLabel>
            <TextInput
              type={showPw ? "text" : "password"}
              value={password} onChange={setPassword}
              placeholder="Create a strong password"
              autoComplete="new-password"
              right={eyeBtn}
            />
            <PasswordStrength pw={password} />
          </div>

          <div>
            <FieldLabel>Confirm password</FieldLabel>
            <TextInput
              type={showPw ? "text" : "password"}
              value={confirm} onChange={setConfirm}
              placeholder="Repeat password"
              autoComplete="new-password"
              error={!!confirm && password !== confirm}
              right={
                confirm ? (
                  password === confirm
                    ? <svg width="14" height="14" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    : <svg width="14" height="14" viewBox="0 0 12 12" fill="none"><path d="M2 2l8 8M10 2l-8 8" stroke="#EF4444" strokeWidth="1.5" strokeLinecap="round" /></svg>
                ) : undefined
              }
            />
          </div>

          <AnimatePresence>{error && <ErrorBanner msg={error} />}</AnimatePresence>

          <div className="flex gap-3">
            <button type="button" onClick={onBack}
              className="h-11 flex-1 rounded-xl border border-[#E2E8F0] bg-white text-[14px] font-medium text-[#475569] hover:bg-[#F8FAFC] transition-colors">
              ← Back
            </button>
            <button
              type="submit"
              disabled={!name || !email || !password || !confirm}
              className="h-11 flex-2 rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Continue →
            </button>
          </div>

          <p className="text-center text-[13px] text-[#64748B]">
            Already have an account?{" "}
            <Link href="/login" className="text-[#2563EB] font-semibold hover:text-[#1D4ED8] transition-colors">Sign in</Link>
          </p>
        </motion.form>
      )}

      {/* ── Step 2: Role + Employee ID ── */}
      {step === 2 && (
        <motion.form
          key="auth-s2"
          initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -14 }} transition={{ duration: 0.25 }}
          onSubmit={handleSubmit}
          className="flex flex-col gap-5"
          noValidate
        >
          <Steps current={2} labels={["Account", "Role & ID"]} />

          {/* Role picker */}
          <div>
            <FieldLabel>Your role</FieldLabel>
            <div className="flex flex-col gap-2">
              {AUTHORITY_ROLES.map(r => {
                const rc  = ROLE_CONFIG[r];
                const sel = role === r;
                return (
                  <motion.button
                    key={r}
                    type="button"
                    whileTap={{ scale: 0.99 }}
                    onClick={() => setRole(r)}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border-2 text-left transition-all duration-200 ${
                      sel ? "border-[#2563EB] bg-[#EFF6FF]" : "border-[#E2E8F0] bg-white hover:border-[#BFDBFE]"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <motion.div
                        animate={{ background: sel ? rc.badgeColor : "#E2E8F0" }}
                        transition={{ duration: 0.25 }}
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-[10px] font-bold shrink-0"
                        style={{ color: sel ? "white" : "#94A3B8" }}
                      >
                        {rc.badge}
                      </motion.div>
                      <div>
                        <p className={`text-[13px] font-semibold leading-tight ${sel ? "text-[#1E40AF]" : "text-[#0F172A]"}`}>
                          {rc.label}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-0.5 leading-tight">{rc.description}</p>
                      </div>
                    </div>
                    <motion.div
                      animate={{ borderColor: sel ? "#2563EB" : "#CBD5E1", background: sel ? "#2563EB" : "transparent" }}
                      className="w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ml-2"
                    >
                      {sel && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </motion.div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Employee ID */}
          <div>
            <FieldLabel>
              Employee ID{" "}
              <span className="text-[#EF4444] font-bold">*</span>
              <span className="text-[#94A3B8] normal-case font-normal ml-1">
                — 5-digit number issued by railway authority
              </span>
            </FieldLabel>
            <TextInput
              type="text"
              value={employeeId}
              onChange={validateEmpId}
              placeholder="e.g. 84231"
              error={!!empError}
            />
            {empError && (
              <p className="mt-1.5 text-[11px] text-[#EF4444]">{empError}</p>
            )}
            {employeeId && !empError && (
              <p className="mt-1.5 text-[11px] text-[#22C55E] flex items-center gap-1">
                <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                  <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Valid format
              </p>
            )}
          </div>

          {/* Info notice */}
          <div className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-[#FFF7ED] border border-[#FED7AA]">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" className="text-[#F59E0B] shrink-0 mt-0.5">
              <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8" />
              <path d="M12 16v-4M12 8h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <p className="text-[12px] text-[#92400E] leading-relaxed">
              Your Employee ID was issued by the railway authority when your account was created.
              This is used to verify and activate your access. If you don&apos;t have one, contact your administrator.
            </p>
          </div>

          <AnimatePresence>{error && <ErrorBanner msg={error} />}</AnimatePresence>

          <div className="flex gap-3">
            <button type="button" onClick={() => { setStep(1); setError(""); }}
              className="h-11 flex-1 rounded-xl border border-[#E2E8F0] bg-white text-[14px] font-medium text-[#475569] hover:bg-[#F8FAFC] transition-colors">
              ← Back
            </button>
            <button
              type="submit"
              disabled={loading || !employeeId || !!empError}
              className="h-11 flex-2 rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading
                ? <><motion.span animate={{ rotate: 360 }} transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
                    className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />Verifying…</>
                : "Request access →"}
            </button>
          </div>
        </motion.form>
      )}
    </AnimatePresence>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ROOT PAGE
// ═══════════════════════════════════════════════════════════════════════════════
export default function SignupPage() {
  const [path, setPath] = useState<"choose" | "passenger" | "authority">("choose");

  const subtitle =
    path === "passenger"  ? "Create your passenger account" :
    path === "authority"  ? "Claim your railway authority account" :
    "Join the RailSathi platform";

  return (
    <PageTransition>
      <AuthLayout title="Sign up" subtitle={subtitle}>
        <AnimatePresence mode="wait">
          {path === "choose" && (
            <PathSelector key="choose" onSelect={setPath} />
          )}
          {path === "passenger" && (
            <PassengerSignup key="passenger" onBack={() => setPath("choose")} />
          )}
          {path === "authority" && (
            <AuthoritySignup key="authority" onBack={() => setPath("choose")} />
          )}
        </AnimatePresence>
      </AuthLayout>
    </PageTransition>
  );
}
