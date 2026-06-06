"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import AuthLayout from "../components/AuthLayout";
import { useAuth, DEMO_USERS, ROLE_CONFIG } from "../context/AuthContext";

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
      <path
        d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
      <path
        d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showHints, setShowHints] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await login(email, password);
    setLoading(false);

    if (result.success) {
      router.push("/dashboard");
    } else {
      setError(result.error ?? "Login failed.");
    }
  };

  return (
    <AuthLayout
      title="Sign in to RailSathi"
      subtitle="Access the operations intelligence platform"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
        {/* Email */}
        <div>
          <label className="block text-[12px] font-medium text-[#475569] mb-1.5 uppercase tracking-wider">
            Email address
          </label>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ops@railsathi.in"
            className="w-full h-11 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
          />
        </div>

        {/* Password */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-[12px] font-medium text-[#475569] uppercase tracking-wider">
              Password
            </label>
            <button
              type="button"
              className="text-[12px] text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full h-11 rounded-lg border border-[#E2E8F0] bg-white px-3.5 pr-10 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] transition-colors"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              <EyeIcon open={showPassword} />
            </button>
          </div>
        </div>

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="flex items-center gap-2.5 px-3.5 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA]"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                className="text-[#EF4444] flex-shrink-0"
              >
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8" />
                <path
                  d="M12 8v4M12 16h.01"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              <p className="text-[13px] text-[#DC2626]">{error}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Submit */}
        <button
          type="submit"
          disabled={loading || !email || !password}
          className="h-11 w-full rounded-lg bg-[#2563EB] text-white text-[14px] font-medium flex items-center justify-center gap-2 hover:bg-[#1D4ED8] active:bg-[#1E40AF] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? (
            <>
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                className="animate-spin"
              >
                <path
                  d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
              Authenticating...
            </>
          ) : (
            <>
              Sign in
              <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                <path
                  d="M2 6h8M7 3l3 3-3 3"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </>
          )}
        </button>

        {/* Divider */}
        <div className="flex items-center gap-3 my-1">
          <div className="flex-1 h-px bg-[#E2E8F0]" />
          <span className="text-[11px] text-[#94A3B8] uppercase tracking-wider">
            Demo accounts
          </span>
          <div className="flex-1 h-px bg-[#E2E8F0]" />
        </div>

        {/* Demo credential hints */}
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowHints((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3 text-[12px] font-medium text-[#475569] hover:bg-[#F1F5F9] transition-colors"
          >
            <span className="flex items-center gap-2">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                <path d="M12 16v-4M12 8h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              Quick-fill demo credentials
            </span>
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              className={`transition-transform duration-200 ${showHints ? "rotate-180" : ""}`}
            >
              <path
                d="M6 9l6 6 6-6"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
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
                  {DEMO_USERS.filter((u) => u.role !== "passenger").map((u) => {
                    const rc = ROLE_CONFIG[u.role];
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          setEmail(u.email);
                          setPassword(u.password);
                          setError("");
                        }}
                        className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#2563EB]/40 hover:bg-[#EFF6FF] transition-all group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-7 h-7 rounded-md flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                            style={{ background: rc.badgeColor }}
                          >
                            {u.avatar}
                          </div>
                          <div className="text-left">
                            <p className="text-[12px] font-medium text-[#0F172A] leading-tight">
                              {u.name}
                            </p>
                            <p className="text-[10px] text-[#94A3B8] leading-tight">
                              {u.email}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
                            style={{
                              color: rc.badgeColor,
                              background: rc.badgeColor + "18",
                            }}
                          >
                            {rc.badge}
                          </span>
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 12 12"
                            fill="none"
                            className="text-[#CBD5E1] group-hover:text-[#2563EB] transition-colors"
                          >
                            <path
                              d="M2 6h8M7 3l3 3-3 3"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Sign up link */}
        <p className="text-center text-[13px] text-[#64748B]">
          Don&apos;t have an account?{" "}
          <Link
            href="/signup"
            className="text-[#2563EB] font-medium hover:text-[#1D4ED8] transition-colors"
          >
            Request access
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}
