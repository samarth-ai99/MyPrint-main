import type { CartBookletItem, UploadedPdfItem } from '../types/order';
import type { BindingType, PrintMode, SeparatorOption, StapleCount } from './pricing';
import type { DeliveryFormState } from '../components/PrintPacksAndBuilder';

/**
 * Checkout-in-progress persistence.
 *
 * Small metadata (booklets, address, builder options) goes to localStorage so
 * every keystroke is cheap. PDF bytes go to IndexedDB and are only re-written
 * when the attached files actually change, because a single upload can be
 * tens of megabytes.
 */

export interface BuilderSnapshot {
  totalPages: number;
  printMode: PrintMode;
  bindingType: BindingType;
  stapleCount: StapleCount;
  separatorOption: SeparatorOption;
  trimLimitPages: number | null;
  activePdfLabel: string;
  convertedBlob: Blob | null;
  uploadedItems: UploadedPdfItem[];
}

export interface CartSnapshot {
  cartItems: CartBookletItem[];
  delivery: DeliveryFormState;
  builder: BuilderSnapshot;
}

const META_KEY = 'myprint_cart_v1';
const DB_NAME = 'myprint_cart_pdfs';
const DB_VERSION = 1;
const STORE_NAME = 'pdfs';
const BLOBS_KEY = 'active';
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

type StoredUpload = Pick<
  UploadedPdfItem,
  'id' | 'name' | 'pageCount' | 'included' | 'sizeBytes'
>;

type StoredCartItem = Omit<CartBookletItem, 'convertedBlob' | 'uploadedItems'> & {
  uploadedItems: StoredUpload[];
};

interface StoredMeta {
  cartItems: StoredCartItem[];
  delivery: DeliveryFormState;
  builder: Omit<BuilderSnapshot, 'convertedBlob' | 'uploadedItems'> & {
    uploadedItems: StoredUpload[];
  };
  savedAt: number;
}

/** True when at least one attached PDF still has bytes we can send to the press. */
export function hasPrintablePdf(
  convertedBlob: Blob | null,
  uploadedItems: UploadedPdfItem[]
): boolean {
  return Boolean(
    convertedBlob || uploadedItems.some((item) => item.included && (item.blob || item.file))
  );
}

export function cartItemHasPdf(item: CartBookletItem): boolean {
  return hasPrintablePdf(item.convertedBlob, item.uploadedItems);
}

function bytesOf(item: UploadedPdfItem): Blob | null {
  return item.blob ?? item.file ?? null;
}

function toStoredUpload(item: UploadedPdfItem): StoredUpload {
  return {
    id: item.id,
    name: item.name,
    pageCount: item.pageCount,
    included: item.included,
    sizeBytes: item.sizeBytes,
  };
}

function toStoredCartItem(item: CartBookletItem): StoredCartItem {
  return {
    id: item.id,
    label: item.label,
    totalPages: item.totalPages,
    printMode: item.printMode,
    bindingType: item.bindingType,
    stapleCount: item.stapleCount,
    separatorOption: item.separatorOption,
    trimLimitPages: item.trimLimitPages,
    addedAt: item.addedAt,
    uploadedItems: item.uploadedItems.map(toStoredUpload),
  };
}

function collectBlobs(snapshot: CartSnapshot): Record<string, Blob> {
  const blobs: Record<string, Blob> = {};

  for (const item of snapshot.cartItems) {
    if (item.convertedBlob) {
      blobs[`conv:${item.id}`] = item.convertedBlob;
    }
    for (const upload of item.uploadedItems) {
      const bytes = bytesOf(upload);
      if (bytes) {
        blobs[`up:${upload.id}`] = bytes;
      }
    }
  }

  if (snapshot.builder.convertedBlob) {
    blobs['conv:builder'] = snapshot.builder.convertedBlob;
  }
  for (const upload of snapshot.builder.uploadedItems) {
    const bytes = bytesOf(upload);
    if (bytes) {
      blobs[`up:${upload.id}`] = bytes;
    }
  }

  return blobs;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open the PDF store'));
  });
}

async function writeBlobRecord(blobs: Record<string, Blob>): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(blobs, BLOBS_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not store the PDFs'));
      tx.onabort = () => reject(tx.error ?? new Error('Could not store the PDFs'));
    });
  } finally {
    db.close();
  }
}

async function readBlobRecord(): Promise<Record<string, Blob>> {
  try {
    const db = await openDb();
    try {
      const record = await new Promise<Record<string, Blob> | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const request = tx.objectStore(STORE_NAME).get(BLOBS_KEY);
        request.onsuccess = () => resolve(request.result as Record<string, Blob> | undefined);
        request.onerror = () => reject(request.error ?? new Error('Could not read the PDFs'));
      });
      return record ?? {};
    } finally {
      db.close();
    }
  } catch {
    return {};
  }
}

async function deleteBlobRecord(): Promise<void> {
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(BLOBS_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
    } finally {
      db.close();
    }
  } catch {
    // Nothing stored, nothing to delete.
  }
}

