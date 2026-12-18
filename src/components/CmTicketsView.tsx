import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react';
import type { CmFormInput } from '../hooks/useHvacData';
import {
  buildLocationFilterOptions,
  cmTicketMatchesLocation,
  equipmentMatchesLocation,
  getCmServiceGroup,
  getEquipmentServiceGroup,
  getFloorsForBuildingSelection,
  resolveCmTicketLocation,
  resolveEquipmentLocation,
  roomMatchesLocation,
} from '../lib/filterUtils';
import {
  AC_SERVICE_GROUP_SHORT_LABELS,
  extractBuildingAndFloor,
  formatCurrencyTHB,
  formatThaiDate,
} from '../lib/validation';
import type {
  AcServiceGroup,
  CmPriority,
  CmStatus,
  CmTicket,
  ControlledRoom,
  EngineeringAlarm,
  HospitalBuilding,
  HvacEquipment,
  MaintenanceVendor,
} from '../types/hvac';
import { ViewModeSwitcher, useViewMode } from './ViewModeSwitcher';

interface CmTicketsViewProps {
  buildings: HospitalBuilding[];
  rooms: ControlledRoom[];
  equipment: HvacEquipment[];
  vendors: MaintenanceVendor[];
  cmTickets: CmTicket[];
  defaultStaffName: string;
  draftFromAlarm: EngineeringAlarm | null;
  onClearDraftAlarm: () => void;
  onCreateCmTicket: (input: CmFormInput) => Promise<string>;
  onUpdateCmTicket: (
    ticket: CmTicket,
    updates: {
      status: CmStatus;
      assignedTo: string;
      rootCause: string;
      repairAction: string;
      partsUsed: string;
      resolvedByName: string;
      vendorId: string;
      repairCost: number;
    }
  ) => Promise<void>;
}

const PRIORITY_LABELS: Record<CmPriority, string> = {
  low: 'ปกติ (Low)',
  medium: 'ปานกลาง (Medium)',
  high: 'เร่งด่วน (High)',
  critical: 'วิกฤต (Critical)',
};

const STATUS_LABELS: Record<CmStatus, string> = {
  open: 'เปิดใบแจ้งซ่อม',
  assigned: 'มอบหมายช่างแล้ว',
  in_progress: 'กำลังดำเนินการซ่อม',
  resolved: 'ซ่อมเสร็จรอตรวจสอบ',
  closed: 'ปิดงานเรียบร้อย',
};

