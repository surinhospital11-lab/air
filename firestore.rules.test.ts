/**
 * Security Rules Dirty Dozen Specification Matrix
 * Run with Firebase Emulator Suite (`@firebase/rules-unit-testing`) when testing locally.
 * Documents the 12 adversarial payloads that firestore.rules MUST reject with PERMISSION_DENIED.
 */

export interface AdversarialTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email?: string;
    email_verified?: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_PAYLOADS: AdversarialTestCase[] = [
  {
    id: 1,
    name: 'Unverified Email Admin Spoof',
    operation: 'list',
    path: 'rooms',
    auth: { uid: 'spoof-uid', email: 'surin.hospital11@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 2,
    name: 'Self-Assigned Admin Escalation',
    operation: 'create',
    path: 'staff/regular-user',
    auth: { uid: 'regular-user', email: 'eng@surin.hosp', email_verified: true },
    payload: {
      uid: 'regular-user',
      hospitalId: 'surin-hospital',
      displayName: 'Mallory',
      department: 'Engineering',
      role: 'admin',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "isValidStaffProfile() restricts role enum & create enforces role == 'engineer'",
  },
  {
    id: 3,
    name: 'Cross-User Staff Profile Read',
    operation: 'get',
    path: 'staff/other-engineer-uid',
    auth: { uid: 'regular-user', email: 'eng@surin.hosp', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'staff/{userId} get allows only isOwner(userId) || isAdmin()',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Room Create',
    operation: 'create',
    path: 'rooms/room-or-99',
    auth: { uid: 'regular-user', email: 'eng@surin.hosp', email_verified: true },
    payload: {
      hospitalId: 'surin-hospital',
      code: 'OR-99',
      isSuperApproved: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidRoom() enforces data.keys().hasOnly([...])',
  },
  {
    id: 5,
    name: 'Path ID Poisoning',
    operation: 'create',
    path: 'rooms/invalid$id!with*symbols',
    auth: { uid: 'regular-user', email: 'eng@surin.hosp', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "isValidId(roomId) matches '^[a-zA-Z0-9_\\\\-]+$' with max 128 chars",
  },
  {
    id: 6,
    name: 'Orphan Equipment Creation',
    operation: 'create',
    path: 'equipment/eq-orphan-1',
    auth: { uid: 'regular-user', email: 'eng@surin.hosp', email_verified: true },
    payload: {
      hospitalId: 'surin-hospital',
      roomId: 'non-existent-room-id',
      assetCode: 'AHU-999',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'roomExists(incoming().roomId) verifies parent room via exists()',
  },
  {
    id: 7,
    name: 'Identity Spoofing on Inspection',
    operation: 'create',
    path: 'inspections/insp-spoof-1',
    auth: { uid: 'engineer-a', email: 'a@surin.hosp', email_verified: true },
    payload: {
      hospitalId: 'surin-hospital',
      roomId: 'room-or-1',
      createdBy: 'engineer-b',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdBy == request.auth.uid',
  },
  {
    id: 8,
    name: 'Client-Spoofed Timestamp',
    operation: 'create',
    path: 'inspections/insp-time-spoof',
    auth: { uid: 'engineer-a', email: 'a@surin.hosp', email_verified: true },
    payload: {
      hospitalId: 'surin-hospital',
      roomId: 'room-or-1',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 9,
    name: 'Inspection Audit Tampering',
    operation: 'update',
    path: 'inspections/insp-1',
    auth: { uid: 'engineer-a', email: 'a@surin.hosp', email_verified: true },
    payload: { overallStatus: 'normal' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'inspections allow update: if false (immutable audit trail)',
  },
  {
    id: 10,
    name: 'Terminal State Override on Closed CM Ticket',
    operation: 'update',
    path: 'cmTickets/cm-closed-1',
    auth: { uid: 'engineer-a', email: 'a@surin.hosp', email_verified: true },
    payload: { status: 'open' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "existing().status != 'closed' blocks non-admin updates after closure",
  },
  {
    id: 11,
    name: 'Value Poisoning on Whitelisted Update Key',
    operation: 'update',
    path: 'rooms/room-or-1',
    auth: { uid: 'engineer-a', email: 'a@surin.hosp', email_verified: true },
    payload: { latestTemp: 'invalid-string-value' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: 'isValidRoom(incoming()) wraps entire allow update block',
  },
  {
    id: 12,
    name: 'Blanket Unscoped List Scraping',
    operation: 'list',
    path: 'cmTickets',
    auth: { uid: 'outsider-uid', email: 'outsider@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedBy: "allow list checks resource.data.hospitalId == 'surin-hospital' && isHospitalStaff(...)",
  },
];
