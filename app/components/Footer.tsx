"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";

const links = [
  { label: "Mission",       href: "#mission"        },
  { label: "Intelligence",  href: "#intelligence"   },
  { label: "Simulation",    href: "#simulation"     },
  { label: "Command Center",href: "#command-center" },
  { label: "Sign In",       href: "/login"          },
  { label: "Request Access",href: "/signup"         },
];

const status = [
  { label: "API",           ok: true  },
  { label: "Agent Network", ok: true  },
  { label: "Data Pipeline", ok: true  },
];

export default function Footer() {
  return (
    <footer className="bg-[#0F172A] dark:bg-[#050B15] border-t border-border">
      {/* ── Main footer ── */}
      <div className="max-w-7xl mx-auto px-5 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">

          {/* Brand */}
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 mb-4">
              <Image src="/RailSathi_logo.png" alt="RailSathi" width={32} height={32} className="rounded-lg opacity-90" />
              <div>
                <p className="text-[14px] font-semibold text-white leading-tight">RailSathi</p>
                <p className="text-[10px] text-muted leading-tight">Intelligent Railway Operations</p>
              </div>
            </Link>
            <p className="text-[13px] text-muted leading-relaxed max-w-xs">
              Building a safer, smarter and more resilient railway network through
              autonomous incident intelligence.
            </p>

            {/* System status */}
            <div className="mt-5 flex flex-col gap-1.5">
              {status.map(s => (
                <div key={s.label} className="flex items-center gap-2">
                  <span className={`w-1.5 h-1.5 rounded-full ${s.ok ? "bg-green" : "bg-red animate-pulse"}`} />
                  <span className="text-[11px] text-muted">{s.label}</span>
                  <span className="text-[10px] font-medium" style={{ color: s.ok ? "#22C55E" : "#EF4444" }}>
                    {s.ok ? "Operational" : "Degraded"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Links */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#334155] dark:text-[#475569] mb-4">Platform</p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5">
              {links.map(l => (
                <Link
                  key={l.label}
                  href={l.href}
                  className="text-[13px] text-muted hover:text-white transition-colors duration-200"
                >
                  {l.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Demo credentials callout */}
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[#334155] dark:text-[#475569] mb-4">Demo Access</p>
            <div className="rounded-xl border border-border bg-border/40 p-4 space-y-2.5">
              {[
                { role: "Operations Officer", cred: "ops@railsathi.in",     badge: "#2563EB" },
                { role: "Admin",              cred: "admin@railsathi.in",   badge: "#7C3AED" },
                { role: "Station Manager",    cred: "station@railsathi.in", badge: "#F59E0B" },
              ].map(u => (
                <div key={u.role} className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded flex-shrink-0 flex items-center justify-center" style={{ background: u.badge + "30" }}>
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: u.badge }} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-subtle leading-none">{u.role}</p>
                    <p className="text-[10px] text-muted font-mono truncate">{u.cred}</p>
                  </div>
                </div>
              ))}
              <Link
                href="/login"
                className="flex items-center justify-center h-7 w-full mt-1 rounded-lg bg-primary/10 border border-primary/20 text-[11px] font-medium text-blue-400 hover:bg-primary/20 transition-colors"
              >
                Try Demo →
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* ── Bottom bar ── */}
      <div className="border-t border-border">
        <div className="max-w-7xl mx-auto px-5 sm:px-6 h-12 flex items-center justify-between gap-4">
          <p className="text-[11px] text-[#334155] dark:text-[#475569]">© 2026 RailSathi. All rights reserved.</p>
          <motion.div
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
            className="flex items-center gap-1.5"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-green" />
            <span className="text-[10px] text-[#334155] dark:text-[#475569] font-mono">v2.1 · All systems nominal</span>
          </motion.div>
        </div>
      </div>
    </footer>
  );
}
