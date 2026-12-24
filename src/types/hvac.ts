import type { Timestamp } from 'firebase/firestore';

export const HOSPITAL_ID = 'surin-hospital' as const;

export type RoomType =
  | 'OR'
  | 'NEGATIVE_PRESSURE'
  | 'POSITIVE_PRESSURE'
  | 'CLEANROOM'
  | 'OTHER';

export type PressureMode = 'positive' | 'negative' | 'neutral';

export type ReadinessStatus =
  | 'ready'
  | 'abnormal'
  | 'maintenance'
  | 'awaiting_data';

export type AcServiceGroup = 'specialized' | 'general';

export type GeneralAreaType =
  | 'WARD'
  | 'OFFICE'
  | 'OPD_CLINIC'
  | 'MEETING_SUPPORT'
  | 'GENERAL_OTHER';

export type EquipmentCategory =
  | 'AHU'
  | 'FCU'
  | 'HEPA_UNIT'
  | 'EXHAUST_FAN'
  | 'SUPPLY_FAN'
  | 'DP_MONITOR'
  | 'CHILLER_VALVE'
  | 'SPLIT_WALL'
  | 'CASSETTE'
  | 'CEILING_SUSPENDED'
  | 'DUCT_CONCEALED'
  | 'FLOOR_STANDING'
  | 'VRF_VRV';

export type PmFrequency =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'semi_annual'
  | 'annual';

export type EquipmentStatus =
  | 'operational'
  | 'warning'
  | 'fault'
  | 'maintenance'
  | 'retired';

export type VendorStatus = 'active' | 'expired' | 'suspended';

export type CheckShift = 'morning' | 'afternoon' | 'night';
export type SourceType = 'manual' | 'iot_sensor';
export type UnitCheckStatus = 'normal' | 'abnormal' | 'off' | 'na';
export type FilterCheckStatus = 'clean' | 'dirty' | 'replace' | 'na';
export type SimpleCheckStatus = 'normal' | 'abnormal' | 'na';
export type LeakCheckStatus = 'normal' | 'leak' | 'na';

export type PmStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

export type CmPriority = 'low' | 'medium' | 'high' | 'critical';
export type CmStatus = 'open' | 'assigned' | 'in_progress' | 'resolved' | 'closed';

export type AlarmParameter =
  | 'temperature'
  | 'humidity'
  | 'pressure'
  | 'ach'
  | 'equipment'
  | 'composite';

export type AlarmSeverity = 'warning' | 'critical';
export type AlarmStatus = 'active' | 'acknowledged' | 'resolved';

export type NavSection =
  | 'dashboard'
  | 'general-ac'
  | 'cleaning-plan-2570'
  | 'daily-check'
  | 'pm'
  | 'cm'
  | 'repair-dashboard'
  | 'pressure'
  | 'temp-humidity'
  | 'assets'
  | 'reports'
  | 'users'
  | 'display';

export type StaffRole = 'engineer' | 'technician' | 'viewer';
export type UserRole = 'admin' | StaffRole;
export type AccountStatus = 'active' | 'pending' | 'suspended';
export type ViewMode = 'table' | 'card' | 'detail';
export type AppThemeId =
  | 'surin-teal'
  | 'royal-navy'
  | 'emerald-care'
  | 'indigo-tech'
  | 'warm-amber'
  | 'midnight-dark';

export type ColorMode = 'system' | 'light' | 'dark';
export type ReduceMotionMode = 'system' | 'on' | 'off';
export type DiffIndicatorStyle = 'color' | 'symbols';
export type UiFontFamily = 'ibm-plex' | 'sarabun' | 'noto-thai' | 'prompt';

export interface ModeAppearanceProfile {
  themeId: AppThemeId;
  accentColor: string; // '' means theme default, otherwise hex '#RRGGBB'
  backgroundColor: string; // '' means theme default, otherwise hex '#RRGGBB'
  foregroundColor: string; // '' means theme default, otherwise hex '#RRGGBB'
}

export interface DisplaySettings {
  colorMode: ColorMode;
  highContrast: boolean;
  separateLightDark: boolean;
  lightProfile: ModeAppearanceProfile;
  darkProfile: ModeAppearanceProfile;
  fontFamily: UiFontFamily;
  uiFontSize: number; // default 14 (px)
  codeFontSize: number; // default 12 (px)
  reduceMotion: ReduceMotionMode;
  streamerMode: boolean;
  diffIndicatorStyle: DiffIndicatorStyle;
}

