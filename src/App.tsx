import { useEffect, useMemo, useState } from 'react';
import { Clock, LogOut, ShieldAlert } from 'lucide-react';
import { AssetRegistryView } from './components/AssetRegistryView';
import { CleaningPlan2570View } from './components/CleaningPlan2570View';
import { CmTicketsView } from './components/CmTicketsView';
import { DailyInspectionView } from './components/DailyInspectionView';
import { DashboardView } from './components/DashboardView';
import { DisplaySettingsView } from './components/DisplaySettingsView';
import { GeneralAcView } from './components/GeneralAcView';
import { LayoutShell } from './components/LayoutShell';
import { LoginScreen } from './components/LoginScreen';
import { PmScheduleView } from './components/PmScheduleView';
import { PressureMonitorView } from './components/PressureMonitorView';
import { RepairDashboardView } from './components/RepairDashboardView';
import { ReportsView } from './components/ReportsView';
import { TempHumidityView } from './components/TempHumidityView';
import { UserManagementView } from './components/UserManagementView';
import { useHvacData } from './hooks/useHvacData';
import { CLEANING_PLAN_2570_CATALOG } from './lib/cleaningPlan2570Data';
import {
  CelebrationProvider,
  useCelebration,
  type CelebrationVariant,
} from './lib/CelebrationContext';
import { DisplaySettingsProvider } from './lib/DisplaySettingsContext';
import { getEquipmentServiceGroup } from './lib/filterUtils';
import { STAFF_ROLE_LABELS, USER_ROLE_LABELS } from './lib/permissions';
import {
  applyDisplaySettings,
  getActiveThemeId,
  loadDisplaySettings,
  resolveEffectiveMode,
} from './lib/themes';
import type {
  AppThemeId,
  DisplaySettings,
  EngineeringAlarm,
  NavSection,
  StaffRole,
} from './types/hvac';

export default function App() {
  return (
    <CelebrationProvider>
      <AppInner />
    </CelebrationProvider>
  );
}

