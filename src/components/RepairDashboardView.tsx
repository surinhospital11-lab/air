import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  History,
  Printer,
  RotateCcw,
  Search,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useDisplaySettings } from '../lib/DisplaySettingsContext';
import {
  buildLocationFilterOptions,
  getCmServiceGroup,
  getFloorsForBuildingSelection,
  getPmServiceGroup,
  resolveCmTicketLocation,
  resolvePmPlanLocation,
} from '../lib/filterUtils';
import {
  AC_SERVICE_GROUP_SHORT_LABELS,
  addDaysIso,
  exportCsvWithBom,
  formatCurrencyTHB,
  formatThaiDate,
  PM_FREQUENCY_LABELS,
  todayIsoDate,
} from '../lib/validation';
import type {
  AcServiceGroup,
  CmPriority,
  CmStatus,
  CmTicket,
  ControlledRoom,
  DailyInspection,
  EngineeringAlarm,
  HospitalBuilding,
  HvacEquipment,
  MaintenanceVendor,
  NavSection,
  PmPlan,
} from '../types/hvac';
import { EquipmentHistoryModal } from './EquipmentHistoryModal';
import { ViewModeSwitcher, useViewMode } from './ViewModeSwitcher';

interface RepairDashboardViewProps {
  buildings: HospitalBuilding[];
  rooms: ControlledRoom[];
  equipment: HvacEquipment[];
  vendors: MaintenanceVendor[];
  pmPlans: PmPlan[];
  cmTickets: CmTicket[];
  inspections: DailyInspection[];
  alarms: EngineeringAlarm[];
  onNavigate: (section: NavSection) => void;
}

type TimeFilterMode = 'day' | 'month' | 'all';
type DateBasisMode = 'any' | 'reported' | 'resolved';
type RecordSourceMode = 'cm' | 'all' | 'pm';
type StatusGroupFilter = 'all' | 'pending' | 'in_progress' | 'done';
type ChartMetric = 'count' | 'cost';

interface UnifiedHistoryRow {
  id: string;
  source: 'cm' | 'pm';
  code: string;
  serviceGroup: AcServiceGroup;
  title: string;
  description: string;
  buildingName: string;
  floorLabel: string;
  roomOrArea: string;
  equipmentId: string;
  equipmentName: string;
  vendorName: string;
  performerName: string;
  reporterName: string;
  priority: CmPriority | 'pm';
  priorityLabel: string;
  statusGroup: Exclude<StatusGroupFilter, 'all'>;
  statusLabel: string;
  statusTone: 'emerald' | 'amber' | 'blue' | 'red';
  reportedDate: string; // YYYY-MM-DD (local)
  resolvedDate: string; // YYYY-MM-DD
  primaryDate: string; // YYYY-MM-DD used for sorting & default display
  resolutionDays: number | null;
  cost: number;
  rootCause: string;
  repairAction: string;
  partsUsed: string;
  searchText: string;
}

const THAI_SHORT_MONTHS = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const CM_STATUS_LABELS: Record<CmStatus, string> = {
  open: 'เปิดใบแจ้งซ่อม',
  assigned: 'มอบหมายช่างแล้ว',
  in_progress: 'กำลังดำเนินการซ่อม',
  resolved: 'ซ่อมเสร็จรอตรวจสอบ',
  closed: 'ปิดงานเรียบร้อย',
};

const CM_PRIORITY_LABELS: Record<CmPriority, string> = {
  low: 'ปกติ',
  medium: 'ปานกลาง',
  high: 'เร่งด่วน',
  critical: 'วิกฤต',
};

const INHOUSE_LABEL = 'ทีมช่างโรงพยาบาล';

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPreviousMonthIso(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return ym;
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatThaiMonthLabel(ym: string, short = false): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return ym;
  const be = y + 543;
  return short
    ? `${THAI_SHORT_MONTHS[m - 1]} ${String(be).slice(-2)}`
    : `${THAI_SHORT_MONTHS[m - 1]} ${be}`;
}

