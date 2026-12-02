import React, { useState } from 'react';
import { Layers, Scissors, X, CheckCircle2 } from 'lucide-react';
import type { UploadedPdfItem } from '../types/order';
import {
  BULK15_SUBTOTAL_THRESHOLD,
  MAX_SPIRAL_PAGES_PER_VOLUME,
  getSpiralSlabCost,
  splitPagesIntoVolumes,
  type PrintClubQuote,
} from '../utils/pricing';

interface MultiVolumeModalProps {
  open: boolean;
  onClose: () => void;
  totalPages: number;
  quote: PrintClubQuote;
  uploadedItems: UploadedPdfItem[];
  onAcceptAutoSplit: () => void;
  onToggleFileIncluded: (id: string) => void;
  onTrimToMax300: (targetPages: number) => void;
}

export const MultiVolumeModal: React.FC<MultiVolumeModalProps> = ({
  open,
  onClose,
  totalPages,
  quote,
  uploadedItems,
  onAcceptAutoSplit,
  onToggleFileIncluded,
  onTrimToMax300,
}) => {
  const [showTrimPanel, setShowTrimPanel] = useState(false);
  const [trimEndPage, setTrimEndPage] = useState(MAX_SPIRAL_PAGES_PER_VOLUME);

  if (!open) return null;

  const volumes = splitPagesIntoVolumes(totalPages, MAX_SPIRAL_PAGES_PER_VOLUME);
  const slabCosts = volumes.map((v) => getSpiralSlabCost(v));
  const totalSpiralCost = slabCosts.reduce((a, b) => a + b, 0);
  const unlocksBulk15 = quote.printAndBindSubtotal > BULK15_SUBTOTAL_THRESHOLD;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="multi-volume-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/70 backdrop-blur-xs"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#FAF9F6] dark:bg-[#131A2A] p-6 tactile-card max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded bg-[#BEF264] text-[#111827] border border-[#111827] font-mono-num text-xs font-bold mb-2">
              {totalPages} PAGES DETECTED (&gt; 300 MAX/SPIRAL)
            </span>
            <h2
              id="multi-volume-title"
              className="font-display text-2xl font-extrabold text-[#111827] dark:text-[#F8FAFC]"
            >
              That’s a Chonky Syllabus. Pick Your Spiral Split.
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close multi-volume split dialog"
            className="p-2 rounded-lg border border-[#111827]/25 dark:border-[#334155] text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#1E293B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] mb-5">
          One spring spiral coil holds max <strong>300 pages</strong> for smooth 360° page-turning without tearing.
        </p>

        {/* Option 1: Auto-Split */}
        <div className="rounded-xl bg-white dark:bg-[#0B0F19] border-[1.5px] border-[#2563EB] p-4 mb-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 font-display font-bold text-[#111827] dark:text-[#F8FAFC]">
              <Layers className="w-5 h-5 text-[#2563EB]" />
              <span>Auto-Split Into {volumes.length} Spiral Booklets</span>
            </div>
            <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded bg-[#BEF264] text-[#111827] border border-[#111827]">
              RECOMMENDED
            </span>
          </div>

          <div className="flex flex-wrap gap-2 my-3">
            {volumes.map((pages, idx) => (
              <div
                key={idx}
                className="px-3 py-1.5 rounded-lg bg-[#FAF9F6] dark:bg-[#131A2A] border border-[#111827]/25 dark:border-[#334155] font-mono-num text-xs"
              >
                <span className="font-bold text-[#111827] dark:text-[#F8FAFC]">Vol {idx + 1}:</span>{' '}
                {pages}p (₹{slabCosts[idx]} spiral)
              </div>
            ))}
          </div>

          <p className="text-xs text-[#4B5563] dark:text-[#94A3B8] mb-3 font-mono-num">
            Total Spiral Binding: ₹{totalSpiralCost} ·{' '}
            {unlocksBulk15
              ? 'Unlocks BULK15 (15% OFF) automatically!'
              : `Cross ₹599 print+bind subtotal to unlock BULK15 (15% OFF).`}
          </p>

          <button
            type="button"
            onClick={onAcceptAutoSplit}
            className="w-full tactile-btn py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            Auto-Split Into {volumes.length} Spiral Booklets (Recommended)
          </button>
        </div>

        {/* Option 2: Trim or Remove Files */}
        <div className="rounded-xl bg-white dark:bg-[#0B0F19] border-[1.5px] border-[#111827] dark:border-[#334155] p-4">
          <button
            type="button"
            onClick={() => setShowTrimPanel((v) => !v)}
            className="w-full tactile-btn py-3 px-4 rounded-xl bg-[#FAF9F6] dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Scissors className="w-4 h-4" />
            Remove Files / Trim Pages to Stay Under 300
          </button>

          {showTrimPanel && (
            <div className="mt-4 pt-4 border-t border-[#111827]/15 dark:border-[#334155] space-y-4">
              {uploadedItems.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase text-[#4B5563] dark:text-[#94A3B8] mb-2">
                    Uncheck PDFs to drop under 300 pages:
                  </p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {uploadedItems.map((item) => (
                      <label
                        key={item.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#FAF9F6] dark:bg-[#131A2A] border border-[#111827]/15 dark:border-[#334155] cursor-pointer text-sm"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <input
                            type="checkbox"
                            checked={item.included}
                            onChange={() => onToggleFileIncluded(item.id)}
                            className="w-4 h-4 accent-[#2563EB]"
                          />
                          <span className="truncate text-[#111827] dark:text-[#F8FAFC]">
                            {item.name}
                          </span>
                        </span>
                        <span className="font-mono-num text-xs font-bold shrink-0 text-[#4B5563] dark:text-[#94A3B8]">
                          {item.pageCount}p
                        </span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="trim-range-input"
                  className="block text-xs font-bold uppercase text-[#4B5563] dark:text-[#94A3B8] mb-1.5"
                >
                  Or set page range to print (1 – {trimEndPage}):
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="trim-range-input"
                    type="number"
                    min={5}
                    max={MAX_SPIRAL_PAGES_PER_VOLUME}
                    value={trimEndPage}
                    onChange={(e) =>
                      setTrimEndPage(
                        Math.max(5, Math.min(MAX_SPIRAL_PAGES_PER_VOLUME, Number(e.target.value) || 5))
                      )
                    }
                    className="w-28 px-3 py-2 rounded-lg border-[1.5px] border-[#111827] dark:border-[#475569] bg-white dark:bg-[#131A2A] font-mono-num font-bold text-sm text-[#111827] dark:text-[#F8FAFC]"
                  />
                  <button
                    type="button"
                    onClick={() => onTrimToMax300(trimEndPage)}
                    className="flex-1 tactile-btn py-2 px-4 rounded-lg bg-[#BEF264] text-[#111827] font-bold text-sm cursor-pointer"
                  >
                    Trim to 1–{trimEndPage} (1× ₹41 Spiral)
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
