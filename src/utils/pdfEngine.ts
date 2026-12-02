import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

// Configure matching worker URL (bundled Vite asset with exact CDN fallback)
pdfjsLib.GlobalWorkerOptions.workerSrc =
  pdfWorkerUrl ||
  `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

export type SlideGridLayout = 1 | 2 | 3 | 4;
export type ConversionMode = 'grayscale' | 'original';

export interface ConversionOptions {
  mode: ConversionMode;
  slidesPerPage: SlideGridLayout;
  skipFluffSlides: boolean;
}

export interface ConversionProgress {
  fileIndex: number;
  totalFiles: number;
  fileName: string;
  processedSlides: number;
  totalOutputPages: number;
  percent: number;
  statusText: string;
}

export interface ConversionResult {
  blob: Blob;
  outputPages: number;
  sourceSlidesIncluded: number;
  skippedFluffCount: number;
  fileName: string;
  previewDataUrl: string | null;
}

export class ConversionCancelledError extends Error {
  constructor() {
    super('Conversion cancelled.');
    this.name = 'ConversionCancelledError';
  }
}

// Exact A4 portrait geometry (points) matching reference 3-up converted PDF:
// 2mm outer margin (5.6693pt), 1mm inter-slide gap (2.8346pt), 0.85pt solid black slide border.
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const OUTER_MARGIN_PT = 5.6693; // 2mm
const SLIDE_GAP_PT = 2.8346; // 1mm
const SLIDE_BORDER_PT = 0.85;

// High-speed render settings: scale 1.65 with parallel 4-page batching & safe mobile pixel cap
const RENDER_SCALE = 1.65;
const PARALLEL_BATCH_SIZE = 4;
const MAX_CANVAS_DIM = 1800;

/**
 * Pure Print-Ready Grayscale Conversion (Rec.601 Luminance):
 * Produces clean black & white lecture slides with crisp formulas and diagrams.
 */
function applyPrintGrayscale(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
  }

  ctx.putImageData(imageData, 0, 0);
}

function getSlotRects(
  grid: SlideGridLayout,
  pageWidth: number,
  pageHeight: number
): Array<{ x: number; y: number; w: number; h: number }> {
  const marginX = OUTER_MARGIN_PT;
  const marginTop = OUTER_MARGIN_PT;
  const marginBottom = OUTER_MARGIN_PT;
  const gap = SLIDE_GAP_PT;
  const usableW = pageWidth - marginX * 2;
  const usableH = pageHeight - marginTop - marginBottom;

  if (grid === 1) {
    return [{ x: marginX, y: marginBottom, w: usableW, h: usableH }];
  }
  if (grid === 2) {
    const slotH = (usableH - gap) / 2;
    return [
      { x: marginX, y: marginBottom + slotH + gap, w: usableW, h: slotH },
      { x: marginX, y: marginBottom, w: usableW, h: slotH },
    ];
  }
  if (grid === 3) {
    const slotH = (usableH - gap * 2) / 3;
    return [
      { x: marginX, y: marginBottom + (slotH + gap) * 2, w: usableW, h: slotH },
      { x: marginX, y: marginBottom + slotH + gap, w: usableW, h: slotH },
      { x: marginX, y: marginBottom, w: usableW, h: slotH },
    ];
  }
  // 4 slides/page -> 2x2 grid
  const slotW = (usableW - gap) / 2;
  const slotH = (usableH - gap) / 2;
  return [
    { x: marginX, y: marginBottom + slotH + gap, w: slotW, h: slotH },
    { x: marginX + slotW + gap, y: marginBottom + slotH + gap, w: slotW, h: slotH },
    { x: marginX, y: marginBottom, w: slotW, h: slotH },
    { x: marginX + slotW + gap, y: marginBottom, w: slotW, h: slotH },
  ];
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.85): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Canvas encoding failed.'));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      'image/jpeg',
      quality
    );
  });
}

interface CanvasWorkerSlot {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/**
 * High-speed parallel 4-page batch PDF slide converter & A4 n-up merger.
 * Renders up to 4 slides concurrently at scale = 1.65 onto a bounded 4-canvas pool,
 * immediately calls page.cleanup() on every page and pdfDoc.cleanup()/loadingTask.destroy()
 * on every file so Android memory stays rock-solid while cutting conversion time sharply.
 */
export async function convertAndMergePdfs(
  files: File[],
  options: ConversionOptions,
  onProgress?: (progress: ConversionProgress) => void,
  signal?: AbortSignal
): Promise<ConversionResult> {
  if (!files.length) {
    throw new Error('Please drop at least 1 PDF file.');
  }
  if (signal?.aborted) {
    throw new ConversionCancelledError();
  }

  const outputPdf = await PDFDocument.create();

  // Bounded pool of 4 reusable canvases for parallel 4-page batching
  const workerPool: CanvasWorkerSlot[] = [];
  for (let i = 0; i < PARALLEL_BATCH_SIZE; i++) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Browser canvas context is unavailable.');
    }
    workerPool.push({ canvas, ctx });
  }

  // Lightweight A4 Page-1 preview canvas so student sees the exact full A4 n-up sheet
  const previewScale = 0.62;
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = Math.round(A4_WIDTH * previewScale);
  previewCanvas.height = Math.round(A4_HEIGHT * previewScale);
  const previewCtx = previewCanvas.getContext('2d');
  if (previewCtx) {
    previewCtx.fillStyle = '#FFFFFF';
    previewCtx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
  }

  const slotRects = getSlotRects(options.slidesPerPage, A4_WIDTH, A4_HEIGHT);
  let currentSheet = outputPdf.addPage([A4_WIDTH, A4_HEIGHT]);
  let slotCursor = 0;
  let processedSlides = 0;
  let skippedFluffCount = 0;

  try {
    for (let fIdx = 0; fIdx < files.length; fIdx++) {
      if (signal?.aborted) {
        throw new ConversionCancelledError();
      }
      const file = files[fIdx];
      onProgress?.({
        fileIndex: fIdx + 1,
        totalFiles: files.length,
        fileName: file.name,
        processedSlides,
        totalOutputPages: outputPdf.getPageCount(),
        percent: Math.round((fIdx / files.length) * 100),
        statusText: `Processing File ${fIdx + 1} of ${files.length}...`,
      });

      const rawBytes = new Uint8Array(await file.arrayBuffer());
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const loadingTask = pdfjsLib.getDocument({
        data: rawBytes,
        wasmUrl: `${origin}/pdfjs-wasm/`,
        standardFontDataUrl: `${origin}/pdfjs-fonts/`,
        useSystemFonts: true,
        disableAutoFetch: true,
        disableStream: true,
      });
      const pdfDoc = await loadingTask.promise;

      try {
        const numPages = pdfDoc.numPages;
        let startPage = 1;
        let endPage = numPages;

        if (options.skipFluffSlides && numPages >= 3) {
          startPage = 2;
          endPage = numPages - 1;
          skippedFluffCount += 2;
        } else if (options.skipFluffSlides && numPages === 2) {
          endPage = 1;
          skippedFluffCount += 1;
        }

        const totalInFile = Math.max(1, endPage - startPage + 1);

        // Process in parallel 4-page batches for fast rendering + bounded Android RAM
        for (let batchStart = startPage; batchStart <= endPage; batchStart += PARALLEL_BATCH_SIZE) {
          if (signal?.aborted) {
            throw new ConversionCancelledError();
          }

          const batchPageNums: number[] = [];
          for (
            let p = batchStart;
            p < batchStart + PARALLEL_BATCH_SIZE && p <= endPage;
            p++
          ) {
            batchPageNums.push(p);
          }

          const jpegQuality = processedSlides >= 250 ? 0.78 : 0.85;

          // Render up to 4 pages in parallel onto dedicated worker canvases
          const batchRendered = await Promise.all(
            batchPageNums.map(async (pageNum, slotIdx) => {
              const worker = workerPool[slotIdx];
              const page = await pdfDoc.getPage(pageNum);
              try {
                if (signal?.aborted) {
                  throw new ConversionCancelledError();
                }

                const rawVp = page.getViewport({ scale: 1 });
                const maxDim = Math.max(rawVp.width, rawVp.height);
                const safeScale = Math.min(RENDER_SCALE, MAX_CANVAS_DIM / Math.max(1, maxDim));
                const viewport = page.getViewport({ scale: safeScale });

                worker.canvas.width = Math.max(1, Math.floor(viewport.width));
                worker.canvas.height = Math.max(1, Math.floor(viewport.height));
                worker.ctx.fillStyle = '#FFFFFF';
                worker.ctx.fillRect(0, 0, worker.canvas.width, worker.canvas.height);

                await page.render({
                  canvasContext: worker.ctx,
                  viewport,
                  canvas: worker.canvas,
                }).promise;

                if (signal?.aborted) {
                  throw new ConversionCancelledError();
                }

                if (options.mode === 'grayscale') {
                  applyPrintGrayscale(worker.ctx, worker.canvas.width, worker.canvas.height);
                }

                const jpgBytes = await canvasToJpegBytes(worker.canvas, jpegQuality);
                return { pageNum, jpgBytes, worker };
              } finally {
                page.cleanup();
              }
            })
          );

          if (signal?.aborted) {
            throw new ConversionCancelledError();
          }

          // Embed the 4 rendered slides in strict sequential order onto A4 sheets
          for (const rendered of batchRendered) {
            const embeddedImg = await outputPdf.embedJpg(rendered.jpgBytes);

            if (slotCursor >= slotRects.length) {
              currentSheet = outputPdf.addPage([A4_WIDTH, A4_HEIGHT]);
              slotCursor = 0;
            }

            const slot = slotRects[slotCursor];
            const imgAspect = embeddedImg.width / embeddedImg.height;
            const slotAspect = slot.w / slot.h;
            let drawW = slot.w;
            let drawH = slot.h;
            if (imgAspect > slotAspect) {
              drawH = slot.w / imgAspect;
            } else {
              drawW = slot.h * imgAspect;
            }
            const drawX = slot.x + (slot.w - drawW) / 2;
            const drawY = slot.y + (slot.h - drawH) / 2;

            currentSheet.drawImage(embeddedImg, {
              x: drawX,
              y: drawY,
              width: drawW,
              height: drawH,
            });

            // Crisp 0.85pt solid black slide border
            currentSheet.drawRectangle({
              x: drawX,
              y: drawY,
              width: drawW,
              height: drawH,
              borderColor: rgb(0, 0, 0),
              borderWidth: SLIDE_BORDER_PT,
            });

            // Composite onto A4 Page-1 preview canvas while still on page 1
            if (outputPdf.getPageCount() === 1 && previewCtx) {
              const px = drawX * previewScale;
              const py = (A4_HEIGHT - drawY - drawH) * previewScale;
              const pw = drawW * previewScale;
              const ph = drawH * previewScale;
              previewCtx.drawImage(rendered.worker.canvas, px, py, pw, ph);
              previewCtx.strokeStyle = '#000000';
              previewCtx.lineWidth = Math.max(0.75, SLIDE_BORDER_PT * previewScale);
              previewCtx.strokeRect(px, py, pw, ph);
            }

            // Release canvas bitmap memory immediately after compositing
            rendered.worker.canvas.width = 1;
            rendered.worker.canvas.height = 1;

            slotCursor++;
            processedSlides++;
          }

          const lastInBatch = batchPageNums[batchPageNums.length - 1];
          const fileFrac = (lastInBatch - startPage + 1) / totalInFile;
          const overallPct = Math.min(
            99,
            Math.round(((fIdx + fileFrac) / files.length) * 100)
          );
          onProgress?.({
            fileIndex: fIdx + 1,
            totalFiles: files.length,
            fileName: file.name,
            processedSlides,
            totalOutputPages: outputPdf.getPageCount(),
            percent: overallPct,
            statusText: `Processing File ${fIdx + 1} of ${files.length} (Slide ${lastInBatch}/${numPages})...`,
          });

          // Yield once per 4-page batch so progress bar animates smoothly without UI freeze
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      } finally {
        await pdfDoc.cleanup();
        await loadingTask.destroy();
      }
    }

    const pages = outputPdf.getPages();
    const savedBytes = await outputPdf.save();
    const blob = new Blob([new Uint8Array(savedBytes)], { type: 'application/pdf' });
    const baseName =
      files.length === 1
        ? files[0].name.replace(/\.pdf$/i, '')
        : `myprint-lol-${files.length}-Files`;
    const outFileName = `${baseName} - converted.pdf`;
    const previewDataUrl =
      processedSlides > 0 ? previewCanvas.toDataURL('image/jpeg', 0.85) : null;

    onProgress?.({
      fileIndex: files.length,
      totalFiles: files.length,
      fileName: outFileName,
      processedSlides,
      totalOutputPages: pages.length,
      percent: 100,
      statusText: 'Converted PDF Ready!',
    });

    return {
      blob,
      outputPages: pages.length,
      sourceSlidesIncluded: processedSlides,
      skippedFluffCount,
      fileName: outFileName,
      previewDataUrl,
    };
  } finally {
    for (const slot of workerPool) {
      slot.canvas.width = 1;
      slot.canvas.height = 1;
    }
    previewCanvas.width = 1;
    previewCanvas.height = 1;
  }
}

/**
 * Instant PDF Page Counter (< 100ms, zero pixel rendering)
 */
export async function countPdfPagesFast(file: File): Promise<number> {
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return doc.getPageCount();
}

/**
 * Merges ready-to-print PDFs with optional maxPageLimit trimming (e.g., 1-300)
 */
export async function mergeReadyPdfs(
  sources: Array<{ file?: File; blob?: Blob }>,
  maxPageLimit?: number
): Promise<{ blob: Blob; totalPages: number }> {
  const merged = await PDFDocument.create();
  let remaining = maxPageLimit && maxPageLimit > 0 ? maxPageLimit : Number.POSITIVE_INFINITY;

  for (const src of sources) {
    if (remaining <= 0) break;
    const raw = src.file
      ? await src.file.arrayBuffer()
      : src.blob
        ? await src.blob.arrayBuffer()
        : null;
    if (!raw) continue;

    const doc = await PDFDocument.load(raw, { ignoreEncryption: true });
    const count = Math.min(doc.getPageCount(), remaining);
    const indices = Array.from({ length: count }, (_, i) => i);
    const copied = await merged.copyPages(doc, indices);
    copied.forEach((p) => merged.addPage(p));
    remaining -= count;
  }

  const outBytes = await merged.save();
  return {
    blob: new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }),
    totalPages: merged.getPageCount(),
  };
}

/**
 * Generates a lightweight generic print-order cover sheet PDF when a user checks out
 * directly from a Print Pack preset without attaching a file yet.
 */
export async function generateGenericOrderSpecPdf(
  orderId: string,
  totalPages: number
): Promise<File> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const page = doc.addPage([A4_WIDTH, A4_HEIGHT]);
  page.drawRectangle({
    x: 36,
    y: 36,
    width: A4_WIDTH - 72,
    height: A4_HEIGHT - 72,
    borderColor: rgb(0.07, 0.09, 0.15),
    borderWidth: 2,
  });

  page.drawText('myprint.lol - Print Order Spec Sheet', {
    x: 64,
    y: A4_HEIGHT - 110,
    size: 22,
    font: bold,
    color: rgb(0.07, 0.09, 0.15),
  });

  page.drawText(`Order ID: ${orderId}`, {
    x: 64,
    y: A4_HEIGHT - 155,
    size: 14,
    font: regular,
    color: rgb(0.2, 0.25, 0.33),
  });

  page.drawText(`Reserved Print Pack Volume: ${totalPages} A4 Pages`, {
    x: 64,
    y: A4_HEIGHT - 185,
    size: 14,
    font: regular,
    color: rgb(0.2, 0.25, 0.33),
  });

  page.drawText('Study notes / lecture slides file to be confirmed by customer if uploaded separately.', {
    x: 64,
    y: A4_HEIGHT - 225,
    size: 12,
    font: regular,
    color: rgb(0.35, 0.4, 0.48),
  });

  const pdfBytes = await doc.save();
  return new File([new Uint8Array(pdfBytes)], `${orderId}-Study-Notes-Spec.pdf`, {
    type: 'application/pdf',
  });
}
