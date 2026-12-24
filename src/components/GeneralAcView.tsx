import { useMemo, useState, type FormEvent } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Download,
  Edit3,
  Fan,
  Filter,
  History,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Wind,
  Wrench,
  X,
} from 'lucide-react';
import {
  buildLocationFilterOptions,
  equipmentMatchesLocation,
  getCmServiceGroup,
  getEquipmentServiceGroup,
  getFloorsForBuildingSelection,
  getPmServiceGroup,
  resolveEquipmentLocation,
} from '../lib/filterUtils';
import {
  BTU_PRESET_OPTIONS,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_STATUS_LABELS,
  exportCsvWithBom,
  formatCurrencyTHB,
  GENERAL_AREA_TYPE_LABELS,
  GENERAL_EQUIPMENT_CATEGORIES,
  HVAC_BRAND_OPTIONS,
  PM_FREQUENCY_LABELS,
  todayIsoDate,
} from '../lib/validation';
import type {
  CmFormInput,
  DeleteEquipmentOptions,
  EquipmentFormInput,
  PmFormInput,
} from '../hooks/useHvacData';
import type {
  CmPriority,
  CmTicket,
  ControlledRoom,
  DailyInspection,
  EngineeringAlarm,
  EquipmentCategory,
  EquipmentStatus,
  GeneralAreaType,
  HospitalBuilding,
  HvacEquipment,
  MaintenanceVendor,
  PmFrequency,
  PmPlan,
} from '../types/hvac';
import { EquipmentHistoryModal } from './EquipmentHistoryModal';
import { ViewModeSwitcher, useViewMode } from './ViewModeSwitcher';

interface GeneralAcViewProps {
  buildings: HospitalBuilding[];
  vendors: MaintenanceVendor[];
  rooms: ControlledRoom[];
  equipment: HvacEquipment[];
  pmPlans: PmPlan[];
  cmTickets: CmTicket[];
  inspections?: DailyInspection[];
  alarms?: EngineeringAlarm[];
  defaultStaffName: string;
  isAdmin: boolean;
  seeding: boolean;
  onSeedGeneralAc: () => Promise<void>;
  onCreateEquipment: (input: EquipmentFormInput) => Promise<void>;
  onUpdateEquipment: (equipmentId: string, input: EquipmentFormInput) => Promise<void>;
  onDeleteEquipment: (equipmentId: string, options?: DeleteEquipmentOptions) => Promise<void>;
  onCreatePmPlan: (input: PmFormInput) => Promise<void>;
  onCreateCmTicket: (input: CmFormInput) => Promise<string>;
}

const AREA_TABS: { id: 'all' | GeneralAreaType; label: string }[] = [
  { id: 'all', label: 'ทั้งหมด' },
  { id: 'WARD', label: 'หอผู้ป่วย' },
  { id: 'OFFICE', label: 'สำนักงาน' },
  { id: 'OPD_CLINIC', label: 'ห้องตรวจ OPD/คลินิก' },
  { id: 'MEETING_SUPPORT', label: 'ห้องประชุม/สนับสนุน' },
  { id: 'GENERAL_OTHER', label: 'ห้องทั่วไปอื่น ๆ' },
];

const STATUS_BADGE: Record<EquipmentStatus, string> = {
  operational: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  fault: 'bg-rose-50 text-rose-700 border-rose-200',
  maintenance: 'bg-sky-50 text-sky-700 border-sky-200',
  retired: 'bg-slate-100 text-slate-600 border-slate-200',
};

