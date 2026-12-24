import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Download,
  History,
  Info,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import { getEquipmentServiceGroup, resolveEquipmentLocation } from '../lib/filterUtils';
import {
  AC_SERVICE_GROUP_SHORT_LABELS,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_STATUS_LABELS,
  exportCsvWithBom,
  formatCurrencyTHB,
  formatPressure,
  formatThaiDate,
  GENERAL_AREA_TYPE_LABELS,
  PM_FREQUENCY_LABELS,
  SHIFT_LABELS,
} from '../lib/validation';
import type {
  CmPriority,
  CmStatus,
  CmTicket,
  ControlledRoom,
  DailyInspection,
  EngineeringAlarm,
  GeneralAreaType,
  HvacEquipment,
  PmPlan,
  PmStatus,
} from '../types/hvac';

export interface EquipmentHistoryModalProps {
  equipment: HvacEquipment;
  rooms: ControlledRoom[];
  pmPlans: PmPlan[];
  cmTickets: CmTicket[];
  inspections?: DailyInspection[];
  alarms?: EngineeringAlarm[];
  onClose: () => void;
  onQuickPm?: (eq: HvacEquipment) => void;
  onQuickCm?: (eq: HvacEquipment) => void;
}

type HistoryCategory = 'all' | 'pm' | 'cm' | 'inspection' | 'lifecycle';

interface TimelineEntry {
  id: string;
  category: Exclude<HistoryCategory, 'all'>;
  typeLabel: string;
  scopeLabel: 'เฉพาะเครื่องนี้' | 'ระดับห้องควบคุม';
  sortDate: string; // YYYY-MM-DD for stable sorting
  displayDate: string;
  title: string;
  statusLabel: string;
  statusTone: 'emerald' | 'amber' | 'red' | 'blue' | 'slate';
  performer: string;
  vendor: string;
  cost: number;
  summaryLines: { label: string; value: string }[];
  rawSearchText: string;
}

const PM_STATUS_META: Record<PmStatus, { label: string; tone: TimelineEntry['statusTone'] }> = {
  completed: { label: 'ดำเนินการเสร็จสิ้น', tone: 'emerald' },
  in_progress: { label: 'กำลังดำเนินการ', tone: 'blue' },
  scheduled: { label: 'รอดำเนินการตามแผน', tone: 'amber' },
  cancelled: { label: 'ยกเลิกรอบงาน', tone: 'slate' },
};

const CM_STATUS_META: Record<CmStatus, { label: string; tone: TimelineEntry['statusTone'] }> = {
  open: { label: 'เปิดใบแจ้งซ่อม', tone: 'amber' },
  assigned: { label: 'มอบหมายช่างแล้ว', tone: 'amber' },
  in_progress: { label: 'กำลังดำเนินการซ่อม', tone: 'blue' },
  resolved: { label: 'ซ่อมเสร็จรอตรวจสอบ', tone: 'emerald' },
  closed: { label: 'ปิดงานเรียบร้อย', tone: 'emerald' },
};

const CM_PRIORITY_LABELS: Record<CmPriority, string> = {
  low: 'ปกติ',
  medium: 'ปานกลาง',
  high: 'เร่งด่วน',
  critical: 'วิกฤต',
};

const TONE_TEXT_CLASS: Record<TimelineEntry['statusTone'], string> = {
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  red: 'text-red-700',
  blue: 'text-blue-700',
  slate: 'text-slate-500',
};

