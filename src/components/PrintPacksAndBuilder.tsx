import React, { useState } from 'react';
import {
  Check,
  Info,
  Lock,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  Layers,
  FileText,
  Truck,
} from 'lucide-react';
import {
  REMOTE_DELIVERY_TOOLTIP,
  MAX_STAPLE_CONTENT_PAGES,
  PRINT_RATES,
  STAPLE_RATES,
  SEPARATOR_RATES,
  type BindingType,
  type PrintClubQuote,
  type PrintMode,
  type SeparatorOption,
  type StapleCount,
} from '../utils/pricing';
import { triggerEmojiBurst } from '../utils/emojiBurst';

export interface DeliveryFormState {
  customerName: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
}

interface PrintPacksAndBuilderProps {
  totalPages: number;
  onChangePages: (pages: number) => void;
  printMode: PrintMode;
  onChangePrintMode: (mode: PrintMode) => void;
  bindingType: BindingType;
  onChangeBindingType: (binding: BindingType) => void;
  stapleCount: StapleCount;
  onChangeStapleCount: (count: StapleCount) => void;
  separatorOption: SeparatorOption;
  onChangeSeparatorOption: (sep: SeparatorOption) => void;
  delivery: DeliveryFormState;
  onChangeDelivery: (patch: Partial<DeliveryFormState>) => void;
  quote: PrintClubQuote;
  isFirstOrderEligible: boolean;
  firstOrderReason?: string;
  activePdfLabel: string;
  hasAttachedPdf: boolean;
  onOpenMultiVolumeModal: () => void;
  onProceedToPay: () => void;
  isSubmittingPay: boolean;
  checkoutError: string | null;
}

