import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Edit3,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useDisplaySettings } from '../lib/DisplaySettingsContext';
import {
  ACCOUNT_STATUS_LABELS,
  ROLE_CAPABILITY_MATRIX,
  STAFF_ROLE_LABELS,
  USER_ROLE_LABELS,
} from '../lib/permissions';
import type {
  AccountStatus,
  AdminUserRecord,
  StaffProfile,
  StaffRole,
  UserPermissions,
  UserRole,
} from '../types/hvac';
import { useViewMode, ViewModeSwitcher } from './ViewModeSwitcher';

interface UserManagementViewProps {
  currentUserId: string;
  currentUserEmail: string;
  staffProfile: StaffProfile | null;
  permissions: UserPermissions;
  staffList: StaffProfile[];
  adminRecords: AdminUserRecord[];
  onUpdateOwnProfile: (updates: {
    displayName: string;
    department: string;
    positionTitle: string;
    requestedRole: StaffRole;
  }) => Promise<void>;
  onUpdateStaffAccess: (
    targetUid: string,
    updates: {
      role: UserRole;
      accountStatus: AccountStatus;
      displayName?: string;
      department?: string;
      positionTitle?: string;
    }
  ) => Promise<void>;
  onDeleteStaffProfile: (targetUid: string) => Promise<void>;
}

const ROLE_ORDER: Record<UserRole, number> = {
  admin: 0,
  engineer: 1,
  technician: 2,
  viewer: 3,
};

