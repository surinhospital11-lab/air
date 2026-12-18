import type {
  AcServiceGroup,
  AlarmParameter,
  AlarmSeverity,
  ControlledRoom,
  DailyInspection,
  EquipmentCategory,
  EquipmentStatus,
  GeneralAreaType,
  PmFrequency,
  RoomType,
} from '../types/hvac';

// Verbatim constraints synchronized with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  roomCode: { max: 32, pattern: /^[A-Za-z0-9\-_]+$/ },
  roomName: { max: 120 },
  building: { max: 100 },
  iotNodeId: { max: 64 },
  assetCode: { max: 40, pattern: /^[A-Za-z0-9\-_/]+$/ },
  durableGoodsNo: { max: 64 },
  equipmentName: { max: 120 },
  brand: { max: 80 },
  model: { max: 80 },
  serialNumber: { max: 80 },
  location: { max: 120 },
  vendorName: { max: 150 },
  inspectorName: { max: 100 },
  ticketCode: { max: 32, pattern: /^[A-Za-z0-9-]+$/ },
  title: { max: 150 },
  notes: { max: 600 },
  shortNotes: { max: 500 },
  issueDescription: { max: 800 },
  dateIso: { pattern: /^\d{4}-\d{2}-\d{2}$/ },
} as const;

export const HVAC_BRAND_OPTIONS: readonly string[] = [
  'Daikin',
  'Carrier',
  'Trane',
  'York',
  'Mitsubishi Electric',
  'Mitsubishi Heavy Duty',
  'Toshiba',
  'Panasonic',
  'Hitachi',
  'LG',
  'Samsung',
  'Saijo Denki',
  'McQuay',
  'Eminent',
  'Tasaki',
  'Amena',
  'Central Air',
  'Uni-Aire',
  'Camfil',
  'Kruger',
  'Dwyer',
] as const;

export const BTU_PRESET_OPTIONS: readonly number[] = [
  9000,
  12000,
  15000,
  18000,
  24000,
  30000,
  36000,
  42000,
  48000,
  60000,
  100000,
  120000,
] as const;

export const SPECIALIZED_EQUIPMENT_CATEGORIES: readonly EquipmentCategory[] = [
  'AHU',
  'FCU',
  'HEPA_UNIT',
  'EXHAUST_FAN',
  'SUPPLY_FAN',
  'DP_MONITOR',
  'CHILLER_VALVE',
] as const;

export const GENERAL_EQUIPMENT_CATEGORIES: readonly EquipmentCategory[] = [
  'SPLIT_WALL',
  'CASSETTE',
  'CEILING_SUSPENDED',
  'DUCT_CONCEALED',
  'FLOOR_STANDING',
  'VRF_VRV',
  'FCU',
] as const;

export function sanitizeString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizeCode(value: string, maxLen: number, allowSlash = false): string {
  const cleaned = value
    .trim()
    .toUpperCase()
    .replace(allowSlash ? /[^A-Za-z0-9\-_/]/g : /[^A-Za-z0-9\-_]/g, '-');
  return cleaned.slice(0, maxLen) || 'UNIT-01';
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Number(value.toFixed(2))));
}

