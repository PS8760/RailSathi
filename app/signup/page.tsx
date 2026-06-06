"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import AuthLayout from "../components/AuthLayout";
import {
  useAuth,
  ROLE_CONFIG,
  type UserRole,
  type SignupData,
} from "../context/AuthContext";

const AVAILABLE_ROLES: UserRole[] = [
  "operations_officer",
  "admin",
  "station_manager",
];

const STATIONS = [
  "Mumbai Central",
  "Chhatrapati Shivaji Maharaj Terminus",
  "Dadar",
  "Thane",
  "Kurla",
  "Lokmanya Tilak Terminus",
  "Kalyan",
  "Pune",
  "Nashik Road",
  "Nagpur",
];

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

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    { label: "8+ characters", pass: password.length >= 8 },
    { label: "Uppercase letter", pass: /[A-Z]/.test(password) },
    { label: "Number or symbol", pass: /[\d!@#$%^&*]/.test(password) },
  ];
  const score = checks.filter((c) => c.pass).length;
  const labels = ["", "Weak", "Fair", "Strong"];
  const colors = ["", "#EF4444", "#F59E0B", "#22C55E"];

  if (!password) return null;

  return (
    <div className="mt-2">
      <div className="flex gap-1 mb-1.5">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-1 flex-1 rounded-full transition-colors duration-300"
            style={{ background: i < score ? colors[score] : "#E2E8F0" }}
          />
        ))}
      </div>
      <div className="flex items-center justify-between">
        <div className="flex gap-3">
          {checks.map((c) => (
            <span
              key={c.label}
              className="flex items-center gap-1 text-[10px]"
              style={{ color: c.pass ? "#22C55E" : "#94A3B8" }}
            >
              <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                {c.pass ? (
                  <path
                    d="M2 6l3 3 5-5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  <circle cx="6" cy="6" r="4" stroke="currentColor" strokeWidth="1.2" />
                )}
              </svg>
              {c.label}
            </span>
          ))}
        </div>
        {score > 0 && (
          <span
            className="text-[10px] font-semibold"
            style={{ color: colors[score] }}
          >
            {labels[score]}
          </span>
        )}
      </div>
    </div>
  );
}