export function saveCartSnapshot(
  snapshot: CartSnapshot,
  options?: { writeMeta?: boolean; writePdfs?: boolean }
): void {
  const { writeMeta = true, writePdfs = true } = options ?? {};

  if (writeMeta) {
    try {
      const meta: StoredMeta = {
        cartItems: snapshot.cartItems.map(toStoredCartItem),
        delivery: snapshot.delivery,
        builder: {
          totalPages: snapshot.builder.totalPages,
          printMode: snapshot.builder.printMode,
          bindingType: snapshot.builder.bindingType,
          stapleCount: snapshot.builder.stapleCount,
          separatorOption: snapshot.builder.separatorOption,
          trimLimitPages: snapshot.builder.trimLimitPages,
          activePdfLabel: snapshot.builder.activePdfLabel,
          uploadedItems: snapshot.builder.uploadedItems.map(toStoredUpload),
        },
        savedAt: Date.now(),
      };
      window.localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch (err) {
      console.warn('Could not save the print cart to this device:', err);
    }
  }

  if (writePdfs) {
    void writeBlobRecord(collectBlobs(snapshot)).catch((err) => {
      // Quota exceeded or private-mode storage: the cart still survives, the
      // PDFs are reported as missing so nothing is printed without a file.
      console.warn('Could not save the attached PDFs to this device:', err);
    });
  }
}

export function clearCartSnapshot(): void {
  try {
    window.localStorage.removeItem(META_KEY);
  } catch {
    // Ignore: storage can be unavailable in private mode.
  }
  void deleteBlobRecord();
}

function asString(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : '';
}

function asPages(value: unknown): number {
  const num = Math.floor(Number(value));
  return Number.isFinite(num) ? Math.max(0, Math.min(5000, num)) : 0;
}

function restoreUpload(raw: unknown, blobs: Record<string, Blob>): UploadedPdfItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const id = asString(record.id, 120);
  if (!id) return null;
  return {
    id,
    name: asString(record.name, 160) || 'Attached PDF',
    pageCount: asPages(record.pageCount),
    included: record.included !== false,
    sizeBytes: Number(record.sizeBytes) || 0,
    blob: blobs[`up:${id}`] ?? undefined,
  };
}

export async function loadCartSnapshot(): Promise<CartSnapshot | null> {
  let meta: StoredMeta | null = null;
  try {
    const raw = window.localStorage.getItem(META_KEY);
    if (!raw) return null;
    meta = JSON.parse(raw) as StoredMeta;
  } catch {
    return null;
  }

  if (!meta || !Array.isArray(meta.cartItems)) return null;
  if (typeof meta.savedAt === 'number' && Date.now() - meta.savedAt > MAX_AGE_MS) {
    clearCartSnapshot();
    return null;
  }

  const blobs = await readBlobRecord();

  const cartItems: CartBookletItem[] = meta.cartItems
    .filter((item) => item && typeof item === 'object')
    .map((item, idx): CartBookletItem => {
      const id = asString(item.id, 120) || `restored-${idx + 1}`;
      const rawUploads = Array.isArray(item.uploadedItems) ? item.uploadedItems : [];
      return {
        id,
        label: asString(item.label, 120) || `Booklet ${idx + 1}`,
        totalPages: asPages(item.totalPages),
        printMode: item.printMode === 'duplex_medium' ? 'duplex_medium' : 'duplex_light',
        bindingType:
          item.bindingType === 'staple' || item.bindingType === 'loose'
            ? item.bindingType
            : 'spiral',
        stapleCount:
          item.stapleCount === 1 || item.stapleCount === 3 ? item.stapleCount : 2,
        separatorOption:
          item.separatorOption === 'front' || item.separatorOption === 'front_back'
            ? item.separatorOption
            : 'none',
        trimLimitPages: typeof item.trimLimitPages === 'number' ? item.trimLimitPages : null,
        convertedBlob: blobs[`conv:${id}`] ?? null,
        uploadedItems: rawUploads
          .map((upload) => restoreUpload(upload, blobs))
          .filter((upload): upload is UploadedPdfItem => Boolean(upload)),
        addedAt: typeof item.addedAt === 'number' ? item.addedAt : Date.now(),
      };
    });

  const rawDelivery = (meta.delivery ?? {}) as Partial<DeliveryFormState>;
  const rawBuilder = (meta.builder ?? {}) as Partial<StoredMeta['builder']>;

  return {
    cartItems,
    delivery: {
      customerName: asString(rawDelivery.customerName, 100),
      phone: asString(rawDelivery.phone, 10),
      addressLine: asString(rawDelivery.addressLine, 300),
      city: asString(rawDelivery.city, 80),
      state: asString(rawDelivery.state, 80),
      pincode: asString(rawDelivery.pincode, 6),
    },
    builder: {
      totalPages: asPages(rawBuilder.totalPages),
      printMode: rawBuilder.printMode === 'duplex_medium' ? 'duplex_medium' : 'duplex_light',
      bindingType:
        rawBuilder.bindingType === 'staple' || rawBuilder.bindingType === 'loose'
          ? rawBuilder.bindingType
          : 'spiral',
      stapleCount:
        rawBuilder.stapleCount === 1 || rawBuilder.stapleCount === 3
          ? rawBuilder.stapleCount
          : 2,
      separatorOption:
        rawBuilder.separatorOption === 'front' || rawBuilder.separatorOption === 'front_back'
          ? rawBuilder.separatorOption
          : 'none',
      trimLimitPages:
        typeof rawBuilder.trimLimitPages === 'number' ? rawBuilder.trimLimitPages : null,
      activePdfLabel:
        asString(rawBuilder.activePdfLabel, 120) || 'Study Notes & Lecture Slides',
      convertedBlob: blobs['conv:builder'] ?? null,
      uploadedItems: (Array.isArray(rawBuilder.uploadedItems) ? rawBuilder.uploadedItems : [])
        .map((upload) => restoreUpload(upload, blobs))
        .filter((upload): upload is UploadedPdfItem => Boolean(upload)),
    },
  };
}
