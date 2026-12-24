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
    const completed2570Count = cleaningPlan2570Records.filter(
      (r) => r.status === 'completed'
    ).length;
    const pendingCleaningPlan2570Count = Math.max(
      0,
      CLEANING_PLAN_2570_CATALOG.length - completed2570Count
    );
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
          onSeedBaseline={seedBaselineData}
          onImportAirbornPm2570={importAirbornPm2570}
          onNavigate={handleNavigate}
          onAcknowledgeAlarm={(alarm) => updateAlarmStatus(alarm, 'acknowledged')}
          onResolveAlarm={(alarm) => updateAlarmStatus(alarm, 'resolved')}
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
          onSeedGeneralAc={seedGeneralAcOnly}
          onCreateEquipment={createEquipment}
          onUpdateEquipment={updateEquipment}
          onDeleteEquipment={deleteEquipment}
          onCreatePmPlan={createPmPlan}
          onCreateCmTicket={createCmTicket}
        />
      )}

      {activeSection === 'cleaning-plan-2570' && (
        <CleaningPlan2570View
          records={cleaningPlan2570Records}
          vendors={vendors}
          defaultStaffName={displayName}
          canEdit={permissions.canRecordOps}
          isAdmin={isAdmin}
          onUpdateItem={updateCleaningPlan2570Item}
          onBatchUpdateItems={batchUpdateCleaningPlan2570Items}
        />
      )}

      {activeSection === 'daily-check' && (
        <DailyInspectionView
          buildings={buildings}
          rooms={rooms}
          inspections={inspections}
          defaultInspectorName={displayName}
          preselectedRoomId={preselectedRoomId}
          onRecordInspection={recordInspection}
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
          onImportAirbornPm2570={importAirbornPm2570}
          onCreatePmPlan={createPmPlan}
          onUpdatePmExecution={updatePmExecution}
          onDeletePmPlan={deletePmPlan}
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
          onCreateCmTicket={createCmTicket}
          onUpdateCmTicket={updateCmTicket}
          onDeleteCmTicket={deleteCmTicket}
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
          onRecordInspection={recordInspection}
        />
      )}

      {activeSection === 'temp-humidity' && (
        <TempHumidityView
          buildings={buildings}
          rooms={rooms}
          inspections={inspections}
          defaultInspectorName={displayName}
          onRecordInspection={recordInspection}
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
          onSeedBuildings={seedBuildingsOnly}
          onSeedVendors={seedVendorsOnly}
          onCreateBuilding={createBuilding}
          onUpdateBuilding={updateBuilding}
          onDeleteBuilding={deleteBuilding}
          onCreateVendor={createVendor}
          onUpdateVendor={updateVendor}
          onDeleteVendor={deleteVendor}
          onCreateRoom={createRoom}
          onUpdateRoom={updateRoom}
          onDeleteRoom={deleteRoom}
          onCreateEquipment={createEquipment}
          onUpdateEquipment={updateEquipment}
          onDeleteEquipment={deleteEquipment}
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
          onUpdateOwnProfile={updateOwnProfile}
          onUpdateStaffAccess={updateStaffAccess}
          onDeleteStaffProfile={deleteStaffProfile}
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
