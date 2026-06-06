"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";

const navLinks = [
  { label: "Mission", href: "#mission" },
  { label: "System", href: "#system" },
  { label: "Intelligence", href: "#intelligence" },
  { label: "Simulation", href: "#simulation" },
  { label: "Command Center", href: "#command-center" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const { user, isAuthenticated, logout, roleConfig } = useAuth();
  const router = useRouter();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  return (
    <motion.header
      initial={{ y: -10, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled
          ? "bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] shadow-sm"
          : "bg-transparent"
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3">
          <Image
            src="/RailSathi_logo.png"
            alt="RailSathi Logo"
            width={36}
            height={36}
            className="rounded-lg"
            priority
          />
          <div className="flex flex-col leading-none">
            <span className="text-[15px] font-semibold tracking-tight text-[#0F172A]">
              RailSathi
            </span>
            <span className="text-[10px] text-[#64748B] tracking-wide uppercase font-medium">
              Intelligent Railway Operations
            </span>
          </div>
        </Link>

        {/* Nav Links — hidden when authenticated */}
        {!isAuthenticated && (
          <nav className="hidden md:flex items-center gap-8">
            {navLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="text-[13px] font-medium text-[#475569] hover:text-[#2563EB] transition-colors duration-200"
              >
                {link.label}
              </a>
            ))}
          </nav>
        )}

        {/* Right side CTA */}
        <div className="flex items-center gap-3">
          {isAuthenticated && user && roleConfig ? (
            <>
              {/* User chip */}
              <Link
                href="/dashboard"
                className="hidden md:flex items-center gap-2.5 h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#BFDBFE] hover:bg-[#EFF6FF] transition-all"
              >
                <div
                  className="w-6 h-6 rounded-md flex items-center justify-center text-white text-[10px] font-bold flex-shrink-0"
                  style={{ background: roleConfig.badgeColor }}
                >
                  {user.avatar}
                </div>
                <span className="text-[12px] font-medium text-[#0F172A]">
                  {user.name.split(" ")[0]}
                </span>
                <span
                  className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
                  style={{
                    color: roleConfig.badgeColor,
                    background: roleConfig.badgeColor + "20",
                  }}
                >
                  {roleConfig.badge}
                </span>
              </Link>
              {/* Logout */}
              <button
                onClick={handleLogout}
                className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-[#E2E8F0] text-[12px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] hover:border-[#FECACA] transition-all"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden md:inline-flex items-center h-9 px-4 rounded-md border border-[#E2E8F0] text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-all"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="hidden md:inline-flex items-center gap-2 h-9 px-4 rounded-md bg-[#2563EB] text-white text-[13px] font-medium hover:bg-[#1D4ED8] transition-colors duration-200"
              >
                Request Access
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M2 6h8M7 3l3 3-3 3"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
            </>
          )}
        </div>
      </div>
    </motion.header>
  );
}
