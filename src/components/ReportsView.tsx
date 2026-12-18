import { useMemo, useState } from 'react';
import {
  Building2,
  Cpu,
  Download,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Wind,
  Briefcase,
} from 'lucide-react';
import {
  buildLocationFilterOptions,
  cmTicketMatchesLocation,
  equipmentMatchesLocation,
  getCmServiceGroup,
  getEquipmentServiceGroup,
  getFloorsForBuildingSelection,
  getPmServiceGroup,
  pmPlanMatchesLocation,
  resolveCmTicketLocation,
  resolveEquipmentLocation,
  resolvePmPlanLocation,
  roomMatchesLocation,
} from '../lib/filterUtils';
import {
  AC_SERVICE_GROUP_SHORT_LABELS,
  exportCsvWithBom,
  extractBuildingAndFloor,
  formatCurrencyTHB,
  formatPressure,
  formatThaiDate,
  PM_FREQUENCY_LABELS,
  PRESSURE_MODE_LABELS,
  ROOM_TYPE_LABELS,
  todayIsoDate,
} from '../lib/validation';
import type {
  AcServiceGroup,
  CmTicket,
  ControlledRoom,
  DailyInspection,
  HospitalBuilding,
  HvacEquipment,
  MaintenanceVendor,
  PmPlan,
  PressureMode,
  ReadinessStatus,
  RoomType,
} from '../types/hvac';

interface ReportsViewProps {
  buildings: HospitalBuilding[];
  rooms: ControlledRoom[];
  equipment: HvacEquipment[];
  vendors: MaintenanceVendor[];
  inspections: DailyInspection[];
  pmPlans: PmPlan[];
  cmTickets: CmTicket[];
}

type ReportPeriod = 'daily' | 'monthly' | 'annual';
type CostBreakdownMode = 'unit' | 'building' | 'vendor';
type CostTimeScope = 'all' | 'period';

const INHOUSE_VENDOR_KEY = '__inhouse__';
const INHOUSE_VENDOR_LABEL = 'ทีมช่างโรงพยาบาล (ดำเนินการเอง)';