export function CmTicketsView({
  buildings,
  rooms,
  equipment,
  vendors,
  cmTickets,
  defaultStaffName,
  draftFromAlarm,
  onClearDraftAlarm,
  onCreateCmTicket,
  onUpdateCmTicket,
}: CmTicketsViewProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'done'>('all');
  const [serviceGroupFilter, setServiceGroupFilter] = useState<'all' | AcServiceGroup>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [roomFilter, setRoomFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | CmPriority>('all');
  const [exactStatusFilter, setExactStatusFilter] = useState<'all' | CmStatus>('all');
  const [vendorFilter, setVendorFilter] = useState<string>('all');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingTicket, setEditingTicket] = useState<CmTicket | null>(null);
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useViewMode('cm_tickets', 'table');

  const [newForm, setNewForm] = useState<CmFormInput>({
    serviceGroup: 'specialized',
    departmentName: '',
    buildingId: '',
    buildingName: '',
    floor: '',
    roomId: '',
    equipmentId: '',
    issueTitle: '',
    issueDescription: '',
    priority: 'high',
    reportedByName: defaultStaffName,
    assignedTo: '',
    vendorId: '',
    vendorName: '',
    repairCost: 0,
    linkedAlarmId: undefined,
  });

  const [updateForm, setUpdateForm] = useState({
    status: 'in_progress' as CmStatus,
    assignedTo: '',
    rootCause: '',
    repairAction: '',
    partsUsed: '',
    resolvedByName: '',
    vendorId: '',
    repairCost: 0,
  });

  const roomMap = useMemo(() => {
    const map = new Map<string, ControlledRoom>();
    for (const r of rooms) map.set(r.id, r);
    return map;
  }, [rooms]);

  const equipmentMap = useMemo(() => {
    const map = new Map<string, HvacEquipment>();
    for (const eq of equipment) map.set(eq.id, eq);
    return map;
  }, [equipment]);

  // Open prefilled CM modal when triggered from an Alarm
  useEffect(() => {
    if (draftFromAlarm) {
      const alarmRoom = roomMap.get(draftFromAlarm.roomId);
      const loc = alarmRoom ? extractBuildingAndFloor(alarmRoom) : null;
      const matchedBld =
        (alarmRoom?.buildingId
          ? buildings.find((b) => b.id === alarmRoom.buildingId)
          : undefined) ||
        (loc ? buildings.find((b) => b.name === loc.buildingName) : undefined);

      setNewForm({
        serviceGroup: 'specialized',
        departmentName: '',
        buildingId: matchedBld?.id || alarmRoom?.buildingId || '',
        buildingName: matchedBld?.name || loc?.buildingName || '',
        floor: loc && loc.floorLabel !== 'ไม่ระบุชั้น' ? loc.floorLabel : '',
        roomId: draftFromAlarm.roomId,
        equipmentId: '',
        issueTitle: `แก้ไขค่าผิดเกณฑ์: ${draftFromAlarm.roomName}`,
        issueDescription: `${draftFromAlarm.message} (ค่าที่วัดได้: ${draftFromAlarm.measuredValue} / มาตรฐาน: ${draftFromAlarm.standardRange})`,
        priority: draftFromAlarm.severity === 'critical' ? 'critical' : 'high',
        reportedByName: defaultStaffName,
        assignedTo: '',
        vendorId: '',
        vendorName: '',
        repairCost: 0,
        linkedAlarmId: draftFromAlarm.id,
      });
      setCreateOpen(true);
    }
  }, [draftFromAlarm, defaultStaffName, roomMap, buildings]);

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms, equipment, cmTickets),
    [buildings, rooms, equipment, cmTickets]
  );

  // Unified building choices for the Create CM modal (registered buildings + any legacy names)
  const formBuildingChoices = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ id: string; code: string; name: string; floors: string[] }> = [];

    for (const b of buildings) {
      const name = b.name.trim();
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const opt = locationOptions.find((o) => o.name === name);
      const floorSet = new Set<string>([...(b.floors || []), ...(opt?.floors || [])]);
      list.push({
        id: b.id,
        code: b.code,
        name,
        floors: Array.from(floorSet).sort((a, bFloor) =>
          a.localeCompare(bFloor, 'th', { numeric: true })
        ),
      });
    }

    for (const opt of locationOptions) {
      if (seen.has(opt.name)) continue;
      seen.add(opt.name);
      list.push({
        id: '',
        code: '',
        name: opt.name,
        floors: opt.floors,
      });
    }

    return list;
  }, [buildings, locationOptions]);

  const availableFloors = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, buildingFilter),
    [locationOptions, buildingFilter]
  );

  const locationFilteredRooms = useMemo(
    () => rooms.filter((r) => roomMatchesLocation(r, buildingFilter, floorFilter)),
    [rooms, buildingFilter, floorFilter]
  );

  const hasDetailedFilters =
    serviceGroupFilter !== 'all' ||
    searchQuery.trim() !== '' ||
    buildingFilter !== 'all' ||
    floorFilter !== 'all' ||
    roomFilter !== 'all' ||
    priorityFilter !== 'all' ||
    exactStatusFilter !== 'all' ||
    vendorFilter !== 'all';

  const resetDetailedFilters = () => {
    setServiceGroupFilter('all');
    setSearchQuery('');
    setBuildingFilter('all');
    setFloorFilter('all');
    setRoomFilter('all');
    setPriorityFilter('all');
    setExactStatusFilter('all');
    setVendorFilter('all');
  };

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cmTickets.filter((t) => {
      const ticketGroup = getCmServiceGroup(t, equipmentMap);
      if (serviceGroupFilter !== 'all' && ticketGroup !== serviceGroupFilter) return false;
      const isDone = t.status === 'resolved' || t.status === 'closed';
      if (statusFilter === 'active' && isDone) return false;
      if (statusFilter === 'done' && !isDone) return false;
      if (exactStatusFilter !== 'all' && t.status !== exactStatusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (roomFilter !== 'all' && t.roomId !== roomFilter) return false;
      if (vendorFilter === '__inhouse__' && (t.vendorId || t.vendorName)) return false;
      if (vendorFilter !== 'all' && vendorFilter !== '__inhouse__' && t.vendorId !== vendorFilter) {
        return false;
      }

      if (!cmTicketMatchesLocation(t, roomMap, buildingFilter, floorFilter, equipmentMap)) {
        return false;
      }

      if (q) {
        const loc = resolveCmTicketLocation(t, roomMap, equipmentMap);
        const haystack = [
          t.ticketCode,
          t.issueTitle,
          t.issueDescription,
          t.roomName || '',
          t.departmentName || '',
          t.equipmentName || '',
          t.vendorName || '',
          t.reportedByName,
          t.assignedTo || '',
          t.rootCause || '',
          t.repairAction || '',
          loc.buildingName,
          loc.floorLabel,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    cmTickets,
    serviceGroupFilter,
    statusFilter,
    exactStatusFilter,
    priorityFilter,
    roomFilter,
    vendorFilter,
    roomMap,
    equipmentMap,
    buildingFilter,
    floorFilter,
    searchQuery,
  ]);

  const filteredTotalRepairCost = useMemo(
    () => filteredTickets.reduce((sum, t) => sum + (t.repairCost || 0), 0),
    [filteredTickets]
  );

  const selectedFormBuilding = useMemo(
    () =>
      formBuildingChoices.find(
        (b) =>
          (newForm.buildingId && b.id === newForm.buildingId) ||
          (newForm.buildingName && b.name === newForm.buildingName)
      ),
    [formBuildingChoices, newForm.buildingId, newForm.buildingName]
  );

  const formFloorOptions = useMemo(
    () => selectedFormBuilding?.floors || [],
    [selectedFormBuilding]
  );

  const formFilteredRooms = useMemo(() => {
    if (!newForm.buildingName) return rooms;
    return rooms.filter((r) =>
      roomMatchesLocation(r, newForm.buildingName, newForm.floor || 'all')
    );
  }, [rooms, newForm.buildingName, newForm.floor]);

  const formFilteredEquipment = useMemo(() => {
    if (newForm.roomId) {
      return equipment.filter((e) => e.roomId === newForm.roomId);
    }
    if (!newForm.buildingName) return equipment;
    return equipment.filter((e) =>
      equipmentMatchesLocation(e, roomMap, newForm.buildingName, newForm.floor || 'all')
    );
  }, [equipment, roomMap, newForm.roomId, newForm.buildingName, newForm.floor]);

  const openNewModal = () => {
    onClearDraftAlarm();
    const preferredBuilding =
      (buildingFilter !== 'all'
        ? formBuildingChoices.find((b) => b.name === buildingFilter)
        : undefined) || formBuildingChoices[0];
    const preferredFloor =
      floorFilter !== 'all' && preferredBuilding?.floors.includes(floorFilter)
        ? floorFilter
        : '';
    const preferredRoom =
      roomFilter !== 'all'
        ? rooms.find(
            (r) =>
              r.id === roomFilter &&
              (!preferredBuilding ||
                roomMatchesLocation(r, preferredBuilding.name, preferredFloor || 'all'))
          )
        : undefined;

    setNewForm({
      serviceGroup: preferredRoom ? 'specialized' : serviceGroupFilter === 'general' ? 'general' : 'specialized',
      departmentName: '',
      buildingId: preferredBuilding?.id || '',
      buildingName: preferredBuilding?.name || '',
      floor: preferredFloor,
      roomId: preferredRoom?.id || '',
      equipmentId: '',
      issueTitle: '',
      issueDescription: '',
      priority: 'high',
      reportedByName: defaultStaffName,
      assignedTo: '',
      vendorId: '',
      vendorName: '',
      repairCost: 0,
      linkedAlarmId: undefined,
    });
    setCreateOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onCreateCmTicket(newForm);
      setCreateOpen(false);
      onClearDraftAlarm();
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (ticket: CmTicket) => {
    setEditingTicket(ticket);
    setUpdateForm({
      status: ticket.status === 'open' ? 'assigned' : ticket.status,
      assignedTo: ticket.assignedTo || defaultStaffName,
      rootCause: ticket.rootCause || '',
      repairAction: ticket.repairAction || '',
      partsUsed: ticket.partsUsed || '',
      resolvedByName: ticket.resolvedByName || ticket.assignedTo || defaultStaffName,
      vendorId: ticket.vendorId || '',
      repairCost: ticket.repairCost || 0,
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTicket) return;
    setSaving(true);
    try {
      await onUpdateCmTicket(editingTicket, updateForm);
      setEditingTicket(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            แจ้งซ่อมและติดตามงานแก้ไข (Corrective Maintenance · CM)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            บันทึกใบแจ้งซ่อม มอบหมายช่าง บันทึกสาเหตุ การแก้ไข อะไหล่ และปิดงานเพื่อตรวจสอบย้อนหลัง
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'ทั้งหมด' },
                { id: 'active', label: 'ค้างดำเนินการ' },
                { id: 'done', label: 'ซ่อมเสร็จ/ปิดงาน' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={buildings.length === 0 && rooms.length === 0}
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>เปิดใบแจ้งซ่อม CM</span>
          </button>
        </div>
      </div>

      {/* Detailed Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-800">
            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span>กรองใบแจ้งซ่อมแบบละเอียด</span>
            <span className="font-mono font-normal text-slate-500 tabular-nums">
              · แสดง {filteredTickets.length} จาก {cmTickets.length} ใบงาน · ค่าซ่อมรวม{' '}
              <strong className="text-slate-900">{formatCurrencyTHB(filteredTotalRepairCost)}</strong>
            </span>
          </div>
          {hasDetailedFilters && (
            <button
              type="button"
              onClick={resetDetailedFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>ล้างตัวกรอง</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาเลขใบงาน / หอผู้ป่วย / อาการ / บริษัท..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

          <select
            value={serviceGroupFilter}
            onChange={(e) => setServiceGroupFilter(e.target.value as 'all' | AcServiceGroup)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">หมวดแอร์: ทั้งหมด (1 + 2)</option>
            <option value="specialized">หมวด 1: แอร์เฉพาะทาง (OR/แรงดัน)</option>
            <option value="general">หมวด 2: แอร์ทั่วไป (หอผู้ป่วย/สำนักงาน)</option>
          </select>

          <select
            value={buildingFilter}
            onChange={(e) => {
              setBuildingFilter(e.target.value);
              setFloorFilter('all');
              setRoomFilter('all');
            }}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">อาคาร: ทั้งหมด</option>
            {locationOptions.map((opt) => (
              <option key={opt.name} value={opt.name}>
                {opt.name}
              </option>
            ))}
          </select>

          <select
            value={floorFilter}
            onChange={(e) => {
              setFloorFilter(e.target.value);
              setRoomFilter('all');
            }}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">ชั้น: ทั้งหมด</option>
            {availableFloors.map((fl) => (
              <option key={fl} value={fl}>
                {fl}
              </option>
            ))}
          </select>

          <select
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">ห้องควบคุม: ทั้งหมด</option>
            {locationFilteredRooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} — {r.name}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | CmPriority)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">ความเร่งด่วน: ทั้งหมด</option>
            {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={exactStatusFilter}
            onChange={(e) => setExactStatusFilter(e.target.value as 'all' | CmStatus)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">สถานะละเอียด: ทั้งหมด</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">บริษัทผู้ดูแล: ทั้งหมด</option>
            <option value="__inhouse__">ทีมช่างโรงพยาบาล (ดำเนินการเอง)</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Tickets Table / Card / Detailed */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 bg-slate-50/40">
          <span className="text-xs font-medium text-slate-600 font-mono tabular-nums">
            แสดงใบแจ้งซ่อม {filteredTickets.length} ใบงาน
          </span>
          <ViewModeSwitcher value={viewMode} onChange={setViewMode} />
        </div>

        {viewMode === 'table' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">เลขใบงาน / ความเร่งด่วน</th>
                <th className="py-3 px-4">ห้อง / อาคาร / อาการแจ้งซ่อม</th>
                <th className="py-3 px-4">ผู้แจ้ง / ผู้รับผิดชอบซ่อม</th>
                <th className="py-3 px-4">บริษัทผู้ดูแล / ค่าซ่อม</th>
                <th className="py-3 px-4">การแก้ไข / อะไหล่</th>
                <th className="py-3 px-4">สถานะงาน</th>
                <th className="py-3 px-4 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    ไม่มีรายการใบแจ้งซ่อมตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                filteredTickets.map((ticket) => {
                  const loc = resolveCmTicketLocation(ticket, roomMap, equipmentMap);
                  const ticketGroup = getCmServiceGroup(ticket, equipmentMap);
                  return (
                    <tr key={ticket.id} className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs font-semibold text-slate-900">
                          {ticket.ticketCode}
                        </p>
                        <p
                          className={`text-xs mt-0.5 font-medium ${
                            ticket.priority === 'critical'
                              ? 'text-red-700'
                              : ticket.priority === 'high'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {PRIORITY_LABELS[ticket.priority]}
                        </p>
                        <p
                          className={`text-[11px] mt-0.5 font-medium ${
                            ticketGroup === 'general' ? 'text-blue-700' : 'text-teal-700'
                          }`}
                        >
                          {AC_SERVICE_GROUP_SHORT_LABELS[ticketGroup]}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <p className="font-medium text-slate-900">{ticket.issueTitle}</p>
                        <p className="text-xs text-teal-800 font-medium mt-0.5">
                          {loc.buildingName}
                          {loc.floorLabel && loc.floorLabel !== 'ไม่ระบุชั้น'
                            ? ` · ${loc.floorLabel}`
                            : ''}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {ticket.roomName || ticket.departmentName || 'พื้นที่ทั่วไปในอาคาร'}
                          {ticket.equipmentName ? ` · ${ticket.equipmentName}` : ''}
                        </p>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                          {ticket.issueDescription}
                        </p>
                      </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      <p>แจ้งโดย: {ticket.reportedByName}</p>
                      <p className="text-slate-900 font-medium mt-0.5">
                        ผู้ซ่อม: {ticket.assignedTo || 'รอมอบหมาย'}
                      </p>
                      {ticket.resolvedDate && (
                        <p className="text-emerald-700 font-mono mt-0.5">
                          เสร็จ {formatThaiDate(ticket.resolvedDate)}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <p className="text-slate-800 font-medium">
                        {ticket.vendorName || 'ทีมช่างโรงพยาบาล'}
                      </p>
                      <p className="font-mono tabular-nums text-teal-800 mt-0.5">
                        {formatCurrencyTHB(ticket.repairCost || 0)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                      {ticket.repairAction ? (
                        <>
                          <p className="text-slate-800 line-clamp-2">{ticket.repairAction}</p>
                          {ticket.partsUsed && (
                            <p className="text-slate-500 mt-0.5">อะไหล่: {ticket.partsUsed}</p>
                          )}
                        </>
                      ) : (
                        <span className="text-slate-400">ยังไม่มีบันทึกการแก้ไข</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      {ticket.status === 'closed' || ticket.status === 'resolved' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {STATUS_LABELS[ticket.status]}
                        </span>
                      ) : ticket.status === 'in_progress' ? (
                        <span className="text-blue-700 font-medium">
                          {STATUS_LABELS[ticket.status]}
                        </span>
                      ) : (
                        <span className="text-amber-700 font-medium">
                          {STATUS_LABELS[ticket.status]}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {ticket.status !== 'closed' ? (
                        <button
                          type="button"
                          onClick={() => openEditModal(ticket)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 cursor-pointer"
                        >
                          <Wrench className="w-3 h-3" />
                          <span>อัปเดตงาน</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">ปิดงานแล้ว</span>
                      )}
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
            {filteredTickets.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                ไม่มีรายการใบแจ้งซ่อมตามเงื่อนไขที่เลือก
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {filteredTickets.map((ticket) => {
                  const loc = resolveCmTicketLocation(ticket, roomMap, equipmentMap);
                  const ticketGroup = getCmServiceGroup(ticket, equipmentMap);
                  return (
                    <div
                      key={ticket.id}
                      className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 text-xs">
                          <span className="font-mono font-semibold text-slate-900">
                            {ticket.ticketCode}
                          </span>
                          <span
                            className={`font-medium shrink-0 ${
                              ticket.priority === 'critical'
                                ? 'text-red-700'
                                : ticket.priority === 'high'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            {PRIORITY_LABELS[ticket.priority]}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 mt-1.5 line-clamp-2">
                          {ticket.issueTitle}
                        </p>
                        <p className="text-xs text-teal-800 mt-1">
                          {loc.buildingName}
                          {loc.floorLabel && loc.floorLabel !== 'ไม่ระบุชั้น'
                            ? ` · ${loc.floorLabel}`
                            : ''}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          <span className={ticketGroup === 'general' ? 'text-blue-700 font-medium' : 'text-teal-700 font-medium'}>
                            {AC_SERVICE_GROUP_SHORT_LABELS[ticketGroup]}
                          </span>{' '}
                          · {ticket.roomName || ticket.departmentName || 'พื้นที่ทั่วไป'}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-100 text-xs">
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-400">ผู้รับผิดชอบ</p>
                          <p className="text-slate-800 truncate">
                            {ticket.assignedTo || 'รอมอบหมาย'}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] text-slate-400">ค่าซ่อม</p>
                          <p className="font-mono tabular-nums font-semibold text-teal-800">
                            {formatCurrencyTHB(ticket.repairCost || 0)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                        <span
                          className={`font-medium ${
                            ticket.status === 'closed' || ticket.status === 'resolved'
                              ? 'text-emerald-700'
                              : ticket.status === 'in_progress'
                                ? 'text-blue-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {STATUS_LABELS[ticket.status]}
                        </span>
                        {ticket.status !== 'closed' ? (
                          <button
                            type="button"
                            onClick={() => openEditModal(ticket)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 cursor-pointer"
                          >
                            <Wrench className="w-3 h-3" />
                            <span>อัปเดตงาน</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">ปิดงานแล้ว</span>
                        )}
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
            {filteredTickets.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                ไม่มีรายการใบแจ้งซ่อมตามเงื่อนไขที่เลือก
              </p>
            ) : (
              filteredTickets.map((ticket) => {
                const loc = resolveCmTicketLocation(ticket, roomMap, equipmentMap);
                const ticketGroup = getCmServiceGroup(ticket, equipmentMap);
                return (
                  <div key={ticket.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/60">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900">
                            {ticket.ticketCode}
                          </span>
                          <span
                            className={`text-xs font-medium ${
                              ticket.priority === 'critical'
                                ? 'text-red-700'
                                : ticket.priority === 'high'
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                            }`}
                          >
                            {PRIORITY_LABELS[ticket.priority]}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span
                            className={`text-xs font-medium ${
                              ticket.status === 'closed' || ticket.status === 'resolved'
                                ? 'text-emerald-700'
                                : ticket.status === 'in_progress'
                                  ? 'text-blue-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {STATUS_LABELS[ticket.status]}
                          </span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900 mt-1">
                          {ticket.issueTitle}
                        </h4>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className={ticketGroup === 'general' ? 'text-blue-700 font-medium' : 'text-teal-700 font-medium'}>
                            {AC_SERVICE_GROUP_SHORT_LABELS[ticketGroup]}
                          </span>{' '}
                          · {loc.buildingName}
                          {loc.floorLabel && loc.floorLabel !== 'ไม่ระบุชั้น'
                            ? ` · ${loc.floorLabel}`
                            : ''}{' '}
                          · {ticket.roomName || ticket.departmentName || 'พื้นที่ทั่วไปในอาคาร'}
                          {ticket.equipmentName ? ` · ${ticket.equipmentName}` : ''}
                        </p>
                      </div>
                      {ticket.status !== 'closed' && (
                        <button
                          type="button"
                          onClick={() => openEditModal(ticket)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 self-start shrink-0 cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>อัปเดตงานซ่อม</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/70 border border-slate-200/80 rounded-lg p-3 text-xs">
                      <div>
                        <p className="text-slate-500">ผู้แจ้งซ่อม</p>
                        <p className="text-slate-900 font-medium mt-0.5">{ticket.reportedByName}</p>
                      </div>
                      <div>
                        <p className="text-slate-500">ผู้รับผิดชอบซ่อม</p>
                        <p className="text-slate-900 font-medium mt-0.5">
                          {ticket.assignedTo || 'รอมอบหมาย'}
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">บริษัทผู้ดูแล / ค่าซ่อม</p>
                        <p className="text-slate-900 font-medium mt-0.5">
                          {ticket.vendorName || 'ทีมช่างโรงพยาบาล'} ·{' '}
                          <span className="font-mono tabular-nums text-teal-800">
                            {formatCurrencyTHB(ticket.repairCost || 0)}
                          </span>
                        </p>
                      </div>
                      <div>
                        <p className="text-slate-500">วันที่ซ่อมเสร็จ</p>
                        <p className="font-mono tabular-nums text-slate-900 mt-0.5">
                          {ticket.resolvedDate ? formatThaiDate(ticket.resolvedDate) : '-'}
                        </p>
                      </div>
                    </div>

                    <div className="text-xs space-y-1">
                      <p className="text-slate-700">
                        <span className="font-medium text-slate-900">อาการที่พบ:</span>{' '}
                        {ticket.issueDescription}
                      </p>
                      {ticket.rootCause && (
                        <p className="text-slate-700">
                          <span className="font-medium text-slate-900">สาเหตุ:</span>{' '}
                          {ticket.rootCause}
                        </p>
                      )}
                      {ticket.repairAction && (
                        <p className="text-teal-800">
                          <span className="font-medium">การแก้ไข:</span> {ticket.repairAction}
                          {ticket.partsUsed ? ` · อะไหล่: ${ticket.partsUsed}` : ''}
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

      {/* Create CM Ticket Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">เปิดใบแจ้งซ่อมใหม่ (CM)</h3>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  onClearDraftAlarm();
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    อาคารที่เกิดปัญหา <span className="text-red-600">*</span>
                  </label>
                  <select
                    required
                    value={newForm.buildingName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      const found = formBuildingChoices.find((b) => b.name === nextName);
                      setNewForm({
                        ...newForm,
                        buildingId: found?.id || '',
                        buildingName: nextName,
                        floor: '',
                        roomId: '',
                        equipmentId: '',
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">-- เลือกอาคาร --</option>
                    {formBuildingChoices.map((b) => (
                      <option key={b.name} value={b.name}>
                        {b.code ? `${b.code} — ${b.name}` : b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชั้น (ตามทะเบียนอาคาร)
                  </label>
                  <select
                    value={newForm.floor}
                    onChange={(e) => {
                      const nextFloor = e.target.value;
                      const currentRoom = newForm.roomId ? roomMap.get(newForm.roomId) : undefined;
                      const keepRoom =
                        currentRoom &&
                        roomMatchesLocation(currentRoom, newForm.buildingName || 'all', nextFloor || 'all');
                      const currentEq = newForm.equipmentId
                        ? equipmentMap.get(newForm.equipmentId)
                        : undefined;
                      const keepEq =
                        currentEq &&
                        equipmentMatchesLocation(
                          currentEq,
                          roomMap,
                          newForm.buildingName || 'all',
                          nextFloor || 'all'
                        );
                      setNewForm({
                        ...newForm,
                        floor: nextFloor,
                        roomId: keepRoom ? newForm.roomId : '',
                        equipmentId: keepEq ? newForm.equipmentId : '',
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">ไม่ระบุชั้น / ทั้งอาคาร</option>
                    {formFloorOptions.map((fl) => (
                      <option key={fl} value={fl}>
                        {fl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ห้องควบคุมในอาคารนี้ (ถ้ามี · {formFilteredRooms.length} ห้อง)
                  </label>
                  <select
                    value={newForm.roomId}
                    onChange={(e) => {
                      const nextRoomId = e.target.value;
                      const chosenRoom = nextRoomId ? roomMap.get(nextRoomId) : undefined;
                      const chosenLoc = chosenRoom ? extractBuildingAndFloor(chosenRoom) : null;
                      const matchedBld = chosenRoom
                        ? buildings.find(
                            (b) =>
                              (chosenRoom.buildingId && b.id === chosenRoom.buildingId) ||
                              (chosenLoc && b.name === chosenLoc.buildingName)
                          )
                        : undefined;
                      setNewForm({
                        ...newForm,
                        serviceGroup: nextRoomId ? 'specialized' : newForm.serviceGroup,
                        buildingId: matchedBld?.id || newForm.buildingId,
                        buildingName: matchedBld?.name || chosenLoc?.buildingName || newForm.buildingName,
                        floor:
                          chosenLoc && chosenLoc.floorLabel !== 'ไม่ระบุชั้น'
                            ? chosenLoc.floorLabel
                            : newForm.floor,
                        roomId: nextRoomId,
                        equipmentId: '',
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">พื้นที่ทั่วไปในอาคาร / ไม่ระบุห้องควบคุม</option>
                    {formFilteredRooms.map((r) => {
                      const loc = extractBuildingAndFloor(r);
                      return (
                        <option key={r.id} value={r.id}>
                          {r.code} — {r.name}
                          {loc.floorLabel && loc.floorLabel !== 'ไม่ระบุชั้น'
                            ? ` (${loc.floorLabel})`
                            : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    เครื่องปรับอากาศ / อุปกรณ์ในบริเวณนี้ ({formFilteredEquipment.length} เครื่อง)
                  </label>
                  <select
                    value={newForm.equipmentId}
                    onChange={(e) => {
                      const nextEqId = e.target.value;
                      const eq = formFilteredEquipment.find((item) => item.id === nextEqId);
                      const eqLoc = eq ? resolveEquipmentLocation(eq, roomMap) : null;
                      setNewForm({
                        ...newForm,
                        serviceGroup: eq ? getEquipmentServiceGroup(eq) : newForm.serviceGroup,
                        departmentName: eq?.departmentName || newForm.departmentName,
                        equipmentId: nextEqId,
                        floor:
                          !newForm.floor && eqLoc && eqLoc.floorLabel !== 'ไม่ระบุชั้น'
                            ? eqLoc.floorLabel
                            : newForm.floor,
                        roomId: !newForm.roomId && eq?.roomId ? eq.roomId : newForm.roomId,
                        vendorId: eq?.vendorId || newForm.vendorId,
                        vendorName: eq?.vendorName || newForm.vendorName,
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    <option value="">ไม่ระบุเครื่อง / ทั้งพื้นที่หรือทั้งห้อง</option>
                    {formFilteredEquipment.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.assetCode} — {eq.name}
                        {eq.departmentName ? ` [${eq.departmentName}]` : eq.floor ? ` (${eq.floor})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    หัวข้ออาการขัดข้อง
                  </label>
                  <input
                    required
                    maxLength={150}
                    value={newForm.issueTitle}
                    onChange={(e) => setNewForm({ ...newForm, issueTitle: e.target.value })}
                    placeholder="เช่น แรงดันลบตกกว่าเกณฑ์ หรือ อุณหภูมิห้องผ่าตัดสูงผิดปกติ"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รายละเอียดอาการและค่าที่ตรวจพบ
                  </label>
                  <textarea
                    required
                    rows={3}
                    maxLength={800}
                    value={newForm.issueDescription}
                    onChange={(e) =>
                      setNewForm({ ...newForm, issueDescription: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ระดับความเร่งด่วน</label>
                  <select
                    value={newForm.priority}
                    onChange={(e) =>
                      setNewForm({ ...newForm, priority: e.target.value as CmPriority })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ผู้แจ้งซ่อม</label>
                  <input
                    required
                    maxLength={100}
                    value={newForm.reportedByName}
                    onChange={(e) => setNewForm({ ...newForm, reportedByName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    บริษัทผู้ดูแล / ผู้รับเหมาซ่อม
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
                    ค่าซ่อมประมาณการ (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    step={50}
                    value={newForm.repairCost}
                    onChange={(e) =>
                      setNewForm({
                        ...newForm,
                        repairCost: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    มอบหมายผู้รับผิดชอบซ่อม (เว้นว่างได้หากยังรอมอบหมาย)
                  </label>
                  <input
                    maxLength={100}
                    value={newForm.assignedTo}
                    onChange={(e) => setNewForm({ ...newForm, assignedTo: e.target.value })}
                    placeholder="เช่น นายสมชาย วิศวกรรม หรือ ทีมช่างปรับอากาศ ชุด A"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              </div>
              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(false);
                    onClearDraftAlarm();
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังเปิดใบงาน...' : 'ยืนยันเปิดใบแจ้งซ่อม'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update CM Ticket Modal */}
      {editingTicket && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  อัปเดตงานซ่อม · {editingTicket.ticketCode}
                </h3>
                <p className="text-xs text-slate-500">
                  {(() => {
                    const loc = resolveCmTicketLocation(editingTicket, roomMap, equipmentMap);
                    return `${loc.buildingName}${
                      loc.floorLabel && loc.floorLabel !== 'ไม่ระบุชั้น' ? ` · ${loc.floorLabel}` : ''
                    } · ${editingTicket.roomName || editingTicket.departmentName || 'พื้นที่ทั่วไปในอาคาร'}`;
                  })()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTicket(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">สถานะใบงาน</label>
                  <select
                    value={updateForm.status}
                    onChange={(e) =>
                      setUpdateForm({ ...updateForm, status: e.target.value as CmStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {Object.entries(STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ผู้รับผิดชอบ / ช่างผู้ซ่อม
                  </label>
                  <input
                    required
                    maxLength={100}
                    value={updateForm.assignedTo}
                    onChange={(e) => setUpdateForm({ ...updateForm, assignedTo: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    สาเหตุของปัญหา (Root Cause)
                  </label>
                  <input
                    maxLength={500}
                    value={updateForm.rootCause}
                    onChange={(e) => setUpdateForm({ ...updateForm, rootCause: e.target.value })}
                    placeholder="ระบุสาเหตุที่ตรวจพบ..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รายละเอียดการแก้ไขและผลทดสอบหลังซ่อม
                  </label>
                  <textarea
                    rows={3}
                    maxLength={800}
                    value={updateForm.repairAction}
                    onChange={(e) =>
                      setUpdateForm({ ...updateForm, repairAction: e.target.value })
                    }
                    placeholder="ระบุขั้นตอนการซ่อมและค่าที่วัดได้หลังซ่อมเสร็จ..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    อะไหล่ / วัสดุที่ใช้
                  </label>
                  <input
                    maxLength={400}
                    value={updateForm.partsUsed}
                    onChange={(e) => setUpdateForm({ ...updateForm, partsUsed: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชื่อผู้ปิดงานซ่อม
                  </label>
                  <input
                    maxLength={100}
                    value={updateForm.resolvedByName}
                    onChange={(e) =>
                      setUpdateForm({ ...updateForm, resolvedByName: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    บริษัทผู้ดูแล / ผู้รับเหมาซ่อม
                  </label>
                  <select
                    value={updateForm.vendorId}
                    onChange={(e) => setUpdateForm({ ...updateForm, vendorId: e.target.value })}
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
                    ค่าซ่อมบำรุงจริง (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    step={50}
                    value={updateForm.repairCost}
                    onChange={(e) =>
                      setUpdateForm({
                        ...updateForm,
                        repairCost: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingTicket(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกความคืบหน้า'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
