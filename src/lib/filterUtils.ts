import { extractBuildingAndFloor } from './validation';
import type {
  AcServiceGroup,
  CmTicket,
  ControlledRoom,
  HospitalBuilding,
  HvacEquipment,
  PmPlan,
} from '../types/hvac';

export interface BuildingFilterOption {
  name: string;
  floors: string[];
}

/**
 * Builds a unified list of buildings and their floors from the Building Registry,
 * ControlledRoom records, HvacEquipment records, and optional CmTicket records.
 */
export function buildLocationFilterOptions(
  buildings: HospitalBuilding[],
  rooms: ControlledRoom[],
  equipment?: HvacEquipment[],
  cmTickets?: CmTicket[]
): BuildingFilterOption[] {
  const map = new Map<string, Set<string>>();

  for (const bld of buildings) {
    const name = bld.name.trim();
    if (!name) continue;
    if (!map.has(name)) map.set(name, new Set());
    const set = map.get(name)!;
    for (const fl of bld.floors || []) {
      if (fl.trim()) set.add(fl.trim());
    }
  }

  for (const room of rooms) {
    const { buildingName, floorLabel } = extractBuildingAndFloor(room);
    if (!map.has(buildingName)) map.set(buildingName, new Set());
    if (floorLabel && floorLabel !== 'ไม่ระบุชั้น') {
      map.get(buildingName)!.add(floorLabel);
    }
  }

  if (equipment) {
    for (const eq of equipment) {
      const bName = (eq.buildingName || '').trim();
      if (!bName) continue;
      if (!map.has(bName)) map.set(bName, new Set());
      const fl = (eq.floor || '').trim();
      if (fl && fl !== 'ไม่ระบุชั้น') {
        map.get(bName)!.add(fl);
      }
    }
  }

  if (cmTickets) {
    for (const t of cmTickets) {
      const bName = (t.buildingName || '').trim();
      if (!bName) continue;
      if (!map.has(bName)) map.set(bName, new Set());
      const fl = (t.floor || '').trim();
      if (fl && fl !== 'ไม่ระบุชั้น') {
        map.get(bName)!.add(fl);
      }
    }
  }

  return Array.from(map.entries())
    .map(([name, floorSet]) => ({
      name,
      floors: Array.from(floorSet).sort((a, b) =>
        a.localeCompare(b, 'th', { numeric: true })
      ),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'th'));
}

export function getFloorsForBuildingSelection(
  options: BuildingFilterOption[],
  selectedBuilding: string
): string[] {
  if (selectedBuilding === 'all') {
    const all = new Set<string>();
    for (const opt of options) {
      for (const fl of opt.floors) all.add(fl);
    }
    return Array.from(all).sort((a, b) =>
      a.localeCompare(b, 'th', { numeric: true })
    );
  }
  const found = options.find((o) => o.name === selectedBuilding);
  return found ? found.floors : [];
}

export function roomMatchesLocation(
  room: ControlledRoom | undefined,
  buildingFilter: string,
  floorFilter: string
): boolean {
  if (buildingFilter === 'all' && floorFilter === 'all') return true;
  if (!room) return false;
  const { buildingName, floorLabel } = extractBuildingAndFloor(room);
  if (buildingFilter !== 'all' && buildingName !== buildingFilter) return false;
  if (floorFilter !== 'all' && floorLabel !== floorFilter) return false;
  return true;
}

/**
 * Resolves the canonical building & floor for an HVAC equipment record,
 * preferring direct buildingName/floor fields and falling back to its parent room.
 */
export function resolveEquipmentLocation(
  eq: HvacEquipment,
  roomMap: Map<string, ControlledRoom>
): { buildingId: string; buildingName: string; floorLabel: string } {
  const parentRoom = eq.roomId ? roomMap.get(eq.roomId) : undefined;
  if (eq.buildingName && eq.buildingName.trim()) {
    return {
      buildingId: eq.buildingId || parentRoom?.buildingId || '',
      buildingName: eq.buildingName.trim(),
      floorLabel:
        (eq.floor && eq.floor.trim()) ||
        (parentRoom ? extractBuildingAndFloor(parentRoom).floorLabel : 'ไม่ระบุชั้น'),
    };
  }
  if (parentRoom) {
    const { buildingName, floorLabel } = extractBuildingAndFloor(parentRoom);
    return {
      buildingId: parentRoom.buildingId || '',
      buildingName,
      floorLabel,
    };
  }
  return {
    buildingId: eq.buildingId || '',
    buildingName: eq.location || 'ไม่ระบุอาคาร',
    floorLabel: eq.floor?.trim() || 'ไม่ระบุชั้น',
  };
}

export function equipmentMatchesLocation(
  eq: HvacEquipment,
  roomMap: Map<string, ControlledRoom>,
  buildingFilter: string,
  floorFilter: string
): boolean {
  if (buildingFilter === 'all' && floorFilter === 'all') return true;
  const { buildingName, floorLabel } = resolveEquipmentLocation(eq, roomMap);
  if (buildingFilter !== 'all' && buildingName !== buildingFilter) return false;
  if (floorFilter !== 'all' && floorLabel !== floorFilter) return false;
  return true;
}

/**
 * Resolves the canonical building & floor for a CM ticket,
 * preferring direct buildingName/floor fields and falling back to linked room or equipment.
 */
export function resolveCmTicketLocation(
  ticket: CmTicket,
  roomMap: Map<string, ControlledRoom>,
  equipmentMap?: Map<string, HvacEquipment>
): { buildingId: string; buildingName: string; floorLabel: string } {
  const parentRoom = ticket.roomId ? roomMap.get(ticket.roomId) : undefined;
  const linkedEq =
    ticket.equipmentId && equipmentMap ? equipmentMap.get(ticket.equipmentId) : undefined;

  if (ticket.buildingName && ticket.buildingName.trim()) {
    return {
      buildingId: ticket.buildingId || parentRoom?.buildingId || linkedEq?.buildingId || '',
      buildingName: ticket.buildingName.trim(),
      floorLabel:
        (ticket.floor && ticket.floor.trim()) ||
        (parentRoom
          ? extractBuildingAndFloor(parentRoom).floorLabel
          : linkedEq?.floor?.trim() || 'ไม่ระบุชั้น'),
    };
  }
  if (parentRoom) {
    const { buildingName, floorLabel } = extractBuildingAndFloor(parentRoom);
    return {
      buildingId: parentRoom.buildingId || '',
      buildingName,
      floorLabel,
    };
  }
  if (linkedEq) {
    return resolveEquipmentLocation(linkedEq, roomMap);
  }
  return {
    buildingId: ticket.buildingId || '',
    buildingName: 'ไม่ระบุอาคาร',
    floorLabel: ticket.floor?.trim() || 'ไม่ระบุชั้น',
  };
}

export function cmTicketMatchesLocation(
  ticket: CmTicket,
  roomMap: Map<string, ControlledRoom>,
  buildingFilter: string,
  floorFilter: string,
  equipmentMap?: Map<string, HvacEquipment>
): boolean {
  if (buildingFilter === 'all' && floorFilter === 'all') return true;
  const { buildingName, floorLabel } = resolveCmTicketLocation(ticket, roomMap, equipmentMap);
  if (buildingFilter !== 'all' && buildingName !== buildingFilter) return false;
  if (floorFilter !== 'all' && floorLabel !== floorFilter) return false;
  return true;
}

export function getEquipmentServiceGroup(eq: Pick<HvacEquipment, 'serviceGroup'>): AcServiceGroup {
  return eq.serviceGroup === 'general' ? 'general' : 'specialized';
}

export function getPmServiceGroup(
  plan: Pick<PmPlan, 'serviceGroup' | 'roomId' | 'equipmentId'>,
  equipmentMap?: Map<string, HvacEquipment>
): AcServiceGroup {
  if (plan.serviceGroup === 'general' || plan.serviceGroup === 'specialized') {
    return plan.serviceGroup;
  }
  if (plan.equipmentId && equipmentMap) {
    const eq = equipmentMap.get(plan.equipmentId);
    if (eq) return getEquipmentServiceGroup(eq);
  }
  return plan.roomId ? 'specialized' : 'general';
}

export function getCmServiceGroup(
  ticket: Pick<CmTicket, 'serviceGroup' | 'roomId' | 'equipmentId'>,
  equipmentMap?: Map<string, HvacEquipment>
): AcServiceGroup {
  if (ticket.serviceGroup === 'general' || ticket.serviceGroup === 'specialized') {
    return ticket.serviceGroup;
  }
  if (ticket.equipmentId && equipmentMap) {
    const eq = equipmentMap.get(ticket.equipmentId);
    if (eq) return getEquipmentServiceGroup(eq);
  }
  return ticket.roomId ? 'specialized' : 'general';
}

export function resolvePmPlanLocation(
  plan: PmPlan,
  roomMap: Map<string, ControlledRoom>,
  equipmentMap?: Map<string, HvacEquipment>
): { buildingId: string; buildingName: string; floorLabel: string } {
  const parentRoom = plan.roomId ? roomMap.get(plan.roomId) : undefined;
  const linkedEq =
    plan.equipmentId && equipmentMap ? equipmentMap.get(plan.equipmentId) : undefined;

  if (plan.buildingName && plan.buildingName.trim()) {
    return {
      buildingId: plan.buildingId || parentRoom?.buildingId || linkedEq?.buildingId || '',
      buildingName: plan.buildingName.trim(),
      floorLabel:
        (plan.floor && plan.floor.trim()) ||
        (parentRoom
          ? extractBuildingAndFloor(parentRoom).floorLabel
          : linkedEq?.floor?.trim() || 'ไม่ระบุชั้น'),
    };
  }
  if (parentRoom) {
    const { buildingName, floorLabel } = extractBuildingAndFloor(parentRoom);
    return {
      buildingId: parentRoom.buildingId || '',
      buildingName,
      floorLabel,
    };
  }
  if (linkedEq) {
    return resolveEquipmentLocation(linkedEq, roomMap);
  }
  return {
    buildingId: plan.buildingId || '',
    buildingName: 'ไม่ระบุอาคาร',
    floorLabel: plan.floor?.trim() || 'ไม่ระบุชั้น',
  };
}

export function pmPlanMatchesLocation(
  plan: PmPlan,
  roomMap: Map<string, ControlledRoom>,
  buildingFilter: string,
  floorFilter: string,
  equipmentMap?: Map<string, HvacEquipment>
): boolean {
  if (buildingFilter === 'all' && floorFilter === 'all') return true;
  const { buildingName, floorLabel } = resolvePmPlanLocation(plan, roomMap, equipmentMap);
  if (buildingFilter !== 'all' && buildingName !== buildingFilter) return false;
  if (floorFilter !== 'all' && floorLabel !== floorFilter) return false;
  return true;
}

