import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  Eye,
  FileText,
  History,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { PmFormInput } from '../hooks/useHvacData';
import {
  AIRBORN_PM_2570_DOCS,
  AIRBORN_PM_PLAN_IDS,
  AIRBORN_TOTAL_ANNUAL,
  AIRBORN_TOTAL_PER_ROUND,
  AIRBORN_TOTAL_TOR_BUDGET,
  AIRBORN_VENDOR_ID,
  AIRBORN_VENDOR_NAME,
  type AirbornPmContractDoc,
  type ImportAirbornResult,
} from '../lib/airbornPm2570Import';
import {
  buildLocationFilterOptions,
  getEquipmentServiceGroup,
  getFloorsForBuildingSelection,
  getPmServiceGroup,
  pmPlanMatchesLocation,
  resolveEquipmentLocation,
  resolvePmPlanLocation,
  roomMatchesLocation,
} from '../lib/filterUtils';
import {
  AC_SERVICE_GROUP_SHORT_LABELS,
  extractBuildingAndFloor,
  formatCurrencyTHB,
  formatThaiDate,
  getNextPmDueDate,
  PM_FREQUENCY_LABELS,
  todayIsoDate,
} from '../lib/validation';
import type {
  AcServiceGroup,
  CmTicket,
  ControlledRoom,
  DailyInspection,
  EngineeringAlarm,
  HospitalBuilding,
  HvacEquipment,
  MaintenanceVendor,
  PmFrequency,
  PmPlan,
  PmStatus,
} from '../types/hvac';
import { EquipmentHistoryModal } from './EquipmentHistoryModal';
import { ViewModeSwitcher, useViewMode } from './ViewModeSwitcher';

interface PmScheduleViewProps {
  buildings: HospitalBuilding[];
  rooms: ControlledRoom[];
  equipment: HvacEquipment[];
  vendors: MaintenanceVendor[];
  pmPlans: PmPlan[];
  cmTickets?: CmTicket[];
  inspections?: DailyInspection[];
  alarms?: EngineeringAlarm[];
  defaultStaffName: string;
  isAdmin?: boolean;
  importingPm2570: boolean;
  onImportAirbornPm2570: () => Promise<ImportAirbornResult | null>;
  onCreatePmPlan: (input: PmFormInput) => Promise<void>;
  onUpdatePmExecution: (
    plan: PmPlan,
    nextStatus: PmStatus,
    resultNotes: string,
    completedBy: string,
    scheduleNextCycle: boolean,
    vendorId?: string,
    serviceCost?: number
  ) => Promise<void>;
  onDeletePmPlan?: (pmId: string) => Promise<void>;
}

