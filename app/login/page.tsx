"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import AuthLayout from "../components/AuthLayout";
import { useAuth, ROLE_CONFIG } from "../context/AuthContext";

// ─── Demo credentials (local only — for quick-fill UI during testing) ─────────
// These must match real users seeded in the database via Prisma Studio or seed script.
// Passwords shown here are plaintext hints only — they are never sent to any API except
// through the login form which POSTs to POST /api/auth/login.
const DEMO_USERS = [
  {
    id: "u001",
    name: "Arjun Mehta",
    email: "ops@railsathi.in",
    password: "ops@2025",
    role: "OPERATIONS_OFFICER" as const,
    avatar: "AM",
  },
  {
    id: "u002",
    name: "Priya Sharma",
    email: "admin@railsathi.in",
    password: "admin@2025",
    role: "ADMIN" as const,
    avatar: "PS",
  },
  {
    id: "u003",
    name: "Ravi Kulkarni",
    email: "station@railsathi.in",
    password: "station@2025",
    role: "STATION_MANAGER" as const,
    avatar: "RK",
  },
  {
    id: "u004",
    name: "Meera Patel",
    email: "passenger@railsathi.in",
    password: "pass@2025",
    role: "PASSENGER" as const,
    avatar: "MP",
  },
];
import PageTransition from "../components/PageTransition";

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

function InputField({
  label, type, value, onChange, placeholder, autoComplete, rightSlot, error,
}: {
  label: string; type: string; value: string;
  onChange: (v: string) => void; placeholder?: string;
  autoComplete?: string; rightSlot?: React.ReactNode; error?: boolean;
}) {
  return (
    <div>
      <label className="block text-[11px] font-semibold text-[#64748B] mb-1.5 uppercase tracking-wider">
        {label}
      </label>
      <div className="relative">
        <input
          type={type}
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={`w-full h-11 rounded-xl border bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all duration-200 ${
            rightSlot ? "pr-10" : ""
          } ${
            error
              ? "border-[#EF4444] focus:ring-2 focus:ring-[#EF4444]/15 focus:border-[#EF4444]"
              : "border-[#E2E8F0] focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/12"
          }`}
        />
        {rightSlot && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2">{rightSlot}</div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const router    = useRouter();

  const [email,        setEmail]        = useState("");
  const [password,     setPassword]     = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error,        setError]        = useState("");
  const [loading,      setLoading]      = useState(false);
  const [showHints,    setShowHints]    = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await login(email, password);
    setLoading(false);
    if (res.success) router.push("/dashboard");
    else setError(res.error ?? "Login failed.");
  };

  return (
    <PageTransition>
      <AuthLayout title="Sign in to RailSathi" subtitle="Access the operations intelligence platform">
      <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>

        <InputField
          label="Email address"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          placeholder="ops@railsathi.in"
        />

        <InputField
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          placeholder="Enter your password"
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPassword(v => !v)}
              className="text-[#94A3B8] hover:text-[#475569] transition-colors"
              aria-label="Toggle password visibility"
            >
              <EyeIcon open={showPassword} />
            </button>
          }
        />

        <div className="flex justify-end -mt-2">
          <button type="button" className="text-[12px] text-[#2563EB] hover:text-[#1D4ED8] transition-colors">
            Forgot password?
          </button>
        </div>

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.98 }}
              transition={{ duration: 0.22 }}
              className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-[#EF4444] flex-shrink-0">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              <p className="text-[13px] text-[#DC2626]">{error}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Submit */}
        <button
          type="submit"
          disabled={loading || !email || !password}
          className="relative h-11 w-full rounded-xl bg-[#2563EB] text-white text-[14px] font-semibold flex items-center justify-center gap-2 overflow-hidden hover:bg-[#1D4ED8] active:bg-[#1E40AF] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <>
              <motion.span
                animate={{ rotate: 360 }}
                transition={{ duration: 0.85, repeat: Infinity, ease: "linear" }}
                className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full"
              />
              Authenticating…
            </>
          ) : (
            <>
              Sign in
              <svg width="13" height="13" viewBox="0 0 12 12" fill="none">
                <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </>
          )}
        </button>

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-[#E2E8F0]" />
          <span className="text-[10px] text-[#94A3B8] uppercase tracking-wider font-semibold">Demo accounts</span>
          <div className="flex-1 h-px bg-[#E2E8F0]" />
        </div>

        {/* Demo hints */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowHints(v => !v)}
            className="w-full flex items-center justify-between px-4 py-3 text-[12px] font-medium text-[#475569] hover:bg-[#F1F5F9] transition-colors"
          >
            <span className="flex items-center gap-2">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                <path d="M12 16v-4M12 8h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              Quick-fill demo credentials
            </span>
            <motion.svg
              width="13" height="13" viewBox="0 0 24 24" fill="none"
              animate={{ rotate: showHints ? 180 : 0 }}
              transition={{ duration: 0.2 }}
            >
              <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
            </motion.svg>
          </button>

          <AnimatePresence>
            {showHints && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="overflow-hidden"
              >
                <div className="border-t border-[#E2E8F0] p-3 flex flex-col gap-2">
                  {DEMO_USERS.map(u => {
                    const rc = ROLE_CONFIG[u.role];
                    return (
                      <motion.button
                        key={u.id}
                        type="button"
                        whileHover={{ x: 2 }}
                        whileTap={{ scale: 0.99 }}
                        onClick={() => { setEmail(u.email); setPassword(u.password); setError(""); }}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] transition-all group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                            style={{ background: rc.badgeColor }}
                          >
                            {u.avatar}
                          </div>
                          <div className="text-left">
                            <p className="text-[12px] font-semibold text-[#0F172A] leading-tight">{u.name}</p>
                            <p className="text-[10px] text-[#94A3B8] leading-tight font-mono">{u.email}</p>
                          </div>
                        </div>
                        <span
                          className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md"
                          style={{ color: rc.badgeColor, background: rc.badgeColor + "18" }}
                        >
                          {rc.badge}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <p className="text-center text-[13px] text-[#64748B]">
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="text-[#2563EB] font-semibold hover:text-[#1D4ED8] transition-colors">
            Sign up
          </Link>
        </p>
      </form>
    </AuthLayout>
    </PageTransition>
  );
}
