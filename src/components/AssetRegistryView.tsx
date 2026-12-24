import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Building2,
  CheckCircle2,
  Database,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BuildingFormInput,
  DeleteEquipmentOptions,
  EquipmentFormInput,
  RoomFormInput,
  VendorFormInput,
} from '../hooks/useHvacData';
import { useDisplaySettings } from '../lib/DisplaySettingsContext';
import {
  buildLocationFilterOptions,
  equipmentMatchesLocation,
  getEquipmentServiceGroup,
  getFloorsForBuildingSelection,
  resolveEquipmentLocation,
  roomMatchesLocation,
} from '../lib/filterUtils';
import {
  AC_SERVICE_GROUP_SHORT_LABELS,
  BTU_PRESET_OPTIONS,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_STATUS_LABELS,
  extractBuildingAndFloor,
  formatCurrencyTHB,
  formatThaiDate,
  GENERAL_AREA_TYPE_LABELS,
  GENERAL_EQUIPMENT_CATEGORIES,
  generateDefaultFloors,
  HVAC_BRAND_OPTIONS,
  PM_FREQUENCY_LABELS,
  PRESSURE_MODE_LABELS,
  ROOM_TYPE_LABELS,
  SPECIALIZED_EQUIPMENT_CATEGORIES,
  todayIsoDate,
  VENDOR_STATUS_LABELS,
} from '../lib/validation';
import type {
  AcServiceGroup,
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
  PressureMode,
  ReadinessStatus,
  RoomType,
  VendorStatus,
} from '../types/hvac';
import { EquipmentHistoryModal } from './EquipmentHistoryModal';
import { ViewModeSwitcher, useViewMode } from './ViewModeSwitcher';

interface AssetRegistryViewProps {
  buildings: HospitalBuilding[];
  vendors: MaintenanceVendor[];
  rooms: ControlledRoom[];
  equipment: HvacEquipment[];
  pmPlans: PmPlan[];
  cmTickets: CmTicket[];
  inspections?: DailyInspection[];
  alarms?: EngineeringAlarm[];
  isAdmin: boolean;
  seeding: boolean;
  onSeedBuildings: () => Promise<void>;
  onSeedVendors: () => Promise<void>;
  onCreateBuilding: (input: BuildingFormInput) => Promise<void>;
  onUpdateBuilding: (buildingId: string, input: BuildingFormInput) => Promise<void>;
  onDeleteBuilding: (buildingId: string) => Promise<void>;
  onCreateVendor: (input: VendorFormInput) => Promise<void>;
  onUpdateVendor: (vendorId: string, input: VendorFormInput) => Promise<void>;
  onDeleteVendor: (vendorId: string) => Promise<void>;
  onCreateRoom: (input: RoomFormInput) => Promise<void>;
  onUpdateRoom: (roomId: string, input: RoomFormInput) => Promise<void>;
  onDeleteRoom: (roomId: string) => Promise<void>;
  onCreateEquipment: (input: EquipmentFormInput) => Promise<void>;
  onUpdateEquipment: (id: string, input: EquipmentFormInput) => Promise<void>;
  onDeleteEquipment: (equipmentId: string, options?: DeleteEquipmentOptions) => Promise<void>;
}

type DeleteTarget =
  | { type: 'building'; item: HospitalBuilding }
  | { type: 'room'; item: ControlledRoom }
  | { type: 'equipment'; item: HvacEquipment }
  | { type: 'vendor'; item: MaintenanceVendor };

const DEFAULT_BUILDING_FORM: BuildingFormInput = {
  code: '',
  name: '',
  zone: '',
  totalFloors: 5,
  floors: generateDefaultFloors(5),
  notes: '',
};

const DEFAULT_VENDOR_FORM: VendorFormInput = {
  code: '',
  name: '',
  contractNo: '',
  contactPerson: '',
  phone: '',
  serviceScope: '',
  contractStart: todayIsoDate(),
  contractEnd: '',
  status: 'active',
  notes: '',
};

const DEFAULT_ROOM_FORM: RoomFormInput = {
  code: '',
  name: '',
  buildingId: '',
  building: 'อาคาร 100 ปี การสาธารณสุขไทย',
  floor: 'ชั้น 4',
  roomType: 'OR',
  pressureMode: 'positive',
  tempMin: 18,
  tempMax: 22,
  rhMin: 45,
  rhMax: 60,
  pressureMin: 12,
  pressureMax: 25,
  targetAch: 20,
  iotNodeId: '',
  readinessStatus: 'awaiting_data',
};