export function PmScheduleView({
  buildings,
  rooms,
  equipment,
  vendors,
  pmPlans,
  cmTickets = [],
  inspections = [],
  alarms = [],
  defaultStaffName,
  isAdmin = false,
  importingPm2570,
  onImportAirbornPm2570,
  onCreatePmPlan,
  onUpdatePmExecution,
  onDeletePmPlan,
}: PmScheduleViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'overdue' | 'completed'>(
    'all'
  );
  const [serviceGroupFilter, setServiceGroupFilter] = useState<'all' | AcServiceGroup>('all');
  const [freqFilter, setFreqFilter] = useState<'all' | PmFrequency>('all');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [roomFilter, setRoomFilter] = useState('all');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [execPlan, setExecPlan] = useState<PmPlan | null>(null);
  const [saving, setSaving] = useState(false);
  const [docsExpanded, setDocsExpanded] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<AirbornPmContractDoc | null>(null);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [viewMode, setViewMode] = useViewMode('pm_schedule', 'table');
  const [historyEq, setHistoryEq] = useState<HvacEquipment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PmPlan | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const canDeletePm = Boolean(isAdmin && onDeletePmPlan);

  const today = todayIsoDate();

  const airbornImportStatus = useMemo(() => {
    const pmIdSet = new Set(pmPlans.map((p) => p.id));
    const importedPlansCount = AIRBORN_PM_PLAN_IDS.filter((id) => pmIdSet.has(id)).length;
    const hasVendor = vendors.some((v) => v.id === AIRBORN_VENDOR_ID);
    const isComplete = hasVendor && importedPlansCount === AIRBORN_PM_PLAN_IDS.length;
    return { importedPlansCount, totalPlans: AIRBORN_PM_PLAN_IDS.length, hasVendor, isComplete };
  }, [pmPlans, vendors]);

  const handleImportAirborn = async () => {
    setImportNotice(null);
    const res = await onImportAirbornPm2570();
    if (res) {
      setImportNotice(
        `นำเข้าข้อมูลสำเร็จ: ผู้รับเหมา +${res.addedVendors}, อาคาร +${res.addedBuildings}, ห้องควบคุม +${res.addedRooms}, ชุดเครื่องปรับอากาศ +${res.addedEquipment}, แผน PM +${res.addedPmPlans} รอบ`
      );
    }
  };

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms, equipment),
    [buildings, rooms, equipment]
  );

  const floorOptions = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, buildingFilter),
    [locationOptions, buildingFilter]
  );

  const roomMap = useMemo(() => {
    const m = new Map<string, ControlledRoom>();
    for (const r of rooms) m.set(r.id, r);
    return m;
  }, [rooms]);

  const equipmentMap = useMemo(() => {
    const m = new Map<string, HvacEquipment>();
    for (const eq of equipment) m.set(eq.id, eq);
    return m;
  }, [equipment]);

  const [newForm, setNewForm] = useState<PmFormInput>({
    serviceGroup: 'specialized',
    roomId: rooms[0]?.id || '',
    buildingId: buildings[0]?.id || '',
    buildingName: buildings[0]?.name || '',
    floor: '',
    departmentName: '',
    equipmentId: '',
    title: '',
    frequency: 'monthly',
    checklistSummary:
      'ล้างทำความสะอาด Pre-filter, ตรวจแรงดันตกคร่อม Medium/HEPA, ตรวจสายพานมอเตอร์และถาดน้ำทิ้ง',
    dueDate: today,
    assignedTo: defaultStaffName,
    vendorId: '',
    vendorName: '',
    serviceCost: 0,
  });

  const [execStatus, setExecStatus] = useState<PmStatus>('completed');
  const [execNotes, setExecNotes] = useState('');
  const [execPerformer, setExecPerformer] = useState(defaultStaffName);
  const [execVendorId, setExecVendorId] = useState('');
  const [execServiceCost, setExecServiceCost] = useState<number>(0);
  const [autoScheduleNext, setAutoScheduleNext] = useState(true);

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pmPlans.filter((plan) => {
      const planGroup = getPmServiceGroup(plan, equipmentMap);
      if (serviceGroupFilter !== 'all' && planGroup !== serviceGroupFilter) return false;
      if (!pmPlanMatchesLocation(plan, roomMap, buildingFilter, floorFilter, equipmentMap)) {
        return false;
      }
      if (roomFilter !== 'all' && plan.roomId !== roomFilter) return false;
      if (freqFilter !== 'all' && plan.frequency !== freqFilter) return false;
      if (vendorFilter === '__inhouse__' && (plan.vendorId || plan.vendorName)) return false;
      if (vendorFilter !== 'all' && vendorFilter !== '__inhouse__' && plan.vendorId !== vendorFilter) {
        return false;
      }
      const isPending = plan.status === 'scheduled' || plan.status === 'in_progress';
      if (statusFilter === 'pending' && !isPending) return false;
      if (statusFilter === 'overdue' && !(isPending && plan.dueDate < today)) return false;
      if (statusFilter === 'completed' && plan.status !== 'completed') return false;
      if (q) {
        const loc = resolvePmPlanLocation(plan, roomMap, equipmentMap);
        return (
          plan.title.toLowerCase().includes(q) ||
          plan.roomName.toLowerCase().includes(q) ||
          (plan.departmentName || '').toLowerCase().includes(q) ||
          loc.buildingName.toLowerCase().includes(q) ||
          loc.floorLabel.toLowerCase().includes(q) ||
          plan.assignedTo.toLowerCase().includes(q) ||
          plan.equipmentName.toLowerCase().includes(q) ||
          (plan.vendorName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    pmPlans,
    serviceGroupFilter,
    roomMap,
    equipmentMap,
    buildingFilter,
    floorFilter,
    roomFilter,
    vendorFilter,
    statusFilter,
    freqFilter,
    search,
    today,
  ]);

  const filteredTotalCost = useMemo(
    () => filteredPlans.reduce((sum, p) => sum + (p.serviceCost || 0), 0),
    [filteredPlans]
  );

  const hasFilters =
    statusFilter !== 'all' ||
    serviceGroupFilter !== 'all' ||
    freqFilter !== 'all' ||
    buildingFilter !== 'all' ||
    floorFilter !== 'all' ||
    roomFilter !== 'all' ||
    vendorFilter !== 'all' ||
    search !== '';

  const roomEquipment = useMemo(
    () => equipment.filter((e) => e.roomId === newForm.roomId),
    [equipment, newForm.roomId]
  );

  const generalEquipmentOptions = useMemo(() => {
    return equipment.filter((e) => {
      if (getEquipmentServiceGroup(e) !== 'general') return false;
      if (newForm.buildingName) {
        const loc = resolveEquipmentLocation(e, roomMap);
        if (loc.buildingName !== newForm.buildingName) return false;
      }
      return true;
    });
  }, [equipment, roomMap, newForm.buildingName]);

  const openCreateModal = () => {
    const defaultGroup: AcServiceGroup =
      serviceGroupFilter === 'general' || (rooms.length === 0 && buildings.length > 0)
        ? 'general'
        : 'specialized';
    const firstRoomId = rooms[0]?.id || '';
    const firstBld = buildings[0];
    setNewForm({
      serviceGroup: defaultGroup,
      roomId: defaultGroup === 'specialized' ? firstRoomId : '',
      buildingId: defaultGroup === 'general' ? firstBld?.id || '' : '',
      buildingName: defaultGroup === 'general' ? firstBld?.name || '' : '',
      floor: defaultGroup === 'general' ? firstBld?.floors[0] || '' : '',
      departmentName: '',
      equipmentId: '',
      title: '',
      frequency: defaultGroup === 'general' ? 'semi_annual' : 'monthly',
      checklistSummary:
        defaultGroup === 'general'
          ? 'ล้างคอยล์เย็นและแผ่นกรองอากาศ, เป่าล้างท่อน้ำทิ้ง, ตรวจกระแสคอมเพรสเซอร์และแรงดันน้ำยา, ตรวจความเย็นหน้าเครื่อง'
          : 'ล้างทำความสะอาด Pre-filter, ตรวจแรงดันตกคร่อม Medium/HEPA, ตรวจสายพานมอเตอร์และถาดน้ำทิ้ง',
      dueDate: today,
      assignedTo: defaultStaffName,
      vendorId: '',
      vendorName: '',
      serviceCost: 0,
    });
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onCreatePmPlan(newForm);
      setCreateOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openExecModal = (plan: PmPlan, initialStatus: PmStatus) => {
    setExecPlan(plan);
    setExecStatus(initialStatus);
    setExecNotes(plan.resultNotes || '');
    setExecPerformer(plan.completedBy || defaultStaffName);
    setExecVendorId(plan.vendorId || '');
    setExecServiceCost(plan.serviceCost || 0);
    setAutoScheduleNext(true);
  };

  const handleExecSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!execPlan) return;
    setSaving(true);
    try {
      await onUpdatePmExecution(
        execPlan,
        execStatus,
        execNotes,
        execPerformer,
        execStatus === 'completed' && autoScheduleNext,
        execVendorId,
        execServiceCost
      );
      setExecPlan(null);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !onDeletePmPlan) return;
    setSaving(true);
    setDeleteError(null);
    try {
      await onDeletePmPlan(deleteTarget.id);
      setActionNotice(`ลบแผน PM "${deleteTarget.title}" เรียบร้อยแล้ว`);
      setDeleteTarget(null);
      window.setTimeout(() => setActionNotice(null), 4000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถลบแผน PM ได้ กรุณาลองใหม่อีกครั้ง';
      setDeleteError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {actionNotice && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-800">
          <span className="font-medium inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {actionNotice}
          </span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
            aria-label="ปิดข้อความแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            แผนบำรุงรักษาเชิงป้องกัน (Preventive Maintenance · PM)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            วางแผนตรวจเช็กรายวัน รายสัปดาห์ รายเดือน รายไตรมาส และแยกตามเครื่องปรับอากาศ พร้อมกำหนดรอบถัดไปอัตโนมัติ
          </p>
        </div>

        <button
          type="button"
          disabled={rooms.length === 0 && buildings.length === 0}
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>สร้างแผน PM ใหม่</span>
        </button>
      </div>

      {/* FY 2570 Quotation, PM Schedule & TOR Document Library (7 PDFs) */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 bg-slate-50/70 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <FileText className="w-4 h-4 text-teal-700 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900">
                เอกสารใบเสนอราคา แผนงาน PM และขอบเขตงาน (TOR) ปีงบประมาณ 2570 · 7 ฉบับ
              </h3>
              {airbornImportStatus.isComplete ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  นำเข้าฐานข้อมูลครบแล้ว ({airbornImportStatus.importedPlansCount}/
                  {airbornImportStatus.totalPlans} รอบ)
                </span>
              ) : (
                <span className="text-xs font-medium text-amber-700">
                  นำเข้าแล้ว {airbornImportStatus.importedPlansCount}/{airbornImportStatus.totalPlans} รอบ
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              {AIRBORN_VENDOR_NAME} (เลขที่ ABE-S-QT2610241–247) · 12 ห้อง/โซน · 4 งวด/ปี · ยอดรวม{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCurrencyTHB(AIRBORN_TOTAL_PER_ROUND)}
              </span>
              /งวด ({formatCurrencyTHB(AIRBORN_TOTAL_ANNUAL)}/ปี รวม VAT 7% · งบ TOR รวม{' '}
              {formatCurrencyTHB(AIRBORN_TOTAL_TOR_BUDGET)})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!airbornImportStatus.isComplete && (
              <button
                type="button"
                disabled={importingPm2570}
                onClick={handleImportAirborn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {importingPm2570
                    ? 'กำลังนำเข้าข้อมูลทั้ง 7 ฉบับ...'
                    : 'นำเข้าข้อมูลทั้ง 7 ฉบับลงฐานข้อมูล'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDocsExpanded((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <span>{docsExpanded ? 'ซ่อนรายการเอกสาร' : 'แสดงเอกสารทั้ง 7 ฉบับ'}</span>
              {docsExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          </div>
        </div>

        {importNotice && (
          <div className="px-4 sm:px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-3 text-xs text-emerald-800">
            <span className="font-medium">{importNotice}</span>
            <button
              type="button"
              onClick={() => setImportNotice(null)}
              className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
              aria-label="ปิดข้อความแจ้งเตือน"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {docsExpanded && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-white text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4 whitespace-nowrap">เลขที่ใบเสนอราคา</th>
                  <th className="py-2.5 px-4">พื้นที่ / ห้องควบคุม</th>
                  <th className="py-2.5 px-4">อาคาร · ชั้น</th>
                  <th className="py-2.5 px-4">ระบบ AHU / CDU / EXF</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">ราคา/งวด (รวม VAT)</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">งบ TOR (4 งวด)</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">แผน 4 รอบ/ปี</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">เอกสาร PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {AIRBORN_PM_2570_DOCS.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-semibold text-teal-800 whitespace-nowrap">
                      <p>{item.quotationNo}</p>
                      <p className="text-[11px] font-normal text-slate-400 mt-0.5">
                        {formatThaiDate(item.quotationDate)}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{item.shortTitle}</p>
                      <p className="text-slate-500 mt-0.5">หน่วยงาน: {item.department}</p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-700">
                      <p>{item.buildingName}</p>
                      <p className="text-slate-400 mt-0.5">{item.floor}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs">
                      <p>{item.equipmentSpec}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <p className="font-semibold text-slate-900">
                        {formatCurrencyTHB(item.totalPerRound)}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        ก่อน VAT {formatCurrencyTHB(item.pricePreVat)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCurrencyTHB(item.torBudget)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {item.scheduleWeekNote}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>ดู PDF</span>
                        </button>
                        <a
                          href={item.pdfUrl}
                          download={item.fileName}
                          className="inline-flex items-center justify-center p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-100"
                          title={`ดาวน์โหลด ${item.fileName}`}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Detailed Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto self-start">
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'pending', label: 'รอดำเนินการ' },
                { id: 'overdue', label: 'เกินกำหนด' },
                { id: 'completed', label: 'เสร็จสิ้น' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              แสดง {filteredPlans.length} รายการ · ค่าล้าง/PM รวม{' '}
              <strong className="text-slate-900">{formatCurrencyTHB(filteredTotalCost)}</strong>
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setServiceGroupFilter('all');
                  setFreqFilter('all');
                  setBuildingFilter('all');
                  setFloorFilter('all');
                  setRoomFilter('all');
                  setVendorFilter('all');
                  setSearch('');
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline self-start sm:self-auto cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>ล้างตัวกรอง</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหางาน PM / หอผู้ป่วย / บริษัท..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={serviceGroupFilter}
            onChange={(e) => setServiceGroupFilter(e.target.value as 'all' | AcServiceGroup)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">ทุกหมวดแอร์ (1 + 2)</option>
            <option value="specialized">หมวด 1: แอร์เฉพาะทาง (OR/แรงดัน)</option>
            <option value="general">หมวด 2: แอร์ทั่วไป (หอผู้ป่วย/สำนักงาน)</option>
          </select>
          <select
            value={buildingFilter}
            onChange={(e) => {
              setBuildingFilter(e.target.value);
              setFloorFilter('all');
            }}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">ทุกอาคาร</option>
            {locationOptions.map((opt) => (
              <option key={opt.name} value={opt.name}>
                {opt.name}
              </option>
            ))}
          </select>
          <select
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">ทุกชั้น</option>
            {floorOptions.map((fl) => (
              <option key={fl} value={fl}>
                {fl}
              </option>
            ))}
          </select>
          <select
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">ทุกห้องควบคุม</option>
            {rooms
              .filter((r) => roomMatchesLocation(r, buildingFilter, floorFilter))
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
          </select>
          <select
            value={freqFilter}
            onChange={(e) => setFreqFilter(e.target.value as 'all' | PmFrequency)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">ทุกรอบความถี่ PM</option>
            {Object.entries(PM_FREQUENCY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          >
            <option value="all">ทุกบริษัทผู้ดูแล</option>
            <option value="__inhouse__">ทีมช่างโรงพยาบาล (ดำเนินการเอง)</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* PM Table / Card / Detailed */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/40">
          <span className="text-xs font-medium text-slate-600 font-mono tabular-nums">
            แสดงแผนบำรุงรักษา {filteredPlans.length} รายการ
          </span>
          <ViewModeSwitcher value={viewMode} onChange={setViewMode} />
        </div>

        {viewMode === 'table' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">กำหนดการ</th>
                <th className="py-3 px-4">รายการ PM / รายละเอียดตรวจเช็ก</th>
                <th className="py-3 px-4">ห้อง / เครื่องปรับอากาศ</th>
                <th className="py-3 px-4">รอบ PM</th>
                <th className="py-3 px-4">ผู้รับผิดชอบ</th>
                <th className="py-3 px-4">บริษัทผู้ดูแล / ค่าล้าง</th>
                <th className="py-3 px-4">สถานะ</th>
                <th className="py-3 px-4 text-right">ดำเนินการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredPlans.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    ไม่พบรายการแผนบำรุงรักษาตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filteredPlans.map((plan) => {
                  const isPending = plan.status === 'scheduled' || plan.status === 'in_progress';
                  const isOverdue = isPending && plan.dueDate < today;
                  const planLoc = resolvePmPlanLocation(plan, roomMap, equipmentMap);
                  const planGroup = getPmServiceGroup(plan, equipmentMap);
                  const linkedEq =
                    (plan.equipmentId ? equipmentMap.get(plan.equipmentId) : undefined) ||
                    (plan.roomId ? equipment.find((e) => e.roomId === plan.roomId) : undefined);

                  return (
                    <tr key={plan.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 text-xs font-mono tabular-nums whitespace-nowrap">
                        <p className={isOverdue ? 'text-red-700 font-semibold' : 'text-slate-900'}>
                          {formatThaiDate(plan.dueDate)}
                        </p>
                        {isOverdue && <p className="text-red-600 font-sans mt-0.5">เกินกำหนด</p>}
                        {plan.completedDate && (
                          <p className="text-emerald-700 font-sans mt-0.5">
                            เสร็จ {formatThaiDate(plan.completedDate)}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`text-[11px] font-medium ${
                              planGroup === 'general' ? 'text-blue-700' : 'text-teal-700'
                            }`}
                          >
                            {AC_SERVICE_GROUP_SHORT_LABELS[planGroup]}
                          </span>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <p className="font-medium text-slate-900">{plan.title}</p>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                          {plan.checklistSummary}
                        </p>
                        {plan.resultNotes && (
                          <p className="text-xs text-teal-800 mt-1">
                            ผลดำเนินการ: {plan.resultNotes}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="text-slate-900 font-medium">
                          {plan.roomName || plan.departmentName || planLoc.buildingName}
                        </p>
                        {planLoc.buildingName && planLoc.buildingName !== 'ไม่ระบุอาคาร' && (
                          <p className="text-slate-400 mt-0.5">
                            {planLoc.buildingName}
                            {planLoc.floorLabel && planLoc.floorLabel !== 'ไม่ระบุชั้น'
                              ? ` · ${planLoc.floorLabel}`
                              : ''}
                          </p>
                        )}
                        <p className="text-slate-500 mt-0.5">
                          {plan.equipmentName || (planGroup === 'general' ? 'ล้างแอร์ประจำรอบ' : 'ทั้งระบบห้อง')}
                        </p>
                        {linkedEq && (
                          <button
                            type="button"
                            onClick={() => setHistoryEq(linkedEq)}
                            className="inline-flex items-center gap-1 mt-1 text-[11px] font-medium text-teal-700 hover:text-teal-900 hover:underline cursor-pointer"
                          >
                            <History className="w-3 h-3" />
                            <span>ดูประวัติเครื่อง</span>
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {PM_FREQUENCY_LABELS[plan.frequency]}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700">
                        <p>{plan.assignedTo}</p>
                        {plan.completedBy && (
                          <p className="text-slate-500 mt-0.5">ผู้ทำ: {plan.completedBy}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <p className="text-slate-800 font-medium">
                          {plan.vendorName || 'ทีมช่างโรงพยาบาล'}
                        </p>
                        <p className="font-mono tabular-nums text-teal-800 mt-0.5">
                          {formatCurrencyTHB(plan.serviceCost || 0)}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        {plan.status === 'completed' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            เสร็จสิ้น
                          </span>
                        ) : plan.status === 'in_progress' ? (
                          <span className="text-blue-700 font-medium">กำลังดำเนินการ</span>
                        ) : plan.status === 'cancelled' ? (
                          <span className="text-slate-400">ยกเลิก</span>
                        ) : (
                          <span className="text-amber-700 font-medium">รอดำเนินการ</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isPending ? (
                            <>
                              {plan.status === 'scheduled' && (
                                <button
                                  type="button"
                                  onClick={() => openExecModal(plan, 'in_progress')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50 cursor-pointer"
                                >
                                  <Play className="w-3 h-3" />
                                  <span>เริ่มงาน</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openExecModal(plan, 'completed')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 cursor-pointer"
                              >
                                <CalendarClock className="w-3 h-3" />
                                <span>บันทึกปิด PM</span>
                              </button>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">ปิดรอบแล้ว</span>
                          )}
                          {canDeletePm && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(plan);
                              }}
                              title="ลบแผน PM (Admin)"
                              aria-label={`ลบแผน PM ${plan.title}`}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        )}

        {viewMode === 'card' && (
          <div className="p-4">
            {filteredPlans.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                ไม่พบรายการแผนบำรุงรักษาตามเงื่อนไขที่เลือก
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredPlans.map((plan) => {
                  const isPending = plan.status === 'scheduled' || plan.status === 'in_progress';
                  const isOverdue = isPending && plan.dueDate < today;
                  const planLoc = resolvePmPlanLocation(plan, roomMap, equipmentMap);
                  const planGroup = getPmServiceGroup(plan, equipmentMap);
                  const linkedEq =
                    (plan.equipmentId ? equipmentMap.get(plan.equipmentId) : undefined) ||
                    (plan.roomId ? equipment.find((e) => e.roomId === plan.roomId) : undefined);

                  return (
                    <div
                      key={plan.id}
                      className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <span
                            className={`font-mono tabular-nums font-semibold ${
                              isOverdue ? 'text-red-700' : 'text-slate-700'
                            }`}
                          >
                            {formatThaiDate(plan.dueDate)}
                            {isOverdue ? ' · เกินกำหนด' : ''}
                          </span>
                          <span
                            className={`font-medium shrink-0 ${
                              plan.status === 'completed'
                                ? 'text-emerald-700'
                                : plan.status === 'in_progress'
                                  ? 'text-blue-700'
                                  : plan.status === 'cancelled'
                                    ? 'text-slate-400'
                                    : 'text-amber-700'
                            }`}
                          >
                            {plan.status === 'completed'
                              ? 'เสร็จสิ้น'
                              : plan.status === 'in_progress'
                                ? 'กำลังดำเนินการ'
                                : plan.status === 'cancelled'
                                  ? 'ยกเลิก'
                                  : 'รอดำเนินการ'}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 mt-1.5 line-clamp-2">
                          {plan.title}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          <span className={planGroup === 'general' ? 'text-blue-700 font-medium' : 'text-teal-700 font-medium'}>
                            {AC_SERVICE_GROUP_SHORT_LABELS[planGroup]}
                          </span>{' '}
                          · {plan.roomName || plan.departmentName || planLoc.buildingName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                          {planLoc.buildingName}
                          {planLoc.floorLabel && planLoc.floorLabel !== 'ไม่ระบุชั้น'
                            ? ` · ${planLoc.floorLabel}`
                            : ''}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-100 text-xs">
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-400">ผู้ดูแล · รอบ</p>
                          <p className="text-slate-800 truncate">
                            {plan.vendorName || 'ทีมช่างโรงพยาบาล'} · {PM_FREQUENCY_LABELS[plan.frequency]}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] text-slate-400">ค่าบริการ</p>
                          <p className="font-mono tabular-nums font-semibold text-teal-800">
                            {formatCurrencyTHB(plan.serviceCost || 0)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <span className="text-[11px] text-slate-500 truncate">
                          ผู้รับผิดชอบ: {plan.assignedTo}
                        </span>
                        <div className="inline-flex items-center gap-1.5 shrink-0">
                          {linkedEq && (
                            <button
                              type="button"
                              onClick={() => setHistoryEq(linkedEq)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                            >
                              <History className="w-3 h-3 text-teal-700" />
                              <span>ประวัติ</span>
                            </button>
                          )}
                          {isPending ? (
                            <>
                              {plan.status === 'scheduled' && (
                                <button
                                  type="button"
                                  onClick={() => openExecModal(plan, 'in_progress')}
                                  className="px-2 py-1 text-[11px] font-medium text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap cursor-pointer"
                                >
                                  เริ่มงาน
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openExecModal(plan, 'completed')}
                                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                              >
                                ปิด PM
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-400">ปิดรอบแล้ว</span>
                          )}
                          {canDeletePm && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget(plan);
                              }}
                              title="ลบแผน PM (Admin)"
                              aria-label={`ลบแผน PM ${plan.title}`}
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {viewMode === 'detail' && (
          <div className="divide-y divide-slate-200">
            {filteredPlans.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                ไม่พบรายการแผนบำรุงรักษาตามเงื่อนไขที่เลือก
              </p>
            ) : (
              filteredPlans.map((plan) => {
                const isPending = plan.status === 'scheduled' || plan.status === 'in_progress';
                const isOverdue = isPending && plan.dueDate < today;
                const planLoc = resolvePmPlanLocation(plan, roomMap, equipmentMap);
                const planGroup = getPmServiceGroup(plan, equipmentMap);
                const linkedEq =
                  (plan.equipmentId ? equipmentMap.get(plan.equipmentId) : undefined) ||
                  (plan.roomId ? equipment.find((e) => e.roomId === plan.roomId) : undefined);

                return (
                  <div key={plan.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/60">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-xs font-medium ${
                              planGroup === 'general' ? 'text-blue-700' : 'text-teal-700'
                            }`}
                          >
                            {AC_SERVICE_GROUP_SHORT_LABELS[planGroup]}
                          </span>
                          <span className="text-slate-300">·</span>
                          <h4 className="text-sm font-semibold text-slate-900">{plan.title}</h4>
                          <span
                            className={`text-xs font-medium ${
                              plan.status === 'completed'
                                ? 'text-emerald-700'
                                : plan.status === 'in_progress'
                                  ? 'text-blue-700'
                                  : isOverdue
                                    ? 'text-red-700'
                                    : 'text-amber-700'
                            }`}
                          >
                            ({plan.status === 'completed'
                              ? 'เสร็จสิ้น'
                              : plan.status === 'in_progress'
                                ? 'กำลังดำเนินการ'
                                : isOverdue
                                  ? 'เกินกำหนด'
                                  : 'รอดำเนินการ'})
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {plan.roomName || plan.departmentName || planLoc.buildingName} · {planLoc.buildingName}
                          {planLoc.floorLabel && planLoc.floorLabel !== 'ไม่ระบุชั้น'
                            ? ` · ${planLoc.floorLabel}`
                            : ''}
                          {plan.equipmentName ? ` · ${plan.equipmentName}` : ''}
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-2 flex-wrap shrink-0">
                        {linkedEq && (
                          <button
                            type="button"
                            onClick={() => setHistoryEq(linkedEq)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5 text-teal-700" />
                            <span>ประวัติเครื่อง</span>
                          </button>
                        )}
                        {isPending && (
                          <>
                            {plan.status === 'scheduled' && (
                              <button
                                type="button"
                                onClick={() => openExecModal(plan, 'in_progress')}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-700 border border-blue-200 rounded-md hover:bg-blue-50 whitespace-nowrap cursor-pointer"
                              >
                                <Play className="w-3 h-3" />
                                <span>เริ่มงาน</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openExecModal(plan, 'completed')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                            >
                              <CalendarClock className="w-3 h-3" />
                              <span>บันทึกปิด PM</span>
                            </button>
                          </>
                        )}
                        {canDeletePm && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(plan);
                            }}
                            title="ลบแผน PM (Admin)"
                            aria-label={`ลบแผน PM ${plan.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 rounded-md hover:bg-rose-50 whitespace-nowrap cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ลบแผน</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/70 border border-slate-200/80 rounded-lg p-3 text-xs">
                      <div>
                        <p className="text-slate-500">กำหนดการ · รอบความถี่</p>
                        <p className={`font-mono tabular-nums font-semibold mt-0.5 ${isOverdue ? 'text-red-700' : 'text-slate-900'}`}>
                          {formatThaiDate(plan.dueDate)} · {PM_FREQUENCY_LABELS[plan.frequency]}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">บริษัทผู้ดูแล / ค่าบริการ</p>
                        <p className="text-slate-900 font-medium mt-0.5">
                          {plan.vendorName || 'ทีมช่างโรงพยาบาล'} ·{' '}
                          <span className="font-mono tabular-nums text-teal-800">
                            {formatCurrencyTHB(plan.serviceCost || 0)}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">ผู้รับผิดชอบ</p>
                        <p className="text-slate-900 font-medium mt-0.5">{plan.assignedTo}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">วันที่ปิดงาน / ผู้ดำเนินการ</p>
                        <p className="text-slate-800 font-mono tabular-nums mt-0.5">
                          {plan.completedDate ? formatThaiDate(plan.completedDate) : '-'}
                          {plan.completedBy ? ` · ${plan.completedBy}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="text-xs space-y-1">
                      <p className="text-slate-700">
                        <span className="font-medium text-slate-900">รายการตรวจเช็ก:</span>{' '}
                        {plan.checklistSummary}
                      </p>
                      {plan.resultNotes && (
                        <p className="text-teal-800">
                          <span className="font-medium">ผลดำเนินการ:</span> {plan.resultNotes}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* Create PM Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">สร้างแผนบำรุงรักษาเชิงป้องกัน (PM)</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    หมวดเครื่องปรับอากาศ
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={rooms.length === 0}
                      onClick={() =>
                        setNewForm({
                          ...newForm,
                          serviceGroup: 'specialized',
                          roomId: rooms[0]?.id || '',
                          buildingId: '',
                          buildingName: '',
                          floor: '',
                          departmentName: '',
                          equipmentId: '',
                        })
                      }
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-40 ${
                        (newForm.serviceGroup || 'specialized') === 'specialized'
                          ? 'bg-teal-50 border-teal-600 text-teal-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      หมวด 1 · แอร์เฉพาะทาง (OR / ห้องแรงดัน)
                    </button>
                    <button
                      type="button"
                      disabled={buildings.length === 0}
                      onClick={() => {
                        const firstBld = buildings[0];
                        setNewForm({
                          ...newForm,
                          serviceGroup: 'general',
                          roomId: '',
                          buildingId: firstBld?.id || '',
                          buildingName: firstBld?.name || '',
                          floor: firstBld?.floors[0] || '',
                          departmentName: '',
                          equipmentId: '',
                          frequency: 'semi_annual',
                        });
                      }}
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-40 ${
                        newForm.serviceGroup === 'general'
                          ? 'bg-teal-50 border-teal-600 text-teal-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      หมวด 2 · แอร์ทั่วไป (หอผู้ป่วย / สำนักงาน)
                    </button>
                  </div>
                </div>

                {(newForm.serviceGroup || 'specialized') === 'specialized' ? (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">ห้องควบคุม</label>
                      <select
                        required
                        value={newForm.roomId}
                        onChange={(e) =>
                          setNewForm({ ...newForm, roomId: e.target.value, equipmentId: '' })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      >
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.code} — {r.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        เครื่องปรับอากาศ / อุปกรณ์ (ถ้ามี)
                      </label>
                      <select
                        value={newForm.equipmentId}
                        onChange={(e) => {
                          const nextEqId = e.target.value;
                          const eq = roomEquipment.find((item) => item.id === nextEqId);
                          setNewForm({
                            ...newForm,
                            equipmentId: nextEqId,
                            vendorId: eq?.vendorId || newForm.vendorId,
                            vendorName: eq?.vendorName || newForm.vendorName,
                            serviceCost:
                              eq && typeof eq.cleaningCostPerCycle === 'number'
                                ? eq.cleaningCostPerCycle
                                : newForm.serviceCost,
                          });
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      >
                        <option value="">ทั้งระบบห้อง</option>
                        {roomEquipment.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            {eq.assetCode} — {eq.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        อาคารที่ตั้งเครื่องปรับอากาศ *
                      </label>
                      <select
                        required
                        value={newForm.buildingName || ''}
                        onChange={(e) => {
                          const bld = buildings.find((b) => b.name === e.target.value);
                          setNewForm({
                            ...newForm,
                            buildingId: bld?.id || '',
                            buildingName: e.target.value,
                            floor: bld?.floors[0] || '',
                            equipmentId: '',
                          });
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- เลือกอาคาร --</option>
                        {buildings.map((b) => (
                          <option key={b.id} value={b.name}>
                            {b.code} — {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        เครื่องปรับอากาศหมวดทั่วไป ({generalEquipmentOptions.length} เครื่อง)
                      </label>
                      <select
                        value={newForm.equipmentId}
                        onChange={(e) => {
                          const nextEqId = e.target.value;
                          const eq = generalEquipmentOptions.find((item) => item.id === nextEqId);
                          const eqLoc = eq ? resolveEquipmentLocation(eq, roomMap) : null;
                          setNewForm({
                            ...newForm,
                            equipmentId: nextEqId,
                            floor:
                              eqLoc && eqLoc.floorLabel !== 'ไม่ระบุชั้น'
                                ? eqLoc.floorLabel
                                : newForm.floor,
                            departmentName: eq?.departmentName || newForm.departmentName,
                            frequency: eq?.pmCycle || newForm.frequency,
                            vendorId: eq?.vendorId || newForm.vendorId,
                            vendorName: eq?.vendorName || newForm.vendorName,
                            serviceCost:
                              eq && typeof eq.cleaningCostPerCycle === 'number'
                                ? eq.cleaningCostPerCycle
                                : newForm.serviceCost,
                          });
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">ไม่ระบุรายตัว / ล้างทั้งพื้นที่หรือทั้งหอผู้ป่วย</option>
                        {generalEquipmentOptions.map((eq) => (
                          <option key={eq.id} value={eq.id}>
                            {eq.assetCode} — {eq.name}
                            {eq.departmentName ? ` (${eq.departmentName})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        หอผู้ป่วย / สำนักงาน / หน่วยงาน
                      </label>
                      <input
                        maxLength={120}
                        value={newForm.departmentName || ''}
                        onChange={(e) =>
                          setNewForm({ ...newForm, departmentName: e.target.value })
                        }
                        placeholder="เช่น หอผู้ป่วยอายุรกรรมชาย 1, สำนักงานกลุ่มงานบริหาร"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </>
                )}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    หัวข้อแผนบำรุงรักษา
                  </label>
                  <input
                    required
                    maxLength={150}
                    value={newForm.title}
                    onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
                    placeholder="เช่น ล้าง Pre-filter และตรวจแรงดันตก HEPA ประจำเดือน"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">รอบความถี่ PM</label>
                  <select
                    value={newForm.frequency}
                    onChange={(e) =>
                      setNewForm({ ...newForm, frequency: e.target.value as PmFrequency })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {Object.entries(PM_FREQUENCY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">วันครบกำหนด</label>
                  <input
                    type="date"
                    required
                    value={newForm.dueDate}
                    onChange={(e) => setNewForm({ ...newForm, dueDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    บริษัทผู้ดูแล / ผู้รับเหมาล้างแอร์
                  </label>
                  <select
                    value={newForm.vendorId}
                    onChange={(e) => {
                      const nextVendor = vendors.find((v) => v.id === e.target.value);
                      setNewForm({
                        ...newForm,
                        vendorId: e.target.value,
                        vendorName: nextVendor ? nextVendor.name : '',
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">ทีมช่างโรงพยาบาล (ดำเนินการเอง)</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} — {v.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ค่าล้าง / บำรุงรักษา (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    step={50}
                    value={newForm.serviceCost}
                    onChange={(e) =>
                      setNewForm({
                        ...newForm,
                        serviceCost: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ผู้รับผิดชอบ / ทีมช่าง
                  </label>
                  <input
                    required
                    maxLength={100}
                    value={newForm.assignedTo}
                    onChange={(e) => setNewForm({ ...newForm, assignedTo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รายการตรวจเช็ก (Checklist)
                  </label>
                  <textarea
                    required
                    rows={3}
                    maxLength={600}
                    value={newForm.checklistSummary}
                    onChange={(e) =>
                      setNewForm({ ...newForm, checklistSummary: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              </div>
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกแผน PM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Execute / Complete PM Modal */}
      {execPlan && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">บันทึกผลการบำรุงรักษา PM</h3>
              <button
                type="button"
                onClick={() => setExecPlan(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleExecSubmit} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
              <div className="text-xs text-slate-600 space-y-1">
                <p className="text-sm font-semibold text-slate-900">{execPlan.title}</p>
                <p>
                  {execPlan.roomName ||
                    execPlan.departmentName ||
                    execPlan.buildingName ||
                    'แอร์ทั่วไป'}{' '}
                  · รอบ{PM_FREQUENCY_LABELS[execPlan.frequency]}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">สถานะการดำเนินงาน</label>
                <select
                  value={execStatus}
                  onChange={(e) => setExecStatus(e.target.value as PmStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="in_progress">อยู่ระหว่างดำเนินการ</option>
                  <option value="completed">ดำเนินการเสร็จสิ้น</option>
                  <option value="cancelled">ยกเลิกรายการ</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ชื่อผู้ดำเนินการบำรุงรักษา
                </label>
                <input
                  required
                  maxLength={100}
                  value={execPerformer}
                  onChange={(e) => setExecPerformer(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    บริษัทผู้ดูแลที่เข้าดำเนินการ
                  </label>
                  <select
                    value={execVendorId}
                    onChange={(e) => setExecVendorId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">ทีมช่างโรงพยาบาล (ดำเนินการเอง)</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ค่าล้างบำรุงรักษาจริง (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    step={50}
                    value={execServiceCost}
                    onChange={(e) =>
                      setExecServiceCost(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  สรุปผลการตรวจเช็ก / ค่าที่วัดหลังบำรุงรักษา
                </label>
                <textarea
                  required
                  rows={3}
                  maxLength={600}
                  value={execNotes}
                  onChange={(e) => setExecNotes(e.target.value)}
                  placeholder="ระบุผลการทำความสะอาด ค่าความดันตก หรืออะไหล่ที่เปลี่ยน..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              {execStatus === 'completed' && (
                <label className="flex items-start gap-2.5 text-xs text-slate-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoScheduleNext}
                    onChange={(e) => setAutoScheduleNext(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-teal-700"
                  />
                  <span>
                    สร้างแผน PM รอบถัดไปอัตโนมัติ (วันครบกำหนดถัดไป:{' '}
                    <strong className="font-mono">
                      {formatThaiDate(getNextPmDueDate(today, execPlan.frequency))}
                    </strong>
                    )
                  </span>
                </label>
              )}

              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setExecPlan(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'ยืนยันบันทึกผล PM'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline PDF Viewer Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl h-[90dvh] max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-slate-50/80">
              <div className="min-w-0">
                <p className="text-xs font-mono font-semibold text-teal-800">
                  {previewDoc.quotationNo} · {previewDoc.buildingName} ({previewDoc.floor})
                </p>
                <h3 className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                  {previewDoc.shortTitle}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.pdfUrl}
                  download={previewDoc.fileName}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>ดาวน์โหลด PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200/70 cursor-pointer"
                  aria-label="ปิดหน้าต่างเอกสาร"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <div className="px-4 sm:px-5 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 shrink-0">
              <span>
                ระบบ: <strong className="text-slate-900">{previewDoc.equipmentSpec}</strong>
              </span>
              <span>
                ราคา/งวด:{' '}
                <strong className="font-mono text-teal-800">
                  {formatCurrencyTHB(previewDoc.totalPerRound)}
                </strong>
              </span>
              <span>
                งบ TOR:{' '}
                <strong className="font-mono text-slate-900">
                  {formatCurrencyTHB(previewDoc.torBudget)}
                </strong>
              </span>
            </div>
            <iframe
              src={previewDoc.pdfUrl}
              title={previewDoc.fileName}
              className="w-full flex-1 border-0 bg-slate-100"
            />
          </div>
        </div>
      )}

      {historyEq && (
        <EquipmentHistoryModal
          equipment={historyEq}
          rooms={rooms}
          pmPlans={pmPlans}
          cmTickets={cmTickets}
          inspections={inspections}
          alarms={alarms}
          onClose={() => setHistoryEq(null)}
        />
      )}

      {/* Delete PM Plan Confirmation Modal (Admin only) */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-sm font-semibold">ยืนยันการลบแผน PM</h3>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                aria-label="ปิดหน้าต่างยืนยัน"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-slate-700 leading-relaxed">
              <p>
                คุณต้องการลบแผนบำรุงรักษา PM รายการนี้ใช่หรือไม่? การลบจะไม่สามารถย้อนกลับได้
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                <p className="font-semibold text-slate-900">{deleteTarget.title}</p>
                <p className="text-slate-600">
                  พื้นที่: {deleteTarget.roomName || deleteTarget.departmentName || deleteTarget.buildingName || '-'}
                  {deleteTarget.equipmentName ? ` · ${deleteTarget.equipmentName}` : ''}
                </p>
                <p className="text-slate-600 font-mono tabular-nums">
                  กำหนดการ: {formatThaiDate(deleteTarget.dueDate)} ·{' '}
                  {PM_FREQUENCY_LABELS[deleteTarget.frequency]}
                </p>
                <p className="text-slate-600">
                  ผู้ดูแล: {deleteTarget.vendorName || 'ทีมช่างโรงพยาบาล'} · ค่าบริการ{' '}
                  <span className="font-mono tabular-nums">
                    {formatCurrencyTHB(deleteTarget.serviceCost || 0)}
                  </span>
                </p>
              </div>
              {deleteError && (
                <p className="text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 font-medium">
                  {deleteError}
                </p>
              )}
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteError(null);
                }}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{saving ? 'กำลังลบ...' : 'ยืนยันลบแผน PM'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
