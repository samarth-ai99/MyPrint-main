import type { Auth, DecodedIdToken } from 'firebase-admin/auth';
import { getAdminAuth, getAdminFirestore, getAdminStorageBucket } from './firebaseAdmin.ts';

export const ADMIN_EMAIL = 'samarth.special90@gmail.com';
export const PDF_DOWNLOAD_URL_TTL_MS = 120_000;

const ORDER_ID_RE = /^MP-[A-Z0-9-]{4,64}$/;
const STORAGE_PATH_RE =
  /^print-orders\/([A-Za-z0-9_-]+\/)?MP-[A-Z0-9-]{4,64}\/[A-Za-z0-9._-]+\.pdf$/;

export interface PdfDownloadResult {
  status: number;
  body: Record<string, unknown>;
}

interface OrderData {
  userId?: unknown;
  pdfStoragePath?: unknown;
  pdfDownloadUrl?: unknown;
  pdfFileName?: unknown;
}

function isSafeStoragePath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 300 &&
    !value.includes('..') &&
    STORAGE_PATH_RE.test(value)
  );
}

function storagePathFromLegacyUrl(raw: unknown, bucketName: string): string | null {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.hostname !== 'firebasestorage.googleapis.com') {
      return null;
    }
    const marker = `/v0/b/${bucketName}/o/`;
    if (!url.pathname.startsWith(marker)) return null;
    const encodedPath = url.pathname.slice(marker.length);
    const decodedPath = decodeURIComponent(encodedPath);
    return isSafeStoragePath(decodedPath) ? decodedPath : null;
  } catch {
    return null;
  }
}

function resolveStoragePath(order: OrderData, bucketName: string): string | null {
  if (isSafeStoragePath(order.pdfStoragePath)) return order.pdfStoragePath;
  return storagePathFromLegacyUrl(order.pdfDownloadUrl, bucketName);
}

function isOwnedStoragePath(storagePath: string, orderId: string, uid: string): boolean {
  // New uploads are scoped to the signed-in uploader's UID. Pre-migration
  // uploads used print-orders/{orderId}/{file}; that form is tied to the
  // order document itself and remains readable only by its owner/admin.
  return (
    storagePath.startsWith(`print-orders/${uid}/`) ||
    storagePath.startsWith(`print-orders/${orderId}/`)
  );
}

function sanitizeDownloadFileName(raw: unknown, fallback: string): string {
  const candidate = typeof raw === 'string' && raw.trim() ? raw : fallback;
  const cleaned = candidate
    .replace(/[\r\n"\\/]/g, '_')
    .replace(/[^\x20-\x7E]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  const base = cleaned || 'myprint-order.pdf';
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

function isVerifiedAdmin(token: DecodedIdToken): boolean {
  return (
    token.email_verified === true &&
    typeof token.email === 'string' &&
    token.email.toLowerCase() === ADMIN_EMAIL
  );
}

export async function createPdfDownloadResponse(params: {
  orderId: string;
  idToken: string | null;
}): Promise<PdfDownloadResult> {
  if (!params.idToken) {
    return {
      status: 401,
      body: { error: 'Sign in is required to download this PDF.' },
    };
  }

  if (!ORDER_ID_RE.test(params.orderId)) {
    return { status: 400, body: { error: 'Invalid order ID.' } };
  }

  let adminAuth: Auth;
  try {
    adminAuth = getAdminAuth();
  } catch (err) {
    console.error(
      'PDF download auth is not configured:',
      err instanceof Error ? err.name : 'Unknown error'
    );
    return {
      status: 500,
      body: { error: 'PDF downloads are temporarily unavailable.' },
    };
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth.verifyIdToken(params.idToken);
  } catch {
    return {
      status: 401,
      body: { error: 'Your sign-in has expired. Please sign in again.' },
    };
  }

  try {
    const snap = await getAdminFirestore().collection('orders').doc(params.orderId).get();
    if (!snap.exists) {
      return { status: 404, body: { error: 'Order not found.' } };
    }

    const order = (snap.data() ?? {}) as OrderData;
    const isOwner =
      typeof order.userId === 'string' && order.userId === decoded.uid;
    const isAdmin = isVerifiedAdmin(decoded);

    // Guest orders use a local guest_* actor id, not a Firebase UID. They are
    // intentionally admin-only for PDF downloads in this phase.
    if (!isOwner && !isAdmin) {
      return { status: 404, body: { error: 'Order not found.' } };
    }

    const bucket = getAdminStorageBucket();
    const storagePath = resolveStoragePath(order, bucket.name);
    if (!storagePath) {
      return {
        status: 404,
        body: { error: 'No downloadable PDF is attached to this order.' },
      };
    }

    // A client-writable order document must never let an owner point the
    // download endpoint at another customer's object.
    if (!isAdmin && !isOwnedStoragePath(storagePath, params.orderId, decoded.uid)) {
      return { status: 404, body: { error: 'Order not found.' } };
    }

    const fileName = sanitizeDownloadFileName(order.pdfFileName, `${params.orderId}.pdf`);
    const expiresAt = Date.now() + PDF_DOWNLOAD_URL_TTL_MS;

    const [url] = await bucket.file(storagePath).getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: expiresAt,
      responseDisposition: `attachment; filename="${fileName}"`,
    });

    return {
      status: 200,
      body: {
        url,
        expiresAt: new Date(expiresAt).toISOString(),
        fileName,
      },
    };
  } catch (err) {
    console.error(
      'PDF download authorization failed:',
      err instanceof Error ? err.name : 'Unknown error'
    );
    return {
      status: 500,
      body: { error: 'Could not prepare the PDF download. Please try again.' },
    };
  }
}
