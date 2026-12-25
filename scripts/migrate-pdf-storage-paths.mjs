#!/usr/bin/env node
/**
 * Backfill orders.pdfStoragePath from legacy Firebase Storage download URLs.
 *
 * Safe defaults:
 *   - dry-run unless --apply is passed
 *   - --apply requires --backup <path>; the backup is written before any update
 *   - never deletes or changes pdfDownloadUrl
 *   - never revokes Storage download tokens
 *
 * Usage:
 *   node scripts/migrate-pdf-storage-paths.mjs
 *   node scripts/migrate-pdf-storage-paths.mjs --apply --backup /secure/path/orders-backup.json
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const configPath = path.join(projectRoot, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const backupIndex = args.indexOf('--backup');
const backupPath = backupIndex >= 0 ? args[backupIndex + 1] : '';

if (apply && !backupPath) {
  console.error('Refusing to apply without --backup <path>. No changes were made.');
  process.exit(1);
}

const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if (!rawServiceAccount) {
  console.error('FIREBASE_SERVICE_ACCOUNT_JSON is not set. No changes were made.');
  process.exit(1);
}

let serviceAccount;
try {
  serviceAccount = JSON.parse(rawServiceAccount);
} catch {
  console.error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON. No changes were made.');
  process.exit(1);
}

if (
  typeof serviceAccount.project_id !== 'string' ||
  typeof serviceAccount.client_email !== 'string' ||
  typeof serviceAccount.private_key !== 'string'
) {
  console.error('Firebase service account is incomplete. No changes were made.');
  process.exit(1);
}

const storageBucket =
  process.env.FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket;
const databaseId =
  process.env.FIREBASE_FIRESTORE_DATABASE_ID || firebaseConfig.firestoreDatabaseId;

const app =
  getApps()[0] ||
  initializeApp({
    credential: cert({
      projectId: serviceAccount.project_id,
      clientEmail: serviceAccount.client_email,
      privateKey: serviceAccount.private_key.replace(/\\n/g, '\n'),
    }),
    projectId: serviceAccount.project_id,
    storageBucket,
  });

const db = getFirestore(app, databaseId);
const STORAGE_PATH_RE =
  /^print-orders\/([A-Za-z0-9_-]+\/)?MP-[A-Z0-9-]{4,64}\/[A-Za-z0-9._-]+\.pdf$/;

function isSafeStoragePath(value) {
  return (
    typeof value === 'string' &&
    value.length <= 300 &&
    !value.includes('..') &&
    STORAGE_PATH_RE.test(value)
  );
}

function storagePathFromLegacyUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 1000) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.hostname !== 'firebasestorage.googleapis.com') {
      return null;
    }
    const marker = `/v0/b/${storageBucket}/o/`;
    if (!url.pathname.startsWith(marker)) return null;
    const decodedPath = decodeURIComponent(url.pathname.slice(marker.length));
    return isSafeStoragePath(decodedPath) ? decodedPath : null;
  } catch {
    return null;
  }
}

async function main() {
  let lastDoc = null;
  let scanned = 0;
  let alreadyMigrated = 0;
  let migratable = 0;
  let legacyLocalOnly = 0;
  let noPdfReference = 0;
  const pending = [];

  while (true) {
    let queryRef = db.collection('orders').orderBy('__name__').limit(500);
    if (lastDoc) queryRef = queryRef.startAfter(lastDoc);
    const snap = await queryRef.get();
    if (snap.empty) break;

    for (const doc of snap.docs) {
      scanned += 1;
      const data = doc.data() || {};
      if (isSafeStoragePath(data.pdfStoragePath)) {
        alreadyMigrated += 1;
        continue;
      }

      const fromLegacy = storagePathFromLegacyUrl(data.pdfDownloadUrl);
      if (fromLegacy) {
        migratable += 1;
        pending.push({
          orderId: doc.id,
          data,
          pdfStoragePath: fromLegacy,
        });
        continue;
      }

      if (typeof data.pdfDownloadUrl === 'string' && data.pdfDownloadUrl.startsWith('/api/pdfs/')) {
        legacyLocalOnly += 1;
      } else {
        noPdfReference += 1;
      }
    }

    lastDoc = snap.docs[snap.docs.length - 1];
    if (snap.size < 500) break;
  }

  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply' : 'dry-run',
        scanned,
        alreadyMigrated,
        migratable,
        legacyLocalOnly,
        noPdfReference,
        backupWritten: false,
      },
      null,
      2
    )
  );

  if (!apply) {
    console.log('Dry run only. No order documents were changed.');
    return;
  }

  if (pending.length === 0) {
    console.log('Nothing to migrate. No changes were made.');
    return;
  }

  const resolvedBackupPath = path.resolve(backupPath);
  const backupPayload = {
    generatedAt: new Date().toISOString(),
    projectId: serviceAccount.project_id,
    databaseId,
    orderCount: pending.length,
    orders: pending.map((item) => ({ orderId: item.orderId, data: item.data })),
  };

  fs.mkdirSync(path.dirname(resolvedBackupPath), { recursive: true });
  fs.writeFileSync(resolvedBackupPath, JSON.stringify(backupPayload, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });

  let updated = 0;
  for (let i = 0; i < pending.length; i += 400) {
    const chunk = pending.slice(i, i + 400);
    const batch = db.batch();
    for (const item of chunk) {
      batch.update(db.collection('orders').doc(item.orderId), {
        pdfStoragePath: item.pdfStoragePath,
      });
    }
    await batch.commit();
    updated += chunk.length;
  }

  console.log(
    JSON.stringify(
      {
        mode: 'apply',
        updated,
        backupWritten: true,
        backupPath: resolvedBackupPath,
        legacyFieldsKept: true,
        tokensRevoked: false,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.name : 'Unknown error');
  process.exit(1);
});