function diffIsoDays(startIso: string, endIso: string): number | null {
  if (!startIso || !endIso) return null;
  const start = new Date(`${startIso}T00:00:00`).getTime();
  const end = new Date(`${endIso}T00:00:00`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round((end - start) / 86400000);
}

function getDaysInMonth(ym: string): number {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return 30;
  return new Date(y, m, 0).getDate();
}

function matchesTimeScope(
  row: { reportedDate: string; resolvedDate: string; primaryDate: string },
  mode: TimeFilterMode,
  targetDate: string,
  targetMonth: string,
  dateBasis: DateBasisMode
): boolean {
  if (mode === 'all') return true;
  const prefix = mode === 'day' ? targetDate : targetMonth;
  if (!prefix) return true;

  if (dateBasis === 'reported') {
    return row.reportedDate ? row.reportedDate.startsWith(prefix) : false;
  }
  if (dateBasis === 'resolved') {
    return row.resolvedDate ? row.resolvedDate.startsWith(prefix) : false;
  }
  // 'any': match either reported date or resolved date (or primary fallback)
  return (
    (Boolean(row.reportedDate) && row.reportedDate.startsWith(prefix)) ||
    (Boolean(row.resolvedDate) && row.resolvedDate.startsWith(prefix)) ||
    (!row.reportedDate && !row.resolvedDate && row.primaryDate.startsWith(prefix))
  );
}

function resolveAnchorDate(
  row: { reportedDate: string; resolvedDate: string; primaryDate: string },
  dateBasis: DateBasisMode
): string {
  if (dateBasis === 'reported') return row.reportedDate || row.primaryDate;
  if (dateBasis === 'resolved') return row.resolvedDate || row.primaryDate;
  return row.primaryDate || row.reportedDate || row.resolvedDate;
}

export function RepairDashboardView({
  buildings,
  rooms,
  equipment,
  vendors,
  pmPlans,
  cmTickets,
  inspections,
  alarms,
  onNavigate,
}: RepairDashboardViewProps) {
  const { effectiveMode } = useDisplaySettings();
  const isDark = effectiveMode === 'dark';

  const today = todayIsoDate();
  const yesterday = useMemo(() => addDaysIso(today, -1), [today]);
  const thisMonth = today.slice(0, 7);
  const prevMonth = useMemo(() => getPreviousMonthIso(thisMonth), [thisMonth]);

  const [timeMode, setTimeMode] = useState<TimeFilterMode>('month');
  const [targetDate, setTargetDate] = useState<string>(today);
  const [targetMonth, setTargetMonth] = useState<string>(thisMonth);
  const [dateBasis, setDateBasis] = useState<DateBasisMode>('any');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [sourceMode, setSourceMode] = useState<RecordSourceMode>('cm');
  const [serviceGroupFilter, setServiceGroupFilter] = useState<'all' | AcServiceGroup>('all');
  const [statusFilter, setStatusFilter] = useState<StatusGroupFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | CmPriority>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('count');
  const [viewMode, setViewMode] = useViewMode('repair_dashboard_history', 'table');
  const [historyEquipment, setHistoryEquipment] = useState<HvacEquipment | null>(null);

  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const equipmentMap = useMemo(() => new Map(equipment.map((e) => [e.id, e])), [equipment]);
  const vendorMap = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors]);

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms, equipment, cmTickets),
    [buildings, rooms, equipment, cmTickets]
  );

  const availableFloors = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, buildingFilter),
    [locationOptions, buildingFilter]
  );

  // Build normalized repair & completed-PM records
  const allRecords = useMemo<UnifiedHistoryRow[]>(() => {
    const rows: UnifiedHistoryRow[] = [];

    for (const t of cmTickets) {
      const loc = resolveCmTicketLocation(t, roomMap, equipmentMap);
      const linkedEq = t.equipmentId ? equipmentMap.get(t.equipmentId) : undefined;
      const reportedDate = t.createdAt?.toDate ? toLocalIsoDate(t.createdAt.toDate()) : '';
      const resolvedDate = t.resolvedDate || '';
      const primaryDate = resolvedDate || reportedDate || '';
      const isDone = t.status === 'resolved' || t.status === 'closed';
      const statusGroup: UnifiedHistoryRow['statusGroup'] = isDone
        ? 'done'
        : t.status === 'in_progress'
          ? 'in_progress'
          : 'pending';
      const statusTone: UnifiedHistoryRow['statusTone'] = isDone
        ? 'emerald'
        : t.status === 'in_progress'
          ? 'blue'
          : t.priority === 'critical'
            ? 'red'
            : 'amber';
      const vendorObj = t.vendorId ? vendorMap.get(t.vendorId) : undefined;
      const vendorName = t.vendorName || vendorObj?.name || linkedEq?.vendorName || INHOUSE_LABEL;
      const performerName =
        t.resolvedByName || t.assignedTo || (isDone ? INHOUSE_LABEL : 'รอมอบหมายช่าง');
      const roomOrArea = t.roomName || t.departmentName || 'พื้นที่ทั่วไปในอาคาร';
      const equipmentName = t.equipmentName || linkedEq?.name || '-';
      const serviceGroup = getCmServiceGroup(t, equipmentMap);

      rows.push({
        id: `cm-${t.id}`,
        source: 'cm',
        code: t.ticketCode,
        serviceGroup,
        title: t.issueTitle,
        description: t.issueDescription || '',
        buildingName: loc.buildingName,
        floorLabel: loc.floorLabel,
        roomOrArea,
        equipmentId: t.equipmentId || '',
        equipmentName,
        vendorName,
        performerName,
        reporterName: t.reportedByName || '-',
        priority: t.priority,
        priorityLabel: CM_PRIORITY_LABELS[t.priority],
        statusGroup,
        statusLabel: CM_STATUS_LABELS[t.status],
        statusTone,
        reportedDate,
        resolvedDate,
        primaryDate,
        resolutionDays: isDone ? diffIsoDays(reportedDate, resolvedDate) : null,
        cost: Number(t.repairCost || 0),
        rootCause: t.rootCause || '',
        repairAction: t.repairAction || '',
        partsUsed: t.partsUsed || '',
        searchText: [
          t.ticketCode,
          t.issueTitle,
          t.issueDescription,
          loc.buildingName,
          loc.floorLabel,
          roomOrArea,
          equipmentName,
          linkedEq?.assetCode || '',
          linkedEq?.durableGoodsNo || '',
          vendorName,
          performerName,
          t.reportedByName,
          t.rootCause,
          t.repairAction,
          t.partsUsed,
        ]
          .join(' ')
          .toLowerCase(),
      });
    }

    for (const p of pmPlans) {
      if (p.status !== 'completed') continue;
      const loc = resolvePmPlanLocation(p, roomMap, equipmentMap);
      const linkedEq = p.equipmentId ? equipmentMap.get(p.equipmentId) : undefined;
      const reportedDate = p.dueDate || '';
      const resolvedDate = p.completedDate || p.dueDate || '';
      const primaryDate = resolvedDate || reportedDate;
      const vendorObj = p.vendorId ? vendorMap.get(p.vendorId) : undefined;
      const vendorName = p.vendorName || vendorObj?.name || linkedEq?.vendorName || INHOUSE_LABEL;
      const performerName = p.completedBy || p.assignedTo || INHOUSE_LABEL;
      const roomOrArea = p.roomName || p.departmentName || 'พื้นที่ทั่วไปในอาคาร';
      const equipmentName = p.equipmentName || linkedEq?.name || '-';
      const serviceGroup = getPmServiceGroup(p, equipmentMap);

      rows.push({
        id: `pm-${p.id}`,
        source: 'pm',
        code: `PM-${p.dueDate ? p.dueDate.slice(2).replace(/-/g, '') : 'LOG'}`,
        serviceGroup,
        title: p.title,
        description: p.checklistSummary || '',
        buildingName: loc.buildingName,
        floorLabel: loc.floorLabel,
        roomOrArea,
        equipmentId: p.equipmentId || '',
        equipmentName,
        vendorName,
        performerName,
        reporterName: `แผน PM (${PM_FREQUENCY_LABELS[p.frequency]})`,
        priority: 'pm',
        priorityLabel: 'ตามแผน PM',
        statusGroup: 'done',
        statusLabel: 'บำรุงรักษาเสร็จสิ้น',
        statusTone: 'emerald',
        reportedDate,
        resolvedDate,
        primaryDate,
        resolutionDays: diffIsoDays(reportedDate, resolvedDate),
        cost: Number(p.serviceCost || 0),
        rootCause: 'บำรุงรักษาเชิงป้องกันตามรอบ',
        repairAction: p.resultNotes || p.checklistSummary || 'ดำเนินการตามเช็กลิสต์เรียบร้อย',
        partsUsed: '',
        searchText: [
          p.title,
          p.checklistSummary,
          p.resultNotes,
          loc.buildingName,
          loc.floorLabel,
          roomOrArea,
          equipmentName,
          linkedEq?.assetCode || '',
          linkedEq?.durableGoodsNo || '',
          vendorName,
          performerName,
        ]
          .join(' ')
          .toLowerCase(),
      });
    }

    return rows.sort((a, b) => (b.primaryDate || '').localeCompare(a.primaryDate || ''));
  }, [cmTickets, pmPlans, roomMap, equipmentMap, vendorMap]);

  // Base non-time, non-building filtered subset for building comparison chart & source counts
  const attributeFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRecords.filter((row) => {
      if (serviceGroupFilter !== 'all' && row.serviceGroup !== serviceGroupFilter) return false;
      if (statusFilter !== 'all' && row.statusGroup !== statusFilter) return false;
      if (priorityFilter !== 'all') {
        if (row.source === 'pm' || row.priority !== priorityFilter) return false;
      }
      if (q && !row.searchText.includes(q)) return false;
      return true;
    });
  }, [allRecords, serviceGroupFilter, statusFilter, priorityFilter, searchQuery]);

  // Source-filtered records matching time & location
  const sourceCounts = useMemo(() => {
    let cm = 0;
    let pm = 0;
    for (const row of attributeFiltered) {
      if (!matchesTimeScope(row, timeMode, targetDate, targetMonth, dateBasis)) continue;
      if (buildingFilter !== 'all' && row.buildingName !== buildingFilter) continue;
      if (floorFilter !== 'all' && row.floorLabel !== floorFilter) continue;
      if (row.source === 'cm') cm += 1;
      else pm += 1;
    }
    return { cm, pm, all: cm + pm };
  }, [attributeFiltered, timeMode, targetDate, targetMonth, dateBasis, buildingFilter, floorFilter]);

  const applySource = (row: UnifiedHistoryRow) => {
    if (sourceMode === 'cm') return row.source === 'cm';
    if (sourceMode === 'pm') return row.source === 'pm';
    return true;
  };

  // Records filtered by EVERYTHING (source + time + building + floor + attributes)
  const filteredRows = useMemo(() => {
    return attributeFiltered.filter((row) => {
      if (!applySource(row)) return false;
      if (!matchesTimeScope(row, timeMode, targetDate, targetMonth, dateBasis)) return false;
      if (buildingFilter !== 'all' && row.buildingName !== buildingFilter) return false;
      if (floorFilter !== 'all' && row.floorLabel !== floorFilter) return false;
      return true;
    });
  }, [
    attributeFiltered,
    sourceMode,
    timeMode,
    targetDate,
    targetMonth,
    dateBasis,
    buildingFilter,
    floorFilter,
  ]);

  // KPI metrics
  const kpis = useMemo(() => {
    const total = filteredRows.length;
    const cmRows = filteredRows.filter((r) => r.source === 'cm');
    const pmRows = filteredRows.filter((r) => r.source === 'pm');
    const doneRows = filteredRows.filter((r) => r.statusGroup === 'done');
    const inProgressRows = filteredRows.filter((r) => r.statusGroup === 'in_progress');
    const pendingRows = filteredRows.filter((r) => r.statusGroup === 'pending');
    const urgentRows = cmRows.filter(
      (r) => r.priority === 'critical' || r.priority === 'high'
    );
    const cmCost = cmRows.reduce((s, r) => s + r.cost, 0);
    const pmCost = pmRows.reduce((s, r) => s + r.cost, 0);
    const totalCost = cmCost + pmCost;
    const completionPct = total > 0 ? Math.round((doneRows.length / total) * 100) : null;

    const resolvable = cmRows
      .map((r) => r.resolutionDays)
      .filter((d): d is number => d !== null);
    const avgResolutionDays =
      resolvable.length > 0
        ? Math.round((resolvable.reduce((s, d) => s + d, 0) / resolvable.length) * 10) / 10
        : null;

    return {
      total,
      cmCount: cmRows.length,
      pmCount: pmRows.length,
      doneCount: doneRows.length,
      inProgressCount: inProgressRows.length,
      pendingCount: pendingRows.length,
      urgentCount: urgentRows.length,
      criticalCount: cmRows.filter((r) => r.priority === 'critical').length,
      cmCost,
      pmCost,
      totalCost,
      completionPct,
      avgResolutionDays,
      resolvableCount: resolvable.length,
    };
  }, [filteredRows]);

  // Trend Chart Data:
  // - day mode: shows the selected day's month (daily bars) and highlights the selected day
  // - month mode: shows daily bars for the selected month
  // - all mode: shows monthly bars across all available records
  const trendData = useMemo(() => {
    const scopeRows = attributeFiltered.filter((row) => {
      if (!applySource(row)) return false;
      if (buildingFilter !== 'all' && row.buildingName !== buildingFilter) return false;
      if (floorFilter !== 'all' && row.floorLabel !== floorFilter) return false;
      return true;
    });

    if (timeMode === 'month' || timeMode === 'day') {
      const monthKey = timeMode === 'day' ? targetDate.slice(0, 7) || thisMonth : targetMonth;
      const daysCount = getDaysInMonth(monthKey);
      const buckets = Array.from({ length: daysCount }, (_, idx) => {
        const dayStr = String(idx + 1).padStart(2, '0');
        const iso = `${monthKey}-${dayStr}`;
        return {
          key: iso,
          label: dayStr,
          fullLabel: formatThaiDate(iso),
          count: 0,
          cost: 0,
          done: 0,
          active: 0,
          isSelected: timeMode === 'day' && iso === targetDate,
        };
      });
      const byDay = new Map(buckets.map((b) => [b.key, b]));

      for (const row of scopeRows) {
        const anchor = resolveAnchorDate(row, dateBasis);
        if (!anchor || !anchor.startsWith(monthKey)) continue;
        const bucket = byDay.get(anchor);
        if (!bucket) continue;
        bucket.count += 1;
        bucket.cost += row.cost;
        if (row.statusGroup === 'done') bucket.done += 1;
        else bucket.active += 1;
      }
      return {
        mode: 'daily' as const,
        monthKey,
        items: buckets,
      };
    }

    // All time -> aggregate by month YYYY-MM
    const map = new Map<
      string,
      {
        key: string;
        label: string;
        fullLabel: string;
        count: number;
        cost: number;
        done: number;
        active: number;
        isSelected: boolean;
      }
    >();

    for (const row of scopeRows) {
      const anchor = resolveAnchorDate(row, dateBasis);
      const ym = anchor ? anchor.slice(0, 7) : '';
      if (!ym || ym.length !== 7) continue;
      let bucket = map.get(ym);
      if (!bucket) {
        bucket = {
          key: ym,
          label: formatThaiMonthLabel(ym, true),
          fullLabel: formatThaiMonthLabel(ym, false),
          count: 0,
          cost: 0,
          done: 0,
          active: 0,
          isSelected: false,
        };
        map.set(ym, bucket);
      }
      bucket.count += 1;
      bucket.cost += row.cost;
      if (row.statusGroup === 'done') bucket.done += 1;
      else bucket.active += 1;
    }

    const items = Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
    return {
      mode: 'monthly' as const,
      monthKey: '',
      items,
    };
  }, [
    attributeFiltered,
    sourceMode,
    timeMode,
    targetDate,
    targetMonth,
    thisMonth,
    dateBasis,
    buildingFilter,
    floorFilter,
  ]);

  // Building Breakdown Chart Data (respects time filter, ignores buildingFilter so users can compare & click!)
  const buildingBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { name: string; count: number; cost: number; active: number; done: number }
    >();

    for (const row of attributeFiltered) {
      if (!applySource(row)) continue;
      if (!matchesTimeScope(row, timeMode, targetDate, targetMonth, dateBasis)) continue;
      const key = row.buildingName || 'ไม่ระบุอาคาร';
      let item = map.get(key);
      if (!item) {
        item = { name: key, count: 0, cost: 0, active: 0, done: 0 };
        map.set(key, item);
      }
      item.count += 1;
      item.cost += row.cost;
      if (row.statusGroup === 'done') item.done += 1;
      else item.active += 1;
    }

    return Array.from(map.values())
      .sort((a, b) =>
        chartMetric === 'cost' ? b.cost - a.cost || b.count - a.count : b.count - a.count || b.cost - a.cost
      )
      .slice(0, 8)
      .map((item) => ({
        ...item,
        shortName: item.name.length > 22 ? `${item.name.slice(0, 20)}…` : item.name,
        isSelected: buildingFilter === item.name,
      }));
  }, [
    attributeFiltered,
    sourceMode,
    timeMode,
    targetDate,
    targetMonth,
    dateBasis,
    chartMetric,
    buildingFilter,
  ]);

  // Status & Priority breakdown for the filtered view
  const priorityBreakdown = useMemo(() => {
    const counts: Record<CmPriority, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const row of filteredRows) {
      if (row.source === 'cm' && row.priority !== 'pm') {
        counts[row.priority] += 1;
      }
    }
    return [
      { key: 'critical', label: 'วิกฤต', count: counts.critical, barClass: 'bg-red-600' },
      { key: 'high', label: 'เร่งด่วน', count: counts.high, barClass: 'bg-amber-500' },
      { key: 'medium', label: 'ปานกลาง', count: counts.medium, barClass: 'bg-blue-600' },
      { key: 'low', label: 'ปกติ', count: counts.low, barClass: 'bg-slate-400' },
    ];
  }, [filteredRows]);

  const hasActiveFilters =
    buildingFilter !== 'all' ||
    floorFilter !== 'all' ||
    serviceGroupFilter !== 'all' ||
    statusFilter !== 'all' ||
    priorityFilter !== 'all' ||
    searchQuery.trim() !== '' ||
    dateBasis !== 'any';

  const resetFilters = () => {
    setBuildingFilter('all');
    setFloorFilter('all');
    setServiceGroupFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setSearchQuery('');
    setDateBasis('any');
  };

  const scopeLabelText = useMemo(() => {
    if (timeMode === 'day') return `วันที่ ${formatThaiDate(targetDate)}`;
    if (timeMode === 'month') return `เดือน ${formatThaiMonthLabel(targetMonth, false)}`;
    return 'ข้อมูลทั้งหมด';
  }, [timeMode, targetDate, targetMonth]);

  const handleExportCsv = () => {
    const scopeSuffix =
      timeMode === 'day' ? targetDate : timeMode === 'month' ? targetMonth : 'all';
    const headers = [
      'ประเภทงาน',
      'รหัสอ้างอิง',
      'หมวดแอร์',
      'หัวข้อปัญหา / รายการบำรุงรักษา',
      'อาคาร',
      'ชั้น',
      'ห้อง / แผนก',
      'อุปกรณ์',
      'ความเร่งด่วน',
      'สถานะ',
      'วันที่แจ้ง / กำหนดการ',
      'วันที่แล้วเสร็จ',
      'ระยะเวลาซ่อม (วัน)',
      'ผู้แจ้ง / แหล่งที่มา',
      'ผู้รับผิดชอบ / ช่างผู้ซ่อม',
      'บริษัทผู้ดูแล',
      'สาเหตุ',
      'การแก้ไข / ผลการดำเนินงาน',
      'อะไหล่ที่ใช้',
      'ค่าใช้จ่าย (บาท)',
    ];
    const rows = filteredRows.map((r) => [
      r.source === 'cm' ? 'ซ่อมแก้ไข (CM)' : 'บำรุงรักษา (PM)',
      r.code,
      AC_SERVICE_GROUP_SHORT_LABELS[r.serviceGroup],
      r.title,
      r.buildingName,
      r.floorLabel,
      r.roomOrArea,
      r.equipmentName,
      r.priorityLabel,
      r.statusLabel,
      r.reportedDate ? formatThaiDate(r.reportedDate) : '-',
      r.resolvedDate ? formatThaiDate(r.resolvedDate) : '-',
      r.resolutionDays !== null ? r.resolutionDays : '-',
      r.reporterName,
      r.performerName,
      r.vendorName,
      r.rootCause || '-',
      r.repairAction || '-',
      r.partsUsed || '-',
      r.cost,
    ]);
    exportCsvWithBom(`SurinHospital-RepairHistory-${scopeSuffix}.csv`, headers, rows);
  };

  const renderToneText = (tone: UnifiedHistoryRow['statusTone'], label: string) => {
    const cls =
      tone === 'emerald'
        ? 'text-emerald-700'
        : tone === 'red'
          ? 'text-red-700'
          : tone === 'blue'
            ? 'text-blue-700'
            : 'text-amber-700';
    return <span className={`text-xs font-semibold whitespace-nowrap ${cls}`}>{label}</span>;
  };

  const handleOpenEquipmentHistory = (equipmentId: string) => {
    if (!equipmentId) return;
    const eq = equipmentMap.get(equipmentId);
    if (eq) setHistoryEquipment(eq);
  };

  const axisColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? '#23314d' : '#e2e8f0';
  const primaryBarColor = isDark ? '#14b8a6' : '#0f766e';
  const mutedBarColor = isDark ? '#334569' : '#94a3b8';
  const selectedBarColor = '#d97706';

  const tooltipStyle = {
    backgroundColor: isDark ? '#0f172a' : '#ffffff',
    borderColor: isDark ? '#334569' : '#cbd5e1',
    color: isDark ? '#f1f5f9' : '#0f172a',
    borderRadius: '8px',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      {/* Print-Only Header */}
      <div className="hidden print-only border-b-2 border-slate-900 pb-4 mb-6">
        <p className="text-sm font-semibold">
          โรงพยาบาลสุรินทร์ · กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์
        </p>
        <h1 className="text-xl font-bold mt-1">
          แดชบอร์ดสรุปการซ่อมและประวัติการซ่อมระบบปรับอากาศ
        </h1>
        <p className="text-xs text-slate-600 mt-1 font-mono">
          ช่วงเวลา: {scopeLabelText}
          {buildingFilter !== 'all' ? ` · ${buildingFilter}` : ' · ทุกอาคาร'}
          {floorFilter !== 'all' ? ` · ${floorFilter}` : ''} · พิมพ์เมื่อ {formatThaiDate(today)}
        </p>
      </div>

      {/* Page Heading & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 no-print">
        <div>
          <p className="text-xs font-medium text-teal-700">
            บริหารงานซ่อมและประวัติการบำรุงรักษา · โรงพยาบาลสุรินทร์
          </p>
          <h2 className="text-xl sm:text-2xl font-semibold text-slate-900 mt-0.5">
            แดชบอร์ดการซ่อมและประวัติการซ่อม
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            แสดงภาพรวมงานซ่อม แนวโน้มรายวัน/รายเดือน และประวัติย้อนหลังแยกตามอาคาร · {scopeLabelText}
            {buildingFilter !== 'all' ? ` · ${buildingFilter}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>ส่งออก Excel (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>พิมพ์ / PDF</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('cm')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5 shrink-0" />
            <span>ไปหน้าแจ้งซ่อม CM</span>
          </button>
        </div>
      </div>

      {/* Primary Filter Bar: Day / Month / All + Building + Floor + Record Source */}
      <section
        aria-label="ตัวกรองวัน เดือน และอาคาร"
        className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4 no-print"
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Time Scope Segmented Control & Pickers */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="เลือกรูปแบบช่วงเวลา"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              {(
                [
                  { id: 'day', label: 'รายวัน' },
                  { id: 'month', label: 'รายเดือน' },
                  { id: 'all', label: 'ทั้งหมด' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTimeMode(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    timeMode === tab.id
                      ? 'bg-white text-teal-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {timeMode === 'day' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative">
                  <CalendarDays className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value || today)}
                    aria-label="เลือกวันที่"
                    className="pl-8 pr-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setTargetDate(today)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    targetDate === today
                      ? 'border-teal-600 text-teal-700 bg-teal-50 font-medium'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  วันนี้
                </button>
                <button
                  type="button"
                  onClick={() => setTargetDate(yesterday)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    targetDate === yesterday
                      ? 'border-teal-600 text-teal-700 bg-teal-50 font-medium'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  เมื่อวาน
                </button>
              </div>
            )}

            {timeMode === 'month' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="month"
                  value={targetMonth}
                  onChange={(e) => setTargetMonth(e.target.value || thisMonth)}
                  aria-label="เลือกเดือน"
                  className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
                />
                <button
                  type="button"
                  onClick={() => setTargetMonth(thisMonth)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    targetMonth === thisMonth
                      ? 'border-teal-600 text-teal-700 bg-teal-50 font-medium'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  เดือนนี้
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMonth(prevMonth)}
                  className={`px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                    targetMonth === prevMonth
                      ? 'border-teal-600 text-teal-700 bg-teal-50 font-medium'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  เดือนก่อน
                </button>
              </div>
            )}
          </div>

          {/* Record Source Toggle (CM / CM+PM / PM) */}
          <div
            role="group"
            aria-label="เลือกประเภทประวัติ"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start xl:self-auto overflow-x-auto max-w-full"
          >
            {(
              [
                { id: 'cm', label: `งานซ่อม CM (${sourceCounts.cm})` },
                { id: 'all', label: `รวม PM เสร็จ (${sourceCounts.all})` },
                { id: 'pm', label: `เฉพาะ PM (${sourceCounts.pm})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceMode(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                  sourceMode === opt.id
                    ? 'bg-white text-teal-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Secondary Attribute Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-7 gap-2.5 pt-3 border-t border-slate-100">
          <div className="relative xl:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาเลขใบงาน / อาการ / อุปกรณ์ / ช่าง / บริษัท..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <select
            value={buildingFilter}
            onChange={(e) => {
              setBuildingFilter(e.target.value);
              setFloorFilter('all');
            }}
            aria-label="กรองตามอาคาร"
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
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
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">ทุกชั้น</option>
            {availableFloors.map((fl) => (
              <option key={fl} value={fl}>
                {fl}
              </option>
            ))}
          </select>

          <select
            value={dateBasis}
            onChange={(e) => setDateBasis(e.target.value as DateBasisMode)}
            aria-label="เกณฑ์วันที่ที่ใช้กรอง"
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="any">วันแจ้งหรือวันเสร็จ</option>
            <option value="reported">เฉพาะวันแจ้งซ่อม/กำหนด</option>
            <option value="resolved">เฉพาะวันซ่อมเสร็จ</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusGroupFilter)}
            aria-label="กรองตามสถานะงาน"
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">ทุกสถานะ</option>
            <option value="pending">เปิดใบงาน / รอมอบหมาย</option>
            <option value="in_progress">กำลังดำเนินการ</option>
            <option value="done">เสร็จสิ้น / ปิดงาน</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as 'all' | CmPriority)}
              aria-label="กรองตามระดับความเร่งด่วน"
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            >
              <option value="all">ทุกระดับความเร่งด่วน</option>
              <option value="critical">วิกฤต</option>
              <option value="high">เร่งด่วน</option>
              <option value="medium">ปานกลาง</option>
              <option value="low">ปกติ</option>
            </select>
          </div>
        </div>

        {/* Service Group & Active Reset Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-slate-500">
            <span>หมวดแอร์:</span>
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'specialized', label: 'เฉพาะทาง (OR/แรงดัน)' },
                { id: 'general', label: 'แอร์ทั่วไป' },
              ] as const
            ).map((grp) => (
              <button
                key={grp.id}
                type="button"
                onClick={() => setServiceGroupFilter(grp.id)}
                className={`px-2 py-0.5 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  serviceGroupFilter === grp.id
                    ? 'bg-teal-50 text-teal-700 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {grp.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums text-slate-500">
              พบ {filteredRows.length} รายการ
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 shrink-0" />
                <span>ล้างตัวกรอง</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section
        aria-label="สรุปตัวเลขงานซ่อม"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {sourceMode === 'pm'
              ? 'รายการ PM เสร็จสิ้น'
              : sourceMode === 'all'
                ? 'รายการซ่อมและ PM รวม'
                : 'งานแจ้งซ่อม (CM) ทั้งหมด'}
          </p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold font-mono tabular-nums text-slate-900">
              {kpis.total}
            </span>
            <span className="text-xs text-slate-500">รายการ</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            ค้าง {kpis.pendingCount + kpis.inProgressCount} · เสร็จแล้ว {kpis.doneCount}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">อัตราซ่อมเสร็จ / ปิดงาน</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-semibold font-mono tabular-nums text-emerald-700">
              {kpis.completionPct !== null ? `${kpis.completionPct}%` : '--'}
            </span>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {kpis.doneCount}/{kpis.total}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            กำลังดำเนินการ {kpis.inProgressCount} · รอดำเนินการ {kpis.pendingCount}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">ค่าใช้จ่ายรวมในช่วงเวลา</p>
          <div className="mt-2 flex items-baseline gap-1.5 min-w-0">
            <span className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-slate-900 truncate">
              {kpis.totalCost.toLocaleString('th-TH', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-xs text-slate-500 shrink-0">บาท</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums truncate">
            {sourceMode === 'all'
              ? `CM ${formatCurrencyTHB(kpis.cmCost)} · PM ${formatCurrencyTHB(kpis.pmCost)}`
              : sourceMode === 'cm'
                ? `เฉลี่ย/ใบงาน ${kpis.cmCount > 0 ? formatCurrencyTHB(Math.round(kpis.cmCost / kpis.cmCount)) : '0 บาท'}`
                : `เฉลี่ย/รอบ ${kpis.pmCount > 0 ? formatCurrencyTHB(Math.round(kpis.pmCost / kpis.pmCount)) : '0 บาท'}`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">งานเร่งด่วน/วิกฤต · เวลาเฉลี่ย</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-3xl font-semibold font-mono tabular-nums ${
                kpis.criticalCount > 0
                  ? 'text-red-700'
                  : kpis.urgentCount > 0
                    ? 'text-amber-700'
                    : 'text-slate-900'
              }`}
            >
              {kpis.urgentCount}
            </span>
            <span className="text-xs text-slate-500">
              งานด่วน{kpis.criticalCount > 0 ? ` (วิกฤต ${kpis.criticalCount})` : ''}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            เวลาปิดงานเฉลี่ย{' '}
            {kpis.avgResolutionDays !== null ? `${kpis.avgResolutionDays} วัน` : 'ยังไม่มีข้อมูล'}
          </p>
        </div>
      </section>

      {/* Interactive Analytics Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch print-break-inside-avoid">
        {/* Left 2/3: Trend Chart (Daily or Monthly) */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-900">
                {trendData.mode === 'daily'
                  ? `แนวโน้มรายวัน · เดือน ${formatThaiMonthLabel(trendData.monthKey, false)}`
                  : 'แนวโน้มการซ่อมรายเดือน (ข้อมูลทั้งหมด)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {trendData.mode === 'daily'
                  ? 'คลิกที่แท่งกราฟเพื่อกรองดูข้อมูลเฉพาะวันนั้นได้ทันที'
                  : 'คลิกที่แท่งกราฟเพื่อเจาะลึกดูข้อมูลรายเดือนนั้น'}
              </p>
            </div>
            <div
              role="group"
              aria-label="เลือกหน่วยแสดงกราฟ"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto shrink-0 no-print"
            >
              <button
                type="button"
                onClick={() => setChartMetric('count')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  chartMetric === 'count'
                    ? 'bg-white text-teal-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                จำนวนงาน
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('cost')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  chartMetric === 'cost'
                    ? 'bg-white text-teal-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                ค่าใช้จ่าย (บาท)
              </button>
            </div>
          </div>

          <div className="h-[260px] w-full mt-auto">
            {trendData.items.length === 0 ||
            trendData.items.every((d) => (chartMetric === 'cost' ? d.cost === 0 : d.count === 0)) ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                ไม่มีข้อมูล{chartMetric === 'cost' ? 'ค่าใช้จ่าย' : 'งานซ่อม'}ในช่วงเวลานี้
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={trendData.items}
                  margin={{ top: 8, right: 8, left: chartMetric === 'cost' ? 8 : -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    interval={trendData.mode === 'daily' ? 1 : 0}
                  />
                  <YAxis
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    tickFormatter={(v: number) =>
                      chartMetric === 'cost'
                        ? v >= 1000
                          ? `${(v / 1000).toFixed(0)}k`
                          : String(v)
                        : String(v)
                    }
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullLabel || ''
                    }
                    formatter={(value: unknown) => {
                      const num = Number(value || 0);
                      return chartMetric === 'cost'
                        ? [formatCurrencyTHB(num), 'ค่าใช้จ่าย']
                        : [`${num} รายการ`, 'จำนวนงาน'];
                    }}
                  />
                  <Bar
                    dataKey={chartMetric}
                    radius={[4, 4, 0, 0]}
                    cursor="pointer"
                    onClick={(data) => {
                      const entry = data as
                        | { key?: string; payload?: { key?: string } }
                        | undefined;
                      const clickedKey = entry?.key || entry?.payload?.key;
                      if (!clickedKey) return;
                      if (trendData.mode === 'daily') {
                        setTimeMode('day');
                        setTargetDate(clickedKey);
                      } else {
                        setTimeMode('month');
                        setTargetMonth(clickedKey);
                      }
                    }}
                  >
                    {trendData.items.map((entry) => (
                      <Cell
                        key={entry.key}
                        fill={
                          entry.isSelected
                            ? selectedBarColor
                            : timeMode === 'day'
                              ? mutedBarColor
                              : primaryBarColor
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Right 1/3: Building Breakdown */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-900">แยกตามอาคาร</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                คลิกชื่ออาคารเพื่อกรองหรือยกเลิกการกรอง
              </p>
            </div>
            {buildingFilter !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setBuildingFilter('all');
                  setFloorFilter('all');
                }}
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0 no-print cursor-pointer"
              >
                ดูทุกอาคาร
              </button>
            )}
          </div>

          {buildingBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 py-8">
              ไม่มีข้อมูลงานซ่อมในขอบเขตนี้
            </div>
          ) : (
            <div className="space-y-3 flex-1 overflow-y-auto">
              {(() => {
                const maxVal = Math.max(
                  ...buildingBreakdown.map((b) => (chartMetric === 'cost' ? b.cost : b.count)),
                  1
                );
                return buildingBreakdown.map((b) => {
                  const val = chartMetric === 'cost' ? b.cost : b.count;
                  const pct = Math.max(val > 0 ? 4 : 0, Math.round((val / maxVal) * 100));
                  return (
                    <button
                      key={b.name}
                      type="button"
                      onClick={() => {
                        if (buildingFilter === b.name) {
                          setBuildingFilter('all');
                          setFloorFilter('all');
                        } else {
                          setBuildingFilter(b.name);
                          setFloorFilter('all');
                        }
                      }}
                      className={`w-full text-left group rounded-lg px-2 py-1.5 -mx-2 transition-colors cursor-pointer ${
                        b.isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={`truncate font-medium ${
                            b.isSelected ? 'text-teal-700' : 'text-slate-800'
                          }`}
                          title={b.name}
                        >
                          {b.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 shrink-0">
                          {chartMetric === 'cost'
                            ? formatCurrencyTHB(b.cost)
                            : `${b.count} รายการ`}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-colors ${
                            b.isSelected ? 'bg-amber-500' : 'bg-teal-600'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                        ค้าง {b.active} · เสร็จ {b.done}
                        {chartMetric === 'count' && b.cost > 0
                          ? ` · ${formatCurrencyTHB(b.cost)}`
                          : ''}
                      </p>
                    </button>
                  );
                });
              })()}
            </div>
          )}
        </div>
      </section>

      {/* Priority Breakdown Strip (shown for CM-inclusive modes) */}
      {sourceMode !== 'pm' && kpis.cmCount > 0 && (
        <section
          aria-label="สรุประดับความเร่งด่วนงานซ่อม CM"
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 print-break-inside-avoid"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-semibold text-slate-900">
              สัดส่วนความเร่งด่วนงานซ่อม CM ({kpis.cmCount} ใบงาน)
            </h3>
            <span className="text-xs text-slate-500">
              คลิกเพื่อกรองตามระดับความเร่งด่วน
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {priorityBreakdown.map((item) => {
              const pct = kpis.cmCount > 0 ? Math.round((item.count / kpis.cmCount) * 100) : 0;
              const active = priorityFilter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    setPriorityFilter(active ? 'all' : (item.key as CmPriority))
                  }
                  className={`text-left rounded-lg p-3 border transition-colors cursor-pointer ${
                    active
                      ? 'border-teal-600 bg-teal-50/60'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">{item.label}</span>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {pct}%
                    </span>
                  </div>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {item.count}
                  </p>
                  <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${item.barClass}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Repair History Table / Card / Detail Section */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              ประวัติการซ่อมและการดำเนินงาน
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              แสดง {filteredRows.length} รายการ · {scopeLabelText}
              {buildingFilter !== 'all' ? ` · ${buildingFilter}` : ' · ทุกอาคาร'}
              {floorFilter !== 'all' ? ` · ${floorFilter}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto no-print">
            <ViewModeSwitcher value={viewMode} onChange={setViewMode} />
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="px-6 py-14 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              ไม่พบรายการซ่อมหรือประวัติที่ตรงกับตัวกรอง
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              ลองเปลี่ยนช่วงเวลาเป็นเดือนอื่น หรือเลือก &ldquo;ทั้งหมด&rdquo; เพื่อดูประวัติการซ่อมย้อนหลังทั้งหมดในระบบ
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1 no-print">
              {timeMode !== 'all' && (
                <button
                  type="button"
                  onClick={() => setTimeMode('all')}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
                >
                  ดูประวัติทั้งหมด
                </button>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ล้างตัวกรอง
                </button>
              )}
            </div>
          </div>
        ) : viewMode === 'table' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">วันที่ / รหัสงาน</th>
                  <th className="py-3 px-4">อาการ / รายการดำเนินงาน</th>
                  <th className="py-3 px-4">อาคาร · ชั้น · พื้นที่</th>
                  <th className="py-3 px-4">ผู้ดำเนินการ / บริษัท</th>
                  <th className="py-3 px-4 whitespace-nowrap">สถานะ · ความเร่งด่วน</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">ค่าใช้จ่าย</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap no-print">ดูเพิ่มเติม</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredRows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-slate-900">
                        {row.code}
                      </p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                        {row.reportedDate
                          ? `แจ้ง ${formatThaiDate(row.reportedDate)}`
                          : 'ไม่ระบุวันแจ้ง'}
                      </p>
                      {row.resolvedDate && (
                        <p className="text-[11px] text-emerald-700 font-mono tabular-nums mt-0.5">
                          เสร็จ {formatThaiDate(row.resolvedDate)}
                          {row.resolutionDays !== null ? ` (${row.resolutionDays} วัน)` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top min-w-[220px] max-w-[340px]">
                      <p className="text-xs text-slate-500">
                        {row.source === 'cm' ? 'ซ่อมแก้ไข CM' : 'บำรุงรักษา PM'} ·{' '}
                        {AC_SERVICE_GROUP_SHORT_LABELS[row.serviceGroup]}
                      </p>
                      <p className="font-medium text-slate-900 mt-0.5">{row.title}</p>
                      {(row.repairAction || row.rootCause) && (
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                          {row.rootCause ? `สาเหตุ: ${row.rootCause}` : ''}
                          {row.rootCause && row.repairAction ? ' · ' : ''}
                          {row.repairAction ? `แก้ไข: ${row.repairAction}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top text-xs text-slate-700 min-w-[160px]">
                      <p className="font-medium text-slate-900">{row.buildingName}</p>
                      <p className="text-slate-500 mt-0.5">
                        {row.floorLabel} · {row.roomOrArea}
                      </p>
                      {row.equipmentName && row.equipmentName !== '-' && (
                        <p className="text-slate-500 mt-0.5 truncate max-w-[200px]">
                          {row.equipmentName}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 align-top text-xs text-slate-600 whitespace-nowrap">
                      <p className="text-slate-800">{row.performerName}</p>
                      <p className="text-slate-500 mt-0.5 truncate max-w-[180px]">
                        {row.vendorName}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <div className="flex flex-col gap-0.5">
                        {renderToneText(row.statusTone, row.statusLabel)}
                        <span className="text-[11px] text-slate-500">
                          ระดับ: {row.priorityLabel}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-xs font-semibold text-slate-900">
                        {row.cost > 0 ? formatCurrencyTHB(row.cost) : '-'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top text-right whitespace-nowrap no-print">
                      {row.equipmentId && equipmentMap.has(row.equipmentId) ? (
                        <button
                          type="button"
                          onClick={() => handleOpenEquipmentHistory(row.equipmentId)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5 shrink-0" />
                          <span>ประวัติเครื่อง</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onNavigate(row.source === 'cm' ? 'cm' : 'pm')}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap cursor-pointer"
                        >
                          <span>เปิดดู</span>
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : viewMode === 'card' ? (
          <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
            {filteredRows.map((row) => (
              <div
                key={row.id}
                className="border border-slate-200 rounded-xl p-4 bg-white flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-teal-700">
                      {row.code}
                    </span>
                    {renderToneText(row.statusTone, row.statusLabel)}
                  </div>
                  <p className="text-sm font-semibold text-slate-900 leading-snug">
                    {row.title}
                  </p>
                  <p className="text-xs text-slate-500">
                    {row.source === 'cm' ? 'ซ่อมแก้ไข CM' : 'บำรุงรักษา PM'} · ระดับ{' '}
                    {row.priorityLabel}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {row.buildingName} · {row.floorLabel} · {row.roomOrArea}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="font-mono tabular-nums">
                      แจ้ง {row.reportedDate ? formatThaiDate(row.reportedDate) : '-'}
                      {row.resolvedDate ? ` · เสร็จ ${formatThaiDate(row.resolvedDate)}` : ''}
                    </span>
                  </div>
                  <p className="text-slate-500 truncate">
                    ผู้ดำเนินการ: {row.performerName} · {row.vendorName}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {row.cost > 0 ? formatCurrencyTHB(row.cost) : 'ไม่มีค่าใช้จ่าย'}
                  </span>
                  {row.equipmentId && equipmentMap.has(row.equipmentId) ? (
                    <button
                      type="button"
                      onClick={() => handleOpenEquipmentHistory(row.equipmentId)}
                      className="inline-flex items-center gap-1 font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap no-print cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 shrink-0" />
                      <span>ประวัติเครื่อง</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate(row.source === 'cm' ? 'cm' : 'pm')}
                      className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap no-print cursor-pointer"
                    >
                      <span>เปิดดู</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredRows.map((row) => (
              <div key={row.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-teal-700">{row.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>{row.source === 'cm' ? 'ซ่อมแก้ไข CM' : 'บำรุงรักษา PM'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{AC_SERVICE_GROUP_SHORT_LABELS[row.serviceGroup]}</span>
                      <span aria-hidden="true">·</span>
                      <span>ระดับ {row.priorityLabel}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900">{row.title}</h4>
                    {row.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{row.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {renderToneText(row.statusTone, row.statusLabel)}
                    <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {row.cost > 0 ? formatCurrencyTHB(row.cost) : '-'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-slate-50/70 rounded-lg p-3 border border-slate-100">
                  <div>
                    <p className="text-slate-500">สถานที่และอุปกรณ์</p>
                    <p className="text-slate-900 font-medium mt-0.5">
                      {row.buildingName} · {row.floorLabel}
                    </p>
                    <p className="text-slate-600 mt-0.5">
                      {row.roomOrArea}
                      {row.equipmentName && row.equipmentName !== '-'
                        ? ` · ${row.equipmentName}`
                        : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">วันที่ดำเนินงาน</p>
                    <p className="text-slate-900 font-mono tabular-nums mt-0.5">
                      แจ้ง/กำหนด: {row.reportedDate ? formatThaiDate(row.reportedDate) : '-'}
                    </p>
                    <p className="text-slate-600 font-mono tabular-nums mt-0.5">
                      เสร็จสิ้น: {row.resolvedDate ? formatThaiDate(row.resolvedDate) : '-'}
                      {row.resolutionDays !== null ? ` (${row.resolutionDays} วัน)` : ''}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">ผู้รับผิดชอบและบริษัท</p>
                    <p className="text-slate-900 font-medium mt-0.5">{row.performerName}</p>
                    <p className="text-slate-600 mt-0.5">{row.vendorName}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">ผู้แจ้ง / แหล่งที่มา</p>
                    <p className="text-slate-900 mt-0.5">{row.reporterName}</p>
                    {row.partsUsed && (
                      <p className="text-slate-600 mt-0.5">อะไหล่: {row.partsUsed}</p>
                    )}
                  </div>
                </div>

                {(row.rootCause || row.repairAction) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    {row.rootCause && (
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-medium text-slate-700">สาเหตุ: </span>
                          <span className="text-slate-600">{row.rootCause}</span>
                        </div>
                      </div>
                    )}
                    {row.repairAction && (
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-medium text-slate-700">การแก้ไข: </span>
                          <span className="text-slate-600">{row.repairAction}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-1 no-print">
                  {row.equipmentId && equipmentMap.has(row.equipmentId) && (
                    <button
                      type="button"
                      onClick={() => handleOpenEquipmentHistory(row.equipmentId)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 shrink-0" />
                      <span>ดูประวัติเครื่องย้อนหลัง</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate(row.source === 'cm' ? 'cm' : 'pm')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap cursor-pointer"
                  >
                    <span>เปิดหน้า{row.source === 'cm' ? 'แจ้งซ่อม CM' : 'แผน PM'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Equipment History Modal */}
      {historyEquipment && (
        <EquipmentHistoryModal
          equipment={historyEquipment}
          rooms={rooms}
          pmPlans={pmPlans}
          cmTickets={cmTickets}
          inspections={inspections}
          alarms={alarms}
          onClose={() => setHistoryEquipment(null)}
        />
      )}
    </div>
  );
}
