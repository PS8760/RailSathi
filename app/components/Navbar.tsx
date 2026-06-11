"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "../context/AuthContext";

const navLinks = [
  { label: "Mission",        href: "#mission"        },
  { label: "System",         href: "#system"         },
  { label: "Intelligence",   href: "#intelligence"   },
  { label: "Simulation",     href: "#simulation"     },
  { label: "Command Center", href: "#command-center" },
];

export default function Navbar() {
  const [scrolled,    setScrolled]    = useState(false);
  const [menuOpen,    setMenuOpen]    = useState(false);
  const [activeLink,  setActiveLink]  = useState("");
  const { user, isAuthenticated, logout, roleConfig } = useAuth();
  const router   = useRouter();
  const pathname = usePathname();
  const menuRef  = useRef<HTMLDivElement>(null);
  const isHome   = pathname === "/";

  const resolvedNavLinks = useMemo(
    () => navLinks.map((link) => ({
      ...link,
      href: isHome ? link.href : `/${link.href}`,
    })),
    [isHome]
  );

  /* ── Scroll watcher ── */
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /* ── Section observer ── */
  useEffect(() => {
    if (pathname !== "/") return;
    const ids = navLinks.map(l => l.href.replace("#", ""));
    const observers: IntersectionObserver[] = ids.map(id => {
      const el = document.getElementById(id);
      if (!el) return null as unknown as IntersectionObserver;
      const obs = new IntersectionObserver(
        ([entry]) => { if (entry.isIntersecting) setActiveLink(`#${id}`); },
        { rootMargin: "-40% 0px -55% 0px" }
      );
      obs.observe(el);
      return obs;
    });
    return () => observers.forEach(o => o?.disconnect());
  }, [pathname]);

  /* ── Close menu on outside click / tap ── */
  useEffect(() => {
    const handler = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener("mousedown", handler);
      document.addEventListener("touchstart", handler, { passive: true });
    }
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [menuOpen]);

  /* ── Lock body scroll when menu open ── */
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    router.push("/");
  };

  return (
    <>
      <motion.header
        initial={{ y: -18, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className={`relative fixed top-0 left-0 right-0 z-50 transition-all duration-300 safe-top ${
          scrolled || menuOpen
            ? "bg-white/96 backdrop-blur-xl border-b border-[#E2E8F0] shadow-[0_18px_90px_rgba(15,23,42,0.12)]"
            : "bg-transparent"
        }`}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center overflow-hidden">
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="w-[320px] h-[120px] rounded-full bg-gradient-to-r from-sky-400/15 via-indigo-200/10 to-cyan-400/15 blur-3xl"
          />
        </div>

        <div className="relative max-w-7xl mx-auto px-5 sm:px-6 h-16 flex items-center justify-between">

          {/* ── Logo ── */}
          <Link href="/" className="flex items-center gap-2.5 flex-shrink-0 group">
            <motion.div whileHover={{ scale: 1.05 }} transition={{ type: "spring", stiffness: 400, damping: 20 }}>
              <Image src="/RailSathi_logo.png" alt="RailSathi" width={34} height={34} className="rounded-lg" priority />
            </motion.div>
            <div className="flex flex-col leading-none">
              <span className="text-[14px] font-semibold tracking-tight text-[#0F172A]">RailSathi</span>
              <span className="text-[9px] text-[#94A3B8] tracking-widest uppercase font-medium hidden sm:block">
                Intelligent Railway Operations
              </span>
            </div>
          </Link>

          {/* ── Desktop nav (landing only, unauthenticated) ── */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {resolvedNavLinks.map((link) => {
              const isActive = activeLink === link.href;
              return (
                <motion.a
                  key={link.label}
                  href={link.href}
                  whileHover={{ y: -2, scale: 1.02 }}
                  transition={{ type: "spring", stiffness: 380, damping: 26 }}
                  className={`relative px-3 py-2 text-[13px] font-medium rounded-full transition-all duration-200 ${
                    isActive ? "text-[#2563EB] bg-[#EFF6FF] shadow-sm" : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
                  }`}
                >
                  {link.label}
                  {isActive && (
                    <motion.span
                      layoutId="nav-underline"
                      className="absolute bottom-0 left-3 right-3 h-px rounded-full bg-gradient-to-r from-sky-400 to-indigo-500"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}
                </motion.a>
              );
            })}
          </nav>

          {/* ── Right actions ── */}
          <div className="flex items-center gap-2">
            {isAuthenticated && user && roleConfig ? (
              <>
                <Link
                  href="/safety"
                  className="hidden md:flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[12px] font-medium text-[#475569] hover:border-[#2563EB]/30 hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-all duration-200"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  Safety
                </Link>
                <Link
                  href="/crowd"
                  className="hidden md:flex items-center gap-1.5 h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white text-[12px] font-medium text-[#475569] hover:border-[#8B5CF6]/30 hover:bg-[#F5F3FF] hover:text-[#8B5CF6] transition-all duration-200"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                  Crowd
                </Link>
                <Link
                  href="/dashboard"
                  className="hidden md:flex items-center gap-2 h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#BFDBFE] hover:bg-[#EFF6FF] transition-all duration-200 group"
                >
                  <div
                    className="w-5 h-5 rounded flex items-center justify-center text-white text-[9px] font-bold flex-shrink-0"
                    style={{ background: roleConfig.badgeColor }}
                  >
                    {user.avatar}
                  </div>
                  <span className="text-[12px] font-medium text-[#0F172A]">{user.name.split(" ")[0]}</span>
                  <span
                    className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
                    style={{ color: roleConfig.badgeColor, background: roleConfig.badgeColor + "18" }}
                  >
                    {roleConfig.badge}
                  </span>
                </Link>
                <button
                  onClick={handleLogout}
                  className="hidden md:inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[#E2E8F0] text-[12px] font-medium text-[#475569] hover:bg-[#FEF2F2] hover:text-[#EF4444] hover:border-[#FECACA] transition-all duration-200"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden md:inline-flex items-center h-8 px-4 rounded-md border border-[#E2E8F0] text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] hover:border-[#CBD5E1] transition-all duration-200"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="hidden md:inline-flex items-center gap-1.5 h-8 px-4 rounded-md bg-[#2563EB] text-white text-[13px] font-medium hover:bg-[#1D4ED8] active:bg-[#1E40AF] transition-colors duration-200"
                >
                  Request Access
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                    <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </Link>
              </>
            )}

            {/* ── Mobile hamburger ── */}
            <button
              onClick={() => setMenuOpen(v => !v)}
              className="md:hidden w-9 h-9 rounded-lg flex flex-col items-center justify-center gap-[5px] hover:bg-[#F1F5F9] transition-colors"
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
            >
              <motion.span
                animate={menuOpen ? { rotate: 45, y: 7 } : { rotate: 0, y: 0 }}
                transition={{ duration: 0.25 }}
                className="block w-5 h-px bg-[#0F172A] rounded-full origin-center"
              />
              <motion.span
                animate={menuOpen ? { opacity: 0, scaleX: 0 } : { opacity: 1, scaleX: 1 }}
                transition={{ duration: 0.2 }}
                className="block w-5 h-px bg-[#0F172A] rounded-full"
              />
              <motion.span
                animate={menuOpen ? { rotate: -45, y: -7 } : { rotate: 0, y: 0 }}
                transition={{ duration: 0.25 }}
                className="block w-5 h-px bg-[#0F172A] rounded-full origin-center"
              />
            </button>
          </div>
        </div>
      </motion.header>

      {/* ── Mobile drawer ── */}
      <AnimatePresence>
        {menuOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              key="backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm md:hidden"
              onClick={() => setMenuOpen(false)}
              onTouchStart={() => setMenuOpen(false)}
            />

            {/* Drawer */}
            <motion.div
              key="drawer"
              ref={menuRef}
              initial={{ opacity: 0, y: -16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="fixed top-16 left-4 right-4 z-50 md:hidden rounded-2xl bg-white border border-[#E2E8F0] shadow-xl overflow-hidden"
            >
              {/* Nav links */}
              <div className="p-3 border-b border-[#F1F5F9]">
                {resolvedNavLinks.map((link, i) => (
                  <motion.a
                    key={link.label}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04, duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-[14px] font-medium transition-all ${
                      activeLink === link.href
                        ? "text-[#2563EB] bg-[#EFF6FF] shadow-sm"
                        : "text-[#475569] hover:bg-[#F8FAFC]"
                    }`}
                  >
                      {link.label}
                      {activeLink === link.href && (
                        <span className="ml-auto w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                      )}
                    </motion.a>
                  ))}
                </div>

              {/* Auth */}
              <div className="p-3">
                {isAuthenticated && user && roleConfig ? (
                  <div className="flex flex-col gap-2">
                    <Link
                      href="/safety"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-3 px-3 py-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#2563EB]/30 transition-colors"
                    >
                      <div className="w-8 h-8 rounded-lg bg-[#2563EB]/10 flex items-center justify-center">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2563EB" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-[#0F172A]">Safety Agent</p>
                        <p className="text-[11px] text-[#64748B]">Incident Assessment</p>
                      </div>
                      <svg width="14" height="14" viewBox="0 0 12 12" fill="none" className="ml-auto text-[#94A3B8]">
                        <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </Link>
                    <Link
                      href="/crowd"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-3 px-3 py-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#8B5CF6]/30 transition-colors"
                    >
                      <div className="w-8 h-8 rounded-lg bg-[#8B5CF6]/10 flex items-center justify-center">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8B5CF6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                          <circle cx="9" cy="7" r="4" />
                          <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-[#0F172A]">Crowd Agent</p>
                        <p className="text-[11px] text-[#64748B]">Congestion Monitoring</p>
                      </div>
                      <svg width="14" height="14" viewBox="0 0 12 12" fill="none" className="ml-auto text-[#94A3B8]">
                        <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </Link>
                    <Link
                      href="/dashboard"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-3 px-3 py-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
                    >
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-[11px] font-bold"
                        style={{ background: roleConfig.badgeColor }}
                      >
                        {user.avatar}
                      </div>
                      <div>
                        <p className="text-[13px] font-semibold text-[#0F172A]">{user.name}</p>
                        <p className="text-[11px] text-[#64748B]">{roleConfig.label}</p>
                      </div>
                      <svg width="14" height="14" viewBox="0 0 12 12" fill="none" className="ml-auto text-[#94A3B8]">
                        <path d="M2 6h8M7 3l3 3-3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="flex items-center justify-center gap-2 h-10 rounded-xl border border-[#FECACA] text-[13px] font-medium text-[#EF4444] hover:bg-[#FEF2F2] transition-colors"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                      Sign out
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Link
                      href="/login"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center justify-center h-10 rounded-xl border border-[#E2E8F0] text-[13px] font-medium text-[#475569] hover:bg-[#F8FAFC] transition-colors"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/signup"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center justify-center h-10 rounded-xl bg-[#2563EB] text-white text-[13px] font-medium hover:bg-[#1D4ED8] transition-colors"
                    >
                      Request Access
                    </Link>
                  </div>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
