# HealthPathMatch Talep Yönetimi — Security Specification

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified Firestore path denies all reads and writes.
2. **Email Verification Gate**: All authenticated writes require `request.auth.token.email_verified == true`.
3. **PII Isolation**: User email addresses live in `/userPrivate/{userId}`, readable only by the owner or a verified central admin.
4. **No Self-Assigned Admin**: Users cannot set `role: 'admin'` in `/userProfiles/{userId}` on create or update, and cannot write to `/admins/{userId}`. Only verified admins (bootstrapped admin email with `email_verified == true` or existing `/admins/{uid}`) may grant or revoke admin access.
5. **Immutable Request Identity**: `id`, `requestNumber`, `requesterUid`, `unitName`, `requestDate`, `module`, `category`, and `createdAt` cannot be modified after creation.
6. **5-Stage Tracking Workflow Integrity (No Approve/Reject System)**:
   - On creation, `status` MUST equal `'new'` (Yeni Talep) and `archived` must be `false` (or omitted).
   - Valid workflow stages: `'new'` (1. Yeni Talep), `'in_review'` (2. İnceleniyor), `'in_progress'` (3. İşleme Alındı), `'awaiting_info'` (4. Bilgi Bekleniyor), `'completed'` (5. Tamamlandı).
   - Unit users can only read/list their own requests (`resource.data.requesterUid == request.auth.uid`).
   - Unit users may ONLY update their own non-archived request when `existing().status in ['awaiting_info', 'info_requested']` transitioning to `'in_review'` with fields `['status', 'justification', 'updatedAt', 'lastUpdatedByUid', 'lastUpdatedByName']`, or appending attachment metadata while active.
   - Only verified admins may change request stages, add management notes, and archive/unarchive completed requests.
7. **Archive Invariant**: `archived: true` is permitted ONLY when `incoming().status == 'completed'`. Moving an archived request back to an earlier stage automatically clears archival flags.
8. **Immutable Audit Trail & Attachments**: `/requests/{requestId}/history/*` and `/requests/{requestId}/attachments/*` strictly forbid `update` and `delete`. Writes require parent request ownership or admin privileges via `get()` / `getAfter()`. History `toStatus` only permits the 5 new workflow stages, while `fromStatus` accepts legacy records for seamless non-destructive migration.
9. **Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update must equal `request.time`.
10. **Strict Schema & Bounds**: Every write validates `keys().hasAll(...)`, `keys().hasOnly(...)`, regex IDs, string lengths, MIME allowlist, base64 size cap (`<= 700000`), and bounded `attachmentNames` array (`<= 3`).

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Admin Escalation on Profile Create**: `{ uid: "u1", displayName: "Ali", unitName: "Acil", role: "admin", ... }` -> DENY
2. **Self-Admin Escalation on Profile Update**: `{ role: "admin" }` by `unit_user` -> DENY
3. **Unverified Admin Email Spoof**: token `{ email: "dahammeshurgul@gmail.com", email_verified: false }` reading `/requests` -> DENY
4. **Cross-User Request Read**: `unit_user` `u2` reading `/requests/req1` owned by `u1` -> DENY
5. **Blanket List Query by Unit User**: `unit_user` listing `/requests` without `where('requesterUid', '==', uid)` -> DENY
6. **Unit User Changing Tracking Stage / Archiving**: `unit_user` updating `status: 'completed'` or `archived: true` -> DENY
7. **Bypassing Initial New Stage or Writing Legacy Status**: creating request with `status: 'approved'` or `status: 'pending'` -> DENY
8. **Shadow/Ghost Field Injection**: creating request with extra key `isPreApproved: true` -> DENY
9. **Requester UID Spoofing**: `u1` creating request with `requesterUid: 'u2'` -> DENY
10. **Tampering with Audit History**: updating or deleting `/requests/req1/history/evt1` -> DENY
11. **Invalid Category / Oversized Justification**: creating request with `module: 'HEALTH'`, `category: 'İç aday talebi'`, or 5000-char justification -> DENY
12. **Archiving Non-Completed Request**: setting `archived: true` while `status: 'in_progress'` -> DENY
