import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Info,
  Lock,
  Sparkles,
  AlertTriangle,
  Layers,
  FileText,
  Truck,
  Upload,
  FolderUp,
  FileCheck2,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ShoppingCart,
  ArrowRight,
} from 'lucide-react';
import {
  REMOTE_DELIVERY_TOOLTIP,
  MAX_STAPLE_CONTENT_PAGES,
  PRINT_RATES,
  STAPLE_RATES,
  SEPARATOR_RATES,
  XEROX_COMPARISON_MAX_PER_PAGE,
  type BindingType,
  type PrintClubQuote,
  type PrintMode,
  type SeparatorOption,
  type StapleCount,
} from '../utils/pricing';
import { countPdfPagesFast } from '../utils/pdfEngine';
import type { UploadedPdfItem } from '../types/order';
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
  quote: PrintClubQuote;
  isFirstOrderEligible: boolean;
  firstOrderReason?: string;
  activePdfLabel: string;
  hasAttachedPdf: boolean;
  uploadedItems: UploadedPdfItem[];
  onUploadStep3Files: (items: UploadedPdfItem[]) => void;
  onRemoveStep3File: (id: string) => void;
  onClearStep3Files: () => void;
  onOpenMultiVolumeModal: () => void;
  cartCount: number;
  onAddToCart: () => boolean;
  onOpenCart: () => void;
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
  quote,
  isFirstOrderEligible,
  firstOrderReason,
  activePdfLabel,
  hasAttachedPdf,
  uploadedItems,
  onUploadStep3Files,
  onRemoveStep3File,
  onClearStep3Files,
  onOpenMultiVolumeModal,
  cartCount,
  onAddToCart,
  onOpenCart,
}) => {
  const [showRemoteTooltip, setShowRemoteTooltip] = useState(false);
  const [step3Analyzing, setStep3Analyzing] = useState(false);
  const [step3UploadError, setStep3UploadError] = useState<string | null>(null);
  const [step3DragActive, setStep3DragActive] = useState(false);
  const [autoRedirectBanner, setAutoRedirectBanner] = useState<string | null>(null);
  const [addedToCartNotice, setAddedToCartNotice] = useState<string | null>(null);

  const filesInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  // Set non-standard folder selection attributes via DOM ref to avoid React console errors
  useEffect(() => {
    const el = folderInputRef.current;
    if (el) {
      el.setAttribute('webkitdirectory', '');
      el.setAttribute('directory', '');
    }
  }, []);

  const scrollToMatchedPack = (pages: number) => {
    if (pages < 5) return;
    const targetPackId =
      pages <= 100
        ? 'pack-card-starter'
        : pages <= 200
          ? 'pack-card-backlog'
          : 'pack-card-mega';
    setTimeout(() => {
      document.getElementById(targetPackId)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 90);
  };

  const handleStep3IncomingFiles = async (fileList: FileList | File[]) => {
    const allFiles = Array.from(fileList);
    const pdfs = allFiles.filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (!pdfs.length) {
      setStep3UploadError('Please upload PDF files (.pdf) or a folder containing PDFs to print.');
      return;
    }

    setStep3Analyzing(true);
    setStep3UploadError(null);
    const newlyCounted: UploadedPdfItem[] = [];

    try {
      for (const file of pdfs) {
        const pageCount = await countPdfPagesFast(file);
        newlyCounted.push({
          id: `step3-${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          pageCount,
          included: true,
          file,
          sizeBytes: file.size,
        });
      }

      const combined = [...uploadedItems, ...newlyCounted];
      const nextTotalPages = combined
        .filter((item) => item.included)
        .reduce((sum, item) => sum + item.pageCount, 0);

      onUploadStep3Files(combined);

      const matchedLabel =
        nextTotalPages < 5
          ? 'Need at least 5 pages to ship'
          : nextTotalPages <= 100
            ? 'STARTER PACK (5–100 Pages)'
            : nextTotalPages <= 200
              ? 'BACKLOG PACK (101–200 Pages)'
              : 'MEGA BUNDLE (201+ Pages)';

      setAutoRedirectBanner(
        `Analyzed ${combined.length} PDF${combined.length === 1 ? '' : 's'} (${nextTotalPages} A4 pages) → Auto-matched to ${matchedLabel}!`
      );
      scrollToMatchedPack(nextTotalPages);
    } catch {
      setStep3UploadError('Could not read one of the uploaded PDFs. Check if it is password-protected.');
    } finally {
      setStep3Analyzing(false);
    }
  };

  const packs = [
    {
      id: 'starter' as const,
      title: 'STARTER PACK',
      range: '5 – 100 Pages',
      sticker: '₹1.30/pg DUPLEX 🔥',
      autoRule: 'Auto-assigned when your files total 5–100 pages',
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
      autoRule: 'Auto-assigned when your files total 101–200 pages',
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
      range: '201 – 300+ Pages',
      sticker: 'CRUSH-PROOF BOX 📦',
      autoRule: 'Auto-assigned when your files total 201+ pages',
      specs: [
        '₹1.30/pg Double-Sided (70–75 GSM)',
        '₹41 Spiral + Clear Cover (auto-splits >300p)',
        '₹15 Crush-Proof Box Included',
        '₹0 Setup Fee at 101+ pages (Waived!)',
        '10%–15% OFF (FIRST10 / BULK15) · ₹39 Delivery',
      ],
      nudge: null,
      popular: false,
    },
  ];

  const canAddToCart = hasAttachedPdf && !quote.isBelowMinimum && !quote.stapleExceedsLimit;

  const dynamicAllInRate =
    !quote.isBelowMinimum && quote.totalPages > 0
      ? (quote.finalPayable / quote.totalPages).toFixed(2)
      : '0.00';

  const showXeroxComparison =
    !quote.isBelowMinimum &&
    quote.effectivePerPage > 0 &&
    quote.effectivePerPage < XEROX_COMPARISON_MAX_PER_PAGE;

  const localXeroxEstimate =
    !quote.isBelowMinimum && quote.totalPages > 0
      ? Math.round(quote.totalPages * 3 + 40)
      : 0;
  const savedVsXerox = Math.max(0, Math.round(localXeroxEstimate - quote.finalPayable));

  return (
    <section id="print-packs" className="scroll-mt-20 space-y-8">
      {/* Section Header + Beside-Headline Upload Files / Folder Dropzone */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
        <div className="lg:col-span-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-num font-bold text-[#2563EB] dark:text-[#BEF264]">
            <span>STEP 03</span>
            <span aria-hidden="true">·</span>
            <span>AUTO-MATCHED PRINT PACKS</span>
          </div>
          <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] dark:text-[#F8FAFC]">
            Upload Your Files. We Auto-Route Your Pack.
          </h2>
          <p className="text-sm sm:text-base text-[#4B5563] dark:text-[#94A3B8]">
            No guessing packs manually—upload your PDFs or folder and we automatically analyze your page count and route you to the exact pack with all unlocked benefits.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center px-3 py-1 rounded-lg bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold">
              ₹3 → ₹1.30/pg 🔥
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-lg bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] border-[1.5px] border-[#111827] dark:border-[#475569] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold">
              SPIRAL BOUND 📚
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-lg bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] border-[1.5px] border-[#111827] dark:border-[#475569] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold">
              CRUSH-PROOF BOX 📦
            </span>
          </div>
        </div>

        {/* Beside Headline: Upload Your Files / Folder Box */}
        <div className="lg:col-span-6">
          <div
            data-testid="step3-upload-box"
            onDragOver={(e) => {
              e.preventDefault();
              setStep3DragActive(true);
            }}
            onDragLeave={() => setStep3DragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setStep3DragActive(false);
              if (e.dataTransfer.files?.length) {
                void handleStep3IncomingFiles(e.dataTransfer.files);
              }
            }}
            className={`rounded-2xl p-5 border-2 border-dashed transition-colors ${
              step3DragActive
                ? 'border-[#2563EB] bg-[#2563EB]/10 dark:bg-[#2563EB]/20'
                : 'border-[#111827] dark:border-[#475569] bg-white dark:bg-[#131A2A] shadow-[3px_3px_0px_#111827] dark:shadow-[3px_3px_0px_#020617]'
            }`}
          >
            <input
              ref={filesInputRef}
              id="step3-file-input"
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void handleStep3IncomingFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={folderInputRef}
              id="step3-folder-input"
              type="file"
              accept="application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) void handleStep3IncomingFiles(e.target.files);
                e.target.value = '';
              }}
            />

            <div className="flex items-start gap-3.5 mb-4">
              <div className="w-11 h-11 rounded-xl bg-[#BEF264] border-[1.5px] border-[#111827] flex items-center justify-center text-[#111827] shrink-0">
                <FolderUp className="w-5 h-5" />
              </div>
              <div>
                <p className="font-display font-extrabold text-base text-[#111827] dark:text-[#F8FAFC]">
                  {step3Analyzing
                    ? 'Analyzing pages & matching your pack...'
                    : 'Upload Your Files / Folder to Print'}
                </p>
                <p className="text-xs text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
                  Drop PDFs or pick a full folder. 5–100p → Starter · 101–200p → Backlog · 201+p → Mega Bundle.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={step3Analyzing}
                onClick={() => filesInputRef.current?.click()}
                className="flex-1 tactile-btn px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-4 h-4 shrink-0" />
                Upload Files / PDFs
              </button>
              <button
                type="button"
                disabled={step3Analyzing}
                onClick={() => folderInputRef.current?.click()}
                className="flex-1 tactile-btn px-4 py-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                <FolderUp className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264] shrink-0" />
                Upload Folder
              </button>
            </div>

            {step3UploadError && (
              <p
                role="alert"
                className="mt-3 text-xs font-semibold text-red-600 dark:text-red-400 flex items-center gap-1.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                {step3UploadError}
              </p>
            )}

            {uploadedItems.length > 0 && (
              <div className="mt-3.5 pt-3 border-t border-[#111827]/12 dark:border-[#334155] space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono-num font-bold text-[#4B5563] dark:text-[#94A3B8]">
                  <span>
                    ATTACHED ({uploadedItems.length} PDF{uploadedItems.length === 1 ? '' : 's'} · {totalPages}p)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearStep3Files();
                      setAutoRedirectBanner(null);
                    }}
                    className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1">
                  {uploadedItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#FAF9F6] dark:bg-[#0B0F19] border border-[#111827]/15 dark:border-[#334155] text-xs"
                    >
                      <span className="flex items-center gap-1.5 min-w-0 truncate font-medium text-[#111827] dark:text-[#F8FAFC]">
                        <FileCheck2 className="w-3.5 h-3.5 text-[#2563EB] dark:text-[#BEF264] shrink-0" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num font-bold text-[#111827] dark:text-[#BEF264]">
                          {item.pageCount}p
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => onRemoveStep3File(item.id)}
                          className="text-[#6B7280] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Live Auto-Routed Pack Confirmation Banner */}
      {autoRedirectBanner && (
        <div
          data-testid="step3-auto-redirect-banner"
          className="p-4 rounded-xl bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[3px_3px_0px_#111827] flex items-center gap-2.5 font-display font-extrabold text-sm sm:text-base"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{autoRedirectBanner}</span>
        </div>
      )}

      {/* 3-Pack Benefits Grid — STRICTLY NON-CLICKABLE (Auto-Routed by Uploaded Page Count) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {packs.map((pack) => {
          const isActive =
            quote.packTier === pack.id ||
            (pack.id === 'mega' && quote.packTier === 'multi_volume');
          return (
            <article
              key={pack.id}
              id={`pack-card-${pack.id}`}
              data-testid={`pack-card-${pack.id}`}
              data-active={isActive ? 'true' : 'false'}
              aria-current={isActive ? 'true' : undefined}
              className={`rounded-2xl p-6 flex flex-col justify-between select-none transition-colors ${
                isActive
                  ? 'bg-white dark:bg-[#131A2A] border-2 border-[#2563EB] shadow-[4px_4px_0px_#2563EB] ring-2 ring-[#BEF264]/70'
                  : 'bg-white/90 dark:bg-[#131A2A]/90 tactile-card opacity-90'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="font-mono-num text-xs font-extrabold text-[#2563EB] dark:text-[#60A5FA]">
                    {pack.range}
                  </span>
                  {isActive ? (
                    <span className="px-2.5 py-0.5 rounded bg-[#2563EB] text-white font-mono-num text-[11px] font-extrabold">
                      AUTO-MATCHED ✓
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
                <div className="mt-5 pt-3 border-t border-[#111827]/10 dark:border-[#334155] text-xs font-mono-num font-bold text-[#4B5563] dark:text-[#94A3B8]">
                  {pack.autoRule}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {/* Main 2-Column Configurator + Checkout Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7 cols): Print & Binding Controls */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-6 tactile-card space-y-6">
            {/* Active PDF + Detected Page Count */}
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
                  {hasAttachedPdf ? activePdfLabel : 'Upload PDFs above for auto-counted pages'}
                </span>
              </div>

              {hasAttachedPdf ? (
                <div className="flex flex-wrap items-center gap-3 p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] border-[1.5px] border-[#111827]/25 dark:border-[#334155]">
                  <span
                    data-testid="detected-builder-pages"
                    className="font-mono-num text-2xl font-extrabold text-[#111827] dark:text-[#BEF264]"
                  >
                    {totalPages} A4 Pages
                  </span>
                  <span className="text-xs font-mono-num font-bold text-[#4B5563] dark:text-[#94A3B8]">
                    = {Math.ceil(totalPages / 2)} physical A4 sheets (front &amp; back) · Auto-analyzed from your files
                  </span>
                </div>
              ) : (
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
                    = {Math.ceil(totalPages / 2)} physical A4 sheets (estimate before upload)
                  </span>
                </div>
              )}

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

            {/* FINAL PAYABLE TOTAL BOX — Show Local Xerox comparison ONLY if all-in rate < ₹2.50/pg */}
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

              {showXeroxComparison && (
                <div
                  data-testid="xerox-comparison-badge"
                  className="rounded-lg bg-[#BEF264] text-[#111827] p-3 space-y-2 border border-[#111827]"
                >
                  <div className="grid grid-cols-2 gap-2 text-center font-mono-num">
                    <div className="rounded-md bg-[#111827] text-white px-2.5 py-2">
                      <div className="text-[10px] font-bold text-slate-300 uppercase">
                        myprint.lol All-In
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

            {addedToCartNotice && (
              <div
                data-testid="added-to-cart-notice"
                className="p-3.5 rounded-xl bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] text-xs sm:text-sm font-bold flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{addedToCartNotice}</span>
              </div>
            )}

            {/* Primary CTA: Add Booklet to Cart (Multi-Booklet Cart Workflow) */}
            <div className="space-y-2.5">
              {!hasAttachedPdf && (
                <p className="text-xs font-semibold text-center text-amber-700 dark:text-amber-300">
                  The amount above is only an estimate — attach your PDF above so we know what
                  to print.
                </p>
              )}
              <button
                type="button"
                data-testid="add-to-cart-btn"
                disabled={!canAddToCart}
                onClick={(e) => {
                  triggerEmojiBurst(e, ['🚀', '🔥', '📚', '📦', '⚡', '✨']);
                  const ok = onAddToCart();
                  if (ok) {
                    setAddedToCartNotice(
                      `Added "${activePdfLabel}" (${quote.totalPages}p) to Cart! Upload another PDF to add more booklets, or open Cart to checkout.`
                    );
                  }
                }}
                className="w-full tactile-btn py-3.5 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-display font-extrabold text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <ShoppingCart className="w-5 h-5 shrink-0" />
                {!hasAttachedPdf
                  ? 'Attach a PDF to Add to Cart'
                  : quote.isBelowMinimum
                    ? 'Add Min. 5 Pages to Cart'
                    : 'Add Booklet to Cart'}
              </button>

              {cartCount > 0 && (
                <button
                  type="button"
                  data-testid="go-to-cart-btn"
                  onClick={onOpenCart}
                  className="w-full tactile-btn py-3 px-5 rounded-xl bg-[#BEF264] text-[#111827] font-display font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  Open Cart &amp; Checkout ({cartCount} Booklet{cartCount === 1 ? '' : 's'})
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>

            <p className="text-center text-xs text-[#6B7280] dark:text-[#94A3B8]">
              Order 2 or 3 different PDF booklets together in your Cart — single box &amp; single delivery fee!
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