const AREA_BADGE: Record<GeneralAreaType, string> = {
  WARD: 'bg-teal-50 text-teal-700 border-teal-200',
  OFFICE: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  OPD_CLINIC: 'bg-sky-50 text-sky-700 border-sky-200',
  MEETING_SUPPORT: 'bg-violet-50 text-violet-700 border-violet-200',
  GENERAL_OTHER: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function GeneralAcView({
  buildings,
  vendors,
  rooms,
  equipment,
  pmPlans,
  cmTickets,
  inspections = [],
  alarms = [],
  defaultStaffName,
  isAdmin,
  seeding,
  onSeedGeneralAc,
  onCreateEquipment,
  onUpdateEquipment,
  onDeleteEquipment,
  onCreatePmPlan,
  onCreateCmTicket,
}: GeneralAcViewProps) {
  const [areaTab, setAreaTab] = useState<'all' | GeneralAreaType>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | EquipmentCategory>('all');
  const [brandFilter, setBrandFilter] = useState('all');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | EquipmentStatus>('all');
  const [viewMode, setViewMode] = useViewMode('general_ac', 'table');
  const [historyEq, setHistoryEq] = useState<HvacEquipment | null>(null);

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Add / Edit Equipment Modal
  const [eqModalOpen, setEqModalOpen] = useState(false);
  const [editingEqId, setEditingEqId] = useState<string | null>(null);
  const [brandMode, setBrandMode] = useState<'preset' | 'custom'>('preset');
  const [eqForm, setEqForm] = useState<EquipmentFormInput>({
    serviceGroup: 'general',
    areaType: 'WARD',
    departmentName: '',
    btuCapacity: 18000,
    buildingId: '',
    buildingName: '',
    floor: '',
    roomId: '',
    assetCode: '',
    durableGoodsNo: '',
    name: '',
    category: 'SPLIT_WALL',
    brand: 'Daikin',
    model: '',
    serialNumber: '',
    location: '',
    installDate: '',
    pmCycle: 'semi_annual',
    status: 'operational',
    vendorId: '',
    vendorName: '',
    cleaningCostPerCycle: 600,
    notes: '',
  });

  // Delete Confirmation Modal
  const [deleteTargetEq, setDeleteTargetEq] = useState<HvacEquipment | null>(null);
  const [deletePendingPm, setDeletePendingPm] = useState(true);

  // Quick PM Modal
  const [pmModalEq, setPmModalEq] = useState<HvacEquipment | null>(null);
  const [pmForm, setPmForm] = useState({
    title: '',
    frequency: 'semi_annual' as PmFrequency,
    dueDate: todayIsoDate(),
    assignedTo: defaultStaffName,
    vendorId: '',
    serviceCost: 0,
    checklistSummary:
      'ล้างแผ่นกรองอากาศ, ล้างคอยล์เย็น-คอยล์ร้อน, เป่าท่อน้ำทิ้ง, ตรวจกระแสไฟและแรงดันน้ำยา',
  });

  // Quick CM Modal
  const [cmModalEq, setCmModalEq] = useState<HvacEquipment | null>(null);
  const [cmForm, setCmForm] = useState({
    issueTitle: '',
    issueDescription: '',
    priority: 'medium' as CmPriority,
    reportedByName: defaultStaffName,
    assignedTo: '',
    vendorId: '',
    repairCost: 0,
  });

  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const equipmentMap = useMemo(() => new Map(equipment.map((e) => [e.id, e])), [equipment]);

  const generalEquipment = useMemo(
    () => equipment.filter((eq) => getEquipmentServiceGroup(eq) === 'general'),
    [equipment]
  );

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms, generalEquipment, cmTickets),
    [buildings, rooms, generalEquipment, cmTickets]
  );
  const floorOptions = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, buildingFilter),
    [locationOptions, buildingFilter]
  );

  const availableBrands = useMemo(() => {
    const set = new Set<string>();
    for (const eq of generalEquipment) {
      if (eq.brand && eq.brand !== '-') set.add(eq.brand);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [generalEquipment]);

  const areaCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: generalEquipment.length,
      WARD: 0,
      OFFICE: 0,
      OPD_CLINIC: 0,
      MEETING_SUPPORT: 0,
      GENERAL_OTHER: 0,
    };
    for (const eq of generalEquipment) {
      const area = eq.areaType || 'GENERAL_OTHER';
      counts[area] = (counts[area] || 0) + 1;
    }
    return counts;
  }, [generalEquipment]);

  const pmPendingByEqId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of pmPlans) {
      if (p.equipmentId && (p.status === 'scheduled' || p.status === 'in_progress')) {
        map.set(p.equipmentId, (map.get(p.equipmentId) || 0) + 1);
      }
    }
    return map;
  }, [pmPlans]);

  const cmOpenByEqId = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of cmTickets) {
      if (
        t.equipmentId &&
        (t.status === 'open' || t.status === 'assigned' || t.status === 'in_progress')
      ) {
        map.set(t.equipmentId, (map.get(t.equipmentId) || 0) + 1);
      }
    }
    return map;
  }, [cmTickets]);

  const kpis = useMemo(() => {
    const total = generalEquipment.length;
    const operational = generalEquipment.filter((e) => e.status === 'operational').length;
    const attention = generalEquipment.filter(
      (e) => e.status === 'warning' || e.status === 'fault' || e.status === 'maintenance'
    ).length;
    const totalCleaningCost = generalEquipment.reduce(
      (sum, e) => sum + (Number(e.cleaningCostPerCycle) || 0),
      0
    );
    const pendingPm = pmPlans.filter(
      (p) =>
        getPmServiceGroup(p, equipmentMap) === 'general' &&
        (p.status === 'scheduled' || p.status === 'in_progress')
    ).length;
    const openCm = cmTickets.filter(
      (t) =>
        getCmServiceGroup(t, equipmentMap) === 'general' &&
        (t.status === 'open' || t.status === 'assigned' || t.status === 'in_progress')
    ).length;
    return { total, operational, attention, totalCleaningCost, pendingPm, openCm };
  }, [generalEquipment, pmPlans, cmTickets, equipmentMap]);

  const filteredUnits = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return generalEquipment.filter((eq) => {
      if (areaTab !== 'all' && (eq.areaType || 'GENERAL_OTHER') !== areaTab) return false;
      if (!equipmentMatchesLocation(eq, roomMap, buildingFilter, floorFilter)) return false;
      if (categoryFilter !== 'all' && eq.category !== categoryFilter) return false;
      if (brandFilter !== 'all' && eq.brand !== brandFilter) return false;
      if (vendorFilter !== 'all') {
        if (vendorFilter === '__none__' && eq.vendorId) return false;
        if (vendorFilter !== '__none__' && eq.vendorId !== vendorFilter) return false;
      }
      if (statusFilter !== 'all' && eq.status !== statusFilter) return false;
      if (q) {
        const hay = [
          eq.assetCode,
          eq.durableGoodsNo || '',
          eq.name,
          eq.departmentName || '',
          eq.buildingName || '',
          eq.floor || '',
          eq.brand,
          eq.model,
          eq.serialNumber,
          eq.location,
          eq.vendorName || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    generalEquipment,
    areaTab,
    roomMap,
    buildingFilter,
    floorFilter,
    categoryFilter,
    brandFilter,
    vendorFilter,
    statusFilter,
    searchTerm,
  ]);

  const hasActiveFilter =
    areaTab !== 'all' ||
    searchTerm.trim() !== '' ||
    buildingFilter !== 'all' ||
    floorFilter !== 'all' ||
    categoryFilter !== 'all' ||
    brandFilter !== 'all' ||
    vendorFilter !== 'all' ||
    statusFilter !== 'all';

  const resetFilters = () => {
    setAreaTab('all');
    setSearchTerm('');
    setBuildingFilter('all');
    setFloorFilter('all');
    setCategoryFilter('all');
    setBrandFilter('all');
    setVendorFilter('all');
    setStatusFilter('all');
  };

  const selectedModalBuilding = useMemo(
    () => buildings.find((b) => b.id === eqForm.buildingId),
    [buildings, eqForm.buildingId]
  );

  const openAddModal = () => {
    const defaultBld = buildings[0];
    setEditingEqId(null);
    setBrandMode('preset');
    setEqForm({
      serviceGroup: 'general',
      areaType: areaTab === 'all' ? 'WARD' : areaTab,
      departmentName: '',
      btuCapacity: 18000,
      buildingId: defaultBld?.id || '',
      buildingName: defaultBld?.name || '',
      floor: defaultBld?.floors?.[0] || 'ชั้น 1',
      roomId: '',
      assetCode: `SRH-AC-${String(generalEquipment.length + 1).padStart(3, '0')}`,
      durableGoodsNo: '',
      name: '',
      category: 'SPLIT_WALL',
      brand: 'Daikin',
      model: '',
      serialNumber: '',
      location: '',
      installDate: todayIsoDate(),
      pmCycle: 'semi_annual',
      status: 'operational',
      vendorId: vendors.find((v) => v.id === 'vnd-srh-genac')?.id || '',
      vendorName: '',
      cleaningCostPerCycle: 600,
      notes: '',
    });
    setErrorMsg(null);
    setEqModalOpen(true);
  };

  const openEditModal = (eq: HvacEquipment) => {
    const loc = resolveEquipmentLocation(eq, roomMap);
    const isPresetBrand = HVAC_BRAND_OPTIONS.includes(eq.brand);
    setEditingEqId(eq.id);
    setBrandMode(isPresetBrand ? 'preset' : 'custom');
    setEqForm({
      serviceGroup: 'general',
      areaType: eq.areaType || 'WARD',
      departmentName: eq.departmentName || '',
      btuCapacity: eq.btuCapacity || 18000,
      buildingId: loc.buildingId,
      buildingName: loc.buildingName,
      floor: loc.floorLabel === 'ไม่ระบุชั้น' ? '' : loc.floorLabel,
      roomId: '',
      assetCode: eq.assetCode,
      durableGoodsNo: eq.durableGoodsNo || '',
      name: eq.name,
      category: eq.category,
      brand: eq.brand,
      model: eq.model,
      serialNumber: eq.serialNumber,
      location: eq.location,
      installDate: eq.installDate,
      pmCycle: eq.pmCycle,
      status: eq.status,
      vendorId: eq.vendorId || '',
      vendorName: eq.vendorName || '',
      cleaningCostPerCycle: eq.cleaningCostPerCycle || 0,
      notes: eq.notes,
    });
    setErrorMsg(null);
    setEqModalOpen(true);
  };

  const handleSaveEquipment = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!eqForm.buildingId && !eqForm.buildingName.trim()) {
      setErrorMsg('กรุณาเลือกอาคารที่ติดตั้งเครื่องปรับอากาศ');
      return;
    }
    if (!eqForm.departmentName?.trim()) {
      setErrorMsg('กรุณาระบุชื่อหอผู้ป่วย สำนักงาน หรือห้องที่ติดตั้ง');
      return;
    }
    setSaving(true);
    try {
      const payload: EquipmentFormInput = {
        ...eqForm,
        serviceGroup: 'general',
        roomId: '',
        name:
          eqForm.name.trim() ||
          `${EQUIPMENT_CATEGORY_LABELS[eqForm.category]} ${eqForm.departmentName.trim()}`,
      };
      if (editingEqId) {
        await onUpdateEquipment(editingEqId, payload);
        setFeedback('อัปเดตข้อมูลเครื่องปรับอากาศทั่วไปเรียบร้อยแล้ว');
      } else {
        await onCreateEquipment(payload);
        setFeedback('เพิ่มเครื่องปรับอากาศทั่วไปเข้าสู่ทะเบียนเรียบร้อยแล้ว');
      }
      setEqModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลได้');
    } finally {
      setSaving(false);
    }
  };

  const openQuickPmModal = (eq: HvacEquipment) => {
    setPmModalEq(eq);
    setPmForm({
      title: `ล้างบำรุงรักษาแอร์ตามรอบ (${eq.departmentName || eq.assetCode})`,
      frequency: eq.pmCycle || 'semi_annual',
      dueDate: todayIsoDate(),
      assignedTo: defaultStaffName,
      vendorId: eq.vendorId || '',
      serviceCost: eq.cleaningCostPerCycle || 600,
      checklistSummary:
        'ล้างแผ่นกรองอากาศ, ล้างคอยล์เย็น-คอยล์ร้อน, เป่าท่อน้ำทิ้ง, ตรวจกระแสไฟและแรงดันน้ำยา',
    });
    setErrorMsg(null);
  };

  const handleCreateQuickPm = async (e: FormEvent) => {
    e.preventDefault();
    if (!pmModalEq) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const loc = resolveEquipmentLocation(pmModalEq, roomMap);
      await onCreatePmPlan({
        serviceGroup: 'general',
        buildingId: loc.buildingId,
        buildingName: loc.buildingName,
        floor: loc.floorLabel === 'ไม่ระบุชั้น' ? '' : loc.floorLabel,
        departmentName: pmModalEq.departmentName || '',
        roomId: '',
        equipmentId: pmModalEq.id,
        title: pmForm.title,
        frequency: pmForm.frequency,
        checklistSummary: pmForm.checklistSummary,
        dueDate: pmForm.dueDate,
        assignedTo: pmForm.assignedTo,
        vendorId: pmForm.vendorId,
        vendorName: '',
        serviceCost: Number(pmForm.serviceCost) || 0,
      });
      setPmModalEq(null);
      setFeedback(`สร้างแผนล้างบำรุงรักษา (PM) สำหรับ ${pmModalEq.assetCode} เรียบร้อยแล้ว`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถสร้างแผน PM ได้');
    } finally {
      setSaving(false);
    }
  };

  const openQuickCmModal = (eq: HvacEquipment) => {
    setCmModalEq(eq);
    setCmForm({
      issueTitle: `แจ้งซ่อม ${eq.assetCode} (${eq.departmentName || eq.name})`,
      issueDescription: '',
      priority: eq.status === 'fault' ? 'high' : 'medium',
      reportedByName: defaultStaffName,
      assignedTo: '',
      vendorId: eq.vendorId || '',
      repairCost: 0,
    });
    setErrorMsg(null);
  };

  const handleCreateQuickCm = async (e: FormEvent) => {
    e.preventDefault();
    if (!cmModalEq) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const loc = resolveEquipmentLocation(cmModalEq, roomMap);
      const code = await onCreateCmTicket({
        serviceGroup: 'general',
        departmentName: cmModalEq.departmentName || '',
        buildingId: loc.buildingId,
        buildingName: loc.buildingName,
        floor: loc.floorLabel === 'ไม่ระบุชั้น' ? '' : loc.floorLabel,
        roomId: '',
        equipmentId: cmModalEq.id,
        issueTitle: cmForm.issueTitle,
        issueDescription: cmForm.issueDescription || 'พบความผิดปกติของเครื่องปรับอากาศทั่วไป',
        priority: cmForm.priority,
        reportedByName: cmForm.reportedByName,
        assignedTo: cmForm.assignedTo,
        vendorId: cmForm.vendorId,
        vendorName: '',
        repairCost: Number(cmForm.repairCost) || 0,
      });
      setCmModalEq(null);
      setFeedback(`เปิดใบแจ้งซ่อม ${code} สำหรับ ${cmModalEq.assetCode} เรียบร้อยแล้ว`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถเปิดใบแจ้งซ่อมได้');
    } finally {
      setSaving(false);
    }
  };

  const deleteImpact = useMemo(() => {
    if (!deleteTargetEq) return { pendingPm: 0, completedPm: 0, cmCount: 0 };
    const linkedPms = pmPlans.filter((p) => p.equipmentId === deleteTargetEq.id);
    return {
      pendingPm: linkedPms.filter((p) => p.status === 'scheduled' || p.status === 'in_progress')
        .length,
      completedPm: linkedPms.filter((p) => p.status === 'completed' || p.status === 'cancelled')
        .length,
      cmCount: cmTickets.filter((t) => t.equipmentId === deleteTargetEq.id).length,
    };
  }, [deleteTargetEq, pmPlans, cmTickets]);

  const handleConfirmDelete = async () => {
    if (!deleteTargetEq) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onDeleteEquipment(deleteTargetEq.id, { deletePendingPm });
      setFeedback(`ลบเครื่องปรับอากาศ ${deleteTargetEq.assetCode} และปรับปรุงข้อมูลที่เชื่อมโยงแล้ว`);
      setDeleteTargetEq(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถลบเครื่องปรับอากาศได้');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    exportCsvWithBom(
      `surin-general-ac-${todayIsoDate()}.csv`,
      [
        'รหัสเครื่อง',
        'เลขครุภัณฑ์',
        'ชื่อเครื่องปรับอากาศ',
        'กลุ่มพื้นที่',
        'หอผู้ป่วย/สำนักงาน/ห้อง',
        'อาคาร',
        'ชั้น',
        'ประเภทแอร์',
        'ยี่ห้อ',
        'รุ่น',
        'ขนาด BTU',
        'บริษัทผู้ดูแล',
        'ค่าล้างต่อรอบ (บาท)',
        'รอบล้าง PM',
        'สถานะ',
      ],
      filteredUnits.map((eq) => {
        const loc = resolveEquipmentLocation(eq, roomMap);
        return [
          eq.assetCode,
          eq.durableGoodsNo || '-',
          eq.name,
          GENERAL_AREA_TYPE_LABELS[eq.areaType || 'GENERAL_OTHER'],
          eq.departmentName || '-',
          loc.buildingName,
          loc.floorLabel,
          EQUIPMENT_CATEGORY_LABELS[eq.category],
          eq.brand,
          eq.model,
          eq.btuCapacity || '',
          eq.vendorName || 'ทีมช่างโรงพยาบาล',
          eq.cleaningCostPerCycle || 0,
          PM_FREQUENCY_LABELS[eq.pmCycle],
          EQUIPMENT_STATUS_LABELS[eq.status],
        ];
      })
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-md mb-1.5">
            <Wind className="w-3.5 h-3.5" />
            หมวด 2 · เครื่องปรับอากาศทั่วไปทั้งโรงพยาบาล
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight">
            ระบบบริหารจัดการเครื่องปรับอากาศ หอผู้ป่วย สำนักงาน และห้องต่าง ๆ
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            แยกบริหารจัดการชัดเจนจากหมวด 1 (แอร์เฉพาะทาง OR/แรงดัน) พร้อมเชื่อมโยงทะเบียนอาคาร-ชั้น บริษัทผู้ดูแล แผนล้างแอร์ (PM) ใบแจ้งซ่อม (CM) และรายงานค่าใช้จ่าย
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {generalEquipment.length === 0 && (
            <button
              type="button"
              onClick={onSeedGeneralAc}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" />
              {seeding ? 'กำลังนำเข้าข้อมูล...' : 'นำเข้าตัวอย่างแอร์หอผู้ป่วย/สำนักงาน'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredUnits.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            ส่งออก Excel/CSV
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            เพิ่มแอร์ทั่วไปใหม่
          </button>
        </div>
      </div>

      {/* Feedback / Error banners */}
      {feedback && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm rounded-lg px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-700 hover:text-emerald-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && !eqModalOpen && !pmModalEq && !cmModalEq && !deleteTargetEq && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm rounded-lg px-4 py-2.5 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-Card KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">แอร์ทั่วไปทั้งหมด</span>
            <Fan className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.total.toLocaleString('th-TH')}
            <span className="text-xs font-medium text-slate-500 ml-1">เครื่อง</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            หอผู้ป่วย {areaCounts.WARD} · สำนักงาน {areaCounts.OFFICE} · OPD {areaCounts.OPD_CLINIC}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">สถานะความพร้อมใช้งาน</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {kpis.operational.toLocaleString('th-TH')}
            <span className="text-xs font-medium text-slate-500 ml-1">พร้อมใช้งาน</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            เฝ้าระวัง / ขัดข้อง / ซ่อมบำรุง{' '}
            <span className={kpis.attention > 0 ? 'font-semibold text-amber-700' : ''}>
              {kpis.attention} เครื่อง
            </span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">แผนล้างแอร์ (PM) ค้าง</span>
            <CalendarClock className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-teal-700 tabular-nums">
            {kpis.pendingPm.toLocaleString('th-TH')}
            <span className="text-xs font-medium text-slate-500 ml-1">งาน</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            ค่าล้างมาตรฐานรวม/รอบ {formatCurrencyTHB(kpis.totalCleaningCost)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">ใบแจ้งซ่อม (CM) ค้าง</span>
            <Wrench className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.openCm.toLocaleString('th-TH')}
            <span className="text-xs font-medium text-slate-500 ml-1">ใบงาน</span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">
            เฉพาะงานซ่อมของหมวดแอร์ทั่วไป
          </p>
        </div>
      </div>

      {/* Area Category Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex items-center gap-1.5 overflow-x-auto">
        {AREA_TABS.map((tab) => {
          const active = areaTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAreaTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1.5 ${
                active
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {areaCounts[tab.id] || 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Detailed Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Filter className="w-3.5 h-3.5 text-teal-700" />
            ตัวกรองละเอียด (อาคาร · ชั้น · ประเภทแอร์ · ยี่ห้อ · บริษัทผู้ดูแล · สถานะ)
          </div>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              ล้างตัวกรอง
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative sm:col-span-2 lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหา รหัสเครื่อง, เลขครุภัณฑ์, หอผู้ป่วย/สำนักงาน/ห้อง, ยี่ห้อ, รุ่น..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <select
            value={buildingFilter}
            onChange={(e) => {
              setBuildingFilter(e.target.value);
              setFloorFilter('all');
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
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
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">ทุกชั้น</option>
            {floorOptions.map((fl) => (
              <option key={fl} value={fl}>
                {fl}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | EquipmentCategory)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">ทุกประเภทแอร์</option>
            {GENERAL_EQUIPMENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {EQUIPMENT_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">ทุกยี่ห้อแอร์</option>
            {availableBrands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">ทุกบริษัทผู้ดูแล</option>
            <option value="__none__">ทีมช่างโรงพยาบาล (ไม่ระบุบริษัท)</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | EquipmentStatus)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">ทุกสถานะเครื่อง</option>
            {(Object.keys(EQUIPMENT_STATUS_LABELS) as EquipmentStatus[]).map((st) => (
              <option key={st} value={st}>
                {EQUIPMENT_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Equipment Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <div className="text-xs font-semibold text-slate-700">
              รายการเครื่องปรับอากาศทั่วไป ({filteredUnits.length.toLocaleString('th-TH')} เครื่อง)
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              ค่าล้างรวมที่กรอง:{' '}
              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                {formatCurrencyTHB(
                  filteredUnits.reduce((s, e) => s + (Number(e.cleaningCostPerCycle) || 0), 0)
                )}
              </span>{' '}
              / รอบ
            </div>
          </div>
          <ViewModeSwitcher value={viewMode} onChange={setViewMode} />
        </div>

        {filteredUnits.length === 0 ? (
          <div className="p-8 sm:p-12 text-center space-y-3">
            <div className="w-11 h-11 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <Wind className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-800">
                {generalEquipment.length === 0
                  ? 'ยังไม่มีรายการเครื่องปรับอากาศทั่วไป (หอผู้ป่วย / สำนักงาน / ห้องต่าง ๆ)'
                  : 'ไม่พบเครื่องปรับอากาศทั่วไปตามเงื่อนไขที่กรอง'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {generalEquipment.length === 0
                  ? 'กดเพิ่มเครื่องปรับอากาศใหม่ หรือนำเข้าข้อมูลตัวอย่างแอร์หอผู้ป่วย/สำนักงานของโรงพยาบาลสุรินทร์ได้ทันที'
                  : 'ลองปรับเปลี่ยนเงื่อนไขหรือล้างตัวกรองเพื่อดูรายการทั้งหมด'}
              </p>
            </div>
            {generalEquipment.length === 0 && (
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onSeedGeneralAc}
                  disabled={seeding}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg"
                >
                  <Sparkles className="w-4 h-4" />
                  {seeding ? 'กำลังนำเข้า...' : 'นำเข้าตัวอย่างแอร์หอผู้ป่วย/สำนักงาน'}
                </button>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มแอร์ทั่วไปเครื่องแรก
                </button>
              </div>
            )}
          </div>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[980px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-3">รหัส / เลขครุภัณฑ์ / ชื่อเครื่อง</th>
                  <th className="py-2.5 px-3">กลุ่มพื้นที่ · หอผู้ป่วย / สำนักงาน / ห้อง</th>
                  <th className="py-2.5 px-3">อาคาร · ชั้น</th>
                  <th className="py-2.5 px-3">ประเภท · ยี่ห้อ · รุ่น · BTU</th>
                  <th className="py-2.5 px-3">บริษัทผู้ดูแล · ค่าล้าง/รอบ</th>
                  <th className="py-2.5 px-3">สถานะ · PM/CM</th>
                  <th className="py-2.5 px-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredUnits.map((eq) => {
                  const loc = resolveEquipmentLocation(eq, roomMap);
                  const areaKey = (eq.areaType || 'GENERAL_OTHER') as GeneralAreaType;
                  const pendingPm = pmPendingByEqId.get(eq.id) || 0;
                  const openCm = cmOpenByEqId.get(eq.id) || 0;
                  return (
                    <tr key={eq.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-3 align-top">
                        <button
                          type="button"
                          onClick={() => setHistoryEq(eq)}
                          title="คลิกดูประวัติการบำรุงรักษาและซ่อมย้อนหลังของเครื่องนี้"
                          className="font-mono font-bold text-teal-800 hover:text-teal-900 hover:underline text-left cursor-pointer"
                        >
                          {eq.assetCode}
                        </button>
                        {eq.durableGoodsNo && (
                          <div className="text-[11px] text-teal-700 font-mono mt-0.5">
                            ครุภัณฑ์: {eq.durableGoodsNo}
                          </div>
                        )}
                        <div className="text-xs text-slate-700 font-medium mt-0.5 line-clamp-2">
                          {eq.name}
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-semibold ${AREA_BADGE[areaKey]}`}
                        >
                          {GENERAL_AREA_TYPE_LABELS[areaKey]}
                        </span>
                        <div className="text-xs font-semibold text-slate-800 mt-1">
                          {eq.departmentName || eq.location || '-'}
                        </div>
                        {eq.location && eq.location !== eq.departmentName && (
                          <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                            {eq.location}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="flex items-start gap-1 text-slate-800 font-medium">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{loc.buildingName}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 pl-4">
                          {loc.floorLabel}
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="font-medium text-slate-800">
                          {EQUIPMENT_CATEGORY_LABELS[eq.category]}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {eq.brand} {eq.model !== '-' ? `· ${eq.model}` : ''}
                        </div>
                        {eq.btuCapacity ? (
                          <div className="text-[11px] font-semibold text-indigo-700 mt-0.5 tabular-nums">
                            {eq.btuCapacity.toLocaleString('th-TH')} BTU/hr
                          </div>
                        ) : null}
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="text-slate-800 font-medium">
                          {eq.vendorName || 'ทีมช่างโรงพยาบาล'}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                          {formatCurrencyTHB(eq.cleaningCostPerCycle)} / รอบ (
                          {PM_FREQUENCY_LABELS[eq.pmCycle]})
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${STATUS_BADGE[eq.status]}`}
                        >
                          {EQUIPMENT_STATUS_LABELS[eq.status]}
                        </span>
                        <div className="flex items-center gap-1.5 mt-1.5 text-[10px]">
                          {pendingPm > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 border border-teal-200 font-semibold">
                              PM ค้าง {pendingPm}
                            </span>
                          )}
                          {openCm > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                              CM ค้าง {openCm}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setHistoryEq(eq)}
                            title="ดูประวัติย้อนหลังของเครื่องนี้"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <History className="w-3 h-3 text-teal-700" />
                            <span>ประวัติ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openQuickPmModal(eq)}
                            title="สร้างแผนล้างแอร์ (PM)"
                            className="px-2 py-1 text-[11px] font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            + PM ล้างแอร์
                          </button>
                          <button
                            type="button"
                            onClick={() => openQuickCmModal(eq)}
                            title="เปิดใบแจ้งซ่อม (CM)"
                            className="px-2 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            แจ้งซ่อม
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(eq)}
                            title="แก้ไขข้อมูล"
                            className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-slate-100 rounded-md cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeletePendingPm(true);
                                setDeleteTargetEq(eq);
                              }}
                              title="ลบเครื่องปรับอากาศ"
                              className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md"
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
        ) : viewMode === 'card' ? (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredUnits.map((eq) => {
              const loc = resolveEquipmentLocation(eq, roomMap);
              const areaKey = (eq.areaType || 'GENERAL_OTHER') as GeneralAreaType;
              const pendingPm = pmPendingByEqId.get(eq.id) || 0;
              const openCm = cmOpenByEqId.get(eq.id) || 0;
              return (
                <div
                  key={eq.id}
                  className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => setHistoryEq(eq)}
                          className="font-mono text-xs font-bold text-teal-800 hover:underline text-left cursor-pointer"
                        >
                          {eq.assetCode}
                        </button>
                        <p className="text-sm font-semibold text-slate-900 mt-0.5 line-clamp-1">
                          {eq.name}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded border ${STATUS_BADGE[eq.status]}`}
                      >
                        {EQUIPMENT_STATUS_LABELS[eq.status]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5">
                      {GENERAL_AREA_TYPE_LABELS[areaKey]} · {eq.departmentName || eq.location || '-'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {loc.buildingName} · {loc.floorLabel}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-100 text-xs">
                    <div>
                      <p className="text-[11px] text-slate-400">ยี่ห้อ / ขนาด</p>
                      <p className="text-slate-800 font-medium truncate">
                        {eq.brand}
                        {eq.btuCapacity ? ` · ${eq.btuCapacity.toLocaleString('th-TH')} BTU` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-slate-400">ค่าล้าง/รอบ</p>
                      <p className="font-mono tabular-nums font-semibold text-teal-800">
                        {formatCurrencyTHB(eq.cleaningCostPerCycle)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                    <span className="text-[11px] text-slate-500 truncate">
                      {pendingPm > 0 ? `PM ค้าง ${pendingPm}` : 'PM ปกติ'}
                      {openCm > 0 ? ` · CM ค้าง ${openCm}` : ''}
                    </span>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setHistoryEq(eq)}
                        title="ดูประวัติย้อนหลัง"
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        <History className="w-3 h-3 text-teal-700" />
                        <span>ประวัติ</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openQuickPmModal(eq)}
                        className="px-2 py-1 text-[11px] font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        + PM
                      </button>
                      <button
                        type="button"
                        onClick={() => openQuickCmModal(eq)}
                        className="px-2 py-1 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        แจ้งซ่อม
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(eq)}
                        title="แก้ไข"
                        className="p-1.5 text-slate-600 hover:text-teal-700 hover:bg-slate-100 rounded-md cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeletePendingPm(true);
                            setDeleteTargetEq(eq);
                          }}
                          title="ลบ"
                          className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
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
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredUnits.map((eq) => {
              const loc = resolveEquipmentLocation(eq, roomMap);
              const areaKey = (eq.areaType || 'GENERAL_OTHER') as GeneralAreaType;
              const pendingPm = pmPendingByEqId.get(eq.id) || 0;
              const openCm = cmOpenByEqId.get(eq.id) || 0;
              return (
                <div key={eq.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/60">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setHistoryEq(eq)}
                          className="font-mono text-xs font-bold text-teal-800 hover:underline cursor-pointer"
                        >
                          {eq.assetCode}
                        </button>
                        <span className="text-sm font-semibold text-slate-900">{eq.name}</span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${STATUS_BADGE[eq.status]}`}
                        >
                          {EQUIPMENT_STATUS_LABELS[eq.status]}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {GENERAL_AREA_TYPE_LABELS[areaKey]} · {eq.departmentName || eq.location || '-'} ·{' '}
                        {loc.buildingName} · {loc.floorLabel}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={() => setHistoryEq(eq)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5 text-teal-700" />
                        <span>ดูประวัติย้อนหลัง</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openQuickPmModal(eq)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        + PM ล้างแอร์
                      </button>
                      <button
                        type="button"
                        onClick={() => openQuickCmModal(eq)}
                        className="px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md whitespace-nowrap cursor-pointer"
                      >
                        แจ้งซ่อม
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(eq)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>แก้ไข</span>
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeletePendingPm(true);
                            setDeleteTargetEq(eq);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-rose-700 border border-rose-200 rounded-md hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ลบ</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 bg-slate-50/70 border border-slate-200/80 rounded-lg p-3 text-xs">
                    <div>
                      <p className="text-slate-500">เลขครุภัณฑ์</p>
                      <p className="font-mono text-slate-900 font-medium mt-0.5">
                        {eq.durableGoodsNo || '-'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">ประเภท · ยี่ห้อ · รุ่น</p>
                      <p className="text-slate-900 font-medium mt-0.5">
                        {EQUIPMENT_CATEGORY_LABELS[eq.category]} · {eq.brand}{' '}
                        {eq.model && eq.model !== '-' ? eq.model : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">ขนาดทำความเย็น / S/N</p>
                      <p className="font-mono text-slate-900 mt-0.5 tabular-nums">
                        {eq.btuCapacity ? `${eq.btuCapacity.toLocaleString('th-TH')} BTU` : '-'}
                        {eq.serialNumber ? ` · ${eq.serialNumber}` : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">บริษัทผู้ดูแล</p>
                      <p className="text-slate-900 font-medium mt-0.5">
                        {eq.vendorName || 'ทีมช่างโรงพยาบาล'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">ค่าล้าง/รอบ · รอบ PM</p>
                      <p className="font-mono tabular-nums text-teal-800 font-semibold mt-0.5">
                        {formatCurrencyTHB(eq.cleaningCostPerCycle)} · {PM_FREQUENCY_LABELS[eq.pmCycle]}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">งานค้าง · วันที่ติดตั้ง</p>
                      <p className="text-slate-800 mt-0.5 font-mono tabular-nums">
                        PM {pendingPm} · CM {openCm}
                        {eq.installDate ? ` · ${eq.installDate}` : ''}
                      </p>
                    </div>
                  </div>
                  {eq.notes && (
                    <p className="text-xs text-slate-600">
                      <span className="font-medium text-slate-700">หมายเหตุ:</span> {eq.notes}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal 1: Add / Edit General AC */}
      {eqModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  {editingEqId
                    ? 'แก้ไขเครื่องปรับอากาศทั่วไป'
                    : 'เพิ่มเครื่องปรับอากาศทั่วไป (หอผู้ป่วย / สำนักงาน / ห้องต่าง ๆ)'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  หมวด 2 · เชื่อมโยงอาคาร-ชั้น บริษัทผู้ดูแล แผนล้างแอร์ (PM) และใบแจ้งซ่อม (CM)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEqModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="general-ac-form"
              onSubmit={handleSaveEquipment}
              className="p-5 overflow-y-auto flex-1 space-y-4 text-xs"
            >
              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-lg">
                  {errorMsg}
                </div>
              )}

              {/* Location Section */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    อาคารที่ติดตั้ง <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={eqForm.buildingId}
                    onChange={(e) => {
                      const bld = buildings.find((b) => b.id === e.target.value);
                      setEqForm((prev) => ({
                        ...prev,
                        buildingId: bld?.id || '',
                        buildingName: bld?.name || '',
                        floor: bld?.floors?.[0] || prev.floor || 'ชั้น 1',
                      }));
                    }}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- เลือกอาคาร --</option>
                    {buildings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.code} · {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ชั้นที่ติดตั้ง</label>
                  {selectedModalBuilding && selectedModalBuilding.floors.length > 0 ? (
                    <select
                      value={eqForm.floor}
                      onChange={(e) => setEqForm((prev) => ({ ...prev, floor: e.target.value }))}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                    >
                      {selectedModalBuilding.floors.map((fl) => (
                        <option key={fl} value={fl}>
                          {fl}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={eqForm.floor}
                      onChange={(e) => setEqForm((prev) => ({ ...prev, floor: e.target.value }))}
                      placeholder="เช่น ชั้น 2"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    กลุ่มพื้นที่ใช้งาน <span className="text-rose-600">*</span>
                  </label>
                  <select
                    value={eqForm.areaType || 'WARD'}
                    onChange={(e) =>
                      setEqForm((prev) => ({
                        ...prev,
                        areaType: e.target.value as GeneralAreaType,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {(Object.keys(GENERAL_AREA_TYPE_LABELS) as GeneralAreaType[]).map((key) => (
                      <option key={key} value={key}>
                        {GENERAL_AREA_TYPE_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ชื่อหอผู้ป่วย / สำนักงาน / ห้อง <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={eqForm.departmentName || ''}
                    onChange={(e) =>
                      setEqForm((prev) => ({ ...prev, departmentName: e.target.value }))
                    }
                    placeholder="เช่น หอผู้ป่วยอายุรกรรมชาย 1, กลุ่มงานการเงิน, ห้องตรวจ 3"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Identification Section */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    รหัสเครื่องปรับอากาศ <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={eqForm.assetCode}
                    onChange={(e) => setEqForm((prev) => ({ ...prev, assetCode: e.target.value }))}
                    placeholder="SRH-AC-WD01"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">เลขครุภัณฑ์</label>
                  <input
                    type="text"
                    value={eqForm.durableGoodsNo}
                    onChange={(e) =>
                      setEqForm((prev) => ({ ...prev, durableGoodsNo: e.target.value }))
                    }
                    placeholder="4120-002-0101/66"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ประเภทเครื่องปรับอากาศ
                  </label>
                  <select
                    value={eqForm.category}
                    onChange={(e) =>
                      setEqForm((prev) => ({
                        ...prev,
                        category: e.target.value as EquipmentCategory,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {GENERAL_EQUIPMENT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {EQUIPMENT_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    ชื่อเรียกเครื่องปรับอากาศ
                  </label>
                  <input
                    type="text"
                    value={eqForm.name}
                    onChange={(e) => setEqForm((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="เช่น แอร์ติดผนัง Inverter ห้องพิเศษ 704 (ตัวที่ 1)"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ขนาด BTU/hr</label>
                  <select
                    value={BTU_PRESET_OPTIONS.includes(eqForm.btuCapacity || 0) ? eqForm.btuCapacity : 'custom'}
                    onChange={(e) => {
                      if (e.target.value !== 'custom') {
                        setEqForm((prev) => ({ ...prev, btuCapacity: Number(e.target.value) }));
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {BTU_PRESET_OPTIONS.map((btu) => (
                      <option key={btu} value={btu}>
                        {btu.toLocaleString('th-TH')} BTU
                      </option>
                    ))}
                    <option value="custom">กำหนดขนาดเอง</option>
                  </select>
                </div>
              </div>

              {/* Brand / Model / Specs */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ยี่ห้อแอร์</label>
                  <select
                    value={brandMode === 'custom' ? '__custom__' : eqForm.brand}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setBrandMode('custom');
                        setEqForm((prev) => ({ ...prev, brand: '' }));
                      } else {
                        setBrandMode('preset');
                        setEqForm((prev) => ({ ...prev, brand: e.target.value }));
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {HVAC_BRAND_OPTIONS.map((brand) => (
                      <option key={brand} value={brand}>
                        {brand}
                      </option>
                    ))}
                    <option value="__custom__">ยี่ห้ออื่น ๆ (ระบุเอง)</option>
                  </select>
                  {brandMode === 'custom' && (
                    <input
                      type="text"
                      value={eqForm.brand}
                      onChange={(e) => setEqForm((prev) => ({ ...prev, brand: e.target.value }))}
                      placeholder="ระบุยี่ห้อแอร์"
                      className="w-full mt-1.5 px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">รุ่น (Model)</label>
                  <input
                    type="text"
                    value={eqForm.model}
                    onChange={(e) => setEqForm((prev) => ({ ...prev, model: e.target.value }))}
                    placeholder="เช่น FTKQ18YV2S"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Serial Number</label>
                  <input
                    type="text"
                    value={eqForm.serialNumber}
                    onChange={(e) =>
                      setEqForm((prev) => ({ ...prev, serialNumber: e.target.value }))
                    }
                    placeholder="S/N เครื่อง"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    ตำแหน่งจุดติดตั้งเพิ่มเติม
                  </label>
                  <input
                    type="text"
                    value={eqForm.location}
                    onChange={(e) => setEqForm((prev) => ({ ...prev, location: e.target.value }))}
                    placeholder="เช่น ผนังฝั่งซ้ายโซนเคาน์เตอร์พยาบาล"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">วันที่ติดตั้ง</label>
                  <input
                    type="date"
                    value={eqForm.installDate}
                    onChange={(e) =>
                      setEqForm((prev) => ({ ...prev, installDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Maintenance & Vendor */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    บริษัทที่ดูแล / สัญญาล้างแอร์
                  </label>
                  <select
                    value={eqForm.vendorId}
                    onChange={(e) => {
                      const vnd = vendors.find((v) => v.id === e.target.value);
                      setEqForm((prev) => ({
                        ...prev,
                        vendorId: vnd?.id || '',
                        vendorName: vnd?.name || '',
                      }));
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">ทีมช่างโรงพยาบาล (ดำเนินการเอง)</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} · {v.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    ค่าล้างมาตรฐาน/รอบ (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={eqForm.cleaningCostPerCycle}
                    onChange={(e) =>
                      setEqForm((prev) => ({
                        ...prev,
                        cleaningCostPerCycle: Number(e.target.value) || 0,
                      }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">รอบล้างแอร์ (PM)</label>
                  <select
                    value={eqForm.pmCycle}
                    onChange={(e) =>
                      setEqForm((prev) => ({ ...prev, pmCycle: e.target.value as PmFrequency }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {(Object.keys(PM_FREQUENCY_LABELS) as PmFrequency[]).map((freq) => (
                      <option key={freq} value={freq}>
                        {PM_FREQUENCY_LABELS[freq]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">สถานะเครื่อง</label>
                  <select
                    value={eqForm.status}
                    onChange={(e) =>
                      setEqForm((prev) => ({ ...prev, status: e.target.value as EquipmentStatus }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {(Object.keys(EQUIPMENT_STATUS_LABELS) as EquipmentStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {EQUIPMENT_STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block font-semibold text-slate-700 mb-1">หมายเหตุ</label>
                  <input
                    type="text"
                    value={eqForm.notes}
                    onChange={(e) => setEqForm((prev) => ({ ...prev, notes: e.target.value }))}
                    placeholder="หมายเหตุการใช้งานหรือประวัติการล้าง"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </form>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEqModalOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                form="general-ac-form"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
              >
                {saving ? 'กำลังบันทึก...' : editingEqId ? 'บันทึกการแก้ไข' : 'บันทึกเครื่องปรับอากาศ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Quick PM Cleaning Schedule */}
      {pmModalEq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900">สร้างแผนล้างบำรุงรักษา (PM)</h3>
                <p className="text-[11px] text-slate-500">
                  {pmModalEq.assetCode} · {pmModalEq.departmentName || pmModalEq.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPmModalEq(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="quick-pm-form"
              onSubmit={handleCreateQuickPm}
              className="p-5 overflow-y-auto flex-1 space-y-3 text-xs"
            >
              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-lg">
                  {errorMsg}
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">หัวข้องาน PM / ล้างแอร์</label>
                <input
                  type="text"
                  required
                  value={pmForm.title}
                  onChange={(e) => setPmForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ความถี่รอบล้าง</label>
                  <select
                    value={pmForm.frequency}
                    onChange={(e) =>
                      setPmForm((p) => ({ ...p, frequency: e.target.value as PmFrequency }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    {(Object.keys(PM_FREQUENCY_LABELS) as PmFrequency[]).map((f) => (
                      <option key={f} value={f}>
                        {PM_FREQUENCY_LABELS[f]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">วันที่กำหนดดำเนินการ</label>
                  <input
                    type="date"
                    required
                    value={pmForm.dueDate}
                    onChange={(e) => setPmForm((p) => ({ ...p, dueDate: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ผู้รับผิดชอบ</label>
                  <input
                    type="text"
                    required
                    value={pmForm.assignedTo}
                    onChange={(e) => setPmForm((p) => ({ ...p, assignedTo: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ค่าล้าง/บริการ (บาท)</label>
                  <input
                    type="number"
                    min={0}
                    value={pmForm.serviceCost}
                    onChange={(e) =>
                      setPmForm((p) => ({ ...p, serviceCost: Number(e.target.value) || 0 }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">บริษัทผู้รับจ้างดูแล</label>
                <select
                  value={pmForm.vendorId}
                  onChange={(e) => setPmForm((p) => ({ ...p, vendorId: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">ทีมช่างโรงพยาบาล</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">รายการตรวจเช็กและล้างทำความสะอาด</label>
                <textarea
                  rows={3}
                  value={pmForm.checklistSummary}
                  onChange={(e) => setPmForm((p) => ({ ...p, checklistSummary: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </form>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPmModalEq(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                form="quick-pm-form"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg disabled:opacity-50"
              >
                {saving ? 'กำลังบันทึก...' : 'สร้างแผนล้าง PM'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Quick CM Ticket */}
      {cmModalEq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900">เปิดใบแจ้งซ่อม (CM) แอร์ทั่วไป</h3>
                <p className="text-[11px] text-slate-500">
                  {cmModalEq.assetCode} · {cmModalEq.departmentName || cmModalEq.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCmModalEq(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              id="quick-cm-form"
              onSubmit={handleCreateQuickCm}
              className="p-5 overflow-y-auto flex-1 space-y-3 text-xs"
            >
              {errorMsg && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 px-3 py-2 rounded-lg">
                  {errorMsg}
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">หัวข้ออาการเสีย</label>
                <input
                  type="text"
                  required
                  value={cmForm.issueTitle}
                  onChange={(e) => setCmForm((p) => ({ ...p, issueTitle: e.target.value }))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  รายละเอียดอาการผิดปกติ <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={cmForm.issueDescription}
                  onChange={(e) => setCmForm((p) => ({ ...p, issueDescription: e.target.value }))}
                  placeholder="เช่น แอร์ไม่เย็น มีน้ำหยด ไฟกระพริบ หรือคอมเพรสเซอร์ไม่ทำงาน"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ความเร่งด่วน</label>
                  <select
                    value={cmForm.priority}
                    onChange={(e) =>
                      setCmForm((p) => ({ ...p, priority: e.target.value as CmPriority }))
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="low">ต่ำ</option>
                    <option value="medium">ปานกลาง</option>
                    <option value="high">สูง (เร่งด่วน)</option>
                    <option value="critical">วิกฤต (หอผู้ป่วย/จุดบริการหลัก)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ผู้แจ้งซ่อม</label>
                  <input
                    type="text"
                    required
                    value={cmForm.reportedByName}
                    onChange={(e) => setCmForm((p) => ({ ...p, reportedByName: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">มอบหมายช่าง</label>
                  <input
                    type="text"
                    value={cmForm.assignedTo}
                    onChange={(e) => setCmForm((p) => ({ ...p, assignedTo: e.target.value }))}
                    placeholder="ระบุชื่อช่าง/ทีมช่าง"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">บริษัทผู้ดูแล</label>
                  <select
                    value={cmForm.vendorId}
                    onChange={(e) => setCmForm((p) => ({ ...p, vendorId: e.target.value }))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">ทีมช่างโรงพยาบาล</option>
                    {vendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </form>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCmModalEq(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                form="quick-cm-form"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg disabled:opacity-50"
              >
                {saving ? 'กำลังบันทึก...' : 'เปิดใบแจ้งซ่อม CM'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 4: Delete Confirmation */}
      {deleteTargetEq && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-rose-700">ยืนยันลบเครื่องปรับอากาศทั่วไป</h3>
              <button
                type="button"
                onClick={() => setDeleteTargetEq(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-3 text-xs text-slate-700">
              <p>
                ต้องการลบเครื่องปรับอากาศ{' '}
                <span className="font-bold text-slate-900">
                  {deleteTargetEq.assetCode} ({deleteTargetEq.departmentName || deleteTargetEq.name})
                </span>{' '}
                ออกจากระบบใช่หรือไม่?
              </p>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                <div className="font-semibold text-slate-800">ผลกระทบต่อข้อมูลที่เชื่อมโยง:</div>
                <div>• แผน PM ที่รอดำเนินการ: {deleteImpact.pendingPm} รายการ</div>
                <div>• ประวัติ PM ที่เสร็จสิ้นแล้ว: {deleteImpact.completedPm} รายการ (เก็บประวัติไว้)</div>
                <div>• ใบแจ้งซ่อม CM ที่เกี่ยวข้อง: {deleteImpact.cmCount} ใบงาน (เก็บประวัติไว้)</div>
              </div>

              {deleteImpact.pendingPm > 0 && (
                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={deletePendingPm}
                    onChange={(e) => setDeletePendingPm(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-rose-600"
                  />
                  <span>ลบแผนล้างแอร์ (PM) ที่ยังรอดำเนินการของเครื่องนี้ออกด้วย</span>
                </label>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDeleteTargetEq(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-lg"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg disabled:opacity-50"
              >
                {saving ? 'กำลังลบ...' : 'ยืนยันลบเครื่อง'}
              </button>
            </div>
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
          onQuickPm={(eq) => {
            setHistoryEq(null);
            openQuickPmModal(eq);
          }}
          onQuickCm={(eq) => {
            setHistoryEq(null);
            openQuickCmModal(eq);
          }}
        />
      )}
    </div>
  );
}
