import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileText,
  Plus,
  Search,
  Wrench,
  Check,
  ArrowUpRight,
  SlidersHorizontal,
  RotateCcw,
  Wind,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AIRBORN_PM_PLAN_IDS,
  AIRBORN_TOTAL_PER_ROUND,
  AIRBORN_VENDOR_NAME,
  type ImportAirbornResult,
} from '../lib/airbornPm2570Import';
import {
  buildLocationFilterOptions,
  getCmServiceGroup,
  getEquipmentServiceGroup,
  getFloorsForBuildingSelection,
  roomMatchesLocation,
} from '../lib/filterUtils';
import {
  extractBuildingAndFloor,
  formatCurrencyTHB,
  formatPressure,
  formatThaiDate,
  PRESSURE_MODE_LABELS,
  ROOM_TYPE_LABELS,
  todayIsoDate,
} from '../lib/validation';
import type {
  CmTicket,
  ControlledRoom,
  DailyInspection,
  EngineeringAlarm,
  HospitalBuilding,
  HvacEquipment,
  NavSection,
  PmPlan,
  PressureMode,
  ReadinessStatus,
  RoomType,
} from '../types/hvac';
import { ViewModeSwitcher, useViewMode } from './ViewModeSwitcher';

interface DashboardViewProps {
  buildings: HospitalBuilding[];
  rooms: ControlledRoom[];
  equipment: HvacEquipment[];
  inspections: DailyInspection[];
  pmPlans: PmPlan[];
  cmTickets: CmTicket[];
  alarms: EngineeringAlarm[];
  dataLoading: boolean;
  seeding: boolean;
  onSeedBaseline: () => void;
  onImportAirbornPm2570: () => Promise<ImportAirbornResult | null>;
  onNavigate: (section: NavSection, roomId?: string) => void;
  onAcknowledgeAlarm: (alarm: EngineeringAlarm) => void;
  onResolveAlarm: (alarm: EngineeringAlarm) => void;
  onCreateCmFromAlarm: (alarm: EngineeringAlarm) => void;
}

type ParameterBreachFilter = 'all' | 'temp_breach' | 'rh_breach' | 'pressure_breach';

