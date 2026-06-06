"use client";

import Image from "next/image";

export default function Footer() {
  return (
    <footer className="bg-[#0F172A] border-t border-[#1E293B] py-10">
      <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-center justify-between gap-6">
        {/* Logo + tagline */}
        <div className="flex items-center gap-3">
          <Image
            src="/RailSathi_logo.png"
            alt="RailSathi"
            width={32}
            height={32}
            className="rounded-lg opacity-90"
          />
          <div>
            <p className="text-[14px] font-semibold text-white">RailSathi</p>
            <p className="text-[11px] text-[#475569]">
              Building a safer, smarter and more resilient railway network.
            </p>
          </div>
        </div>

        {/* Copyright */}
        <p className="text-[12px] text-[#475569]">
          © 2025 RailSathi. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
