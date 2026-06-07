"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import AuthLayout from "../components/AuthLayout";
import { useAuth, ROLE_CONFIG, type UserRole, type SignupData } from "../context/AuthContext";
import PageTransition from "../components/PageTransition";

const ROLES: UserRole[] = ["operations_officer", "admin", "station_manager"];

const STATIONS = [
  "Mumbai Central","Chhatrapati Shivaji Maharaj Terminus","Dadar","Thane",
  "Kurla","Lokmanya Tilak Terminus","Kalyan","Pune","Nashik Road","Nagpur",
];

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
      {open ? (
        <>
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke="currentColor" strokeWidth="1.8"/>
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8"/>
        </>
      ) : (
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22"
          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
      )}
    </svg>
  );
}

function PasswordStrength({ pw }: { pw: string }) {
  if (!pw) return null;
  const checks = [
    { ok: pw.length >= 8,         label: "8+ chars"  },
    { ok: /[A-Z]/.test(pw),       label: "Uppercase" },
    { ok: /[\d!@#$%^&*]/.test(pw),label: "Number/Symbol" },
  ];
  const score  = checks.filter(c => c.ok).length;
  const colors = ["", "#EF4444", "#F59E0B", "#22C55E"];
  return (
    <div className="mt-2">
      <div className="flex gap-1 mb-1.5">
        {[0,1,2].map(i => (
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
                ? <path d="M1.5 5l2.5 2.5L8.5 2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
                : <circle cx="5" cy="5" r="3.5" stroke="currentColor" strokeWidth="1.2"/>
              }
            </svg>
            {c.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function SignupPage() {
  const { signup } = useAuth();
  const router     = useRouter();

  const [form, setForm] = useState<SignupData>({
    name: "", email: "", password: "", role: "operations_officer", employeeId: "", station: "",
  });
  const [confirm,      setConfirm]      = useState("");
  const [showPw,       setShowPw]       = useState(false);
  const [error,        setError]        = useState("");
  const [loading,      setLoading]      = useState(false);
  const [step,         setStep]         = useState<1 | 2>(1);

  const set = (f: keyof SignupData, v: string) => setForm(p => ({ ...p, [f]: v }));

  const toStep2 = (e: FormEvent) => {
    e.preventDefault();
    if (form.password !== confirm) { setError("Passwords do not match."); return; }
    setError("");
    setStep(2);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await signup(form);
    setLoading(false);
    if (res.success) router.push("/dashboard");
    else setError(res.error ?? "Signup failed.");
  };

  const rc = ROLE_CONFIG[form.role];

  return (
    <PageTransition>
      <AuthLayout title="Request access" subtitle="Join the RailSathi operations network">

      {/* Step indicator */}
      <div className="flex items-center gap-0 mb-8">
        {[1, 2].map((s, idx) => (
          <div key={s} className="flex items-center gap-0 flex-1">
            <div className="flex items-center gap-2 flex-shrink-0">
              <motion.div
                animate={{
                  background: step > s ? "#22C55E" : step === s ? "#2563EB" : "#E2E8F0",
                  color: step >= s ? "#fff" : "#94A3B8",
                }}
                transition={{ duration: 0.3 }}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold"
              >
                {step > s
                  ? <svg width="11" height="11" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                  : s
                }
              </motion.div>
              <span className={`text-[12px] font-semibold transition-colors ${step >= s ? "text-[#0F172A]" : "text-[#94A3B8]"}`}>
                {s === 1 ? "Account" : "Role & Station"}
              </span>
            </div>
            {idx < 1 && (
              <div className="flex-1 mx-3">
                <div className="h-px bg-[#E2E8F0] overflow-hidden rounded-full">
                  <motion.div
                    className="h-full bg-[#22C55E] rounded-full"
                    animate={{ width: step > 1 ? "100%" : "0%" }}
                    transition={{ duration: 0.4 }}
                  />
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">

        {/* ── Step 1 ── */}
        {step === 1 && (
          <motion.form
            key="s1"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.25 }}
            onSubmit={toStep2}
            className="flex flex-col gap-5"
            noValidate
          >
            {/* Name */}
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5 uppercase tracking-wider">Full name</label>
              <input
                type="text" autoComplete="name" required
                value={form.name} onChange={e => set("name", e.target.value)}
                placeholder="Arjun Mehta"
                className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-all"
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5 uppercase tracking-wider">Work email</label>
              <input
                type="email" autoComplete="email" required
                value={form.email} onChange={e => set("email", e.target.value)}
                placeholder="you@railsathi.in"
                className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-all"
              />
            </div>

            {/* Password */}
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5 uppercase tracking-wider">Password</label>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"} autoComplete="new-password" required
                  value={form.password} onChange={e => set("password", e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-white px-3.5 pr-10 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-all"
                />
                <button type="button" onClick={() => setShowPw(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] transition-colors">
                  <EyeIcon open={showPw} />
                </button>
              </div>
              <PasswordStrength pw={form.password} />
            </div>

            {/* Confirm */}
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5 uppercase tracking-wider">Confirm password</label>
              <div className="relative">
                <input
                  type={showPw ? "text" : "password"} autoComplete="new-password" required
                  value={confirm} onChange={e => setConfirm(e.target.value)}
                  placeholder="Repeat password"
                  className={`w-full h-11 rounded-xl border bg-white px-3.5 pr-10 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all ${
                    confirm && form.password !== confirm
                      ? "border-[#EF4444] focus:ring-2 focus:ring-[#EF4444]/12"
                      : confirm && form.password === confirm
                      ? "border-[#22C55E] focus:ring-2 focus:ring-[#22C55E]/12"
                      : "border-[#E2E8F0] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
                  }`}
                />
                {confirm && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2">
                    {form.password === confirm
                      ? <svg width="14" height="14" viewBox="0 0 12 12" fill="none"><path d="M2 6l3 3 5-5" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                      : <svg width="14" height="14" viewBox="0 0 12 12" fill="none"><path d="M2 2l8 8M10 2l-8 8" stroke="#EF4444" strokeWidth="1.5" strokeLinecap="round"/></svg>
                    }
                  </span>
                )}
              </div>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" className="text-[#EF4444] flex-shrink-0">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                    <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                  <p className="text-[13px] text-[#DC2626]">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={!form.name || !form.email || !form.password || !confirm}
              className="h-11 w-full rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Continue
              <svg width="13" height="13" viewBox="0 0 12 12" fill="none">
                <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>

            <p className="text-center text-[13px] text-[#64748B]">
              Already have an account?{" "}
              <Link href="/login" className="text-[#2563EB] font-semibold hover:text-[#1D4ED8] transition-colors">Sign in</Link>
            </p>
          </motion.form>
        )}

        {/* ── Step 2 ── */}
        {step === 2 && (
          <motion.form
            key="s2"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.25 }}
            onSubmit={handleSubmit}
            className="flex flex-col gap-5"
            noValidate
          >
            {/* Role cards */}
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-2 uppercase tracking-wider">Select your role</label>
              <div className="flex flex-col gap-2">
                {ROLES.map(role => {
                  const r = ROLE_CONFIG[role];
                  const sel = form.role === role;
                  return (
                    <motion.button
                      key={role}
                      type="button"
                      whileTap={{ scale: 0.99 }}
                      onClick={() => set("role", role)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl border-2 text-left transition-all duration-200 ${
                        sel ? "border-[#2563EB] bg-[#EFF6FF]" : "border-[#E2E8F0] bg-white hover:border-[#BFDBFE]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <motion.div
                          animate={{ background: sel ? r.badgeColor : "#E2E8F0" }}
                          transition={{ duration: 0.25 }}
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                          style={{ color: sel ? "white" : "#94A3B8" }}
                        >
                          {r.badge}
                        </motion.div>
                        <div>
                          <p className={`text-[13px] font-semibold leading-tight ${sel ? "text-[#1E40AF]" : "text-[#0F172A]"}`}>
                            {r.label}
                          </p>
                          <p className="text-[11px] text-[#64748B] mt-0.5 leading-tight">{r.description}</p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 ml-2 flex-shrink-0">
                        <span
                          className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md"
                          style={{ color: r.badgeColor, background: r.badgeColor + "18" }}
                        >
                          {r.priority}
                        </span>
                        <motion.div
                          animate={{ borderColor: sel ? "#2563EB" : "#CBD5E1", background: sel ? "#2563EB" : "transparent" }}
                          className="w-4 h-4 rounded-full border-2 flex items-center justify-center"
                        >
                          {sel && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </motion.div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Employee ID */}
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5 uppercase tracking-wider">
                Employee ID <span className="text-[#94A3B8] normal-case font-normal">(optional)</span>
              </label>
              <input
                type="text" value={form.employeeId} onChange={e => set("employeeId", e.target.value)}
                placeholder="e.g. OPS-2841"
                className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-all"
              />
            </div>

            {/* Station */}
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5 uppercase tracking-wider">Assigned station</label>
              <select
                required value={form.station} onChange={e => set("station", e.target.value)}
                className="w-full h-11 rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12 transition-all cursor-pointer"
              >
                <option value="" disabled>Select station…</option>
                {STATIONS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>

            {/* Role notice */}
            <AnimatePresence mode="wait">
              <motion.div
                key={form.role}
                initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" className="flex-shrink-0 mt-0.5" style={{ color: rc.badgeColor }}>
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                  <path d="M12 16v-4M12 8h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                <p className="text-[12px] text-[#475569] leading-relaxed">
                  <span className="font-semibold text-[#0F172A]">{rc.label}</span> — {rc.description}.
                  Access verified by station administrator.
                </p>
              </motion.div>
            </AnimatePresence>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" className="text-[#EF4444] flex-shrink-0">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                    <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                  <p className="text-[13px] text-[#DC2626]">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => { setStep(1); setError(""); }}
                className="h-11 flex-1 rounded-xl border border-[#E2E8F0] bg-white text-[14px] font-medium text-[#475569] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors"
              >
                ← Back
              </button>
              <button
                type="submit"
                disabled={loading || !form.station}
                className="h-11 flex-[2] rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <motion.span
                      animate={{ rotate: 360 }}
                      transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
                      className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full"
                    />
                    Creating…
                  </>
                ) : (
                  <>Create account →</>
                )}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </AuthLayout>
    </PageTransition>
  );
}
