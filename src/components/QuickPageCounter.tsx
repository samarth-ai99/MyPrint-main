import React, { useRef, useState } from 'react';
import { FileCheck2, Upload, Trash2, ArrowRight, AlertCircle, Sparkles, CheckCircle2 } from 'lucide-react';
import { countPdfPagesFast } from '../utils/pdfEngine';
import { calculatePrintClubQuote } from '../utils/pricing';
import type { UploadedPdfItem } from '../types/order';
import { triggerEmojiBurst } from '../utils/emojiBurst';

interface QuickPageCounterProps {
  onAutoSyncReadyPdfs: (items: UploadedPdfItem[]) => void;
  onFastTrackToPrint: (items: UploadedPdfItem[]) => void;
  isFirstOrderEligible: boolean;
}

export const QuickPageCounter: React.FC<QuickPageCounterProps> = ({
  onAutoSyncReadyPdfs,
  onFastTrackToPrint,
  isFirstOrderEligible,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<UploadedPdfItem[]>([]);
  const [counting, setCounting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleFiles = async (fileList: FileList | File[]) => {
    const pdfs = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!pdfs.length) {
      setErrorMsg('Drop valid PDF files (.pdf) to count pages and auto-select your Print Pack.');
      return;
    }

    setCounting(true);
    setErrorMsg(null);
    const counted: UploadedPdfItem[] = [];

    try {
      for (const file of pdfs) {
        const pageCount = await countPdfPagesFast(file);
        counted.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          pageCount,
          included: true,
          file,
          sizeBytes: file.size,
        });
      }
      const nextItems = [...items, ...counted];
      setItems(nextItems);
      // Immediately route page count & files into Step 3 so the matching Print Pack is auto-selected!
      onAutoSyncReadyPdfs(nextItems);
    } catch {
      setErrorMsg('Could not read one of the PDFs. Check if it is password-protected.');
    } finally {
      setCounting(false);
    }
  };

  const handleRemoveItem = (id: string) => {
    const nextItems = items.filter((x) => x.id !== id);
    setItems(nextItems);
    onAutoSyncReadyPdfs(nextItems);
  };

  const totalPages = items.reduce((sum, item) => sum + item.pageCount, 0);
  const estimate = calculatePrintClubQuote({
    totalPages,
    printMode: 'duplex_light',
    bindingType: 'spiral',
    isFirstOrderEligible,
    applyFirst10: true,
  });

  const autoMatchedPackName =
    totalPages < 5
      ? 'Need 5+ Pages to Ship'
      : totalPages <= 100
        ? 'Starter Pack (5–100 Pages)'
        : totalPages <= 200
          ? 'Backlog Pack (101–200 Pages)'
          : totalPages <= 300
            ? 'Mega Bundle (201–300 Pages)'
            : `Mega Multi-Volume (${estimate.volumes} Spiral Booklets)`;

  const unlockedPerks: string[] = [];
  if (totalPages >= 5) {
    unlockedPerks.push('₹1.30/pg Duplex');
    unlockedPerks.push('₹15 Crush-Proof Box');
  }
  if (totalPages >= 101) {
    unlockedPerks.push('₹20 Setup Fee Waived');
  }
  if (estimate.promoCode === 'FIRST10') {
    unlockedPerks.push('10% OFF (FIRST10) Unlocked');
  } else if (estimate.promoCode === 'BULK15') {
    unlockedPerks.push('15% OFF (BULK15) Unlocked');
  }
  if (totalPages > 300) {
    unlockedPerks.push(`Auto-Split into ${estimate.volumes} Spiral Volumes`);
  }

  return (
    <section id="page-counter" className="scroll-mt-20">
      <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-6 sm:p-8 tactile-card">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Dedicated Print Your Ready-Made Files Dropzone */}
          <div className="lg:col-span-7">
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-num font-bold text-[#2563EB] dark:text-[#BEF264] mb-1.5">
              <span>TOOL 02</span>
              <span aria-hidden="true">·</span>
              <span>PRINT YOUR READY-MADE FILES</span>
              <span aria-hidden="true">·</span>
              <span>AUTO-PACK ROUTING</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111827] dark:text-[#F8FAFC]">
              Already Have PDFs? Count &amp; Order Fast ⚡
            </h2>
            <p className="text-base text-[#4B5563] dark:text-[#94A3B8] mt-1 mb-5">
              Upload your ready-made study notes, exam modules, or lecture slides — we count pages instantly and auto-select the exact Print Pack below.
            </p>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                if (e.dataTransfer.files?.length) void handleFiles(e.dataTransfer.files);
              }}
              className={`rounded-xl border-2 border-dashed p-5 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${
                dragActive
                  ? 'border-[#2563EB] bg-[#2563EB]/8'
                  : 'border-[#111827]/35 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19]'
              }`}
            >
              <input
                ref={inputRef}
                id="counter-file-input"
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) void handleFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center gap-3 text-left">
                <div className="w-11 h-11 rounded-xl bg-[#BEF264] border border-[#111827] flex items-center justify-center text-[#111827] shrink-0">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-display font-bold text-sm text-[#111827] dark:text-[#F8FAFC]">
                    {counting
                      ? 'Counting exact A4 pages...'
                      : 'Print Your Ready-Made Files (Drop 1+ PDFs)'}
                  </p>
                  <p className="text-xs text-[#4B5563] dark:text-[#94A3B8]">
                    Instant local page count &amp; automatic Print Pack selection below.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="tactile-btn px-4 py-2.5 rounded-xl bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm whitespace-nowrap shrink-0 cursor-pointer"
              >
                Select Ready PDFs
              </button>
            </div>

            {errorMsg && (
              <p role="alert" className="mt-2.5 text-sm text-red-600 dark:text-red-400 font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {errorMsg}
              </p>
            )}

            {/* Auto-Pack Selection & Unlocked Perks Banner */}
            {items.length > 0 && totalPages >= 5 && (
              <div
                data-testid="auto-pack-banner"
                className="mt-4 p-4 rounded-xl bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[3px_3px_0px_#111827] space-y-2"
              >
                <div className="flex items-center gap-2 font-display font-extrabold text-sm sm:text-base">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>Auto-Selected: {autoMatchedPackName}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {unlockedPerks.map((perk) => (
                    <span
                      key={perk}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#111827] text-[#BEF264] font-mono-num text-[11px] font-bold"
                    >
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                      {perk}
                    </span>
                  ))}
                </div>
                {totalPages <= 100 && (
                  <p className="text-xs font-bold text-[#111827]/85">
                    Add {101 - totalPages} more page{101 - totalPages === 1 ? '' : 's'} to auto-upgrade to Backlog Pack, waive the ₹20 setup fee &amp; unlock 10% OFF!
                  </p>
                )}
              </div>
            )}

            {items.length > 0 && (
              <div className="mt-3 space-y-1.5 max-h-44 overflow-y-auto">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#0B0F19] border border-[#111827]/15 dark:border-[#334155] text-sm"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileCheck2 className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264] shrink-0" />
                      <span className="truncate font-medium text-[#111827] dark:text-[#F8FAFC]">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono-num text-xs font-bold text-[#111827] dark:text-[#BEF264]">
                        {item.pageCount}p
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove ${item.name} from page counter`}
                        onClick={() => handleRemoveItem(item.id)}
                        className="text-[#6B7280] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Instant Detection Readout Card */}
          <div className="lg:col-span-5">
            <div className="rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] border-[1.5px] border-[#111827] dark:border-[#334155] p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-mono-num font-bold uppercase text-[#4B5563] dark:text-[#94A3B8]">
                  Instant Page Readout
                </span>
                {totalPages > 0 && (
                  <span className="px-2 py-0.5 rounded bg-[#BEF264] text-[#111827] border border-[#111827] font-mono-num text-xs font-bold">
                    {autoMatchedPackName}
                  </span>
                )}
              </div>

              <div className="font-mono-num text-3xl sm:text-4xl font-extrabold text-[#111827] dark:text-[#F8FAFC]">
                Detected: {totalPages} A4 Pages
              </div>

              {totalPages >= 5 ? (
                <div className="mt-3 space-y-1.5 text-sm font-mono-num">
                  <div className="flex justify-between text-[#4B5563] dark:text-[#94A3B8]">
                    <span>Est. Spiral All-In (with Delivery):</span>
                    <span className="font-bold text-[#111827] dark:text-[#BEF264]">
                      ₹{estimate.finalPayable.toFixed(2)}
                    </span>
                  </div>
                  {estimate.effectivePerPage > 0 && estimate.effectivePerPage < 2.5 && (
                    <div className="flex justify-between text-[#4B5563] dark:text-[#94A3B8]">
                      <span>All-In Rate vs ₹3.00 Xerox:</span>
                      <span className="font-bold text-[#2563EB] dark:text-[#60A5FA]">
                        ₹{estimate.effectivePerPage.toFixed(2)} / pg
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2.5 text-sm text-[#4B5563] dark:text-[#94A3B8]">
                  {totalPages > 0
                    ? `Add ${5 - totalPages} more page${5 - totalPages === 1 ? '' : 's'} (min. 5 pages) to unlock print shipping.`
                    : 'Drop your ready PDFs on the left to auto-select the best Print Pack and unlock instant savings.'}
                </p>
              )}

              <button
                type="button"
                disabled={items.length === 0 || totalPages < 5}
                onClick={(e) => {
                  triggerEmojiBurst(e, ['🚀', '📚', '📦', '🔥', '⚡']);
                  onFastTrackToPrint(items);
                }}
                className="mt-4 w-full tactile-btn py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Order Prints Now
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
