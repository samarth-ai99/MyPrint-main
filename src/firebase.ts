import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInAnonymously,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  AdminOrderStatus,
  OrderStage,
  PrintClubOrder,
  PublicTrackingDoc,
  UserProfileData,
} from './types/order';

export const ADMIN_EMAIL = 'samarth.special90@gmail.com';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);

const UPLOAD_APP_NAME = 'myprint-pdf-upload';
let uploadAuthPromise: Promise<Auth> | null = null;

function getUploadApp() {
  const existing = getApps().find((candidate) => candidate.name === UPLOAD_APP_NAME);
  return existing ?? initializeApp(firebaseConfig, UPLOAD_APP_NAME);
}

function getUploadAuth(): Auth {
  return getAuth(getUploadApp());
}

/**
 * Guests get a separate anonymous Firebase identity only for Storage writes.
 * The main app's optional Google session and the order's guest_* actor id
 * remain unchanged.
 */
async function getPdfUploadSession(): Promise<{
  uid: string;
  uploadStorage: ReturnType<typeof getStorage>;
}> {
  if (auth.currentUser) {
    return { uid: auth.currentUser.uid, uploadStorage: storage };
  }

  if (!uploadAuthPromise) {
    uploadAuthPromise = (async () => {
      const uploadAuth = getUploadAuth();
      if (!uploadAuth.currentUser) {
        await signInAnonymously(uploadAuth);
      }
      if (!uploadAuth.currentUser) {
        throw new Error('Could not start a secure PDF upload session.');
      }
      return uploadAuth;
    })().catch((err) => {
      uploadAuthPromise = null;
      throw err;
    });
  }

  const uploadAuth = await uploadAuthPromise;
  if (!uploadAuth.currentUser) {
    throw new Error('Could not start a secure PDF upload session.');
  }
  return {
    uid: uploadAuth.currentUser.uid,
    uploadStorage: getStorage(uploadAuth.app),
  };
}

