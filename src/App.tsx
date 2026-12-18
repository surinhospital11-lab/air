import { useEffect, useMemo, useState } from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';
import { AssetRegistryView } from './components/AssetRegistryView';
import { CmTicketsView } from './components/CmTicketsView';
import { DailyInspectionView } from './components/DailyInspectionView';
import { DashboardView } from './components/DashboardView';
import { GeneralAcView } from './components/GeneralAcView';
import { LayoutShell } from './components/LayoutShell';
import { LoginScreen } from './components/LoginScreen';
import { PmScheduleView } from './components/PmScheduleView';
import { PressureMonitorView } from './components/PressureMonitorView';
import { ReportsView } from './components/ReportsView';
import { TempHumidityView } from './components/TempHumidityView';
import { UserManagementView } from './components/UserManagementView';
import { useHvacData } from './hooks/useHvacData';
import { getEquipmentServiceGroup } from './lib/filterUtils';
import { USER_ROLE_LABELS } from './lib/permissions';
import { applyAppTheme, getStoredThemeId } from './lib/themes';
import type { AppThemeId, EngineeringAlarm, NavSection } from './types/hvac';

export default function App() {
  const {
    user,
    staffProfile,
    isAdmin,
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
    createCmTicket,
    updateCmTicket,
    updateAlarmStatus,
  } = useHvacData();

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [preselectedRoomId, setPreselectedRoomId] = useState<string | undefined>(undefined);
  const [draftCmAlarm, setDraftCmAlarm] = useState<EngineeringAlarm | null>(null);
  const [themeId, setThemeId] = useState<AppThemeId>(() => getStoredThemeId());

  useEffect(() => {
    applyAppTheme(themeId);
  }, [themeId]);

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
    const pendingRoleCount = staffList.filter(
      (s) => !adminUidSet.has(s.uid) && s.requestedRole && s.requestedRole !== s.role
    ).length;
    return { activeAlarmCount, openCmCount, pendingPmCount, generalAcCount, pendingRoleCount };
  }, [alarms, cmTickets, pmPlans, equipment, staffList, adminRecords]);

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
        onChangeTheme={setThemeId}
      />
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
      pendingRoleCount={counts.pendingRoleCount}
      userDisplayName={displayName}
      userRoleLabel={roleLabel}
      permissions={permissions}
      themeId={themeId}
      onChangeTheme={setThemeId}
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
          defaultStaffName={displayName}
          importingPm2570={seeding}
          onImportAirbornPm2570={importAirbornPm2570}
          onCreatePmPlan={createPmPlan}
          onUpdatePmExecution={updatePmExecution}
        />
      )}

      {activeSection === 'cm' && (
        <CmTicketsView
          buildings={buildings}
          rooms={rooms}
          equipment={equipment}
          vendors={vendors}
          cmTickets={cmTickets}
          defaultStaffName={displayName}
          draftFromAlarm={draftCmAlarm}
          onClearDraftAlarm={() => setDraftCmAlarm(null)}
          onCreateCmTicket={createCmTicket}
          onUpdateCmTicket={updateCmTicket}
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
    </LayoutShell>
  );
}