export function DashboardView({
  buildings,
  rooms,
  equipment,
  inspections,
  pmPlans,
  cmTickets,
  alarms,
  dataLoading,
  seeding,
  onSeedBaseline,
  onImportAirbornPm2570,
  onNavigate,
  onAcknowledgeAlarm,
  onResolveAlarm,
  onCreateCmFromAlarm,
}: DashboardViewProps) {
  const [search, setSearch] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [roomTypeFilter, setRoomTypeFilter] = useState<'all' | RoomType>('all');
  const [pressureFilter, setPressureFilter] = useState<'all' | PressureMode>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ReadinessStatus>('all');
  const [breachFilter, setBreachFilter] = useState<ParameterBreachFilter>('all');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [roomViewMode, setRoomViewMode] = useViewMode('dashboard_rooms', 'table');

  const today = todayIsoDate();

  const airbornImportedCount = useMemo(() => {
    const pmSet = new Set(pmPlans.map((p) => p.id));
    return AIRBORN_PM_PLAN_IDS.filter((id) => pmSet.has(id)).length;
  }, [pmPlans]);

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms),
    [buildings, rooms]
  );

  const floorOptions = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, buildingFilter),
    [locationOptions, buildingFilter]
  );

  const kpis = useMemo(() => {
    const readyCount = rooms.filter((r) => r.readinessStatus === 'ready').length;
    const abnormalCount = rooms.filter((r) => r.readinessStatus === 'abnormal').length;
    const pendingPm = pmPlans.filter(
      (p) => p.status === 'scheduled' || p.status === 'in_progress'
    ).length;
    const overduePm = pmPlans.filter(
      (p) =>
        (p.status === 'scheduled' || p.status === 'in_progress') && p.dueDate < today
    ).length;
    const openCm = cmTickets.filter(
      (t) => t.status === 'open' || t.status === 'assigned' || t.status === 'in_progress'
    ).length;
    return { readyCount, abnormalCount, pendingPm, overduePm, openCm };
  }, [rooms, pmPlans, cmTickets, today]);

  const generalAcStats = useMemo(() => {
    const eqMap = new Map(equipment.map((e) => [e.id, e]));
    const generalUnits = equipment.filter((e) => getEquipmentServiceGroup(e) === 'general');
    const operational = generalUnits.filter((e) => e.status === 'operational').length;
    const fault = generalUnits.filter((e) => e.status === 'fault' || e.status === 'warning').length;
    const openGeneralCm = cmTickets.filter(
      (t) =>
        (t.status === 'open' || t.status === 'assigned' || t.status === 'in_progress') &&
        getCmServiceGroup(t, eqMap) === 'general'
    ).length;
    return { total: generalUnits.length, operational, fault, openGeneralCm };
  }, [equipment, cmTickets]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((room) => {
      if (!roomMatchesLocation(room, buildingFilter, floorFilter)) return false;
      if (roomTypeFilter !== 'all' && room.roomType !== roomTypeFilter) return false;
      if (pressureFilter !== 'all' && room.pressureMode !== pressureFilter) return false;
      if (statusFilter !== 'all' && room.readinessStatus !== statusFilter) return false;

      if (breachFilter === 'temp_breach') {
        if (!room.hasReading || (room.latestTemp >= room.tempMin && room.latestTemp <= room.tempMax))
          return false;
      } else if (breachFilter === 'rh_breach') {
        if (!room.hasReading || (room.latestRh >= room.rhMin && room.latestRh <= room.rhMax))
          return false;
      } else if (breachFilter === 'pressure_breach') {
        if (
          !room.hasReading ||
          (room.latestPressure >= room.pressureMin && room.latestPressure <= room.pressureMax)
        )
          return false;
      }

      if (q) {
        const { buildingName, floorLabel } = extractBuildingAndFloor(room);
        return (
          room.code.toLowerCase().includes(q) ||
          room.name.toLowerCase().includes(q) ||
          buildingName.toLowerCase().includes(q) ||
          floorLabel.toLowerCase().includes(q) ||
          room.latestInspectorName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    rooms,
    search,
    buildingFilter,
    floorFilter,
    roomTypeFilter,
    pressureFilter,
    statusFilter,
    breachFilter,
  ]);

  const hasActiveFilters =
    search !== '' ||
    buildingFilter !== 'all' ||
    floorFilter !== 'all' ||
    roomTypeFilter !== 'all' ||
    pressureFilter !== 'all' ||
    statusFilter !== 'all' ||
    breachFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setBuildingFilter('all');
    setFloorFilter('all');
    setRoomTypeFilter('all');
    setPressureFilter('all');
    setStatusFilter('all');
    setBreachFilter('all');
  };

  const activeAlarms = useMemo(
    () => alarms.filter((a) => a.status !== 'resolved'),
    [alarms]
  );

  const activeChartRoom = useMemo(() => {
    if (selectedRoomId) {
      const found = rooms.find((r) => r.id === selectedRoomId);
      if (found) return found;
    }
    return rooms[0] || null;
  }, [rooms, selectedRoomId]);

  const chartData = useMemo(() => {
    if (!activeChartRoom) return [];
    return inspections
      .filter((i) => i.roomId === activeChartRoom.id)
      .slice(0, 14)
      .reverse()
      .map((i) => ({
        label: `${i.checkDate.slice(5)} (${i.checkShift === 'morning' ? 'ช' : i.checkShift === 'afternoon' ? 'บ' : 'ด'})`,
        temp: i.temperature,
        rh: i.humidity,
        pressure: i.differentialPressure,
      }));
  }, [inspections, activeChartRoom]);

  const renderReadinessText = (room: ControlledRoom) => {
    switch (room.readinessStatus) {
      case 'ready':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            พร้อมใช้งาน
          </span>
        );
      case 'abnormal':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ผิดปกติ / แจ้งเตือน
          </span>
        );
      case 'maintenance':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            กำลังบำรุงรักษา
          </span>
        );
      default:
        return <span className="text-xs text-slate-500 whitespace-nowrap">รอข้อมูลตรวจ</span>;
    }
  };

  if (dataLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 bg-white border border-slate-200 rounded-xl p-5 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (rooms.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 sm:p-12 text-center max-w-2xl mx-auto mt-8">
        <p className="text-xs font-medium text-teal-700">
          โรงพยาบาลสุรินทร์ · กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์
        </p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-900">
          ยังไม่มีข้อมูลห้องผ่าตัดและห้องควบคุมแรงดันในฐานข้อมูล
        </h2>
        <p className="mt-3 text-sm text-slate-600 leading-relaxed">
          คุณสามารถนำเข้าชุดข้อมูลตั้งต้นของโรงพยาบาลสุรินทร์ (OR 1–3, AIIR 1–2, PE 1
          พร้อมทะเบียนเครื่อง AHU/HEPA แผน PM และใบแจ้งซ่อมตัวอย่าง)
          หรือเริ่มต้นเพิ่มห้องควบคุมด้วยตนเองได้ทันที
        </p>
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedBaseline}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Database className="w-4 h-4 shrink-0" />
            <span>
              {seeding
                ? 'กำลังบันทึกข้อมูลตั้งต้นลง Firebase...'
                : 'นำเข้าข้อมูลเริ่มต้นโรงพยาบาลสุรินทร์'}
            </span>
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={() => void onImportAirbornPm2570()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>
              {seeding
                ? 'กำลังนำเข้าเอกสาร PM ปี 2570...'
                : 'นำเข้าแผน PM ปี 2570 (7 ฉบับ)'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('assets')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>เพิ่มห้องควบคุมเอง</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Intro */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-teal-700">
            หมวด 1 · เครื่องปรับอากาศเฉพาะทาง (ห้องผ่าตัด OR และห้องควบคุมแรงดัน) · โรงพยาบาลสุรินทร์
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 mt-0.5">
            ภาพรวมความพร้อมใช้งานระบบปรับอากาศเฉพาะทาง
          </h2>
        </div>
        <p className="text-xs text-slate-500 font-mono tabular-nums">
          อัปเดตล่าสุด · {formatThaiDate(today)} · ห้องควบคุมทั้งหมด {rooms.length} ห้อง
        </p>
      </div>

      {/* Category 2 Bridge Card: General Hospital AC */}
      <section className="bg-white border border-slate-200 rounded-xl px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-slate-100 text-teal-700 flex items-center justify-center shrink-0 mt-0.5">
            <Wind className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              หมวด 2 · เครื่องปรับอากาศทั่วไป (หอผู้ป่วย สำนักงาน และห้องต่าง ๆ ของโรงพยาบาล)
            </p>
            <p className="text-sm font-semibold text-slate-900 mt-0.5">
              {generalAcStats.total > 0 ? (
                <>
                  ลงทะเบียนแล้ว{' '}
                  <span className="font-mono tabular-nums text-teal-800">
                    {generalAcStats.total}
                  </span>{' '}
                  เครื่อง · ปกติ{' '}
                  <span className="font-mono tabular-nums text-emerald-700">
                    {generalAcStats.operational}
                  </span>{' '}
                  เครื่อง · งานซ่อมค้าง{' '}
                  <span className="font-mono tabular-nums text-blue-700">
                    {generalAcStats.openGeneralCm}
                  </span>{' '}
                  ใบงาน
                </>
              ) : (
                'พร้อมแยกทะเบียนแอร์หอผู้ป่วย สำนักงาน คลินิก OPD และห้องทั่วไป เชื่อมต่อ PM / CM / อาคารร่วมกัน'
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('general-ac')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer"
        >
          <span>ไปหน้าหมวด 2 แอร์หอผู้ป่วย/สำนักงาน</span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
        </button>
      </section>

      {/* Quick Import Banner for FY 2570 PM PDFs (shown until all 28 plans imported) */}
      {airbornImportedCount < AIRBORN_PM_PLAN_IDS.length && (
        <section className="bg-teal-50/70 border border-teal-200 rounded-xl px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <FileText className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                อัปโหลดเอกสารใบเสนอราคาและแผนงาน PM ปีงบประมาณ 2570 แล้ว (7 ฉบับ · {AIRBORN_VENDOR_NAME})
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                พร้อมนำเข้าข้อมูล 4 อาคาร · 12 ห้อง/โซน · 12 ชุด AHU/CDU · แผน PM 28 รอบ (งวดละ{' '}
                {formatCurrencyTHB(AIRBORN_TOTAL_PER_ROUND)} รวม VAT) ลงฐานข้อมูล Firebase ได้ทันที
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={seeding}
              onClick={() => void onImportAirbornPm2570()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              <Database className="w-3.5 h-3.5 shrink-0" />
              <span>{seeding ? 'กำลังนำเข้าข้อมูล...' : 'นำเข้าข้อมูลทั้ง 7 ฉบับ'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pm')}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-teal-800 bg-white border border-teal-300 rounded-lg hover:bg-teal-50 whitespace-nowrap cursor-pointer"
            >
              <span>ดูเอกสาร PDF ทั้ง 7 ฉบับ</span>
            </button>
          </div>
        </section>
      )}

      {/* 4-Column KPI Strip */}
      <section
        aria-label="สรุปสถานะระบบปรับอากาศ"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">ห้องพร้อมใช้งาน</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold font-mono tabular-nums text-emerald-700">
              {kpis.readyCount}
            </span>
            <span className="text-xs text-slate-500">/ {rooms.length} ห้อง</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            ค่าวิศวกรรมอยู่ในเกณฑ์มาตรฐานทุกหัวข้อ
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">ห้องผิดปกติ / แจ้งเตือน</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-3xl font-semibold font-mono tabular-nums ${
                kpis.abnormalCount > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {kpis.abnormalCount}
            </span>
            <span className="text-xs text-slate-500">
              ห้อง · แจ้งเตือนค้าง {activeAlarms.length}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            ตรวจพบค่าออกนอกเกณฑ์เฉพาะของห้อง
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">รอดำเนินการ PM</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-3xl font-semibold font-mono tabular-nums ${
                kpis.overduePm > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {kpis.pendingPm}
            </span>
            <span className="text-xs text-slate-500">
              รายการ{kpis.overduePm > 0 ? ` · เกินกำหนด ${kpis.overduePm}` : ''}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            แผนบำรุงรักษาเชิงป้องกันตามรอบ
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">งานซ่อมค้าง (CM)</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-3xl font-semibold font-mono tabular-nums ${
                kpis.openCm > 0 ? 'text-blue-700' : 'text-slate-900'
              }`}
            >
              {kpis.openCm}
            </span>
            <span className="text-xs text-slate-500">ใบงาน</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            รอมอบหมายและอยู่ระหว่างดำเนินการแก้ไข
          </p>
        </div>
      </section>

      {/* Active Alarms Section (when alarms exist) */}
      {activeAlarms.length > 0 && (
        <section
          aria-label="รายการแจ้งเตือนค่าผิดเกณฑ์"
          className="bg-white border border-red-200 rounded-xl overflow-hidden"
        >
          <div className="px-5 py-3.5 bg-red-50/70 border-b border-red-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <h3 className="text-sm font-semibold">
                การแจ้งเตือนค่าวิศวกรรมผิดเกณฑ์ ({activeAlarms.length} รายการ)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('cm')}
              className="text-xs font-medium text-red-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              ดูงานซ่อม CM ทั้งหมด
            </button>
          </div>
          <div className="divide-y divide-slate-200">
            {activeAlarms.slice(0, 5).map((alarm) => (
              <div
                key={alarm.id}
                className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-semibold text-slate-900">{alarm.roomName}</span>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span
                      className={`text-xs font-semibold ${
                        alarm.severity === 'critical' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {alarm.severity === 'critical' ? 'วิกฤต (Critical)' : 'เฝ้าระวัง (Warning)'}
                    </span>
                    {alarm.linkedCmTicketCode && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono text-xs text-blue-700">
                          เชื่อมโยง {alarm.linkedCmTicketCode}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{alarm.message}</p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums">
                    ค่าที่วัดได้: {alarm.measuredValue} / เกณฑ์มาตรฐาน: {alarm.standardRange}
                    {alarm.acknowledgedBy ? ` · รับทราบโดย ${alarm.acknowledgedBy}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {alarm.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => onAcknowledgeAlarm(alarm)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      รับทราบ
                    </button>
                  )}
                  {!alarm.linkedCmTicketCode && (
                    <button
                      type="button"
                      onClick={() => onCreateCmFromAlarm(alarm)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-red-700 rounded-lg hover:bg-red-800 whitespace-nowrap cursor-pointer"
                    >
                      เปิดใบแจ้งซ่อม CM
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onResolveAlarm(alarm)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 whitespace-nowrap cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>แก้ไขแล้ว</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Room Tracking Table with Detailed Multi-Criteria Filtering */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                ตารางติดตามความพร้อมใช้งานรายห้อง
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                แสดง {filteredRooms.length} จาก {rooms.length} ห้อง · กรองตามอาคาร ชั้น ประเภทห้อง โหมดแรงดัน และค่าผิดเกณฑ์ได้
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ล้างตัวกรองทั้งหมด</span>
                </button>
              )}
              <ViewModeSwitcher value={roomViewMode} onChange={setRoomViewMode} />
            </div>
          </div>

          <div className="p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-lg space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" />
              <span>ตัวกรองแบบละเอียด</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาห้อง / ผู้ตรวจ..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <select
                value={buildingFilter}
                onChange={(e) => {
                  setBuildingFilter(e.target.value);
                  setFloorFilter('all');
                }}
                aria-label="กรองตามอาคาร"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="all">ทุกอาคาร ({locationOptions.length})</option>
                {locationOptions.map((opt) => (
                  <option key={opt.name} value={opt.name}>
                    {opt.name}
                  </option>
                ))}
              </select>

              <select
                value={floorFilter}
                onChange={(e) => setFloorFilter(e.target.value)}
                aria-label="กรองตามชั้น"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="all">ทุกชั้น</option>
                {floorOptions.map((fl) => (
                  <option key={fl} value={fl}>
                    {fl}
                  </option>
                ))}
              </select>

              <select
                value={roomTypeFilter}
                onChange={(e) => setRoomTypeFilter(e.target.value as 'all' | RoomType)}
                aria-label="กรองตามประเภทห้อง"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="all">ทุกประเภทห้อง</option>
                {Object.entries(ROOM_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>

              <select
                value={pressureFilter}
                onChange={(e) => setPressureFilter(e.target.value as 'all' | PressureMode)}
                aria-label="กรองตามโหมดแรงดัน"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="all">ทุกโหมดแรงดัน</option>
                {Object.entries(PRESSURE_MODE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | ReadinessStatus)}
                aria-label="กรองตามสถานะห้อง"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="all">ทุกสถานะความพร้อม</option>
                <option value="ready">พร้อมใช้งาน</option>
                <option value="abnormal">ผิดปกติ / แจ้งเตือน</option>
                <option value="maintenance">กำลังบำรุงรักษา</option>
                <option value="awaiting_data">รอข้อมูล</option>
              </select>

              <select
                value={breachFilter}
                onChange={(e) => setBreachFilter(e.target.value as ParameterBreachFilter)}
                aria-label="กรองเฉพาะค่าที่ผิดเกณฑ์"
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              >
                <option value="all">ทุกค่าทางวิศวกรรม</option>
                <option value="temp_breach">เฉพาะอุณหภูมิเกินเกณฑ์</option>
                <option value="rh_breach">เฉพาะความชื้นเกินเกณฑ์</option>
                <option value="pressure_breach">เฉพาะแรงดันผิดเกณฑ์</option>
              </select>
            </div>
          </div>
        </div>

        {roomViewMode === 'table' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">ห้อง / อาคาร · ชั้น</th>
                <th className="py-3 px-4">ประเภท · โหมดแรงดัน</th>
                <th className="py-3 px-4 text-right">อุณหภูมิ (°C)</th>
                <th className="py-3 px-4 text-right">ความชื้น (%RH)</th>
                <th className="py-3 px-4 text-right">แรงดันต่าง (Pa)</th>
                <th className="py-3 px-4 text-right">ACH</th>
                <th className="py-3 px-4">ผู้ตรวจล่าสุด</th>
                <th className="py-3 px-4">สถานะ</th>
                <th className="py-3 px-4 text-right">ดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredRooms.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-slate-500">
                    ไม่พบห้องที่ตรงกับเงื่อนไขการค้นหา
                  </td>
                </tr>
              ) : (
                filteredRooms.map((room) => {
                  const tempOut =
                    room.hasReading &&
                    (room.latestTemp < room.tempMin || room.latestTemp > room.tempMax);
                  const rhOut =
                    room.hasReading &&
                    (room.latestRh < room.rhMin || room.latestRh > room.rhMax);
                  const pressureOut =
                    room.hasReading &&
                    (room.latestPressure < room.pressureMin ||
                      room.latestPressure > room.pressureMax);
                  const isSelected = activeChartRoom?.id === room.id;
                  const { buildingName, floorLabel } = extractBuildingAndFloor(room);

                  return (
                    <tr
                      key={room.id}
                      onClick={() => setSelectedRoomId(room.id)}
                      className={`transition-colors cursor-pointer ${
                        isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{room.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono">{room.code}</span> · {buildingName} · {floorLabel}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <p>{ROOM_TYPE_LABELS[room.roomType]}</p>
                        <p className="text-slate-500 mt-0.5">
                          {PRESSURE_MODE_LABELS[room.pressureMode]}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <p
                          className={
                            tempOut ? 'font-semibold text-red-700' : 'text-slate-900'
                          }
                        >
                          {room.hasReading ? `${room.latestTemp.toFixed(1)}` : '--'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {room.tempMin}–{room.tempMax}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <p
                          className={
                            rhOut ? 'font-semibold text-red-700' : 'text-slate-900'
                          }
                        >
                          {room.hasReading ? `${room.latestRh.toFixed(0)}%` : '--'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {room.rhMin}–{room.rhMax}%
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        <p
                          className={
                            pressureOut ? 'font-semibold text-red-700' : 'text-slate-900'
                          }
                        >
                          {room.hasReading ? formatPressure(room.latestPressure) : '--'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {room.pressureMin}..{room.pressureMax}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                        <p>{room.hasReading ? room.latestAch.toFixed(0) : '--'}</p>
                        <p className="text-[11px] text-slate-400">≥ {room.targetAch}</p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <p className="truncate max-w-[140px]">
                          {room.latestInspectorName || 'ยังไม่มีบันทึก'}
                        </p>
                        <p className="text-slate-400 font-mono tabular-nums mt-0.5">
                          {room.latestCheckDate ? formatThaiDate(room.latestCheckDate) : '-'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4">{renderReadinessText(room)}</td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigate('daily-check', room.id);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap cursor-pointer"
                        >
                          <span>ตรวจห้องนี้</span>
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        )}

        {roomViewMode === 'card' && (
          <div className="p-4">
            {filteredRooms.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                ไม่พบห้องที่ตรงกับเงื่อนไขการค้นหา
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredRooms.map((room) => {
                  const tempOut =
                    room.hasReading &&
                    (room.latestTemp < room.tempMin || room.latestTemp > room.tempMax);
                  const rhOut =
                    room.hasReading &&
                    (room.latestRh < room.rhMin || room.latestRh > room.rhMax);
                  const pressureOut =
                    room.hasReading &&
                    (room.latestPressure < room.pressureMin ||
                      room.latestPressure > room.pressureMax);
                  const isSelected = activeChartRoom?.id === room.id;
                  const { buildingName, floorLabel } = extractBuildingAndFloor(room);

                  return (
                    <div
                      key={room.id}
                      onClick={() => setSelectedRoomId(room.id)}
                      className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                        isSelected
                          ? 'border-teal-600 bg-teal-50/40'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {room.name}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5 truncate">
                              <span className="font-mono">{room.code}</span> · {buildingName} · {floorLabel}
                            </p>
                          </div>
                          <div className="shrink-0">{renderReadinessText(room)}</div>
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1.5">
                          {ROOM_TYPE_LABELS[room.roomType]} · {PRESSURE_MODE_LABELS[room.pressureMode]}
                        </p>
                      </div>

                      <div className="grid grid-cols-4 gap-2 pt-2.5 border-t border-slate-100 text-center font-mono tabular-nums">
                        <div>
                          <p className="text-[10px] font-sans text-slate-400">อุณหภูมิ</p>
                          <p className={`text-xs font-semibold mt-0.5 ${tempOut ? 'text-red-700' : 'text-slate-900'}`}>
                            {room.hasReading ? `${room.latestTemp.toFixed(1)}°` : '--'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-sans text-slate-400">ความชื้น</p>
                          <p className={`text-xs font-semibold mt-0.5 ${rhOut ? 'text-red-700' : 'text-slate-900'}`}>
                            {room.hasReading ? `${room.latestRh.toFixed(0)}%` : '--'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-sans text-slate-400">แรงดัน</p>
                          <p className={`text-xs font-semibold mt-0.5 ${pressureOut ? 'text-red-700' : 'text-slate-900'}`}>
                            {room.hasReading ? formatPressure(room.latestPressure) : '--'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-sans text-slate-400">ACH</p>
                          <p className="text-xs font-semibold text-slate-900 mt-0.5">
                            {room.hasReading ? room.latestAch.toFixed(0) : '--'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                        <span className="text-slate-500 truncate">
                          {room.latestCheckDate ? formatThaiDate(room.latestCheckDate) : 'ยังไม่มีบันทึก'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onNavigate('daily-check', room.id);
                          }}
                          className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap cursor-pointer"
                        >
                          <span>ตรวจห้องนี้</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {roomViewMode === 'detail' && (
          <div className="divide-y divide-slate-200">
            {filteredRooms.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                ไม่พบห้องที่ตรงกับเงื่อนไขการค้นหา
              </p>
            ) : (
              filteredRooms.map((room) => {
                const tempOut =
                  room.hasReading &&
                  (room.latestTemp < room.tempMin || room.latestTemp > room.tempMax);
                const rhOut =
                  room.hasReading &&
                  (room.latestRh < room.rhMin || room.latestRh > room.rhMax);
                const pressureOut =
                  room.hasReading &&
                  (room.latestPressure < room.pressureMin ||
                    room.latestPressure > room.pressureMax);
                const isSelected = activeChartRoom?.id === room.id;
                const { buildingName, floorLabel } = extractBuildingAndFloor(room);

                return (
                  <div
                    key={room.id}
                    onClick={() => setSelectedRoomId(room.id)}
                    className={`p-4 sm:p-5 transition-colors cursor-pointer space-y-3 ${
                      isSelected ? 'bg-teal-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-teal-800">
                            {room.code}
                          </span>
                          <h4 className="text-sm font-semibold text-slate-900">{room.name}</h4>
                          {renderReadinessText(room)}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {buildingName} · {floorLabel} · {ROOM_TYPE_LABELS[room.roomType]} ·{' '}
                          {PRESSURE_MODE_LABELS[room.pressureMode]}
                          {room.iotNodeId ? ` · IoT: ${room.iotNodeId}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate('daily-check', room.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 self-start sm:self-auto whitespace-nowrap cursor-pointer"
                      >
                        <span>บันทึกตรวจวัดห้องนี้</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3 bg-slate-50/70 border border-slate-200/80 rounded-lg p-3 text-xs">
                      <div>
                        <p className="text-slate-500">อุณหภูมิล่าสุด (เกณฑ์)</p>
                        <p className={`font-mono tabular-nums font-semibold mt-0.5 ${tempOut ? 'text-red-700' : 'text-slate-900'}`}>
                          {room.hasReading ? `${room.latestTemp.toFixed(1)} °C` : '--'}{' '}
                          <span className="font-normal text-slate-400">
                            ({room.tempMin}–{room.tempMax})
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">ความชื้นสัมพัทธ์ (เกณฑ์)</p>
                        <p className={`font-mono tabular-nums font-semibold mt-0.5 ${rhOut ? 'text-red-700' : 'text-slate-900'}`}>
                          {room.hasReading ? `${room.latestRh.toFixed(0)} %RH` : '--'}{' '}
                          <span className="font-normal text-slate-400">
                            ({room.rhMin}–{room.rhMax}%)
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">แรงดันต่าง (เกณฑ์)</p>
                        <p className={`font-mono tabular-nums font-semibold mt-0.5 ${pressureOut ? 'text-red-700' : 'text-slate-900'}`}>
                          {room.hasReading ? `${formatPressure(room.latestPressure)} Pa` : '--'}{' '}
                          <span className="font-normal text-slate-400">
                            ({room.pressureMin}..{room.pressureMax})
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">อัตราหมุนเวียนลม (ACH)</p>
                        <p className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                          {room.hasReading ? `${room.latestAch.toFixed(0)} ACH` : '--'}{' '}
                          <span className="font-normal text-slate-400">(≥ {room.targetAch})</span>
                        </p>
                      </div>
                      <div className="col-span-2 sm:col-span-4 lg:col-span-1">
                        <p className="text-slate-500">ผู้ตรวจล่าสุด</p>
                        <p className="text-slate-800 font-medium mt-0.5 truncate">
                          {room.latestInspectorName || 'ยังไม่มีบันทึก'}
                        </p>
                        <p className="text-[11px] font-mono text-slate-400">
                          {room.latestCheckDate ? formatThaiDate(room.latestCheckDate) : '-'}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* Environmental Trend Chart + Upcoming PM Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                แนวโน้มค่าทางวิศวกรรมย้อนหลัง
              </h3>
              {activeChartRoom && (
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeChartRoom.name} · เกณฑ์อุณหภูมิ {activeChartRoom.tempMin}–
                  {activeChartRoom.tempMax}°C · แรงดัน {activeChartRoom.pressureMin} ถึง{' '}
                  {activeChartRoom.pressureMax} Pa
                </p>
              )}
            </div>
            <select
              value={activeChartRoom?.id || ''}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              aria-label="เลือกห้องเพื่อแสดงกราฟ"
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
          </div>

          {chartData.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              <p>ยังไม่มีประวัติการตรวจวัดสำหรับห้องนี้</p>
              <button
                type="button"
                onClick={() => onNavigate('daily-check', activeChartRoom?.id)}
                className="mt-3 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                บันทึกค่าตรวจสอบครั้งแรก
              </button>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderColor: '#cbd5e1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  {activeChartRoom && (
                    <ReferenceLine
                      y={activeChartRoom.tempMax}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                      label={{ value: 'Max °C', fontSize: 10, fill: '#dc2626' }}
                    />
                  )}
                  <Line
                    type="monotone"
                    dataKey="temp"
                    name="อุณหภูมิ (°C)"
                    stroke="#0f766e"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="pressure"
                    name="แรงดันต่าง (Pa)"
                    stroke="#1d4ed8"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Next PM Schedule Sidebar Panel */}
        <section className="bg-white border border-slate-200 rounded-xl flex flex-col">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                แผน PM ที่ใกล้ครบกำหนด
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">รายการรอดำเนินการเรียงตามวันนัด</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pm')}
              className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              ดูทั้งหมด
            </button>
          </div>
          <div className="divide-y divide-slate-200 flex-1">
            {pmPlans
              .filter((p) => p.status === 'scheduled' || p.status === 'in_progress')
              .slice(0, 5)
              .map((plan) => {
                const isOverdue = plan.dueDate < today;
                return (
                  <div key={plan.id} className="p-4 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-mono tabular-nums font-medium ${
                          isOverdue ? 'text-red-700' : 'text-slate-600'
                        }`}
                      >
                        {formatThaiDate(plan.dueDate)}
                        {isOverdue ? ' · เกินกำหนด' : ''}
                      </span>
                      <span className="text-slate-500 truncate">{plan.assignedTo}</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 line-clamp-1">
                      {plan.title}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {plan.roomName || plan.departmentName || plan.buildingName || 'แอร์ทั่วไป'}
                    </p>
                  </div>
                );
              })}
            {pmPlans.filter((p) => p.status === 'scheduled' || p.status === 'in_progress')
              .length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500">
                ไม่มีแผน PM ค้างดำเนินการ
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
