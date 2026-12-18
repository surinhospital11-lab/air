import type { AccountStatus, StaffProfile, StaffRole, UserPermissions, UserRole } from '../types/hvac';

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'ผู้ดูแลระบบ (Admin)',
  engineer: 'วิศวกร / ผู้ควบคุมงาน',
  technician: 'ช่างเทคนิค / ผู้ปฏิบัติงาน',
  viewer: 'ผู้ดูข้อมูล (อ่านอย่างเดียว)',
};

export const USER_ROLE_SHORT_LABELS: Record<UserRole, string> = {
  admin: 'ผู้ดูแลระบบ',
  engineer: 'วิศวกร',
  technician: 'ช่างเทคนิค',
  viewer: 'ผู้ดูข้อมูล',
};

export const STAFF_ROLE_LABELS: Record<StaffRole, string> = {
  engineer: 'วิศวกร / ผู้ควบคุมงาน',
  technician: 'ช่างเทคนิค / ผู้ปฏิบัติงาน',
  viewer: 'ผู้ดูข้อมูล (อ่านอย่างเดียว)',
};

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  active: 'ใช้งานปกติ',
  pending: 'รอการอนุมัติ',
  suspended: 'ระงับการใช้งาน',
};

export interface RoleCapabilityRow {
  role: UserRole;
  title: string;
  summary: string;
  viewDashboardAndReports: boolean;
  recordDailyAndPmCm: boolean;
  manageMasterRegistries: boolean;
  deleteAndManageUsers: boolean;
}

export const ROLE_CAPABILITY_MATRIX: RoleCapabilityRow[] = [
  {
    role: 'admin',
    title: 'ผู้ดูแลระบบ (Admin)',
    summary: 'สิทธิ์เต็มรูปแบบ จัดการบัญชีผู้ใช้ อนุมัติสิทธิ์ และลบข้อมูลหลักทุกส่วน',
    viewDashboardAndReports: true,
    recordDailyAndPmCm: true,
    manageMasterRegistries: true,
    deleteAndManageUsers: true,
  },
  {
    role: 'engineer',
    title: 'วิศวกร / ผู้ควบคุมงาน (Engineer)',
    summary: 'เพิ่ม/แก้ไขทะเบียนอาคาร ห้องควบคุม เครื่องปรับอากาศ บริษัทผู้ดูแล วางแผน PM และปิดงาน CM',
    viewDashboardAndReports: true,
    recordDailyAndPmCm: true,
    manageMasterRegistries: true,
    deleteAndManageUsers: false,
  },
  {
    role: 'technician',
    title: 'ช่างเทคนิค / ผู้ปฏิบัติงาน (Technician)',
    summary: 'บันทึกตรวจสอบประจำวัน ปฏิบัติงานบำรุงรักษา PM และเปิด/อัปเดตงานแจ้งซ่อม CM',
    viewDashboardAndReports: true,
    recordDailyAndPmCm: true,
    manageMasterRegistries: false,
    deleteAndManageUsers: false,
  },
  {
    role: 'viewer',
    title: 'ผู้ดูข้อมูล / พยาบาล / ผู้บริหาร (Viewer)',
    summary: 'ดูภาพรวมความพร้อมห้อง ประวัติตรวจเช็ก สถานะซ่อมบำรุง และส่งออกรายงานเท่านั้น',
    viewDashboardAndReports: true,
    recordDailyAndPmCm: false,
    manageMasterRegistries: false,
    deleteAndManageUsers: false,
  },
];

export function computeUserPermissions(
  staffProfile: StaffProfile | null,
  isAdmin: boolean
): UserPermissions {
  if (isAdmin) {
    return {
      effectiveRole: 'admin',
      isAdmin: true,
      canManageUsers: true,
      canManageMasters: true,
      canDeleteRecords: true,
      canRecordOps: true,
      isReadOnly: false,
    };
  }

  const role: StaffRole = staffProfile?.role || 'viewer';
  const status: AccountStatus = staffProfile?.accountStatus || 'active';

  if (status !== 'active') {
    return {
      effectiveRole: role,
      isAdmin: false,
      canManageUsers: false,
      canManageMasters: false,
      canDeleteRecords: false,
      canRecordOps: false,
      isReadOnly: true,
    };
  }

  if (role === 'engineer') {
    return {
      effectiveRole: 'engineer',
      isAdmin: false,
      canManageUsers: false,
      canManageMasters: true,
      canDeleteRecords: false,
      canRecordOps: true,
      isReadOnly: false,
    };
  }

  if (role === 'technician') {
    return {
      effectiveRole: 'technician',
      isAdmin: false,
      canManageUsers: false,
      canManageMasters: false,
      canDeleteRecords: false,
      canRecordOps: true,
      isReadOnly: false,
    };
  }

  return {
    effectiveRole: 'viewer',
    isAdmin: false,
    canManageUsers: false,
    canManageMasters: false,
    canDeleteRecords: false,
    canRecordOps: false,
    isReadOnly: true,
  };
}