export function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return todayIsoDate();
  d.setDate(d.getDate() + days);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getNextPmDueDate(baseIso: string, frequency: PmFrequency): string {
  const d = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return todayIsoDate();
  switch (frequency) {
    case 'daily':
      d.setDate(d.getDate() + 1);
      break;
    case 'weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'monthly':
      d.setMonth(d.getMonth() + 1);
      break;
    case 'quarterly':
      d.setMonth(d.getMonth() + 3);
      break;
    case 'semi_annual':
      d.setMonth(d.getMonth() + 6);
      break;
    case 'annual':
      d.setFullYear(d.getFullYear() + 1);
      break;
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatThaiDate(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  const yearBe = Number(y) + 543;
  return `${d}/${m}/${yearBe}`;
}

export function formatPressure(pa: number): string {
  if (!Number.isFinite(pa)) return '--';
  const sign = pa > 0 ? '+' : '';
  return `${sign}${pa.toFixed(1)} Pa`;
}

export function formatCurrencyTHB(amount: number | undefined | null): string {
  const num = Number(amount || 0);
  if (!Number.isFinite(num)) return '0 บาท';
  return `${num.toLocaleString('th-TH', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} บาท`;
}

/**
 * Extracts normalized building name and floor label from a ControlledRoom,
 * supporting both structured `floor` fields and legacy combined strings like "อาคาร ... ชั้น 4".
 */
export function extractBuildingAndFloor(room: Pick<ControlledRoom, 'building' | 'floor'>): {
  buildingName: string;
  floorLabel: string;
} {
  const rawBuilding = (room.building || '').trim();
  const rawFloor = (room.floor || '').trim();
  if (rawFloor) {
    return { buildingName: rawBuilding, floorLabel: rawFloor };
  }
  const match = rawBuilding.match(/^(.*?)\s+(ชั้น\s*\S+|ดาดฟ้า|ชั้นใต้ดิน\s*\S*|B\d+|FL\.?\s*\d+)$/i);
  if (match) {
    return {
      buildingName: match[1].trim(),
      floorLabel: match[2].trim(),
    };
  }
  return { buildingName: rawBuilding || 'ไม่ระบุอาคาร', floorLabel: 'ไม่ระบุชั้น' };
}

export function generateDefaultFloors(totalFloors: number): string[] {
  const count = Math.max(1, Math.min(50, Math.floor(totalFloors) || 1));
  return Array.from({ length: count }, (_, idx) => `ชั้น ${idx + 1}`);
}

export interface InspectionEvaluation {
  overallStatus: 'normal' | 'abnormal';
  reasons: string[];
  severity: AlarmSeverity;
  primaryParameter: AlarmParameter;
  measuredValue: string;
  standardRange: string;
}

export function evaluateRoomInspection(
  room: ControlledRoom,
  input: Pick<
    DailyInspection,
    | 'temperature'
    | 'humidity'
    | 'differentialPressure'
    | 'airChanges'
    | 'ahuStatus'
    | 'supplyFanStatus'
    | 'exhaustFanStatus'
    | 'preFilterStatus'
    | 'mediumFilterStatus'
    | 'hepaFilterStatus'
    | 'noiseVibrationStatus'
    | 'drainLeakStatus'
    | 'pressureGaugeStatus'
    | 'alarmSystemStatus'
    | 'doorSealStatus'
  >
): InspectionEvaluation {
  const reasons: string[] = [];
  const breachedParams: AlarmParameter[] = [];
  let critical = false;
  let measuredValue = '';
  let standardRange = '';

  if (input.temperature < room.tempMin || input.temperature > room.tempMax) {
    reasons.push(
      `อุณหภูมิ ${input.temperature.toFixed(1)}°C อยู่นอกเกณฑ์ (${room.tempMin}–${room.tempMax}°C)`
    );
    breachedParams.push('temperature');
    measuredValue = `${input.temperature.toFixed(1)} °C`;
    standardRange = `${room.tempMin} – ${room.tempMax} °C`;
    if (Math.abs(input.temperature - room.tempMax) > 2 || Math.abs(room.tempMin - input.temperature) > 2) {
      critical = true;
    }
  }

  if (input.humidity < room.rhMin || input.humidity > room.rhMax) {
    reasons.push(
      `ความชื้นสัมพัทธ์ ${input.humidity.toFixed(0)}%RH อยู่นอกเกณฑ์ (${room.rhMin}–${room.rhMax}%RH)`
    );
    breachedParams.push('humidity');
    if (!measuredValue) {
      measuredValue = `${input.humidity.toFixed(0)} %RH`;
      standardRange = `${room.rhMin} – ${room.rhMax} %RH`;
    }
    if (input.humidity > room.rhMax + 8 || input.humidity < room.rhMin - 10) {
      critical = true;
    }
  }

  if (
    input.differentialPressure < room.pressureMin ||
    input.differentialPressure > room.pressureMax
  ) {
    reasons.push(
      `ความดันแตกต่าง ${formatPressure(input.differentialPressure)} อยู่นอกเกณฑ์ (${formatPressure(room.pressureMin)} ถึง ${formatPressure(room.pressureMax)})`
    );
    breachedParams.push('pressure');
    measuredValue = formatPressure(input.differentialPressure);
    standardRange = `${formatPressure(room.pressureMin)} ถึง ${formatPressure(room.pressureMax)}`;
    // Pressure reversal or loss in OR / AIIR is always critical
    if (
      (room.pressureMode === 'positive' && input.differentialPressure <= 0) ||
      (room.pressureMode === 'negative' && input.differentialPressure >= 0) ||
      room.roomType === 'OR' ||
      room.roomType === 'NEGATIVE_PRESSURE'
    ) {
      critical = true;
    }
  }

  if (room.targetAch > 0 && input.airChanges > 0 && input.airChanges < room.targetAch) {
    reasons.push(
      `อัตราถ่ายเทอากาศ ${input.airChanges.toFixed(1)} ACH ต่ำกว่ามาตรฐาน (≥ ${room.targetAch} ACH)`
    );
    breachedParams.push('ach');
    if (!measuredValue) {
      measuredValue = `${input.airChanges.toFixed(1)} ACH`;
      standardRange = `≥ ${room.targetAch} ACH`;
    }
  }

  const equipFaults: string[] = [];
  if (input.ahuStatus === 'abnormal' || input.ahuStatus === 'off') {
    equipFaults.push(`AHU ${input.ahuStatus === 'off' ? 'หยุดทำงาน' : 'ผิดปกติ'}`);
    critical = true;
  }
  if (input.supplyFanStatus === 'abnormal' || input.supplyFanStatus === 'off') {
    equipFaults.push(`พัดลม Supply ${input.supplyFanStatus === 'off' ? 'หยุดทำงาน' : 'ผิดปกติ'}`);
    critical = true;
  }
  if (input.exhaustFanStatus === 'abnormal' || input.exhaustFanStatus === 'off') {
    equipFaults.push(`พัดลม Exhaust ${input.exhaustFanStatus === 'off' ? 'หยุดทำงาน' : 'ผิดปกติ'}`);
    critical = true;
  }
  if (input.hepaFilterStatus === 'replace') {
    equipFaults.push('แผ่นกรอง HEPA ต้องเปลี่ยน');
    critical = true;
  } else if (input.hepaFilterStatus === 'dirty') {
    equipFaults.push('แผ่นกรอง HEPA สกปรก/แรงดันตกสูง');
  }
  if (input.preFilterStatus === 'replace') equipFaults.push('Pre-filter ต้องเปลี่ยน');
  if (input.mediumFilterStatus === 'replace') equipFaults.push('Medium Filter ต้องเปลี่ยน');
  if (input.noiseVibrationStatus === 'abnormal') equipFaults.push('พบเสียงหรือการสั่นสะเทือนผิดปกติ');
  if (input.drainLeakStatus === 'leak') equipFaults.push('พบน้ำทิ้งอุดตันหรือรั่วซึม');
  if (input.pressureGaugeStatus === 'abnormal') equipFaults.push('Differential Pressure Gauge ผิดปกติ');
  if (input.alarmSystemStatus === 'abnormal') equipFaults.push('ระบบแจ้งเตือนแรงดันผิดปกติ');
  if (input.doorSealStatus === 'leak') equipFaults.push('ประตู/ซีลอากาศรั่วไหล');

  if (equipFaults.length > 0) {
    reasons.push(...equipFaults);
    breachedParams.push('equipment');
    if (!measuredValue) {
      measuredValue = equipFaults[0].slice(0, 80);
      standardRange = 'สถานะปกติ / พร้อมใช้งาน';
    }
  }

  if (reasons.length === 0) {
    return {
      overallStatus: 'normal',
      reasons: [],
      severity: 'warning',
      primaryParameter: 'composite',
      measuredValue: '',
      standardRange: '',
    };
  }

  const primaryParameter: AlarmParameter =
    breachedParams.length > 1 ? 'composite' : breachedParams[0];

  return {
    overallStatus: 'abnormal',
    reasons,
    severity: critical ? 'critical' : 'warning',
    primaryParameter,
    measuredValue: sanitizeString(measuredValue || 'พบค่าผิดปกติ', 80),
    standardRange: sanitizeString(standardRange || 'ตามเกณฑ์มาตรฐานห้อง', 80),
  };
}

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  OR: 'ห้องผ่าตัด (OR)',
  NEGATIVE_PRESSURE: 'ห้องความดันลบ (AIIR)',
  POSITIVE_PRESSURE: 'ห้องความดันบวก (PE)',
  CLEANROOM: 'ห้องปลอดเชื้อ/คลีนรูม',
  OTHER: 'ห้องปรับอากาศพิเศษอื่น ๆ',
};

export const PRESSURE_MODE_LABELS = {
  positive: 'ความดันบวก (+)',
  negative: 'ความดันลบ (-)',
  neutral: 'ความดันสมดุล',
} as const;

export const AC_SERVICE_GROUP_LABELS: Record<AcServiceGroup, string> = {
  specialized: 'หมวด 1: แอร์เฉพาะทาง (OR/แรงดัน/คลีนรูม)',
  general: 'หมวด 2: แอร์ทั่วไป (หอผู้ป่วย/สำนักงาน/ห้องต่าง ๆ)',
};

export const AC_SERVICE_GROUP_SHORT_LABELS: Record<AcServiceGroup, string> = {
  specialized: 'แอร์เฉพาะทาง (OR/แรงดัน)',
  general: 'แอร์ทั่วไป (หอผู้ป่วย/สำนักงาน)',
};

export const GENERAL_AREA_TYPE_LABELS: Record<GeneralAreaType, string> = {
  WARD: 'หอผู้ป่วย (Ward)',
  OFFICE: 'สำนักงาน / ฝ่ายบริหาร',
  OPD_CLINIC: 'ห้องตรวจผู้ป่วยนอก (OPD/คลินิก)',
  MEETING_SUPPORT: 'ห้องประชุม / ห้องปฏิบัติงานสนับสนุน',
  GENERAL_OTHER: 'ห้องทั่วไปอื่น ๆ ของโรงพยาบาล',
};

export const EQUIPMENT_CATEGORY_LABELS: Record<EquipmentCategory, string> = {
  AHU: 'เครื่องส่งลมเย็น (AHU)',
  FCU: 'เครื่องปรับอากาศ (FCU)',
  HEPA_UNIT: 'ชุดกรองอากาศ HEPA',
  EXHAUST_FAN: 'พัดลมระบายอากาศ (Exhaust)',
  SUPPLY_FAN: 'พัดลมจ่ายอากาศ (Supply)',
  DP_MONITOR: 'เครื่องวัดแรงดันต่าง (DP Monitor)',
  CHILLER_VALVE: 'วาล์วน้ำเย็น/ควบคุมอุณหภูมิ',
  SPLIT_WALL: 'แอร์ติดผนัง (Wall Type)',
  CASSETTE: 'แอร์ฝังฝ้า 4 ทิศทาง (Cassette)',
  CEILING_SUSPENDED: 'แอร์แขวนใต้ฝ้า (Ceiling Type)',
  DUCT_CONCEALED: 'แอร์ต่อท่อลม (Duct / Concealed)',
  FLOOR_STANDING: 'แอร์ตั้งพื้น (Floor Standing)',
  VRF_VRV: 'ระบบปรับอากาศ VRF / VRV',
};

export const EQUIPMENT_STATUS_LABELS: Record<EquipmentStatus, string> = {
  operational: 'ทำงานปกติ',
  warning: 'เฝ้าระวัง',
  fault: 'ขัดข้อง',
  maintenance: 'กำลังบำรุงรักษา',
  retired: 'จำหน่าย/เลิกใช้',
};

export const PM_FREQUENCY_LABELS: Record<PmFrequency, string> = {
  daily: 'รายวัน',
  weekly: 'รายสัปดาห์',
  monthly: 'รายเดือน',
  quarterly: 'รายไตรมาส (3 เดือน)',
  semi_annual: 'ทุก 6 เดือน',
  annual: 'รายปี',
};

export const VENDOR_STATUS_LABELS = {
  active: 'อยู่ในสัญญา / ใช้งาน',
  expired: 'หมดสัญญา',
  suspended: 'ระงับชั่วคราว',
} as const;

export const SHIFT_LABELS = {
  morning: 'เวรเช้า (08:00)',
  afternoon: 'เวรบ่าย (16:00)',
  night: 'เวรดึก (00:00)',
} as const;

export function exportCsvWithBom(
  filename: string,
  headers: string[],
  rows: (string | number | undefined | null)[][]
) {
  const escapeCell = (val: string | number | undefined | null) => {
    const str = val === undefined || val === null ? '' : String(val);
    const escaped = str.replace(/"/g, '""');
    return `"${escaped}"`;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join(
      '\r\n'
    );
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
