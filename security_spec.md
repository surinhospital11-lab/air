# Security Specification & Payload-First TDD — Surin Hospital HVAC System

## 1. Data Invariants
1. **Default Deny**: All unspecified paths under `/databases/{database}/documents` are denied.
2. **Verified Staff Gate**: Only authenticated users with `request.auth.token.email_verified == true` who are either the bootstrapped admin (`surin.hospital11@gmail.com`), listed in `/admins/{uid}`, or registered in `/staff/{uid}` with `hospitalId == 'surin-hospital'` can access operational collections.
3. **No Self-Assigned Admin & Mandatory Approval**: Creating `/staff/{uid}` by non-admin users strictly enforces `role == 'viewer'` and `accountStatus == 'pending'` (blocking all reads/writes on operational collections via `isActiveStaff()` until approved by an admin), never `'admin'`, and `/admins/{uid}` is writable only by an existing admin. Owners cannot modify or delete `accountStatus` during profile updates.
4. **Relational Integrity**: Every `inspections`, `pmPlans`, and `alarms` creation MUST verify `exists(/databases/$(database)/documents/rooms/$(incoming().roomId))`. Every `equipment` and `cmTickets` creation MUST verify either an existing `roomId` or a non-empty `buildingName` (with verified `buildingId` when referencing a registered building).
5. **Immutable Audit Trail**: `inspections` are append-only by staff (cannot be tampered with/updated or deleted except by admin). `createdBy` and `createdAt` are immutable across all collections.
6. **Terminal State Locking**: Once a `cmTicket` reaches `status == 'closed'`, a `pmPlan` reaches `status == 'completed'` or `'cancelled'`, an `alarm` reaches `status == 'resolved'`, or a `cleaningPlan2570` item reaches `status == 'completed'`, non-admin users cannot alter the record.
7. **Temporal Integrity**: `createdAt == request.time` on create and `updatedAt == request.time` on update across all timestamped collections.
8. **Scoped List Queries**: Every `allow list` rule explicitly evaluates `resource.data.hospitalId == 'surin-hospital'` (or `userId == request.auth.uid` for `/staff`), preventing blanket unauthenticated or cross-tenant scraping.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Email Admin Spoof**: Token with `email: 'surin.hospital11@gmail.com'`, `email_verified: false` reading `/rooms`.
2. **Self-Assigned Admin Escalation**: Regular user creating `/admins/{uid}` or updating `/staff/{uid}` with `role: 'admin'`.
3. **Cross-User Staff Profile Read (PII/Profile Boundary)**: User A calling `get` on `/staff/{userB}`.
4. **Shadow Field Injection on Room Create**: Creating `/rooms/or-1` with extra ghost key `isSuperApproved: true`.
5. **Path ID Poisoning**: Creating `/rooms/../../../etc/passwd` or a 200-char roomId failing `isValidId()`.
6. **Orphan Equipment Creation**: Creating `/equipment/eq-1` referencing a non-existent `roomId: 'non-existent-room'`.
7. **Identity Spoofing on Inspection**: User A creating `/inspections/insp-1` with `createdBy: 'user-B'`.
8. **Client-Spoofed Timestamp**: Creating `/inspections/insp-1` with `createdAt` set to a past client timestamp instead of `request.time`.
9. **Inspection Audit Tampering**: Engineer attempting to `update` or `delete` an existing `/inspections/insp-1`.
10. **Terminal State Override on Closed CM Ticket**: Engineer attempting to update `/cmTickets/cm-1` after `status == 'closed'`.
11. **Value Poisoning on Whitelisted Update Key**: Updating `/rooms/or-1` `latestTemp` with a string `"999"` or a 1MB payload in `latestInspectorName`.
12. **Blanket List Scraping Without Scope**: Unregistered or cross-hospital user attempting `list` on `/cmTickets` or `/alarms`.
