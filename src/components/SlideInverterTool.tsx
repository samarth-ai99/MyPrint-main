import React, { useMemo, useRef, useState } from 'react';
import {
  Upload,
  FileText,
  Trash2,
  Download,
  ArrowRight,
  Zap,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  GripVertical,
  ChevronUp,
  ChevronDown,
  ArrowDownAZ,
  X,
} from 'lucide-react';
import {
  ConversionCancelledError,
  convertAndMergePdfs,
  type ConversionMode,
  type ConversionProgress,
  type ConversionResult,
  type SlideGridLayout,
} from '../utils/pdfEngine';
import { triggerEmojiBurst } from '../utils/emojiBurst';

interface SlideInverterToolProps {
  onSendToBuilder: (payload: {
    blob: Blob;
    pageCount: number;
    fileName: string;
  }) => void;
}

interface QueuedPdfItem {
  id: string;
  file: File;
}

const SOFT_WARNING_FILE_COUNT = 20;
const SOFT_WARNING_TOTAL_BYTES = 150 * 1024 * 1024; // 150 MB

const GRID_OPTIONS: Array<{ value: SlideGridLayout; label: string; tag?: string }> = [
  { value: 1, label: '1 Slide/Page' },
  { value: 2, label: '2 Slides/Page' },
  { value: 3, label: '3 Slides/Page', tag: 'Sweet Spot' },
  { value: 4, label: '4 Slides/Page' },
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function makeQueueId(name: string): string {
  return `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const SlideInverterTool: React.FC<SlideInverterToolProps> = ({
  onSendToBuilder,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const [queuedItems, setQueuedItems] = useState<QueuedPdfItem[]>([]);
  const [mode, setMode] = useState<ConversionMode>('grayscale');
  const [slidesPerPage, setSlidesPerPage] = useState<SlideGridLayout>(3);
  const [skipFluffSlides, setSkipFluffSlides] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  // Smooth Pointer-Event Reorder State (replaces native HTML5 drag so long-press NEVER opens links/menus)
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [dragTranslateY, setDragTranslateY] = useState<number>(0);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragMetaRef = useRef<{
    pointerId: number;
    id: string;
    index: number;
    anchorY: number;
    didReorder: boolean;
  } | null>(null);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<ConversionProgress | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalBytes = useMemo(
    () => queuedItems.reduce((sum, item) => sum + item.file.size, 0),
    [queuedItems]
  );

  const isLargeBatch =
    queuedItems.length > SOFT_WARNING_FILE_COUNT ||
    totalBytes > SOFT_WARNING_TOTAL_BYTES;

  const cancelActiveConversion = () => {
    runIdRef.current++;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsProcessing(false);
    setProgress(null);
  };

  const runConversion = async (
    targetItems: QueuedPdfItem[],
    opts: {
      mode: ConversionMode;
      slidesPerPage: SlideGridLayout;
      skipFluffSlides: boolean;
    }
  ) => {
    if (!targetItems.length) return;

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    const myRunId = ++runIdRef.current;
    const rawFiles = targetItems.map((it) => it.file);

    setIsProcessing(true);
    setErrorMsg(null);
    setResult(null);
    setProgress({
      fileIndex: 1,
      totalFiles: rawFiles.length,
      fileName: rawFiles[0].name,
      processedSlides: 0,
      totalOutputPages: 0,
      percent: 4,
      statusText: `Processing File 1 of ${rawFiles.length}...`,
    });

    try {
      const output = await convertAndMergePdfs(
        rawFiles,
        opts,
        (p) => {
          if (runIdRef.current === myRunId) {
            setProgress(p);
          }
        },
        controller.signal
      );
      if (runIdRef.current === myRunId) {
        setResult(output);
      }
    } catch (err) {
      if (err instanceof ConversionCancelledError) {
        return;
      }
      if (runIdRef.current === myRunId) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'PDF conversion hit a snag. Make sure the PDF is not password-locked.'
        );
      }
    } finally {
      if (runIdRef.current === myRunId) {
        setIsProcessing(false);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    }
  };

  const addPdfFiles = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!arr.length) {
      setErrorMsg('Please select PDF files only (.pdf).');
      return;
    }
    setErrorMsg(null);
    setResult(null);

    const newEntries: QueuedPdfItem[] = arr.map((file) => ({
      id: makeQueueId(file.name),
      file,
    }));

    const wasEmpty = queuedItems.length === 0;
    const nextItems = [...queuedItems, ...newEntries];
    setQueuedItems(nextItems);

    if (wasEmpty && newEntries.length === 1) {
      void runConversion(nextItems, { mode, slidesPerPage, skipFluffSlides });
    }
  };

  const moveItem = (fromIndex: number, toIndex: number) => {
    if (
      isProcessing ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= queuedItems.length ||
      toIndex >= queuedItems.length
    ) {
      return;
    }
    setQueuedItems((prev) => {
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
    setResult(null);
  };

  const handleSortNaturalAZ = () => {
    if (isProcessing || queuedItems.length < 2) return;
    setQueuedItems((prev) =>
      [...prev].sort((a, b) =>
        a.file.name.localeCompare(b.file.name, undefined, {
          numeric: true,
          sensitivity: 'base',
        })
      )
    );
    setResult(null);
  };

  // Smooth Pointer Drag Handlers (zero browser drag-link hijacking, zero long-press menus/redirects)
  const handlePointerDragStart = (
    e: React.PointerEvent<HTMLDivElement>,
    item: QueuedPdfItem,
    idx: number
  ) => {
    if (isProcessing || queuedItems.length < 2) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    e.preventDefault();
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Safe fallback if pointer capture is unavailable
    }

    dragMetaRef.current = {
      pointerId: e.pointerId,
      id: item.id,
      index: idx,
      anchorY: e.clientY,
      didReorder: false,
    };
    setActiveDragId(item.id);
    setDragTranslateY(0);
  };

  const handlePointerDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId) return;

    e.preventDefault();
    const deltaY = e.clientY - meta.anchorY;
    setDragTranslateY(deltaY);

    // Check if pointer crossed neighbor row midpoint for smooth live swapping
    const currentIdx = meta.index;
    const prevItem = currentIdx > 0 ? queuedItems[currentIdx - 1] : null;
    const nextItem = currentIdx < queuedItems.length - 1 ? queuedItems[currentIdx + 1] : null;

    if (deltaY < -14 && prevItem) {
      const prevEl = rowRefs.current.get(prevItem.id);
      if (prevEl) {
        const prevRect = prevEl.getBoundingClientRect();
        if (e.clientY < prevRect.top + prevRect.height * 0.65) {
          const stepH = prevRect.height + 6;
          meta.index = currentIdx - 1;
          meta.anchorY -= stepH;
          meta.didReorder = true;
          setDragTranslateY(e.clientY - meta.anchorY);
          setQueuedItems((prev) => {
            const copy = [...prev];
            const [moved] = copy.splice(currentIdx, 1);
            copy.splice(currentIdx - 1, 0, moved);
            return copy;
          });
          return;
        }
      }
    }

    if (deltaY > 14 && nextItem) {
      const nextEl = rowRefs.current.get(nextItem.id);
      if (nextEl) {
        const nextRect = nextEl.getBoundingClientRect();
        if (e.clientY > nextRect.top + nextRect.height * 0.35) {
          const stepH = nextRect.height + 6;
          meta.index = currentIdx + 1;
          meta.anchorY += stepH;
          meta.didReorder = true;
          setDragTranslateY(e.clientY - meta.anchorY);
          setQueuedItems((prev) => {
            const copy = [...prev];
            const [moved] = copy.splice(currentIdx, 1);
            copy.splice(currentIdx + 1, 0, moved);
            return copy;
          });
        }
      }
    }
  };

  const handlePointerDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const meta = dragMetaRef.current;
    if (!meta || meta.pointerId !== e.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Safe ignore
    }

    // Only invalidate converted result if the user actually changed file order (plain long-press does nothing!)
    if (meta.didReorder) {
      setResult(null);
    }

    dragMetaRef.current = null;
    setActiveDragId(null);
    setDragTranslateY(0);
  };

  const handleConvert = () => {
    if (!queuedItems.length || isProcessing) return;
    void runConversion(queuedItems, { mode, slidesPerPage, skipFluffSlides });
  };

  const handleDownloadFree = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!result) return;
    triggerEmojiBurst(e, ['📄', '⚡', '🔥', '📚', '✨']);
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const hasMultiplePending = queuedItems.length >= 2 && !result && !isProcessing;

  return (
    <section id="inverter-tool" className="scroll-mt-20">
      <div className="bg-white dark:bg-[#131A2A] rounded-2xl p-6 sm:p-8 tactile-card">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono-num font-bold text-[#2563EB] dark:text-[#BEF264] mb-1.5">
              <span>TOOL 01</span>
              <span aria-hidden="true">·</span>
              <span>₹0 FOREVER</span>
              <span aria-hidden="true">·</span>
              <span>UNLIMITED PDFS</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111827] dark:text-[#F8FAFC]">
              Free 3-Up &amp; B&amp;W Print-Ready PDF Converter
            </h2>
            <p className="text-base text-[#4B5563] dark:text-[#94A3B8] mt-1">
              Drop 1 PDF for instant conversion, or queue unlimited lecture slides &amp; study notes, drag smoothly into order, and merge into one crisp A4 PDF.
            </p>
          </div>

          <span className="self-start md:self-auto inline-flex items-center px-3 py-1.5 rounded-lg bg-[#BEF264] text-[#111827] border-[1.5px] border-[#111827] shadow-[2px_2px_0px_#111827] font-mono-num text-xs font-extrabold whitespace-nowrap shrink-0">
            FAST 4× BATCH ENGINE ⚡
          </span>
        </div>

        {/* Unlimited Multi-PDF Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (activeDragId === null) {
              setDragActive(true);
            }
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (activeDragId === null && e.dataTransfer.files?.length) {
              addPdfFiles(e.dataTransfer.files);
            }
          }}
          className={`rounded-xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
            dragActive
              ? 'border-[#2563EB] bg-[#2563EB]/8 dark:bg-[#2563EB]/15'
              : 'border-[#111827]/40 dark:border-[#475569] bg-[#FAF9F6] dark:bg-[#0B0F19]'
          }`}
        >
          <input
            ref={inputRef}
            id="inverter-file-input"
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) addPdfFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <Upload className="w-8 h-8 mx-auto mb-3 text-[#2563EB] dark:text-[#BEF264]" />
          <p className="font-display text-lg font-extrabold text-[#111827] dark:text-[#F8FAFC]">
            Drop Unlimited Lecture Slides &amp; Study Notes Here
          </p>
          <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] mt-1 mb-4">
            1 PDF converts instantly. 2+ PDFs queue in order so you can drag, sort, and merge into one clean A4 book.
          </p>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isProcessing}
            className="tactile-btn px-5 py-2.5 rounded-xl bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm cursor-pointer disabled:opacity-50"
          >
            {queuedItems.length > 0
              ? `Add More PDFs (${queuedItems.length} queued)`
              : 'Browse Lecture Slides'}
          </button>
        </div>

        {/* Soft Performance Warning for Large Batches (>20 PDFs or >150 MB) */}
        {isLargeBatch && (
          <div
            role="status"
            data-testid="large-batch-warning"
            className="mt-4 p-3.5 rounded-xl bg-amber-100/90 dark:bg-amber-950/50 border-[1.5px] border-amber-700 dark:border-amber-500 text-amber-950 dark:text-amber-100 text-sm font-semibold flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>
              Large batch detected ({queuedItems.length} PDFs · {formatFileSize(totalBytes)}). Files process safely in parallel 4-page batches in your browser—keep this tab open while merging.
            </span>
          </div>
        )}

        {/* Smooth Pointer-Reorderable Queued List (zero native drag/link/long-press hijack) */}
        {queuedItems.length > 0 && (
          <div
            className="mt-4 space-y-2.5 select-none"
            onContextMenu={(e) => e.preventDefault()}
            onDragStart={(e) => e.preventDefault()}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num font-bold text-[#4B5563] dark:text-[#94A3B8]">
              <div className="flex items-center gap-2">
                <span>MERGE ORDER</span>
                <span aria-hidden="true">·</span>
                <span data-testid="queued-count-label">
                  {queuedItems.length} PDF{queuedItems.length === 1 ? '' : 's'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatFileSize(totalBytes)} total</span>
              </div>

              <div className="flex items-center gap-3">
                {queuedItems.length >= 2 && (
                  <button
                    type="button"
                    onClick={handleSortNaturalAZ}
                    disabled={isProcessing}
                    className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#BEF264] hover:underline cursor-pointer disabled:opacity-40"
                  >
                    <ArrowDownAZ className="w-3.5 h-3.5" />
                    Sort A–Z
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    cancelActiveConversion();
                    setQueuedItems([]);
                    setResult(null);
                    setErrorMsg(null);
                  }}
                  className="text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            {queuedItems.length >= 2 && (
              <p className="text-xs text-[#4B5563] dark:text-[#94A3B8]">
                Hold &amp; slide the grip handle smoothly (or tap ↑ / ↓) to reorder before clicking Convert &amp; Merge.
              </p>
            )}

            <div
              data-testid="queued-files-list"
              className="max-h-72 overflow-y-auto pr-1 space-y-1.5 relative"
            >
              {queuedItems.map((item, idx) => {
                const isDragging = activeDragId === item.id;
                return (
                  <div
                    key={item.id}
                    ref={(el) => {
                      if (el) {
                        rowRefs.current.set(item.id, el);
                      } else {
                        rowRefs.current.delete(item.id);
                      }
                    }}
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    onContextMenu={(e) => e.preventDefault()}
                    style={{
                      transform: isDragging
                        ? `translate3d(0, ${dragTranslateY}px, 0) scale(1.01)`
                        : undefined,
                      zIndex: isDragging ? 30 : 1,
                      WebkitUserSelect: 'none',
                      userSelect: 'none',
                      WebkitTouchCallout: 'none',
                    }}
                    className={`relative flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F6] dark:bg-[#0B0F19] border select-none ${
                      isDragging
                        ? 'border-[#2563EB] dark:border-[#BEF264] shadow-lg bg-white dark:bg-[#131A2A]'
                        : 'border-[#111827]/20 dark:border-[#334155] transition-transform duration-150'
                    }`}
                  >
                    {/* Smooth Pointer Drag Handle Zone */}
                    <div
                      role={queuedItems.length > 1 ? 'button' : undefined}
                      aria-label={
                        queuedItems.length > 1
                          ? `Drag to reorder ${item.file.name}`
                          : undefined
                      }
                      draggable={false}
                      onDragStart={(e) => e.preventDefault()}
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerDown={(e) => handlePointerDragStart(e, item, idx)}
                      onPointerMove={handlePointerDragMove}
                      onPointerUp={handlePointerDragEnd}
                      onPointerCancel={handlePointerDragEnd}
                      style={{
                        touchAction: queuedItems.length > 1 && !isProcessing ? 'none' : 'auto',
                        WebkitUserSelect: 'none',
                        userSelect: 'none',
                        WebkitTouchCallout: 'none',
                      }}
                      className={`flex items-center gap-2.5 min-w-0 flex-1 py-0.5 select-none ${
                        !isProcessing && queuedItems.length > 1
                          ? isDragging
                            ? 'cursor-grabbing'
                            : 'cursor-grab'
                          : ''
                      }`}
                    >
                      {queuedItems.length > 1 && (
                        <GripVertical
                          aria-hidden="true"
                          className={`w-4 h-4 shrink-0 ${
                            isDragging
                              ? 'text-[#2563EB] dark:text-[#BEF264]'
                              : 'text-[#6B7280] dark:text-[#94A3B8]'
                          }`}
                        />
                      )}
                      <span className="font-mono-num text-xs font-extrabold text-[#2563EB] dark:text-[#BEF264] w-6 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <FileText className="w-4 h-4 text-[#4B5563] dark:text-[#94A3B8] shrink-0" />
                      <span className="text-sm font-medium truncate text-[#111827] dark:text-[#F8FAFC]">
                        {item.file.name}
                      </span>
                      <span className="font-mono-num text-xs text-[#6B7280] dark:text-[#94A3B8] shrink-0 hidden sm:inline">
                        {formatFileSize(item.file.size)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {queuedItems.length > 1 && (
                        <>
                          <button
                            type="button"
                            aria-label={`Move ${item.file.name} up`}
                            disabled={isProcessing || idx === 0}
                            onClick={() => moveItem(idx, idx - 1)}
                            className="w-8 h-8 rounded-md flex items-center justify-center text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#111827]/8 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${item.file.name} down`}
                            disabled={isProcessing || idx === queuedItems.length - 1}
                            onClick={() => moveItem(idx, idx + 1)}
                            className="w-8 h-8 rounded-md flex items-center justify-center text-[#4B5563] dark:text-[#94A3B8] hover:bg-[#111827]/8 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${item.file.name}`}
                        disabled={isProcessing}
                        onClick={() => {
                          setQueuedItems((prev) => prev.filter((x) => x.id !== item.id));
                          setResult(null);
                        }}
                        className="w-8 h-8 rounded-md flex items-center justify-center text-[#6B7280] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 shrink-0 cursor-pointer disabled:opacity-30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 3 Clean Controls */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Control 1: Output Style (ONLY B&W Grayscale [DEFAULT] + Keep Original Colour) */}
          <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] border border-[#111827]/20 dark:border-[#334155]">
            <p className="text-xs font-mono-num font-bold uppercase text-[#4B5563] dark:text-[#94A3B8] mb-3">
              1. Output Style
            </p>
            <div className="space-y-3">
              <button
                type="button"
                data-testid="style-grayscale-btn"
                onClick={() => {
                  setMode('grayscale');
                  setResult(null);
                }}
                className={`relative w-full text-left px-3.5 py-3 rounded-lg border-[1.5px] text-sm font-bold transition-colors cursor-pointer ${
                  mode === 'grayscale'
                    ? 'bg-[#111827] text-white border-[#111827] dark:bg-[#2563EB] dark:text-white dark:border-[#60A5FA]'
                    : 'bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#CBD5E1] border-[#111827]/25 dark:border-[#334155]'
                }`}
              >
                <span className="absolute -top-2.5 right-2 px-2 py-0.5 rounded bg-[#BEF264] text-[#111827] border border-[#111827] font-mono-num text-[10px] font-extrabold tracking-wide shadow-[1px_1px_0px_#111827]">
                  BEST FOR PRINTING
                </span>
                <span className="block pr-2">B&amp;W Grayscale (Print-Ready)</span>
                <span
                  className={`block text-xs font-normal mt-0.5 ${
                    mode === 'grayscale' ? 'text-slate-200' : 'text-[#4B5563] dark:text-[#94A3B8]'
                  }`}
                >
                  Crisp high-contrast grayscale tuned for duplex printing.
                </span>
              </button>

              <button
                type="button"
                data-testid="style-original-btn"
                onClick={() => {
                  setMode('original');
                  setResult(null);
                }}
                className={`w-full text-left px-3.5 py-3 rounded-lg border-[1.5px] text-sm font-bold transition-colors cursor-pointer ${
                  mode === 'original'
                    ? 'bg-[#111827] text-white border-[#111827] dark:bg-[#2563EB] dark:text-white dark:border-[#60A5FA]'
                    : 'bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#CBD5E1] border-[#111827]/25 dark:border-[#334155]'
                }`}
              >
                <span className="block">Keep Original Colour</span>
                <span
                  className={`block text-xs font-normal mt-0.5 ${
                    mode === 'original' ? 'text-slate-200' : 'text-[#4B5563] dark:text-[#94A3B8]'
                  }`}
                >
                  Preserve original slide colours in a clean A4 layout.
                </span>
              </button>
            </div>
          </div>

          {/* Control 2: Grid Layout */}
          <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] border border-[#111827]/20 dark:border-[#334155]">
            <p className="text-xs font-mono-num font-bold uppercase text-[#4B5563] dark:text-[#94A3B8] mb-2.5">
              2. A4 Grid Layout
            </p>
            <div className="grid grid-cols-2 gap-2">
              {GRID_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSlidesPerPage(opt.value);
                    setResult(null);
                  }}
                  className={`px-3 py-2.5 rounded-lg border-[1.5px] text-left transition-colors cursor-pointer ${
                    slidesPerPage === opt.value
                      ? 'bg-[#2563EB] text-white border-[#111827] dark:border-[#60A5FA]'
                      : 'bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#CBD5E1] border-[#111827]/20 dark:border-[#334155]'
                  }`}
                >
                  <div className="text-sm font-bold whitespace-nowrap">{opt.label}</div>
                  {opt.tag && (
                    <div
                      className={`text-[11px] font-mono-num font-bold ${
                        slidesPerPage === opt.value
                          ? 'text-[#BEF264]'
                          : 'text-[#2563EB] dark:text-[#BEF264]'
                      }`}
                    >
                      {opt.tag}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Control 3: Smart Trim Toggle + Convert Trigger */}
          <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#0B0F19] border border-[#111827]/20 dark:border-[#334155] flex flex-col justify-between gap-4">
            <div>
              <p className="text-xs font-mono-num font-bold uppercase text-[#4B5563] dark:text-[#94A3B8] mb-2.5">
                3. Smart Trim
              </p>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={skipFluffSlides}
                  onChange={(e) => {
                    setSkipFluffSlides(e.target.checked);
                    setResult(null);
                  }}
                  className="mt-1 w-4 h-4 accent-[#2563EB] shrink-0"
                />
                <span className="text-sm font-semibold text-[#111827] dark:text-[#F8FAFC] leading-snug">
                  Auto-Skip Intro / &ldquo;Thank You&rdquo; Slides
                  <span className="block text-xs font-normal text-[#4B5563] dark:text-[#94A3B8] mt-0.5">
                    Keep unchecked to include every slide (e.g. 66 slides → 22 A4 pages).
                  </span>
                </span>
              </label>
            </div>

            <button
              type="button"
              data-testid="convert-batch-button"
              onClick={handleConvert}
              disabled={!queuedItems.length || isProcessing}
              className={`w-full tactile-btn py-3 px-4 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                hasMultiplePending
                  ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white ring-2 ring-[#BEF264] ring-offset-2 ring-offset-[#FAF9F6] dark:ring-offset-[#0B0F19]'
                  : 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
              }`}
            >
              <Zap className="w-4 h-4 shrink-0" />
              {isProcessing
                ? 'Converting Slides...'
                : result
                  ? 'Re-Convert with Settings'
                  : queuedItems.length >= 2
                    ? `Convert & Merge ${queuedItems.length} PDFs Free (₹0)`
                    : `Convert ${queuedItems.length || ''} PDF${queuedItems.length === 1 ? '' : 's'} Free (₹0)`}
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-600 text-red-700 dark:text-red-300 text-sm font-semibold flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Live Batch Progress Bar with Cancel Action */}
        {isProcessing && progress && (
          <div className="mt-5 p-4 rounded-xl bg-[#111827] text-white border-[1.5px] border-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="font-display font-bold text-sm text-[#BEF264]">
                Building crisp {slidesPerPage}-up A4 sheets in parallel 4-page batches...
              </span>
              <div className="flex items-center gap-3">
                <span className="font-mono-num text-xs font-bold">
                  {progress.statusText} ({progress.percent}%)
                </span>
                <button
                  type="button"
                  onClick={cancelActiveConversion}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel
                </button>
              </div>
            </div>
            <div className="w-full h-3 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-[#BEF264] transition-all duration-150"
                style={{ width: `${Math.max(5, progress.percent)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono-num text-[11px] text-slate-300">
              <span>Processed {progress.processedSlides} slides so far</span>
              <span>{progress.totalOutputPages} A4 pages assembled</span>
            </div>
          </div>
        )}

        {/* Conversion Ready Panel with Live Full A4 Page-1 Preview */}
        {result && !isProcessing && (
          <div
            data-testid="inverter-ready-panel"
            className="mt-5 p-5 rounded-xl bg-[#BEF264]/25 dark:bg-[#BEF264]/10 border-[1.5px] border-[#111827] dark:border-[#BEF264] flex flex-col md:flex-row items-start md:items-center justify-between gap-5"
          >
            <div className="flex items-center gap-4 min-w-0 w-full md:w-auto max-w-full">
              {result.previewDataUrl && (
                <img
                  src={result.previewDataUrl}
                  alt="Converted A4 page 1 preview"
                  referrerPolicy="no-referrer"
                  className="w-20 sm:w-24 aspect-[210/297] object-contain rounded-md border-[1.5px] border-[#111827] bg-white shadow-[2px_2px_0px_#111827] shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#111827] dark:text-[#BEF264]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Print-Ready A4 PDF Generated!</span>
                </div>
                <p className="font-mono-num text-sm font-bold text-[#111827] dark:text-[#F8FAFC] mt-0.5">
                  {result.sourceSlidesIncluded} slides → {result.outputPages} A4 Pages ({slidesPerPage}-Up{' '}
                  {mode === 'grayscale' ? 'B&W Grayscale' : 'Original Colour'})
                  {result.skippedFluffCount > 0 && ` · ${result.skippedFluffCount} fluff trimmed`}
                </p>
                <p className="text-xs text-[#4B5563] dark:text-[#94A3B8] truncate mt-0.5">
                  {result.fileName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <button
                type="button"
                onClick={handleDownloadFree}
                className="flex-1 md:flex-initial tactile-btn px-4 py-3 rounded-xl bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download PDF (₹0)
              </button>
              <button
                type="button"
                onClick={(e) => {
                  triggerEmojiBurst(e, ['📚', '📦', '🚀', '🔥', '⚡']);
                  onSendToBuilder({
                    blob: result.blob,
                    pageCount: result.outputPages,
                    fileName: result.fileName,
                  });
                }}
                className="flex-1 md:flex-initial tactile-btn px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                Order Prints Now
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
