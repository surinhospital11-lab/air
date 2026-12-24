import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Layers,
  Search,
  Square,
  X,
} from 'lucide-react';
import {
  CLEANING_PLAN_2570_CATALOG,
  CLEANING_PLAN_2570_TOTAL_BUDGET,
  type CleaningPlan2570CatalogItem,
  type CleaningPlan2570CategoryGroup,
} from '../lib/cleaningPlan2570Data';
import {
  exportCsvWithBom,
  formatCurrencyTHB,
  formatThaiDate,
  todayIsoDate,
} from '../lib/validation';
import type {
  CleaningPlan2570Record,
  CleaningPlan2570Status,
  MaintenanceVendor,
} from '../types/hvac';
import { ViewModeSwitcher, useViewMode } from './ViewModeSwitcher';

interface CleaningPlan2570ViewProps {
  records: CleaningPlan2570Record[];
  vendors: MaintenanceVendor[];
  defaultStaffName: string;
  canEdit: boolean;
  isAdmin: boolean;
  onUpdateItem: (
    planItemId: string,
    itemNo: number,
    updates: {
      status: CleaningPlan2570Status;
      completedDate?: string;
      checkedBy?: string;
      vendorName?: string;
      actualCost?: number;
      notes?: string;
    }
  ) => Promise<void>;
  onBatchUpdateItems: (
    targets: { id: string; itemNo: number; plannedAmount: number }[],
    updates: {
      status: CleaningPlan2570Status;
      completedDate?: string;
      checkedBy?: string;
      vendorName?: string;
      notes?: string;
    }
  ) => Promise<number>;
}

type GroupByMode = 'building' | 'department' | 'flat';

interface MergedPlanItem extends CleaningPlan2570CatalogItem {
  status: CleaningPlan2570Status;
  completedDate: string;
  checkedBy: string;
  vendorName: string;
  actualCost: number;
  notes: string;
}

const STATUS_LABELS: Record<CleaningPlan2570Status, string> = {
  pending: 'ยังไม่ล้าง',
  in_progress: 'กำลังดำเนินการ',
  completed: 'ล้างแล้ว',
  issue: 'ติดปัญหา',
};

const STATUS_TEXT_CLASS: Record<CleaningPlan2570Status, string> = {
  pending: 'text-slate-600',
  in_progress: 'text-amber-700 font-medium',
  completed: 'text-emerald-700 font-semibold',
  issue: 'text-rose-700 font-semibold',
};