export interface StaffProfile {
  uid: string;
  hospitalId: typeof HOSPITAL_ID;
  displayName: string;
  department: string;
  role: StaffRole;
  username?: string;
  positionTitle?: string;
  requestedRole?: StaffRole;
  accountStatus?: AccountStatus;
  authProvider?: 'google' | 'password';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AdminUserRecord {
  uid: string;
  grantedBy: string;
  createdAt?: Timestamp;
}

export interface UserPermissions {
  effectiveRole: UserRole;
  isAdmin: boolean;
  canManageUsers: boolean;
  canManageMasters: boolean;
  canDeleteRecords: boolean;
  canRecordOps: boolean;
  isReadOnly: boolean;
}

export interface HospitalBuilding {
  id: string;
  hospitalId: typeof HOSPITAL_ID;
  code: string;
  name: string;
  zone: string;
  totalFloors: number;
  floors: string[];
  notes: string;
  isDeleted?: boolean;
  department?: string;
  buildingName?: string;
  floorLabel?: string;
  acType?: string;
  btuRange?: string;
  categoryGroup?: 'general' | 'specialized';
  roundNumber?: number;
  roundLabel?: string;
  description?: string;
  unitCount?: number;
  unitPrice?: number;
  plannedAmount?: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MaintenanceVendor {
  id: string;
  hospitalId: typeof HOSPITAL_ID;
  code: string;
  name: string;
  contractNo: string;
  contactPerson: string;
  phone: string;
  serviceScope: string;
  contractStart: string;
  contractEnd: string;
  status: VendorStatus;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ControlledRoom {
  id: string;
  hospitalId: typeof HOSPITAL_ID;
  code: string;
  name: string;
  buildingId?: string;
  building: string;
  floor?: string;
  roomType: RoomType;
  pressureMode: PressureMode;
  tempMin: number;
  tempMax: number;
  rhMin: number;
  rhMax: number;
  pressureMin: number;
  pressureMax: number;
  targetAch: number;
  iotNodeId: string;
  readinessStatus: ReadinessStatus;
  hasReading: boolean;
  latestTemp: number;
  latestRh: number;
  latestPressure: number;
  latestAch: number;
  latestInspectorName: string;
  latestCheckDate: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HvacEquipment {
  id: string;
  hospitalId: typeof HOSPITAL_ID;
  serviceGroup?: AcServiceGroup;
  areaType?: GeneralAreaType | '';
  departmentName?: string;
  btuCapacity?: number;
  buildingId?: string;
  buildingName?: string;
  floor?: string;
  roomId: string;
  roomName: string;
  assetCode: string;
  durableGoodsNo?: string;
  name: string;
  category: EquipmentCategory;
  brand: string;
  model: string;
  serialNumber: string;
  location: string;
  installDate: string;
  pmCycle: PmFrequency;
  status: EquipmentStatus;
  vendorId?: string;
  vendorName?: string;
  cleaningCostPerCycle?: number;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DailyInspection {
  id: string;
  hospitalId: typeof HOSPITAL_ID;
  roomId: string;
  roomName: string;
  roomType: RoomType;
  checkDate: string;
  checkShift: CheckShift;
  sourceType: SourceType;
  temperature: number;
  humidity: number;
  differentialPressure: number;
  airChanges: number;
  ahuStatus: UnitCheckStatus;
  supplyFanStatus: UnitCheckStatus;
  exhaustFanStatus: UnitCheckStatus;
  preFilterStatus: FilterCheckStatus;
  mediumFilterStatus: FilterCheckStatus;
  hepaFilterStatus: FilterCheckStatus;
  noiseVibrationStatus: SimpleCheckStatus;
  drainLeakStatus: LeakCheckStatus;
  pressureGaugeStatus: SimpleCheckStatus;
  alarmSystemStatus: SimpleCheckStatus;
  doorSealStatus: LeakCheckStatus;
  overallStatus: 'normal' | 'abnormal';
  abnormalReasons: string;
  inspectorName: string;
  notes: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface PmPlan {
  id: string;
  hospitalId: typeof HOSPITAL_ID;
  serviceGroup?: AcServiceGroup;
  buildingId?: string;
  buildingName?: string;
  floor?: string;
  departmentName?: string;
  roomId: string;
  roomName: string;
  equipmentId: string;
  equipmentName: string;
  title: string;
  frequency: PmFrequency;
  checklistSummary: string;
  dueDate: string;
  assignedTo: string;
  status: PmStatus;
  completedDate: string;
  completedBy: string;
  resultNotes: string;
  vendorId?: string;
  vendorName?: string;
  serviceCost?: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CmTicket {
  id: string;
  hospitalId: typeof HOSPITAL_ID;
  ticketCode: string;
  serviceGroup?: AcServiceGroup;
  departmentName?: string;
  buildingId?: string;
  buildingName?: string;
  floor?: string;
  roomId: string;
  roomName: string;
  equipmentId: string;
  equipmentName: string;
  issueTitle: string;
  issueDescription: string;
  priority: CmPriority;
  status: CmStatus;
  reportedByName: string;
  assignedTo: string;
  rootCause: string;
  repairAction: string;
  partsUsed: string;
  resolvedByName: string;
  resolvedDate: string;
  vendorId?: string;
  vendorName?: string;
  repairCost?: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface EngineeringAlarm {
  id: string;
  hospitalId: typeof HOSPITAL_ID;
  roomId: string;
  roomName: string;
  parameter: AlarmParameter;
  measuredValue: string;
  standardRange: string;
  severity: AlarmSeverity;
  message: string;
  status: AlarmStatus;
  acknowledgedBy: string;
  linkedCmTicketCode: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type CleaningPlan2570Status = 'pending' | 'in_progress' | 'completed' | 'issue';

export interface CleaningPlan2570Record {
  id: string;
  hospitalId: typeof HOSPITAL_ID;
  planItemId: string;
  itemNo: number;
  status: CleaningPlan2570Status;
  completedDate: string;
  checkedBy: string;
  vendorName: string;
  actualCost: number;
  notes: string;
  isDeleted?: boolean;
  department?: string;
  buildingName?: string;
  floorLabel?: string;
  acType?: string;
  btuRange?: string;
  categoryGroup?: 'general' | 'specialized';
  roundNumber?: number;
  roundLabel?: string;
  description?: string;
  unitCount?: number;
  unitPrice?: number;
  plannedAmount?: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