function timestampToIsoDate(ts?: Timestamp): string {
  if (!ts) return '';
  try {
    const d = typeof ts.toDate === 'function' ? ts.toDate() : null;
    if (!d || Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  } catch {
    return '';
  }
}

export function EquipmentHistoryModal({
  equipment,
  rooms,
  pmPlans,
  cmTickets,
  inspections = [],
  alarms = [],
  onClose,
  onQuickPm,
  onQuickCm,
}: EquipmentHistoryModalProps) {
  const [categoryFilter, setCategoryFilter] = useState<HistoryCategory>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [includeRoomLevel, setIncludeRoomLevel] = useState(true);
  const [sortDesc, setSortDesc] = useState(true);

  const roomMap = useMemo(() => {
    const map = new Map<string, ControlledRoom>();
    for (const r of rooms) map.set(r.id, r);
    return map;
  }, [rooms]);

  const loc = useMemo(() => resolveEquipmentLocation(equipment, roomMap), [equipment, roomMap]);
  const serviceGroup = getEquipmentServiceGroup(equipment);
  const hasLinkedRoom = Boolean(equipment.roomId && roomMap.has(equipment.roomId));

  // Build unified chronological audit trail for this equipment
  const { allEntries, stats } = useMemo(() => {
    const entries: TimelineEntry[] = [];

    let pmTotal = 0;
    let pmCompleted = 0;
    let pmCostTotal = 0;
    let cmTotal = 0;
    let cmClosed = 0;
    let cmCostTotal = 0;

    // 1. PM Plans (Direct to equipment, or room-level PM when includeRoomLevel is enabled)
    for (const plan of pmPlans) {
      const isDirect = plan.equipmentId === equipment.id;
      const isRoomShared =
        !isDirect &&
        includeRoomLevel &&
        hasLinkedRoom &&
        plan.roomId === equipment.roomId &&
        !plan.equipmentId;

      if (!isDirect && !isRoomShared) continue;

      if (isDirect || isRoomShared) {
        pmTotal += 1;
        if (plan.status === 'completed') pmCompleted += 1;
        if (isDirect) {
          pmCostTotal += Number(plan.serviceCost) || 0;
        }
      }

      const sortDate = plan.completedDate || plan.dueDate || timestampToIsoDate(plan.createdAt) || '0000-00-00';
      const meta = PM_STATUS_META[plan.status] || PM_STATUS_META.scheduled;
      const summaryLines: { label: string; value: string }[] = [
        { label: 'รอบความถี่', value: PM_FREQUENCY_LABELS[plan.frequency] },
        { label: 'กำหนดดำเนินการ', value: plan.dueDate ? formatThaiDate(plan.dueDate) : '-' },
      ];
      if (plan.completedDate) {
        summaryLines.push({ label: 'วันที่ดำเนินการเสร็จ', value: formatThaiDate(plan.completedDate) });
      }
      if (plan.checklistSummary) {
        summaryLines.push({ label: 'รายการตรวจเช็ก/ล้าง', value: plan.checklistSummary });
      }
      if (plan.resultNotes) {
        summaryLines.push({ label: 'ผลการปฏิบัติงาน', value: plan.resultNotes });
      }

      const performer = plan.completedBy || plan.assignedTo || '-';
      const vendor = plan.vendorName || 'ทีมช่างโรงพยาบาล';

      entries.push({
        id: `pm-${plan.id}`,
        category: 'pm',
        typeLabel: 'บำรุงรักษา PM',
        scopeLabel: isDirect ? 'เฉพาะเครื่องนี้' : 'ระดับห้องควบคุม',
        sortDate,
        displayDate: sortDate !== '0000-00-00' ? formatThaiDate(sortDate) : '-',
        title: plan.title,
        statusLabel: meta.label,
        statusTone: meta.tone,
        performer,
        vendor,
        cost: Number(plan.serviceCost) || 0,
        summaryLines,
        rawSearchText: [
          plan.title,
          plan.checklistSummary,
          plan.resultNotes,
          performer,
          vendor,
          PM_FREQUENCY_LABELS[plan.frequency],
          meta.label,
        ]
          .join(' ')
          .toLowerCase(),
      });
    }

    // 2. CM Tickets (Direct to equipment, or room-level CM when includeRoomLevel is enabled)
    for (const ticket of cmTickets) {
      const isDirect = ticket.equipmentId === equipment.id;
      const isRoomShared =
        !isDirect &&
        includeRoomLevel &&
        hasLinkedRoom &&
        ticket.roomId === equipment.roomId &&
        !ticket.equipmentId;

      if (!isDirect && !isRoomShared) continue;

      cmTotal += 1;
      if (ticket.status === 'resolved' || ticket.status === 'closed') cmClosed += 1;
      if (isDirect) {
        cmCostTotal += Number(ticket.repairCost) || 0;
      }

      const createdIso = timestampToIsoDate(ticket.createdAt);
      const sortDate = ticket.resolvedDate || createdIso || '0000-00-00';
      const meta = CM_STATUS_META[ticket.status] || CM_STATUS_META.open;

      const summaryLines: { label: string; value: string }[] = [
        { label: 'เลขใบแจ้งซ่อม', value: `${ticket.ticketCode} · ความเร่งด่วน: ${CM_PRIORITY_LABELS[ticket.priority]}` },
        { label: 'อาการที่แจ้ง', value: ticket.issueDescription || '-' },
      ];
      if (ticket.rootCause) {
        summaryLines.push({ label: 'สาเหตุที่ตรวจพบ', value: ticket.rootCause });
      }
      if (ticket.repairAction) {
        summaryLines.push({ label: 'การแก้ไขดำเนินการ', value: ticket.repairAction });
      }
      if (ticket.partsUsed) {
        summaryLines.push({ label: 'อะไหล่ที่เปลี่ยน/ใช้', value: ticket.partsUsed });
      }
      if (ticket.resolvedDate) {
        summaryLines.push({ label: 'วันที่ซ่อมเสร็จ', value: formatThaiDate(ticket.resolvedDate) });
      }

      const performer = ticket.resolvedByName || ticket.assignedTo || ticket.reportedByName || '-';
      const vendor = ticket.vendorName || 'ทีมช่างโรงพยาบาล';

      entries.push({
        id: `cm-${ticket.id}`,
        category: 'cm',
        typeLabel: 'แจ้งซ่อม CM',
        scopeLabel: isDirect ? 'เฉพาะเครื่องนี้' : 'ระดับห้องควบคุม',
        sortDate,
        displayDate: sortDate !== '0000-00-00' ? formatThaiDate(sortDate) : '-',
        title: `${ticket.ticketCode} — ${ticket.issueTitle}`,
        statusLabel: meta.label,
        statusTone: ticket.priority === 'critical' && ticket.status !== 'closed' ? 'red' : meta.tone,
        performer,
        vendor,
        cost: Number(ticket.repairCost) || 0,
        summaryLines,
        rawSearchText: [
          ticket.ticketCode,
          ticket.issueTitle,
          ticket.issueDescription,
          ticket.rootCause,
          ticket.repairAction,
          ticket.partsUsed,
          performer,
          vendor,
          meta.label,
        ]
          .join(' ')
          .toLowerCase(),
      });
    }

    // 3. Room-level Daily Inspections & Engineering Alarms (for specialized equipment linked to a controlled room)
    if (includeRoomLevel && hasLinkedRoom) {
      for (const ins of inspections) {
        if (ins.roomId !== equipment.roomId) continue;
        const sortDate = ins.checkDate || timestampToIsoDate(ins.createdAt) || '0000-00-00';
        const isAbnormal = ins.overallStatus === 'abnormal';
        const summaryLines: { label: string; value: string }[] = [
          {
            label: 'ค่าที่ตรวจวัดได้',
            value: `อุณหภูมิ ${ins.temperature.toFixed(1)} °C · ความชื้น ${ins.humidity.toFixed(0)} %RH · แรงดัน ${formatPressure(ins.differentialPressure)} Pa · ${ins.airChanges.toFixed(0)} ACH`,
          },
          {
            label: 'สถานะเครื่อง/ฟิลเตอร์',
            value: `AHU: ${ins.ahuStatus} · Pre: ${ins.preFilterStatus} · Med: ${ins.mediumFilterStatus} · HEPA: ${ins.hepaFilterStatus}`,
          },
        ];
        if (ins.abnormalReasons) {
          summaryLines.push({ label: 'พบความผิดปกติ', value: ins.abnormalReasons });
        }
        if (ins.notes) {
          summaryLines.push({ label: 'หมายเหตุ', value: ins.notes });
        }

        entries.push({
          id: `ins-${ins.id}`,
          category: 'inspection',
          typeLabel: 'ตรวจวัดห้องประจำวัน',
          scopeLabel: 'ระดับห้องควบคุม',
          sortDate,
          displayDate: sortDate !== '0000-00-00' ? formatThaiDate(sortDate) : '-',
          title: `ตรวจวัดประจำวัน · ${SHIFT_LABELS[ins.checkShift] || ins.checkShift}`,
          statusLabel: isAbnormal ? 'พบค่าผิดเกณฑ์' : 'ค่าปกติผ่านเกณฑ์',
          statusTone: isAbnormal ? 'red' : 'emerald',
          performer: ins.inspectorName || '-',
          vendor: 'ทีมวิศวกรรมโรงพยาบาล',
          cost: 0,
          summaryLines,
          rawSearchText: [
            ins.roomName,
            ins.inspectorName,
            ins.abnormalReasons,
            ins.notes,
            SHIFT_LABELS[ins.checkShift],
          ]
            .join(' ')
            .toLowerCase(),
        });
      }

      for (const alarm of alarms) {
        if (alarm.roomId !== equipment.roomId) continue;
        const sortDate = timestampToIsoDate(alarm.createdAt) || '0000-00-00';
        const summaryLines: { label: string; value: string }[] = [
          { label: 'รายละเอียดแจ้งเตือน', value: alarm.message },
          {
            label: 'ค่าที่วัดได้ / เกณฑ์มาตรฐาน',
            value: `${alarm.measuredValue} (เกณฑ์ ${alarm.standardRange})`,
          },
        ];
        if (alarm.linkedCmTicketCode) {
          summaryLines.push({ label: 'เชื่อมโยงใบแจ้งซ่อม', value: alarm.linkedCmTicketCode });
        }

        entries.push({
          id: `alm-${alarm.id}`,
          category: 'inspection',
          typeLabel: 'แจ้งเตือนวิศวกรรม',
          scopeLabel: 'ระดับห้องควบคุม',
          sortDate,
          displayDate: sortDate !== '0000-00-00' ? formatThaiDate(sortDate) : '-',
          title: `แจ้งเตือนค่าผิดเกณฑ์ (${alarm.parameter})`,
          statusLabel:
            alarm.status === 'resolved'
              ? 'แก้ไขแล้ว'
              : alarm.status === 'acknowledged'
                ? 'รับทราบแล้ว'
                : 'แจ้งเตือนคงค้าง',
          statusTone:
            alarm.status === 'resolved'
              ? 'emerald'
              : alarm.severity === 'critical'
                ? 'red'
                : 'amber',
          performer: alarm.acknowledgedBy || 'ระบบตรวจสอบอัตโนมัติ',
          vendor: '-',
          cost: 0,
          summaryLines,
          rawSearchText: [
            alarm.message,
            alarm.parameter,
            alarm.measuredValue,
            alarm.linkedCmTicketCode,
          ]
            .join(' ')
            .toLowerCase(),
        });
      }
    }

    // 4. Lifecycle Events (Install Date & System Registration)
    if (equipment.installDate) {
      entries.push({
        id: `life-install-${equipment.id}`,
        category: 'lifecycle',
        typeLabel: 'ข้อมูลทะเบียน',
        scopeLabel: 'เฉพาะเครื่องนี้',
        sortDate: equipment.installDate,
        displayDate: formatThaiDate(equipment.installDate),
        title: 'วันที่ติดตั้งเครื่องปรับอากาศ',
        statusLabel: 'ติดตั้งเข้าระบบ',
        statusTone: 'slate',
        performer: equipment.vendorName || 'ฝ่ายวิศวกรรมโรงพยาบาล',
        vendor: equipment.vendorName || '-',
        cost: 0,
        summaryLines: [
          {
            label: 'ข้อมูลเครื่อง',
            value: `${EQUIPMENT_CATEGORY_LABELS[equipment.category]} · ${equipment.brand} ${equipment.model}${equipment.btuCapacity ? ` · ${equipment.btuCapacity.toLocaleString('th-TH')} BTU/hr` : ''}`,
          },
          ...(equipment.durableGoodsNo
            ? [{ label: 'เลขครุภัณฑ์', value: equipment.durableGoodsNo }]
            : []),
          ...(equipment.serialNumber
            ? [{ label: 'Serial Number', value: equipment.serialNumber }]
            : []),
        ],
        rawSearchText: `ติดตั้ง ${equipment.brand} ${equipment.model} ${equipment.durableGoodsNo || ''} ${equipment.serialNumber || ''}`.toLowerCase(),
      });
    }

    const createdDate = timestampToIsoDate(equipment.createdAt);
    if (createdDate) {
      entries.push({
        id: `life-reg-${equipment.id}`,
        category: 'lifecycle',
        typeLabel: 'ข้อมูลทะเบียน',
        scopeLabel: 'เฉพาะเครื่องนี้',
        sortDate: createdDate,
        displayDate: formatThaiDate(createdDate),
        title: 'ลงทะเบียนเครื่องปรับอากาศเข้าสู่ระบบฐานข้อมูล',
        statusLabel: 'ขึ้นทะเบียนแล้ว',
        statusTone: 'slate',
        performer: equipment.createdBy || 'เจ้าหน้าที่ระบบ',
        vendor: equipment.vendorName || 'ทีมช่างโรงพยาบาล',
        cost: 0,
        summaryLines: [
          { label: 'สถานที่ติดตั้ง', value: `${loc.buildingName} · ${loc.floorLabel}` },
          ...(equipment.notes ? [{ label: 'หมายเหตุทะเบียน', value: equipment.notes }] : []),
        ],
        rawSearchText: `ลงทะเบียน ${loc.buildingName} ${loc.floorLabel} ${equipment.notes || ''}`.toLowerCase(),
      });
    }

    const latestOperational = entries
      .filter((e) => e.category === 'pm' || e.category === 'cm')
      .sort((a, b) => b.sortDate.localeCompare(a.sortDate))[0];

    return {
      allEntries: entries,
      stats: {
        pmTotal,
        pmCompleted,
        pmCostTotal,
        cmTotal,
        cmClosed,
        cmCostTotal,
        totalCost: pmCostTotal + cmCostTotal,
        latestActionDate: latestOperational?.displayDate || (equipment.installDate ? formatThaiDate(equipment.installDate) : '-'),
        latestActionType: latestOperational?.typeLabel || (equipment.installDate ? 'ติดตั้งเครื่อง' : 'ยังไม่มีประวัติงาน'),
      },
    };
  }, [equipment, pmPlans, cmTickets, inspections, alarms, includeRoomLevel, hasLinkedRoom, loc]);

  const countsByCategory = useMemo(() => {
    const counts: Record<HistoryCategory, number> = {
      all: allEntries.length,
      pm: 0,
      cm: 0,
      inspection: 0,
      lifecycle: 0,
    };
    for (const e of allEntries) {
      counts[e.category] += 1;
    }
    return counts;
  }, [allEntries]);

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allEntries
      .filter((e) => {
        if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
        if (q && !e.rawSearchText.includes(q) && !e.title.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) =>
        sortDesc ? b.sortDate.localeCompare(a.sortDate) : a.sortDate.localeCompare(b.sortDate)
      );
  }, [allEntries, categoryFilter, searchTerm, sortDesc]);

  const handleExportCsv = () => {
    const headers = [
      'รหัสเครื่อง',
      'เลขครุภัณฑ์',
      'ชื่อเครื่อง',
      'วันที่',
      'ประเภทกิจกรรม',
      'ขอบเขต',
      'หัวข้อ',
      'สถานะ',
      'ผู้ดำเนินการ',
      'บริษัทผู้ดูแล',
      'ค่าใช้จ่าย (บาท)',
      'รายละเอียด',
    ];
    const rows = filteredEntries.map((entry) => [
      equipment.assetCode,
      equipment.durableGoodsNo || '-',
      equipment.name,
      entry.sortDate !== '0000-00-00' ? entry.sortDate : '-',
      entry.typeLabel,
      entry.scopeLabel,
      entry.title,
      entry.statusLabel,
      entry.performer,
      entry.vendor,
      entry.cost,
      entry.summaryLines.map((l) => `${l.label}: ${l.value}`).join(' | '),
    ]);
    exportCsvWithBom(`history-${equipment.assetCode}.csv`, headers, rows);
  };

  const renderCategoryIcon = (category: TimelineEntry['category']) => {
    switch (category) {
      case 'pm':
        return <CalendarClock className="w-4 h-4 text-teal-700 shrink-0" />;
      case 'cm':
        return <Wrench className="w-4 h-4 text-amber-700 shrink-0" />;
      case 'inspection':
        return <ClipboardCheck className="w-4 h-4 text-blue-700 shrink-0" />;
      case 'lifecycle':
        return <Info className="w-4 h-4 text-slate-500 shrink-0" />;
    }
  };

  const filterTabs: { id: HistoryCategory; label: string }[] = [
    { id: 'all', label: 'ทั้งหมด' },
    { id: 'pm', label: 'ล้าง/บำรุงรักษา PM' },
    { id: 'cm', label: 'แจ้งซ่อม CM' },
    ...(hasLinkedRoom ? [{ id: 'inspection' as const, label: 'ตรวจวัดห้อง/แจ้งเตือน' }] : []),
    { id: 'lifecycle', label: 'ข้อมูลทะเบียน' },
  ];

  const areaLabel =
    equipment.areaType && equipment.areaType in GENERAL_AREA_TYPE_LABELS
      ? GENERAL_AREA_TYPE_LABELS[equipment.areaType as GeneralAreaType]
      : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`ประวัติย้อนหลังเครื่อง ${equipment.assetCode}`}
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-teal-800">
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>ประวัติย้อนหลังรายเครื่อง</span>
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="font-mono font-bold text-slate-900">{equipment.assetCode}</span>
              {equipment.durableGoodsNo && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="font-mono text-slate-600">
                    ครุภัณฑ์ {equipment.durableGoodsNo}
                  </span>
                </>
              )}
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span
                className={`font-medium ${
                  equipment.status === 'operational'
                    ? 'text-emerald-700'
                    : equipment.status === 'fault'
                      ? 'text-red-700'
                      : equipment.status === 'warning'
                        ? 'text-amber-700'
                        : 'text-blue-700'
                }`}
              >
                {EQUIPMENT_STATUS_LABELS[equipment.status]}
              </span>
            </div>
            <h3 className="text-base font-semibold text-slate-900 mt-1 truncate">
              {equipment.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {AC_SERVICE_GROUP_SHORT_LABELS[serviceGroup]}
              {areaLabel ? ` · ${areaLabel}` : ''} · {loc.buildingName} · {loc.floorLabel} ·{' '}
              {equipment.roomName || equipment.departmentName || equipment.location || 'พื้นที่ทั่วไป'}
            </p>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {EQUIPMENT_CATEGORY_LABELS[equipment.category]} · {equipment.brand}
              {equipment.model && equipment.model !== '-' ? ` ${equipment.model}` : ''}
              {equipment.btuCapacity ? ` · ${equipment.btuCapacity.toLocaleString('th-TH')} BTU/hr` : ''}
              {equipment.serialNumber ? ` · S/N ${equipment.serialNumber}` : ''} · ผู้ดูแล:{' '}
              <span className="font-sans">{equipment.vendorName || 'ทีมช่างโรงพยาบาล'}</span>
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">ส่งออก CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างประวัติ"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 4-Metric Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-slate-200 divide-y lg:divide-y-0 divide-x divide-slate-200 bg-slate-50/50 shrink-0">
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">ล้าง / บำรุงรักษา (PM)</p>
            <p className="text-lg font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
              {stats.pmCompleted}
              <span className="text-xs font-normal text-slate-500 ml-1">
                / {stats.pmTotal} ครั้ง
              </span>
            </p>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              ค่าล้างรวม {formatCurrencyTHB(stats.pmCostTotal)}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">ประวัติแจ้งซ่อม (CM)</p>
            <p className="text-lg font-semibold text-slate-900 font-mono tabular-nums mt-0.5">
              {stats.cmClosed}
              <span className="text-xs font-normal text-slate-500 ml-1">
                / {stats.cmTotal} ใบงาน
              </span>
            </p>
            <p className="text-[11px] text-slate-500 font-mono tabular-nums">
              ค่าซ่อมรวม {formatCurrencyTHB(stats.cmCostTotal)}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">ค่าใช้จ่ายสะสมเฉพาะเครื่อง</p>
            <p className="text-lg font-semibold text-teal-800 font-mono tabular-nums mt-0.5">
              {formatCurrencyTHB(stats.totalCost)}
            </p>
            <p className="text-[11px] text-slate-500">
              มาตรฐาน {formatCurrencyTHB(equipment.cleaningCostPerCycle || 0)}/รอบ
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium text-slate-500">ดำเนินการล่าสุด</p>
            <p className="text-sm font-semibold text-slate-900 font-mono tabular-nums mt-1 truncate">
              {stats.latestActionDate}
            </p>
            <p className="text-[11px] text-slate-500 truncate mt-0.5">{stats.latestActionType}</p>
          </div>
        </div>

        {/* Filter & Search Toolbar */}
        <div className="px-5 py-3 border-b border-slate-200 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg overflow-x-auto max-w-full">
              {filterTabs.map((tab) => {
                const active = categoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-teal-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}{' '}
                    <span className="font-mono tabular-nums text-[11px] opacity-75">
                      ({countsByCategory[tab.id]})
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ค้นหาอาการ อะไหล่ ช่าง..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700 w-48 sm:w-56"
                />
              </div>
              <button
                type="button"
                onClick={() => setSortDesc((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                title="สลับลำดับวันที่"
              >
                <ArrowDownUp className="w-3.5 h-3.5 shrink-0" />
                <span>{sortDesc ? 'ใหม่สุดก่อน' : 'เก่าสุดก่อน'}</span>
              </button>
            </div>
          </div>

          {hasLinkedRoom && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeRoomLevel}
                onChange={(e) => setIncludeRoomLevel(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
              />
              <span>
                รวมประวัติระดับห้องควบคุม ({equipment.roomName}) เช่น งาน PM ทั้งระบบห้อง การตรวจวัดประจำวัน และแจ้งเตือนวิศวกรรม
              </span>
            </label>
          )}
        </div>

        {/* Chronological Timeline List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
          {filteredEntries.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2">
              <History className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-700">
                ยังไม่มีประวัติรายการที่ตรงกับเงื่อนไขที่เลือก
              </p>
              <p className="text-xs text-slate-500">
                เมื่อมีการสร้าง/ปิดแผนบำรุงรักษา (PM) หรือเปิด/ปิดใบแจ้งซ่อม (CM) ของเครื่องนี้ ประวัติจะถูกบันทึกแสดงเรียงตามลำดับเวลาที่นี่โดยอัตโนมัติ
              </p>
            </div>
          ) : (
            filteredEntries.map((entry) => (
              <article key={entry.id} className="px-5 py-4 hover:bg-slate-50/60 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="mt-0.5">{renderCategoryIcon(entry.category)}</div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {entry.displayDate}
                        </span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">{entry.typeLabel}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="text-slate-500">{entry.scopeLabel}</span>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className={`font-semibold inline-flex items-center gap-1 ${TONE_TEXT_CLASS[entry.statusTone]}`}>
                          {entry.statusTone === 'emerald' && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                          {entry.statusTone === 'red' && <AlertTriangle className="w-3 h-3 shrink-0" />}
                          {entry.statusLabel}
                        </span>
                      </div>

                      <h4 className="text-sm font-semibold text-slate-900 mt-1">{entry.title}</h4>
                    </div>
                  </div>

                  {entry.cost > 0 && (
                    <div className="text-left sm:text-right pl-6 sm:pl-0 shrink-0">
                      <p className="text-[11px] text-slate-400">ค่าบริการ/ซ่อม</p>
                      <p className="text-xs font-mono tabular-nums font-semibold text-teal-800">
                        {formatCurrencyTHB(entry.cost)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Structured Details */}
                <div className="mt-2.5 pl-6 space-y-1.5 text-xs">
                  {entry.summaryLines.map((line, idx) => (
                    <p key={idx} className="text-slate-700 leading-relaxed">
                      <span className="font-medium text-slate-500">{line.label}: </span>
                      <span className="text-slate-800">{line.value}</span>
                    </p>
                  ))}
                  <p className="text-[11px] text-slate-500 pt-1">
                    ผู้ดำเนินการ: <span className="text-slate-700 font-medium">{entry.performer}</span>
                    {entry.vendor && entry.vendor !== '-' && (
                      <>
                        {' · '}บริษัทผู้ดูแล:{' '}
                        <span className="text-slate-700 font-medium">{entry.vendor}</span>
                      </>
                    )}
                  </p>
                </div>
              </article>
            ))
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {onQuickPm && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onQuickPm(equipment);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5 shrink-0" />
                <span>+ สร้างแผน PM เครื่องนี้</span>
              </button>
            )}
            {onQuickCm && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onQuickCm(equipment);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
              >
                <Wrench className="w-3.5 h-3.5 shrink-0" />
                <span>+ เปิดใบแจ้งซ่อม CM เครื่องนี้</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
}
