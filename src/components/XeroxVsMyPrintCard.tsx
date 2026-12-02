import React from 'react';
import { ArrowRight, Check, X } from 'lucide-react';
import { triggerEmojiBurst } from '../utils/emojiBurst';

interface XeroxVsMyPrintCardProps {
  onOrderNow: () => void;
}

export const XeroxVsMyPrintCard: React.FC<XeroxVsMyPrintCardProps> = ({
  onOrderNow,
}) => {
  return (
    <div className="relative pt-3">
      {/* Crisp Static Gen-Z Stickers */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold">
          ₹3 → ₹1.30/pg 🔥
        </span>
        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] border-[1.5px] border-[#111827] dark:border-[#475569] shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#020617] font-mono-num text-xs font-extrabold">
          SPIRAL BOUND 📚
        </span>
        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] border-[1.5px] border-[#111827] dark:border-[#475569] shadow-[2px_2px_0px_#111827] dark:shadow-[2px_2px_0px_#020617] font-mono-num text-xs font-extrabold">
          CRUSH-PROOF BOX 📦
        </span>
      </div>

      {/* Main High-Contrast Comparison Card */}
      <div
        data-testid="xerox-vs-myprint-card"
        className="rounded-2xl bg-white dark:bg-[#131A2A] tactile-card overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-[#111827] text-white flex items-center justify-between gap-2">
          <span className="font-mono-num text-xs font-extrabold tracking-wider text-[#BEF264] uppercase">
            REALITY CHECK · 150-PAGE STUDY NOTES
          </span>
          <span className="font-mono-num text-xs font-bold text-slate-300">
            SAVE ~50%
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x-[1.5px] divide-[#111827] dark:divide-[#334155]">
          {/* Left: Local Xerox Uncle */}
          <div className="p-5 bg-[#FEF2F2] dark:bg-[#1F1215] flex flex-col justify-between gap-4">
            <div>
              <div className="inline-flex items-center px-2 py-0.5 rounded bg-red-600 text-white font-mono-num text-[11px] font-extrabold mb-2">
                OLD WAY 😩
              </div>
              <h2 className="font-display text-lg font-extrabold text-[#111827] dark:text-[#F8FAFC] leading-snug">
                Local Xerox Uncle
              </h2>
              <p className="font-mono-num text-xs font-bold text-red-700 dark:text-red-300 mt-1">
                ₹3.00/pg + ₹40 Spiral + Travel 😩
              </p>

              <ul className="mt-4 space-y-2 text-xs sm:text-sm font-medium text-[#374151] dark:text-[#CBD5E1]">
                <li className="flex items-start gap-2">
                  <X className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>₹450 for 150 pages + ₹40 spiral</span>
                </li>
                <li className="flex items-start gap-2">
                  <X className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>Wait in queue &amp; send PDFs over WhatsApp</span>
                </li>
                <li className="flex items-start gap-2">
                  <X className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <span>Flimsy plastic bag — bent corners</span>
                </li>
              </ul>
            </div>

            {/* Ultra-Visible ₹490+ with bold diagonal cut slash & side-by-side price cut callout */}
            <div className="pt-3.5 border-t-[1.5px] border-red-900/20 dark:border-red-500/25">
              <div className="text-[11px] font-mono-num font-extrabold text-red-800 dark:text-red-300 uppercase tracking-wide mb-1.5">
                Typical 150p Bill
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="relative inline-flex items-center px-2.5 py-1 rounded-lg bg-white dark:bg-[#111827] border-2 border-red-600 font-mono-num text-3xl sm:text-[32px] font-black text-[#111827] dark:text-white leading-none shadow-[2px_2px_0px_#DC2626]">
                  ₹490+
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-x-1 top-1/2 h-[3.5px] -translate-y-1/2 -rotate-12 bg-red-600 rounded-full"
                  />
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-red-600 text-white font-mono-num text-xs font-extrabold tracking-wide shadow-[2px_2px_0px_#111827]">
                  CUT −₹232+ ✂️
                </span>
              </div>
            </div>
          </div>

          {/* Right: myprint.lol */}
          <div className="p-5 bg-[#FAF9F6] dark:bg-[#0B0F19] flex flex-col justify-between gap-4">
            <div>
              <div className="inline-flex items-center px-2 py-0.5 rounded bg-[#BEF264] text-[#111827] border border-[#111827] font-mono-num text-[11px] font-extrabold mb-2">
                SMART WAY 🚀
              </div>
              <h2 className="font-display text-lg font-extrabold text-[#111827] dark:text-[#F8FAFC] leading-snug">
                myprint.lol
              </h2>
              <p className="font-mono-num text-xs font-bold text-[#2563EB] dark:text-[#BEF264] mt-1">
                From ₹1.30/pg + Spiral + Box + Delivery 🚀
              </p>

              <ul className="mt-4 space-y-2 text-xs sm:text-sm font-semibold text-[#111827] dark:text-[#E2E8F0]">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264] shrink-0 mt-0.5" />
                  <span>₹1.30/pg crisp 70–75 GSM duplex</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264] shrink-0 mt-0.5" />
                  <span>Spring spiral + frosted cover + ₹15 box</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264] shrink-0 mt-0.5" />
                  <span>₹0 setup fee &amp; 10% OFF at 101+ pages</span>
                </li>
              </ul>
            </div>

            <div className="pt-3.5 border-t-[1.5px] border-[#111827]/15 dark:border-[#334155]">
              <div className="text-[11px] font-mono-num font-extrabold text-[#2563EB] dark:text-[#BEF264] uppercase tracking-wide mb-1.5">
                150p All-In Delivered
              </div>
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-mono-num text-3xl sm:text-[32px] font-black text-[#111827] dark:text-[#F8FAFC] leading-none">
                  ₹257.40
                </span>
                <span className="px-2 py-0.5 rounded bg-[#BEF264] text-[#111827] border border-[#111827] font-mono-num text-xs font-extrabold">
                  ₹1.72/pg ALL-IN!
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Direct Order CTA */}
        <div className="p-4 bg-white dark:bg-[#131A2A] border-t-[1.5px] border-[#111827] dark:border-[#334155]">
          <button
            type="button"
            onClick={(e) => {
              triggerEmojiBurst(e, ['🚀', '📚', '🔥', '📦', '⚡']);
              onOrderNow();
            }}
            className="w-full tactile-btn py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            Order Prints Now →
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
