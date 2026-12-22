# MedLedger Security Specification & Dirty Dozen Payloads

## 1. Data Invariants
1. **Single Authorized Owner**: Only the verified owner Google account (`contact.econode.official@gmail.com` with `email_verified == true`) may read or write any collection.
2. **Ownership Binding**: Every document's `ownerId` must match `request.auth.uid` on create and remain immutable forever (`incoming().ownerId == existing().ownerId`).
3. **Referential Integrity**:
   - A `transaction` cannot be created unless its referenced `pharmacyId` exists in `/pharmacies/{pharmacyId}` and belongs to the same owner.
   - A `payment` cannot be created unless its referenced `transactionId` exists in `/transactions/{transactionId}` and belongs to the same owner.
4. **Permanent Financial History (Zero Deletion)**:
   - `transactions`, `payments`, and `auditLogs` strictly forbid `delete` (`allow delete: if false`).
   - `auditLogs` are strictly append-only (`allow update, delete: if false`).
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
6. **Strict Schema & Bounds**: Every string has explicit `.size()` bounds; every ID matches `^[a-zA-Z0-9_\-]+$` (max 128 chars); shadow fields are blocked via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthorized Google Account Read**: Authenticated user with `email: "attacker@gmail.com"` attempts `list` or `get` on `/pharmacies`.
2. **Unverified Email Spoof**: Authenticated user with `email: "contact.econode.official@gmail.com"` and `email_verified: false` attempts `get` on `/transactions/tx-1`.
3. **Identity Spoofing on Create**: Owner tries to create a pharmacy with `ownerId: "different-uid"`.
4. **Shadow Field Injection on Create**: Owner creates a transaction with extra ghost field `isSettledOverride: true`.
5. **Transaction Deletion Attempt**: Owner attempts `delete` on `/transactions/tx-1`.
6. **Payment Deletion Attempt**: Owner attempts `delete` on `/payments/pay-1`.
7. **Audit Log Tampering**: Owner attempts `update` or `delete` on `/auditLogs/log-1`.
8. **Orphaned Transaction Create**: Owner creates a transaction referencing non-existent `pharmacyId: "nonexistent-ph"`.
9. **Orphaned Payment Create**: Owner creates a payment referencing non-existent `transactionId: "nonexistent-tx"`.
10. **ID Poisoning Attack**: Owner creates a pharmacy with a 200-char or invalid-character document ID (`"../../evil"`).
11. **Timestamp Forgery**: Owner creates a transaction with client-supplied `createdAt` instead of `request.time`.
12. **Immutable Field Modification / Value Poisoning**: Owner updates `/transactions/tx-1` trying to alter `ownerId`, `pharmacyId`, `createdAt`, or setting `quantity: -50` or `notes` > 500 chars.
