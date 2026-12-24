import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  checkIsAdminUser,
  db,
  ensureStaffProfile,
  googleProvider,
  handleFirestoreError,
  mapFirebaseAuthError,
  OperationType,
  type StaffRegistrationMeta,
} from '../lib/firebase';
import { computeUserPermissions } from '../lib/permissions';
import {
  seedSurinGeneralHospitalAc,
  seedSurinHospitalBaseline,
  seedSurinHospitalBuildings,
  seedSurinHospitalVendors,
} from '../lib/seedData';
import {
  importAirbornPm2570Data,
  type ImportAirbornResult,
} from '../lib/airbornPm2570Import';
import {
  clampNumber,
  evaluateRoomInspection,
  extractBuildingAndFloor,
  FIELD_LIMITS,
  generateDefaultFloors,
  getNextPmDueDate,
  sanitizeCode,
  sanitizeString,
  todayIsoDate,
} from '../lib/validation';
import {
  HOSPITAL_ID,
  type AccountStatus,
  type AcServiceGroup,
  type AdminUserRecord,
  type CleaningPlan2570Record,
  type CleaningPlan2570Status,
  type CmPriority,
  type CmStatus,
  type CmTicket,
  type ControlledRoom,
  type DailyInspection,
  type EngineeringAlarm,
  type EquipmentCategory,
  type EquipmentStatus,
  type GeneralAreaType,
  type HospitalBuilding,
  type HvacEquipment,
  type MaintenanceVendor,
  type PmFrequency,
  type PmPlan,
  type PmStatus,
  type PressureMode,
  type ReadinessStatus,
  type RoomType,
  type StaffProfile,
  type StaffRole,
  type UserRole,
  type VendorStatus,
} from '../types/hvac';

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

function markRemovedLabel(label: string, fallback: string): string {
  const base = (label || fallback).replace(/\s*\(ลบออกจากทะเบียนแล้ว\)\s*$/, '').trim();
  const suffix = ' (ลบออกจากทะเบียนแล้ว)';
  const maxBaseLen = Math.max(1, 120 - suffix.length);
  return sanitizeString(`${base.slice(0, maxBaseLen)}${suffix}`, 120);
}

export interface DeleteEquipmentOptions {
  deletePendingPm?: boolean;
}

export interface BuildingFormInput {
  code: string;
  name: string;
  zone: string;
  totalFloors: number;
  floors: string[];
  notes: string;
}

export interface VendorFormInput {
  code: string;
  name: string;
  contractNo: string;
  contactPerson: string;
  phone: string;
  serviceScope: string;
  contractStart: string;
  contractEnd: string;
  status: VendorStatus;
  notes: string;
}

export interface RoomFormInput {
  code: string;
  name: string;
  buildingId: string;
  building: string;
  floor: string;
  roomType: RoomType;
  pressureMode: PressureMode;
  tempMin: number;
  tempMax: number;
  rhMin: number;
  rhMax: number;
  pressureMin: number;
  pressureMax: number;
  targetAch: number;
  iotNodeId: string;
  readinessStatus?: ReadinessStatus;
}

export interface EquipmentFormInput {
  serviceGroup?: AcServiceGroup;
  areaType?: GeneralAreaType | '';
  departmentName?: string;
  btuCapacity?: number;
  buildingId: string;
  buildingName: string;
  floor: string;
  roomId: string;
  assetCode: string;
  durableGoodsNo: string;
  name: string;
  category: EquipmentCategory;
  brand: string;
  model: string;
  serialNumber: string;
  location: string;
  installDate: string;
  pmCycle: PmFrequency;
  status: EquipmentStatus;
  vendorId: string;
  vendorName: string;
  cleaningCostPerCycle: number;
  notes: string;
}

export interface InspectionFormInput {
  roomId: string;
  checkDate: string;
  checkShift: DailyInspection['checkShift'];
  sourceType: DailyInspection['sourceType'];
  temperature: number;
  humidity: number;
  differentialPressure: number;
  airChanges: number;
  ahuStatus: DailyInspection['ahuStatus'];
  supplyFanStatus: DailyInspection['supplyFanStatus'];
  exhaustFanStatus: DailyInspection['exhaustFanStatus'];
  preFilterStatus: DailyInspection['preFilterStatus'];
  mediumFilterStatus: DailyInspection['mediumFilterStatus'];
  hepaFilterStatus: DailyInspection['hepaFilterStatus'];
  noiseVibrationStatus: DailyInspection['noiseVibrationStatus'];
  drainLeakStatus: DailyInspection['drainLeakStatus'];
  pressureGaugeStatus: DailyInspection['pressureGaugeStatus'];
  alarmSystemStatus: DailyInspection['alarmSystemStatus'];
  doorSealStatus: DailyInspection['doorSealStatus'];
  inspectorName: string;
  notes: string;
}

export interface PmFormInput {
  serviceGroup?: AcServiceGroup;
  buildingId?: string;
  buildingName?: string;
  floor?: string;
  departmentName?: string;
  roomId: string;
  equipmentId: string;
  title: string;
  frequency: PmFrequency;
  checklistSummary: string;
  dueDate: string;
  assignedTo: string;
  vendorId: string;
  vendorName: string;
  serviceCost: number;
}

export interface CmFormInput {
  serviceGroup?: AcServiceGroup;
  departmentName?: string;
  buildingId: string;
  buildingName: string;
  floor: string;
  roomId: string;
  equipmentId: string;
  issueTitle: string;
  issueDescription: string;
  priority: CmPriority;
  reportedByName: string;
  assignedTo: string;
  vendorId: string;
  vendorName: string;
  repairCost: number;
  linkedAlarmId?: string;
}

export interface EmailRegisterInput {
  email: string;
  password: string;
  displayName: string;
  department: string;
  positionTitle: string;
  requestedRole: StaffRole;
}

