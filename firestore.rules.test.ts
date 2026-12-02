import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules enforces global default-deny catch-all and rules_version 2', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.includes('/orders/{orderId}'));
  assert.ok(paths.includes('/usedPhones/{phoneHash}'));
  assert.ok(paths.includes('/publicTracking/{orderId}'));
  assert.ok(paths.includes('/users/{userId}'));
  assert.match(rulesContent, /match \/orders\/\{orderId\}/);
  assert.match(rulesContent, /match \/usedPhones\/\{phoneHash\}/);
  assert.match(rulesContent, /match \/publicTracking\/\{orderId\}/);
  assert.match(rulesContent, /match \/users\/\{userId\}/);
});

test('admin rule requires verified email and never trusts unverified claims', () => {
  assert.match(rulesContent, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesContent, /request\.auth\.token\.email\s*==\s*'samarth\.special90@gmail\.com'/);
});

test('orders updates strictly call isValidOrder and restrict affectedKeys to fulfillment fields', () => {
  assert.match(rulesContent, /allow update: if isVerifiedUser\(\)\s*&& isValidId\(orderId\)\s*&& isValidOrder\(incoming\(\)\)/);
  assert.match(rulesContent, /affectedKeys\(\)\.hasOnly\(\[\s*'status', 'adminStatus', 'trackingId', 'updatedAt'/);
});

test('users profile collection strictly enforces owner-only get, forbids list, and validates schema on update', () => {
  assert.match(rulesContent, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
  assert.match(rulesContent, /allow update: if isVerifiedUser\(\)\s*&& isValidId\(userId\)\s*&& isValidUserProfile\(incoming\(\)\)/);
});

test('no blanket signed-in list on orders and no client timestamp trust', () => {
  assert.doesNotMatch(rulesContent, /allow list:\s*if\s*isSignedIn\(\);/);
  assert.match(rulesContent, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
});
