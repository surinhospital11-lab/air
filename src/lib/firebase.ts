import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type User } from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { HOSPITAL_ID, type StaffProfile, type StaffRole } from '../types/hvac';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAPPED_ADMIN_EMAIL = 'surin.hospital11@gmail.com';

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

export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);

  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return 'ยังไม่ได้เปิดใช้งานระบบเข้าสู่ระบบด้วยอีเมลและรหัสผ่านใน Firebase Console (กรุณาไปที่ Firebase Console > Authentication > Sign-in method แล้วเปิด Email/Password หรือใช้ปุ่มเข้าสู่ระบบด้วย Google แทนชั่วคราว)';
  }
  if (code === 'auth/email-already-in-use') {
    return 'อีเมลนี้ถูกลงทะเบียนใช้งานในระบบแล้ว กรุณาเข้าสู่ระบบหรือใช้ฟังก์ชันรีเซ็ตรหัสผ่าน';
  }
  if (code === 'auth/invalid-email') {
    return 'รูปแบบอีเมลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง';
  }
  if (code === 'auth/weak-password') {
    return 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบและลองใหม่อีกครั้ง';
  }
  if (code === 'auth/too-many-requests') {
    return 'มีการลองเข้าสู่ระบบหลายครั้งเกินกำหนด กรุณารอสักครู่แล้วลองใหม่';
  }
  if (code === 'auth/user-disabled') {
    return 'บัญชีนี้ถูกปิดการใช้งานจากระบบยืนยันตัวตน กรุณาติดต่อผู้ดูแลระบบ';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'ยกเลิกการเข้าสู่ระบบด้วยบัญชี Google';
  }
  return msg || 'เกิดข้อผิดพลาดในการยืนยันตัวตน กรุณาลองใหม่อีกครั้ง';
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export interface StaffRegistrationMeta {
  displayName?: string;
  department?: string;
  positionTitle?: string;
  requestedRole?: StaffRole;
  authProvider?: 'google' | 'password';
}

export async function checkIsAdminUser(user: User): Promise<boolean> {
  if (user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureStaffProfile(
  user: User,
  meta?: StaffRegistrationMeta
): Promise<StaffProfile> {
  const path = `staff/${user.uid}`;
  const ref = doc(db, 'staff', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as StaffProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const isBootstrappedAdmin =
    Boolean(user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL);

  const cleanName = (
    meta?.displayName ||
    user.displayName ||
    user.email?.split('@')[0] ||
    'เจ้าหน้าที่วิศวกรรม'
  )
    .trim()
    .slice(0, 100);

  const cleanDept = (
    meta?.department || 'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์'
  )
    .trim()
    .slice(0, 120);

  const cleanPosition = (meta?.positionTitle || '').trim().slice(0, 100);
  const cleanUsername = (user.email || '').trim().slice(0, 80);
  const provider: 'google' | 'password' =
    meta?.authProvider ||
    (user.providerData.some((p) => p.providerId === 'google.com') ? 'google' : 'password');

  const assignedRole: StaffRole = isBootstrappedAdmin ? 'engineer' : 'viewer';
  const assignedStatus = isBootstrappedAdmin ? ('active' as const) : ('pending' as const);
  const requestedRole: StaffRole = meta?.requestedRole || (isBootstrappedAdmin ? 'engineer' : 'technician');

  const profilePayload = {
    uid: user.uid,
    hospitalId: HOSPITAL_ID,
    displayName: cleanName || 'เจ้าหน้าที่วิศวกรรม',
    department: cleanDept || 'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์',
    role: assignedRole,
    username: cleanUsername,
    positionTitle: cleanPosition,
    requestedRole,
    accountStatus: assignedStatus,
    authProvider: provider,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, profilePayload);
    return {
      uid: user.uid,
      hospitalId: HOSPITAL_ID,
      displayName: profilePayload.displayName,
      department: profilePayload.department,
      role: assignedRole,
      username: cleanUsername,
      positionTitle: cleanPosition,
      requestedRole,
      accountStatus: assignedStatus,
      authProvider: provider,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