export function useHvacData() {
  const [user, setUser] = useState<User | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [staffReady, setStaffReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [buildings, setBuildings] = useState<HospitalBuilding[]>([]);
  const [vendors, setVendors] = useState<MaintenanceVendor[]>([]);
  const [rooms, setRooms] = useState<ControlledRoom[]>([]);
  const [equipment, setEquipment] = useState<HvacEquipment[]>([]);
  const [inspections, setInspections] = useState<DailyInspection[]>([]);
  const [pmPlans, setPmPlans] = useState<PmPlan[]>([]);
  const [cmTickets, setCmTickets] = useState<CmTicket[]>([]);
  const [alarms, setAlarms] = useState<EngineeringAlarm[]>([]);
  const [cleaningPlan2570Records, setCleaningPlan2570Records] = useState<CleaningPlan2570Record[]>([]);
  const [staffList, setStaffList] = useState<StaffProfile[]>([]);
  const [adminRecords, setAdminRecords] = useState<AdminUserRecord[]>([]);

  const pendingRegisterMetaRef = useRef<StaffRegistrationMeta | undefined>(undefined);

  const isAccountPending =
    !isAdmin && (staffProfile?.accountStatus || 'active') === 'pending';
  const isAccountSuspended =
    !isAdmin && (staffProfile?.accountStatus || 'active') === 'suspended';

  const permissions = useMemo(
    () => computeUserPermissions(staffProfile, isAdmin),
    [staffProfile, isAdmin]
  );

  // Auth + Staff Profile Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (!nextUser) {
        setStaffProfile(null);
        setIsAdmin(false);
        setStaffReady(false);
        setAuthReady(true);
        setDataLoading(false);
        return;
      }
      try {
        const [adminFlag, profile] = await Promise.all([
          checkIsAdminUser(nextUser),
          ensureStaffProfile(nextUser, pendingRegisterMetaRef.current),
        ]);
        pendingRegisterMetaRef.current = undefined;
        setIsAdmin(adminFlag);
        setStaffProfile(profile);
        setStaffReady(true);
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'ไม่สามารถลงทะเบียนข้อมูลเจ้าหน้าที่ได้'
        );
        setStaffReady(false);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Live subscription to current user's staff profile & admin status
  useEffect(() => {
    if (!authReady || !staffReady || !user) return;
    const unsubSelf = onSnapshot(
      doc(db, 'staff', user.uid),
      (snap) => {
        if (snap.exists()) {
          setStaffProfile(snap.data() as StaffProfile);
        }
      },
      () => {
        // Ignore transient self profile read issues
      }
    );
    const unsubAdminDoc = onSnapshot(
      doc(db, 'admins', user.uid),
      (snap) => {
        const isBootstrapped = Boolean(
          user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL
        );
        setIsAdmin(isBootstrapped || snap.exists());
      },
      () => {
        // Non-admin read errors can be ignored
      }
    );
    return () => {
      unsubSelf();
      unsubAdminDoc();
    };
  }, [authReady, staffReady, user]);

  // Admin-only subscriptions for Staff & Admin directory
  useEffect(() => {
    if (!authReady || !staffReady || !user || !isAdmin) {
      setStaffList([]);
      setAdminRecords([]);
      return;
    }

    const unsubStaff = onSnapshot(
      query(
        collection(db, 'staff'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(200)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as StaffProfile)
          .sort((a, b) => a.displayName.localeCompare(b.displayName, 'th'));
        setStaffList(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
    );

    const unsubAdmins = onSnapshot(
      query(collection(db, 'admins'), limit(100)),
      (snap) => {
        setAdminRecords(snap.docs.map((d) => d.data() as AdminUserRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
    );

    return () => {
      unsubStaff();
      unsubAdmins();
    };
  }, [authReady, staffReady, user, isAdmin]);

  // Firestore Real-Time Subscriptions (Gated on authReady + staffReady + active approved status)
  useEffect(() => {
    if (!authReady || !staffReady || !user || isAccountPending || isAccountSuspended) {
      setBuildings([]);
      setVendors([]);
      setRooms([]);
      setEquipment([]);
      setInspections([]);
      setPmPlans([]);
      setCmTickets([]);
      setAlarms([]);
      setCleaningPlan2570Records([]);
      setDataLoading(false);
      return;
    }
    setDataLoading(true);

    let loadedCount = 0;
    const markLoaded = () => {
      loadedCount += 1;
      if (loadedCount >= 9) setDataLoading(false);
    };

    const unsubBuildings = onSnapshot(
      query(
        collection(db, 'buildings'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(100)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<HospitalBuilding, 'id'>) }))
          .sort((a, b) => a.code.localeCompare(b.code));
        setBuildings(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'buildings')
    );

    const unsubVendors = onSnapshot(
      query(
        collection(db, 'vendors'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(100)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MaintenanceVendor, 'id'>) }))
          .sort((a, b) => a.code.localeCompare(b.code));
        setVendors(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'vendors')
    );

    const unsubRooms = onSnapshot(
      query(
        collection(db, 'rooms'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(100)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ControlledRoom, 'id'>) }))
          .sort((a, b) => a.code.localeCompare(b.code));
        setRooms(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rooms')
    );

    const unsubEquip = onSnapshot(
      query(
        collection(db, 'equipment'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(500)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<HvacEquipment, 'id'>) }))
          .sort((a, b) => a.assetCode.localeCompare(b.assetCode));
        setEquipment(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'equipment')
    );

    const unsubInsp = onSnapshot(
      query(
        collection(db, 'inspections'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(300)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<DailyInspection, 'id'>) }))
          .sort((a, b) => {
            if (b.checkDate !== a.checkDate) return b.checkDate.localeCompare(a.checkDate);
            const at = a.createdAt?.toMillis?.() ?? 0;
            const bt = b.createdAt?.toMillis?.() ?? 0;
            return bt - at;
          });
        setInspections(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'inspections')
    );

    const unsubPm = onSnapshot(
      query(
        collection(db, 'pmPlans'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(400)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PmPlan, 'id'>) }))
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        setPmPlans(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'pmPlans')
    );

    const unsubCm = onSnapshot(
      query(
        collection(db, 'cmTickets'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(400)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CmTicket, 'id'>) }))
          .sort((a, b) => {
            const at = a.createdAt?.toMillis?.() ?? 0;
            const bt = b.createdAt?.toMillis?.() ?? 0;
            return bt - at;
          });
        setCmTickets(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'cmTickets')
    );

    const unsubAlarms = onSnapshot(
      query(
        collection(db, 'alarms'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(150)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<EngineeringAlarm, 'id'>) }))
          .sort((a, b) => {
            const at = a.createdAt?.toMillis?.() ?? 0;
            const bt = b.createdAt?.toMillis?.() ?? 0;
            return bt - at;
          });
        setAlarms(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'alarms')
    );

    const unsubCleaningPlan2570 = onSnapshot(
      query(
        collection(db, 'cleaningPlan2570'),
        where('hospitalId', '==', HOSPITAL_ID),
        limit(500)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CleaningPlan2570Record, 'id'>) }))
          .sort((a, b) => a.itemNo - b.itemNo);
        setCleaningPlan2570Records(list);
        markLoaded();
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'cleaningPlan2570')
    );

    return () => {
      unsubBuildings();
      unsubVendors();
      unsubRooms();
      unsubEquip();
      unsubInsp();
      unsubPm();
      unsubCm();
      unsubAlarms();
      unsubCleaningPlan2570();
    };
  }, [authReady, staffReady, user, isAccountPending, isAccountSuspended]);

  const loginWithGoogle = useCallback(async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthSubmitting(false);
    }
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthSubmitting(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthSubmitting(false);
    }
  }, []);

  const registerWithEmail = useCallback(async (input: EmailRegisterInput) => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthSubmitting(true);
    const meta: StaffRegistrationMeta = {
      displayName: input.displayName.trim(),
      department: input.department.trim(),
      positionTitle: input.positionTitle.trim(),
      requestedRole: input.requestedRole,
      authProvider: 'password',
    };
    pendingRegisterMetaRef.current = meta;
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        input.email.trim(),
        input.password
      );
      await updateProfile(cred.user, {
        displayName: sanitizeString(input.displayName, 100),
      });
      await ensureStaffProfile(cred.user, meta);
      sendEmailVerification(cred.user).catch(() => {
        // Non-blocking verification email dispatch
      });
    } catch (err) {
      pendingRegisterMetaRef.current = undefined;
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setAuthSubmitting(false);
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAuthNotice(
        `ส่งลิงก์รีเซ็ตรหัสผ่านไปยัง ${email.trim()} เรียบร้อยแล้ว กรุณาตรวจสอบกล่องข้อความหรือโฟลเดอร์สแปม`
      );
      return true;
    } catch (err) {
      setAuthError(mapFirebaseAuthError(err));
      return false;
    } finally {
      setAuthSubmitting(false);
    }
  }, []);

  const updateOwnProfile = useCallback(
    async (updates: {
      displayName: string;
      department: string;
      positionTitle: string;
      requestedRole: StaffRole;
    }) => {
      if (!user) return;
      const path = `staff/${user.uid}`;
      try {
        await updateDoc(doc(db, 'staff', user.uid), {
          displayName: sanitizeString(updates.displayName, 100),
          department: sanitizeString(updates.department, 120),
          positionTitle: sanitizeString(updates.positionTitle, 100),
          requestedRole: updates.requestedRole,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user]
  );

  const updateStaffAccess = useCallback(
    async (
      targetUid: string,
      updates: {
        role: UserRole;
        accountStatus: AccountStatus;
        displayName?: string;
        department?: string;
        positionTitle?: string;
      }
    ) => {
      if (!user || !isAdmin) return;
      const staffRole: StaffRole = updates.role === 'admin' ? 'engineer' : updates.role;
      const payload: Record<string, unknown> = {
        role: staffRole,
        accountStatus: updates.accountStatus,
        requestedRole: staffRole,
        updatedAt: serverTimestamp(),
      };
      if (typeof updates.displayName === 'string' && updates.displayName.trim()) {
        payload.displayName = sanitizeString(updates.displayName, 100);
      }
      if (typeof updates.department === 'string' && updates.department.trim()) {
        payload.department = sanitizeString(updates.department, 120);
      }
      if (typeof updates.positionTitle === 'string') {
        payload.positionTitle = sanitizeString(updates.positionTitle, 100);
      }

      try {
        await updateDoc(doc(db, 'staff', targetUid), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staff/${targetUid}`);
      }

      const adminDocRef = doc(db, 'admins', targetUid);
      const isAlreadyAdmin = adminRecords.some((a) => a.uid === targetUid);
      try {
        if (updates.role === 'admin' && !isAlreadyAdmin) {
          await setDoc(adminDocRef, {
            uid: targetUid,
            grantedBy: user.uid,
            createdAt: serverTimestamp(),
          });
        } else if (updates.role !== 'admin' && isAlreadyAdmin && targetUid !== user.uid) {
          await deleteDoc(adminDocRef);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admins/${targetUid}`);
      }
    },
    [user, isAdmin, adminRecords]
  );

  const deleteStaffProfile = useCallback(
    async (targetUid: string) => {
      if (!user || !isAdmin || targetUid === user.uid) return;
      try {
        const isAlreadyAdmin = adminRecords.some((a) => a.uid === targetUid);
        if (isAlreadyAdmin) {
          await deleteDoc(doc(db, 'admins', targetUid));
        }
        await deleteDoc(doc(db, 'staff', targetUid));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staff/${targetUid}`);
      }
    },
    [user, isAdmin, adminRecords]
  );

  const logout = useCallback(async () => {
    setAuthError(null);
    setAuthNotice(null);
    await signOut(auth);
  }, []);

  const seedBaselineData = useCallback(async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedSurinHospitalBaseline(
        user.uid,
        staffProfile?.displayName || user.displayName || 'เจ้าหน้าที่วิศวกรรม'
      );
    } finally {
      setSeeding(false);
    }
  }, [user, staffProfile]);

  const seedBuildingsOnly = useCallback(async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedSurinHospitalBuildings(user.uid);
    } finally {
      setSeeding(false);
    }
  }, [user]);

  const seedVendorsOnly = useCallback(async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedSurinHospitalVendors(user.uid);
    } finally {
      setSeeding(false);
    }
  }, [user]);

  const seedGeneralAcOnly = useCallback(async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedSurinGeneralHospitalAc(
        user.uid,
        buildings.map((b) => ({ id: b.id, name: b.name, floors: b.floors }))
      );
    } finally {
      setSeeding(false);
    }
  }, [user, buildings]);

  const importAirbornPm2570 = useCallback(async (): Promise<ImportAirbornResult | null> => {
    if (!user) return null;
    setSeeding(true);
    try {
      return await importAirbornPm2570Data(user.uid, {
        vendorIds: new Set(vendors.map((v) => v.id)),
        buildingIds: new Set(buildings.map((b) => b.id)),
        roomIds: new Set(rooms.map((r) => r.id)),
        equipmentIds: new Set(equipment.map((e) => e.id)),
        pmIds: new Set(pmPlans.map((p) => p.id)),
      });
    } finally {
      setSeeding(false);
    }
  }, [user, vendors, buildings, rooms, equipment, pmPlans]);

  const createVendor = useCallback(
    async (input: VendorFormInput) => {
      if (!user) return;
      const id = makeDocId('vnd');
      try {
        await setDoc(doc(db, 'vendors', id), {
          hospitalId: HOSPITAL_ID,
          code: sanitizeCode(input.code, FIELD_LIMITS.roomCode.max),
          name: sanitizeString(input.name, FIELD_LIMITS.vendorName.max) || 'บริษัทผู้ดูแลใหม่',
          contractNo: sanitizeString(input.contractNo, 80),
          contactPerson: sanitizeString(input.contactPerson, FIELD_LIMITS.inspectorName.max),
          phone: sanitizeString(input.phone, 40),
          serviceScope: sanitizeString(input.serviceScope, 300),
          contractStart: sanitizeString(input.contractStart, 20),
          contractEnd: sanitizeString(input.contractEnd, 20),
          status: input.status,
          notes: sanitizeString(input.notes, FIELD_LIMITS.shortNotes.max),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `vendors/${id}`);
      }
    },
    [user]
  );

  const updateVendor = useCallback(
    async (vendorId: string, input: VendorFormInput) => {
      const nextName =
        sanitizeString(input.name, FIELD_LIMITS.vendorName.max) || 'บริษัทผู้ดูแล';
      try {
        await updateDoc(doc(db, 'vendors', vendorId), {
          code: sanitizeCode(input.code, FIELD_LIMITS.roomCode.max),
          name: nextName,
          contractNo: sanitizeString(input.contractNo, 80),
          contactPerson: sanitizeString(input.contactPerson, FIELD_LIMITS.inspectorName.max),
          phone: sanitizeString(input.phone, 40),
          serviceScope: sanitizeString(input.serviceScope, 300),
          contractStart: sanitizeString(input.contractStart, 20),
          contractEnd: sanitizeString(input.contractEnd, 20),
          status: input.status,
          notes: sanitizeString(input.notes, FIELD_LIMITS.shortNotes.max),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `vendors/${vendorId}`);
      }

      // Cascade renamed vendorName across linked equipment, PM plans, and CM tickets
      const syncTasks: Promise<unknown>[] = [];
      for (const eq of equipment) {
        if (eq.vendorId === vendorId && eq.vendorName !== nextName) {
          syncTasks.push(
            updateDoc(doc(db, 'equipment', eq.id), {
              vendorName: nextName,
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `equipment/${eq.id}`))
          );
        }
      }
      for (const plan of pmPlans) {
        const canTouch =
          isAdmin || plan.status === 'scheduled' || plan.status === 'in_progress';
        if (canTouch && plan.vendorId === vendorId && plan.vendorName !== nextName) {
          syncTasks.push(
            updateDoc(doc(db, 'pmPlans', plan.id), {
              vendorName: nextName,
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`))
          );
        }
      }
      for (const ticket of cmTickets) {
        const canTouch = isAdmin || ticket.status !== 'closed';
        if (canTouch && ticket.vendorId === vendorId && ticket.vendorName !== nextName) {
          syncTasks.push(
            updateDoc(doc(db, 'cmTickets', ticket.id), {
              vendorName: nextName,
              updatedAt: serverTimestamp(),
            }).catch((err) =>
              handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`)
            )
          );
        }
      }
      if (syncTasks.length > 0) await Promise.all(syncTasks);
    },
    [equipment, pmPlans, cmTickets, isAdmin]
  );

  const deleteVendor = useCallback(
    async (vendorId: string) => {
      // Unlink equipment, PM plans, and CM tickets before deleting vendor
      const syncTasks: Promise<unknown>[] = [];
      for (const eq of equipment) {
        if (eq.vendorId === vendorId) {
          syncTasks.push(
            updateDoc(doc(db, 'equipment', eq.id), {
              vendorId: '',
              vendorName: '',
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `equipment/${eq.id}`))
          );
        }
      }
      for (const plan of pmPlans) {
        if (plan.vendorId === vendorId) {
          const isPending = plan.status === 'scheduled' || plan.status === 'in_progress';
          if (isPending) {
            syncTasks.push(
              updateDoc(doc(db, 'pmPlans', plan.id), {
                vendorId: '',
                vendorName: '',
                updatedAt: serverTimestamp(),
              }).catch((err) =>
                handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`)
              )
            );
          } else if (isAdmin) {
            // Preserve historical vendorName on completed/cancelled PM records while clearing dangling ID
            syncTasks.push(
              updateDoc(doc(db, 'pmPlans', plan.id), {
                vendorId: '',
                updatedAt: serverTimestamp(),
              }).catch((err) =>
                handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`)
              )
            );
          }
        }
      }
      for (const ticket of cmTickets) {
        if (ticket.vendorId === vendorId) {
          const isActive =
            ticket.status === 'open' ||
            ticket.status === 'assigned' ||
            ticket.status === 'in_progress';
          if (isActive) {
            syncTasks.push(
              updateDoc(doc(db, 'cmTickets', ticket.id), {
                vendorId: '',
                vendorName: '',
                updatedAt: serverTimestamp(),
              }).catch((err) =>
                handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`)
              )
            );
          } else if (isAdmin) {
            // Preserve historical vendorName on resolved/closed CM tickets
            syncTasks.push(
              updateDoc(doc(db, 'cmTickets', ticket.id), {
                vendorId: '',
                updatedAt: serverTimestamp(),
              }).catch((err) =>
                handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`)
              )
            );
          }
        }
      }
      if (syncTasks.length > 0) await Promise.all(syncTasks);

      try {
        await deleteDoc(doc(db, 'vendors', vendorId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `vendors/${vendorId}`);
      }
    },
    [equipment, pmPlans, cmTickets, isAdmin]
  );

  const createBuilding = useCallback(
    async (input: BuildingFormInput) => {
      if (!user) return;
      const id = makeDocId('bld');
      const totalFloors = Math.max(1, Math.min(50, Math.floor(input.totalFloors) || 1));
      const cleanFloors = input.floors
        .map((f) => sanitizeString(f, 40))
        .filter(Boolean)
        .slice(0, 50);
      const finalFloors = cleanFloors.length > 0 ? cleanFloors : generateDefaultFloors(totalFloors);

      try {
        await setDoc(doc(db, 'buildings', id), {
          hospitalId: HOSPITAL_ID,
          code: sanitizeCode(input.code, FIELD_LIMITS.roomCode.max),
          name: sanitizeString(input.name, FIELD_LIMITS.roomName.max) || 'อาคารใหม่',
          zone: sanitizeString(input.zone, FIELD_LIMITS.building.max),
          totalFloors: Math.max(totalFloors, finalFloors.length),
          floors: finalFloors,
          notes: sanitizeString(input.notes, FIELD_LIMITS.shortNotes.max),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `buildings/${id}`);
      }
    },
    [user]
  );

  const updateBuilding = useCallback(
    async (buildingId: string, input: BuildingFormInput) => {
      const prevBld = buildings.find((b) => b.id === buildingId);
      const nextName = sanitizeString(input.name, FIELD_LIMITS.roomName.max) || 'อาคาร';
      const totalFloors = Math.max(1, Math.min(50, Math.floor(input.totalFloors) || 1));
      const cleanFloors = input.floors
        .map((f) => sanitizeString(f, 40))
        .filter(Boolean)
        .slice(0, 50);
      const finalFloors = cleanFloors.length > 0 ? cleanFloors : generateDefaultFloors(totalFloors);

      try {
        await updateDoc(doc(db, 'buildings', buildingId), {
          code: sanitizeCode(input.code, FIELD_LIMITS.roomCode.max),
          name: nextName,
          zone: sanitizeString(input.zone, FIELD_LIMITS.building.max),
          totalFloors: Math.max(totalFloors, finalFloors.length),
          floors: finalFloors,
          notes: sanitizeString(input.notes, FIELD_LIMITS.shortNotes.max),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `buildings/${buildingId}`);
      }

      // Cascade building rename across linked rooms, equipment, and CM tickets
      if (prevBld && prevBld.name !== nextName) {
        const roomBuildingName = sanitizeString(nextName, FIELD_LIMITS.building.max) || 'อาคาร';
        const syncTasks: Promise<unknown>[] = [];

        for (const room of rooms) {
          const loc = extractBuildingAndFloor(room);
          if (room.buildingId === buildingId || (!room.buildingId && loc.buildingName === prevBld.name)) {
            syncTasks.push(
              updateDoc(doc(db, 'rooms', room.id), {
                buildingId,
                building: roomBuildingName,
                updatedAt: serverTimestamp(),
              }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}`))
            );
          }
        }
        for (const eq of equipment) {
          if (eq.buildingId === buildingId || (!eq.buildingId && eq.buildingName === prevBld.name)) {
            syncTasks.push(
              updateDoc(doc(db, 'equipment', eq.id), {
                buildingId,
                buildingName: nextName,
                updatedAt: serverTimestamp(),
              }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `equipment/${eq.id}`))
            );
          }
        }
        for (const plan of pmPlans) {
          const canTouch =
            isAdmin || plan.status === 'scheduled' || plan.status === 'in_progress';
          if (
            canTouch &&
            (plan.buildingId === buildingId ||
              (!plan.buildingId && plan.buildingName === prevBld.name))
          ) {
            syncTasks.push(
              updateDoc(doc(db, 'pmPlans', plan.id), {
                buildingId,
                buildingName: nextName,
                updatedAt: serverTimestamp(),
              }).catch((err) =>
                handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`)
              )
            );
          }
        }
        for (const ticket of cmTickets) {
          const canTouch = isAdmin || ticket.status !== 'closed';
          if (
            canTouch &&
            (ticket.buildingId === buildingId ||
              (!ticket.buildingId && ticket.buildingName === prevBld.name))
          ) {
            syncTasks.push(
              updateDoc(doc(db, 'cmTickets', ticket.id), {
                buildingId,
                buildingName: nextName,
                updatedAt: serverTimestamp(),
              }).catch((err) =>
                handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`)
              )
            );
          }
        }
        if (syncTasks.length > 0) await Promise.all(syncTasks);
      }
    },
    [buildings, rooms, equipment, pmPlans, cmTickets, isAdmin]
  );

  const deleteBuilding = useCallback(
    async (buildingId: string) => {
      const bld = buildings.find((b) => b.id === buildingId);
      const fallbackBuilding = sanitizeString(bld?.name || 'ไม่ระบุอาคาร', FIELD_LIMITS.building.max);
      const fallbackBuildingLong = sanitizeString(bld?.name || 'ไม่ระบุอาคาร', 120);

      // Clear buildingId references on rooms, equipment, PM plans, and CM tickets while keeping buildingName readable
      const syncTasks: Promise<unknown>[] = [];
      for (const room of rooms) {
        if (room.buildingId === buildingId) {
          syncTasks.push(
            updateDoc(doc(db, 'rooms', room.id), {
              buildingId: '',
              building: sanitizeString(room.building || fallbackBuilding, FIELD_LIMITS.building.max),
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}`))
          );
        }
      }
      for (const eq of equipment) {
        if (eq.buildingId === buildingId) {
          syncTasks.push(
            updateDoc(doc(db, 'equipment', eq.id), {
              buildingId: '',
              buildingName: sanitizeString(eq.buildingName || fallbackBuildingLong, 120),
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `equipment/${eq.id}`))
          );
        }
      }
      for (const plan of pmPlans) {
        const canTouch =
          isAdmin || plan.status === 'scheduled' || plan.status === 'in_progress';
        if (plan.buildingId === buildingId && canTouch) {
          syncTasks.push(
            updateDoc(doc(db, 'pmPlans', plan.id), {
              buildingId: '',
              buildingName: sanitizeString(plan.buildingName || fallbackBuildingLong, 120),
              updatedAt: serverTimestamp(),
            }).catch((err) =>
              handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`)
            )
          );
        }
      }
      for (const ticket of cmTickets) {
        if (ticket.buildingId === buildingId && (isAdmin || ticket.status !== 'closed')) {
          syncTasks.push(
            updateDoc(doc(db, 'cmTickets', ticket.id), {
              buildingId: '',
              buildingName: sanitizeString(ticket.buildingName || fallbackBuildingLong, 120),
              updatedAt: serverTimestamp(),
            }).catch((err) =>
              handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`)
            )
          );
        }
      }
      if (syncTasks.length > 0) await Promise.all(syncTasks);

      try {
        await deleteDoc(doc(db, 'buildings', buildingId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `buildings/${buildingId}`);
      }
    },
    [buildings, rooms, equipment, pmPlans, cmTickets, isAdmin]
  );

  const createRoom = useCallback(
    async (input: RoomFormInput) => {
      if (!user) return;
      const id = makeDocId('room');
      const tempMin = clampNumber(input.tempMin, -10, 50);
      const tempMax = Math.max(tempMin, clampNumber(input.tempMax, -10, 50));
      const rhMin = clampNumber(input.rhMin, 0, 100);
      const rhMax = Math.max(rhMin, clampNumber(input.rhMax, 0, 100));
      const pressureMin = clampNumber(input.pressureMin, -100, 100);
      const pressureMax = Math.max(pressureMin, clampNumber(input.pressureMax, -100, 100));

      try {
        await setDoc(doc(db, 'rooms', id), {
          hospitalId: HOSPITAL_ID,
          code: sanitizeCode(input.code, FIELD_LIMITS.roomCode.max),
          name: sanitizeString(input.name, FIELD_LIMITS.roomName.max) || 'ห้องควบคุมใหม่',
          buildingId: sanitizeString(input.buildingId || '', 128),
          building: sanitizeString(input.building, FIELD_LIMITS.building.max) || 'อาคารหลัก',
          floor: sanitizeString(input.floor || '', 40),
          roomType: input.roomType,
          pressureMode: input.pressureMode,
          tempMin,
          tempMax,
          rhMin,
          rhMax,
          pressureMin,
          pressureMax,
          targetAch: clampNumber(input.targetAch, 0, 100),
          iotNodeId: sanitizeString(input.iotNodeId, FIELD_LIMITS.iotNodeId.max),
          readinessStatus: input.readinessStatus || 'awaiting_data',
          hasReading: false,
          latestTemp: 0,
          latestRh: 0,
          latestPressure: 0,
          latestAch: 0,
          latestInspectorName: '',
          latestCheckDate: '',
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `rooms/${id}`);
      }
    },
    [user]
  );

  const updateRoom = useCallback(
    async (roomId: string, input: RoomFormInput) => {
      const nextName = sanitizeString(input.name, FIELD_LIMITS.roomName.max) || 'ห้องควบคุม';
      const nextBuildingId = sanitizeString(input.buildingId || '', 128);
      const nextBuilding = sanitizeString(input.building, FIELD_LIMITS.building.max) || 'อาคารหลัก';
      const nextFloor = sanitizeString(input.floor || '', 40);
      const tempMin = clampNumber(input.tempMin, -10, 50);
      const tempMax = Math.max(tempMin, clampNumber(input.tempMax, -10, 50));
      const rhMin = clampNumber(input.rhMin, 0, 100);
      const rhMax = Math.max(rhMin, clampNumber(input.rhMax, 0, 100));
      const pressureMin = clampNumber(input.pressureMin, -100, 100);
      const pressureMax = Math.max(pressureMin, clampNumber(input.pressureMax, -100, 100));

      try {
        await updateDoc(doc(db, 'rooms', roomId), {
          code: sanitizeCode(input.code, FIELD_LIMITS.roomCode.max),
          name: nextName,
          buildingId: nextBuildingId,
          building: nextBuilding,
          floor: nextFloor,
          roomType: input.roomType,
          pressureMode: input.pressureMode,
          tempMin,
          tempMax,
          rhMin,
          rhMax,
          pressureMin,
          pressureMax,
          targetAch: clampNumber(input.targetAch, 0, 100),
          iotNodeId: sanitizeString(input.iotNodeId, FIELD_LIMITS.iotNodeId.max),
          readinessStatus: input.readinessStatus || 'awaiting_data',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
      }

      // Cascade room name & building/floor changes across equipment, PM plans, CM tickets, and alarms
      const syncTasks: Promise<unknown>[] = [];
      for (const eq of equipment) {
        if (eq.roomId === roomId) {
          syncTasks.push(
            updateDoc(doc(db, 'equipment', eq.id), {
              roomName: nextName,
              buildingId: nextBuildingId,
              buildingName: nextBuilding,
              floor: nextFloor,
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `equipment/${eq.id}`))
          );
        }
      }
      for (const plan of pmPlans) {
        const canTouch =
          isAdmin || plan.status === 'scheduled' || plan.status === 'in_progress';
        if (canTouch && plan.roomId === roomId && plan.roomName !== nextName) {
          syncTasks.push(
            updateDoc(doc(db, 'pmPlans', plan.id), {
              roomName: nextName,
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`))
          );
        }
      }
      for (const ticket of cmTickets) {
        const canTouch = isAdmin || ticket.status !== 'closed';
        if (canTouch && ticket.roomId === roomId) {
          syncTasks.push(
            updateDoc(doc(db, 'cmTickets', ticket.id), {
              roomName: nextName,
              buildingId: nextBuildingId,
              buildingName: nextBuilding,
              floor: nextFloor,
              updatedAt: serverTimestamp(),
            }).catch((err) =>
              handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`)
            )
          );
        }
      }
      for (const alarm of alarms) {
        const canTouch = isAdmin || alarm.status !== 'resolved';
        if (canTouch && alarm.roomId === roomId && alarm.roomName !== nextName) {
          syncTasks.push(
            updateDoc(doc(db, 'alarms', alarm.id), {
              roomName: nextName,
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `alarms/${alarm.id}`))
          );
        }
      }
      if (syncTasks.length > 0) await Promise.all(syncTasks);
    },
    [equipment, pmPlans, cmTickets, alarms, isAdmin]
  );

  const deleteRoom = useCallback(
    async (roomId: string) => {
      const room = rooms.find((r) => r.id === roomId);
      const roomLoc = room ? extractBuildingAndFloor(room) : null;
      const fallbackBuildingId = room?.buildingId || '';
      const fallbackBuildingName = sanitizeString(
        roomLoc?.buildingName || room?.building || 'ไม่ระบุอาคาร',
        120
      );
      const fallbackFloor = sanitizeString(
        roomLoc && roomLoc.floorLabel !== 'ไม่ระบุชั้น' ? roomLoc.floorLabel : '',
        40
      );

      // Step 1: Unlink equipment and CM tickets (preserving building/floor so schema stays valid)
      const syncTasks: Promise<unknown>[] = [];
      for (const eq of equipment) {
        if (eq.roomId === roomId) {
          syncTasks.push(
            updateDoc(doc(db, 'equipment', eq.id), {
              roomId: '',
              roomName: '',
              buildingId: eq.buildingId || fallbackBuildingId,
              buildingName: sanitizeString(eq.buildingName || fallbackBuildingName, 120),
              floor: sanitizeString(eq.floor || fallbackFloor, 40),
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `equipment/${eq.id}`))
          );
        }
      }
      for (const ticket of cmTickets) {
        if (ticket.roomId === roomId && (isAdmin || ticket.status !== 'closed')) {
          syncTasks.push(
            updateDoc(doc(db, 'cmTickets', ticket.id), {
              roomId: '',
              roomName: '',
              buildingId: ticket.buildingId || fallbackBuildingId,
              buildingName: sanitizeString(ticket.buildingName || fallbackBuildingName, 120),
              floor: sanitizeString(ticket.floor || fallbackFloor, 40),
              updatedAt: serverTimestamp(),
            }).catch((err) =>
              handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`)
            )
          );
        }
      }
      // Step 2: Remove orphan PM plans and alarms tied strictly to this room
      if (isAdmin) {
        for (const plan of pmPlans) {
          if (plan.roomId === roomId) {
            syncTasks.push(
              deleteDoc(doc(db, 'pmPlans', plan.id)).catch((err) =>
                handleFirestoreError(err, OperationType.DELETE, `pmPlans/${plan.id}`)
              )
            );
          }
        }
        for (const alarm of alarms) {
          if (alarm.roomId === roomId) {
            syncTasks.push(
              deleteDoc(doc(db, 'alarms', alarm.id)).catch((err) =>
                handleFirestoreError(err, OperationType.DELETE, `alarms/${alarm.id}`)
              )
            );
          }
        }
      }
      if (syncTasks.length > 0) await Promise.all(syncTasks);

      // Step 3: Delete the room itself
      try {
        await deleteDoc(doc(db, 'rooms', roomId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `rooms/${roomId}`);
      }
    },
    [rooms, equipment, pmPlans, cmTickets, alarms, isAdmin]
  );

  const createEquipment = useCallback(
    async (input: EquipmentFormInput) => {
      if (!user) return;
      const room = input.roomId ? rooms.find((r) => r.id === input.roomId) : undefined;
      const roomLoc = room ? extractBuildingAndFloor(room) : null;
      const matchedBld =
        buildings.find((b) => b.id === input.buildingId) ||
        buildings.find((b) => b.name === input.buildingName) ||
        (room?.buildingId ? buildings.find((b) => b.id === room.buildingId) : undefined) ||
        (roomLoc ? buildings.find((b) => b.name === roomLoc.buildingName) : undefined);

      const resolvedBuildingId = matchedBld?.id || input.buildingId || room?.buildingId || '';
      const resolvedBuildingName = sanitizeString(
        matchedBld?.name || input.buildingName || roomLoc?.buildingName || '',
        120
      );
      const resolvedFloor = sanitizeString(
        input.floor || (roomLoc && roomLoc.floorLabel !== 'ไม่ระบุชั้น' ? roomLoc.floorLabel : ''),
        40
      );

      if (!room && !resolvedBuildingName) {
        throw new Error('กรุณาเลือกอาคารหรือห้องควบคุมที่ติดตั้งเครื่องปรับอากาศ');
      }

      const matchedVendor = vendors.find((v) => v.id === input.vendorId);
      const resolvedServiceGroup: AcServiceGroup = input.serviceGroup === 'general' ? 'general' : 'specialized';
      const resolvedAreaType = resolvedServiceGroup === 'general' ? input.areaType || 'WARD' : '';
      const resolvedDepartmentName = sanitizeString(input.departmentName || '', 120);
      const resolvedBtu = clampNumber(input.btuCapacity || 0, 0, 500000);
      const fallbackLocation =
        [resolvedBuildingName, resolvedFloor, resolvedDepartmentName].filter(Boolean).join(' ') ||
        'โรงพยาบาลสุรินทร์';
      const id = makeDocId('eq');
      try {
        await setDoc(doc(db, 'equipment', id), {
          hospitalId: HOSPITAL_ID,
          serviceGroup: resolvedServiceGroup,
          areaType: resolvedAreaType,
          departmentName: resolvedDepartmentName,
          btuCapacity: resolvedBtu,
          buildingId: resolvedBuildingId,
          buildingName: resolvedBuildingName,
          floor: resolvedFloor,
          roomId: room ? room.id : '',
          roomName: room ? sanitizeString(room.name, FIELD_LIMITS.roomName.max) : '',
          assetCode: sanitizeCode(input.assetCode, FIELD_LIMITS.assetCode.max, true),
          durableGoodsNo: sanitizeString(input.durableGoodsNo || '', FIELD_LIMITS.durableGoodsNo.max),
          name: sanitizeString(input.name, FIELD_LIMITS.equipmentName.max) || 'อุปกรณ์ระบบปรับอากาศ',
          category: input.category,
          brand: sanitizeString(input.brand, FIELD_LIMITS.brand.max) || '-',
          model: sanitizeString(input.model, FIELD_LIMITS.model.max) || '-',
          serialNumber: sanitizeString(input.serialNumber, FIELD_LIMITS.serialNumber.max),
          location: sanitizeString(input.location, FIELD_LIMITS.location.max) || fallbackLocation,
          installDate: sanitizeString(input.installDate, 20),
          pmCycle: input.pmCycle,
          status: input.status,
          vendorId: matchedVendor ? matchedVendor.id : '',
          vendorName: sanitizeString(
            matchedVendor ? matchedVendor.name : input.vendorName || '',
            FIELD_LIMITS.vendorName.max
          ),
          cleaningCostPerCycle: clampNumber(input.cleaningCostPerCycle || 0, 0, 10000000),
          notes: sanitizeString(input.notes, FIELD_LIMITS.shortNotes.max),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `equipment/${id}`);
      }
    },
    [user, buildings, rooms, vendors]
  );

  const updateEquipment = useCallback(
    async (equipmentId: string, input: EquipmentFormInput) => {
      const prevEq = equipment.find((e) => e.id === equipmentId);
      const room = input.roomId ? rooms.find((r) => r.id === input.roomId) : undefined;
      const roomLoc = room ? extractBuildingAndFloor(room) : null;
      const matchedBld =
        buildings.find((b) => b.id === input.buildingId) ||
        buildings.find((b) => b.name === input.buildingName) ||
        (room?.buildingId ? buildings.find((b) => b.id === room.buildingId) : undefined) ||
        (roomLoc ? buildings.find((b) => b.name === roomLoc.buildingName) : undefined);

      const resolvedBuildingId = matchedBld?.id || input.buildingId || room?.buildingId || '';
      const resolvedBuildingName = sanitizeString(
        matchedBld?.name || input.buildingName || roomLoc?.buildingName || '',
        120
      );
      const resolvedFloor = sanitizeString(
        input.floor || (roomLoc && roomLoc.floorLabel !== 'ไม่ระบุชั้น' ? roomLoc.floorLabel : ''),
        40
      );

      if (!room && !resolvedBuildingName) {
        throw new Error('กรุณาเลือกอาคารหรือห้องควบคุมที่ติดตั้งเครื่องปรับอากาศ');
      }

      const matchedVendor = vendors.find((v) => v.id === input.vendorId);
      const resolvedServiceGroup: AcServiceGroup =
        input.serviceGroup === 'general'
          ? 'general'
          : input.serviceGroup === 'specialized'
            ? 'specialized'
            : prevEq?.serviceGroup || 'specialized';
      const resolvedAreaType =
        resolvedServiceGroup === 'general' ? input.areaType || prevEq?.areaType || 'WARD' : '';
      const resolvedDepartmentName = sanitizeString(
        input.departmentName !== undefined ? input.departmentName : prevEq?.departmentName || '',
        120
      );
      const resolvedBtu = clampNumber(
        input.btuCapacity !== undefined ? input.btuCapacity : prevEq?.btuCapacity || 0,
        0,
        500000
      );
      const resolvedAssetCode = sanitizeCode(input.assetCode, FIELD_LIMITS.assetCode.max, true);
      const resolvedName =
        sanitizeString(input.name, FIELD_LIMITS.equipmentName.max) || 'อุปกรณ์ระบบปรับอากาศ';
      const resolvedRoomId = room ? room.id : '';
      const resolvedRoomName = room ? sanitizeString(room.name, FIELD_LIMITS.roomName.max) : '';
      const resolvedVendorId = matchedVendor ? matchedVendor.id : '';
      const resolvedVendorName = sanitizeString(
        matchedVendor ? matchedVendor.name : input.vendorName || '',
        FIELD_LIMITS.vendorName.max
      );
      const fallbackLocation =
        [resolvedBuildingName, resolvedFloor, resolvedDepartmentName].filter(Boolean).join(' ') ||
        'โรงพยาบาลสุรินทร์';

      try {
        await updateDoc(doc(db, 'equipment', equipmentId), {
          serviceGroup: resolvedServiceGroup,
          areaType: resolvedAreaType,
          departmentName: resolvedDepartmentName,
          btuCapacity: resolvedBtu,
          buildingId: resolvedBuildingId,
          buildingName: resolvedBuildingName,
          floor: resolvedFloor,
          roomId: resolvedRoomId,
          roomName: resolvedRoomName,
          assetCode: resolvedAssetCode,
          durableGoodsNo: sanitizeString(input.durableGoodsNo || '', FIELD_LIMITS.durableGoodsNo.max),
          name: resolvedName,
          category: input.category,
          brand: sanitizeString(input.brand, FIELD_LIMITS.brand.max) || '-',
          model: sanitizeString(input.model, FIELD_LIMITS.model.max) || '-',
          serialNumber: sanitizeString(input.serialNumber, FIELD_LIMITS.serialNumber.max),
          location: sanitizeString(input.location, FIELD_LIMITS.location.max) || fallbackLocation,
          installDate: sanitizeString(input.installDate, 20),
          pmCycle: input.pmCycle,
          status: input.status,
          vendorId: resolvedVendorId,
          vendorName: resolvedVendorName,
          cleaningCostPerCycle: clampNumber(input.cleaningCostPerCycle || 0, 0, 10000000),
          notes: sanitizeString(input.notes, FIELD_LIMITS.shortNotes.max),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `equipment/${equipmentId}`);
      }

      // Cascade equipment metadata changes to linked PM plans and CM tickets
      const nextEqLabel = sanitizeString(`${resolvedAssetCode} · ${resolvedName}`, 120);
      const vendorChanged = prevEq ? (prevEq.vendorId || '') !== resolvedVendorId : false;
      const syncTasks: Promise<unknown>[] = [];

      for (const plan of pmPlans) {
        if (plan.equipmentId !== equipmentId) continue;
        const isPending = plan.status === 'scheduled' || plan.status === 'in_progress';
        if (!isPending && !isAdmin) continue;

        const patch: Record<string, unknown> = {
          equipmentName: nextEqLabel,
          updatedAt: serverTimestamp(),
        };
        if (isPending) {
          patch.serviceGroup = resolvedServiceGroup;
          patch.buildingId = resolvedBuildingId;
          patch.buildingName = resolvedBuildingName;
          patch.floor = resolvedFloor;
          patch.departmentName = resolvedDepartmentName;
          patch.roomId = resolvedRoomId;
          patch.roomName = resolvedRoomName;
          if (vendorChanged && (!plan.vendorId || plan.vendorId === (prevEq?.vendorId || ''))) {
            patch.vendorId = resolvedVendorId;
            patch.vendorName = resolvedVendorName;
          }
        }
        syncTasks.push(
          updateDoc(doc(db, 'pmPlans', plan.id), patch).catch((err) =>
            handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`)
          )
        );
      }

      for (const ticket of cmTickets) {
        if (ticket.equipmentId !== equipmentId) continue;
        const isClosed = ticket.status === 'closed';
        if (isClosed && !isAdmin) continue;

        const patch: Record<string, unknown> = {
          equipmentName: nextEqLabel,
          updatedAt: serverTimestamp(),
        };
        if (!isClosed) {
          patch.serviceGroup = resolvedServiceGroup;
          patch.departmentName = resolvedDepartmentName;
          patch.buildingId = resolvedBuildingId;
          patch.buildingName = resolvedBuildingName;
          patch.floor = resolvedFloor;
          patch.roomId = resolvedRoomId;
          patch.roomName = resolvedRoomName;
          if (vendorChanged && (!ticket.vendorId || ticket.vendorId === (prevEq?.vendorId || ''))) {
            patch.vendorId = resolvedVendorId;
            patch.vendorName = resolvedVendorName;
          }
        }
        syncTasks.push(
          updateDoc(doc(db, 'cmTickets', ticket.id), patch).catch((err) =>
            handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`)
          )
        );
      }

      if (syncTasks.length > 0) await Promise.all(syncTasks);
    },
    [buildings, rooms, vendors, equipment, pmPlans, cmTickets, isAdmin]
  );

  const deleteEquipment = useCallback(
    async (equipmentId: string, options?: DeleteEquipmentOptions) => {
      const targetEq = equipment.find((e) => e.id === equipmentId);
      const parentRoom = targetEq?.roomId ? rooms.find((r) => r.id === targetEq.roomId) : undefined;
      const roomLoc = parentRoom ? extractBuildingAndFloor(parentRoom) : null;
      const fallbackBuildingId = targetEq?.buildingId || parentRoom?.buildingId || '';
      const fallbackBuildingName = sanitizeString(
        targetEq?.buildingName || roomLoc?.buildingName || 'ไม่ระบุอาคาร',
        120
      );
      const fallbackFloor = sanitizeString(
        targetEq?.floor || (roomLoc && roomLoc.floorLabel !== 'ไม่ระบุชั้น' ? roomLoc.floorLabel : ''),
        40
      );
      const fallbackLabel = targetEq ? `${targetEq.assetCode} · ${targetEq.name}` : 'เครื่องปรับอากาศ';
      const deletePendingPm = options?.deletePendingPm !== false;

      // Step 1: Sync or remove linked PM plans and unlink CM tickets
      const syncTasks: Promise<unknown>[] = [];

      for (const plan of pmPlans) {
        if (plan.equipmentId !== equipmentId) continue;
        const isPending = plan.status === 'scheduled' || plan.status === 'in_progress';
        if (isPending && deletePendingPm && isAdmin) {
          syncTasks.push(
            deleteDoc(doc(db, 'pmPlans', plan.id)).catch((err) =>
              handleFirestoreError(err, OperationType.DELETE, `pmPlans/${plan.id}`)
            )
          );
        } else if (isPending) {
          syncTasks.push(
            updateDoc(doc(db, 'pmPlans', plan.id), {
              equipmentId: '',
              equipmentName: '',
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`))
          );
        } else if (isAdmin) {
          // Completed/cancelled PM history: clear dangling equipmentId while keeping readable audit label
          syncTasks.push(
            updateDoc(doc(db, 'pmPlans', plan.id), {
              equipmentId: '',
              equipmentName: markRemovedLabel(plan.equipmentName, fallbackLabel),
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`))
          );
        }
      }

      for (const ticket of cmTickets) {
        if (ticket.equipmentId !== equipmentId) continue;
        if (ticket.status === 'closed' && !isAdmin) continue;
        syncTasks.push(
          updateDoc(doc(db, 'cmTickets', ticket.id), {
            equipmentId: '',
            equipmentName: markRemovedLabel(ticket.equipmentName, fallbackLabel),
            buildingId: ticket.buildingId || fallbackBuildingId,
            buildingName: sanitizeString(ticket.buildingName || fallbackBuildingName, 120),
            floor: sanitizeString(ticket.floor || fallbackFloor, 40),
            updatedAt: serverTimestamp(),
          }).catch((err) =>
            handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`)
          )
        );
      }

      if (syncTasks.length > 0) await Promise.all(syncTasks);

      // Step 2: Delete equipment document
      try {
        await deleteDoc(doc(db, 'equipment', equipmentId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `equipment/${equipmentId}`);
      }
    },
    [equipment, rooms, pmPlans, cmTickets, isAdmin]
  );

  const recordInspection = useCallback(
    async (input: InspectionFormInput) => {
      if (!user) return { overallStatus: 'normal' as const, reasons: [] as string[] };
      const room = rooms.find((r) => r.id === input.roomId);
      if (!room) throw new Error('กรุณาเลือกห้องที่ต้องการตรวจสอบ');

      const temperature = clampNumber(input.temperature, -10, 50);
      const humidity = clampNumber(input.humidity, 0, 100);
      const differentialPressure = clampNumber(input.differentialPressure, -100, 100);
      const airChanges = clampNumber(input.airChanges, 0, 100);
      const checkDate = FIELD_LIMITS.dateIso.pattern.test(input.checkDate)
        ? input.checkDate
        : todayIsoDate();
      const inspectorName =
        sanitizeString(input.inspectorName, FIELD_LIMITS.inspectorName.max) ||
        staffProfile?.displayName ||
        'เจ้าหน้าที่วิศวกรรม';

      const evaluation = evaluateRoomInspection(room, {
        ...input,
        temperature,
        humidity,
        differentialPressure,
        airChanges,
      });

      const inspId = makeDocId('insp');
      try {
        await setDoc(doc(db, 'inspections', inspId), {
          hospitalId: HOSPITAL_ID,
          roomId: room.id,
          roomName: sanitizeString(room.name, FIELD_LIMITS.roomName.max),
          roomType: room.roomType,
          checkDate,
          checkShift: input.checkShift,
          sourceType: input.sourceType,
          temperature,
          humidity,
          differentialPressure,
          airChanges,
          ahuStatus: input.ahuStatus,
          supplyFanStatus: input.supplyFanStatus,
          exhaustFanStatus: input.exhaustFanStatus,
          preFilterStatus: input.preFilterStatus,
          mediumFilterStatus: input.mediumFilterStatus,
          hepaFilterStatus: input.hepaFilterStatus,
          noiseVibrationStatus: input.noiseVibrationStatus,
          drainLeakStatus: input.drainLeakStatus,
          pressureGaugeStatus: input.pressureGaugeStatus,
          alarmSystemStatus: input.alarmSystemStatus,
          doorSealStatus: input.doorSealStatus,
          overallStatus: evaluation.overallStatus,
          abnormalReasons: sanitizeString(evaluation.reasons.join('; '), 500),
          inspectorName,
          notes: sanitizeString(input.notes, FIELD_LIMITS.notes.max),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `inspections/${inspId}`);
      }

      // Update Room latest reading snapshot
      try {
        await updateDoc(doc(db, 'rooms', room.id), {
          readinessStatus: evaluation.overallStatus === 'normal' ? 'ready' : 'abnormal',
          hasReading: true,
          latestTemp: temperature,
          latestRh: humidity,
          latestPressure: differentialPressure,
          latestAch: airChanges,
          latestInspectorName: inspectorName,
          latestCheckDate: checkDate,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}`);
      }

      // Create Alarm automatically if out of spec
      if (evaluation.overallStatus === 'abnormal') {
        const alarmId = makeDocId('alarm');
        try {
          await setDoc(doc(db, 'alarms', alarmId), {
            hospitalId: HOSPITAL_ID,
            roomId: room.id,
            roomName: sanitizeString(room.name, FIELD_LIMITS.roomName.max),
            parameter: evaluation.primaryParameter,
            measuredValue: evaluation.measuredValue,
            standardRange: evaluation.standardRange,
            severity: evaluation.severity,
            message: sanitizeString(evaluation.reasons.join(' · '), 400),
            status: 'active',
            acknowledgedBy: '',
            linkedCmTicketCode: '',
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `alarms/${alarmId}`);
        }
      }

      return evaluation;
    },
    [user, rooms, staffProfile]
  );

  const createPmPlan = useCallback(
    async (input: PmFormInput) => {
      if (!user) return;
      const room = input.roomId ? rooms.find((r) => r.id === input.roomId) : undefined;
      const roomLoc = room ? extractBuildingAndFloor(room) : null;
      const eq = input.equipmentId ? equipment.find((e) => e.id === input.equipmentId) : undefined;

      const matchedBld =
        buildings.find((b) => b.id === input.buildingId) ||
        buildings.find((b) => b.name === input.buildingName) ||
        (room?.buildingId ? buildings.find((b) => b.id === room.buildingId) : undefined) ||
        (roomLoc ? buildings.find((b) => b.name === roomLoc.buildingName) : undefined) ||
        (eq?.buildingId ? buildings.find((b) => b.id === eq.buildingId) : undefined) ||
        (eq?.buildingName ? buildings.find((b) => b.name === eq.buildingName) : undefined);

      const resolvedBuildingId =
        matchedBld?.id || input.buildingId || room?.buildingId || eq?.buildingId || '';
      const resolvedBuildingName = sanitizeString(
        matchedBld?.name ||
          input.buildingName ||
          roomLoc?.buildingName ||
          eq?.buildingName ||
          '',
        120
      );
      const resolvedFloor = sanitizeString(
        input.floor ||
          (roomLoc && roomLoc.floorLabel !== 'ไม่ระบุชั้น' ? roomLoc.floorLabel : '') ||
          eq?.floor ||
          '',
        40
      );
      const resolvedDepartmentName = sanitizeString(
        input.departmentName || eq?.departmentName || '',
        120
      );
      const resolvedServiceGroup: AcServiceGroup =
        input.serviceGroup || eq?.serviceGroup || (room ? 'specialized' : 'general');

      if (!room && !resolvedBuildingName) {
        throw new Error('กรุณาเลือกห้องควบคุม หรือเลือกอาคาร/เครื่องปรับอากาศที่ต้องการวางแผน PM');
      }

      const matchedVendor = vendors.find((v) => v.id === input.vendorId);
      const id = makeDocId('pm');
      const dueDate = FIELD_LIMITS.dateIso.pattern.test(input.dueDate)
        ? input.dueDate
        : todayIsoDate();

      try {
        await setDoc(doc(db, 'pmPlans', id), {
          hospitalId: HOSPITAL_ID,
          serviceGroup: resolvedServiceGroup,
          buildingId: resolvedBuildingId,
          buildingName: resolvedBuildingName,
          floor: resolvedFloor,
          departmentName: resolvedDepartmentName,
          roomId: room ? room.id : '',
          roomName: room ? sanitizeString(room.name, FIELD_LIMITS.roomName.max) : '',
          equipmentId: eq ? eq.id : '',
          equipmentName: eq
            ? sanitizeString(`${eq.assetCode} · ${eq.name}`, 120)
            : '',
          title: sanitizeString(input.title, FIELD_LIMITS.title.max) || 'แผนบำรุงรักษาเชิงป้องกัน',
          frequency: input.frequency,
          checklistSummary:
            sanitizeString(input.checklistSummary, FIELD_LIMITS.notes.max) ||
            'ตรวจเช็กตามมาตรฐาน PM',
          dueDate,
          assignedTo:
            sanitizeString(input.assignedTo, FIELD_LIMITS.inspectorName.max) ||
            'ทีมวิศวกรรมทางการแพทย์',
          status: 'scheduled',
          completedDate: '',
          completedBy: '',
          resultNotes: '',
          vendorId: matchedVendor ? matchedVendor.id : eq?.vendorId || '',
          vendorName: sanitizeString(
            matchedVendor ? matchedVendor.name : input.vendorName || eq?.vendorName || '',
            FIELD_LIMITS.vendorName.max
          ),
          serviceCost: clampNumber(
            input.serviceCost ?? eq?.cleaningCostPerCycle ?? 0,
            0,
            10000000
          ),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `pmPlans/${id}`);
      }
    },
    [user, buildings, rooms, equipment, vendors]
  );

  const updatePmExecution = useCallback(
    async (
      plan: PmPlan,
      nextStatus: PmStatus,
      resultNotes: string,
      completedBy: string,
      scheduleNextCycle: boolean,
      vendorId?: string,
      serviceCost?: number
    ) => {
      if (!user) return;
      const today = todayIsoDate();
      const performer =
        sanitizeString(completedBy, FIELD_LIMITS.inspectorName.max) ||
        staffProfile?.displayName ||
        'เจ้าหน้าที่วิศวกรรม';
      const resolvedVendorId = vendorId !== undefined ? vendorId : plan.vendorId || '';
      const matchedVendor = vendors.find((v) => v.id === resolvedVendorId);
      const resolvedVendorName = matchedVendor
        ? matchedVendor.name
        : resolvedVendorId === ''
          ? ''
          : plan.vendorName || '';
      const resolvedCost = clampNumber(
        serviceCost !== undefined ? serviceCost : plan.serviceCost || 0,
        0,
        10000000
      );

      try {
        await updateDoc(doc(db, 'pmPlans', plan.id), {
          status: nextStatus,
          completedDate: nextStatus === 'completed' ? today : plan.completedDate,
          completedBy: nextStatus === 'completed' ? performer : plan.completedBy,
          resultNotes: sanitizeString(resultNotes, FIELD_LIMITS.notes.max),
          vendorId: resolvedVendorId,
          vendorName: sanitizeString(resolvedVendorName, FIELD_LIMITS.vendorName.max),
          serviceCost: resolvedCost,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `pmPlans/${plan.id}`);
      }

      if (nextStatus === 'completed' && scheduleNextCycle) {
        const nextId = makeDocId('pm');
        const nextDue = getNextPmDueDate(today, plan.frequency);
        try {
          await setDoc(doc(db, 'pmPlans', nextId), {
            hospitalId: HOSPITAL_ID,
            serviceGroup: plan.serviceGroup || (plan.roomId ? 'specialized' : 'general'),
            buildingId: plan.buildingId || '',
            buildingName: plan.buildingName || '',
            floor: plan.floor || '',
            departmentName: plan.departmentName || '',
            roomId: plan.roomId,
            roomName: plan.roomName,
            equipmentId: plan.equipmentId,
            equipmentName: plan.equipmentName,
            title: plan.title,
            frequency: plan.frequency,
            checklistSummary: plan.checklistSummary,
            dueDate: nextDue,
            assignedTo: plan.assignedTo,
            status: 'scheduled',
            completedDate: '',
            completedBy: '',
            resultNotes: '',
            vendorId: resolvedVendorId,
            vendorName: sanitizeString(resolvedVendorName, FIELD_LIMITS.vendorName.max),
            serviceCost: resolvedCost,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `pmPlans/${nextId}`);
        }
      }
    },
    [user, staffProfile, vendors]
  );

  const deletePmPlan = useCallback(
    async (pmId: string) => {
      if (!user || !isAdmin) {
        throw new Error('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบแผน PM ได้');
      }
      if (!pmId) return;
      try {
        await deleteDoc(doc(db, 'pmPlans', pmId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `pmPlans/${pmId}`);
        throw err;
      }
    },
    [user, isAdmin]
  );

  const createCmTicket = useCallback(
    async (input: CmFormInput) => {
      if (!user) return '';
      const room = input.roomId ? rooms.find((r) => r.id === input.roomId) : undefined;
      const roomLoc = room ? extractBuildingAndFloor(room) : null;
      const eq = input.equipmentId ? equipment.find((e) => e.id === input.equipmentId) : undefined;
      const matchedBld =
        buildings.find((b) => b.id === input.buildingId) ||
        buildings.find((b) => b.name === input.buildingName) ||
        (room?.buildingId ? buildings.find((b) => b.id === room.buildingId) : undefined) ||
        (roomLoc ? buildings.find((b) => b.name === roomLoc.buildingName) : undefined) ||
        (eq?.buildingId ? buildings.find((b) => b.id === eq.buildingId) : undefined) ||
        (eq?.buildingName ? buildings.find((b) => b.name === eq.buildingName) : undefined);

      const resolvedBuildingId = matchedBld?.id || input.buildingId || room?.buildingId || eq?.buildingId || '';
      const resolvedBuildingName = sanitizeString(
        matchedBld?.name ||
          input.buildingName ||
          roomLoc?.buildingName ||
          eq?.buildingName ||
          '',
        120
      );
      const resolvedFloor = sanitizeString(
        input.floor ||
          (roomLoc && roomLoc.floorLabel !== 'ไม่ระบุชั้น' ? roomLoc.floorLabel : '') ||
          eq?.floor ||
          '',
        40
      );
      const resolvedDepartmentName = sanitizeString(
        input.departmentName || eq?.departmentName || '',
        120
      );
      const resolvedServiceGroup: AcServiceGroup =
        input.serviceGroup || eq?.serviceGroup || (room ? 'specialized' : 'general');

      if (!room && !resolvedBuildingName) {
        throw new Error('กรุณาเลือกอาคารหรือห้องที่ต้องการแจ้งซ่อม');
      }

      const matchedVendor = vendors.find((v) => v.id === input.vendorId);
      const id = makeDocId('cm');
      const year = new Date().getFullYear();
      const seq = String(cmTickets.length + 1).padStart(3, '0');
      const ticketCode = sanitizeCode(`CM-${year}-${seq}`, FIELD_LIMITS.ticketCode.max);
      const assignedTo = sanitizeString(input.assignedTo, FIELD_LIMITS.inspectorName.max);
      const initialStatus: CmStatus = assignedTo ? 'assigned' : 'open';

      try {
        await setDoc(doc(db, 'cmTickets', id), {
          hospitalId: HOSPITAL_ID,
          ticketCode,
          serviceGroup: resolvedServiceGroup,
          departmentName: resolvedDepartmentName,
          buildingId: resolvedBuildingId,
          buildingName: resolvedBuildingName,
          floor: resolvedFloor,
          roomId: room ? room.id : '',
          roomName: room ? sanitizeString(room.name, FIELD_LIMITS.roomName.max) : '',
          equipmentId: eq ? eq.id : '',
          equipmentName: eq
            ? sanitizeString(`${eq.assetCode} · ${eq.name}`, 120)
            : '',
          issueTitle: sanitizeString(input.issueTitle, FIELD_LIMITS.title.max) || 'แจ้งซ่อมระบบปรับอากาศ',
          issueDescription:
            sanitizeString(input.issueDescription, FIELD_LIMITS.issueDescription.max) ||
            'พบความผิดปกติของระบบปรับอากาศ',
          priority: input.priority,
          status: initialStatus,
          reportedByName:
            sanitizeString(input.reportedByName, FIELD_LIMITS.inspectorName.max) ||
            staffProfile?.displayName ||
            'เจ้าหน้าที่แจ้งซ่อม',
          assignedTo,
          rootCause: '',
          repairAction: '',
          partsUsed: '',
          resolvedByName: '',
          resolvedDate: '',
          vendorId: matchedVendor ? matchedVendor.id : eq?.vendorId || '',
          vendorName: sanitizeString(
            matchedVendor ? matchedVendor.name : input.vendorName || eq?.vendorName || '',
            FIELD_LIMITS.vendorName.max
          ),
          repairCost: clampNumber(input.repairCost || 0, 0, 10000000),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `cmTickets/${id}`);
      }

      if (input.linkedAlarmId) {
        try {
          await updateDoc(doc(db, 'alarms', input.linkedAlarmId), {
            status: 'acknowledged',
            acknowledgedBy:
              staffProfile?.displayName || user.displayName || 'เจ้าหน้าที่วิศวกรรม',
            linkedCmTicketCode: ticketCode,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `alarms/${input.linkedAlarmId}`);
        }
      }

      return ticketCode;
    },
    [user, buildings, rooms, equipment, vendors, cmTickets.length, staffProfile]
  );

  const updateCmTicket = useCallback(
    async (
      ticket: CmTicket,
      updates: {
        status: CmStatus;
        assignedTo: string;
        rootCause: string;
        repairAction: string;
        partsUsed: string;
        resolvedByName: string;
        vendorId: string;
        repairCost: number;
        issueTitle?: string;
        issueDescription?: string;
        priority?: CmPriority;
        reportedByName?: string;
        departmentName?: string;
        resolvedDate?: string;
      }
    ) => {
      const today = todayIsoDate();
      const isDone = updates.status === 'resolved' || updates.status === 'closed';
      const matchedVendor = vendors.find((v) => v.id === updates.vendorId);
      const resolvedVendorName = matchedVendor
        ? matchedVendor.name
        : updates.vendorId === ''
          ? ''
          : ticket.vendorName || '';
      const payload: Record<string, unknown> = {
        status: updates.status,
        assignedTo: sanitizeString(updates.assignedTo, FIELD_LIMITS.inspectorName.max),
        rootCause: sanitizeString(updates.rootCause, FIELD_LIMITS.shortNotes.max),
        repairAction: sanitizeString(updates.repairAction, FIELD_LIMITS.issueDescription.max),
        partsUsed: sanitizeString(updates.partsUsed, 400),
        resolvedByName: isDone
          ? sanitizeString(
              updates.resolvedByName || updates.assignedTo || staffProfile?.displayName || 'ช่างซ่อมบำรุง',
              FIELD_LIMITS.inspectorName.max
            )
          : sanitizeString(updates.resolvedByName, FIELD_LIMITS.inspectorName.max),
        resolvedDate:
          isAdmin && updates.resolvedDate !== undefined
            ? sanitizeString(updates.resolvedDate, 20)
            : isDone
              ? ticket.resolvedDate || today
              : ticket.resolvedDate,
        vendorId: updates.vendorId || '',
        vendorName: sanitizeString(resolvedVendorName, FIELD_LIMITS.vendorName.max),
        repairCost: clampNumber(updates.repairCost || 0, 0, 10000000),
        updatedAt: serverTimestamp(),
      };

      // Admin-only full ticket metadata edits (preserves strict affectedKeys for non-admin staff)
      if (isAdmin) {
        if (updates.issueTitle !== undefined) {
          payload.issueTitle = sanitizeString(
            updates.issueTitle || ticket.issueTitle,
            FIELD_LIMITS.title.max
          );
        }
        if (updates.issueDescription !== undefined) {
          payload.issueDescription = sanitizeString(
            updates.issueDescription || ticket.issueDescription,
            FIELD_LIMITS.issueDescription.max
          );
        }
        if (updates.priority !== undefined) {
          payload.priority = updates.priority;
        }
        if (updates.reportedByName !== undefined) {
          payload.reportedByName = sanitizeString(
            updates.reportedByName || ticket.reportedByName,
            FIELD_LIMITS.inspectorName.max
          );
        }
        if (updates.departmentName !== undefined) {
          payload.departmentName = sanitizeString(updates.departmentName, 120);
        }
      }

      try {
        await updateDoc(doc(db, 'cmTickets', ticket.id), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `cmTickets/${ticket.id}`);
        throw err;
      }
    },
    [staffProfile, vendors, isAdmin]
  );

  const deleteCmTicket = useCallback(
    async (ticketId: string) => {
      if (!user || !isAdmin) {
        throw new Error('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบใบแจ้งซ่อม CM ได้');
      }
      if (!ticketId) return;
      try {
        await deleteDoc(doc(db, 'cmTickets', ticketId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `cmTickets/${ticketId}`);
        throw err;
      }
    },
    [user, isAdmin]
  );

  const updateAlarmStatus = useCallback(
    async (alarm: EngineeringAlarm, status: 'acknowledged' | 'resolved') => {
      const actor =
        staffProfile?.displayName || user?.displayName || 'เจ้าหน้าที่วิศวกรรม';
      try {
        await updateDoc(doc(db, 'alarms', alarm.id), {
          status,
          acknowledgedBy: sanitizeString(actor, FIELD_LIMITS.inspectorName.max),
          linkedCmTicketCode: alarm.linkedCmTicketCode,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `alarms/${alarm.id}`);
      }
    },
    [staffProfile, user]
  );

  const updateCleaningPlan2570Item = useCallback(
    async (
      planItemId: string,
      itemNo: number,
      updates: {
        status: CleaningPlan2570Status;
        completedDate?: string;
        checkedBy?: string;
        vendorName?: string;
        actualCost?: number;
        notes?: string;
        planFields?: {
          department?: string;
          buildingName?: string;
          floorLabel?: string;
          acType?: string;
          btuRange?: string;
          categoryGroup?: 'general' | 'specialized';
          roundNumber?: number;
          roundLabel?: string;
          description?: string;
          unitCount?: number;
          unitPrice?: number;
          plannedAmount?: number;
        };
      }
    ) => {
      if (!user) return;
      const existing = cleaningPlan2570Records.find(
        (r) => r.planItemId === planItemId || r.id === planItemId
      );
      const actor =
        staffProfile?.displayName || user.displayName || 'เจ้าหน้าที่วิศวกรรม';
      const resolvedCompletedDate =
        updates.status === 'completed'
          ? sanitizeString(updates.completedDate || todayIsoDate(), 20)
          : sanitizeString(updates.completedDate ?? (existing?.completedDate || ''), 20);
      const resolvedCheckedBy =
        updates.status === 'completed'
          ? sanitizeString(updates.checkedBy || actor, FIELD_LIMITS.inspectorName.max)
          : sanitizeString(
              updates.checkedBy ?? (existing?.checkedBy || ''),
              FIELD_LIMITS.inspectorName.max
            );
      const resolvedVendorName = sanitizeString(
        updates.vendorName ?? (existing?.vendorName || ''),
        FIELD_LIMITS.vendorName.max
      );
      const resolvedActualCost = clampNumber(
        updates.actualCost ?? (existing?.actualCost || 0),
        0,
        10000000
      );
      const resolvedNotes = sanitizeString(
        updates.notes ?? (existing?.notes || ''),
        FIELD_LIMITS.notes.max
      );

      const adminMetaPayload: Record<string, unknown> = {};
      if (isAdmin && updates.planFields) {
        const pf = updates.planFields;
        if (pf.department !== undefined) {
          adminMetaPayload.department = sanitizeString(pf.department, 120);
        }
        if (pf.buildingName !== undefined) {
          adminMetaPayload.buildingName = sanitizeString(pf.buildingName, 120);
        }
        if (pf.floorLabel !== undefined) {
          adminMetaPayload.floorLabel = sanitizeString(pf.floorLabel, 60);
        }
        if (pf.acType !== undefined) {
          adminMetaPayload.acType = sanitizeString(pf.acType, 80);
        }
        if (pf.btuRange !== undefined) {
          adminMetaPayload.btuRange = sanitizeString(pf.btuRange, 80);
        }
        if (pf.categoryGroup !== undefined) {
          adminMetaPayload.categoryGroup = pf.categoryGroup;
        }
        if (pf.roundNumber !== undefined) {
          adminMetaPayload.roundNumber = clampNumber(Math.round(pf.roundNumber), 0, 12);
        }
        if (pf.roundLabel !== undefined) {
          adminMetaPayload.roundLabel = sanitizeString(pf.roundLabel, 60);
        }
        if (pf.description !== undefined) {
          adminMetaPayload.description = sanitizeString(pf.description, 400);
        }
        if (pf.unitCount !== undefined) {
          adminMetaPayload.unitCount = clampNumber(Math.round(pf.unitCount), 0, 10000);
        }
        if (pf.unitPrice !== undefined) {
          adminMetaPayload.unitPrice = clampNumber(pf.unitPrice, 0, 10000000);
        }
        if (pf.plannedAmount !== undefined) {
          adminMetaPayload.plannedAmount = clampNumber(pf.plannedAmount, 0, 10000000);
        }
      }

      if (existing) {
        if (!isAdmin && existing.status === 'completed') {
          return;
        }
        try {
          await updateDoc(doc(db, 'cleaningPlan2570', planItemId), {
            status: updates.status,
            completedDate: resolvedCompletedDate,
            checkedBy: resolvedCheckedBy,
            vendorName: resolvedVendorName,
            actualCost: resolvedActualCost,
            notes: resolvedNotes,
            ...adminMetaPayload,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `cleaningPlan2570/${planItemId}`);
          throw err;
        }
      } else {
        try {
          await setDoc(doc(db, 'cleaningPlan2570', planItemId), {
            hospitalId: HOSPITAL_ID,
            planItemId,
            itemNo,
            status: updates.status,
            completedDate: resolvedCompletedDate,
            checkedBy: resolvedCheckedBy,
            vendorName: resolvedVendorName,
            actualCost: resolvedActualCost,
            notes: resolvedNotes,
            ...adminMetaPayload,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `cleaningPlan2570/${planItemId}`);
          throw err;
        }
      }
    },
    [user, staffProfile, cleaningPlan2570Records, isAdmin]
  );

  const createCleaningPlan2570Item = useCallback(
    async (input: {
      itemNo?: number;
      department: string;
      buildingName: string;
      floorLabel: string;
      acType: string;
      btuRange: string;
      categoryGroup: 'general' | 'specialized';
      roundNumber: number;
      roundLabel: string;
      description: string;
      unitCount: number;
      unitPrice: number;
      plannedAmount: number;
      status?: CleaningPlan2570Status;
      completedDate?: string;
      checkedBy?: string;
      vendorName?: string;
      actualCost?: number;
      notes?: string;
    }): Promise<string> => {
      if (!user || !isAdmin) {
        throw new Error('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถเพิ่มรายการแผนล้างแอร์ปี 2570 ได้');
      }
      const maxExisting = cleaningPlan2570Records.reduce(
        (max, r) => (r.itemNo > max ? r.itemNo : max),
        235
      );
      const nextItemNo = clampNumber(
        input.itemNo && input.itemNo >= 1 ? Math.round(input.itemNo) : maxExisting + 1,
        1,
        1000
      );
      const planItemId = `fy70-c-${Date.now().toString(36)}-${Math.floor(Math.random() * 1296).toString(36)}`.slice(
        0,
        32
      );
      const status: CleaningPlan2570Status = input.status || 'pending';
      const actor =
        staffProfile?.displayName || user.displayName || 'เจ้าหน้าที่วิศวกรรม';

      try {
        await setDoc(doc(db, 'cleaningPlan2570', planItemId), {
          hospitalId: HOSPITAL_ID,
          planItemId,
          itemNo: nextItemNo,
          status,
          completedDate:
            status === 'completed'
              ? sanitizeString(input.completedDate || todayIsoDate(), 20)
              : sanitizeString(input.completedDate || '', 20),
          checkedBy:
            status === 'completed'
              ? sanitizeString(input.checkedBy || actor, FIELD_LIMITS.inspectorName.max)
              : sanitizeString(input.checkedBy || '', FIELD_LIMITS.inspectorName.max),
          vendorName: sanitizeString(input.vendorName || '', FIELD_LIMITS.vendorName.max),
          actualCost: clampNumber(input.actualCost || 0, 0, 10000000),
          notes: sanitizeString(input.notes || '', FIELD_LIMITS.notes.max),
          isDeleted: false,
          department: sanitizeString(input.department || 'ไม่ระบุหน่วยงาน', 120),
          buildingName: sanitizeString(input.buildingName || 'ไม่ระบุอาคาร', 120),
          floorLabel: sanitizeString(input.floorLabel || '-', 60),
          acType: sanitizeString(input.acType || 'แบบแยกส่วน', 80),
          btuRange: sanitizeString(input.btuRange || '-', 80),
          categoryGroup: input.categoryGroup === 'specialized' ? 'specialized' : 'general',
          roundNumber: clampNumber(Math.round(input.roundNumber), 0, 12),
          roundLabel: sanitizeString(
            input.roundLabel ||
              (input.roundNumber === 0 ? 'เหมาจ่ายรายปี' : `ครั้งที่ ${Math.round(input.roundNumber)}`),
            60
          ),
          description: sanitizeString(input.description || 'รายการบำรุงรักษาเพิ่มเติม', 400),
          unitCount: clampNumber(Math.round(input.unitCount || 0), 0, 10000),
          unitPrice: clampNumber(input.unitPrice || 0, 0, 10000000),
          plannedAmount: clampNumber(input.plannedAmount || 0, 0, 10000000),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return planItemId;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `cleaningPlan2570/${planItemId}`);
        throw err;
      }
    },
    [user, isAdmin, staffProfile, cleaningPlan2570Records]
  );

  const deleteCleaningPlan2570Item = useCallback(
    async (planItemId: string, itemNo: number, isCustom: boolean) => {
      if (!user || !isAdmin) {
        throw new Error('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบรายการแผนล้างแอร์ปี 2570 ได้');
      }
      if (!planItemId) return;
      const existing = cleaningPlan2570Records.find(
        (r) => r.planItemId === planItemId || r.id === planItemId
      );

      if (isCustom) {
        try {
          await deleteDoc(doc(db, 'cleaningPlan2570', planItemId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `cleaningPlan2570/${planItemId}`);
          throw err;
        }
        return;
      }

      // Soft-delete catalog item so it remains hidden even though static catalog contains it
      if (existing) {
        try {
          await updateDoc(doc(db, 'cleaningPlan2570', planItemId), {
            isDeleted: true,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `cleaningPlan2570/${planItemId}`);
          throw err;
        }
      } else {
        try {
          await setDoc(doc(db, 'cleaningPlan2570', planItemId), {
            hospitalId: HOSPITAL_ID,
            planItemId,
            itemNo,
            status: 'pending',
            completedDate: '',
            checkedBy: '',
            vendorName: '',
            actualCost: 0,
            notes: '',
            isDeleted: true,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `cleaningPlan2570/${planItemId}`);
          throw err;
        }
      }
    },
    [user, isAdmin, cleaningPlan2570Records]
  );

  const batchUpdateCleaningPlan2570Items = useCallback(
    async (
      targets: { id: string; itemNo: number; plannedAmount: number }[],
      updates: {
        status: CleaningPlan2570Status;
        completedDate?: string;
        checkedBy?: string;
        vendorName?: string;
        notes?: string;
      }
    ): Promise<number> => {
      if (!user || targets.length === 0) return 0;
      const existingMap = new Map(
        cleaningPlan2570Records.map((r) => [r.planItemId || r.id, r])
      );
      const actor =
        staffProfile?.displayName || user.displayName || 'เจ้าหน้าที่วิศวกรรม';
      const defaultDate = todayIsoDate();

      const eligible = targets.filter((t) => {
        const existing = existingMap.get(t.id);
        if (!isAdmin && existing?.status === 'completed') return false;
        return true;
      });
      if (eligible.length === 0) return 0;

      const chunkSize = 400;
      try {
        for (let i = 0; i < eligible.length; i += chunkSize) {
          const chunk = eligible.slice(i, i + chunkSize);
          const batch = writeBatch(db);
          for (const item of chunk) {
            const existing = existingMap.get(item.id);
            const ref = doc(db, 'cleaningPlan2570', item.id);
            const completedDate =
              updates.status === 'completed'
                ? sanitizeString(updates.completedDate || defaultDate, 20)
                : sanitizeString(updates.completedDate ?? (existing?.completedDate || ''), 20);
            const checkedBy =
              updates.status === 'completed'
                ? sanitizeString(updates.checkedBy || actor, FIELD_LIMITS.inspectorName.max)
                : sanitizeString(updates.checkedBy ?? (existing?.checkedBy || ''), FIELD_LIMITS.inspectorName.max);
            const vendorName = sanitizeString(
              updates.vendorName !== undefined ? updates.vendorName : (existing?.vendorName || ''),
              FIELD_LIMITS.vendorName.max
            );
            const actualCost =
              updates.status === 'completed'
                ? clampNumber(
                    existing?.actualCost && existing.actualCost > 0
                      ? existing.actualCost
                      : item.plannedAmount,
                    0,
                    10000000
                  )
                : clampNumber(existing?.actualCost || 0, 0, 10000000);
            const notes = sanitizeString(
              updates.notes !== undefined ? updates.notes : (existing?.notes || ''),
              FIELD_LIMITS.notes.max
            );

            if (existing) {
              batch.update(ref, {
                status: updates.status,
                completedDate,
                checkedBy,
                vendorName,
                actualCost,
                notes,
                updatedAt: serverTimestamp(),
              });
            } else {
              batch.set(ref, {
                hospitalId: HOSPITAL_ID,
                planItemId: item.id,
                itemNo: item.itemNo,
                status: updates.status,
                completedDate,
                checkedBy,
                vendorName,
                actualCost,
                notes,
                createdBy: user.uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        }
        return eligible.length;
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'cleaningPlan2570/batch');
      }
    },
    [user, staffProfile, cleaningPlan2570Records, isAdmin]
  );

  return {
    user,
    staffProfile,
    isAdmin,
    isAccountPending,
    isAccountSuspended,
    permissions,
    staffList,
    adminRecords,
    authReady,
    staffReady,
    authError,
    authNotice,
    authSubmitting,
    dataLoading,
    seeding,
    buildings,
    vendors,
    rooms,
    equipment,
    inspections,
    pmPlans,
    cmTickets,
    alarms,
    cleaningPlan2570Records,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    sendPasswordReset,
    updateOwnProfile,
    updateStaffAccess,
    deleteStaffProfile,
    logout,
    seedBaselineData,
    seedBuildingsOnly,
    seedVendorsOnly,
    seedGeneralAcOnly,
    importAirbornPm2570,
    createBuilding,
    updateBuilding,
    deleteBuilding,
    createVendor,
    updateVendor,
    deleteVendor,
    createRoom,
    updateRoom,
    deleteRoom,
    createEquipment,
    updateEquipment,
    deleteEquipment,
    recordInspection,
    createPmPlan,
    updatePmExecution,
    deletePmPlan,
    createCmTicket,
    updateCmTicket,
    deleteCmTicket,
    updateAlarmStatus,
    updateCleaningPlan2570Item,
    createCleaningPlan2570Item,
    deleteCleaningPlan2570Item,
    batchUpdateCleaningPlan2570Items,
  };
}