export function CleaningPlan2570View({
  records,
  vendors,
  defaultStaffName,
  canEdit,
  isAdmin,
  onUpdateItem,
  onBatchUpdateItems,
}: CleaningPlan2570ViewProps) {
  const [viewMode, setViewMode] = useViewMode('cleaning_plan_2570', 'table');
  const [groupBy, setGroupBy] = useState<GroupByMode>('building');
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CleaningPlan2570Status>('all');
  const [roundFilter, setRoundFilter] = useState<'all' | number>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CleaningPlan2570CategoryGroup>('all');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [btuFilter, setBtuFilter] = useState<string>('all');

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [batchBusy, setBatchBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Edit modal state
  const [editingItem, setEditingItem] = useState<MergedPlanItem | null>(null);
  const [editStatus, setEditStatus] = useState<CleaningPlan2570Status>('completed');
  const [editDate, setEditDate] = useState(todayIsoDate());
  const [editCheckedBy, setEditCheckedBy] = useState(defaultStaffName);
  const [editVendorName, setEditVendorName] = useState('');
  const [editActualCost, setEditActualCost] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editSaving, setEditSaving] = useState(false);

  const recordMap = useMemo(() => {
    const map = new Map<string, CleaningPlan2570Record>();
    for (const r of records) {
      map.set(r.planItemId || r.id, r);
    }
    return map;
  }, [records]);

  const mergedItems = useMemo<MergedPlanItem[]>(() => {
    return CLEANING_PLAN_2570_CATALOG.map((item) => {
      const rec = recordMap.get(item.id);
      return {
        ...item,
        status: rec?.status || 'pending',
        completedDate: rec?.completedDate || '',
        checkedBy: rec?.checkedBy || '',
        vendorName: rec?.vendorName || '',
        actualCost: rec?.actualCost ?? 0,
        notes: rec?.notes || '',
      };
    });
  }, [recordMap]);

  const buildingOptions = useMemo(
    () => Array.from(new Set(CLEANING_PLAN_2570_CATALOG.map((i) => i.buildingName))).sort((a, b) => a.localeCompare(b, 'th')),
    []
  );
  const deptOptions = useMemo(
    () => Array.from(new Set(CLEANING_PLAN_2570_CATALOG.map((i) => i.department))).sort((a, b) => a.localeCompare(b, 'th')),
    []
  );
  const btuOptions = useMemo(
    () => Array.from(new Set(CLEANING_PLAN_2570_CATALOG.map((i) => i.btuRange))).sort((a, b) => a.localeCompare(b, 'th')),
    []
  );

  const overallStats = useMemo(() => {
    let completedCount = 0;
    let inProgressCount = 0;
    let issueCount = 0;
    let pendingCount = 0;
    let completedPlannedBudget = 0;
    let totalActualCost = 0;
    let totalUnitActions = 0;
    let completedUnitActions = 0;

    for (const item of mergedItems) {
      totalUnitActions += item.unitCount;
      if (item.status === 'completed') {
        completedCount += 1;
        completedPlannedBudget += item.plannedAmount;
        completedUnitActions += item.unitCount;
      } else if (item.status === 'in_progress') {
        inProgressCount += 1;
      } else if (item.status === 'issue') {
        issueCount += 1;
      } else {
        pendingCount += 1;
      }
      if (item.actualCost > 0) {
        totalActualCost += item.actualCost;
      }
    }

    const pct =
      mergedItems.length > 0 ? Math.round((completedCount / mergedItems.length) * 100) : 0;

    return {
      totalCount: mergedItems.length,
      completedCount,
      inProgressCount,
      issueCount,
      pendingCount,
      pct,
      completedPlannedBudget,
      totalActualCost,
      totalUnitActions,
      completedUnitActions,
    };
  }, [mergedItems]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return mergedItems.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (roundFilter !== 'all' && item.roundNumber !== roundFilter) return false;
      if (categoryFilter !== 'all' && item.categoryGroup !== categoryFilter) return false;
      if (buildingFilter !== 'all' && item.buildingName !== buildingFilter) return false;
      if (deptFilter !== 'all' && item.department !== deptFilter) return false;
      if (btuFilter !== 'all' && item.btuRange !== btuFilter) return false;
      if (q) {
        const haystack = [
          String(item.itemNo),
          item.id,
          item.department,
          item.buildingName,
          item.floorLabel,
          item.btuRange,
          item.acType,
          item.roundLabel,
          item.description,
          item.vendorName,
          item.checkedBy,
          item.notes,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    mergedItems,
    searchText,
    statusFilter,
    roundFilter,
    categoryFilter,
    buildingFilter,
    deptFilter,
    btuFilter,
  ]);

  const filteredTotals = useMemo(() => {
    let plannedSum = 0;
    let unitSum = 0;
    let doneCount = 0;
    for (const item of filteredItems) {
      plannedSum += item.plannedAmount;
      unitSum += item.unitCount;
      if (item.status === 'completed') doneCount += 1;
    }
    return { plannedSum, unitSum, doneCount };
  }, [filteredItems]);

  const groupedSections = useMemo(() => {
    if (groupBy === 'flat') {
      return [
        {
          key: 'all',
          title: 'รายการตามแผนล้างแอร์ประจำปีงบประมาณ 2570 ทั้งหมด',
          items: filteredItems,
          completedCount: filteredTotals.doneCount,
          plannedTotal: filteredTotals.plannedSum,
          unitTotal: filteredTotals.unitSum,
        },
      ];
    }

    const groups = new Map<
      string,
      {
        key: string;
        title: string;
        items: MergedPlanItem[];
        completedCount: number;
        plannedTotal: number;
        unitTotal: number;
      }
    >();

    for (const item of filteredItems) {
      const key = groupBy === 'building' ? item.buildingName : item.department;
      let grp = groups.get(key);
      if (!grp) {
        grp = {
          key,
          title: key,
          items: [],
          completedCount: 0,
          plannedTotal: 0,
          unitTotal: 0,
        };
        groups.set(key, grp);
      }
      grp.items.push(item);
      if (item.status === 'completed') grp.completedCount += 1;
      grp.plannedTotal += item.plannedAmount;
      grp.unitTotal += item.unitCount;
    }

    return Array.from(groups.values());
  }, [filteredItems, filteredTotals, groupBy]);

  const canModifyItem = (item: MergedPlanItem) => {
    if (!canEdit) return false;
    if (isAdmin) return true;
    return item.status !== 'completed';
  };

  const toggleGroupCollapsed = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleSelectItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectGroup = (items: MergedPlanItem[]) => {
    const selectable = items.filter(canModifyItem).map((i) => i.id);
    if (selectable.length === 0) return;
    const allSelected = selectable.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of selectable) {
        if (allSelected) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };

  const handleQuickComplete = async (item: MergedPlanItem) => {
    if (!canModifyItem(item)) return;
    setActionError(null);
    setActionNotice(null);
    setBusyId(item.id);
    try {
      const nextStatus: CleaningPlan2570Status =
        item.status === 'completed' && isAdmin ? 'pending' : 'completed';
      await onUpdateItem(item.id, item.itemNo, {
        status: nextStatus,
        completedDate: nextStatus === 'completed' ? item.completedDate || todayIsoDate() : '',
        checkedBy: nextStatus === 'completed' ? item.checkedBy || defaultStaffName : '',
        vendorName: item.vendorName,
        actualCost:
          nextStatus === 'completed'
            ? item.actualCost > 0
              ? item.actualCost
              : item.plannedAmount
            : item.actualCost,
        notes: item.notes,
      });
      setActionNotice(
        nextStatus === 'completed'
          ? `บันทึกรายการ #${item.itemNo} (${item.buildingName}) เป็น "ล้างแล้ว" เรียบร้อย`
          : `ย้อนสถานะรายการ #${item.itemNo} เป็น "ยังไม่ล้าง" เรียบร้อย`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'ไม่สามารถบันทึกสถานะได้');
    } finally {
      setBusyId(null);
    }
  };

  const handleBatchAction = async (
    targetItems: MergedPlanItem[],
    status: CleaningPlan2570Status,
    contextLabel?: string
  ) => {
    const eligible = targetItems.filter((item) => {
      if (!canModifyItem(item)) return false;
      return item.status !== status;
    });
    if (eligible.length === 0) {
      setActionNotice('ไม่มีรายการที่ต้องอัปเดตสถานะในกลุ่มที่เลือก');
      return;
    }
    setActionError(null);
    setActionNotice(null);
    setBatchBusy(true);
    try {
      const count = await onBatchUpdateItems(
        eligible.map((i) => ({ id: i.id, itemNo: i.itemNo, plannedAmount: i.plannedAmount })),
        {
          status,
          completedDate: status === 'completed' ? todayIsoDate() : undefined,
          checkedBy: status === 'completed' ? defaultStaffName : undefined,
        }
      );
      setSelectedIds(new Set());
      setActionNotice(
        `${contextLabel ? `${contextLabel}: ` : ''}อัปเดตสถานะ "${STATUS_LABELS[status]}" จำนวน ${count} รายการเรียบร้อย`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'ไม่สามารถอัปเดตแบบกลุ่มได้');
    } finally {
      setBatchBusy(false);
    }
  };

  const openEditModal = (item: MergedPlanItem) => {
    setEditingItem(item);
    setEditStatus(item.status === 'pending' ? 'completed' : item.status);
    setEditDate(item.completedDate || todayIsoDate());
    setEditCheckedBy(item.checkedBy || defaultStaffName);
    setEditVendorName(item.vendorName || '');
    setEditActualCost(
      item.actualCost > 0 ? String(item.actualCost) : String(item.plannedAmount)
    );
    setEditNotes(item.notes || '');
  };

  const handleSaveEditModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setEditSaving(true);
    setActionError(null);
    try {
      await onUpdateItem(editingItem.id, editingItem.itemNo, {
        status: editStatus,
        completedDate: editStatus === 'completed' ? editDate || todayIsoDate() : editDate,
        checkedBy: editCheckedBy,
        vendorName: editVendorName,
        actualCost: Number(editActualCost) || 0,
        notes: editNotes,
      });
      setActionNotice(`อัปเดตรายละเอียดรายการ #${editingItem.itemNo} เรียบร้อยแล้ว`);
      setEditingItem(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setEditSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'ลำดับ',
      'รหัสรายการ',
      'กลุ่มงาน/หน่วยงาน',
      'อาคาร/พื้นที่',
      'ชั้น',
      'หมวดเครื่อง',
      'ขนาด BTU',
      'รอบการล้าง',
      'รายละเอียดตามแผนปี 2570',
      'จำนวนเครื่อง',
      'งบประมาณตามแผน (บาท)',
      'สถานะเช็กล้าง',
      'วันที่ดำเนินการ',
      'ผู้ตรวจรับ/ผู้เช็ก',
      'บริษัทผู้รับจ้าง',
      'ยอดจ่ายจริง (บาท)',
      'หมายเหตุ',
    ];
    const rows = filteredItems.map((i) => [
      i.itemNo,
      i.id,
      i.department,
      i.buildingName,
      i.floorLabel,
      i.acType,
      i.btuRange,
      i.roundLabel,
      i.description,
      i.unitCount,
      i.plannedAmount,
      STATUS_LABELS[i.status],
      i.completedDate ? formatThaiDate(i.completedDate) : '',
      i.checkedBy,
      i.vendorName,
      i.actualCost || '',
      i.notes,
    ]);
    exportCsvWithBom(`cleaning-plan-2570-surin-${todayIsoDate()}.csv`, headers, rows);
  };

  const selectedItemsList = useMemo(
    () => filteredItems.filter((i) => selectedIds.has(i.id)),
    [filteredItems, selectedIds]
  );

  const hasActiveFilters =
    searchText.trim() !== '' ||
    statusFilter !== 'all' ||
    roundFilter !== 'all' ||
    categoryFilter !== 'all' ||
    buildingFilter !== 'all' ||
    deptFilter !== 'all' ||
    btuFilter !== 'all';

  const resetFilters = () => {
    setSearchText('');
    setStatusFilter('all');
    setRoundFilter('all');
    setCategoryFilter('all');
    setBuildingFilter('all');
    setDeptFilter('all');
    setBtuFilter('all');
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <h2 className="text-lg font-semibold text-slate-900">
            แผนปฏิบัติการล้างและบำรุงรักษาเครื่องปรับอากาศ ประจำปีงบประมาณ 2570
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            แยกเช็กความคืบหน้าครบทั้ง <span className="font-mono tabular-nums font-semibold text-slate-900">235</span> รายการตามแผนจัดจ้างโรงพยาบาลสุรินทร์ ครอบคลุมทั้งแอร์ทั่วไปและระบบเฉพาะทาง/ความดัน
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <ViewModeSwitcher value={viewMode} onChange={setViewMode} />
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>ส่งออก CSV ({filteredItems.length})</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">ความคืบหน้าการล้าง</span>
            <span className="font-mono tabular-nums text-xs font-semibold text-teal-700">
              {overallStats.pct}%
            </span>
          </div>
          <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {overallStats.completedCount} / {overallStats.totalCount}
            <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">รายการ</span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-teal-600 transition-all duration-200"
              style={{ width: `${overallStats.pct}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            คงเหลือ {overallStats.pendingCount} · กำลังทำ {overallStats.inProgressCount} · ติดปัญหา {overallStats.issueCount}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <span className="text-xs font-medium text-slate-500 block">จำนวนเครื่อง-รอบรวมตามแผน</span>
          <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {overallStats.completedUnitActions.toLocaleString('th-TH')} /{' '}
            {overallStats.totalUnitActions.toLocaleString('th-TH')}
            <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">เครื่อง·ครั้ง</span>
          </div>
          <p className="text-[11px] text-slate-500">
            นับรวมทุกเครื่องในครั้งที่ 1–4 และระบบเหมาจ่าย
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <span className="text-xs font-medium text-slate-500 block">วงเงินงบประมาณแผนปี 2570</span>
          <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {CLEANING_PLAN_2570_TOTAL_BUDGET.toLocaleString('th-TH')}
            <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">บาท</span>
          </div>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            ตามตัวกรองปัจจุบัน: {filteredTotals.plannedSum.toLocaleString('th-TH')} บาท
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <span className="text-xs font-medium text-slate-500 block">มูลค่างานที่ติ๊กล้างแล้ว</span>
          <div className="text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {overallStats.completedPlannedBudget.toLocaleString('th-TH')}
            <span className="text-xs font-sans font-normal text-slate-500 ml-1.5">บาท</span>
          </div>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
            ยอดบันทึกจ่ายจริง: {overallStats.totalActualCost.toLocaleString('th-TH')} บาท
          </p>
        </div>
      </div>

      {/* Notices / Errors */}
      {actionNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-2.5 rounded-lg text-xs flex items-center justify-between gap-2">
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {actionError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 px-4 py-2.5 rounded-lg text-xs flex items-center justify-between gap-2">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter & Grouping Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status quick filter */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: `ทั้งหมด (${overallStats.totalCount})` },
                { id: 'pending', label: `ยังไม่ล้าง (${overallStats.pendingCount})` },
                { id: 'in_progress', label: `กำลังดำเนินการ (${overallStats.inProgressCount})` },
                { id: 'completed', label: `ล้างแล้ว (${overallStats.completedCount})` },
                { id: 'issue', label: `ติดปัญหา (${overallStats.issueCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-teal-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Grouping Mode Switcher */}
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-slate-500 whitespace-nowrap flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              จัดกลุ่ม:
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'building', label: 'ตามอาคาร/พื้นที่' },
                  { id: 'department', label: 'ตามหน่วยงาน' },
                  { id: 'flat', label: 'เรียงลำดับ 1–235' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupBy(g.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    groupBy === g.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Round quick buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 whitespace-nowrap">รอบการล้าง:</span>
          <div className="flex flex-wrap items-center gap-1">
            {[
              { id: 'all' as const, label: 'ทุกรอบ' },
              { id: 1, label: 'ครั้งที่ 1' },
              { id: 2, label: 'ครั้งที่ 2' },
              { id: 3, label: 'ครั้งที่ 3' },
              { id: 4, label: 'ครั้งที่ 4' },
              { id: 0, label: 'เหมาจ่ายรายปี' },
            ].map((r) => (
              <button
                key={String(r.id)}
                type="button"
                onClick={() => setRoundFilter(r.id)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  roundFilter === r.id
                    ? 'bg-teal-700 text-white border-teal-700 font-medium'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search & Dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหา ลำดับ, อาคาร, หน่วยงาน, ชั้น, ขนาด BTU..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <select
            value={buildingFilter}
            onChange={(e) => setBuildingFilter(e.target.value)}
            aria-label="กรองตามอาคาร"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">อาคาร / พื้นที่ทั้งหมด ({buildingOptions.length})</option>
            {buildingOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            aria-label="กรองตามกลุ่มงาน"
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
          >
            <option value="all">หน่วยงานทั้งหมด ({deptOptions.length})</option>
            {deptOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | CleaningPlan2570CategoryGroup)
              }
              aria-label="กรองตามหมวดเครื่อง"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="all">ทุกหมวดเครื่อง</option>
              <option value="general">แอร์ทั่วไป (แยกส่วน/ท่อส่งลม)</option>
              <option value="specialized">ระบบเฉพาะทาง / ขนาดใหญ่</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                ล้างตัวกรอง
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500">
          <span>
            แสดง <strong className="font-mono tabular-nums text-slate-900">{filteredItems.length}</strong> จาก{' '}
            <strong className="font-mono tabular-nums text-slate-900">235</strong> รายการ · ล้างแล้ว{' '}
            <strong className="font-mono tabular-nums text-emerald-700">{filteredTotals.doneCount}</strong> รายการ · รวม{' '}
            <strong className="font-mono tabular-nums text-slate-900">{filteredTotals.unitSum.toLocaleString('th-TH')}</strong> เครื่อง·ครั้ง · งบรวม{' '}
            <strong className="font-mono tabular-nums text-slate-900">{formatCurrencyTHB(filteredTotals.plannedSum)}</strong>
          </span>

          <select
            value={btuFilter}
            onChange={(e) => setBtuFilter(e.target.value)}
            aria-label="กรองตามขนาด BTU"
            className="px-2.5 py-1 text-xs border border-slate-200 rounded-md bg-slate-50 text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-600"
          >
            <option value="all">ขนาด BTU ทั้งหมด</option>
            {btuOptions.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Multi-select Batch Action Bar */}
      {canEdit && selectedItemsList.length > 0 && (
        <div className="bg-slate-900 text-white rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm">
            เลือกอยู่ <strong className="font-mono tabular-nums">{selectedItemsList.length}</strong> รายการ
            <span className="text-slate-300 ml-2 text-xs font-mono tabular-nums">
              ({formatCurrencyTHB(selectedItemsList.reduce((acc, i) => acc + i.plannedAmount, 0))})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => handleBatchAction(selectedItemsList, 'completed', 'ชุดที่เลือก')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{batchBusy ? 'กำลังบันทึก...' : 'ติ๊กล้างแล้วทั้งหมด'}</span>
            </button>
            <button
              type="button"
              disabled={batchBusy}
              onClick={() => handleBatchAction(selectedItemsList, 'in_progress', 'ชุดที่เลือก')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>ตั้งเป็นกำลังดำเนินการ</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="px-3 py-1.5 text-xs text-slate-300 hover:text-white rounded-lg cursor-pointer"
            >
              ยกเลิกการเลือก
            </button>
          </div>
        </div>
      )}

      {/* Empty state */}
      {filteredItems.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800">ไม่พบรายการตามเงื่อนไขที่ค้นหา</p>
          <p className="text-xs text-slate-500">
            ลองปรับคำค้นหา ตัวกรองอาคาร หน่วยงาน หรือสถานะการล้าง
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 cursor-pointer"
          >
            แสดงทั้งหมด 235 รายการ
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedSections.map((group) => {
            const isCollapsed = groupBy !== 'flat' && Boolean(collapsedGroups[group.key]);
            const pct =
              group.items.length > 0
                ? Math.round((group.completedCount / group.items.length) * 100)
                : 0;
            const selectableInGroup = group.items.filter(canModifyItem);
            const allGroupSelected =
              selectableInGroup.length > 0 &&
              selectableInGroup.every((i) => selectedIds.has(i.id));
            const remainingInGroup = group.items.filter(
              (i) => canModifyItem(i) && i.status !== 'completed'
            );

            return (
              <section
                key={group.key}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                {/* Group Header */}
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {groupBy !== 'flat' && (
                      <button
                        type="button"
                        onClick={() => toggleGroupCollapsed(group.key)}
                        aria-label={isCollapsed ? 'ขยายกลุ่ม' : 'ย่อกลุ่ม'}
                        className="p-1 text-slate-600 hover:text-slate-900 rounded cursor-pointer"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    )}
                    <Building2 className="w-4 h-4 text-teal-700 shrink-0" />
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        {group.title}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {group.completedCount}/{group.items.length} รายการ ({pct}%) · {group.unitTotal.toLocaleString('th-TH')} เครื่อง·ครั้ง · {formatCurrencyTHB(group.plannedTotal)}
                      </p>
                    </div>
                  </div>

                  {canEdit && (
                    <div className="flex items-center gap-2 shrink-0">
                      {selectableInGroup.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleSelectGroup(group.items)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {allGroupSelected ? (
                            <CheckSquare className="w-3.5 h-3.5 text-teal-700" />
                          ) : (
                            <Square className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          <span>{allGroupSelected ? 'ยกเลิกทั้งกลุ่ม' : 'เลือกทั้งกลุ่ม'}</span>
                        </button>
                      )}
                      {groupBy !== 'flat' && remainingInGroup.length > 0 && (
                        <button
                          type="button"
                          disabled={batchBusy}
                          onClick={() => handleBatchAction(remainingInGroup, 'completed', group.title)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>ติ๊กล้างแล้วทั้งกลุ่ม ({remainingInGroup.length})</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Group Content */}
                {!isCollapsed && (
                  <>
                    {/* View 1: Compact Table */}
                    {viewMode === 'table' && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-white">
                              {canEdit && <th className="py-2.5 pl-4 pr-2 w-9">เลือก</th>}
                              <th className="py-2.5 px-3 w-16">#</th>
                              <th className="py-2.5 px-3">รายละเอียด / หน่วยงาน / อาคาร</th>
                              <th className="py-2.5 px-3 whitespace-nowrap">รอบ</th>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap">จำนวน</th>
                              <th className="py-2.5 px-3 text-right whitespace-nowrap">งบแผน (บาท)</th>
                              <th className="py-2.5 px-3 whitespace-nowrap">สถานะเช็ก</th>
                              {canEdit && (
                                <th className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">เช็กรายการ</th>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {group.items.map((item) => {
                              const editable = canModifyItem(item);
                              const isSelected = selectedIds.has(item.id);
                              const isBusy = busyId === item.id;
                              return (
                                <tr
                                  key={item.id}
                                  className={`transition-colors ${
                                    item.status === 'completed'
                                      ? 'bg-emerald-50/30 hover:bg-emerald-50/60'
                                      : 'hover:bg-slate-50'
                                  }`}
                                >
                                  {canEdit && (
                                    <td className="py-2.5 pl-4 pr-2 align-top">
                                      <button
                                        type="button"
                                        disabled={!editable}
                                        onClick={() => toggleSelectItem(item.id)}
                                        aria-label={`เลือกรายการ ${item.itemNo}`}
                                        className="p-0.5 text-slate-500 hover:text-teal-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                                      >
                                        {isSelected ? (
                                          <CheckSquare className="w-4 h-4 text-teal-700" />
                                        ) : (
                                          <Square className="w-4 h-4" />
                                        )}
                                      </button>
                                    </td>
                                  )}
                                  <td className="py-2.5 px-3 align-top font-mono tabular-nums text-slate-500">
                                    {String(item.itemNo).padStart(3, '0')}
                                  </td>
                                  <td className="py-2.5 px-3 align-top min-w-[260px]">
                                    <div className="font-medium text-slate-900 leading-snug">
                                      {item.description}
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                                      <span>{item.department}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{item.buildingName}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{item.floorLabel}</span>
                                      <span aria-hidden="true">·</span>
                                      <span>{item.btuRange}</span>
                                      {item.vendorName && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="text-slate-700">ผู้รับจ้าง: {item.vendorName}</span>
                                        </>
                                      )}
                                      {item.notes && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="text-amber-700">หมายเหตุ: {item.notes}</span>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 align-top whitespace-nowrap font-medium text-slate-700">
                                    {item.roundLabel}
                                  </td>
                                  <td className="py-2.5 px-3 align-top text-right whitespace-nowrap font-mono tabular-nums text-slate-800">
                                    {item.unitCount.toLocaleString('th-TH')}
                                  </td>
                                  <td className="py-2.5 px-3 align-top text-right whitespace-nowrap font-mono tabular-nums text-slate-900 font-medium">
                                    {item.plannedAmount.toLocaleString('th-TH', {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                    })}
                                  </td>
                                  <td className="py-2.5 px-3 align-top whitespace-nowrap">
                                    <div className={`flex items-center gap-1.5 ${STATUS_TEXT_CLASS[item.status]}`}>
                                      {item.status === 'completed' && (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                      )}
                                      {item.status === 'issue' && (
                                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                      )}
                                      <span>{STATUS_LABELS[item.status]}</span>
                                    </div>
                                    {(item.completedDate || item.checkedBy) && (
                                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                                        {item.completedDate ? formatThaiDate(item.completedDate) : ''}
                                        {item.checkedBy ? ` · ${item.checkedBy}` : ''}
                                      </div>
                                    )}
                                  </td>
                                  {canEdit && (
                                    <td className="py-2.5 pl-3 pr-4 align-top text-right whitespace-nowrap">
                                      <div className="inline-flex items-center gap-1.5">
                                        {item.status !== 'completed' ? (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleQuickComplete(item)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                                          >
                                            <Check className="w-3.5 h-3.5" />
                                            <span>{isBusy ? 'กำลังบันทึก' : 'ติ๊กล้างแล้ว'}</span>
                                          </button>
                                        ) : isAdmin ? (
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleQuickComplete(item)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                          >
                                            <span>ย้อนเป็นยังไม่ล้าง</span>
                                          </button>
                                        ) : null}

                                        {(editable || isAdmin) && (
                                          <button
                                            type="button"
                                            onClick={() => openEditModal(item)}
                                            title="บันทึกผล/ผู้รับจ้าง/หมายเหตุ"
                                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 hover:border-slate-300 bg-white rounded-md cursor-pointer"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                            <span className="hidden sm:inline">บันทึกผล</span>
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* View 2: Card Grid */}
                    {viewMode === 'card' && (
                      <div className="p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                        {group.items.map((item) => {
                          const editable = canModifyItem(item);
                          const isSelected = selectedIds.has(item.id);
                          const isBusy = busyId === item.id;
                          return (
                            <div
                              key={item.id}
                              className={`border rounded-xl p-4 flex flex-col justify-between gap-3 ${
                                item.status === 'completed'
                                  ? 'bg-emerald-50/40 border-emerald-200'
                                  : 'bg-white border-slate-200'
                              }`}
                            >
                              <div className="space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                                    {canEdit && (
                                      <button
                                        type="button"
                                        disabled={!editable}
                                        onClick={() => toggleSelectItem(item.id)}
                                        className="text-slate-500 hover:text-teal-700 disabled:opacity-30 cursor-pointer"
                                      >
                                        {isSelected ? (
                                          <CheckSquare className="w-4 h-4 text-teal-700" />
                                        ) : (
                                          <Square className="w-4 h-4" />
                                        )}
                                      </button>
                                    )}
                                    <span>#{String(item.itemNo).padStart(3, '0')}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-sans font-medium text-slate-700">
                                      {item.roundLabel}
                                    </span>
                                  </div>
                                  <span className={`text-xs ${STATUS_TEXT_CLASS[item.status]}`}>
                                    {STATUS_LABELS[item.status]}
                                  </span>
                                </div>

                                <h4 className="text-sm font-medium text-slate-900 leading-snug">
                                  {item.description}
                                </h4>

                                <p className="text-xs text-slate-500">
                                  {item.department} · {item.buildingName} · {item.floorLabel}
                                </p>

                                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                                  <div>
                                    <span className="text-slate-400 block text-[11px]">จำนวน / ขนาด</span>
                                    <span className="font-mono tabular-nums font-medium text-slate-800">
                                      {item.unitCount.toLocaleString('th-TH')} เครื่อง · {item.btuRange}
                                    </span>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-slate-400 block text-[11px]">งบประมาณแผน</span>
                                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                                      {formatCurrencyTHB(item.plannedAmount)}
                                    </span>
                                  </div>
                                </div>

                                {(item.completedDate || item.vendorName || item.notes) && (
                                  <div className="text-[11px] text-slate-600 pt-1 space-y-0.5">
                                    {item.completedDate && (
                                      <p className="font-mono tabular-nums">
                                        วันที่: {formatThaiDate(item.completedDate)} · ผู้ตรวจ: {item.checkedBy}
                                      </p>
                                    )}
                                    {item.vendorName && <p>ผู้รับจ้าง: {item.vendorName}</p>}
                                    {item.notes && <p className="text-amber-700">หมายเหตุ: {item.notes}</p>}
                                  </div>
                                )}
                              </div>

                              {canEdit && (
                                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                                  {(editable || isAdmin) && (
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(item)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>รายละเอียด</span>
                                    </button>
                                  )}
                                  {item.status !== 'completed' ? (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleQuickComplete(item)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>{isBusy ? 'กำลังบันทึก' : 'ติ๊กล้างแล้ว'}</span>
                                    </button>
                                  ) : isAdmin ? (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleQuickComplete(item)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                                    >
                                      <span>ย้อนเป็นยังไม่ล้าง</span>
                                    </button>
                                  ) : null}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* View 3: Detailed Audit List */}
                    {viewMode === 'detail' && (
                      <div className="divide-y divide-slate-200">
                        {group.items.map((item) => {
                          const editable = canModifyItem(item);
                          const isSelected = selectedIds.has(item.id);
                          const isBusy = busyId === item.id;
                          return (
                            <div
                              key={item.id}
                              className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                                item.status === 'completed' ? 'bg-emerald-50/30' : 'bg-white'
                              }`}
                            >
                              <div className="flex items-start gap-3 min-w-0 flex-1">
                                {canEdit && (
                                  <button
                                    type="button"
                                    disabled={!editable}
                                    onClick={() => toggleSelectItem(item.id)}
                                    className="mt-1 text-slate-500 hover:text-teal-700 disabled:opacity-30 cursor-pointer shrink-0"
                                  >
                                    {isSelected ? (
                                      <CheckSquare className="w-4 h-4 text-teal-700" />
                                    ) : (
                                      <Square className="w-4 h-4" />
                                    )}
                                  </button>
                                )}
                                <div className="space-y-1.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                                      รายการที่ {item.itemNo}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.department}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.buildingName}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.floorLabel}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-medium text-teal-800">{item.roundLabel}</span>
                                  </div>
                                  <p className="text-sm font-medium text-slate-900 leading-snug">
                                    {item.description}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-mono tabular-nums">
                                    <span>ประเภท: {item.acType}</span>
                                    <span>ขนาด: {item.btuRange}</span>
                                    <span>จำนวน: {item.unitCount.toLocaleString('th-TH')} เครื่อง</span>
                                    <span>ราคาต่อหน่วย: {formatCurrencyTHB(item.unitPrice)}</span>
                                    <span className="font-semibold text-slate-900">
                                      งบตามแผน: {formatCurrencyTHB(item.plannedAmount)}
                                    </span>
                                  </div>
                                  {(item.completedDate || item.vendorName || item.actualCost > 0 || item.notes) && (
                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                                      {item.completedDate && (
                                        <span className="font-mono tabular-nums">
                                          วันดำเนินการ: {formatThaiDate(item.completedDate)} ({item.checkedBy})
                                        </span>
                                      )}
                                      {item.vendorName && <span>ผู้รับจ้าง: {item.vendorName}</span>}
                                      {item.actualCost > 0 && (
                                        <span className="font-mono tabular-nums">
                                          จ่ายจริง: {formatCurrencyTHB(item.actualCost)}
                                        </span>
                                      )}
                                      {item.notes && (
                                        <span className="text-amber-700">หมายเหตุ: {item.notes}</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2.5 shrink-0">
                                <span className={`text-xs ${STATUS_TEXT_CLASS[item.status]}`}>
                                  {STATUS_LABELS[item.status]}
                                </span>
                                {canEdit && (
                                  <>
                                    {(editable || isAdmin) && (
                                      <button
                                        type="button"
                                        onClick={() => openEditModal(item)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span>บันทึกผล</span>
                                      </button>
                                    )}
                                    {item.status !== 'completed' ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleQuickComplete(item)}
                                        className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap cursor-pointer disabled:opacity-50"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>{isBusy ? 'กำลังบันทึก' : 'ติ๊กล้างแล้ว'}</span>
                                      </button>
                                    ) : isAdmin ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleQuickComplete(item)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                                      >
                                        <span>ย้อนสถานะ</span>
                                      </button>
                                    ) : null}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Edit Detail Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-900 truncate">
                  บันทึกผลการล้างรายการ #{String(editingItem.itemNo).padStart(3, '0')}
                </h3>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {editingItem.buildingName} · {editingItem.department} · {editingItem.roundLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditModal} className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
                <p className="font-medium text-slate-900">{editingItem.description}</p>
                <p className="text-slate-600 font-mono tabular-nums">
                  จำนวน {editingItem.unitCount.toLocaleString('th-TH')} เครื่อง · งบประมาณแผน{' '}
                  {formatCurrencyTHB(editingItem.plannedAmount)}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">สถานะการดำเนินงาน</span>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as CleaningPlan2570Status)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="pending">ยังไม่ล้าง</option>
                    <option value="in_progress">กำลังดำเนินการ</option>
                    <option value="completed">ล้างแล้ว</option>
                    <option value="issue">ติดปัญหา / รอแก้ไข</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">วันที่ดำเนินการ / ตรวจรับ</span>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">ผู้ตรวจรับ / ผู้บันทึก</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={editCheckedBy}
                    onChange={(e) => setEditCheckedBy(e.target.value)}
                    placeholder="ระบุชื่อผู้ตรวจรับ"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-slate-700">ยอดเบิกจ่ายจริง (บาท)</span>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    step="0.01"
                    value={editActualCost}
                    onChange={(e) => setEditActualCost(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700">บริษัท / ผู้รับจ้างที่ดำเนินการ</span>
                <input
                  type="text"
                  maxLength={150}
                  list="cleaning2570-vendor-options"
                  value={editVendorName}
                  onChange={(e) => setEditVendorName(e.target.value)}
                  placeholder="ระบุชื่อบริษัทผู้รับจ้าง หรือเลือกจากทะเบียน"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
                <datalist id="cleaning2570-vendor-options">
                  {vendors.map((v) => (
                    <option key={v.id} value={v.name} />
                  ))}
                </datalist>
              </label>

              <label className="block space-y-1">
                <span className="font-medium text-slate-700">หมายเหตุ / รายละเอียดเพิ่มเติม</span>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="ระบุเลขที่สัญญา ใบตรวจรับ หรือปัญหาที่พบระหว่างล้าง..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg resize-none"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="px-4 py-2 font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {editSaving ? 'กำลังบันทึก...' : 'บันทึกผลการตรวจเช็ก'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