export function UserManagementView({
  currentUserId,
  currentUserEmail,
  staffProfile,
  permissions,
  staffList,
  adminRecords,
  onUpdateOwnProfile,
  onUpdateStaffAccess,
  onDeleteStaffProfile,
}: UserManagementViewProps) {
  const { maskEmail } = useDisplaySettings();
  const [viewMode, setViewMode] = useViewMode('users', 'table');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus | 'pending_upgrade'>('all');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Own profile form
  const [ownName, setOwnName] = useState(staffProfile?.displayName || '');
  const [ownDept, setOwnDept] = useState(
    staffProfile?.department || 'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์'
  );
  const [ownPos, setOwnPos] = useState(staffProfile?.positionTitle || '');
  const [ownRequestedRole, setOwnRequestedRole] = useState<StaffRole>(
    staffProfile?.requestedRole || staffProfile?.role || 'technician'
  );

  // Admin edit modal
  const [editingStaff, setEditingStaff] = useState<StaffProfile | null>(null);
  const [editRole, setEditRole] = useState<UserRole>('viewer');
  const [editStatus, setEditStatus] = useState<AccountStatus>('active');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editPosition, setEditPosition] = useState('');

  // Admin delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<StaffProfile | null>(null);

  const adminUidSet = useMemo(
    () => new Set(adminRecords.map((a) => a.uid)),
    [adminRecords]
  );

  const getEffectiveRole = (profile: StaffProfile): UserRole => {
    if (
      adminUidSet.has(profile.uid) ||
      (profile.uid === currentUserId && permissions.isAdmin) ||
      profile.username === 'surin.hospital11@gmail.com'
    ) {
      return 'admin';
    }
    return profile.role;
  };

  const isPendingApproval = (profile: StaffProfile): boolean => {
    const eff = getEffectiveRole(profile);
    if (eff === 'admin') return false;
    return (profile.accountStatus || 'active') === 'pending';
  };

  const hasPendingUpgrade = (profile: StaffProfile): boolean => {
    const eff = getEffectiveRole(profile);
    if (eff === 'admin') return false;
    return Boolean(profile.requestedRole && profile.requestedRole !== profile.role);
  };

  const needsAdminAction = (profile: StaffProfile): boolean =>
    isPendingApproval(profile) || hasPendingUpgrade(profile);

  const stats = useMemo(() => {
    let adminCount = 0;
    let engineerCount = 0;
    let technicianCount = 0;
    let viewerCount = 0;
    let pendingApprovalCount = 0;
    let pendingUpgradeCount = 0;
    let suspendedCount = 0;

    for (const s of staffList) {
      const eff = getEffectiveRole(s);
      if (eff === 'admin') adminCount += 1;
      else if (eff === 'engineer') engineerCount += 1;
      else if (eff === 'technician') technicianCount += 1;
      else viewerCount += 1;

      if (isPendingApproval(s)) pendingApprovalCount += 1;
      else if (hasPendingUpgrade(s)) pendingUpgradeCount += 1;
      if ((s.accountStatus || 'active') === 'suspended') suspendedCount += 1;
    }

    return {
      total: staffList.length,
      adminCount,
      engineerCount,
      technicianCount,
      viewerCount,
      pendingApprovalCount,
      pendingUpgradeCount,
      pendingTotalCount: pendingApprovalCount + pendingUpgradeCount,
      suspendedCount,
    };
  }, [staffList, adminUidSet, currentUserId, permissions.isAdmin]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    return staffList
      .filter((s) => {
        const eff = getEffectiveRole(s);
        const status = s.accountStatus || 'active';
        if (roleFilter !== 'all' && eff !== roleFilter) return false;
        if (statusFilter === 'pending_upgrade') {
          if (!needsAdminAction(s)) return false;
        } else if (statusFilter !== 'all' && status !== statusFilter) {
          return false;
        }
        if (q) {
          return (
            s.displayName.toLowerCase().includes(q) ||
            (s.username || '').toLowerCase().includes(q) ||
            s.department.toLowerCase().includes(q) ||
            (s.positionTitle || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        const pDiff = Number(isPendingApproval(b)) - Number(isPendingApproval(a));
        if (pDiff !== 0) return pDiff;
        const uDiff = Number(hasPendingUpgrade(b)) - Number(hasPendingUpgrade(a));
        if (uDiff !== 0) return uDiff;
        const rDiff = ROLE_ORDER[getEffectiveRole(a)] - ROLE_ORDER[getEffectiveRole(b)];
        if (rDiff !== 0) return rDiff;
        return a.displayName.localeCompare(b.displayName, 'th');
      });
  }, [staffList, search, roleFilter, statusFilter, adminUidSet, currentUserId, permissions.isAdmin]);

  const handleSaveOwnProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await onUpdateOwnProfile({
        displayName: ownName || staffProfile?.displayName || 'เจ้าหน้าที่',
        department: ownDept || 'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์',
        positionTitle: ownPos,
        requestedRole: ownRequestedRole,
      });
      setFeedback('บันทึกข้อมูลส่วนตัวและคำขอปรับสิทธิ์เรียบร้อยแล้ว');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (s: StaffProfile) => {
    setEditingStaff(s);
    setEditRole(getEffectiveRole(s));
    setEditStatus(s.accountStatus || 'active');
    setEditDisplayName(s.displayName);
    setEditDepartment(s.department);
    setEditPosition(s.positionTitle || '');
  };

  const handleSaveStaffAccess = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    setSaving(true);
    setFeedback(null);
    try {
      await onUpdateStaffAccess(editingStaff.uid, {
        role: editRole,
        accountStatus: editStatus,
        displayName: editDisplayName,
        department: editDepartment,
        positionTitle: editPosition,
      });
      setFeedback(`อัปเดตสิทธิ์ของ ${editDisplayName} เป็น ${USER_ROLE_LABELS[editRole]} เรียบร้อยแล้ว`);
      setEditingStaff(null);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickApprove = async (s: StaffProfile) => {
    const nextRole: StaffRole = s.requestedRole || s.role || 'viewer';
    setSaving(true);
    setFeedback(null);
    try {
      await onUpdateStaffAccess(s.uid, {
        role: nextRole,
        accountStatus: 'active',
      });
      setFeedback(
        `อนุมัติบัญชี ${s.displayName} ให้เข้าใช้งานในสิทธิ์ ${STAFF_ROLE_LABELS[nextRole]} แล้ว`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    setFeedback(null);
    try {
      await onDeleteStaffProfile(deleteTarget.uid);
      setFeedback(`ลบบัญชีเจ้าหน้าที่ ${deleteTarget.displayName} ออกจากทะเบียนสิทธิ์แล้ว`);
      setDeleteTarget(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            {permissions.canManageUsers
              ? 'จัดการผู้ใช้งานและสิทธิ์การเข้าถึง (RBAC)'
              : 'บัญชีผู้ใช้งานและสิทธิ์การเข้าถึงของฉัน'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            กำหนดระดับสิทธิ์การใช้งาน 4 ระดับ (ผู้ดูแลระบบ · วิศวกร · ช่างเทคนิค · ผู้ดูข้อมูล) พร้อมบังคับใช้ทั้งหน้าจอและฐานข้อมูล
          </p>
        </div>
        <div className="text-xs text-slate-600 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
          <span>สิทธิ์ปัจจุบันของคุณ:</span>
          <span className="font-semibold text-slate-900">
            {USER_ROLE_LABELS[permissions.effectiveRole]}
          </span>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Own Profile & Permission Request Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="lg:w-1/3 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">ข้อมูลบัญชีของฉัน</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              อีเมล: <span className="font-mono text-slate-700">{currentUserEmail ? maskEmail(currentUserEmail) : '-'}</span>
            </p>
            <p className="text-xs text-slate-500">
              วิธีเข้าสู่ระบบ:{' '}
              <span className="text-slate-700 font-medium">
                {staffProfile?.authProvider === 'password' ? 'อีเมลและรหัสผ่าน' : 'บัญชี Google'}
              </span>
            </p>
            <p className="text-xs text-slate-500">
              สถานะบัญชี:{' '}
              <span
                className={`font-medium ${
                  (staffProfile?.accountStatus || 'active') === 'active'
                    ? 'text-emerald-700'
                    : (staffProfile?.accountStatus || 'active') === 'suspended'
                      ? 'text-rose-700'
                      : 'text-amber-700'
                }`}
              >
                {ACCOUNT_STATUS_LABELS[staffProfile?.accountStatus || 'active']}
              </span>
            </p>
          </div>

          <form onSubmit={handleSaveOwnProfile} className="lg:w-2/3 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ-นามสกุล</label>
              <input
                type="text"
                required
                maxLength={100}
                value={ownName}
                onChange={(e) => setOwnName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่งงาน</label>
              <input
                type="text"
                maxLength={100}
                value={ownPos}
                onChange={(e) => setOwnPos(e.target.value)}
                placeholder="เช่น นายช่างเทคนิค / วิศวกรชีวการแพทย์"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">หน่วยงาน / หอผู้ป่วย</label>
              <input
                type="text"
                required
                maxLength={120}
                value={ownDept}
                onChange={(e) => setOwnDept(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {permissions.isAdmin ? 'ระดับสิทธิ์หลัก' : 'ขอปรับระดับสิทธิ์ (รอ Admin อนุมัติ)'}
              </label>
              <select
                disabled={permissions.isAdmin}
                value={ownRequestedRole}
                onChange={(e) => setOwnRequestedRole(e.target.value as StaffRole)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="viewer">ผู้ดูข้อมูล (อ่านอย่างเดียว)</option>
                <option value="technician">ช่างเทคนิค (ตรวจประจำวัน / PM / CM)</option>
                <option value="engineer">วิศวกร / ผู้ควบคุมงาน (จัดการทะเบียนทั้งหมด)</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลส่วนตัว'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Permission Matrix Reference */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">ตารางเปรียบเทียบสิทธิ์การใช้งานแต่ละระดับ</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">บทบาท / สิทธิ์</th>
                <th className="px-4 py-2.5 font-semibold">ดูภาพรวม & รายงาน</th>
                <th className="px-4 py-2.5 font-semibold">ตรวจประจำวัน / PM / CM</th>
                <th className="px-4 py-2.5 font-semibold">จัดการทะเบียนอาคาร/ห้อง/แอร์</th>
                <th className="px-4 py-2.5 font-semibold">ลบข้อมูล & จัดการผู้ใช้</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ROLE_CAPABILITY_MATRIX.map((row) => {
                const isCurrent = row.role === permissions.effectiveRole;
                return (
                  <tr key={row.role} className={isCurrent ? 'bg-teal-50/40' : ''}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">
                        {row.title}
                        {isCurrent && (
                          <span className="ml-2 text-[11px] font-medium text-teal-700">
                            (สิทธิ์ของคุณ)
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{row.summary}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {row.viewDashboardAndReports ? (
                        <span className="text-emerald-700 font-medium">อนุญาต</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {row.recordDailyAndPmCm ? (
                        <span className="text-emerald-700 font-medium">อนุญาต</span>
                      ) : (
                        <span className="text-slate-400">ไม่อนุญาต</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {row.manageMasterRegistries ? (
                        <span className="text-emerald-700 font-medium">อนุญาต</span>
                      ) : (
                        <span className="text-slate-400">ไม่อนุญาต</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {row.deleteAndManageUsers ? (
                        <span className="text-emerald-700 font-medium">อนุญาต</span>
                      ) : (
                        <span className="text-slate-400">ไม่อนุญาต</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Staff Directory Section */}
      {permissions.canManageUsers && (
        <div className="space-y-4">
          {/* Admin KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">ผู้ใช้งานทั้งหมด</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {stats.total}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">ผู้ดูแลระบบ (Admin)</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-teal-700">
                {stats.adminCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">วิศวกร / ช่างเทคนิค</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {stats.engineerCount + stats.technicianCount}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">รออนุมัติใช้งาน / ปรับสิทธิ์</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-amber-600">
                {stats.pendingTotalCount}
              </p>
              {stats.pendingApprovalCount > 0 && (
                <p className="mt-0.5 text-[11px] text-amber-700 font-mono tabular-nums">
                  สมัครใหม่รออนุมัติ {stats.pendingApprovalCount}
                </p>
              )}
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-xs text-slate-500">ถูกระงับใช้งาน</p>
              <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-rose-600">
                {stats.suspendedCount}
              </p>
            </div>
          </div>

          {/* Filter & View Switcher Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาชื่อ อีเมล หน่วยงาน..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกสิทธิ์</option>
                <option value="admin">ผู้ดูแลระบบ (Admin)</option>
                <option value="engineer">วิศวกร</option>
                <option value="technician">ช่างเทคนิค</option>
                <option value="viewer">ผู้ดูข้อมูล</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | AccountStatus | 'pending_upgrade')
                }
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกสถานะบัญชี</option>
                <option value="pending">รอการอนุมัติเข้าใช้งาน</option>
                <option value="pending_upgrade">รออนุมัติ / ขอปรับสิทธิ์ทั้งหมด</option>
                <option value="active">ใช้งานปกติ</option>
                <option value="suspended">ระงับการใช้งาน</option>
              </select>
            </div>
            <ViewModeSwitcher value={viewMode} onChange={setViewMode} />
          </div>

          {/* Staff List — 3 View Modes (Row / Card / Detailed) */}
          {filteredStaff.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <Users className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="mt-2 text-sm text-slate-600">ไม่พบบัญชีผู้ใช้งานตามเงื่อนไขที่กรอง</p>
            </div>
          ) : viewMode === 'table' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 font-semibold">ชื่อผู้ใช้งาน / อีเมล</th>
                      <th className="px-4 py-3 font-semibold">หน่วยงาน / ตำแหน่ง</th>
                      <th className="px-4 py-3 font-semibold">สิทธิ์ปัจจุบัน</th>
                      <th className="px-4 py-3 font-semibold">สถานะ</th>
                      <th className="px-4 py-3 font-semibold text-right">จัดการสิทธิ์</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredStaff.map((s) => {
                      const eff = getEffectiveRole(s);
                      const status = s.accountStatus || 'active';
                      const pending = needsAdminAction(s);
                      const isNewPending = isPendingApproval(s);
                      const isSelf = s.uid === currentUserId;
                      return (
                        <tr key={s.uid} className={isNewPending ? 'bg-amber-50/50 hover:bg-amber-50' : 'hover:bg-slate-50/60'}>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900">
                              {s.displayName}
                              {isSelf && (
                                <span className="ml-1.5 text-[11px] font-normal text-teal-700">
                                  (คุณ)
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500">
                              {s.username ? maskEmail(s.username) : s.uid}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">
                            <p>{s.department}</p>
                            {s.positionTitle && (
                              <p className="text-[11px] text-slate-500">{s.positionTitle}</p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{USER_ROLE_LABELS[eff]}</p>
                            {pending && s.requestedRole && (
                              <p className="text-[11px] text-amber-700 mt-0.5">
                                {isNewPending ? 'สิทธิ์ที่ขอใช้งาน: ' : 'ขอปรับเป็น: '}
                                {STAFF_ROLE_LABELS[s.requestedRole]}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-medium ${
                                status === 'active'
                                  ? 'text-emerald-700'
                                  : status === 'suspended'
                                    ? 'text-rose-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {ACCOUNT_STATUS_LABELS[status]}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {pending && (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleQuickApprove(s)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 cursor-pointer whitespace-nowrap"
                                >
                                  <UserCheck className="w-3 h-3" />
                                  <span>{isNewPending ? 'อนุมัติเข้าใช้' : 'อนุมัติ'}</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditModal(s)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>กำหนดสิทธิ์</span>
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(s)}
                                  aria-label={`ลบผู้ใช้ ${s.displayName}`}
                                  className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : viewMode === 'card' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredStaff.map((s) => {
                const eff = getEffectiveRole(s);
                const status = s.accountStatus || 'active';
                const pending = needsAdminAction(s);
                const isNewPending = isPendingApproval(s);
                const isSelf = s.uid === currentUserId;
                return (
                  <div
                    key={s.uid}
                    className={`border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                      isNewPending ? 'bg-amber-50/40 border-amber-200' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-slate-900 truncate">
                            {s.displayName} {isSelf ? '(คุณ)' : ''}
                          </h4>
                          <p className="text-[11px] font-mono text-slate-500 truncate">
                            {s.username ? maskEmail(s.username) : s.uid}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            status === 'active'
                              ? 'text-emerald-700'
                              : status === 'suspended'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {ACCOUNT_STATUS_LABELS[status]}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {s.department}
                        {s.positionTitle ? ` · ${s.positionTitle}` : ''}
                      </p>
                      <p className="text-xs font-medium text-teal-700">
                        {USER_ROLE_LABELS[eff]}
                      </p>
                      {pending && s.requestedRole && (
                        <p className="text-[11px] text-amber-700">
                          {isNewPending ? 'สิทธิ์ที่ขอใช้งาน: ' : 'คำขอปรับสิทธิ์: '}
                          {STAFF_ROLE_LABELS[s.requestedRole]}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {pending && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleQuickApprove(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                            <span>{isNewPending ? 'อนุมัติเข้าใช้' : 'อนุมัติ'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>กำหนดสิทธิ์</span>
                        </button>
                      </div>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          aria-label={`ลบผู้ใช้ ${s.displayName}`}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredStaff.map((s) => {
                const eff = getEffectiveRole(s);
                const status = s.accountStatus || 'active';
                const pending = needsAdminAction(s);
                const isNewPending = isPendingApproval(s);
                const isSelf = s.uid === currentUserId;
                return (
                  <div
                    key={s.uid}
                    className={`border rounded-xl p-5 space-y-3 ${
                      isNewPending ? 'bg-amber-50/40 border-amber-200' : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-slate-900">
                          {s.displayName} {isSelf ? '(บัญชีปัจจุบัน)' : ''}
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono">{s.username ? maskEmail(s.username) : '-'}</span>
                          <span className="mx-1.5">·</span>
                          <span>UID: {s.uid}</span>
                          <span className="mx-1.5">·</span>
                          <span>
                            วิธีเข้าสู่ระบบ:{' '}
                            {s.authProvider === 'password' ? 'อีเมล/รหัสผ่าน' : 'Google'}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {pending && (
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleQuickApprove(s)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>
                              อนุมัติเป็น {STAFF_ROLE_LABELS[s.requestedRole || s.role || 'viewer']}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(s)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <Shield className="w-3.5 h-3.5" />
                          <span>แก้ไขสิทธิ์</span>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(s)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 rounded-lg hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ลบ</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
                      <div>
                        <p className="text-slate-500">หน่วยงาน / หอผู้ป่วย</p>
                        <p className="font-medium text-slate-900 mt-0.5">{s.department}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">ตำแหน่ง</p>
                        <p className="font-medium text-slate-900 mt-0.5">{s.positionTitle || '—'}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">สิทธิ์ปัจจุบัน</p>
                        <p className="font-semibold text-teal-700 mt-0.5">{USER_ROLE_LABELS[eff]}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">สถานะบัญชี / คำขอ</p>
                        <p className="font-medium text-slate-900 mt-0.5">
                          {ACCOUNT_STATUS_LABELS[status]}
                          {pending && s.requestedRole
                            ? ` · ขอปรับเป็น ${STAFF_ROLE_LABELS[s.requestedRole]}`
                            : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Edit Staff Role Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">กำหนดสิทธิ์ผู้ใช้งาน</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">
                  {editingStaff.username ? maskEmail(editingStaff.username) : editingStaff.uid}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveStaffAccess} className="p-5 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชื่อ-นามสกุล</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ตำแหน่ง</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={editPosition}
                    onChange={(e) => setEditPosition(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">หน่วยงาน / หอผู้ป่วย</label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ระดับสิทธิ์การใช้งาน</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="admin">ผู้ดูแลระบบ (Admin)</option>
                    <option value="engineer">วิศวกร / ผู้ควบคุมงาน</option>
                    <option value="technician">ช่างเทคนิค / ผู้ปฏิบัติงาน</option>
                    <option value="viewer">ผู้ดูข้อมูล (อ่านอย่างเดียว)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานะบัญชี</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as AccountStatus)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="active">ใช้งานปกติ (อนุมัติแล้ว)</option>
                    <option value="pending">รอการอนุมัติ (ยังไม่เห็นข้อมูล)</option>
                    <option value="suspended">ระงับการใช้งานชั่วคราว</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกสิทธิ์'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Staff Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2 text-rose-700">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h3 className="text-sm font-semibold">ยืนยันการลบบัญชีออกจากระบบสิทธิ์</h3>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700 leading-relaxed">
              <p>
                ต้องการลบโปรไฟล์สิทธิ์ของ{' '}
                <strong className="text-slate-900">{deleteTarget.displayName}</strong>{' '}
                ({deleteTarget.username ? maskEmail(deleteTarget.username) : deleteTarget.uid}) ออกจากระบบใช่หรือไม่?
              </p>
              <p className="text-slate-500">
                ผู้ใช้รายนี้จะสูญเสียสิทธิ์การเข้าถึงข้อมูลทันที (หากต้องการระงับชั่วคราว สามารถเลือกสถานะ &quot;ระงับการใช้งาน&quot; แทนการลบได้)
              </p>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 flex justify-end gap-2 bg-slate-50">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'กำลังลบ...' : 'ยืนยันลบบัญชี'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