export const PrintPacksAndBuilder: React.FC<PrintPacksAndBuilderProps> = ({
  totalPages,
  onChangePages,
  printMode,
  onChangePrintMode,
  bindingType,
  onChangeBindingType,
  stapleCount,
  onChangeStapleCount,
  separatorOption,
  onChangeSeparatorOption,
  delivery,
  onChangeDelivery,
  quote,
  isFirstOrderEligible,
  firstOrderReason,
  activePdfLabel,
  hasAttachedPdf,
  onOpenMultiVolumeModal,
  onProceedToPay,
  isSubmittingPay,
  checkoutError,
}) => {
  const [showRemoteTooltip, setShowRemoteTooltip] = useState(false);

  const packs = [
    {
      id: 'starter' as const,
      title: 'STARTER PACK',
      range: '5 – 100 Pages',
      sticker: '₹1.30/pg DUPLEX 🔥',
      presetPages: 60,
      specs: [
        '₹1.30/pg Double-Sided (70–75 GSM)',
        '₹21 Spiral + Clear Cover',
        '₹15 Crush-Proof Box Included',
        '₹20 Small-Order Setup Fee',
        '₹39 Pan-India Delivery',
      ],
      nudge: 'Cross 101 pages for ₹0 Setup Fee & 10% OFF!',
      popular: false,
    },
    {
      id: 'backlog' as const,
      title: 'BACKLOG PACK',
      range: '101 – 200 Pages',
      sticker: 'SPIRAL BOUND 📚',
      presetPages: 150,
      specs: [
        '₹1.30/pg Double-Sided (70–75 GSM)',
        '₹31 Spiral + Clear Cover',
        '₹15 Crush-Proof Box Included',
        '₹0 Setup Fee at 101+ pages (Waived!)',
        '10% OFF First Order (FIRST10) · ₹39 Delivery',
      ],
      nudge: null,
      popular: true,
    },
    {
      id: 'mega' as const,
      title: 'MEGA BUNDLE',
      range: '201 – 300 Pages',
      sticker: 'CRUSH-PROOF BOX 📦',
      presetPages: 250,
      specs: [
        '₹1.30/pg Double-Sided (70–75 GSM)',
        '₹41 Spiral + Clear Cover',
        '₹15 Crush-Proof Box Included',
        '₹0 Setup Fee at 101+ pages (Waived!)',
        '10%–15% OFF (FIRST10 / BULK15) · ₹39 Delivery',
      ],
      nudge: null,
      popular: false,
    },
  ];

  const canPay =
    !quote.isBelowMinimum && !quote.stapleExceedsLimit && !isSubmittingPay;

  const dynamicAllInRate =
    !quote.isBelowMinimum && quote.totalPages > 0
      ? (quote.finalPayable / quote.totalPages).toFixed(2)
      : '0.00';

  const localXeroxEstimate =
    !quote.isBelowMinimum && quote.totalPages > 0
      ? Math.round(quote.totalPages * 3 + 40)
      : 0;
  const savedVsXerox = Math.max(0, Math.round(localXeroxEstimate - quote.finalPayable));

  return (
    <section id="print-packs" className="scroll-mt-20 space-y-8">
      {/* Section Header + Crisp Static Stickers */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-num font-bold text-[#2563EB] dark:text-[#BEF264] mb-1.5">
            <span>STEP 03</span>
            <span aria-hidden="true">·</span>
            <span>TRANSPARENT PRINT PACKS</span>
            <span aria-hidden="true">·</span>
            <span>AUTO-MATCHED TO YOUR PAGE COUNT</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] dark:text-[#F8FAFC]">
            Pick a Pack or Drop Your Page Count.
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold">
            ₹3 → ₹1.30/pg 🔥
          </span>
          <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] border-[1.5px] border-[#111827] dark:border-[#475569] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold">
            SPIRAL BOUND 📚
          </span>
          <span className="inline-flex items-center px-3 py-1.5 rounded-lg bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] border-[1.5px] border-[#111827] dark:border-[#475569] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold">
            CRUSH-PROOF BOX 📦
          </span>
        </div>
      </div>

      {/* 3-Pack Bento Grid (No slide/chapter estimates — concrete savings highlights only) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {packs.map((pack) => {
          const isActive =
            quote.packTier === pack.id ||
            (pack.id === 'mega' && quote.packTier === 'multi_volume');
          return (
            <button
              key={pack.id}
              type="button"
              data-testid={`pack-card-${pack.id}`}
              aria-pressed={isActive}
              onClick={() => onChangePages(pack.presetPages)}
              className={`text-left rounded-2xl p-6 transition-transform cursor-pointer flex flex-col justify-between ${
                isActive
                  ? 'bg-white dark:bg-[#131A2A] border-2 border-[#2563EB] shadow-[4px_4px_0px_#2563EB]'
                  : pack.popular
                    ? 'bg-white dark:bg-[#131A2A] border-2 border-[#2563EB] shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#020617]'
                    : 'bg-white dark:bg-[#131A2A] tactile-card'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="font-mono-num text-xs font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
                    {pack.range}
                  </span>
                  {isActive ? (
                    <span className="px-2 py-0.5 rounded bg-[#2563EB] text-white font-mono-num text-[11px] font-extrabold">
                      SELECTED ✓
                    </span>
                  ) : pack.popular ? (
                    <span className="px-2 py-0.5 rounded bg-[#BEF264] text-[#111827] border border-[#111827] font-mono-num text-[11px] font-extrabold">
                      BEST VALUE
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#CBD5E1] border border-[#111827]/25 dark:border-[#334155] font-mono-num text-[10px] font-bold">
                      {pack.sticker}
                    </span>
                  )}
                </div>

                <h3 className="font-display text-xl font-extrabold text-[#111827] dark:text-[#F8FAFC] mb-4">
                  {pack.title}
                </h3>

                <ul className="space-y-2.5 text-sm font-medium text-[#1F2937] dark:text-[#E2E8F0]">
                  {pack.specs.map((line) => (
                    <li key={line} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264] mt-0.5 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {pack.nudge ? (
                <div className="mt-5 p-2.5 rounded-lg bg-[#BEF264] text-[#111827] border border-[#111827] text-xs font-bold leading-snug">
                  {pack.nudge}
                </div>
              ) : (
                <div className="mt-5 pt-3 border-t border-[#111827]/10 dark:border-[#334155] flex items-center justify-between text-xs font-mono-num font-bold text-[#2563EB] dark:text-[#BEF264]">
                  <span>Preview at {pack.presetPages} pages</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Main 2-Column Configurator + Checkout Card (Live Booklet Preview removed) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Print & Binding Controls */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-6 tactile-card space-y-6">
            {/* Active PDF + Exact Page Count */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="builder-page-count"
                  className="font-display text-base font-extrabold text-[#111827] dark:text-[#F8FAFC]"
                >
                  A4 Page Count (Double-Sided / Duplex)
                </label>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono-num font-semibold text-[#4B5563] dark:text-[#94A3B8]">
                  <FileText className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#BEF264]" />
                  {hasAttachedPdf ? activePdfLabel : 'Estimate mode (attach PDF above anytime)'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onChangePages(Math.max(0, totalPages - 10))}
                  aria-label="Decrease page count by 10"
                  className="tactile-btn px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-sm font-extrabold text-[#111827] dark:text-[#F8FAFC] cursor-pointer"
                >
                  −10
                </button>
                <input
                  id="builder-page-count"
                  type="number"
                  min={0}
                  max={5000}
                  value={totalPages}
                  onChange={(e) =>
                    onChangePages(Math.max(0, Math.min(5000, Number(e.target.value) || 0)))
                  }
                  className="w-28 px-3.5 py-2.5 rounded-xl border-[1.5px] border-[#111827] dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-lg font-extrabold text-center text-[#111827] dark:text-[#F8FAFC]"
                />
                <button
                  type="button"
                  onClick={() => onChangePages(Math.min(5000, totalPages + 10))}
                  aria-label="Increase page count by 10"
                  className="tactile-btn px-3.5 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-sm font-extrabold text-[#111827] dark:text-[#F8FAFC] cursor-pointer"
                >
                  +10
                </button>
                <span className="text-xs font-mono-num font-bold text-[#4B5563] dark:text-[#94A3B8] ml-1">
                  = {Math.ceil(totalPages / 2)} physical A4 sheets (front &amp; back)
                </span>
              </div>

              {/* Quick Page Test Presets */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-mono-num">
                <span className="text-[#6B7280] dark:text-[#94A3B8] font-semibold">Quick test:</span>
                {[4, 60, 101, 150, 250, 350, 450].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onChangePages(preset)}
                    className={`px-2.5 py-1 rounded-md border font-bold cursor-pointer transition-colors ${
                      totalPages === preset
                        ? 'bg-[#111827] text-[#BEF264] border-[#111827] dark:bg-[#BEF264] dark:text-[#111827]'
                        : 'bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#374151] dark:text-[#CBD5E1] border-[#111827]/20 dark:border-[#334155] hover:border-[#2563EB]'
                    }`}
                  >
                    {preset}p
                  </button>
                ))}
              </div>

              {quote.needsMultiVolumeSplit && (
                <div className="mt-3 p-3 rounded-xl bg-[#2563EB]/10 dark:bg-[#2563EB]/20 border border-[#2563EB] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#111827] dark:text-[#F8FAFC] flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264] shrink-0" />
                    Auto-split into <strong>{quote.volumes} Spiral Volumes</strong> (
                    {quote.volumeBreakdown.join('p + ')}p)
                  </span>
                  <button
                    type="button"
                    onClick={onOpenMultiVolumeModal}
                    className="font-bold text-[#2563EB] dark:text-[#BEF264] underline cursor-pointer"
                  >
                    Split / Trim Options
                  </button>
                </div>
              )}
            </div>

            {/* Printing Modes */}
            <div className="pt-5 border-t border-[#111827]/12 dark:border-[#334155]">
              <p className="font-display text-base font-extrabold text-[#111827] dark:text-[#F8FAFC] mb-3">
                Paper &amp; Printing Mode (A4 Double-Sided / Duplex)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['duplex_light', 'duplex_medium'] as PrintMode[]).map((modeKey) => {
                  const meta = PRINT_RATES[modeKey];
                  const selected = printMode === modeKey;
                  return (
                    <button
                      key={modeKey}
                      type="button"
                      onClick={() => onChangePrintMode(modeKey)}
                      className={`p-3.5 rounded-xl border-[1.5px] text-left cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#111827] text-white border-[#111827] dark:bg-[#2563EB] dark:border-[#60A5FA]'
                          : 'bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] border-[#111827]/25 dark:border-[#334155]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-bold text-sm">{meta.label}</span>
                        <span
                          className={`font-mono-num text-sm font-extrabold ${
                            selected ? 'text-[#BEF264]' : 'text-[#2563EB] dark:text-[#BEF264]'
                          }`}
                        >
                          ₹{meta.rate.toFixed(2)}/pg
                        </span>
                      </div>
                      <p
                        className={`text-xs mt-1 ${
                          selected ? 'text-slate-300' : 'text-[#4B5563] dark:text-[#94A3B8]'
                        }`}
                      >
                        {meta.gsm} Crisp Archival Paper
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Non-clickable Coming Soon labels */}
              <div className="mt-3 flex flex-wrap gap-2">
                <span
                  aria-disabled="true"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3F4F6] dark:bg-[#0B0F19] border border-dashed border-[#9CA3AF] dark:border-[#334155] text-xs font-semibold text-[#6B7280] dark:text-[#64748B] select-none"
                >
                  <Lock className="w-3 h-3" />
                  Single-Sided Printing — Coming Soon
                </span>
                <span
                  aria-disabled="true"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3F4F6] dark:bg-[#0B0F19] border border-dashed border-[#9CA3AF] dark:border-[#334155] text-xs font-semibold text-[#6B7280] dark:text-[#64748B] select-none"
                >
                  <Lock className="w-3 h-3" />
                  Color Printing — Coming Soon
                </span>
              </div>
            </div>

            {/* Binding Options */}
            <div className="pt-5 border-t border-[#111827]/12 dark:border-[#334155]">
              <p className="font-display text-base font-extrabold text-[#111827] dark:text-[#F8FAFC] mb-3">
                Binding Style
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => onChangeBindingType('spiral')}
                  className={`p-3.5 rounded-xl border-[1.5px] text-left cursor-pointer transition-colors ${
                    bindingType === 'spiral'
                      ? 'bg-[#111827] text-white border-[#111827] dark:bg-[#2563EB] dark:border-[#60A5FA]'
                      : 'bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] border-[#111827]/25 dark:border-[#334155]'
                  }`}
                >
                  <div className="font-display font-bold text-sm">Spring Spiral + Cover</div>
                  <div
                    className={`font-mono-num text-xs mt-1 ${
                      bindingType === 'spiral' ? 'text-[#BEF264]' : 'text-[#4B5563] dark:text-[#94A3B8]'
                    }`}
                  >
                    ₹21 / ₹31 / ₹41 slab
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeBindingType('staple')}
                  className={`p-3.5 rounded-xl border-[1.5px] text-left cursor-pointer transition-colors ${
                    bindingType === 'staple'
                      ? 'bg-[#111827] text-white border-[#111827] dark:bg-[#2563EB] dark:border-[#60A5FA]'
                      : 'bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] border-[#111827]/25 dark:border-[#334155]'
                  }`}
                >
                  <div className="font-display font-bold text-sm">Heavy-Duty Staple</div>
                  <div
                    className={`font-mono-num text-xs mt-1 ${
                      bindingType === 'staple' ? 'text-[#BEF264]' : 'text-[#4B5563] dark:text-[#94A3B8]'
                    }`}
                  >
                    ₹1.50 – ₹2.50 (max 198p)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeBindingType('loose')}
                  className={`p-3.5 rounded-xl border-[1.5px] text-left cursor-pointer transition-colors ${
                    bindingType === 'loose'
                      ? 'bg-[#111827] text-white border-[#111827] dark:bg-[#2563EB] dark:border-[#60A5FA]'
                      : 'bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] border-[#111827]/25 dark:border-[#334155]'
                  }`}
                >
                  <div className="font-display font-bold text-sm">Loose Sheets</div>
                  <div
                    className={`font-mono-num text-xs mt-1 ${
                      bindingType === 'loose' ? 'text-[#BEF264]' : 'text-[#4B5563] dark:text-[#94A3B8]'
                    }`}
                  >
                    ₹0 (Unbound stack)
                  </div>
                </button>
              </div>

              {/* Staple Sub-Controls */}
              {bindingType === 'staple' && (
                <div className="mt-4 p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] border border-[#111827]/20 dark:border-[#334155] space-y-3">
                  <div>
                    <p className="text-xs font-mono-num font-bold uppercase text-[#4B5563] dark:text-[#94A3B8] mb-2">
                      Number of Heavy-Duty Staples
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {([1, 2, 3] as StapleCount[]).map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() => onChangeStapleCount(cnt)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-mono-num font-bold cursor-pointer ${
                            stapleCount === cnt
                              ? 'bg-[#2563EB] text-white border-[#111827]'
                              : 'bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#CBD5E1] border-[#111827]/20 dark:border-[#334155]'
                          }`}
                        >
                          {cnt} Staple{cnt > 1 ? 's' : ''} (₹{STAPLE_RATES[cnt].toFixed(2)})
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-mono-num font-bold uppercase text-[#4B5563] dark:text-[#94A3B8] mb-2">
                      Optional Blank Separator Sheet (counts toward 200-page physical limit)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(['none', 'front', 'front_back'] as SeparatorOption[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => onChangeSeparatorOption(opt)}
                          className={`px-3 py-1.5 rounded-lg border text-xs font-mono-num font-bold cursor-pointer ${
                            separatorOption === opt
                              ? 'bg-[#2563EB] text-white border-[#111827]'
                              : 'bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#CBD5E1] border-[#111827]/20 dark:border-[#334155]'
                          }`}
                        >
                          {SEPARATOR_RATES[opt].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {quote.stapleExceedsLimit && (
                    <div
                      role="alert"
                      className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-600 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center justify-between gap-2"
                    >
                      <span>
                        Heavy-Duty Staple holds max {MAX_STAPLE_CONTENT_PAGES} content pages (200 physical limit). Switch to Spring Spiral for {totalPages} pages!
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeBindingType('spiral')}
                        className="px-2.5 py-1 rounded bg-[#111827] text-[#BEF264] font-bold shrink-0 cursor-pointer"
                      >
                        Switch to Spiral
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (5 cols): Final Payable Checkout Card */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-6 tactile-card space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                Instant Checkout Summary
              </h3>
              <span className="font-mono-num text-xs font-bold text-[#4B5563] dark:text-[#94A3B8]">
                {quote.totalPages}p · {quote.gsmLabel}
              </span>
            </div>

            {/* Live Next-Tier Unlock Upsell Banner (45–100 pages) */}
            {quote.showUpsellBanner && (
              <div
                data-testid="next-tier-upsell-banner"
                className="p-3.5 rounded-xl bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[2px_2px_0px_#111827] text-sm font-bold leading-snug"
              >
                <div className="flex items-start gap-2">
                  <Sparkles className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>
                    You&rsquo;re paying ₹{dynamicAllInRate}/page! Add{' '}
                    <span className="font-mono-num underline">{quote.pagesToUnlockNextTier}</span>{' '}
                    more pages to KILL the ₹20 Setup Fee AND unlock 10% OFF (
                    <span className="font-mono-num">FIRST10</span>) — dropping your all-in cost to
                    ~₹1.72/page!
                  </span>
                </div>
              </div>
            )}

            {/* Minimum Order Guardrail (< 5 pages) */}
            {quote.isBelowMinimum && quote.minimumGuardrailCopy && (
              <div
                data-testid="min-order-guardrail"
                role="alert"
                className="p-4 rounded-xl bg-amber-100 dark:bg-amber-950/50 border-[1.5px] border-[#111827] dark:border-amber-500 text-[#111827] dark:text-amber-100 text-sm font-bold flex items-start gap-2.5"
              >
                <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>{quote.minimumGuardrailCopy}</span>
              </div>
            )}

            {/* Exact Itemized Breakdown */}
            <div className="space-y-2.5 text-sm font-mono-num">
              <div className="flex justify-between text-[#374151] dark:text-[#CBD5E1]">
                <span>
                  Duplex Printing ({quote.totalPages}p × ₹{quote.perPagePrintRate.toFixed(2)})
                </span>
                <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                  ₹{quote.printingCost.toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between text-[#374151] dark:text-[#CBD5E1]">
                <span className="pr-2">{quote.bindingSpec}</span>
                <span className="font-bold text-[#111827] dark:text-[#F8FAFC] shrink-0">
                  ₹{quote.bindingCost.toFixed(2)}
                </span>
              </div>

              {quote.promoCode !== 'NONE' && quote.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-[#BEF264] font-bold">
                  <span>
                    Promo {quote.promoCode} ({Math.round(quote.discountRate * 100)}% OFF Print+Bind)
                  </span>
                  <span>−₹{quote.discountAmount.toFixed(2)}</span>
                </div>
              )}

              {quote.totalPages >= 101 && quote.promoCode === 'NONE' && !isFirstOrderEligible && (
                <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                  {firstOrderReason || 'FIRST10 already used · Cross ₹599 print+bind for BULK15 (15% OFF).'}
                </div>
              )}

              <div className="flex justify-between text-[#374151] dark:text-[#CBD5E1]">
                <span>Crush-Proof Corrugated Box</span>
                <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                  ₹{quote.boxFee.toFixed(2)}
                </span>
              </div>

              <div className="flex justify-between text-[#374151] dark:text-[#CBD5E1]">
                <span>Small-Order Setup &amp; Binding Fee</span>
                {quote.setupFee === 0 && !quote.isBelowMinimum ? (
                  <span className="font-bold text-emerald-700 dark:text-[#BEF264]">
                    ₹0.00 (Waived!)
                  </span>
                ) : (
                  <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                    ₹{quote.setupFee.toFixed(2)}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between text-[#374151] dark:text-[#CBD5E1] relative">
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#BEF264]" />
                  <span>
                    {quote.isRemoteZone ? 'Pan-India Delivery (Air/Hill Zone)' : 'Pan-India Delivery'}
                  </span>
                  {quote.isRemoteZone && (
                    <button
                      type="button"
                      aria-label="Remote PIN delivery fee details"
                      onClick={() => setShowRemoteTooltip((v) => !v)}
                      onMouseEnter={() => setShowRemoteTooltip(true)}
                      onMouseLeave={() => setShowRemoteTooltip(false)}
                      className="text-[#2563EB] dark:text-[#BEF264] cursor-pointer"
                    >
                      <Info className="w-4 h-4" />
                    </button>
                  )}
                </span>
                <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">
                  ₹{quote.deliveryFee.toFixed(2)}
                </span>

                {quote.isRemoteZone && showRemoteTooltip && (
                  <div
                    role="tooltip"
                    className="absolute left-0 bottom-full mb-2 z-30 w-72 p-2.5 rounded-lg bg-[#111827] text-white text-xs font-sans shadow-lg border border-[#334155]"
                  >
                    {REMOTE_DELIVERY_TOOLTIP}
                  </div>
                )}
              </div>

              {quote.isRemoteZone && quote.remoteSurcharge > 0 && (
                <p className="text-[11px] font-sans text-[#4B5563] dark:text-[#94A3B8] bg-[#FAF9F6] dark:bg-[#0B0F19] px-2.5 py-1.5 rounded border border-[#111827]/15 dark:border-[#334155]">
                  {REMOTE_DELIVERY_TOOLTIP}
                </p>
              )}
            </div>

            {/* FINAL PAYABLE TOTAL BOX + Prominent Dynamic All-In Rate vs ₹3.00/pg Local Xerox */}
            <div className="p-4 rounded-xl bg-[#111827] dark:bg-[#0B0F19] text-white border-[1.5px] border-[#111827] dark:border-[#334155] space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-sm font-bold text-slate-300">
                  FINAL PAYABLE TOTAL
                </span>
                <span
                  data-testid="final-payable-amount"
                  className="font-mono-num text-3xl font-extrabold text-white"
                >
                  ₹{quote.finalPayable.toFixed(2)}
                </span>
              </div>

              {!quote.isBelowMinimum && (
                <div
                  data-testid="xerox-comparison-badge"
                  className="rounded-lg bg-[#BEF264] text-[#111827] p-3 space-y-2 border border-[#111827]"
                >
                  <div className="grid grid-cols-2 gap-2 text-center font-mono-num">
                    <div className="rounded-md bg-[#111827] text-white px-2.5 py-2">
                      <div className="text-[10px] font-bold text-slate-300 uppercase">
                        myprint.lol 😂 All-In
                      </div>
                      <div
                        data-testid="dynamic-allin-rate"
                        className="text-lg font-extrabold text-[#BEF264]"
                      >
                        ₹{dynamicAllInRate}/pg
                      </div>
                    </div>
                    <div className="rounded-md bg-white/80 text-[#111827] px-2.5 py-2 border border-[#111827]/20">
                      <div className="text-[10px] font-bold text-red-700 uppercase">
                        Local Xerox Shop
                      </div>
                      <div className="text-lg font-extrabold text-red-700 line-through decoration-2">
                        ₹3.00/pg
                      </div>
                    </div>
                  </div>
                  <div className="text-xs font-extrabold leading-snug text-center">
                    {savedVsXerox > 0
                      ? `You save ₹${savedVsXerox}+ vs local Xerox (₹${localXeroxEstimate}) — Spiral, Box & Delivery included! 🔥`
                      : quote.xeroxComparisonCopy}
                  </div>
                </div>
              )}
            </div>

            {/* Shipping Details (16px Mobile-Safe Inputs) */}
            <div className="space-y-3 pt-2 border-t border-[#111827]/12 dark:border-[#334155]">
              <p className="font-display text-sm font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                Doorstep Delivery Details
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="ship-name"
                    className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    Full Name
                  </label>
                  <input
                    id="ship-name"
                    type="text"
                    required
                    maxLength={100}
                    placeholder="e.g. Aarav Sharma"
                    value={delivery.customerName}
                    onChange={(e) => onChangeDelivery({ customerName: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ship-phone"
                    className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    10-Digit Mobile / WhatsApp
                  </label>
                  <input
                    id="ship-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="9876543210"
                    value={delivery.phone}
                    onChange={(e) =>
                      onChangeDelivery({ phone: e.target.value.replace(/\D/g, '').slice(0, 10) })
                    }
                    className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="ship-address"
                  className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Hostel / Flat / Street Address
                </label>
                <input
                  id="ship-address"
                  type="text"
                  maxLength={300}
                  placeholder="Room 204, Hostel 5, Campus Road"
                  value={delivery.addressLine}
                  onChange={(e) => onChangeDelivery({ addressLine: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label
                    htmlFor="ship-city"
                    className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    City
                  </label>
                  <input
                    id="ship-city"
                    type="text"
                    maxLength={80}
                    placeholder="Bengaluru"
                    value={delivery.city}
                    onChange={(e) => onChangeDelivery({ city: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ship-state"
                    className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    State
                  </label>
                  <input
                    id="ship-state"
                    type="text"
                    maxLength={80}
                    placeholder="Karnataka"
                    value={delivery.state}
                    onChange={(e) => onChangeDelivery({ state: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="ship-pincode"
                    className="block text-xs font-bold text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    Pincode
                  </label>
                  <input
                    id="ship-pincode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="560001"
                    value={delivery.pincode}
                    onChange={(e) =>
                      onChangeDelivery({
                        pincode: e.target.value.replace(/\D/g, '').slice(0, 6),
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-lg border-[1.5px] border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19] font-mono-num text-base text-[#111827] dark:text-[#F8FAFC] focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>
            </div>

            {checkoutError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-600 text-red-700 dark:text-red-300 text-sm font-semibold"
              >
                {checkoutError}
              </div>
            )}

            {/* Primary CTA: Proceed to Pay */}
            <button
              type="button"
              disabled={!canPay}
              onClick={(e) => {
                triggerEmojiBurst(e, ['🚀', '🔥', '📚', '📦', '😂', '✨']);
                onProceedToPay();
              }}
              className="w-full tactile-btn py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isSubmittingPay
                ? 'Opening Razorpay Checkout...'
                : quote.isBelowMinimum
                  ? 'Add Min. 5 Pages to Ship'
                  : `Proceed to Pay ₹${quote.finalPayable.toFixed(2)} →`}
            </button>

            <p className="text-center text-xs text-[#6B7280] dark:text-[#94A3B8]">
              UPI · Cards · Netbanking via Razorpay. Guest checkout enabled — no login required.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
