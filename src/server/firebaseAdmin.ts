import {
  cert,
  getApps,
  initializeApp,
  type App,
} from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// Read the shared public Firebase config through require so it works in both
// CommonJS and ESM Node runtimes without JSON import attributes.
const firebaseConfig = require('../../firebase-applet-config.json') as {
  storageBucket: string;
  firestoreDatabaseId: string;
};

const ADMIN_APP_NAME = 'myprint-server';
const DEFAULT_STORAGE_BUCKET = firebaseConfig.storageBucket;
const DEFAULT_FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

interface ParsedServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

function parseServiceAccount(raw: string | undefined): ParsedServiceAccount {
  if (!raw) {
    throw new Error('Firebase Admin credentials are not configured.');
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new Error('Firebase Admin credentials are invalid.');
  }

  const projectId = parsed.project_id;
  const clientEmail = parsed.client_email;
  const privateKey = parsed.private_key;

  if (
    typeof projectId !== 'string' ||
    typeof clientEmail !== 'string' ||
    typeof privateKey !== 'string' ||
    !projectId ||
    !clientEmail ||
    !privateKey
  ) {
    throw new Error('Firebase Admin credentials are incomplete.');
  }

  return {
    projectId,
    clientEmail,
    privateKey: privateKey.replace(/\\n/g, '\n'),
  };
}

export function getFirebaseAdminApp(): App {
  const existing = getApps().find((app) => app.name === ADMIN_APP_NAME);
  if (existing) return existing;

  const serviceAccount = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  const storageBucket =
    process.env.FIREBASE_STORAGE_BUCKET || DEFAULT_STORAGE_BUCKET;

  return initializeApp(
    {
      credential: cert({
        projectId: serviceAccount.projectId,
        clientEmail: serviceAccount.clientEmail,
        privateKey: serviceAccount.privateKey,
      }),
      projectId: serviceAccount.projectId,
      storageBucket,
    },
    ADMIN_APP_NAME
  );
}

export function getAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function getAdminFirestore(): Firestore {
  return getFirestore(
    getFirebaseAdminApp(),
    process.env.FIREBASE_FIRESTORE_DATABASE_ID || DEFAULT_FIRESTORE_DATABASE_ID
  );
}

export function getAdminStorageBucket() {
  const bucketName =
    process.env.FIREBASE_STORAGE_BUCKET || DEFAULT_STORAGE_BUCKET;
  return getStorage(getFirebaseAdminApp()).bucket(bucketName);
}