function AppInner() {
  const { celebrate } = useCelebration();
  const {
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
  } = useHvacData();

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [preselectedRoomId, setPreselectedRoomId] = useState<string | undefined>(undefined);
  const [draftCmAlarm, setDraftCmAlarm] = useState<EngineeringAlarm | null>(null);
  const [displaySettings, setDisplaySettings] = useState<DisplaySettings>(() =>
    loadDisplaySettings()
  );
  const [effectiveMode, setEffectiveMode] = useState<'light' | 'dark'>(() =>
    resolveEffectiveMode(loadDisplaySettings().colorMode)
  );

  useEffect(() => {
    const mode = applyDisplaySettings(displaySettings);
    setEffectiveMode(mode);
  }, [displaySettings]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncSystemPrefs = () => {
      if (
        displaySettings.colorMode === 'system' ||
        displaySettings.reduceMotion === 'system'
      ) {
        const mode = applyDisplaySettings(displaySettings);
        setEffectiveMode(mode);
      }
    };
    darkMq.addEventListener?.('change', syncSystemPrefs);
    motionMq.addEventListener?.('change', syncSystemPrefs);
    return () => {
      darkMq.removeEventListener?.('change', syncSystemPrefs);
      motionMq.removeEventListener?.('change', syncSystemPrefs);
    };
  }, [displaySettings]);

  const themeId: AppThemeId = getActiveThemeId(displaySettings, effectiveMode);

  const handleQuickChangeTheme = (nextThemeId: AppThemeId) => {
    const isDark = nextThemeId === 'midnight-dark';
    setDisplaySettings((prev) => ({
      ...prev,
      colorMode: isDark ? 'dark' : 'light',
      lightProfile: isDark
        ? prev.lightProfile
        : { ...prev.lightProfile, themeId: nextThemeId, accentColor: '' },
      darkProfile: isDark
        ? { ...prev.darkProfile, themeId: 'midnight-dark' }
        : prev.darkProfile,
    }));
  };

  const counts = useMemo(() => {
    const activeAlarmCount = alarms.filter((a) => a.status !== 'resolved').length;
    const openCmCount = cmTickets.filter(
      (t) => t.status === 'open' || t.status === 'assigned' || t.status === 'in_progress'
    ).length;
    const pendingPmCount = pmPlans.filter(
      (p) => p.status === 'scheduled' || p.status === 'in_progress'
    ).length;
    const generalAcCount = equipment.filter(
      (e) => getEquipmentServiceGroup(e) === 'general'
    ).length;
    const adminUidSet = new Set(adminRecords.map((a) => a.uid));
    const pendingRoleCount = staffList.filter((s) => {
      if (adminUidSet.has(s.uid)) return false;
      const isPendingApproval = (s.accountStatus || 'active') === 'pending';
      const hasRoleUpgrade = Boolean(s.requestedRole && s.requestedRole !== s.role);
      return isPendingApproval || hasRoleUpgrade;
    }).length;
    const catalogIdSet = new Set(CLEANING_PLAN_2570_CATALOG.map((c) => c.id));
    const recordMap = new Map(
      cleaningPlan2570Records.map((r) => [r.planItemId || r.id, r])
    );
    let pendingCleaningPlan2570Count = 0;
    for (const c of CLEANING_PLAN_2570_CATALOG) {
      const rec = recordMap.get(c.id);
      if (rec?.isDeleted) continue;
      if (rec?.status !== 'completed') pendingCleaningPlan2570Count += 1;
    }
    for (const r of cleaningPlan2570Records) {
      const key = r.planItemId || r.id;
      if (catalogIdSet.has(key) || r.isDeleted) continue;
      if (r.status !== 'completed') pendingCleaningPlan2570Count += 1;
    }
    return {
      activeAlarmCount,
      openCmCount,
      pendingPmCount,
      generalAcCount,
      pendingCleaningPlan2570Count,
      pendingRoleCount,
    };
  }, [alarms, cmTickets, pmPlans, equipment, staffList, adminRecords, cleaningPlan2570Records]);

  const handleNavigate = (section: NavSection, roomId?: string) => {
    setActiveSection(section);
    if (roomId) setPreselectedRoomId(roomId);
  };

  const handleCreateCmFromAlarm = (alarm: EngineeringAlarm) => {
    setDraftCmAlarm(alarm);
    setActiveSection('cm');
  };

  const withCelebration = <A extends unknown[], R>(
    fn: (...args: A) => Promise<R>,
    title: string,
    subtitle?: string,
    variant: CelebrationVariant = 'success'
  ) => {
    return async (...args: A): Promise<R> => {
      const result = await fn(...args);
      celebrate({ title, subtitle, variant });
      return result;
    };
  };

  const handleImportAirbornPm2570 = async () => {
    const res = await importAirbornPm2570();
    if (res) {
      celebrate({
        title: 'นำเข้าข้อมูลแผน PM 2570 สำเร็จ',
        subtitle: 'อัปเดตรายการเครื่องปรับอากาศและแผนบำรุงรักษาเรียบร้อยแล้ว',
        variant: 'complete',
      });
    }
    return res;
  };

  const handleUpdateCleaningPlan2570Item: typeof updateCleaningPlan2570Item = async (
    planItemId,
    itemNo,
    updates
  ) => {
    await updateCleaningPlan2570Item(planItemId, itemNo, updates);
    const isCompleted = updates.status === 'completed';
    celebrate({
      title: isCompleted
        ? 'บันทึกล้างแอร์เสร็จสิ้น!'
        : 'บันทึกการแก้ไขแผนล้างแอร์สำเร็จ',
      subtitle: `รายการลำดับที่ ${itemNo} ได้รับการอัปเดตเรียบร้อยแล้ว`,
      variant: isCompleted ? 'complete' : 'success',
    });
  };

  const handleBatchUpdateCleaningPlan2570Items: typeof batchUpdateCleaningPlan2570Items = async (
    items,
    updates
  ) => {
    const updatedCount = await batchUpdateCleaningPlan2570Items(items, updates);
    if (updatedCount > 0) {
      celebrate({
        title: 'อัปเดตแผนล้างแอร์หลายรายการสำเร็จ!',
        subtitle: `บันทึกข้อมูลเรียบร้อยจำนวน ${updatedCount} รายการ`,
        variant: updates.status === 'completed' ? 'complete' : 'success',
      });
    }
    return updatedCount;
  };

  const handleUpdatePmExecution: typeof updatePmExecution = async (
    plan,
    nextStatus,
    resultNotes,
    completedBy,
    scheduleNextCycle,
    vendorId,
    serviceCost
  ) => {
    await updatePmExecution(
      plan,
      nextStatus,
      resultNotes,
      completedBy,
      scheduleNextCycle,
      vendorId,
      serviceCost
    );
    celebrate({
      title:
        nextStatus === 'completed'
          ? 'บันทึกผลการปฏิบัติงาน PM เสร็จสิ้น!'
          : 'บันทึกการแก้ไขแผน PM สำเร็จ',
      subtitle: plan.title ? `แผน: ${plan.title}` : undefined,
      variant: nextStatus === 'completed' ? 'complete' : 'success',
    });
  };

  const handleUpdateCmTicket: typeof updateCmTicket = async (ticket, updates) => {
    await updateCmTicket(ticket, updates);
    const done = updates.status === 'resolved' || updates.status === 'closed';
    celebrate({
      title: done ? 'ปิดงานแจ้งซ่อมสำเร็จ!' : 'บันทึกการแก้ไขใบแจ้งซ่อมสำเร็จ',
      subtitle: `ใบแจ้งซ่อมเลขที่ ${ticket.ticketCode}`,
      variant: done ? 'complete' : 'success',
    });
  };

  const handleUpdateStaffAccess: typeof updateStaffAccess = async (targetUid, updates) => {
    await updateStaffAccess(targetUid, updates);
    const approved = updates.accountStatus === 'active';
    celebrate({
      title: approved ? 'อนุมัติและอัปเดตสิทธิ์สำเร็จ!' : 'บันทึกสิทธิ์ผู้ใช้งานสำเร็จ',
      subtitle: updates.displayName
        ? `บัญชี: ${updates.displayName}`
        : 'อัปเดตข้อมูลสิทธิ์ผู้ใช้งานเรียบร้อยแล้ว',
      variant: approved ? 'complete' : 'success',
    });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-teal-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-slate-600">กำลังเชื่อมต่อระบบฐานข้อมูลโรงพยาบาลสุรินทร์...</p>
        </div>
      </div>
    );
  }

  if (!user || !staffReady) {
    return (
      <LoginScreen
        onLoginGoogle={loginWithGoogle}
        onLoginEmail={loginWithEmail}
        onRegisterEmail={registerWithEmail}
        onPasswordReset={sendPasswordReset}
        authError={authError}
        authNotice={authNotice}
        authSubmitting={authSubmitting}
        themeId={themeId}
        onChangeTheme={handleQuickChangeTheme}
      />
    );
  }

  if (isAccountPending) {
    const requestedRole: StaffRole = staffProfile?.requestedRole || 'viewer';
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-4">
            <div className="w-11 h-11 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                บัญชีของคุณอยู่ระหว่างรอการอนุมัติ
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                เพื่อความปลอดภัยของข้อมูลโรงพยาบาลสุรินทร์ บัญชีที่สมัครใหม่จะต้องได้รับการตรวจสอบและอนุมัติจากผู้ดูแลระบบ (Admin) ก่อน จึงจะสามารถเข้าดูและใช้งานข้อมูลได้
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500">ชื่อ-นามสกุล</span>
              <span className="font-semibold text-slate-900">
                {staffProfile?.displayName || user.displayName || '-'}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500">อีเมลที่ลงทะเบียน</span>
              <span className="font-mono text-slate-800">{user.email || '-'}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500">หน่วยงาน / ตำแหน่ง</span>
              <span className="text-slate-800 text-right">
                {staffProfile?.department || '-'}
                {staffProfile?.positionTitle ? ` · ${staffProfile.positionTitle}` : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-slate-500">ระดับสิทธิ์ที่ขอใช้งาน</span>
              <span className="font-medium text-teal-800">
                {STAFF_ROLE_LABELS[requestedRole]}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <span className="text-slate-500">สถานะบัญชี</span>
              <span className="font-semibold text-amber-700">รอผู้ดูแลระบบอนุมัติ</span>
            </div>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            เมื่อผู้ดูแลระบบอนุมัติบัญชีนี้แล้ว หน้าจอจะเปิดเข้าสู่ระบบให้อัตโนมัติ หรือติดต่อกลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์ โรงพยาบาลสุรินทร์ เพื่อเร่งดำเนินการตรวจสอบสิทธิ์
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isAccountSuspended) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">บัญชีถูกระงับการใช้งานชั่วคราว</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              บัญชี <span className="font-mono">{user.email}</span> ถูกระงับสิทธิ์การเข้าถึงโดยผู้ดูแลระบบ
              กรุณาติดต่อกลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์ โรงพยาบาลสุรินทร์
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </div>
    );
  }

  const displayName =
    staffProfile?.displayName || user.displayName || 'เจ้าหน้าที่วิศวกรรมทางการแพทย์';
  const roleLabel = `${USER_ROLE_LABELS[permissions.effectiveRole]}`;

  return (
    <DisplaySettingsProvider settings={displaySettings} effectiveMode={effectiveMode}>
    <LayoutShell
      activeSection={activeSection}
      onSelectSection={(sec) => {
        setActiveSection(sec);
        setPreselectedRoomId(undefined);
      }}
      activeAlarmCount={counts.activeAlarmCount}
      openCmCount={counts.openCmCount}
      pendingPmCount={counts.pendingPmCount}
      generalAcCount={counts.generalAcCount}
      pendingCleaningPlan2570Count={counts.pendingCleaningPlan2570Count}
      pendingRoleCount={counts.pendingRoleCount}
      userDisplayName={displayName}
      userRoleLabel={roleLabel}
      permissions={permissions}
      themeId={themeId}
      onChangeTheme={handleQuickChangeTheme}
      onLogout={logout}
      onQuickInspect={() => setActiveSection('daily-check')}
      onQuickCm={() => setActiveSection('cm')}
    >
      {activeSection === 'dashboard' && (
        <DashboardView
          buildings={buildings}
          rooms={rooms}
          equipment={equipment}
          inspections={inspections}
          pmPlans={pmPlans}
          cmTickets={cmTickets}
          alarms={alarms}
          dataLoading={dataLoading}
          seeding={seeding}
          onSeedBaseline={withCelebration(
            seedBaselineData,
            'เติมข้อมูลตั้งต้นสำเร็จ!',
            'ระบบพร้อมใช้งานสำหรับโรงพยาบาลสุรินทร์แล้ว',
            'complete'
          )}
          onImportAirbornPm2570={handleImportAirbornPm2570}
          onNavigate={handleNavigate}
          onAcknowledgeAlarm={(alarm) =>
            withCelebration(
              () => updateAlarmStatus(alarm, 'acknowledged'),
              'รับทราบการแจ้งเตือนสำเร็จ',
              alarm.roomName ? `ห้อง: ${alarm.roomName}` : undefined,
              'info'
            )()
          }
          onResolveAlarm={(alarm) =>
            withCelebration(
              () => updateAlarmStatus(alarm, 'resolved'),
              'ปิดงานแจ้งเตือนสำเร็จ!',
              alarm.roomName ? `ห้อง: ${alarm.roomName}` : undefined,
              'complete'
            )()
          }
          onCreateCmFromAlarm={handleCreateCmFromAlarm}
        />
      )}

      {activeSection === 'general-ac' && (
        <GeneralAcView
          buildings={buildings}
          vendors={vendors}
          rooms={rooms}
          equipment={equipment}
          pmPlans={pmPlans}
          cmTickets={cmTickets}
          inspections={inspections}
          alarms={alarms}
          defaultStaffName={displayName}
          isAdmin={isAdmin}
          seeding={seeding}
          onSeedGeneralAc={withCelebration(
            seedGeneralAcOnly,
            'นำเข้าข้อมูลแอร์ทั่วไปสำเร็จ!',
            'อัปเดตทะเบียนเครื่องปรับอากาศเรียบร้อยแล้ว',
            'complete'
          )}
          onCreateEquipment={withCelebration(
            createEquipment,
            'เพิ่มเครื่องปรับอากาศสำเร็จ!',
            'บันทึกลงทะเบียนเรียบร้อยแล้ว',
            'create'
          )}
          onUpdateEquipment={withCelebration(
            updateEquipment,
            'บันทึกการแก้ไขสำเร็จ!',
            'อัปเดตข้อมูลเครื่องปรับอากาศเรียบร้อยแล้ว',
            'success'
          )}
          onDeleteEquipment={withCelebration(
            deleteEquipment,
            'ลบข้อมูลเครื่องปรับอากาศแล้ว',
            'นำรายการออกจากทะเบียนเรียบร้อยแล้ว',
            'delete'
          )}
          onCreatePmPlan={withCelebration(
            createPmPlan,
            'สร้างแผนบำรุงรักษา PM สำเร็จ!',
            'บันทึกรายการแผนงานเรียบร้อยแล้ว',
            'create'
          )}
          onCreateCmTicket={withCelebration(
            createCmTicket,
            'เปิดใบแจ้งซ่อม CM สำเร็จ!',
            'ส่งรายการเข้าสู่ระบบติดตามงานซ่อมแล้ว',
            'create'
          )}
        />
      )}

      {activeSection === 'cleaning-plan-2570' && (
        <CleaningPlan2570View
          records={cleaningPlan2570Records}
          vendors={vendors}
          defaultStaffName={displayName}
          canEdit={permissions.canRecordOps}
          isAdmin={isAdmin}
          onUpdateItem={handleUpdateCleaningPlan2570Item}
          onCreateItem={withCelebration(
            createCleaningPlan2570Item,
            'เพิ่มรายการแผนล้างแอร์สำเร็จ!',
            'บันทึกลงแผนปีงบประมาณ 2570 เรียบร้อยแล้ว',
            'create'
          )}
          onDeleteItem={withCelebration(
            deleteCleaningPlan2570Item,
            'ลบรายการแผนล้างแอร์แล้ว',
            'นำรายการออกจากแผนปี 2570 เรียบร้อยแล้ว',
            'delete'
          )}
          onBatchUpdateItems={handleBatchUpdateCleaningPlan2570Items}
        />
      )}

      {activeSection === 'daily-check' && (
        <DailyInspectionView
          buildings={buildings}
          rooms={rooms}
          inspections={inspections}
          defaultInspectorName={displayName}
          preselectedRoomId={preselectedRoomId}
          onRecordInspection={withCelebration(
            recordInspection,
            'บันทึกผลการตรวจเช็คสำเร็จ!',
            'อัปเดตค่าตรวจวัดและสถานะห้องเรียบร้อยแล้ว',
            'success'
          )}
        />
      )}

      {activeSection === 'pm' && (
        <PmScheduleView
          buildings={buildings}
          rooms={rooms}
          equipment={equipment}
          vendors={vendors}
          pmPlans={pmPlans}
          cmTickets={cmTickets}
          inspections={inspections}
          alarms={alarms}
          defaultStaffName={displayName}
          isAdmin={isAdmin}
          importingPm2570={seeding}
          onImportAirbornPm2570={handleImportAirbornPm2570}
          onCreatePmPlan={withCelebration(
            createPmPlan,
            'สร้างแผน PM สำเร็จ!',
            'บันทึกลงตารางแผนบำรุงรักษาเรียบร้อยแล้ว',
            'create'
          )}
          onUpdatePmExecution={handleUpdatePmExecution}
          onDeletePmPlan={withCelebration(
            deletePmPlan,
            'ลบแผน PM เรียบร้อยแล้ว',
            'นำแผนบำรุงรักษาออกจากระบบแล้ว',
            'delete'
          )}
        />
      )}

      {activeSection === 'cm' && (
        <CmTicketsView
          buildings={buildings}
          rooms={rooms}
          equipment={equipment}
          vendors={vendors}
          cmTickets={cmTickets}
          pmPlans={pmPlans}
          inspections={inspections}
          alarms={alarms}
          defaultStaffName={displayName}
          isAdmin={isAdmin}
          draftFromAlarm={draftCmAlarm}
          onClearDraftAlarm={() => setDraftCmAlarm(null)}
          onCreateCmTicket={withCelebration(
            createCmTicket,
            'แจ้งซ่อมสำเร็จ!',
            'สร้างใบแจ้งซ่อม CM เรียบร้อยแล้ว',
            'create'
          )}
          onUpdateCmTicket={handleUpdateCmTicket}
          onDeleteCmTicket={withCelebration(
            deleteCmTicket,
            'ลบใบแจ้งซ่อม CM แล้ว',
            'นำรายการออกจากระบบเรียบร้อยแล้ว',
            'delete'
          )}
        />
      )}

      {activeSection === 'repair-dashboard' && (
        <RepairDashboardView
          buildings={buildings}
          rooms={rooms}
          equipment={equipment}
          vendors={vendors}
          pmPlans={pmPlans}
          cmTickets={cmTickets}
          inspections={inspections}
          alarms={alarms}
          onNavigate={handleNavigate}
        />
      )}

      {activeSection === 'pressure' && (
        <PressureMonitorView
          buildings={buildings}
          rooms={rooms}
          inspections={inspections}
          defaultInspectorName={displayName}
          onRecordInspection={withCelebration(
            recordInspection,
            'บันทึกค่าความดันสำเร็จ!',
            'อัปเดตข้อมูลการตรวจวัดเรียบร้อยแล้ว',
            'success'
          )}
        />
      )}

      {activeSection === 'temp-humidity' && (
        <TempHumidityView
          buildings={buildings}
          rooms={rooms}
          inspections={inspections}
          defaultInspectorName={displayName}
          onRecordInspection={withCelebration(
            recordInspection,
            'บันทึกอุณหภูมิและความชื้นสำเร็จ!',
            'อัปเดตข้อมูลการตรวจวัดเรียบร้อยแล้ว',
            'success'
          )}
        />
      )}

      {activeSection === 'assets' && (
        <AssetRegistryView
          buildings={buildings}
          vendors={vendors}
          rooms={rooms}
          equipment={equipment}
          pmPlans={pmPlans}
          cmTickets={cmTickets}
          inspections={inspections}
          alarms={alarms}
          isAdmin={isAdmin}
          seeding={seeding}
          onSeedBuildings={withCelebration(
            seedBuildingsOnly,
            'นำเข้าข้อมูลอาคารสำเร็จ!',
            'เพิ่มข้อมูลอาคารตั้งต้นเรียบร้อยแล้ว',
            'complete'
          )}
          onSeedVendors={withCelebration(
            seedVendorsOnly,
            'นำเข้าข้อมูลผู้รับจ้างสำเร็จ!',
            'เพิ่มรายชื่อบริษัทผู้รับจ้างเรียบร้อยแล้ว',
            'complete'
          )}
          onCreateBuilding={withCelebration(
            createBuilding,
            'เพิ่มอาคารสำเร็จ!',
            'บันทึกข้อมูลอาคารเรียบร้อยแล้ว',
            'create'
          )}
          onUpdateBuilding={withCelebration(
            updateBuilding,
            'บันทึกการแก้ไขอาคารสำเร็จ!',
            'อัปเดตข้อมูลอาคารเรียบร้อยแล้ว',
            'success'
          )}
          onDeleteBuilding={withCelebration(
            deleteBuilding,
            'ลบอาคารเรียบร้อยแล้ว',
            undefined,
            'delete'
          )}
          onCreateVendor={withCelebration(
            createVendor,
            'เพิ่มผู้รับจ้างสำเร็จ!',
            'บันทึกข้อมูลบริษัทเรียบร้อยแล้ว',
            'create'
          )}
          onUpdateVendor={withCelebration(
            updateVendor,
            'บันทึกการแก้ไขผู้รับจ้างสำเร็จ!',
            'อัปเดตข้อมูลบริษัทเรียบร้อยแล้ว',
            'success'
          )}
          onDeleteVendor={withCelebration(
            deleteVendor,
            'ลบข้อมูลผู้รับจ้างแล้ว',
            undefined,
            'delete'
          )}
          onCreateRoom={withCelebration(
            createRoom,
            'เพิ่มห้องควบคุมสำเร็จ!',
            'บันทึกข้อมูลห้องเรียบร้อยแล้ว',
            'create'
          )}
          onUpdateRoom={withCelebration(
            updateRoom,
            'บันทึกการแก้ไขห้องสำเร็จ!',
            'อัปเดตข้อมูลห้องควบคุมเรียบร้อยแล้ว',
            'success'
          )}
          onDeleteRoom={withCelebration(
            deleteRoom,
            'ลบห้องควบคุมเรียบร้อยแล้ว',
            undefined,
            'delete'
          )}
          onCreateEquipment={withCelebration(
            createEquipment,
            'เพิ่มเครื่องปรับอากาศสำเร็จ!',
            'บันทึกข้อมูลเครื่องเรียบร้อยแล้ว',
            'create'
          )}
          onUpdateEquipment={withCelebration(
            updateEquipment,
            'บันทึกการแก้ไขสำเร็จ!',
            'อัปเดตข้อมูลเครื่องปรับอากาศเรียบร้อยแล้ว',
            'success'
          )}
          onDeleteEquipment={withCelebration(
            deleteEquipment,
            'ลบเครื่องปรับอากาศแล้ว',
            undefined,
            'delete'
          )}
        />
      )}

      {activeSection === 'reports' && (
        <ReportsView
          buildings={buildings}
          rooms={rooms}
          equipment={equipment}
          vendors={vendors}
          inspections={inspections}
          pmPlans={pmPlans}
          cmTickets={cmTickets}
        />
      )}

      {activeSection === 'users' && (
        <UserManagementView
          currentUserId={user.uid}
          currentUserEmail={user.email || ''}
          staffProfile={staffProfile}
          permissions={permissions}
          staffList={staffList}
          adminRecords={adminRecords}
          onUpdateOwnProfile={withCelebration(
            updateOwnProfile,
            'บันทึกข้อมูลโปรไฟล์สำเร็จ!',
            'อัปเดตข้อมูลส่วนตัวเรียบร้อยแล้ว',
            'success'
          )}
          onUpdateStaffAccess={handleUpdateStaffAccess}
          onDeleteStaffProfile={withCelebration(
            deleteStaffProfile,
            'ลบบัญชีผู้ใช้งานแล้ว',
            undefined,
            'delete'
          )}
        />
      )}

      {activeSection === 'display' && (
        <DisplaySettingsView
          settings={displaySettings}
          effectiveMode={effectiveMode}
          userEmail={user.email || ''}
          onChangeSettings={setDisplaySettings}
        />
      )}
    </LayoutShell>
    </DisplaySettingsProvider>
  );
}