export function sanitizePdfFileName(fileName: string): string {
  const withoutExtension = fileName
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.+/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 80);
  return `${withoutExtension || 'print-ready'}.pdf`;
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'publicTracking', 'connection_health_check'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function isAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.email &&
      user.emailVerified &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function hashPhoneNumber(rawPhone: string): Promise<string> {
  const normalized = rawPhone.replace(/\D/g, '').slice(-10);
  const encoded = new TextEncoder().encode(`printclub_phone_v1:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function checkFirstOrderEligibility(
  uid: string | null,
  rawPhone: string
): Promise<{ eligible: boolean; reason?: string }> {
  const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);

  // Check UID previous orders if signed in
  if (uid) {
    try {
      const userOrdersQuery = query(
        collection(db, 'orders'),
        where('userId', '==', uid),
        limit(1)
      );
      const snap = await getDocs(userOrdersQuery);
      if (!snap.empty) {
        return {
          eligible: false,
          reason: 'FIRST10 already redeemed on this account.',
        };
      }
    } catch (error) {
      // Do not crash checkout form on transient read failure; log structured error
      console.warn('Could not verify UID order history:', error);
    }
  }

  // Check hashed delivery phone for both guests and signed-in users when valid 10-digit Indian phone
  if (/^[6-9][0-9]{9}$/.test(cleanPhone)) {
    try {
      const phoneHash = await hashPhoneNumber(cleanPhone);
      const phoneDoc = await getDoc(doc(db, 'usedPhones', phoneHash));
      if (phoneDoc.exists()) {
        return {
          eligible: false,
          reason: 'FIRST10 already redeemed on this delivery phone number.',
        };
      }
    } catch (error) {
      console.warn('Could not verify phone FIRST10 history:', error);
    }
  }

  return { eligible: true };
}

export async function fetchUserProfile(uid: string): Promise<UserProfileData | null> {
  if (!uid) return null;
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfileData;
  } catch (error) {
    console.warn(`Could not read profile at ${path}:`, error);
    return null;
  }
}

export async function saveUserProfile(
  uid: string,
  profile: Omit<UserProfileData, 'uid' | 'updatedAt'>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await setDoc(doc(db, 'users', uid), {
      uid,
      displayName: profile.displayName.trim().slice(0, 100),
      phone: profile.phone.replace(/\D/g, '').slice(0, 10),
      addressLine: profile.addressLine.trim().slice(0, 300),
      city: profile.city.trim().slice(0, 80),
      state: profile.state.trim().slice(0, 80),
      pincode: profile.pincode.replace(/\D/g, '').slice(0, 6),
      avatarEmoji: profile.avatarEmoji,
      photoDataUrl: profile.photoDataUrl.slice(0, 120000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function uploadPrintReadyPdf(
  pdfBlob: Blob,
  orderId: string,
  fileName: string
): Promise<string> {
  if (!/^MP-[A-Z0-9-]{4,64}$/.test(orderId)) {
    throw new Error('Invalid order reference for PDF upload.');
  }
  if (pdfBlob.size <= 0 || pdfBlob.size > 60 * 1024 * 1024) {
    throw new Error('Each print-ready PDF must be smaller than 60 MB.');
  }

  const safeName = sanitizePdfFileName(fileName);
  let session: Awaited<ReturnType<typeof getPdfUploadSession>>;
  try {
    session = await getPdfUploadSession();
  } catch (err) {
    console.warn('Firebase upload session failed:', err);
    throw new Error(
      'Could not upload the print-ready PDF. Checkout was not started and you have not been charged.'
    );
  }

  const { uid: uploadUid, uploadStorage } = session;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uploadUid)) {
    throw new Error('Could not prepare the secure PDF upload path.');
  }

  const storagePath = `print-orders/${uploadUid}/${orderId}/${safeName}`;
  try {
    await uploadBytes(ref(uploadStorage, storagePath), pdfBlob, {
      contentType: 'application/pdf',
      cacheControl: 'private, max-age=0',
    });
  } catch (err) {
    console.warn('Firebase Storage upload failed:', err);
    throw new Error(
      'Could not upload the print-ready PDF. Checkout was not started and you have not been charged.'
    );
  }

  return storagePath;
}

export async function saveVerifiedOrdersToFirestore(
  orders: Array<Omit<PrintClubOrder, 'createdAt' | 'updatedAt'>>,
  options?: { skipUsedPhoneWrite?: boolean }
): Promise<void> {
  if (orders.length === 0) return;

  const batch = writeBatch(db);
  const nowTs = serverTimestamp();

  for (const order of orders) {
    const orderRef = doc(db, 'orders', order.orderId);
    const trackingRef = doc(db, 'publicTracking', order.orderId);

    batch.set(orderRef, {
      ...order,
      createdAt: nowTs,
      updatedAt: nowTs,
    });

    batch.set(trackingRef, {
      orderId: order.orderId,
      userId: order.userId,
      status: order.status,
      adminStatus: order.adminStatus,
      trackingId: order.trackingId,
      totalPages: order.totalPages,
      volumes: order.volumes,
      gsmLabel: order.gsmLabel,
      bindingSpec: order.bindingSpec,
      city: order.city,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
  }

  // Record hashed phone for FIRST10 deduplication if not already present
  if (!options?.skipUsedPhoneWrite) {
    const firstOrder = orders[0];
    const usedPhoneRef = doc(db, 'usedPhones', firstOrder.phoneHash);
    let phoneAlreadyExists = false;
    try {
      const existingPhone = await getDoc(usedPhoneRef);
      phoneAlreadyExists = existingPhone.exists();
    } catch {
      phoneAlreadyExists = false;
    }

    if (!phoneAlreadyExists) {
      batch.set(usedPhoneRef, {
        phoneHash: firstOrder.phoneHash,
        firstOrderId: firstOrder.orderId,
        usedByUid: firstOrder.userId,
        createdAt: nowTs,
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orders[0].orderId}`);
  }
}

export async function saveVerifiedOrderToFirestore(
  order: Omit<PrintClubOrder, 'createdAt' | 'updatedAt'>,
  options?: { skipUsedPhoneWrite?: boolean }
): Promise<void> {
  return saveVerifiedOrdersToFirestore([order], options);
}

export async function fetchPublicTrackingById(
  orderId: string
): Promise<PublicTrackingDoc | null> {
  const cleanId = orderId.trim();
  if (!/^[a-zA-Z0-9_\-]{3,64}$/.test(cleanId)) {
    return null;
  }
  const path = `publicTracking/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'publicTracking', cleanId));
    if (!snap.exists()) return null;
    return snap.data() as PublicTrackingDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateOrderFulfillmentStatus(params: {
  orderId: string;
  status: OrderStage;
  adminStatus: AdminOrderStatus;
  trackingId: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const nowTs = serverTimestamp();
  const cleanTracking = params.trackingId.trim().slice(0, 80);

  batch.update(doc(db, 'orders', params.orderId), {
    status: params.status,
    adminStatus: params.adminStatus,
    trackingId: cleanTracking,
    updatedAt: nowTs,
  });

  batch.update(doc(db, 'publicTracking', params.orderId), {
    status: params.status,
    adminStatus: params.adminStatus,
    trackingId: cleanTracking,
    updatedAt: nowTs,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${params.orderId}`);
  }
}