export function AssetRegistryView({
  buildings,
  vendors,
  rooms,
  equipment,
  pmPlans,
  cmTickets,
  inspections = [],
  alarms = [],
  isAdmin,
  seeding,
  onSeedBuildings,
  onSeedVendors,
  onCreateBuilding,
  onUpdateBuilding,
  onDeleteBuilding,
  onCreateVendor,
  onUpdateVendor,
  onDeleteVendor,
  onCreateRoom,
  onUpdateRoom,
  onDeleteRoom,
  onCreateEquipment,
  onUpdateEquipment,
  onDeleteEquipment,
}: AssetRegistryViewProps) {
  const [activeTab, setActiveTab] = useState<'buildings' | 'rooms' | 'equipment' | 'vendors'>(
    'buildings'
  );
  const { maskPhone } = useDisplaySettings();
  const [roomViewMode, setRoomViewMode] = useViewMode('registry_rooms', 'table');
  const [eqViewMode, setEqViewMode] = useViewMode('registry_equipment', 'table');
  const [historyEq, setHistoryEq] = useState<HvacEquipment | null>(null);

  // Building modal state
  const [bldModalOpen, setBldModalOpen] = useState(false);
  const [editingBld, setEditingBld] = useState<HospitalBuilding | null>(null);
  const [bldForm, setBldForm] = useState<BuildingFormInput>(DEFAULT_BUILDING_FORM);
  const [customFloorInput, setCustomFloorInput] = useState('');

  // Vendor modal state
  const [vendorModalOpen, setVendorModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<MaintenanceVendor | null>(null);
  const [vendorForm, setVendorForm] = useState<VendorFormInput>(DEFAULT_VENDOR_FORM);

  // Room modal state
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<ControlledRoom | null>(null);
  const [roomForm, setRoomForm] = useState<RoomFormInput>(DEFAULT_ROOM_FORM);

  // Equipment modal state
  const [eqModalOpen, setEqModalOpen] = useState(false);
  const [editingEq, setEditingEq] = useState<HvacEquipment | null>(null);
  const [brandSelectMode, setBrandSelectMode] = useState<string>('Daikin');
  const [eqForm, setEqForm] = useState<EquipmentFormInput>({
    serviceGroup: 'specialized',
    areaType: '',
    departmentName: '',
    btuCapacity: 0,
    buildingId: buildings[0]?.id || '',
    buildingName: buildings[0]?.name || '',
    floor: buildings[0]?.floors[0] || '',
    roomId: rooms[0]?.id || '',
    assetCode: '',
    durableGoodsNo: '',
    name: '',
    category: 'AHU',
    brand: 'Daikin',
    model: '',
    serialNumber: '',
    location: '',
    installDate: todayIsoDate(),
    pmCycle: 'monthly',
    status: 'operational',
    vendorId: '',
    vendorName: '',
    cleaningCostPerCycle: 0,
    notes: '',
  });

  // Detailed filters per tab
  const [bldSearch, setBldSearch] = useState('');
  const [bldZoneFilter, setBldZoneFilter] = useState('all');

  const [vendorSearch, setVendorSearch] = useState('');
  const [vendorStatusFilter, setVendorStatusFilter] = useState<'all' | VendorStatus>('all');

  const [roomSearch, setRoomSearch] = useState('');
  const [roomBldFilter, setRoomBldFilter] = useState('all');
  const [roomFloorFilter, setRoomFloorFilter] = useState('all');
  const [roomTypeFilter, setRoomTypeFilter] = useState<'all' | RoomType>('all');
  const [roomPressureFilter, setRoomPressureFilter] = useState<'all' | PressureMode>('all');
  const [roomStatusFilter, setRoomStatusFilter] = useState<'all' | ReadinessStatus>('all');

  const [eqServiceGroupFilter, setEqServiceGroupFilter] = useState<'all' | AcServiceGroup>('all');
  const [eqSearch, setEqSearch] = useState('');
  const [eqBldFilter, setEqBldFilter] = useState('all');
  const [eqFloorFilter, setEqFloorFilter] = useState('all');
  const [eqRoomFilter, setEqRoomFilter] = useState('all');
  const [eqCategoryFilter, setEqCategoryFilter] = useState<'all' | EquipmentCategory>('all');
  const [eqBrandFilter, setEqBrandFilter] = useState('all');
  const [eqVendorFilter, setEqVendorFilter] = useState('all');
  const [eqPmCycleFilter, setEqPmCycleFilter] = useState<'all' | PmFrequency>('all');
  const [eqStatusFilter, setEqStatusFilter] = useState<'all' | EquipmentStatus>('all');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deletePendingPm, setDeletePendingPm] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms, equipment),
    [buildings, rooms, equipment]
  );

  const roomMap = useMemo(() => {
    const m = new Map<string, ControlledRoom>();
    for (const r of rooms) m.set(r.id, r);
    return m;
  }, [rooms]);

  const bldZones = useMemo(() => {
    const set = new Set<string>();
    for (const b of buildings) {
      if (b.zone.trim()) set.add(b.zone.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'th'));
  }, [buildings]);

  const filteredBuildings = useMemo(() => {
    const q = bldSearch.trim().toLowerCase();
    return buildings.filter((b) => {
      if (bldZoneFilter !== 'all' && b.zone !== bldZoneFilter) return false;
      if (q) {
        return (
          b.code.toLowerCase().includes(q) ||
          b.name.toLowerCase().includes(q) ||
          b.zone.toLowerCase().includes(q) ||
          b.floors.some((fl) => fl.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [buildings, bldSearch, bldZoneFilter]);

  const roomFloorOptions = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, roomBldFilter),
    [locationOptions, roomBldFilter]
  );

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      if (!roomMatchesLocation(r, roomBldFilter, roomFloorFilter)) return false;
      if (roomTypeFilter !== 'all' && r.roomType !== roomTypeFilter) return false;
      if (roomPressureFilter !== 'all' && r.pressureMode !== roomPressureFilter) return false;
      if (roomStatusFilter !== 'all' && r.readinessStatus !== roomStatusFilter) return false;
      if (q) {
        const { buildingName, floorLabel } = extractBuildingAndFloor(r);
        return (
          r.code.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          buildingName.toLowerCase().includes(q) ||
          floorLabel.toLowerCase().includes(q) ||
          r.iotNodeId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    rooms,
    roomSearch,
    roomBldFilter,
    roomFloorFilter,
    roomTypeFilter,
    roomPressureFilter,
    roomStatusFilter,
  ]);

  const eqFloorOptions = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, eqBldFilter),
    [locationOptions, eqBldFilter]
  );

  const brandFilterOptions = useMemo(() => {
    const set = new Set<string>(HVAC_BRAND_OPTIONS);
    for (const eq of equipment) {
      if (eq.brand.trim() && eq.brand.trim() !== '-') set.add(eq.brand.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [equipment]);

  const filteredVendors = useMemo(() => {
    const q = vendorSearch.trim().toLowerCase();
    return vendors.filter((v) => {
      if (vendorStatusFilter !== 'all' && v.status !== vendorStatusFilter) return false;
      if (q) {
        const hay = `${v.code} ${v.name} ${v.contractNo} ${v.contactPerson} ${v.phone} ${v.serviceScope}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vendors, vendorSearch, vendorStatusFilter]);

  const filteredEquipment = useMemo(() => {
    const q = eqSearch.trim().toLowerCase();
    return equipment.filter((eq) => {
      const group = getEquipmentServiceGroup(eq);
      if (eqServiceGroupFilter !== 'all' && group !== eqServiceGroupFilter) return false;
      if (!equipmentMatchesLocation(eq, roomMap, eqBldFilter, eqFloorFilter)) return false;
      if (eqRoomFilter !== 'all' && eq.roomId !== eqRoomFilter) return false;
      if (eqCategoryFilter !== 'all' && eq.category !== eqCategoryFilter) return false;
      if (eqBrandFilter !== 'all' && eq.brand !== eqBrandFilter) return false;
      if (eqVendorFilter === '__inhouse__' && (eq.vendorId || eq.vendorName)) return false;
      if (
        eqVendorFilter !== 'all' &&
        eqVendorFilter !== '__inhouse__' &&
        eq.vendorId !== eqVendorFilter
      ) {
        return false;
      }
      if (eqPmCycleFilter !== 'all' && eq.pmCycle !== eqPmCycleFilter) return false;
      if (eqStatusFilter !== 'all' && eq.status !== eqStatusFilter) return false;
      if (q) {
        const loc = resolveEquipmentLocation(eq, roomMap);
        return (
          eq.assetCode.toLowerCase().includes(q) ||
          (eq.durableGoodsNo || '').toLowerCase().includes(q) ||
          eq.name.toLowerCase().includes(q) ||
          (eq.departmentName || '').toLowerCase().includes(q) ||
          eq.brand.toLowerCase().includes(q) ||
          eq.model.toLowerCase().includes(q) ||
          eq.serialNumber.toLowerCase().includes(q) ||
          eq.location.toLowerCase().includes(q) ||
          eq.roomName.toLowerCase().includes(q) ||
          loc.buildingName.toLowerCase().includes(q) ||
          loc.floorLabel.toLowerCase().includes(q) ||
          (eq.vendorName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    equipment,
    roomMap,
    eqServiceGroupFilter,
    eqSearch,
    eqBldFilter,
    eqFloorFilter,
    eqRoomFilter,
    eqCategoryFilter,
    eqBrandFilter,
    eqVendorFilter,
    eqPmCycleFilter,
    eqStatusFilter,
  ]);

  // Building handlers
  const openNewBuilding = () => {
    setEditingBld(null);
    setBldForm(DEFAULT_BUILDING_FORM);
    setCustomFloorInput('');
    setErrorMsg(null);
    setBldModalOpen(true);
  };

  const openEditBuilding = (bld: HospitalBuilding) => {
    setEditingBld(bld);
    setBldForm({
      code: bld.code,
      name: bld.name,
      zone: bld.zone,
      totalFloors: bld.totalFloors,
      floors: [...bld.floors],
      notes: bld.notes,
    });
    setCustomFloorInput('');
    setErrorMsg(null);
    setBldModalOpen(true);
  };

  const handleTotalFloorsChange = (nextCount: number) => {
    const count = Math.max(1, Math.min(50, Math.floor(nextCount) || 1));
    const generated = generateDefaultFloors(count);
    // Preserve special floors like ดาดฟ้า or ชั้นใต้ดิน if user already added them
    const specials = bldForm.floors.filter((f) => !/^ชั้น\s*\d+$/.test(f));
    setBldForm({
      ...bldForm,
      totalFloors: count,
      floors: [...generated, ...specials].slice(0, 50),
    });
  };

  const handleAddCustomFloor = () => {
    const label = customFloorInput.trim().slice(0, 40);
    if (!label) return;
    if (bldForm.floors.includes(label) || bldForm.floors.length >= 50) {
      setCustomFloorInput('');
      return;
    }
    setBldForm({
      ...bldForm,
      floors: [...bldForm.floors, label],
    });
    setCustomFloorInput('');
  };

  const handleRemoveFloor = (floorLabel: string) => {
    if (bldForm.floors.length <= 1) return;
    setBldForm({
      ...bldForm,
      floors: bldForm.floors.filter((f) => f !== floorLabel),
    });
  };

  const handleBuildingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      if (editingBld) {
        await onUpdateBuilding(editingBld.id, bldForm);
      } else {
        await onCreateBuilding(bldForm);
      }
      setBldModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถบันทึกทะเบียนอาคารได้');
    } finally {
      setSaving(false);
    }
  };

  // Room handlers
  const openNewRoom = () => {
    setEditingRoom(null);
    const defaultBld = buildings[0];
    setRoomForm({
      ...DEFAULT_ROOM_FORM,
      buildingId: defaultBld?.id || '',
      building: defaultBld?.name || 'อาคาร 100 ปี การสาธารณสุขไทย',
      floor: defaultBld?.floors[0] || 'ชั้น 1',
    });
    setErrorMsg(null);
    setRoomModalOpen(true);
  };

  const openEditRoom = (room: ControlledRoom) => {
    setEditingRoom(room);
    const { buildingName, floorLabel } = extractBuildingAndFloor(room);
    const matchedBld =
      buildings.find((b) => b.id === room.buildingId) ||
      buildings.find((b) => b.name === buildingName);
    setRoomForm({
      code: room.code,
      name: room.name,
      buildingId: matchedBld?.id || room.buildingId || '',
      building: matchedBld?.name || buildingName,
      floor: floorLabel === 'ไม่ระบุชั้น' ? '' : floorLabel,
      roomType: room.roomType,
      pressureMode: room.pressureMode,
      tempMin: room.tempMin,
      tempMax: room.tempMax,
      rhMin: room.rhMin,
      rhMax: room.rhMax,
      pressureMin: room.pressureMin,
      pressureMax: room.pressureMax,
      targetAch: room.targetAch,
      iotNodeId: room.iotNodeId,
      readinessStatus: room.readinessStatus,
    });
    setErrorMsg(null);
    setRoomModalOpen(true);
  };

  const selectedModalBuilding = useMemo(
    () =>
      buildings.find((b) => b.id === roomForm.buildingId) ||
      buildings.find((b) => b.name === roomForm.building) ||
      null,
    [buildings, roomForm.buildingId, roomForm.building]
  );

  const applyRoomPreset = (roomType: RoomType) => {
    if (roomType === 'OR') {
      setRoomForm((prev) => ({
        ...prev,
        roomType,
        pressureMode: 'positive',
        tempMin: 18,
        tempMax: 22,
        rhMin: 45,
        rhMax: 60,
        pressureMin: 12,
        pressureMax: 25,
        targetAch: 20,
      }));
    } else if (roomType === 'NEGATIVE_PRESSURE') {
      setRoomForm((prev) => ({
        ...prev,
        roomType,
        pressureMode: 'negative',
        tempMin: 21,
        tempMax: 25,
        rhMin: 40,
        rhMax: 60,
        pressureMin: -20,
        pressureMax: -5,
        targetAch: 12,
      }));
    } else if (roomType === 'POSITIVE_PRESSURE') {
      setRoomForm((prev) => ({
        ...prev,
        roomType,
        pressureMode: 'positive',
        tempMin: 21,
        tempMax: 25,
        rhMin: 40,
        rhMax: 60,
        pressureMin: 8,
        pressureMax: 20,
        targetAch: 12,
      }));
    } else {
      setRoomForm((prev) => ({
        ...prev,
        roomType,
        pressureMode: 'neutral',
        tempMin: 22,
        tempMax: 26,
        rhMin: 40,
        rhMax: 65,
        pressureMin: -2,
        pressureMax: 5,
        targetAch: 6,
      }));
    }
  };

  const handleRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      if (editingRoom) {
        await onUpdateRoom(editingRoom.id, roomForm);
      } else {
        await onCreateRoom(roomForm);
      }
      setRoomModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลห้องได้');
    } finally {
      setSaving(false);
    }
  };

  // Vendor handlers
  const openNewVendor = () => {
    setEditingVendor(null);
    setVendorForm({
      ...DEFAULT_VENDOR_FORM,
      code: `VND-${String(vendors.length + 1).padStart(3, '0')}`,
      contractStart: todayIsoDate(),
    });
    setErrorMsg(null);
    setVendorModalOpen(true);
  };

  const openEditVendor = (vnd: MaintenanceVendor) => {
    setEditingVendor(vnd);
    setVendorForm({
      code: vnd.code,
      name: vnd.name,
      contractNo: vnd.contractNo,
      contactPerson: vnd.contactPerson,
      phone: vnd.phone,
      serviceScope: vnd.serviceScope,
      contractStart: vnd.contractStart,
      contractEnd: vnd.contractEnd,
      status: vnd.status,
      notes: vnd.notes,
    });
    setErrorMsg(null);
    setVendorModalOpen(true);
  };

  const handleVendorSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      if (editingVendor) {
        await onUpdateVendor(editingVendor.id, vendorForm);
      } else {
        await onCreateVendor(vendorForm);
      }
      setVendorModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถบันทึกข้อมูลบริษัทผู้ดูแลได้');
    } finally {
      setSaving(false);
    }
  };

  // Cascading Building -> Floor -> Room helpers for Equipment Modal
  const selectedEqModalBuilding = useMemo(
    () =>
      buildings.find((b) => b.id === eqForm.buildingId) ||
      buildings.find((b) => b.name === eqForm.buildingName) ||
      null,
    [buildings, eqForm.buildingId, eqForm.buildingName]
  );

  const eqModalFloorOptions = useMemo(() => {
    if (selectedEqModalBuilding && selectedEqModalBuilding.floors.length > 0) {
      return selectedEqModalBuilding.floors;
    }
    if (eqForm.buildingName) {
      return getFloorsForBuildingSelection(locationOptions, eqForm.buildingName);
    }
    return [];
  }, [selectedEqModalBuilding, eqForm.buildingName, locationOptions]);

  const eqModalFilteredRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (!eqForm.buildingName) return true;
      const loc = extractBuildingAndFloor(r);
      const bldMatch =
        (eqForm.buildingId && r.buildingId === eqForm.buildingId) ||
        loc.buildingName === eqForm.buildingName;
      if (!bldMatch) return false;
      if (eqForm.floor && loc.floorLabel !== 'ไม่ระบุชั้น' && loc.floorLabel !== eqForm.floor) {
        return false;
      }
      return true;
    });
  }, [rooms, eqForm.buildingId, eqForm.buildingName, eqForm.floor]);

  // Equipment handlers
  const openNewEquipment = () => {
    setEditingEq(null);
    const preferredBld =
      (eqBldFilter !== 'all'
        ? buildings.find((b) => b.name === eqBldFilter)
        : undefined) || buildings[0];
    const fallbackRoom = rooms[0];
    const fallbackLoc = fallbackRoom ? extractBuildingAndFloor(fallbackRoom) : null;

    const initialBuildingId = preferredBld?.id || fallbackRoom?.buildingId || '';
    const initialBuildingName =
      preferredBld?.name || (eqBldFilter !== 'all' ? eqBldFilter : fallbackLoc?.buildingName || '');
    const bldFloors = preferredBld?.floors || [];
    const initialFloor =
      eqFloorFilter !== 'all' && (bldFloors.length === 0 || bldFloors.includes(eqFloorFilter))
        ? eqFloorFilter
        : bldFloors[0] ||
          (fallbackLoc && fallbackLoc.floorLabel !== 'ไม่ระบุชั้น' ? fallbackLoc.floorLabel : '');

    const matchingRoom = rooms.find((r) => {
      const loc = extractBuildingAndFloor(r);
      const bMatch = (initialBuildingId && r.buildingId === initialBuildingId) || loc.buildingName === initialBuildingName;
      if (!bMatch) return false;
      if (initialFloor && loc.floorLabel !== 'ไม่ระบุชั้น' && loc.floorLabel !== initialFloor) return false;
      return true;
    });

    const defaultGroup: AcServiceGroup =
      eqServiceGroupFilter === 'general' ? 'general' : 'specialized';

    setBrandSelectMode('Daikin');
    setEqForm({
      serviceGroup: defaultGroup,
      areaType: defaultGroup === 'general' ? 'WARD' : '',
      departmentName: '',
      btuCapacity: defaultGroup === 'general' ? 24000 : 0,
      buildingId: initialBuildingId,
      buildingName: initialBuildingName,
      floor: initialFloor,
      roomId: defaultGroup === 'specialized' ? matchingRoom?.id || '' : '',
      assetCode: '',
      durableGoodsNo: '',
      name: '',
      category: defaultGroup === 'general' ? 'SPLIT_WALL' : 'AHU',
      brand: 'Daikin',
      model: '',
      serialNumber: '',
      location: [initialBuildingName, initialFloor].filter(Boolean).join(' '),
      installDate: todayIsoDate(),
      pmCycle: defaultGroup === 'general' ? 'semi_annual' : 'monthly',
      status: 'operational',
      vendorId: vendors[0]?.id || '',
      vendorName: vendors[0]?.name || '',
      cleaningCostPerCycle: 0,
      notes: '',
    });
    setErrorMsg(null);
    setEqModalOpen(true);
  };

  const openEditEquipment = (eq: HvacEquipment) => {
    setEditingEq(eq);
    const loc = resolveEquipmentLocation(eq, roomMap);
    const matchedBld =
      buildings.find((b) => b.id === (eq.buildingId || loc.buildingId)) ||
      buildings.find((b) => b.name === loc.buildingName);
    const isKnownBrand = HVAC_BRAND_OPTIONS.includes(eq.brand);
    const group = getEquipmentServiceGroup(eq);
    setBrandSelectMode(isKnownBrand ? eq.brand : '__OTHER__');
    setEqForm({
      serviceGroup: group,
      areaType: eq.areaType || (group === 'general' ? 'WARD' : ''),
      departmentName: eq.departmentName || '',
      btuCapacity: eq.btuCapacity || 0,
      buildingId: matchedBld?.id || eq.buildingId || loc.buildingId || '',
      buildingName: matchedBld?.name || loc.buildingName || '',
      floor: loc.floorLabel === 'ไม่ระบุชั้น' ? '' : loc.floorLabel,
      roomId: eq.roomId || '',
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

  const handleEqSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      if (editingEq) {
        await onUpdateEquipment(editingEq.id, eqForm);
      } else {
        await onCreateEquipment(eqForm);
      }
      setEqModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ไม่สามารถบันทึกทะเบียนเครื่องได้');
    } finally {
      setSaving(false);
    }
  };

  const openDeleteDialog = (target: DeleteTarget) => {
    setDeleteTarget(target);
    setDeletePendingPm(true);
    setDeleteError(null);
  };

  const deleteImpact = useMemo(() => {
    if (!deleteTarget) return null;
    if (deleteTarget.type === 'equipment') {
      const eq = deleteTarget.item;
      const linkedPm = pmPlans.filter((p) => p.equipmentId === eq.id);
      const pendingPmCount = linkedPm.filter(
        (p) => p.status === 'scheduled' || p.status === 'in_progress'
      ).length;
      const historyPmCount = linkedPm.length - pendingPmCount;
      const linkedCmCount = cmTickets.filter((t) => t.equipmentId === eq.id).length;
      return {
        type: 'equipment' as const,
        pendingPmCount,
        historyPmCount,
        linkedCmCount,
      };
    }
    if (deleteTarget.type === 'building') {
      const bld = deleteTarget.item;
      const linkedRooms = rooms.filter((r) => r.buildingId === bld.id).length;
      const linkedEq = equipment.filter((e) => e.buildingId === bld.id).length;
      const linkedCm = cmTickets.filter((t) => t.buildingId === bld.id).length;
      return {
        type: 'building' as const,
        linkedRooms,
        linkedEq,
        linkedCm,
      };
    }
    if (deleteTarget.type === 'room') {
      const room = deleteTarget.item;
      const linkedEq = equipment.filter((e) => e.roomId === room.id).length;
      const linkedPm = pmPlans.filter((p) => p.roomId === room.id).length;
      const linkedCm = cmTickets.filter((t) => t.roomId === room.id).length;
      return {
        type: 'room' as const,
        linkedEq,
        linkedPm,
        linkedCm,
      };
    }
    const vnd = deleteTarget.item;
    const linkedEq = equipment.filter((e) => e.vendorId === vnd.id).length;
    const linkedPm = pmPlans.filter((p) => p.vendorId === vnd.id).length;
    const linkedCm = cmTickets.filter((t) => t.vendorId === vnd.id).length;
    return {
      type: 'vendor' as const,
      linkedEq,
      linkedPm,
      linkedCm,
    };
  }, [deleteTarget, rooms, equipment, pmPlans, cmTickets]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (deleteTarget.type === 'equipment') {
        const label = `${deleteTarget.item.assetCode} (${deleteTarget.item.name})`;
        await onDeleteEquipment(deleteTarget.item.id, { deletePendingPm });
        setActionNotice(
          `ลบเครื่องปรับอากาศ ${label} และอัปเดตความสัมพันธ์ในแผน PM, ใบแจ้งซ่อม CM และรายงานเรียบร้อยแล้ว`
        );
      } else if (deleteTarget.type === 'building') {
        const label = deleteTarget.item.name;
        await onDeleteBuilding(deleteTarget.item.id);
        setActionNotice(
          `ลบอาคาร ${label} และปรับปรุงความสัมพันธ์ของห้องควบคุม เครื่องปรับอากาศ และใบแจ้งซ่อมเรียบร้อยแล้ว`
        );
      } else if (deleteTarget.type === 'room') {
        const label = `${deleteTarget.item.code} (${deleteTarget.item.name})`;
        await onDeleteRoom(deleteTarget.item.id);
        setActionNotice(
          `ลบห้องควบคุม ${label} และย้ายเครื่องปรับอากาศ/ใบแจ้งซ่อมที่เชื่อมโยงไปยังระดับอาคารเรียบร้อยแล้ว`
        );
      } else {
        const label = deleteTarget.item.name;
        await onDeleteVendor(deleteTarget.item.id);
        setActionNotice(
          `ลบบริษัทผู้ดูแล ${label} และปรับปรุงข้อมูลเครื่องปรับอากาศ/แผน PM/ใบแจ้งซ่อมที่เชื่อมโยงเรียบร้อยแล้ว`
        );
      }
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'ไม่สามารถลบรายการนี้ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setDeleting(false);
    }
  };

  const resetRoomFilters = () => {
    setRoomSearch('');
    setRoomBldFilter('all');
    setRoomFloorFilter('all');
    setRoomTypeFilter('all');
    setRoomPressureFilter('all');
    setRoomStatusFilter('all');
  };

  const resetEqFilters = () => {
    setEqServiceGroupFilter('all');
    setEqSearch('');
    setEqBldFilter('all');
    setEqFloorFilter('all');
    setEqRoomFilter('all');
    setEqCategoryFilter('all');
    setEqBrandFilter('all');
    setEqVendorFilter('all');
    setEqPmCycleFilter('all');
    setEqStatusFilter('all');
  };

  const hasRoomFilters =
    roomSearch !== '' ||
    roomBldFilter !== 'all' ||
    roomFloorFilter !== 'all' ||
    roomTypeFilter !== 'all' ||
    roomPressureFilter !== 'all' ||
    roomStatusFilter !== 'all';

  const hasEqFilters =
    eqServiceGroupFilter !== 'all' ||
    eqSearch !== '' ||
    eqBldFilter !== 'all' ||
    eqFloorFilter !== 'all' ||
    eqRoomFilter !== 'all' ||
    eqCategoryFilter !== 'all' ||
    eqBrandFilter !== 'all' ||
    eqVendorFilter !== 'all' ||
    eqPmCycleFilter !== 'all' ||
    eqStatusFilter !== 'all';

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            ทะเบียนอาคาร ชั้น ห้องควบคุม เครื่องปรับอากาศ และบริษัทผู้ดูแล
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            จัดการโครงสร้างอาคาร/ชั้น ห้องควบคุม เลขครุภัณฑ์ ยี่ห้อเครื่อง อัตราค่าล้าง และทะเบียนบริษัทผู้ดูแลระบบ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('buildings')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'buildings'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              อาคาร/ชั้น ({buildings.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rooms')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'rooms'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ห้องควบคุมเฉพาะทาง ({rooms.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('equipment')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'equipment'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทะเบียนเครื่อง ({equipment.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('vendors')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'vendors'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              บริษัทผู้ดูแล ({vendors.length})
            </button>
          </div>

          {activeTab === 'buildings' && (
            <button
              type="button"
              onClick={openNewBuilding}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>เพิ่มอาคารใหม่</span>
            </button>
          )}
          {activeTab === 'rooms' && (
            <button
              type="button"
              onClick={openNewRoom}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>เพิ่มห้องควบคุม</span>
            </button>
          )}
          {activeTab === 'equipment' && (
            <button
              type="button"
              disabled={buildings.length === 0 && rooms.length === 0}
              onClick={openNewEquipment}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>เพิ่มเครื่องปรับอากาศ</span>
            </button>
          )}
          {activeTab === 'vendors' && (
            <button
              type="button"
              onClick={openNewVendor}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>เพิ่มบริษัทผู้ดูแล</span>
            </button>
          )}
        </div>
      </div>

      {actionNotice && (
        <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-800">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="font-medium">{actionNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            aria-label="ปิดการแจ้งเตือน"
            className="text-emerald-700 hover:text-emerald-900 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tab 1: Buildings & Floors Registry */}
      {activeTab === 'buildings' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={bldSearch}
                  onChange={(e) => setBldSearch(e.target.value)}
                  placeholder="ค้นหารหัสอาคาร ชื่ออาคาร หรือชั้น..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <select
                value={bldZoneFilter}
                onChange={(e) => setBldZoneFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกโซน / กลุ่มอาคาร</option>
                {bldZones.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            {buildings.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={onSeedBuildings}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span>{seeding ? 'กำลังนำเข้า...' : 'นำเข้าทะเบียนอาคารโรงพยาบาลสุรินทร์'}</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">รหัส / ชื่ออาคาร</th>
                  <th className="py-3 px-4">โซน / กลุ่มงาน</th>
                  <th className="py-3 px-4 text-right">จำนวนชั้น</th>
                  <th className="py-3 px-4">รายชื่อชั้นในอาคาร</th>
                  <th className="py-3 px-4 text-right">ห้องควบคุม</th>
                  <th className="py-3 px-4 text-right">เครื่องปรับอากาศ</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredBuildings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 text-sm">
                      {buildings.length === 0
                        ? 'ยังไม่มีทะเบียนอาคาร กด "นำเข้าทะเบียนอาคารโรงพยาบาลสุรินทร์" หรือ "เพิ่มอาคารใหม่"'
                        : 'ไม่พบอาคารที่ตรงกับเงื่อนไขการกรอง'}
                    </td>
                  </tr>
                ) : (
                  filteredBuildings.map((bld) => {
                    const matchedRooms = rooms.filter((r) => {
                      const { buildingName } = extractBuildingAndFloor(r);
                      return r.buildingId === bld.id || buildingName === bld.name;
                    });
                    const matchedRoomIds = new Set(matchedRooms.map((r) => r.id));
                    const eqCount = equipment.filter((e) => {
                      const loc = resolveEquipmentLocation(e, roomMap);
                      return (
                        e.buildingId === bld.id ||
                        loc.buildingName === bld.name ||
                        (e.roomId && matchedRoomIds.has(e.roomId))
                      );
                    }).length;

                    return (
                      <tr key={bld.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4">
                          <div className="flex items-start gap-2">
                            <Building2 className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-medium text-slate-900">{bld.name}</p>
                              <p className="font-mono text-xs text-slate-500 mt-0.5">{bld.code}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          <p>{bld.zone || '-'}</p>
                          {bld.notes && (
                            <p className="text-slate-400 mt-0.5 line-clamp-1 max-w-xs">
                              {bld.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-900">
                          {bld.floors.length} ชั้น
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 max-w-sm">
                          <p className="leading-relaxed">{bld.floors.join(' · ')}</p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setRoomBldFilter(bld.name);
                              setRoomFloorFilter('all');
                              setActiveTab('rooms');
                            }}
                            className="text-teal-700 font-semibold hover:underline cursor-pointer"
                          >
                            {matchedRooms.length} ห้อง
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setEqBldFilter(bld.name);
                              setEqFloorFilter('all');
                              setActiveTab('equipment');
                            }}
                            className="text-slate-700 hover:text-teal-700 hover:underline cursor-pointer"
                          >
                            {eqCount} เครื่อง
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditBuilding(bld)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>แก้ไขอาคาร/ชั้น</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => openDeleteDialog({ type: 'building', item: bld })}
                                aria-label="ลบอาคาร"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>ลบ</span>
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
        </section>
      )}

      {/* Tab 2: Controlled Rooms & Detailed Filtering */}
      {activeTab === 'rooms' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {/* Detailed Filter Bar */}
          <div className="p-4 border-b border-slate-200 bg-slate-50/50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" />
                <span>ตัวกรองห้องควบคุมแบบละเอียด</span>
                <span className="text-slate-400 font-mono tabular-nums">
                  ({filteredRooms.length} / {rooms.length} ห้อง)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {hasRoomFilters && (
                  <button
                    type="button"
                    onClick={resetRoomFilters}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>ล้างตัวกรอง</span>
                  </button>
                )}
                <ViewModeSwitcher value={roomViewMode} onChange={setRoomViewMode} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={roomSearch}
                  onChange={(e) => setRoomSearch(e.target.value)}
                  placeholder="รหัส / ชื่อห้อง / IoT..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <select
                value={roomBldFilter}
                onChange={(e) => {
                  setRoomBldFilter(e.target.value);
                  setRoomFloorFilter('all');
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
                value={roomFloorFilter}
                onChange={(e) => setRoomFloorFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกชั้น</option>
                {roomFloorOptions.map((fl) => (
                  <option key={fl} value={fl}>
                    {fl}
                  </option>
                ))}
              </select>
              <select
                value={roomTypeFilter}
                onChange={(e) => setRoomTypeFilter(e.target.value as 'all' | RoomType)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกประเภทห้อง</option>
                {Object.entries(ROOM_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={roomPressureFilter}
                onChange={(e) => setRoomPressureFilter(e.target.value as 'all' | PressureMode)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกโหมดแรงดัน</option>
                {Object.entries(PRESSURE_MODE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={roomStatusFilter}
                onChange={(e) => setRoomStatusFilter(e.target.value as 'all' | ReadinessStatus)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกสถานะความพร้อม</option>
                <option value="ready">พร้อมใช้งาน</option>
                <option value="abnormal">ผิดปกติ / แจ้งเตือน</option>
                <option value="maintenance">กำลังบำรุงรักษา</option>
                <option value="awaiting_data">รอข้อมูล</option>
              </select>
            </div>
          </div>

          {roomViewMode === 'table' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">รหัส / ชื่อห้อง</th>
                  <th className="py-3 px-4">อาคาร · ชั้น</th>
                  <th className="py-3 px-4">ประเภท · แรงดัน</th>
                  <th className="py-3 px-4 text-right">อุณหภูมิ (°C)</th>
                  <th className="py-3 px-4 text-right">ความชื้น (%RH)</th>
                  <th className="py-3 px-4 text-right">แรงดัน (Pa)</th>
                  <th className="py-3 px-4 text-right">ACH</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredRooms.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-slate-500 text-sm">
                      ไม่พบห้องควบคุมที่ตรงกับเงื่อนไขการกรอง
                    </td>
                  </tr>
                ) : (
                  filteredRooms.map((room) => {
                    const { buildingName, floorLabel } = extractBuildingAndFloor(room);
                    return (
                      <tr key={room.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-slate-900">{room.name}</p>
                          <p className="text-xs text-slate-500 font-mono mt-0.5">
                            {room.code}
                            {room.iotNodeId ? ` · ${room.iotNodeId}` : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <p className="text-slate-900">{buildingName}</p>
                          <p className="text-slate-500 mt-0.5">{floorLabel}</p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          <p>{ROOM_TYPE_LABELS[room.roomType]}</p>
                          <p className="text-slate-500 mt-0.5">
                            {PRESSURE_MODE_LABELS[room.pressureMode]}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-800">
                          {room.tempMin} – {room.tempMax}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-800">
                          {room.rhMin} – {room.rhMax}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-800">
                          {room.pressureMin > 0 ? `+${room.pressureMin}` : room.pressureMin}..
                          {room.pressureMax > 0 ? `+${room.pressureMax}` : room.pressureMax}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-800">
                          ≥ {room.targetAch}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditRoom(room)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>แก้ไข</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => openDeleteDialog({ type: 'room', item: room })}
                                aria-label="ลบห้อง"
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>ลบ</span>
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

          {roomViewMode === 'card' && (
            <div className="p-4">
              {filteredRooms.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  ไม่พบห้องควบคุมที่ตรงกับเงื่อนไขการกรอง
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {filteredRooms.map((room) => {
                    const { buildingName, floorLabel } = extractBuildingAndFloor(room);
                    return (
                      <div
                        key={room.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-mono text-xs font-semibold text-teal-800">
                                {room.code}
                              </p>
                              <p className="text-sm font-semibold text-slate-900 mt-0.5 truncate">
                                {room.name}
                              </p>
                            </div>
                            <span className="text-[11px] text-slate-500 shrink-0">
                              {ROOM_TYPE_LABELS[room.roomType]}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            {buildingName} · {floorLabel} · {PRESSURE_MODE_LABELS[room.pressureMode]}
                          </p>
                        </div>

                        <div className="grid grid-cols-4 gap-1.5 pt-2.5 border-t border-slate-100 text-center font-mono tabular-nums text-[11px]">
                          <div>
                            <p className="font-sans text-[10px] text-slate-400">°C</p>
                            <p className="text-slate-800 font-medium">{room.tempMin}–{room.tempMax}</p>
                          </div>
                          <div>
                            <p className="font-sans text-[10px] text-slate-400">%RH</p>
                            <p className="text-slate-800 font-medium">{room.rhMin}–{room.rhMax}</p>
                          </div>
                          <div>
                            <p className="font-sans text-[10px] text-slate-400">Pa</p>
                            <p className="text-slate-800 font-medium">
                              {room.pressureMin}..{room.pressureMax}
                            </p>
                          </div>
                          <div>
                            <p className="font-sans text-[10px] text-slate-400">ACH</p>
                            <p className="text-slate-800 font-medium">≥{room.targetAch}</p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                          <span className="font-mono text-[11px] text-slate-400 truncate">
                            {room.iotNodeId || 'Manual'}
                          </span>
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditRoom(room)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>แก้ไข</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => openDeleteDialog({ type: 'room', item: room })}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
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

          {roomViewMode === 'detail' && (
            <div className="divide-y divide-slate-200">
              {filteredRooms.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  ไม่พบห้องควบคุมที่ตรงกับเงื่อนไขการกรอง
                </p>
              ) : (
                filteredRooms.map((room) => {
                  const { buildingName, floorLabel } = extractBuildingAndFloor(room);
                  return (
                    <div key={room.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/60">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-teal-800">
                              {room.code}
                            </span>
                            <h4 className="text-sm font-semibold text-slate-900">{room.name}</h4>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {buildingName} · {floorLabel} · {ROOM_TYPE_LABELS[room.roomType]} ·{' '}
                            {PRESSURE_MODE_LABELS[room.pressureMode]}
                            {room.iotNodeId ? ` · IoT: ${room.iotNodeId}` : ''}
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditRoom(room)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>แก้ไข</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => openDeleteDialog({ type: 'room', item: room })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>ลบ</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50/70 border border-slate-200/80 rounded-lg p-3 text-xs font-mono tabular-nums">
                        <div>
                          <p className="font-sans text-slate-500">เกณฑ์อุณหภูมิ</p>
                          <p className="text-slate-900 font-semibold mt-0.5">
                            {room.tempMin} – {room.tempMax} °C
                          </p>
                        </div>
                        <div>
                          <p className="font-sans text-slate-500">เกณฑ์ความชื้น</p>
                          <p className="text-slate-900 font-semibold mt-0.5">
                            {room.rhMin} – {room.rhMax} %RH
                          </p>
                        </div>
                        <div>
                          <p className="font-sans text-slate-500">เกณฑ์แรงดันต่าง</p>
                          <p className="text-slate-900 font-semibold mt-0.5">
                            {room.pressureMin > 0 ? `+${room.pressureMin}` : room.pressureMin}..
                            {room.pressureMax > 0 ? `+${room.pressureMax}` : room.pressureMax} Pa
                          </p>
                        </div>
                        <div>
                          <p className="font-sans text-slate-500">อัตราหมุนเวียนลมเป้าหมาย</p>
                          <p className="text-slate-900 font-semibold mt-0.5">
                            ≥ {room.targetAch} ACH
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
      )}

      {/* Tab 3: HVAC Equipment Registry & Detailed Filtering */}
      {activeTab === 'equipment' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/50 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" />
                <span>ตัวกรองทะเบียนเครื่องปรับอากาศแบบละเอียด</span>
                <span className="text-slate-400 font-mono tabular-nums">
                  ({filteredEquipment.length} / {equipment.length} เครื่อง)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {hasEqFilters && (
                  <button
                    type="button"
                    onClick={resetEqFilters}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>ล้างตัวกรอง</span>
                  </button>
                )}
                <ViewModeSwitcher value={eqViewMode} onChange={setEqViewMode} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={eqSearch}
                  onChange={(e) => setEqSearch(e.target.value)}
                  placeholder="ค้นหาเลขครุภัณฑ์ / หอผู้ป่วย / ยี่ห้อ..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <select
                value={eqServiceGroupFilter}
                onChange={(e) => setEqServiceGroupFilter(e.target.value as 'all' | AcServiceGroup)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกหมวดแอร์ (1 + 2)</option>
                <option value="specialized">หมวด 1: แอร์เฉพาะทาง (OR/แรงดัน)</option>
                <option value="general">หมวด 2: แอร์ทั่วไป (หอผู้ป่วย/สำนักงาน)</option>
              </select>
              <select
                value={eqBldFilter}
                onChange={(e) => {
                  setEqBldFilter(e.target.value);
                  setEqFloorFilter('all');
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
                value={eqFloorFilter}
                onChange={(e) => setEqFloorFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกชั้น</option>
                {eqFloorOptions.map((fl) => (
                  <option key={fl} value={fl}>
                    {fl}
                  </option>
                ))}
              </select>
              <select
                value={eqRoomFilter}
                onChange={(e) => setEqRoomFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกห้องควบคุม</option>
                {rooms
                  .filter((r) => roomMatchesLocation(r, eqBldFilter, eqFloorFilter))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name}
                    </option>
                  ))}
              </select>
              <select
                value={eqBrandFilter}
                onChange={(e) => setEqBrandFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกยี่ห้อแอร์/เครื่อง</option>
                {brandFilterOptions.map((br) => (
                  <option key={br} value={br}>
                    {br}
                  </option>
                ))}
              </select>
              <select
                value={eqVendorFilter}
                onChange={(e) => setEqVendorFilter(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกบริษัทผู้ดูแล</option>
                <option value="__inhouse__">ทีมช่างโรงพยาบาล (ไม่ระบุบริษัท)</option>
                {vendors.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} — {v.name}
                  </option>
                ))}
              </select>
              <select
                value={eqCategoryFilter}
                onChange={(e) => setEqCategoryFilter(e.target.value as 'all' | EquipmentCategory)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกประเภทเครื่อง</option>
                {Object.entries(EQUIPMENT_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={eqPmCycleFilter}
                onChange={(e) => setEqPmCycleFilter(e.target.value as 'all' | PmFrequency)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกรอบ PM</option>
                {Object.entries(PM_FREQUENCY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={eqStatusFilter}
                onChange={(e) => setEqStatusFilter(e.target.value as 'all' | EquipmentStatus)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกสถานะเครื่อง</option>
                {Object.entries(EQUIPMENT_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {eqViewMode === 'table' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4">รหัสเครื่อง / เลขครุภัณฑ์ / ชื่อเครื่อง</th>
                  <th className="py-3 px-4">ยี่ห้อ / รุ่น / S/N</th>
                  <th className="py-3 px-4">อาคาร · ชั้น · ห้อง</th>
                  <th className="py-3 px-4">บริษัทผู้ดูแล</th>
                  <th className="py-3 px-4 text-right">ค่าล้าง/รอบ</th>
                  <th className="py-3 px-4">รอบ PM · สถานะ</th>
                  <th className="py-3 px-4 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredEquipment.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 text-sm">
                      ไม่พบรายการเครื่องปรับอากาศที่ตรงกับเงื่อนไขการกรอง
                    </td>
                  </tr>
                ) : (
                  filteredEquipment.map((eq) => {
                    const loc = resolveEquipmentLocation(eq, roomMap);
                    const eqGroup = getEquipmentServiceGroup(eq);
                    return (
                      <tr key={eq.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono">
                            <button
                              type="button"
                              onClick={() => setHistoryEq(eq)}
                              title="คลิกดูประวัติย้อนหลังของเครื่องนี้"
                              className="font-semibold text-teal-800 hover:underline cursor-pointer"
                            >
                              {eq.assetCode}
                            </button>
                            <span
                              className={`font-sans text-[11px] font-medium ${
                                eqGroup === 'general' ? 'text-blue-700' : 'text-teal-700'
                              }`}
                            >
                              · {AC_SERVICE_GROUP_SHORT_LABELS[eqGroup]}
                            </span>
                            {eq.durableGoodsNo && (
                              <span className="text-slate-500">
                                · ครุภัณฑ์ {eq.durableGoodsNo}
                              </span>
                            )}
                          </div>
                          <p className="font-medium text-slate-900 mt-0.5">{eq.name}</p>
                          <p className="text-xs text-slate-400">
                            {EQUIPMENT_CATEGORY_LABELS[eq.category]}
                            {eq.btuCapacity && eq.btuCapacity > 0
                              ? ` · ${eq.btuCapacity.toLocaleString()} BTU`
                              : ''}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          <p className="text-slate-900 font-medium">
                            {eq.brand} · {eq.model}
                          </p>
                          <p className="font-mono text-slate-400 mt-0.5">
                            S/N: {eq.serialNumber || '-'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600">
                          <p className="text-slate-900 font-medium">
                            {loc.buildingName} · {loc.floorLabel}
                          </p>
                          <p className="text-slate-500 mt-0.5">
                            {eq.roomName || eq.departmentName || 'พื้นที่ทั่วไปในอาคาร'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-700 max-w-[200px]">
                          <p className="truncate font-medium text-slate-800">
                            {eq.vendorName || 'ทีมช่างโรงพยาบาล'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-slate-900 whitespace-nowrap">
                          {eq.cleaningCostPerCycle && eq.cleaningCostPerCycle > 0
                            ? formatCurrencyTHB(eq.cleaningCostPerCycle)
                            : '-'}
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          <p className="text-slate-700">{PM_FREQUENCY_LABELS[eq.pmCycle]}</p>
                          <p
                            className={`mt-0.5 ${
                              eq.status === 'operational'
                                ? 'text-emerald-700 font-medium'
                                : eq.status === 'fault'
                                  ? 'text-red-700 font-semibold'
                                  : eq.status === 'warning'
                                    ? 'text-amber-700 font-medium'
                                    : 'text-blue-700 font-medium'
                            }`}
                          >
                            {EQUIPMENT_STATUS_LABELS[eq.status]}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setHistoryEq(eq)}
                              title={`ดูประวัติย้อนหลังของเครื่อง ${eq.assetCode}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 whitespace-nowrap cursor-pointer"
                            >
                              <History className="w-3 h-3" />
                              <span>ประวัติ</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditEquipment(eq)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>แก้ไข</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => openDeleteDialog({ type: 'equipment', item: eq })}
                                aria-label={`ลบเครื่องปรับอากาศ ${eq.assetCode}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 whitespace-nowrap cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>ลบ</span>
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

          {eqViewMode === 'card' && (
            <div className="p-4">
              {filteredEquipment.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  ไม่พบรายการเครื่องปรับอากาศที่ตรงกับเงื่อนไขการกรอง
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {filteredEquipment.map((eq) => {
                    const loc = resolveEquipmentLocation(eq, roomMap);
                    const eqGroup = getEquipmentServiceGroup(eq);
                    return (
                      <div
                        key={eq.id}
                        className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => setHistoryEq(eq)}
                              className="font-mono font-bold text-teal-800 hover:underline cursor-pointer text-left"
                            >
                              {eq.assetCode}
                            </button>
                            <span
                              className={`font-medium shrink-0 ${
                                eq.status === 'operational'
                                  ? 'text-emerald-700'
                                  : eq.status === 'fault'
                                    ? 'text-red-700'
                                    : eq.status === 'warning'
                                      ? 'text-amber-700'
                                      : 'text-blue-700'
                              }`}
                            >
                              {EQUIPMENT_STATUS_LABELS[eq.status]}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 mt-1 line-clamp-1">
                            {eq.name}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            <span className={eqGroup === 'general' ? 'text-blue-700 font-medium' : 'text-teal-700 font-medium'}>
                              {AC_SERVICE_GROUP_SHORT_LABELS[eqGroup]}
                            </span>{' '}
                            · {loc.buildingName} · {loc.floorLabel}
                          </p>
                          <p className="text-xs text-slate-500 truncate mt-0.5">
                            {eq.roomName || eq.departmentName || 'พื้นที่ทั่วไปในอาคาร'}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-100 text-xs">
                          <div className="min-w-0">
                            <p className="text-[11px] text-slate-400">ยี่ห้อ · รุ่น</p>
                            <p className="text-slate-800 font-medium truncate">
                              {eq.brand} {eq.model ? `· ${eq.model}` : ''}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11px] text-slate-400">ค่าล้าง/รอบ</p>
                            <p className="font-mono tabular-nums font-semibold text-slate-900">
                              {eq.cleaningCostPerCycle && eq.cleaningCostPerCycle > 0
                                ? formatCurrencyTHB(eq.cleaningCostPerCycle)
                                : '-'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
                          <span className="text-slate-500 truncate">
                            {eq.vendorName || 'ทีมช่างโรงพยาบาล'}
                          </span>
                          <div className="inline-flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setHistoryEq(eq)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 whitespace-nowrap cursor-pointer"
                            >
                              <History className="w-3 h-3" />
                              <span>ประวัติ</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditEquipment(eq)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>แก้ไข</span>
                            </button>
                            {isAdmin && (
                              <button
                                type="button"
                                onClick={() => openDeleteDialog({ type: 'equipment', item: eq })}
                                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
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

          {eqViewMode === 'detail' && (
            <div className="divide-y divide-slate-200">
              {filteredEquipment.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">
                  ไม่พบรายการเครื่องปรับอากาศที่ตรงกับเงื่อนไขการกรอง
                </p>
              ) : (
                filteredEquipment.map((eq) => {
                  const loc = resolveEquipmentLocation(eq, roomMap);
                  const eqGroup = getEquipmentServiceGroup(eq);
                  return (
                    <div key={eq.id} className="p-4 sm:p-5 space-y-3 hover:bg-slate-50/60">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setHistoryEq(eq)}
                              className="font-mono text-xs font-bold text-teal-800 hover:underline cursor-pointer"
                            >
                              {eq.assetCode}
                            </button>
                            <span
                              className={`text-xs font-medium ${
                                eqGroup === 'general' ? 'text-blue-700' : 'text-teal-700'
                              }`}
                            >
                              {AC_SERVICE_GROUP_SHORT_LABELS[eqGroup]}
                            </span>
                            <h4 className="text-sm font-semibold text-slate-900">{eq.name}</h4>
                            <span
                              className={`text-xs font-medium ${
                                eq.status === 'operational'
                                  ? 'text-emerald-700'
                                  : eq.status === 'fault'
                                    ? 'text-red-700'
                                    : eq.status === 'warning'
                                      ? 'text-amber-700'
                                      : 'text-blue-700'
                              }`}
                            >
                              ({EQUIPMENT_STATUS_LABELS[eq.status]})
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            {loc.buildingName} · {loc.floorLabel} ·{' '}
                            {eq.roomName || eq.departmentName || 'พื้นที่ทั่วไปในอาคาร'}
                            {eq.location ? ` · ${eq.location}` : ''}
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-1.5 flex-wrap shrink-0">
                          <button
                            type="button"
                            onClick={() => setHistoryEq(eq)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 whitespace-nowrap cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>ดูประวัติย้อนหลัง</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditEquipment(eq)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>แก้ไข</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => openDeleteDialog({ type: 'equipment', item: eq })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 whitespace-nowrap cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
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
                          <p className="text-slate-500">ประเภทเครื่อง</p>
                          <p className="text-slate-900 font-medium mt-0.5">
                            {EQUIPMENT_CATEGORY_LABELS[eq.category]}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">ยี่ห้อ · รุ่น · S/N</p>
                          <p className="text-slate-900 font-medium mt-0.5">
                            {eq.brand} · {eq.model}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400">
                            S/N: {eq.serialNumber || '-'}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">ขนาด BTU / ติดตั้ง</p>
                          <p className="font-mono tabular-nums text-slate-900 mt-0.5">
                            {eq.btuCapacity && eq.btuCapacity > 0
                              ? `${eq.btuCapacity.toLocaleString()} BTU`
                              : '-'}
                          </p>
                          <p className="font-mono text-[11px] text-slate-400">
                            {eq.installDate ? formatThaiDate(eq.installDate) : '-'}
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
                          <p className="font-mono tabular-nums font-semibold text-teal-800 mt-0.5">
                            {eq.cleaningCostPerCycle && eq.cleaningCostPerCycle > 0
                              ? formatCurrencyTHB(eq.cleaningCostPerCycle)
                              : '-'}{' '}
                            · {PM_FREQUENCY_LABELS[eq.pmCycle]}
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
                })
              )}
            </div>
          )}
        </section>
      )}

      {/* Tab 4: Maintenance Vendors / Companies Registry */}
      {activeTab === 'vendors' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {vendors.length === 0 ? (
            <div className="p-10 text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
                <Briefcase className="w-5 h-5" />
              </div>
              <div className="max-w-md mx-auto">
                <h3 className="text-base font-semibold text-slate-900">
                  ยังไม่มีข้อมูลทะเบียนบริษัทผู้ดูแลระบบปรับอากาศ
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  เพิ่มรายชื่อบริษัทผู้รับเหมาบำรุงรักษา/ล้างแอร์ เพื่อเชื่อมโยงกับเครื่องปรับอากาศและสรุปค่าล้างบำรุงรักษาแยกรายบริษัท
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={seeding}
                  onClick={onSeedVendors}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>{seeding ? 'กำลังนำเข้า...' : 'นำเข้าบริษัทผู้ดูแลตัวอย่าง'}</span>
                </button>
                <button
                  type="button"
                  onClick={openNewVendor}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่มบริษัทด้วยตนเอง</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={vendorSearch}
                      onChange={(e) => setVendorSearch(e.target.value)}
                      placeholder="ค้นหารหัส / ชื่อบริษัท / เลขที่สัญญา / ผู้ติดต่อ..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <select
                    value={vendorStatusFilter}
                    onChange={(e) =>
                      setVendorStatusFilter(e.target.value as 'all' | VendorStatus)
                    }
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="all">ทุกสถานะสัญญา</option>
                    {Object.entries(VENDOR_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  แสดง {filteredVendors.length} จาก {vendors.length} บริษัท
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                      <th className="py-3 px-4">รหัส / ชื่อบริษัทผู้ดูแล</th>
                      <th className="py-3 px-4">เลขที่สัญญา / ขอบเขตงาน</th>
                      <th className="py-3 px-4">ผู้ประสานงาน / โทรศัพท์</th>
                      <th className="py-3 px-4">อายุสัญญา</th>
                      <th className="py-3 px-4 text-right">เครื่องที่ดูแล</th>
                      <th className="py-3 px-4 text-right">ยอดค่าล้าง/ซ่อมสะสม</th>
                      <th className="py-3 px-4">สถานะ</th>
                      <th className="py-3 px-4 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredVendors.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-500 text-sm">
                          ไม่พบบริษัทผู้ดูแลตามเงื่อนไขที่เลือก
                        </td>
                      </tr>
                    ) : (
                      filteredVendors.map((vnd) => {
                        const eqCount = equipment.filter((e) => e.vendorId === vnd.id).length;
                        const pmTotal = pmPlans
                          .filter((p) => p.vendorId === vnd.id)
                          .reduce((sum, p) => sum + (p.serviceCost || 0), 0);
                        const cmTotal = cmTickets
                          .filter((t) => t.vendorId === vnd.id)
                          .reduce((sum, t) => sum + (t.repairCost || 0), 0);
                        const totalCost = pmTotal + cmTotal;

                        return (
                          <tr key={vnd.id} className="hover:bg-slate-50">
                            <td className="py-3.5 px-4">
                              <p className="font-mono text-xs font-semibold text-teal-800">
                                {vnd.code}
                              </p>
                              <p className="font-medium text-slate-900 mt-0.5">{vnd.name}</p>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                              <p className="font-mono text-slate-800">{vnd.contractNo || '-'}</p>
                              <p className="text-slate-500 mt-0.5 line-clamp-2">
                                {vnd.serviceScope || '-'}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                              <p className="text-slate-900">{vnd.contactPerson || '-'}</p>
                              <p className="font-mono text-slate-500 mt-0.5">
                                {vnd.phone ? maskPhone(vnd.phone) : '-'}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                              {vnd.contractStart ? formatThaiDate(vnd.contractStart) : '-'} –{' '}
                              {vnd.contractEnd ? formatThaiDate(vnd.contractEnd) : '-'}
                            </td>
                            <td className="py-3.5 px-4 text-right text-xs font-mono tabular-nums">
                              <button
                                type="button"
                                onClick={() => {
                                  setEqVendorFilter(vnd.id);
                                  setActiveTab('equipment');
                                }}
                                className="text-teal-700 font-semibold hover:underline cursor-pointer"
                              >
                                {eqCount} เครื่อง
                              </button>
                            </td>
                            <td className="py-3.5 px-4 text-right text-xs font-mono tabular-nums text-slate-900 whitespace-nowrap">
                              {formatCurrencyTHB(totalCost)}
                            </td>
                            <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                              <span
                                className={
                                  vnd.status === 'active'
                                    ? 'text-emerald-700 font-medium'
                                    : vnd.status === 'expired'
                                      ? 'text-red-700 font-medium'
                                      : 'text-amber-700 font-medium'
                                }
                              >
                                {VENDOR_STATUS_LABELS[vnd.status]}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEditVendor(vnd)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>แก้ไข</span>
                                </button>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => openDeleteDialog({ type: 'vendor', item: vnd })}
                                    aria-label="ลบบริษัท"
                                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>ลบ</span>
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
            </>
          )}
        </section>
      )}

      {/* Building & Floors Add/Edit Modal */}
      {bldModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {editingBld ? 'แก้ไขทะเบียนอาคารและชั้น' : 'เพิ่มทะเบียนอาคารและชั้นใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setBldModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleBuildingSubmit} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                {errorMsg && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                    {errorMsg}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รหัสอาคาร (ภาษาอังกฤษ/ตัวเลข)
                  </label>
                  <input
                    required
                    maxLength={32}
                    value={bldForm.code}
                    onChange={(e) => setBldForm({ ...bldForm, code: e.target.value })}
                    placeholder="เช่น BLD-100Y หรือ BLD-OPD"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    โซน / กลุ่มงานหลัก
                  </label>
                  <input
                    maxLength={100}
                    value={bldForm.zone}
                    onChange={(e) => setBldForm({ ...bldForm, zone: e.target.value })}
                    placeholder="เช่น โซนห้องผ่าตัดและวิกฤต"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชื่ออาคาร
                  </label>
                  <input
                    required
                    maxLength={120}
                    value={bldForm.name}
                    onChange={(e) => setBldForm({ ...bldForm, name: e.target.value })}
                    placeholder="เช่น อาคาร 100 ปี การสาธารณสุขไทย"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    จำนวนชั้นมาตรฐาน (สร้าง ชั้น 1..N อัตโนมัติ)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={bldForm.totalFloors}
                    onChange={(e) => handleTotalFloorsChange(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    เพิ่มชั้นพิเศษ (เช่น ชั้นใต้ดิน B1, ชั้นลอย M, ดาดฟ้า)
                  </label>
                  <div className="flex gap-2">
                    <input
                      maxLength={40}
                      value={customFloorInput}
                      onChange={(e) => setCustomFloorInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomFloor();
                        }
                      }}
                      placeholder="พิมพ์ชื่อชั้นแล้วกดเพิ่ม"
                      className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomFloor}
                      className="px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap cursor-pointer"
                    >
                      เพิ่มชั้น
                    </button>
                  </div>
                </div>
              </div>

              {/* Editable Floors List */}
              <div className="pt-4 border-t border-slate-200">
                <p className="text-xs font-medium text-slate-700 mb-2">
                  รายชื่อชั้นทั้งหมดในอาคาร ({bldForm.floors.length} ชั้น) — คลิกปุ่ม × เพื่อนำออก
                </p>
                <div className="flex flex-wrap gap-2">
                  {bldForm.floors.map((fl) => (
                    <span
                      key={fl}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs bg-slate-100 text-slate-800 rounded-md"
                    >
                      <span>{fl}</span>
                      {bldForm.floors.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveFloor(fl)}
                          aria-label={`ลบ ${fl}`}
                          className="text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุอาคาร</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={bldForm.notes}
                  onChange={(e) => setBldForm({ ...bldForm, notes: e.target.value })}
                  placeholder="ระบุห้องเครื่อง AHU หรือข้อมูลระบบปรับอากาศสำคัญของอาคาร..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setBldModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกทะเบียนอาคาร'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Room Add/Edit Modal (Integrated with Building + Floor Registry) */}
      {roomModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {editingRoom ? 'แก้ไขข้อมูลและเกณฑ์มาตรฐานห้อง' : 'เพิ่มห้องควบคุมใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setRoomModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRoomSubmit} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                {errorMsg && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                    {errorMsg}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รหัสห้อง (ภาษาอังกฤษ/ตัวเลข)
                  </label>
                  <input
                    required
                    maxLength={32}
                    value={roomForm.code}
                    onChange={(e) => setRoomForm({ ...roomForm, code: e.target.value })}
                    placeholder="เช่น OR-04 หรือ AIIR-03"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ประเภทห้อง (โหลดค่ามาตรฐานแนะนำ)
                  </label>
                  <select
                    value={roomForm.roomType}
                    onChange={(e) => applyRoomPreset(e.target.value as RoomType)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    {Object.entries(ROOM_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชื่อห้องควบคุม
                  </label>
                  <input
                    required
                    maxLength={120}
                    value={roomForm.name}
                    onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                    placeholder="เช่น ห้องผ่าตัด 4 (OR 4 - ศัลยกรรมประสาท)"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  />
                </div>

                {/* Building Selection from Registry */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    อาคาร (จากทะเบียนอาคาร)
                  </label>
                  {buildings.length > 0 ? (
                    <select
                      value={selectedModalBuilding?.id || '__custom__'}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__custom__') {
                          setRoomForm({ ...roomForm, buildingId: '' });
                        } else {
                          const found = buildings.find((b) => b.id === val);
                          if (found) {
                            setRoomForm({
                              ...roomForm,
                              buildingId: found.id,
                              building: found.name,
                              floor: found.floors.includes(roomForm.floor)
                                ? roomForm.floor
                                : found.floors[0] || '',
                            });
                          }
                        }
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    >
                      {buildings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                      <option value="__custom__">ระบุชื่ออาคารเอง...</option>
                    </select>
                  ) : (
                    <input
                      required
                      maxLength={100}
                      value={roomForm.building}
                      onChange={(e) => setRoomForm({ ...roomForm, building: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  )}
                  {buildings.length > 0 && !selectedModalBuilding && (
                    <input
                      required
                      maxLength={100}
                      value={roomForm.building}
                      onChange={(e) => setRoomForm({ ...roomForm, building: e.target.value })}
                      placeholder="ระบุชื่ออาคาร..."
                      className="w-full mt-2 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                    />
                  )}
                </div>

                {/* Floor Selection */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ชั้น (Floor)</label>
                  {selectedModalBuilding && selectedModalBuilding.floors.length > 0 ? (
                    <select
                      value={roomForm.floor}
                      onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    >
                      {selectedModalBuilding.floors.map((fl) => (
                        <option key={fl} value={fl}>
                          {fl}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      maxLength={40}
                      value={roomForm.floor}
                      onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                      placeholder="เช่น ชั้น 4 หรือ ดาดฟ้า"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    โหมดควบคุมแรงดัน
                  </label>
                  <select
                    value={roomForm.pressureMode}
                    onChange={(e) =>
                      setRoomForm({ ...roomForm, pressureMode: e.target.value as PressureMode })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    {Object.entries(PRESSURE_MODE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รหัส Node IoT / Modbus
                  </label>
                  <input
                    maxLength={64}
                    value={roomForm.iotNodeId}
                    onChange={(e) => setRoomForm({ ...roomForm, iotNodeId: e.target.value })}
                    placeholder="MODBUS-RS485-OR04"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-900 mb-3">
                  เกณฑ์มาตรฐานและการแจ้งเตือนเฉพาะห้องนี้
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">อุณหภูมิต่ำสุด (°C)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={roomForm.tempMin}
                      onChange={(e) =>
                        setRoomForm({ ...roomForm, tempMin: Number(e.target.value) })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">อุณหภูมิสูงสุด (°C)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={roomForm.tempMax}
                      onChange={(e) =>
                        setRoomForm({ ...roomForm, tempMax: Number(e.target.value) })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">ความชื้นต่ำสุด (%)</label>
                    <input
                      type="number"
                      value={roomForm.rhMin}
                      onChange={(e) => setRoomForm({ ...roomForm, rhMin: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">ความชื้นสูงสุด (%)</label>
                    <input
                      type="number"
                      value={roomForm.rhMax}
                      onChange={(e) => setRoomForm({ ...roomForm, rhMax: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">แรงดันต่ำสุด (Pa)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={roomForm.pressureMin}
                      onChange={(e) =>
                        setRoomForm({ ...roomForm, pressureMin: Number(e.target.value) })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">แรงดันสูงสุด (Pa)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={roomForm.pressureMax}
                      onChange={(e) =>
                        setRoomForm({ ...roomForm, pressureMax: Number(e.target.value) })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-slate-600 mb-1">
                      อัตราถ่ายเทอากาศขั้นต่ำ (ACH)
                    </label>
                    <input
                      type="number"
                      value={roomForm.targetAch}
                      onChange={(e) =>
                        setRoomForm({ ...roomForm, targetAch: Number(e.target.value) })
                      }
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setRoomModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูลห้อง'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Equipment Add/Edit Modal */}
      {eqModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {editingEq ? 'แก้ไขทะเบียนเครื่องปรับอากาศ' : 'เพิ่มทะเบียนเครื่องปรับอากาศ / อุปกรณ์'}
              </h3>
              <button
                type="button"
                onClick={() => setEqModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleEqSubmit} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
                {errorMsg && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                    {errorMsg}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    หมวดเครื่องปรับอากาศ
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEqForm({
                          ...eqForm,
                          serviceGroup: 'specialized',
                          areaType: '',
                          category: SPECIALIZED_EQUIPMENT_CATEGORIES.includes(eqForm.category)
                            ? eqForm.category
                            : 'AHU',
                        })
                      }
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                        (eqForm.serviceGroup || 'specialized') === 'specialized'
                          ? 'bg-teal-50 border-teal-600 text-teal-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      หมวด 1 · แอร์เฉพาะทาง (OR / ห้องควบคุมแรงดัน / Cleanroom)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEqForm({
                          ...eqForm,
                          serviceGroup: 'general',
                          roomId: '',
                          areaType: eqForm.areaType || 'WARD',
                          category: GENERAL_EQUIPMENT_CATEGORIES.includes(eqForm.category)
                            ? eqForm.category
                            : 'SPLIT_WALL',
                        })
                      }
                      className={`px-3 py-2 text-xs font-medium rounded-lg border text-left transition-colors cursor-pointer ${
                        eqForm.serviceGroup === 'general'
                          ? 'bg-teal-50 border-teal-600 text-teal-900'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      หมวด 2 · แอร์ทั่วไป (หอผู้ป่วย / สำนักงาน / OPD / ห้องประชุม)
                    </button>
                  </div>
                </div>
                {eqForm.serviceGroup === 'general' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        กลุ่มพื้นที่ใช้งาน
                      </label>
                      <select
                        value={eqForm.areaType || 'WARD'}
                        onChange={(e) =>
                          setEqForm({ ...eqForm, areaType: e.target.value as GeneralAreaType })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        {Object.entries(GENERAL_AREA_TYPE_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        หอผู้ป่วย / สำนักงาน / ชื่อห้อง
                      </label>
                      <input
                        maxLength={120}
                        value={eqForm.departmentName || ''}
                        onChange={(e) =>
                          setEqForm({ ...eqForm, departmentName: e.target.value })
                        }
                        placeholder="เช่น หอผู้ป่วยอายุรกรรมชาย 1"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        ขนาดทำความเย็น (BTU/hr)
                      </label>
                      <select
                        value={String(eqForm.btuCapacity || 0)}
                        onChange={(e) =>
                          setEqForm({ ...eqForm, btuCapacity: Number(e.target.value) || 0 })
                        }
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="0">ไม่ระบุขนาด BTU</option>
                        {BTU_PRESET_OPTIONS.map((btu) => (
                          <option key={btu} value={String(btu)}>
                            {btu.toLocaleString()} BTU/hr
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    อาคาร (เชื่อมโยงจากทะเบียนอาคาร)
                  </label>
                  <select
                    required
                    value={eqForm.buildingName}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      const foundBld = buildings.find((b) => b.name === nextName);
                      const nextFloors =
                        foundBld && foundBld.floors.length > 0
                          ? foundBld.floors
                          : getFloorsForBuildingSelection(locationOptions, nextName);
                      const nextFloor = nextFloors[0] || '';
                      const firstMatchingRoom = rooms.find((r) => {
                        const rLoc = extractBuildingAndFloor(r);
                        const bMatch = (foundBld && r.buildingId === foundBld.id) || rLoc.buildingName === nextName;
                        if (!bMatch) return false;
                        if (nextFloor && rLoc.floorLabel !== 'ไม่ระบุชั้น' && rLoc.floorLabel !== nextFloor) {
                          return false;
                        }
                        return true;
                      });
                      setEqForm({
                        ...eqForm,
                        buildingId: foundBld?.id || '',
                        buildingName: nextName,
                        floor: nextFloor,
                        roomId: firstMatchingRoom?.id || '',
                        location: [nextName, nextFloor].filter(Boolean).join(' '),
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
                    {locationOptions
                      .filter((opt) => !buildings.some((b) => b.name === opt.name))
                      .map((opt) => (
                        <option key={opt.name} value={opt.name}>
                          {opt.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชั้น (ตามโครงสร้างอาคารที่เลือก)
                  </label>
                  {eqModalFloorOptions.length > 0 ? (
                    <select
                      value={eqForm.floor}
                      onChange={(e) => {
                        const nextFloor = e.target.value;
                        const currentRoom = roomMap.get(eqForm.roomId);
                        const currentStillMatches =
                          currentRoom &&
                          extractBuildingAndFloor(currentRoom).buildingName === eqForm.buildingName &&
                          (!nextFloor || extractBuildingAndFloor(currentRoom).floorLabel === nextFloor);
                        const fallbackMatch = currentStillMatches
                          ? currentRoom
                          : rooms.find((r) => {
                              const rLoc = extractBuildingAndFloor(r);
                              const bMatch =
                                (eqForm.buildingId && r.buildingId === eqForm.buildingId) ||
                                rLoc.buildingName === eqForm.buildingName;
                              if (!bMatch) return false;
                              if (nextFloor && rLoc.floorLabel !== 'ไม่ระบุชั้น' && rLoc.floorLabel !== nextFloor) {
                                return false;
                              }
                              return true;
                            });
                        setEqForm({
                          ...eqForm,
                          floor: nextFloor,
                          roomId: fallbackMatch?.id || '',
                          location: [eqForm.buildingName, nextFloor].filter(Boolean).join(' '),
                        });
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">ทุกชั้น / ไม่ระบุชั้น</option>
                      {eqModalFloorOptions.map((fl) => (
                        <option key={fl} value={fl}>
                          {fl}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      maxLength={40}
                      value={eqForm.floor}
                      onChange={(e) => {
                        const nextFloor = e.target.value;
                        setEqForm({
                          ...eqForm,
                          floor: nextFloor,
                          location: [eqForm.buildingName, nextFloor].filter(Boolean).join(' '),
                        });
                      }}
                      placeholder="เช่น ชั้น 1"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  )}
                </div>
                <div className="sm:col-span-2 lg:col-span-1">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ห้องควบคุมที่รองรับ (ตามอาคาร/ชั้น)
                  </label>
                  <select
                    value={eqForm.roomId}
                    onChange={(e) => {
                      const nextRoomId = e.target.value;
                      const pickedRoom = roomMap.get(nextRoomId);
                      if (pickedRoom) {
                        const rLoc = extractBuildingAndFloor(pickedRoom);
                        const matchedBld =
                          buildings.find((b) => b.id === pickedRoom.buildingId) ||
                          buildings.find((b) => b.name === rLoc.buildingName);
                        const nextFloor =
                          rLoc.floorLabel !== 'ไม่ระบุชั้น' ? rLoc.floorLabel : eqForm.floor;
                        setEqForm({
                          ...eqForm,
                          roomId: nextRoomId,
                          buildingId: matchedBld?.id || eqForm.buildingId,
                          buildingName: matchedBld?.name || rLoc.buildingName,
                          floor: nextFloor,
                          location: [matchedBld?.name || rLoc.buildingName, nextFloor]
                            .filter(Boolean)
                            .join(' '),
                        });
                      } else {
                        setEqForm({ ...eqForm, roomId: '' });
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">ไม่ระบุห้องควบคุม (เครื่องปรับอากาศพื้นที่ทั่วไปในอาคาร/ชั้นนี้)</option>
                    {eqModalFilteredRooms.map((r) => {
                      const loc = extractBuildingAndFloor(r);
                      return (
                        <option key={r.id} value={r.id}>
                          {r.code} — {r.name} ({loc.buildingName} · {loc.floorLabel})
                        </option>
                      );
                    })}
                  </select>
                  {eqForm.buildingName && eqModalFilteredRooms.length === 0 && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      ยังไม่มีห้องควบคุมใน {eqForm.buildingName}
                      {eqForm.floor ? ` ${eqForm.floor}` : ''} — สามารถบันทึกเครื่องปรับอากาศผูกกับอาคารและชั้นนี้ได้ทันที
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    หมายเลขเครื่อง (Asset Code)
                  </label>
                  <input
                    required
                    maxLength={40}
                    value={eqForm.assetCode}
                    onChange={(e) => setEqForm({ ...eqForm, assetCode: e.target.value })}
                    placeholder="เช่น SRH-AHU-OR04"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    เลขครุภัณฑ์ (Durable Goods No.)
                  </label>
                  <input
                    maxLength={64}
                    value={eqForm.durableGoodsNo}
                    onChange={(e) => setEqForm({ ...eqForm, durableGoodsNo: e.target.value })}
                    placeholder="เช่น 4120-001-0001/69"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชื่อเครื่อง / อุปกรณ์
                  </label>
                  <input
                    required
                    maxLength={120}
                    value={eqForm.name}
                    onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })}
                    placeholder="เช่น เครื่องส่งลมเย็นห้องผ่าตัด AHU-04"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">ประเภท</label>
                  <select
                    value={eqForm.category}
                    onChange={(e) =>
                      setEqForm({ ...eqForm, category: e.target.value as EquipmentCategory })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {Object.entries(EQUIPMENT_CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รอบการบำรุงรักษา PM
                  </label>
                  <select
                    value={eqForm.pmCycle}
                    onChange={(e) =>
                      setEqForm({ ...eqForm, pmCycle: e.target.value as PmFrequency })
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ยี่ห้อแอร์ / เครื่องปรับอากาศ
                  </label>
                  <select
                    value={brandSelectMode}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBrandSelectMode(val);
                      if (val !== '__OTHER__') {
                        setEqForm({ ...eqForm, brand: val });
                      } else {
                        setEqForm({ ...eqForm, brand: '' });
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {HVAC_BRAND_OPTIONS.map((brand) => (
                      <option key={brand} value={brand}>
                        {brand}
                      </option>
                    ))}
                    <option value="__OTHER__">ยี่ห้ออื่น ๆ (ระบุเอง)</option>
                  </select>
                  {brandSelectMode === '__OTHER__' && (
                    <input
                      required
                      maxLength={80}
                      value={eqForm.brand}
                      onChange={(e) => setEqForm({ ...eqForm, brand: e.target.value })}
                      placeholder="ระบุชื่อยี่ห้อ..."
                      className="w-full mt-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">รุ่น (Model)</label>
                  <input
                    required
                    maxLength={80}
                    value={eqForm.model}
                    onChange={(e) => setEqForm({ ...eqForm, model: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    บริษัทผู้ดูแล / ผู้รับเหมาบำรุงรักษา
                  </label>
                  <select
                    value={eqForm.vendorId}
                    onChange={(e) => {
                      const vId = e.target.value;
                      const found = vendors.find((v) => v.id === vId);
                      setEqForm({
                        ...eqForm,
                        vendorId: vId,
                        vendorName: found ? found.name : '',
                      });
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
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
                    ค่าล้างบำรุงรักษามาตรฐาน/รอบ (บาท)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="50"
                    value={eqForm.cleaningCostPerCycle}
                    onChange={(e) =>
                      setEqForm({ ...eqForm, cleaningCostPerCycle: Number(e.target.value) || 0 })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Serial Number
                  </label>
                  <input
                    maxLength={80}
                    value={eqForm.serialNumber}
                    onChange={(e) => setEqForm({ ...eqForm, serialNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    สถานะเครื่อง
                  </label>
                  <select
                    value={eqForm.status}
                    onChange={(e) =>
                      setEqForm({ ...eqForm, status: e.target.value as EquipmentStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  >
                    {Object.entries(EQUIPMENT_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    สถานที่ติดตั้ง
                  </label>
                  <input
                    required
                    maxLength={120}
                    value={eqForm.location}
                    onChange={(e) => setEqForm({ ...eqForm, location: e.target.value })}
                    placeholder="เช่น ห้องเครื่อง AHU ชั้น 4"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    วันที่ติดตั้ง
                  </label>
                  <input
                    type="date"
                    value={eqForm.installDate}
                    onChange={(e) => setEqForm({ ...eqForm, installDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุ</label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={eqForm.notes}
                    onChange={(e) => setEqForm({ ...eqForm, notes: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2.5 shrink-0">
                <div>
                  {editingEq && isAdmin && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        const target = editingEq;
                        setEqModalOpen(false);
                        openDeleteDialog({ type: 'equipment', item: target });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบเครื่องปรับอากาศ</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEqModalOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? 'กำลังบันทึก...' : 'บันทึกทะเบียนเครื่อง'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vendor Add/Edit Modal */}
      {vendorModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">
                {editingVendor ? 'แก้ไขข้อมูลบริษัทผู้ดูแล' : 'เพิ่มทะเบียนบริษัทผู้ดูแลใหม่'}
              </h3>
              <button
                type="button"
                onClick={() => setVendorModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleVendorSubmit} className="flex flex-col min-h-0 flex-1">
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                {errorMsg && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                    {errorMsg}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รหัสบริษัท (Vendor Code)
                  </label>
                  <input
                    required
                    maxLength={32}
                    value={vendorForm.code}
                    onChange={(e) => setVendorForm({ ...vendorForm, code: e.target.value })}
                    placeholder="เช่น VND-001"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    สถานะสัญญา
                  </label>
                  <select
                    value={vendorForm.status}
                    onChange={(e) =>
                      setVendorForm({ ...vendorForm, status: e.target.value as VendorStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {Object.entries(VENDOR_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชื่อบริษัท / ห้างหุ้นส่วนจำกัด
                  </label>
                  <input
                    required
                    maxLength={150}
                    value={vendorForm.name}
                    onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })}
                    placeholder="เช่น บริษัท อีสาน คลีนแอร์ เอ็นจิเนียริ่ง จำกัด"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    เลขที่สัญญาจ้างบำรุงรักษา
                  </label>
                  <input
                    maxLength={80}
                    value={vendorForm.contractNo}
                    onChange={(e) => setVendorForm({ ...vendorForm, contractNo: e.target.value })}
                    placeholder="เช่น สญ.รพ.สร. 114/2569"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ผู้ประสานงานหลัก
                  </label>
                  <input
                    maxLength={100}
                    value={vendorForm.contactPerson}
                    onChange={(e) =>
                      setVendorForm({ ...vendorForm, contactPerson: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    เบอร์โทรศัพท์ติดต่อ
                  </label>
                  <input
                    maxLength={40}
                    value={vendorForm.phone}
                    onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })}
                    placeholder="เช่น 044-511-820"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      วันเริ่มสัญญา
                    </label>
                    <input
                      type="date"
                      value={vendorForm.contractStart}
                      onChange={(e) =>
                        setVendorForm({ ...vendorForm, contractStart: e.target.value })
                      }
                      className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      วันสิ้นสุดสัญญา
                    </label>
                    <input
                      type="date"
                      value={vendorForm.contractEnd}
                      onChange={(e) =>
                        setVendorForm({ ...vendorForm, contractEnd: e.target.value })
                      }
                      className="w-full px-2.5 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ขอบเขตงานที่ดูแล (ล้างแอร์ / เปลี่ยนฟิลเตอร์ / สอบเทียบ)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={vendorForm.serviceScope}
                    onChange={(e) =>
                      setVendorForm({ ...vendorForm, serviceScope: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">หมายเหตุ</label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={vendorForm.notes}
                    onChange={(e) => setVendorForm({ ...vendorForm, notes: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setVendorModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึกทะเบียนบริษัท'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Relational Delete Confirmation Modal */}
      {deleteTarget && deleteImpact && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-red-700">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="text-base font-semibold text-slate-900">
                  {deleteTarget.type === 'equipment'
                    ? 'ยืนยันการลบเครื่องปรับอากาศ'
                    : deleteTarget.type === 'building'
                      ? 'ยืนยันการลบทะเบียนอาคาร'
                      : deleteTarget.type === 'room'
                        ? 'ยืนยันการลบห้องควบคุม'
                        : 'ยืนยันการลบบริษัทผู้ดูแล'}
                </h3>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {deleteError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                  {deleteError}
                </div>
              )}

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1 text-xs">
                <p className="text-slate-500">รายการที่จะลบออกจากระบบ</p>
                {deleteTarget.type === 'equipment' && (
                  <>
                    <p className="font-mono font-semibold text-teal-800">
                      {deleteTarget.item.assetCode}
                      {deleteTarget.item.durableGoodsNo
                        ? ` · ครุภัณฑ์ ${deleteTarget.item.durableGoodsNo}`
                        : ''}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {deleteTarget.item.name}
                    </p>
                    <p className="text-slate-600">
                      {resolveEquipmentLocation(deleteTarget.item, roomMap).buildingName} ·{' '}
                      {resolveEquipmentLocation(deleteTarget.item, roomMap).floorLabel}
                      {deleteTarget.item.roomName ? ` · ${deleteTarget.item.roomName}` : ''}
                    </p>
                  </>
                )}
                {deleteTarget.type === 'building' && (
                  <>
                    <p className="font-mono font-semibold text-teal-800">
                      {deleteTarget.item.code}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {deleteTarget.item.name}
                    </p>
                  </>
                )}
                {deleteTarget.type === 'room' && (
                  <>
                    <p className="font-mono font-semibold text-teal-800">
                      {deleteTarget.item.code}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {deleteTarget.item.name}
                    </p>
                    <p className="text-slate-600">
                      {extractBuildingAndFloor(deleteTarget.item).buildingName} ·{' '}
                      {extractBuildingAndFloor(deleteTarget.item).floorLabel}
                    </p>
                  </>
                )}
                {deleteTarget.type === 'vendor' && (
                  <>
                    <p className="font-mono font-semibold text-teal-800">
                      {deleteTarget.item.code}
                    </p>
                    <p className="text-sm font-semibold text-slate-900">
                      {deleteTarget.item.name}
                    </p>
                  </>
                )}
              </div>

              {/* Relational Impact Breakdown */}
              <div className="space-y-2.5 text-xs">
                <p className="font-semibold text-slate-900">
                  ผลกระทบและการอัปเดตความสัมพันธ์อัตโนมัติทั้งระบบ
                </p>

                {deleteImpact.type === 'equipment' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 border border-slate-200 rounded-lg bg-white">
                        <p className="text-slate-500">แผน PM รอดำเนินการ</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.pendingPmCount} รายการ
                        </p>
                      </div>
                      <div className="p-2.5 border border-slate-200 rounded-lg bg-white">
                        <p className="text-slate-500">ประวัติ PM เดิม</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.historyPmCount} รายการ
                        </p>
                      </div>
                      <div className="p-2.5 border border-slate-200 rounded-lg bg-white">
                        <p className="text-slate-500">ใบแจ้งซ่อม CM</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedCmCount} รายการ
                        </p>
                      </div>
                    </div>

                    {deleteImpact.pendingPmCount > 0 && (
                      <label className="flex items-start gap-2.5 p-3 bg-amber-50 border border-amber-200 rounded-lg cursor-pointer">
                        <input
                          type="checkbox"
                          checked={deletePendingPm}
                          onChange={(e) => setDeletePendingPm(e.target.checked)}
                          className="mt-0.5 accent-red-700"
                        />
                        <span className="text-amber-900 leading-relaxed">
                          <strong className="font-semibold">
                            ลบแผน PM ที่ยังรอดำเนินการของเครื่องนี้ออกด้วย ({deleteImpact.pendingPmCount} รายการ)
                          </strong>
                          <span className="block text-amber-800 mt-0.5">
                            หากไม่เลือก ระบบจะปลดรหัสเครื่องออกและปรับแผน PM ดังกล่าวเป็นระดับทั้งระบบห้องแทน
                          </span>
                        </span>
                      </label>
                    )}

                    <ul className="space-y-1 text-slate-600 list-disc pl-4 leading-relaxed">
                      <li>
                        จำนวนเครื่องปรับอากาศในทะเบียนอาคาร บริษัทผู้ดูแล และตัวกรองหน้าต่าง ๆ จะลดลงอัตโนมัติ
                      </li>
                      <li>
                        ประวัติ PM ที่เสร็จแล้วและใบแจ้งซ่อม CM เดิมจะถูกปลดการอ้างอิงรหัสเครื่องและระบุหมายเหตุ{' '}
                        <span className="font-medium text-slate-800">(ลบออกจากทะเบียนแล้ว)</span>{' '}
                        เพื่อคงยอดค่าล้าง/ค่าซ่อมในรายงานอย่างครบถ้วน
                      </li>
                    </ul>
                  </div>
                )}

                {deleteImpact.type === 'building' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">ห้องควบคุม</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedRooms} ห้อง
                        </p>
                      </div>
                      <div className="p-2.5 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">เครื่องปรับอากาศ</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedEq} เครื่อง
                        </p>
                      </div>
                      <div className="p-2.5 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">ใบแจ้งซ่อม CM</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedCm} รายการ
                        </p>
                      </div>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      ระบบจะปลดรหัสอ้างอิงอาคารออกจากห้องควบคุม เครื่องปรับอากาศ และใบแจ้งซ่อมที่เกี่ยวข้อง โดยยังคงเก็บชื่ออาคารเดิมไว้เพื่อไม่ให้ประวัติและรายงานเสียหาย
                    </p>
                  </div>
                )}

                {deleteImpact.type === 'room' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">เครื่องปรับอากาศ</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedEq} เครื่อง
                        </p>
                      </div>
                      <div className="p-2.5 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">แผน PM ของห้องนี้</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedPm} รายการ
                        </p>
                      </div>
                      <div className="p-2.5 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">ใบแจ้งซ่อม CM</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedCm} รายการ
                        </p>
                      </div>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      เครื่องปรับอากาศและใบแจ้งซ่อม CM ในห้องนี้จะถูกปลดไปผูกระดับอาคาร/ชั้นแทนโดยไม่ถูกลบ ส่วนแผน PM และการแจ้งเตือนที่ผูกเฉพาะห้องนี้จะถูกลบออกเพื่อไม่ให้เกิดรายการค้าง
                    </p>
                  </div>
                )}

                {deleteImpact.type === 'vendor' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">เครื่องที่ดูแล</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedEq} เครื่อง
                        </p>
                      </div>
                      <div className="p-2.5 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">แผน PM ที่ผูก</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedPm} รายการ
                        </p>
                      </div>
                      <div className="p-2.5 border border-slate-200 rounded-lg">
                        <p className="text-slate-500">ใบแจ้งซ่อม CM</p>
                        <p className="text-base font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                          {deleteImpact.linkedCm} รายการ
                        </p>
                      </div>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      เครื่องปรับอากาศและงานที่ยังไม่ปิดจะถูกปรับกลับเป็น &ldquo;ทีมช่างโรงพยาบาล&rdquo; อัตโนมัติ ส่วนประวัติค่าล้างและค่าซ่อมที่ปิดงานแล้วจะยังคงชื่อบริษัทเดิมไว้ในรายงาน
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end gap-2.5 shrink-0">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deleting ? 'กำลังลบและอัปเดตข้อมูล...' : 'ยืนยันการลบ'}</span>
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
        />
      )}
    </div>
  );
}