export default function SignupPage() {
  const { signup } = useAuth();
  const router = useRouter();

  const [form, setForm] = useState<SignupData>({
    name: "",
    email: "",
    password: "",
    role: "operations_officer",
    employeeId: "",
    station: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);

  const set = (field: keyof SignupData, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleNextStep = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.password) return;
    if (form.password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError("");
    setStep(2);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await signup(form);
    setLoading(false);

    if (result.success) {
      router.push("/dashboard");
    } else {
      setError(result.error ?? "Signup failed.");
    }
  };

  const selectedRole = ROLE_CONFIG[form.role];

  return (
    <AuthLayout
      title="Request access"
      subtitle="Join the RailSathi operations network"
    >
      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
        {[1, 2].map((s) => (
          <div key={s} className="flex items-center gap-2">
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-semibold transition-colors duration-300 ${
                step === s
                  ? "bg-[#2563EB] text-white"
                  : step > s
                  ? "bg-[#22C55E] text-white"
                  : "bg-[#F1F5F9] text-[#94A3B8]"
              }`}
            >
              {step > s ? (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M2 6l3 3 5-5"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              ) : (
                s
              )}
            </div>
            <span
              className={`text-[12px] font-medium transition-colors ${
                step >= s ? "text-[#0F172A]" : "text-[#94A3B8]"
              }`}
            >
              {s === 1 ? "Account" : "Role & Station"}
            </span>
            {s < 2 && (
              <div
                className={`w-8 h-px mx-1 transition-colors ${
                  step > s ? "bg-[#22C55E]" : "bg-[#E2E8F0]"
                }`}
              />
            )}
          </div>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {step === 1 ? (
          <motion.form
            key="step1"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.25 }}
            onSubmit={handleNextStep}
            className="flex flex-col gap-5"
            noValidate
          >
            {/* Full name */}
            <div>
              <label className="block text-[12px] font-medium text-[#475569] mb-1.5 uppercase tracking-wider">
                Full name
              </label>
              <input
                type="text"
                autoComplete="name"
                required
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="Arjun Mehta"
                className="w-full h-11 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-[12px] font-medium text-[#475569] mb-1.5 uppercase tracking-wider">
                Work email
              </label>
              <input
                type="email"
                autoComplete="email"
                required
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                placeholder="you@railsathi.in"
                className="w-full h-11 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            {/* Password */}
            <div>
              <label className="block text-[12px] font-medium text-[#475569] mb-1.5 uppercase tracking-wider">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full h-11 rounded-lg border border-[#E2E8F0] bg-white px-3.5 pr-10 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] transition-colors"
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
              <PasswordStrength password={form.password} />
            </div>

            {/* Confirm password */}
            <div>
              <label className="block text-[12px] font-medium text-[#475569] mb-1.5 uppercase tracking-wider">
                Confirm password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat your password"
                  className={`w-full h-11 rounded-lg border bg-white px-3.5 pr-10 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all focus:ring-2 ${
                    confirmPassword && form.password !== confirmPassword
                      ? "border-[#EF4444] focus:border-[#EF4444] focus:ring-[#EF4444]/15"
                      : confirmPassword && form.password === confirmPassword
                      ? "border-[#22C55E] focus:border-[#22C55E] focus:ring-[#22C55E]/15"
                      : "border-[#E2E8F0] focus:border-[#2563EB] focus:ring-[#2563EB]/15"
                  }`}
                />
                {confirmPassword && (
                  <span className="absolute right-3 top-1/2 -translate-y-1/2">
                    {form.password === confirmPassword ? (
                      <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                        <path d="M2 6l3 3 5-5" stroke="#22C55E" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    ) : (
                      <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                        <path d="M2 2l8 8M10 2l-8 8" stroke="#EF4444" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                    )}
                  </span>
                )}
              </div>
            </div>

            {/* Error */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2.5 px-3.5 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA]"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-[#EF4444] flex-shrink-0">
                    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                    <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                  </svg>
                  <p className="text-[13px] text-[#DC2626]">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={!form.name || !form.email || !form.password || !confirmPassword}
              className="h-11 w-full rounded-lg bg-[#2563EB] text-white text-[14px] font-medium flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Continue
              <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>

            <p className="text-center text-[13px] text-[#64748B]">
              Already have an account?{" "}
              <Link href="/login" className="text-[#2563EB] font-medium hover:text-[#1D4ED8] transition-colors">
                Sign in
              </Link>
            </p>
          </motion.form>
        ) : (
          <motion.form
            key="step2"
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.25 }}
            onSubmit={handleSubmit}
            className="flex flex-col gap-5"
            noValidate
          >
            {/* Role selector */}
            <div>
              <label className="block text-[12px] font-medium text-[#475569] mb-2 uppercase tracking-wider">
                Select your role
              </label>
              <div className="flex flex-col gap-2">
                {AVAILABLE_ROLES.map((role) => {
                  const rc = ROLE_CONFIG[role];
                  const isSelected = form.role === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => set("role", role)}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border-2 text-left transition-all duration-200 ${
                        isSelected
                          ? "border-[#2563EB] bg-[#EFF6FF]"
                          : "border-[#E2E8F0] bg-white hover:border-[#BFDBFE] hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-white text-[11px] font-bold flex-shrink-0 transition-colors"
                          style={{
                            background: isSelected ? rc.badgeColor : "#E2E8F0",
                            color: isSelected ? "white" : "#94A3B8",
                          }}
                        >
                          {rc.badge}
                        </div>
                        <div>
                          <p
                            className={`text-[13px] font-semibold leading-tight ${
                              isSelected ? "text-[#1E40AF]" : "text-[#0F172A]"
                            }`}
                          >
                            {rc.label}
                          </p>
                          <p className="text-[11px] text-[#64748B] mt-0.5 leading-tight">
                            {rc.description}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1 flex-shrink-0 ml-2">
                        <span
                          className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
                          style={{
                            color: rc.badgeColor,
                            background: rc.badgeColor + "18",
                          }}
                        >
                          {rc.priority}
                        </span>
                        <div
                          className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors ${
                            isSelected
                              ? "border-[#2563EB] bg-[#2563EB]"
                              : "border-[#CBD5E1]"
                          }`}
                        >
                          {isSelected && (
                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Employee ID */}
            <div>
              <label className="block text-[12px] font-medium text-[#475569] mb-1.5 uppercase tracking-wider">
                Employee ID
                <span className="text-[#94A3B8] normal-case font-normal ml-1">(optional)</span>
              </label>
              <input
                type="text"
                value={form.employeeId}
                onChange={(e) => set("employeeId", e.target.value)}
                placeholder="e.g. OPS-2841"
                className="w-full h-11 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] placeholder-[#CBD5E1] outline-none transition-all focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
              />
            </div>

            {/* Station */}
            <div>
              <label className="block text-[12px] font-medium text-[#475569] mb-1.5 uppercase tracking-wider">
                Assigned station
              </label>
              <select
                required
                value={form.station}
                onChange={(e) => set("station", e.target.value)}
                className="w-full h-11 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-[14px] text-[#0F172A] outline-none transition-all focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 cursor-pointer"
              >
                <option value="" disabled>
                  Select station
                </option>
                {STATIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Role access notice */}
            <AnimatePresence mode="wait">
              <motion.div
                key={form.role}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="flex items-start gap-2.5 px-3.5 py-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="flex-shrink-0 mt-0.5"
                  style={{ color: selectedRole.badgeColor }}
                >
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.8"/>
                  <path d="M12 16v-4M12 8h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                </svg>
                <p className="text-[12px] text-[#475569] leading-relaxed">
                  <span className="font-semibold text-[#0F172A]">
                    {selectedRole.label}
                  </span>{" "}
                  — {selectedRole.description}. Access will be verified by your
                  station administrator.
                </p>
              </motion.div>
            </AnimatePresence>

            {/* Error */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-center gap-2.5 px-3.5 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA]"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="text-[#EF4444] flex-shrink-0">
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
                className="h-11 flex-1 rounded-lg border border-[#E2E8F0] bg-white text-[14px] font-medium text-[#475569] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-colors"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading || !form.station}
                className="h-11 flex-[2] rounded-lg bg-[#2563EB] text-white text-[14px] font-medium flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" className="animate-spin">
                      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                    </svg>
                    Creating account...
                  </>
                ) : (
                  <>
                    Create account
                    <svg width="14" height="14" viewBox="0 0 12 12" fill="none">
                      <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </>
                )}
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
    </AuthLayout>
  );
}