export function ReportsView({
  buildings,
  rooms,
  equipment,
  vendors,
  inspections,
  pmPlans,
  cmTickets,
}: ReportsViewProps) {
  const today = todayIsoDate();
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [targetDate, setTargetDate] = useState<string>(today);
  const [targetMonth, setTargetMonth] = useState<string>(today.slice(0, 7));
  const [targetYear, setTargetYear] = useState<string>(today.slice(0, 4));

  // Detailed filters
  const [serviceGroupFilter, setServiceGroupFilter] = useState<'all' | AcServiceGroup>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [roomTypeFilter, setRoomTypeFilter] = useState<'all' | RoomType>('all');
  const [pressureFilter, setPressureFilter] = useState<'all' | PressureMode>('all');
  const [readinessFilter, setReadinessFilter] = useState<'all' | ReadinessStatus>('all');
  const [vendorFilter, setVendorFilter] = useState<string>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');

  // Cost breakdown controls
  const [costMode, setCostMode] = useState<CostBreakdownMode>('unit');
  const [costScope, setCostScope] = useState<CostTimeScope>('all');

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms, equipment, cmTickets),
    [buildings, rooms, equipment, cmTickets]
  );

  const availableFloors = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, buildingFilter),
    [locationOptions, buildingFilter]
  );

  const brandOptions = useMemo(() => {
    const set = new Set<string>();
    for (const eq of equipment) {
      if (eq.brand && eq.brand !== '-') set.add(eq.brand);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [equipment]);

  const roomMap = useMemo(() => new Map(rooms.map((r) => [r.id, r])), [rooms]);
  const vendorMap = useMemo(() => new Map(vendors.map((v) => [v.id, v])), [vendors]);
  const equipmentMap = useMemo(() => new Map(equipment.map((e) => [e.id, e])), [equipment]);

  // Rooms matching location / type / pressure / readiness / search
  const filteredRooms = useMemo(() => {
    if (serviceGroupFilter === 'general') return [];
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((room) => {
      if (!roomMatchesLocation(room, buildingFilter, floorFilter)) return false;
      if (roomTypeFilter !== 'all' && room.roomType !== roomTypeFilter) return false;
      if (pressureFilter !== 'all' && room.pressureMode !== pressureFilter) return false;
      if (readinessFilter !== 'all' && room.readinessStatus !== readinessFilter) return false;

      if (vendorFilter !== 'all' || brandFilter !== 'all') {
        const roomEq = equipment.filter((e) => e.roomId === room.id);
        const matchesEq = roomEq.some((e) => {
          const vendorOk =
            vendorFilter === 'all'
              ? true
              : vendorFilter === INHOUSE_VENDOR_KEY
                ? !e.vendorId && !e.vendorName
                : e.vendorId === vendorFilter;
          const brandOk = brandFilter === 'all' ? true : e.brand === brandFilter;
          return vendorOk && brandOk;
        });
        if (!matchesEq) return false;
      }

      if (q) {
        const { buildingName, floorLabel } = extractBuildingAndFloor(room);
        const roomEqText = equipment
          .filter((e) => e.roomId === room.id)
          .map((e) => `${e.assetCode} ${e.durableGoodsNo || ''} ${e.name} ${e.brand} ${e.vendorName || ''}`)
          .join(' ');
        const haystack = `${room.code} ${room.name} ${buildingName} ${floorLabel} ${
          room.latestInspectorName || ''
        } ${roomEqText}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    serviceGroupFilter,
    rooms,
    equipment,
    buildingFilter,
    floorFilter,
    roomTypeFilter,
    pressureFilter,
    readinessFilter,
    vendorFilter,
    brandFilter,
    searchQuery,
  ]);

  const filteredRoomIds = useMemo(
    () => new Set(filteredRooms.map((r) => r.id)),
    [filteredRooms]
  );

  // Location/type-filtered rooms (without vendor/brand narrowing) for accurate equipment/cost filtering
  const baseLocationRoomIds = useMemo(() => {
    return new Set(
      rooms
        .filter((room) => {
          if (!roomMatchesLocation(room, buildingFilter, floorFilter)) return false;
          if (roomTypeFilter !== 'all' && room.roomType !== roomTypeFilter) return false;
          if (pressureFilter !== 'all' && room.pressureMode !== pressureFilter) return false;
          if (readinessFilter !== 'all' && room.readinessStatus !== readinessFilter) return false;
          return true;
        })
        .map((r) => r.id)
    );
  }, [rooms, buildingFilter, floorFilter, roomTypeFilter, pressureFilter, readinessFilter]);

  const hasActiveFilters =
    serviceGroupFilter !== 'all' ||
    searchQuery.trim() !== '' ||
    buildingFilter !== 'all' ||
    floorFilter !== 'all' ||
    roomTypeFilter !== 'all' ||
    pressureFilter !== 'all' ||
    readinessFilter !== 'all' ||
    vendorFilter !== 'all' ||
    brandFilter !== 'all';

  const resetFilters = () => {
    setServiceGroupFilter('all');
    setSearchQuery('');
    setBuildingFilter('all');
    setFloorFilter('all');
    setRoomTypeFilter('all');
    setPressureFilter('all');
    setReadinessFilter('all');
    setVendorFilter('all');
    setBrandFilter('all');
  };

  const periodPrefix = useMemo(() => {
    if (period === 'daily') return targetDate;
    if (period === 'monthly') return targetMonth;
    return targetYear;
  }, [period, targetDate, targetMonth, targetYear]);

  const periodInspections = useMemo(
    () =>
      inspections.filter(
        (i) => i.checkDate.startsWith(periodPrefix) && filteredRoomIds.has(i.roomId)
      ),
    [inspections, periodPrefix, filteredRoomIds]
  );

  // Equipment matching all detailed filters (supports both room-linked and building-direct AC units)
  const filteredEquipment = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return equipment.filter((eq) => {
      const group = getEquipmentServiceGroup(eq);
      if (serviceGroupFilter !== 'all' && group !== serviceGroupFilter) return false;
      if (eq.roomId) {
        if (!baseLocationRoomIds.has(eq.roomId)) return false;
      } else {
        if (!equipmentMatchesLocation(eq, roomMap, buildingFilter, floorFilter)) return false;
        if (roomTypeFilter !== 'all' || pressureFilter !== 'all' || readinessFilter !== 'all') {
          return false;
        }
      }
      if (brandFilter !== 'all' && eq.brand !== brandFilter) return false;
      if (vendorFilter === INHOUSE_VENDOR_KEY && (eq.vendorId || eq.vendorName)) return false;
      if (
        vendorFilter !== 'all' &&
        vendorFilter !== INHOUSE_VENDOR_KEY &&
        eq.vendorId !== vendorFilter
      ) {
        return false;
      }
      if (q) {
        const loc = resolveEquipmentLocation(eq, roomMap);
        const haystack = [
          eq.assetCode,
          eq.durableGoodsNo || '',
          eq.name,
          eq.brand,
          eq.model,
          eq.roomName,
          eq.departmentName || '',
          eq.vendorName || '',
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
    equipment,
    serviceGroupFilter,
    baseLocationRoomIds,
    buildingFilter,
    floorFilter,
    roomTypeFilter,
    pressureFilter,
    readinessFilter,
    brandFilter,
    vendorFilter,
    searchQuery,
    roomMap,
  ]);

  // PM & CM lists filtered by category, location, vendor, brand, search, and optional cost time scope
  const filteredCostPm = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pmPlans.filter((p) => {
      if (p.status === 'cancelled') return false;
      const planGroup = getPmServiceGroup(p, equipmentMap);
      if (serviceGroupFilter !== 'all' && planGroup !== serviceGroupFilter) return false;
      if (p.roomId) {
        if (!baseLocationRoomIds.has(p.roomId)) return false;
      } else {
        if (!pmPlanMatchesLocation(p, roomMap, buildingFilter, floorFilter, equipmentMap)) {
          return false;
        }
        if (roomTypeFilter !== 'all' || pressureFilter !== 'all' || readinessFilter !== 'all') {
          return false;
        }
      }
      if (costScope === 'period') {
        const refDate = p.completedDate || p.dueDate;
        if (!refDate.startsWith(periodPrefix)) return false;
      }
      const linkedEq = p.equipmentId ? equipmentMap.get(p.equipmentId) : undefined;
      if (brandFilter !== 'all' && linkedEq?.brand !== brandFilter) return false;

      const effectiveVendorId = p.vendorId || linkedEq?.vendorId || '';
      const effectiveVendorName = p.vendorName || linkedEq?.vendorName || '';
      if (vendorFilter === INHOUSE_VENDOR_KEY && (effectiveVendorId || effectiveVendorName)) {
        return false;
      }
      if (
        vendorFilter !== 'all' &&
        vendorFilter !== INHOUSE_VENDOR_KEY &&
        effectiveVendorId !== vendorFilter
      ) {
        return false;
      }

      if (q) {
        const loc = resolvePmPlanLocation(p, roomMap, equipmentMap);
        const haystack = [
          p.title,
          p.roomName,
          p.departmentName || '',
          p.equipmentName || '',
          linkedEq?.durableGoodsNo || '',
          linkedEq?.brand || '',
          effectiveVendorName,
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
    pmPlans,
    serviceGroupFilter,
    baseLocationRoomIds,
    buildingFilter,
    floorFilter,
    roomTypeFilter,
    pressureFilter,
    readinessFilter,
    costScope,
    periodPrefix,
    equipmentMap,
    brandFilter,
    vendorFilter,
    searchQuery,
    roomMap,
  ]);

  const filteredCostCm = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cmTickets.filter((t) => {
      const ticketGroup = getCmServiceGroup(t, equipmentMap);
      if (serviceGroupFilter !== 'all' && ticketGroup !== serviceGroupFilter) return false;
      if (t.roomId) {
        if (!baseLocationRoomIds.has(t.roomId)) return false;
      } else {
        if (!cmTicketMatchesLocation(t, roomMap, buildingFilter, floorFilter, equipmentMap)) {
          return false;
        }
        if (roomTypeFilter !== 'all' || pressureFilter !== 'all' || readinessFilter !== 'all') {
          return false;
        }
      }
      if (costScope === 'period') {
        const createdIso = t.createdAt?.toDate ? t.createdAt.toDate().toISOString().slice(0, 10) : '';
        const refDate = t.resolvedDate || createdIso;
        if (refDate && !refDate.startsWith(periodPrefix)) return false;
      }
      const linkedEq = t.equipmentId ? equipmentMap.get(t.equipmentId) : undefined;
      if (brandFilter !== 'all' && linkedEq?.brand !== brandFilter) return false;

      const effectiveVendorId = t.vendorId || linkedEq?.vendorId || '';
      const effectiveVendorName = t.vendorName || linkedEq?.vendorName || '';
      if (vendorFilter === INHOUSE_VENDOR_KEY && (effectiveVendorId || effectiveVendorName)) {
        return false;
      }
      if (
        vendorFilter !== 'all' &&
        vendorFilter !== INHOUSE_VENDOR_KEY &&
        effectiveVendorId !== vendorFilter
      ) {
        return false;
      }

      if (q) {
        const loc = resolveCmTicketLocation(t, roomMap, equipmentMap);
        const haystack = [
          t.ticketCode,
          t.issueTitle,
          t.roomName || '',
          t.departmentName || '',
          t.equipmentName || '',
          linkedEq?.durableGoodsNo || '',
          linkedEq?.brand || '',
          effectiveVendorName,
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
    baseLocationRoomIds,
    buildingFilter,
    floorFilter,
    roomTypeFilter,
    pressureFilter,
    readinessFilter,
    costScope,
    periodPrefix,
    equipmentMap,
    brandFilter,
    vendorFilter,
    searchQuery,
    roomMap,
  ]);

  // 1) Breakdown by Unit (รายตัว / รายเครื่อง)
  const unitCostRows = useMemo(() => {
    interface UnitRow {
      key: string;
      assetCode: string;
      durableGoodsNo: string;
      name: string;
      brandModel: string;
      buildingName: string;
      floorLabel: string;
      roomName: string;
      vendorName: string;
      standardRate: number;
      pmCount: number;
      pmCost: number;
      cmCount: number;
      cmCost: number;
      totalCost: number;
    }

    const map = new Map<string, UnitRow>();

    for (const eq of filteredEquipment) {
      const loc = resolveEquipmentLocation(eq, roomMap);
      map.set(eq.id, {
        key: eq.id,
        assetCode: eq.assetCode,
        durableGoodsNo: eq.durableGoodsNo || '-',
        name: eq.name,
        brandModel: `${eq.brand}${eq.model && eq.model !== '-' ? ` · ${eq.model}` : ''}`,
        buildingName: loc.buildingName,
        floorLabel: loc.floorLabel,
        roomName: eq.roomName || eq.departmentName || 'พื้นที่ทั่วไปในอาคาร',
        vendorName: eq.vendorName || INHOUSE_VENDOR_LABEL,
        standardRate: eq.cleaningCostPerCycle || 0,
        pmCount: 0,
        pmCost: 0,
        cmCount: 0,
        cmCost: 0,
        totalCost: 0,
      });
    }

    const ensureRoomLevelRow = (roomId: string, roomName: string, vendorName?: string): UnitRow => {
      const key = `room-sys-${roomId}`;
      let row = map.get(key);
      if (!row) {
        const r = roomMap.get(roomId);
        const loc = r ? extractBuildingAndFloor(r) : { buildingName: 'ไม่ระบุอาคาร', floorLabel: '-' };
        row = {
          key,
          assetCode: r?.code || 'SYSTEM',
          durableGoodsNo: '-',
          name: `ทั้งระบบห้อง (${roomName})`,
          brandModel: 'งานบำรุงรักษาระดับห้อง',
          buildingName: loc.buildingName,
          floorLabel: loc.floorLabel,
          roomName,
          vendorName: vendorName || INHOUSE_VENDOR_LABEL,
          standardRate: 0,
          pmCount: 0,
          pmCost: 0,
          cmCount: 0,
          cmCost: 0,
          totalCost: 0,
        };
        map.set(key, row);
      }
      return row;
    };

    const ensurePmBuildingLevelRow = (plan: PmPlan): UnitRow => {
      const loc = resolvePmPlanLocation(plan, roomMap, equipmentMap);
      const areaLabel = plan.departmentName || 'พื้นที่ทั่วไปในอาคาร';
      const key = `pm-bld-${loc.buildingName}-${loc.floorLabel}-${areaLabel}`;
      let row = map.get(key);
      if (!row) {
        row = {
          key,
          assetCode: 'GENERAL-PM',
          durableGoodsNo: '-',
          name: `งานล้าง/PM (${areaLabel})`,
          brandModel: 'หมวดแอร์ทั่วไป (ระดับอาคาร/หน่วยงาน)',
          buildingName: loc.buildingName,
          floorLabel: loc.floorLabel,
          roomName: areaLabel,
          vendorName: plan.vendorName || INHOUSE_VENDOR_LABEL,
          standardRate: 0,
          pmCount: 0,
          pmCost: 0,
          cmCount: 0,
          cmCost: 0,
          totalCost: 0,
        };
        map.set(key, row);
      }
      return row;
    };

    const ensureBuildingLevelRow = (ticket: CmTicket): UnitRow => {
      const loc = resolveCmTicketLocation(ticket, roomMap, equipmentMap);
      const areaLabel = ticket.departmentName || 'พื้นที่ทั่วไปในอาคาร';
      const key = `bld-sys-${loc.buildingName}-${loc.floorLabel}`;
      let row = map.get(key);
      if (!row) {
        row = {
          key,
          assetCode: 'BUILDING',
          durableGoodsNo: '-',
          name: `งานซ่อมระดับอาคาร (${loc.buildingName})`,
          brandModel: areaLabel,
          buildingName: loc.buildingName,
          floorLabel: loc.floorLabel,
          roomName: areaLabel,
          vendorName: ticket.vendorName || INHOUSE_VENDOR_LABEL,
          standardRate: 0,
          pmCount: 0,
          pmCost: 0,
          cmCount: 0,
          cmCost: 0,
          totalCost: 0,
        };
        map.set(key, row);
      }
      return row;
    };

    for (const p of filteredCostPm) {
      const target =
        p.equipmentId && map.has(p.equipmentId)
          ? map.get(p.equipmentId)!
          : p.roomId
            ? ensureRoomLevelRow(p.roomId, p.roomName, p.vendorName)
            : ensurePmBuildingLevelRow(p);
      target.pmCount += 1;
      target.pmCost += p.serviceCost || 0;
      target.totalCost = target.pmCost + target.cmCost;
    }

    for (const t of filteredCostCm) {
      const target =
        t.equipmentId && map.has(t.equipmentId)
          ? map.get(t.equipmentId)!
          : t.roomId
            ? ensureRoomLevelRow(t.roomId, t.roomName, t.vendorName)
            : ensureBuildingLevelRow(t);
      target.cmCount += 1;
      target.cmCost += t.repairCost || 0;
      target.totalCost = target.pmCost + target.cmCost;
    }

    return Array.from(map.values()).sort(
      (a, b) => b.totalCost - a.totalCost || b.standardRate - a.standardRate || a.assetCode.localeCompare(b.assetCode)
    );
  }, [filteredEquipment, filteredCostPm, filteredCostCm, roomMap, equipmentMap]);

  // 2) Breakdown by Building (รายตึก / รายอาคาร)
  const buildingCostRows = useMemo(() => {
    interface BuildingRow {
      buildingName: string;
      unitCount: number;
      vendorSet: Set<string>;
      standardRateTotal: number;
      pmCount: number;
      pmCost: number;
      cmCount: number;
      cmCost: number;
      totalCost: number;
    }

    const map = new Map<string, BuildingRow>();
    const ensureBuilding = (buildingName: string): BuildingRow => {
      let row = map.get(buildingName);
      if (!row) {
        row = {
          buildingName,
          unitCount: 0,
          vendorSet: new Set<string>(),
          standardRateTotal: 0,
          pmCount: 0,
          pmCost: 0,
          cmCount: 0,
          cmCost: 0,
          totalCost: 0,
        };
        map.set(buildingName, row);
      }
      return row;
    };

    for (const eq of filteredEquipment) {
      const { buildingName } = resolveEquipmentLocation(eq, roomMap);
      const row = ensureBuilding(buildingName);
      row.unitCount += 1;
      row.standardRateTotal += eq.cleaningCostPerCycle || 0;
      row.vendorSet.add(eq.vendorName || INHOUSE_VENDOR_LABEL);
    }

    for (const p of filteredCostPm) {
      const { buildingName } = resolvePmPlanLocation(p, roomMap, equipmentMap);
      const row = ensureBuilding(buildingName);
      row.pmCount += 1;
      row.pmCost += p.serviceCost || 0;
      row.vendorSet.add(p.vendorName || INHOUSE_VENDOR_LABEL);
      row.totalCost = row.pmCost + row.cmCost;
    }

    for (const t of filteredCostCm) {
      const { buildingName } = resolveCmTicketLocation(t, roomMap, equipmentMap);
      const row = ensureBuilding(buildingName);
      row.cmCount += 1;
      row.cmCost += t.repairCost || 0;
      row.vendorSet.add(t.vendorName || INHOUSE_VENDOR_LABEL);
      row.totalCost = row.pmCost + row.cmCost;
    }

    const list = Array.from(map.values()).sort(
      (a, b) => b.totalCost - a.totalCost || b.standardRateTotal - a.standardRateTotal
    );
    const grandTotal = list.reduce((s, x) => s + x.totalCost, 0);
    return list.map((item) => ({
      ...item,
      vendorCount: item.vendorSet.size,
      sharePct: grandTotal > 0 ? Math.round((item.totalCost / grandTotal) * 1000) / 10 : 0,
    }));
  }, [filteredEquipment, filteredCostPm, filteredCostCm, roomMap, equipmentMap]);

  // 3) Breakdown by Maintenance Vendor (รายบริษัทที่ดูแล)
  const vendorCostRows = useMemo(() => {
    interface VendorRow {
      vendorKey: string;
      vendorCode: string;
      vendorName: string;
      contractNo: string;
      unitCount: number;
      buildingSet: Set<string>;
      standardRateTotal: number;
      pmCount: number;
      pmCost: number;
      cmCount: number;
      cmCost: number;
      totalCost: number;
    }

    const map = new Map<string, VendorRow>();
    const ensureVendor = (vendorId?: string, vendorName?: string): VendorRow => {
      const matched = vendorId ? vendorMap.get(vendorId) : undefined;
      const key = matched ? matched.id : vendorName ? `name:${vendorName}` : INHOUSE_VENDOR_KEY;
      let row = map.get(key);
      if (!row) {
        row = {
          vendorKey: key,
          vendorCode: matched ? matched.code : key === INHOUSE_VENDOR_KEY ? 'IN-HOUSE' : '-',
          vendorName: matched ? matched.name : vendorName || INHOUSE_VENDOR_LABEL,
          contractNo: matched?.contractNo || '-',
          unitCount: 0,
          buildingSet: new Set<string>(),
          standardRateTotal: 0,
          pmCount: 0,
          pmCost: 0,
          cmCount: 0,
          cmCost: 0,
          totalCost: 0,
        };
        map.set(key, row);
      }
      return row;
    };

    for (const eq of filteredEquipment) {
      const row = ensureVendor(eq.vendorId, eq.vendorName);
      const { buildingName } = resolveEquipmentLocation(eq, roomMap);
      row.unitCount += 1;
      row.standardRateTotal += eq.cleaningCostPerCycle || 0;
      row.buildingSet.add(buildingName);
    }

    for (const p of filteredCostPm) {
      const linkedEq = p.equipmentId ? equipmentMap.get(p.equipmentId) : undefined;
      const row = ensureVendor(p.vendorId || linkedEq?.vendorId, p.vendorName || linkedEq?.vendorName);
      const { buildingName } = resolvePmPlanLocation(p, roomMap, equipmentMap);
      if (buildingName && buildingName !== 'ไม่ระบุอาคาร') row.buildingSet.add(buildingName);
      row.pmCount += 1;
      row.pmCost += p.serviceCost || 0;
      row.totalCost = row.pmCost + row.cmCost;
    }

    for (const t of filteredCostCm) {
      const linkedEq = t.equipmentId ? equipmentMap.get(t.equipmentId) : undefined;
      const row = ensureVendor(t.vendorId || linkedEq?.vendorId, t.vendorName || linkedEq?.vendorName);
      const { buildingName } = resolveCmTicketLocation(t, roomMap, equipmentMap);
      if (buildingName && buildingName !== 'ไม่ระบุอาคาร') row.buildingSet.add(buildingName);
      row.cmCount += 1;
      row.cmCost += t.repairCost || 0;
      row.totalCost = row.pmCost + row.cmCost;
    }

    const list = Array.from(map.values()).sort(
      (a, b) => b.totalCost - a.totalCost || b.standardRateTotal - a.standardRateTotal
    );
    const grandTotal = list.reduce((s, x) => s + x.totalCost, 0);
    return list.map((item) => ({
      ...item,
      buildingCount: item.buildingSet.size,
      sharePct: grandTotal > 0 ? Math.round((item.totalCost / grandTotal) * 1000) / 10 : 0,
    }));
  }, [filteredEquipment, filteredCostPm, filteredCostCm, vendorMap, roomMap, equipmentMap]);

  const costSummaryTotals = useMemo(() => {
    const pmCost = filteredCostPm.reduce((s, p) => s + (p.serviceCost || 0), 0);
    const cmCost = filteredCostCm.reduce((s, t) => s + (t.repairCost || 0), 0);
    const stdRate = filteredEquipment.reduce((s, e) => s + (e.cleaningCostPerCycle || 0), 0);
    return {
      pmCount: filteredCostPm.length,
      pmCost,
      cmCount: filteredCostCm.length,
      cmCost,
      grandTotal: pmCost + cmCost,
      stdRate,
      unitCount: filteredEquipment.length,
    };
  }, [filteredCostPm, filteredCostCm, filteredEquipment]);

  const filteredCmTickets = useMemo(
    () =>
      cmTickets.filter((t) => {
        const group = getCmServiceGroup(t, equipmentMap);
        if (serviceGroupFilter !== 'all' && group !== serviceGroupFilter) return false;
        return t.roomId
          ? filteredRoomIds.has(t.roomId)
          : cmTicketMatchesLocation(t, roomMap, buildingFilter, floorFilter, equipmentMap);
      }),
    [
      cmTickets,
      serviceGroupFilter,
      filteredRoomIds,
      roomMap,
      buildingFilter,
      floorFilter,
      equipmentMap,
    ]
  );

  const filteredCompletedPm = useMemo(
    () =>
      pmPlans.filter((p) => {
        if (p.status !== 'completed') return false;
        const group = getPmServiceGroup(p, equipmentMap);
        if (serviceGroupFilter !== 'all' && group !== serviceGroupFilter) return false;
        return p.roomId
          ? filteredRoomIds.has(p.roomId)
          : pmPlanMatchesLocation(p, roomMap, buildingFilter, floorFilter, equipmentMap);
      }),
    [
      pmPlans,
      serviceGroupFilter,
      filteredRoomIds,
      roomMap,
      buildingFilter,
      floorFilter,
      equipmentMap,
    ]
  );

  // Per-room comprehensive traceability report
  const roomAuditRows = useMemo(() => {
    return filteredRooms.map((room) => {
      const roomInsps = periodInspections.filter((i) => i.roomId === room.id);
      const totalChecks = roomInsps.length;
      const normalChecks = roomInsps.filter((i) => i.overallStatus === 'normal').length;
      const passRate = totalChecks > 0 ? Math.round((normalChecks / totalChecks) * 100) : null;

      const latestInsp = inspections.find((i) => i.roomId === room.id);
      const latestCm = cmTickets.find((t) => t.roomId === room.id);
      const nextPm = pmPlans
        .filter(
          (p) =>
            p.roomId === room.id && (p.status === 'scheduled' || p.status === 'in_progress')
        )
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

      const { buildingName, floorLabel } = extractBuildingAndFloor(room);

      return {
        room,
        buildingName,
        floorLabel,
        totalChecks,
        normalChecks,
        abnormalChecks: totalChecks - normalChecks,
        passRate,
        latestInspector: latestInsp?.inspectorName || room.latestInspectorName || '-',
        latestCheckDate: latestInsp?.checkDate || room.latestCheckDate || '',
        latestRepairer:
          latestCm?.resolvedByName || latestCm?.assignedTo || (latestCm ? 'รอมอบหมาย' : '-'),
        latestCmCode: latestCm?.ticketCode || '-',
        nextPmDate: nextPm?.dueDate || '',
        nextPmTitle: nextPm?.title || 'ยังไม่มีแผน PM',
      };
    });
  }, [filteredRooms, periodInspections, inspections, cmTickets, pmPlans]);

  const handleExportCostExcel = () => {
    const scopeSuffix = costScope === 'all' ? 'all' : periodPrefix;
    if (costMode === 'unit') {
      const headers = [
        'รหัสเครื่อง',
        'เลขครุภัณฑ์',
        'ชื่อเครื่อง/ระบบ',
        'ยี่ห้อ / รุ่น',
        'อาคาร',
        'ชั้น',
        'ห้องควบคุม',
        'บริษัทผู้ดูแล',
        'ค่าล้างมาตรฐาน/รอบ (บาท)',
        'จำนวนครั้ง PM',
        'ค่าล้าง/PM รวม (บาท)',
        'จำนวนงานซ่อม CM',
        'ค่าซ่อม CM รวม (บาท)',
        'รวมค่าใช้จ่ายทั้งหมด (บาท)',
      ];
      const rows = unitCostRows.map((r) => [
        r.assetCode,
        r.durableGoodsNo,
        r.name,
        r.brandModel,
        r.buildingName,
        r.floorLabel,
        r.roomName,
        r.vendorName,
        r.standardRate,
        r.pmCount,
        r.pmCost,
        r.cmCount,
        r.cmCost,
        r.totalCost,
      ]);
      exportCsvWithBom(`SurinHospital-HVAC-Cost-ByUnit-${scopeSuffix}.csv`, headers, rows);
      return;
    }
    if (costMode === 'building') {
      const headers = [
        'อาคาร',
        'จำนวนเครื่อง (ตัว)',
        'จำนวนบริษัทที่ดูแล',
        'ค่าล้างมาตรฐานรวม/รอบ (บาท)',
        'จำนวนครั้ง PM',
        'ค่าล้าง/PM รวม (บาท)',
        'จำนวนงานซ่อม CM',
        'ค่าซ่อม CM รวม (บาท)',
        'รวมค่าใช้จ่ายทั้งหมด (บาท)',
        'สัดส่วน (%)',
      ];
      const rows = buildingCostRows.map((r) => [
        r.buildingName,
        r.unitCount,
        r.vendorCount,
        r.standardRateTotal,
        r.pmCount,
        r.pmCost,
        r.cmCount,
        r.cmCost,
        r.totalCost,
        `${r.sharePct}%`,
      ]);
      exportCsvWithBom(`SurinHospital-HVAC-Cost-ByBuilding-${scopeSuffix}.csv`, headers, rows);
      return;
    }
    const headers = [
      'รหัสบริษัท',
      'ชื่อบริษัทผู้ดูแล',
      'เลขที่สัญญา',
      'จำนวนเครื่องที่ดูแล (ตัว)',
      'จำนวนอาคารที่ดูแล',
      'ค่าล้างมาตรฐานรวม/รอบ (บาท)',
      'จำนวนครั้ง PM',
      'ค่าล้าง/PM รวม (บาท)',
      'จำนวนงานซ่อม CM',
      'ค่าซ่อม CM รวม (บาท)',
      'รวมค่าใช้จ่ายทั้งหมด (บาท)',
      'สัดส่วน (%)',
    ];
    const rows = vendorCostRows.map((r) => [
      r.vendorCode,
      r.vendorName,
      r.contractNo,
      r.unitCount,
      r.buildingCount,
      r.standardRateTotal,
      r.pmCount,
      r.pmCost,
      r.cmCount,
      r.cmCost,
      r.totalCost,
      `${r.sharePct}%`,
    ]);
    exportCsvWithBom(`SurinHospital-HVAC-Cost-ByVendor-${scopeSuffix}.csv`, headers, rows);
  };

  const handleExportSummaryExcel = () => {
    const headers = [
      'รหัสห้อง',
      'ชื่อห้อง',
      'อาคาร',
      'ชั้น',
      'ประเภทห้อง',
      'สถานะปัจจุบัน',
      'จำนวนครั้งที่ตรวจในช่วงเวลา',
      'ผ่านเกณฑ์ (%)',
      'อุณหภูมิล่าสุด (°C)',
      'ความชื้นล่าสุด (%RH)',
      'แรงดันต่างล่าสุด (Pa)',
      'ผู้ตรวจล่าสุด',
      'วันที่ตรวจล่าสุด',
      'งานซ่อมล่าสุด',
      'ผู้รับผิดชอบซ่อม',
      'กำหนด PM ครั้งถัดไป',
      'รายการ PM ครั้งถัดไป',
    ];
    const rows = roomAuditRows.map((row) => [
      row.room.code,
      row.room.name,
      row.buildingName,
      row.floorLabel,
      ROOM_TYPE_LABELS[row.room.roomType],
      row.room.readinessStatus === 'ready'
        ? 'พร้อมใช้งาน'
        : row.room.readinessStatus === 'abnormal'
          ? 'ผิดปกติ'
          : row.room.readinessStatus === 'maintenance'
            ? 'กำลังบำรุงรักษา'
            : 'รอข้อมูล',
      row.totalChecks,
      row.passRate !== null ? `${row.passRate}%` : '-',
      row.room.hasReading ? row.room.latestTemp.toFixed(1) : '-',
      row.room.hasReading ? row.room.latestRh.toFixed(0) : '-',
      row.room.hasReading ? formatPressure(row.room.latestPressure) : '-',
      row.latestInspector,
      row.latestCheckDate ? formatThaiDate(row.latestCheckDate) : '-',
      row.latestCmCode,
      row.latestRepairer,
      row.nextPmDate ? formatThaiDate(row.nextPmDate) : '-',
      row.nextPmTitle,
    ]);
    exportCsvWithBom(`SurinHospital-HVAC-Summary-${periodPrefix}.csv`, headers, rows);
  };

  const handleExportRepairHistoryExcel = () => {
    const headers = [
      'เลขใบงาน CM',
      'ห้องควบคุม',
      'อาคาร',
      'ชั้น',
      'อุปกรณ์',
      'บริษัทผู้ดูแล',
      'ค่าซ่อม (บาท)',
      'อาการแจ้งซ่อม',
      'ความเร่งด่วน',
      'สถานะ',
      'ผู้แจ้งซ่อม',
      'ช่างผู้รับผิดชอบ',
      'สาเหตุ',
      'การแก้ไข',
      'อะไหล่ที่ใช้',
      'ผู้ปิดงาน',
      'วันที่ซ่อมเสร็จ',
    ];
    const rows = filteredCostCm.map((t) => {
      const loc = resolveCmTicketLocation(t, roomMap, equipmentMap);
      return [
        t.ticketCode,
        t.roomName || 'พื้นที่ทั่วไปในอาคาร',
        loc.buildingName,
        loc.floorLabel,
        t.equipmentName || '-',
        t.vendorName || INHOUSE_VENDOR_LABEL,
        t.repairCost || 0,
        t.issueTitle,
        t.priority,
        t.status,
        t.reportedByName,
        t.assignedTo || '-',
        t.rootCause || '-',
        t.repairAction || '-',
        t.partsUsed || '-',
        t.resolvedByName || '-',
        t.resolvedDate ? formatThaiDate(t.resolvedDate) : '-',
      ];
    });
    exportCsvWithBom(`SurinHospital-HVAC-Repairs-${today}.csv`, headers, rows);
  };

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Print-Only Official Hospital Report Header */}
      <div className="hidden print-only border-b-2 border-slate-900 pb-4 mb-6">
        <p className="text-sm font-semibold">
          โรงพยาบาลสุรินทร์ · กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์
        </p>
        <h1 className="text-xl font-bold mt-1">
          รายงานความพร้อมใช้งาน ค่าล้างบำรุงรักษา และประวัติการซ่อมระบบปรับอากาศ (แอร์เฉพาะทางและแอร์ทั่วไป)
        </h1>
        <p className="text-xs text-slate-600 mt-1 font-mono">
          รอบรายงาน: {period === 'daily' ? 'รายวัน' : period === 'monthly' ? 'รายเดือน' : 'รายปี'} ({periodPrefix})
          {serviceGroupFilter !== 'all' ? ` · ${AC_SERVICE_GROUP_SHORT_LABELS[serviceGroupFilter]}` : ''}
          {buildingFilter !== 'all' ? ` · ${buildingFilter}` : ''}
          {floorFilter !== 'all' ? ` · ${floorFilter}` : ''} · พิมพ์เมื่อ {formatThaiDate(today)}
        </p>
      </div>

      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            รายงานสรุปความพร้อม ค่าล้างบำรุงรักษา และประวัติการซ่อม
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            วิเคราะห์ค่าล้างและซ่อมบำรุงแยกรายตัว รายตึก รายบริษัทผู้ดูแล พร้อมส่งออก Excel (CSV) และพิมพ์ PDF
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'daily', label: 'รายวัน' },
                { id: 'monthly', label: 'รายเดือน' },
                { id: 'annual', label: 'รายปี' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriod(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  period === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {period === 'daily' && (
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            />
          )}
          {period === 'monthly' && (
            <input
              type="month"
              value={targetMonth}
              onChange={(e) => setTargetMonth(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            />
          )}
          {period === 'annual' && (
            <select
              value={targetYear}
              onChange={(e) => setTargetYear(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
            >
              {[2026, 2025, 2024].map((y) => (
                <option key={y} value={String(y)}>
                  ปี {y + 543} ({y})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExportSummaryExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Export Excel (สรุปห้อง)</span>
          </button>

          <button
            type="button"
            onClick={handleExportRepairHistoryExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Export Excel (ประวัติซ่อม)</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>พิมพ์รายงาน / PDF</span>
          </button>
        </div>
      </div>

      {/* Detailed Filter Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span>กรองขอบเขตรายงานแบบละเอียด (มีผลต่อสรุปค่าล้าง ตารางห้อง Excel และ PDF)</span>
            <span className="font-mono font-normal text-slate-500">
              · {filteredEquipment.length} เครื่อง · {roomAuditRows.length} ห้อง
            </span>
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 shrink-0" />
              <span>ล้างตัวกรอง</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาเลขครุภัณฑ์ / ห้อง / หอผู้ป่วย / ยี่ห้อ..."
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
            onChange={(e) => setFloorFilter(e.target.value)}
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
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">บริษัทผู้ดูแล: ทั้งหมด</option>
            <option value={INHOUSE_VENDOR_KEY}>{INHOUSE_VENDOR_LABEL}</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">ยี่ห้อแอร์: ทั้งหมด</option>
            {brandOptions.map((brand) => (
              <option key={brand} value={brand}>
                {brand}
              </option>
            ))}
          </select>

          <select
            value={roomTypeFilter}
            onChange={(e) => setRoomTypeFilter(e.target.value as 'all' | RoomType)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">ประเภทห้อง: ทั้งหมด</option>
            {Object.entries(ROOM_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={pressureFilter}
            onChange={(e) => setPressureFilter(e.target.value as 'all' | PressureMode)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">ระบบแรงดัน: ทั้งหมด</option>
            {Object.entries(PRESSURE_MODE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <select
            value={readinessFilter}
            onChange={(e) => setReadinessFilter(e.target.value as 'all' | ReadinessStatus)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">ความพร้อม: ทั้งหมด</option>
            <option value="ready">พร้อมใช้งาน</option>
            <option value="abnormal">ผิดปกติ</option>
            <option value="maintenance">กำลังบำรุงรักษา</option>
            <option value="awaiting_data">รอข้อมูล</option>
          </select>
        </div>
      </section>

      {/* Maintenance & Cleaning Cost Breakdown Section */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-break-inside-avoid">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                สรุปค่าล้างและบำรุงรักษาแยกมิติ (รายตัว · รายตึก · รายบริษัทผู้ดูแล)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                เปรียบเทียบอัตราค่าล้างมาตรฐานต่อรอบ ค่าล้าง/PM จริง และค่าซ่อม CM เพื่อบริหารงบประมาณและตรวจสอบสัญญาจ้าง
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setCostScope('all')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    costScope === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  สะสมทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setCostScope('period')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                    costScope === 'period'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  เฉพาะรอบ {periodPrefix}
                </button>
              </div>

              <button
                type="button"
                onClick={handleExportCostExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Export Excel (
                  {costMode === 'unit'
                    ? 'ค่าล้างรายตัว'
                    : costMode === 'building'
                      ? 'ค่าล้างรายตึก'
                      : 'ค่าล้างรายบริษัท'}
                  )
                </span>
              </button>
            </div>
          </div>

          {/* 4 Flat KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/40">
              <p className="text-xs text-slate-500">รวมค่าล้าง / บำรุงรักษา PM</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatCurrencyTHB(costSummaryTotals.pmCost)}
              </p>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                จากแผน PM {costSummaryTotals.pmCount} รายการ
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/40">
              <p className="text-xs text-slate-500">รวมค่าซ่อมบำรุง / อะไหล่ CM</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatCurrencyTHB(costSummaryTotals.cmCost)}
              </p>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                จากใบแจ้งซ่อม {costSummaryTotals.cmCount} ใบงาน
              </p>
            </div>
            <div className="border border-teal-200 rounded-lg p-3.5 bg-teal-50/40">
              <p className="text-xs text-teal-800 font-medium">รวมค่าใช้จ่ายบำรุงรักษาทั้งหมด</p>
              <p className="text-xl font-bold font-mono tabular-nums text-teal-900 mt-1">
                {formatCurrencyTHB(costSummaryTotals.grandTotal)}
              </p>
              <p className="text-xs text-teal-700 mt-0.5">
                รวมค่าล้าง PM + ค่าซ่อม CM
              </p>
            </div>
            <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/40">
              <p className="text-xs text-slate-500">อัตราค่าล้างมาตรฐานรวม / รอบ</p>
              <p className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatCurrencyTHB(costSummaryTotals.stdRate)}
              </p>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                ครอบคลุม {costSummaryTotals.unitCount} เครื่องในขอบเขต
              </p>
            </div>
          </div>

          {/* Segmented Switcher: Unit / Building / Vendor */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setCostMode('unit')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  costMode === 'unit'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wind className="w-3.5 h-3.5 shrink-0" />
                <span>แยกรายตัว ({unitCostRows.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setCostMode('building')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  costMode === 'building'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Building2 className="w-3.5 h-3.5 shrink-0" />
                <span>แยกรายตึก ({buildingCostRows.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setCostMode('vendor')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  costMode === 'vendor'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5 shrink-0" />
                <span>แยกรายบริษัทผู้ดูแล ({vendorCostRows.length})</span>
              </button>
            </div>
          </div>
        </div>

        {/* Breakdown Table: BY UNIT */}
        {costMode === 'unit' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">รหัสเครื่อง / เลขครุภัณฑ์</th>
                  <th className="py-3 px-4">ชื่อเครื่อง / ยี่ห้อ · รุ่น</th>
                  <th className="py-3 px-4">อาคาร · ชั้น · ห้อง</th>
                  <th className="py-3 px-4">บริษัทผู้ดูแล</th>
                  <th className="py-3 px-4 text-right">ค่าล้าง/รอบ</th>
                  <th className="py-3 px-4 text-right">PM (ครั้ง)</th>
                  <th className="py-3 px-4 text-right">ค่าล้าง/PM รวม</th>
                  <th className="py-3 px-4 text-right">ค่าซ่อม CM รวม</th>
                  <th className="py-3 px-4 text-right">รวมทั้งหมด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {unitCostRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-sm text-slate-500">
                      ไม่พบข้อมูลค่าล้างบำรุงรักษารายตัวตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  unitCostRows.map((row) => (
                    <tr key={row.key} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{row.assetCode}</p>
                        <p className="text-slate-500 mt-0.5">{row.durableGoodsNo}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{row.name}</p>
                        <p className="text-slate-500 mt-0.5">{row.brandModel}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="text-slate-800">{row.buildingName}</p>
                        <p className="text-slate-500 mt-0.5">
                          {row.floorLabel} · {row.roomName}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{row.vendorName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatCurrencyTHB(row.standardRate)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.pmCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrencyTHB(row.pmCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrencyTHB(row.cmCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                        {formatCurrencyTHB(row.totalCost)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Breakdown Table: BY BUILDING */}
        {costMode === 'building' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">อาคาร (ตึก)</th>
                  <th className="py-3 px-4 text-right">จำนวนเครื่อง</th>
                  <th className="py-3 px-4 text-right">บริษัทที่ดูแล</th>
                  <th className="py-3 px-4 text-right">ค่าล้างมาตรฐาน/รอบ</th>
                  <th className="py-3 px-4 text-right">จำนวน PM</th>
                  <th className="py-3 px-4 text-right">ค่าล้าง/PM รวม</th>
                  <th className="py-3 px-4 text-right">ค่าซ่อม CM รวม</th>
                  <th className="py-3 px-4 text-right">รวมทั้งหมด</th>
                  <th className="py-3 px-4 text-right">สัดส่วน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {buildingCostRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-sm text-slate-500">
                      ไม่พบข้อมูลค่าล้างบำรุงรักษารายตึกตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  buildingCostRows.map((row) => (
                    <tr key={row.buildingName} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-slate-900">{row.buildingName}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.unitCount} ตัว
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {row.vendorCount} ราย
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatCurrencyTHB(row.standardRateTotal)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.pmCount} ครั้ง
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrencyTHB(row.pmCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrencyTHB(row.cmCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                        {formatCurrencyTHB(row.totalCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {row.sharePct.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Breakdown Table: BY VENDOR */}
        {costMode === 'vendor' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">บริษัทผู้ดูแล / รหัส</th>
                  <th className="py-3 px-4">เลขที่สัญญา</th>
                  <th className="py-3 px-4 text-right">เครื่องที่ดูแล</th>
                  <th className="py-3 px-4 text-right">อาคารที่ดูแล</th>
                  <th className="py-3 px-4 text-right">ค่าล้างมาตรฐาน/รอบ</th>
                  <th className="py-3 px-4 text-right">จำนวน PM</th>
                  <th className="py-3 px-4 text-right">ค่าล้าง/PM รวม</th>
                  <th className="py-3 px-4 text-right">ค่าซ่อม CM รวม</th>
                  <th className="py-3 px-4 text-right">รวมทั้งหมด</th>
                  <th className="py-3 px-4 text-right">สัดส่วน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {vendorCostRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-sm text-slate-500">
                      ไม่พบข้อมูลค่าล้างบำรุงรักษารายบริษัทตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  vendorCostRows.map((row) => (
                    <tr key={row.vendorKey} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{row.vendorName}</p>
                        <p className="font-mono text-slate-500 mt-0.5">{row.vendorCode}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                        {row.contractNo}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.unitCount} ตัว
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {row.buildingCount} อาคาร
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {formatCurrencyTHB(row.standardRateTotal)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {row.pmCount} ครั้ง
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrencyTHB(row.pmCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrencyTHB(row.cmCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                        {formatCurrencyTHB(row.totalCost)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {row.sharePct.toFixed(1)}%
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Traceability Matrix Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-break-inside-avoid">
        <div className="p-5 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">
            ตารางตรวจสอบย้อนหลังความพร้อมใช้งาน ผู้ตรวจ ผู้ซ่อม และกำหนด PM ถัดไป
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 font-mono">
            ช่วงข้อมูล: {periodPrefix} · จำนวนบันทึกตรวจในช่วงเวลานี้ {periodInspections.length} ครั้ง
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">ห้องควบคุม / อาคาร · ชั้น</th>
                <th className="py-3 px-4">สถานะปัจจุบัน</th>
                <th className="py-3 px-4 text-right">ตรวจ (ครั้ง)</th>
                <th className="py-3 px-4 text-right">ผ่านเกณฑ์</th>
                <th className="py-3 px-4">ผู้ตรวจล่าสุด</th>
                <th className="py-3 px-4">ผู้ซ่อมล่าสุด (CM)</th>
                <th className="py-3 px-4">แผน PM ครั้งถัดไป</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {roomAuditRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    ไม่พบข้อมูลห้องควบคุมตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              ) : (
                roomAuditRows.map((row) => (
                  <tr key={row.room.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{row.room.name}</p>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono">{row.room.code}</span> · {row.buildingName} ·{' '}
                        {row.floorLabel}
                      </p>
                      <p className="text-xs text-slate-400">
                        {ROOM_TYPE_LABELS[row.room.roomType]}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {row.room.readinessStatus === 'ready' ? (
                        <span className="text-emerald-700 font-medium">พร้อมใช้งาน</span>
                      ) : row.room.readinessStatus === 'abnormal' ? (
                        <span className="text-red-700 font-semibold">ผิดปกติ</span>
                      ) : (
                        <span className="text-slate-500">รอข้อมูล</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {row.totalChecks}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {row.passRate !== null ? (
                        <span
                          className={
                            row.passRate < 90
                              ? 'text-red-700 font-semibold'
                              : 'text-emerald-700 font-medium'
                          }
                        >
                          {row.passRate}%
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="text-slate-900">{row.latestInspector}</p>
                      <p className="text-slate-400 font-mono tabular-nums">
                        {row.latestCheckDate ? formatThaiDate(row.latestCheckDate) : '-'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="text-slate-900">{row.latestRepairer}</p>
                      <p className="text-slate-400 font-mono">{row.latestCmCode}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <p className="font-mono tabular-nums text-slate-900">
                        {row.nextPmDate ? formatThaiDate(row.nextPmDate) : 'ไม่มีแผนค้าง'}
                      </p>
                      <p className="text-slate-500 truncate max-w-[200px]">{row.nextPmTitle}</p>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Repair & PM Completed History */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-break-inside-avoid">
          <div className="p-5 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              ประวัติงานซ่อมบำรุง (CM History · {filteredCmTickets.length} รายการ)
            </h3>
          </div>
          <div className="divide-y divide-slate-200">
            {filteredCmTickets.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                ยังไม่มีประวัติงานซ่อมตามเงื่อนไขที่เลือก
              </p>
            ) : (
              filteredCmTickets.slice(0, 12).map((t) => {
                const loc = resolveCmTicketLocation(t, roomMap, equipmentMap);
                return (
                <div key={t.id} className="p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">
                      {t.ticketCode} · {t.roomName || t.departmentName || 'พื้นที่ทั่วไปในอาคาร'}
                    </span>
                    <span className="text-slate-500 font-mono tabular-nums">
                      {t.resolvedDate ? `เสร็จ ${formatThaiDate(t.resolvedDate)}` : t.status}
                    </span>
                  </div>
                  <p className="text-teal-800 font-medium">
                    {loc.buildingName}
                    {loc.floorLabel && loc.floorLabel !== 'ไม่ระบุชั้น' ? ` · ${loc.floorLabel}` : ''}
                  </p>
                  <p className="text-slate-800 font-medium">{t.issueTitle}</p>
                  <p className="text-slate-500">
                    บริษัท: {t.vendorName || INHOUSE_VENDOR_LABEL} · ค่าซ่อม:{' '}
                    <span className="font-mono text-teal-800 font-medium">
                      {formatCurrencyTHB(t.repairCost || 0)}
                    </span>
                  </p>
                  <p className="text-slate-500">
                    ผู้แจ้ง: {t.reportedByName} · ผู้ซ่อม: {t.resolvedByName || t.assignedTo || '-'}
                  </p>
                  {t.repairAction && <p className="text-slate-600">การแก้ไข: {t.repairAction}</p>}
                </div>
                );
              })
            )}
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden print-break-inside-avoid">
          <div className="p-5 border-b border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              ประวัติการบำรุงรักษา PM ที่เสร็จสิ้น ({filteredCompletedPm.length} รายการ)
            </h3>
          </div>
          <div className="divide-y divide-slate-200">
            {filteredCompletedPm.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                ยังไม่มีประวัติการปิดงาน PM ตามเงื่อนไขที่เลือก
              </p>
            ) : (
              filteredCompletedPm.slice(0, 12).map((p) => {
                const pmLoc = resolvePmPlanLocation(p, roomMap, equipmentMap);
                return (
                <div key={p.id} className="p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {p.roomName || p.departmentName || pmLoc.buildingName}
                    </span>
                    <span className="font-mono text-emerald-700">
                      {formatThaiDate(p.completedDate)} · {PM_FREQUENCY_LABELS[p.frequency]}
                    </span>
                  </div>
                  {pmLoc.buildingName && pmLoc.buildingName !== 'ไม่ระบุอาคาร' && (
                    <p className="text-teal-800 font-medium">
                      {pmLoc.buildingName}
                      {pmLoc.floorLabel && pmLoc.floorLabel !== 'ไม่ระบุชั้น' ? ` · ${pmLoc.floorLabel}` : ''}
                    </p>
                  )}
                  <p className="text-slate-800">{p.title}</p>
                  <p className="text-slate-500">
                    บริษัท: {p.vendorName || INHOUSE_VENDOR_LABEL} · ค่าล้าง/PM:{' '}
                    <span className="font-mono text-teal-800 font-medium">
                      {formatCurrencyTHB(p.serviceCost || 0)}
                    </span>
                  </p>
                  <p className="text-slate-500">ผู้ดำเนินการ: {p.completedBy}</p>
                  {p.resultNotes && <p className="text-slate-600">ผลตรวจ: {p.resultNotes}</p>}
                </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Future IoT Integration Architecture Spec Card (non-printed) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 no-print">
        <div className="flex items-center gap-2 text-slate-900">
          <Cpu className="w-4 h-4 text-teal-700 shrink-0" />
          <h3 className="text-sm font-semibold">
            โครงสร้างรองรับการเชื่อมต่อ Sensor IoT (RS-485 / Modbus / Node-RED) ในอนาคต
          </h3>
        </div>
        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
          ทุกห้องในฐานข้อมูลมีรหัส <span className="font-mono text-slate-900">iotNodeId</span> และบันทึกการตรวจรองรับฟิลด์{' '}
          <span className="font-mono text-slate-900">sourceType: &quot;iot_sensor&quot;</span>{' '}
          พร้อมเกณฑ์แจ้งเตือนแยกตามห้อง สามารถเชื่อมต่อ Gateway ผ่าน Node-RED หรือ Cloud Functions เพื่อส่งค่าและแจ้งเตือน LINE Messaging API ได้ทันทีเมื่อติดตั้งหัววัดหน้างาน
        </p>
      </section>

      {/* Print-Only Signature Footer */}
      <div className="hidden print-only pt-10 grid grid-cols-2 gap-12 text-xs text-center">
        <div>
          <p className="mb-10">ลงชื่อ ............................................................ ผู้จัดทำรายงาน</p>
          <p>(............................................................)</p>
          <p className="text-slate-500 mt-1">วิศวกร / ช่างเทคนิคระบบปรับอากาศ</p>
        </div>
        <div>
          <p className="mb-10">ลงชื่อ ............................................................ ผู้รับรองรายงาน</p>
          <p>(............................................................)</p>
          <p className="text-slate-500 mt-1">
            หัวหน้ากลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์ โรงพยาบาลสุรินทร์
          </p>
        </div>
      </div>
    </div>
  );
}
