# Print.club Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Order Identity Integrity**: An `orders/{orderId}` document can only be created by an authenticated, email-verified user where `incoming().userId == request.auth.uid`, `orderId` matches `^[a-zA-Z0-9_\-]+$`, and `createdAt == request.time && updatedAt == request.time`.
2. **PII Isolation**: `orders/{orderId}` contains PII (`customerName`, `phone`, `addressLine`, `userEmail`). Only the owning user (`existing().userId == request.auth.uid`) or the verified bootstrapped admin (`request.auth.token.email == 'samarth.special90@gmail.com' && request.auth.token.email_verified == true`) may `get` or `list` orders.
3. **Public Tracking Split**: `publicTracking/{orderId}` contains zero PII (only order status, courier tracking ID, city, and print spec) and allows `get` by exact `orderId` while blocking `list` scraping.
4. **FIRST10 Phone Deduplication**: `usedPhones/{phoneHash}` stores SHA-256 hashed delivery phone numbers. Authenticated users may `get` an exact hash to check eligibility and create a new entry once (`!exists`), while `list`, `update`, and `delete` are blocked for non-admins.
5. **Admin-Only Fulfillment Updates & Terminal Locking**: Only the verified admin may update `orders/{orderId}` or `publicTracking/{orderId}`, restricted exclusively to `['status', 'adminStatus', 'trackingId', 'updatedAt']`, preserving immutable `userId` and `createdAt`.
6. **Strict Bounds**: Every string has `.size()` limits, `totalPages` is constrained `>= 5 && <= 5000`, `volumeBreakdown` is a list of `1..20` numbers, and `keys().hasOnly(...)` blocks shadow fields.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Order Create**: Authenticated user `uid_attacker` sets `userId: "uid_victim"` -> MUST BE DENIED.
2. **Shadow Field Injection on Order Create**: Valid order payload plus `isAdmin: true` -> MUST BE DENIED.
3. **PII Blanket Read**: Authenticated `uid_attacker` attempts `get` on `orders/ORD-123` owned by `uid_victim` -> MUST BE DENIED.
4. **Unfiltered Order List Scraping**: Authenticated `uid_attacker` attempts `list` on `/orders` without `userId == request.auth.uid` -> MUST BE DENIED.
5. **Email Spoofing Admin Bypass**: Attacker claims admin email with `email_verified: false` -> MUST BE DENIED.
6. **Below-Minimum Page Count Poisoning**: Order create with `totalPages: 2` -> MUST BE DENIED.
7. **Timestamp Forgery**: Order create with backdated client `createdAt` (`!= request.time`) -> MUST BE DENIED.
8. **Customer Status Escalation**: Order owner attempts to update their own order's `status` to `"Delivered"` -> MUST BE DENIED.
9. **Value Poisoning on Admin Update**: Admin attempts to set `trackingId` to a 500-char string or boolean -> MUST BE DENIED.
10. **Immutable Field Tampering**: Admin attempts to alter `finalPayable` or `userId` during fulfillment update -> MUST BE DENIED.
11. **UsedPhone Overwrite / Scraping**: Non-admin attempts `list` on `/usedPhones` or overwrites an existing `usedPhones/{hash}` -> MUST BE DENIED.
12. **Resource Poisoning via Oversized ID**: Creating `orders/<200-char-junk-id>` -> MUST BE DENIED.
