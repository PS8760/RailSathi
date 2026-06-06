"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { motion } from "framer-motion";

const navLinks = [
  { label: "Mission", href: "#mission" },
  { label: "System", href: "#system" },
  { label: "Intelligence", href: "#intelligence" },
  { label: "Simulation", href: "#simulation" },
  { label: "Command Center", href: "#command-center" },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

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
        <div className="flex items-center gap-3">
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
        </div>

        {/* Nav Links */}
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

        {/* CTA */}
        <a
          href="#command-center"
          className="hidden md:inline-flex items-center gap-2 h-9 px-4 rounded-md bg-[#2563EB] text-white text-[13px] font-medium hover:bg-[#1D4ED8] transition-colors duration-200"
        >
          Sign in
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            className="opacity-80"
          >
            <path
              d="M2 6h8M7 3l3 3-3 3"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </a>
      </div>
    </motion.header>
  );
}
