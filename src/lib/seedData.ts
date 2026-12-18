import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { addDaysIso, todayIsoDate } from './validation';
import { HOSPITAL_ID } from '../types/hvac';

export const SURIN_BASELINE_BUILDINGS = [
  {
    id: 'bld-100y',
    code: 'BLD-100Y',
    name: 'อาคาร 100 ปี การสาธารณสุขไทย',
    zone: 'โซนห้องผ่าตัดและศัลยกรรม',
    totalFloors: 6,
    floors: ['ชั้น 1', 'ชั้น 2', 'ชั้น 3', 'ชั้น 4', 'ชั้น 5', 'ชั้น 6', 'ดาดฟ้า'],
    notes: 'ที่ตั้งห้องผ่าตัดหลัก OR 1–OR 8 และห้องเครื่อง AHU ชั้น 4',
  },
  {
    id: 'bld-chalerm',
    code: 'BLD-CHALERM',
    name: 'อาคารผู้ป่วยในเฉลิมพระเกียรติ',
    zone: 'โซนหอผู้ป่วยวิกฤตและห้องแยกโรค',
    totalFloors: 8,
    floors: ['ชั้น 1', 'ชั้น 2', 'ชั้น 3', 'ชั้น 4', 'ชั้น 5', 'ชั้น 6', 'ชั้น 7', 'ชั้น 8', 'ดาดฟ้า'],
    notes: 'ที่ตั้งห้องแยกโรคความดันลบ AIIR ชั้น 5 และห้องความดันบวก PE ชั้น 6',
  },
  {
    id: 'bld-er-diag',
    code: 'BLD-ER',
    name: 'อาคารอุบัติเหตุฉุกเฉินและวินิจฉัย',
    zone: 'โซนฉุกเฉินและหัตถการ',
    totalFloors: 4,
    floors: ['ชั้น 1', 'ชั้น 2', 'ชั้น 3', 'ชั้น 4'],
    notes: 'รองรับห้องแยกโรคฉุกเฉินความดันลบและห้องหัตถการปลอดเชื้อ',
  },
];

export const SURIN_BASELINE_VENDORS = [
  {
    id: 'vnd-srh-cleanair',
    code: 'VND-001',
    name: 'บริษัท อีสาน คลีนแอร์ เอ็นจิเนียริ่ง จำกัด',
    contractNo: 'สญ.รพ.สร. 114/2569',
    contactPerson: 'คุณเกรียงไกร ศรีสุวรรณ',
    phone: '044-511-820',
    serviceScope: 'ล้างบำรุงรักษา AHU ห้องผ่าตัด, เปลี่ยนแผ่นกรอง Pre/Medium/HEPA และทดสอบความดัน',
    contractStart: '2026-01-01',
    contractEnd: '2026-12-31',
    status: 'active' as const,
    notes: 'ผู้รับเหมาหลักดูแลระบบปรับอากาศห้องผ่าตัด อาคาร 100 ปีฯ',
  },
  {
    id: 'vnd-srh-medcool',
    code: 'VND-002',
    name: 'หจก. สุรินทร์ เมดิคอล คูลลิ่ง แอนด์ เซอร์วิส',
    contractNo: 'สญ.รพ.สร. 128/2569',
    contactPerson: 'คุณธนากร ใจดี',
    phone: '044-514-390',
    serviceScope: 'บำรุงรักษาและล้างพัดลม Exhaust/Supply ห้องแยกโรคความดันลบ AIIR และ PE',
    contractStart: '2026-01-01',
    contractEnd: '2026-12-31',
    status: 'active' as const,
    notes: 'ดูแลระบบปรับอากาศและพัดลมห้องแยกโรค อาคารเฉลิมพระเกียรติ',
  },
  {
    id: 'vnd-srh-calib',
    code: 'VND-003',
    name: 'บริษัท พรีซิชั่น คลีนรูม เทสติ้ง จำกัด',
    contractNo: 'สญ.รพ.สร. 089/2569',
    contactPerson: 'คุณปาริชาติ วงศ์สวัสดิ์',
    phone: '02-945-2100',
    serviceScope: 'สอบเทียบ Differential Pressure Monitor, ทดสอบ DOP HEPA และรับรองมาตรฐาน ISO Class 7',
    contractStart: '2026-01-01',
    contractEnd: '2026-12-31',
    status: 'active' as const,
    notes: 'บริการสอบเทียบเครื่องวัดและรับรองห้องปลอดเชื้อประจำปี',
  },
];

export async function seedSurinHospitalBuildings(uid: string): Promise<void> {
  for (const bld of SURIN_BASELINE_BUILDINGS) {
    const { id, ...rest } = bld;
    try {
      await setDoc(doc(db, 'buildings', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `buildings/${id}`);
    }
  }
}

export async function seedSurinHospitalVendors(uid: string): Promise<void> {
  for (const vnd of SURIN_BASELINE_VENDORS) {
    const { id, ...rest } = vnd;
    try {
      await setDoc(doc(db, 'vendors', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `vendors/${id}`);
    }
  }
}

/**
 * One-click explicit user seeding of Surin Hospital OR & Pressure Room baseline dataset.
 * Creates buildings, vendors, and rooms first so relational `roomExists()` rules pass on dependent collections.
 */
export async function seedSurinHospitalBaseline(
  uid: string,
  inspectorDisplayName: string
): Promise<void> {
  const today = todayIsoDate();
  const yesterday = addDaysIso(today, -1);
  const twoDaysAgo = addDaysIso(today, -2);
  const inspector = inspectorDisplayName.trim().slice(0, 100) || 'นายวิศวกร สุรินทร์';

  // Step 0: Buildings & Maintenance Vendors Registry
  await seedSurinHospitalBuildings(uid);
  await seedSurinHospitalVendors(uid);

  const rooms = [
    {
      id: 'room-or-01',
      code: 'OR-01',
      name: 'ห้องผ่าตัด 1 (OR 1 - ศัลยกรรมทั่วไป)',
      buildingId: 'bld-100y',
      building: 'อาคาร 100 ปี การสาธารณสุขไทย',
      floor: 'ชั้น 4',
      roomType: 'OR' as const,
      pressureMode: 'positive' as const,
      tempMin: 18,
      tempMax: 22,
      rhMin: 45,
      rhMax: 60,
      pressureMin: 12,
      pressureMax: 25,
      targetAch: 20,
      iotNodeId: 'MODBUS-RS485-OR01',
      readinessStatus: 'ready' as const,
      hasReading: true,
      latestTemp: 20.2,
      latestRh: 52,
      latestPressure: 16.5,
      latestAch: 22,
      latestInspectorName: inspector,
      latestCheckDate: today,
    },
    {
      id: 'room-or-02',
      code: 'OR-02',
      name: 'ห้องผ่าตัด 2 (OR 2 - ออร์โธปิดิกส์)',
      buildingId: 'bld-100y',
      building: 'อาคาร 100 ปี การสาธารณสุขไทย',
      floor: 'ชั้น 4',
      roomType: 'OR' as const,
      pressureMode: 'positive' as const,
      tempMin: 18,
      tempMax: 21,
      rhMin: 45,
      rhMax: 58,
      pressureMin: 15,
      pressureMax: 30,
      targetAch: 25,
      iotNodeId: 'MODBUS-RS485-OR02',
      readinessStatus: 'abnormal' as const,
      hasReading: true,
      latestTemp: 23.1,
      latestRh: 64,
      latestPressure: 9.2,
      latestAch: 18,
      latestInspectorName: inspector,
      latestCheckDate: today,
    },
    {
      id: 'room-or-03',
      code: 'OR-03',
      name: 'ห้องผ่าตัด 3 (OR 3 - สูตินรีเวช)',
      buildingId: 'bld-100y',
      building: 'อาคาร 100 ปี การสาธารณสุขไทย',
      floor: 'ชั้น 4',
      roomType: 'OR' as const,
      pressureMode: 'positive' as const,
      tempMin: 19,
      tempMax: 23,
      rhMin: 45,
      rhMax: 60,
      pressureMin: 12,
      pressureMax: 25,
      targetAch: 20,
      iotNodeId: 'MODBUS-RS485-OR03',
      readinessStatus: 'ready' as const,
      hasReading: true,
      latestTemp: 20.8,
      latestRh: 54,
      latestPressure: 15.8,
      latestAch: 21,
      latestInspectorName: inspector,
      latestCheckDate: today,
    },
    {
      id: 'room-aiir-01',
      code: 'AIIR-01',
      name: 'ห้องแยกโรคความดันลบ 1 (AIIR 1 - อายุรกรรม)',
      buildingId: 'bld-chalerm',
      building: 'อาคารผู้ป่วยในเฉลิมพระเกียรติ',
      floor: 'ชั้น 5',
      roomType: 'NEGATIVE_PRESSURE' as const,
      pressureMode: 'negative' as const,
      tempMin: 21,
      tempMax: 25,
      rhMin: 40,
      rhMax: 60,
      pressureMin: -20,
      pressureMax: -5,
      targetAch: 12,
      iotNodeId: 'MODBUS-RS485-AIIR01',
      readinessStatus: 'ready' as const,
      hasReading: true,
      latestTemp: 23.0,
      latestRh: 51,
      latestPressure: -12.4,
      latestAch: 14,
      latestInspectorName: inspector,
      latestCheckDate: today,
    },
    {
      id: 'room-aiir-02',
      code: 'AIIR-02',
      name: 'ห้องแยกโรคความดันลบ 2 (AIIR 2 - ICU ติดเชื้อ)',
      buildingId: 'bld-chalerm',
      building: 'อาคารผู้ป่วยในเฉลิมพระเกียรติ',
      floor: 'ชั้น 5',
      roomType: 'NEGATIVE_PRESSURE' as const,
      pressureMode: 'negative' as const,
      tempMin: 21,
      tempMax: 25,
      rhMin: 40,
      rhMax: 60,
      pressureMin: -20,
      pressureMax: -5,
      targetAch: 12,
      iotNodeId: 'MODBUS-RS485-AIIR02',
      readinessStatus: 'abnormal' as const,
      hasReading: true,
      latestTemp: 23.6,
      latestRh: 55,
      latestPressure: -2.1,
      latestAch: 10,
      latestInspectorName: inspector,
      latestCheckDate: today,
    },
    {
      id: 'room-pe-01',
      code: 'PE-01',
      name: 'ห้องความดันบวกคุ้มกันภูมิคุ้มกัน (PE 1 - เคมีบำบัด)',
      buildingId: 'bld-chalerm',
      building: 'อาคารผู้ป่วยในเฉลิมพระเกียรติ',
      floor: 'ชั้น 6',
      roomType: 'POSITIVE_PRESSURE' as const,
      pressureMode: 'positive' as const,
      tempMin: 21,
      tempMax: 25,
      rhMin: 40,
      rhMax: 60,
      pressureMin: 8,
      pressureMax: 20,
      targetAch: 12,
      iotNodeId: 'MODBUS-RS485-PE01',
      readinessStatus: 'ready' as const,
      hasReading: true,
      latestTemp: 22.5,
      latestRh: 49,
      latestPressure: 11.6,
      latestAch: 13.5,
      latestInspectorName: inspector,
      latestCheckDate: today,
    },
  ];

  // Step 1: Write Rooms first so roomExists() succeeds for dependent docs
  for (const room of rooms) {
    const { id, ...rest } = room;
    try {
      await setDoc(doc(db, 'rooms', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `rooms/${id}`);
    }
  }

  // Step 2: Equipment Registry
  const equipmentList = [
    {
      id: 'eq-ahu-or01',
      roomId: 'room-or-01',
      roomName: 'ห้องผ่าตัด 1 (OR 1 - ศัลยกรรมทั่วไป)',
      assetCode: 'SRH-AHU-OR01',
      durableGoodsNo: '4120-001-0001/66',
      name: 'เครื่องส่งลมเย็นห้องผ่าตัด AHU-01 (Hygienic Grade)',
      category: 'AHU' as const,
      brand: 'Trane',
      model: 'CLCF-025-MED',
      serialNumber: 'TRN-2023-8841',
      location: 'ห้องเครื่อง AHU ชั้น 4 โซน A',
      installDate: '2023-03-15',
      pmCycle: 'monthly' as const,
      status: 'operational' as const,
      vendorId: 'vnd-srh-cleanair',
      vendorName: 'บริษัท อีสาน คลีนแอร์ เอ็นจิเนียริ่ง จำกัด',
      cleaningCostPerCycle: 6500,
      notes: 'ติดตั้งชุดกรอง Pre / Medium F8 / Terminal HEPA H14 พร้อม Reheat Coil',
    },
    {
      id: 'eq-ahu-or02',
      roomId: 'room-or-02',
      roomName: 'ห้องผ่าตัด 2 (OR 2 - ออร์โธปิดิกส์)',
      assetCode: 'SRH-AHU-OR02',
      durableGoodsNo: '4120-001-0002/65',
      name: 'เครื่องส่งลมเย็นห้องผ่าตัด AHU-02 (Laminar Flow)',
      category: 'AHU' as const,
      brand: 'Carrier',
      model: '39HQM-030',
      serialNumber: 'CRR-2022-4190',
      location: 'ห้องเครื่อง AHU ชั้น 4 โซน A',
      installDate: '2022-08-20',
      pmCycle: 'monthly' as const,
      status: 'warning' as const,
      vendorId: 'vnd-srh-cleanair',
      vendorName: 'บริษัท อีสาน คลีนแอร์ เอ็นจิเนียริ่ง จำกัด',
      cleaningCostPerCycle: 7500,
      notes: 'วาล์วน้ำเย็นตอบสนองช้า และความดันต่างลดลงช่วงบ่าย',
    },
    {
      id: 'eq-hepa-or03',
      roomId: 'room-or-03',
      roomName: 'ห้องผ่าตัด 3 (OR 3 - สูตินรีเวช)',
      assetCode: 'SRH-HEPA-OR03',
      durableGoodsNo: '4120-005-0014/67',
      name: 'ชุด Terminal HEPA Filter Box H14',
      category: 'HEPA_UNIT' as const,
      brand: 'Camfil',
      model: 'CleanSeal-H14',
      serialNumber: 'CMF-2024-1102',
      location: 'ฝ้าเพดานเหนือเตียงผ่าตัด OR 3',
      installDate: '2024-01-10',
      pmCycle: 'semi_annual' as const,
      status: 'operational' as const,
      vendorId: 'vnd-srh-calib',
      vendorName: 'บริษัท พรีซิชั่น คลีนรูม เทสติ้ง จำกัด',
      cleaningCostPerCycle: 12000,
      notes: 'ทดสอบ DOP Integrity Pass 99.995% รอบล่าสุด',
    },
    {
      id: 'eq-exh-aiir01',
      roomId: 'room-aiir-01',
      roomName: 'ห้องแยกโรคความดันลบ 1 (AIIR 1 - อายุรกรรม)',
      assetCode: 'SRH-EXH-AIIR01',
      durableGoodsNo: '4120-003-0021/66',
      name: 'พัดลมดูดอากาศความดันลบพร้อม Bag-in/Bag-out HEPA',
      category: 'EXHAUST_FAN' as const,
      brand: 'Kruger',
      model: 'BDB-315-BIBO',
      serialNumber: 'KRG-2023-5520',
      location: 'ดาดฟ้าอาคารเฉลิมพระเกียรติ โซน B',
      installDate: '2023-06-01',
      pmCycle: 'monthly' as const,
      status: 'operational' as const,
      vendorId: 'vnd-srh-medcool',
      vendorName: 'หจก. สุรินทร์ เมดิคอล คูลลิ่ง แอนด์ เซอร์วิส',
      cleaningCostPerCycle: 3800,
      notes: 'มี Inverter คุมรอบพัดลมอัตโนมัติตามสัญญาณ DP Sensor',
    },
    {
      id: 'eq-dp-aiir02',
      roomId: 'room-aiir-02',
      roomName: 'ห้องแยกโรคความดันลบ 2 (AIIR 2 - ICU ติดเชื้อ)',
      assetCode: 'SRH-DPM-AIIR02',
      durableGoodsNo: '6685-002-0008/66',
      name: 'เครื่องวัดและแจ้งเตือนแรงดันต่าง Differential Pressure Monitor',
      category: 'DP_MONITOR' as const,
      brand: 'Dwyer',
      model: 'RPMC-200-RS485',
      serialNumber: 'DWY-2023-9034',
      location: 'หน้าประตูทางเข้า AIIR 2 (Anteroom)',
      installDate: '2023-06-01',
      pmCycle: 'quarterly' as const,
      status: 'fault' as const,
      vendorId: 'vnd-srh-calib',
      vendorName: 'บริษัท พรีซิชั่น คลีนรูม เทสติ้ง จำกัด',
      cleaningCostPerCycle: 2500,
      notes: 'แรงดันตกเหลือ -2.1 Pa ตรวจพบสายพานพัดลม Exhaust หย่อนและซีลประตูเสื่อม',
    },
    {
      id: 'eq-sup-pe01',
      roomId: 'room-pe-01',
      roomName: 'ห้องความดันบวกคุ้มกันภูมิคุ้มกัน (PE 1 - เคมีบำบัด)',
      assetCode: 'SRH-SUP-PE01',
      durableGoodsNo: '4120-001-0045/67',
      name: 'ชุดเติมอากาศบริสุทธิ์และกรอง HEPA (Positive Pressure Unit)',
      category: 'SUPPLY_FAN' as const,
      brand: 'Daikin',
      model: 'VAM-800-HEPA',
      serialNumber: 'DKN-2024-3318',
      location: 'ห้องเครื่องชั้น 6 อาคารเฉลิมพระเกียรติ',
      installDate: '2024-02-12',
      pmCycle: 'monthly' as const,
      status: 'operational' as const,
      vendorId: 'vnd-srh-medcool',
      vendorName: 'หจก. สุรินทร์ เมดิคอล คูลลิ่ง แอนด์ เซอร์วิส',
      cleaningCostPerCycle: 4200,
      notes: 'ทำงานปกติ รักษาแรงดันบวก +10 ถึง +14 Pa คงที่',
    },
  ];

  for (const eq of equipmentList) {
    const { id, ...rest } = eq;
    try {
      await setDoc(doc(db, 'equipment', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `equipment/${id}`);
    }
  }

  // Step 3: Historical & Today's Daily Inspections
  const inspections = [
    {
      id: 'insp-or01-d2',
      roomId: 'room-or-01',
      roomName: 'ห้องผ่าตัด 1 (OR 1 - ศัลยกรรมทั่วไป)',
      roomType: 'OR' as const,
      checkDate: twoDaysAgo,
      checkShift: 'morning' as const,
      sourceType: 'manual' as const,
      temperature: 19.8,
      humidity: 51,
      differentialPressure: 17.0,
      airChanges: 22,
      ahuStatus: 'normal' as const,
      supplyFanStatus: 'normal' as const,
      exhaustFanStatus: 'normal' as const,
      preFilterStatus: 'clean' as const,
      mediumFilterStatus: 'clean' as const,
      hepaFilterStatus: 'clean' as const,
      noiseVibrationStatus: 'normal' as const,
      drainLeakStatus: 'normal' as const,
      pressureGaugeStatus: 'normal' as const,
      alarmSystemStatus: 'normal' as const,
      doorSealStatus: 'normal' as const,
      overallStatus: 'normal' as const,
      abnormalReasons: '',
      inspectorName: inspector,
      notes: 'ทุกค่าอยู่ในเกณฑ์มาตรฐานห้องผ่าตัด พร้อมใช้งาน',
    },
    {
      id: 'insp-or01-d1',
      roomId: 'room-or-01',
      roomName: 'ห้องผ่าตัด 1 (OR 1 - ศัลยกรรมทั่วไป)',
      roomType: 'OR' as const,
      checkDate: yesterday,
      checkShift: 'morning' as const,
      sourceType: 'manual' as const,
      temperature: 20.4,
      humidity: 53,
      differentialPressure: 16.2,
      airChanges: 22,
      ahuStatus: 'normal' as const,
      supplyFanStatus: 'normal' as const,
      exhaustFanStatus: 'normal' as const,
      preFilterStatus: 'clean' as const,
      mediumFilterStatus: 'clean' as const,
      hepaFilterStatus: 'clean' as const,
      noiseVibrationStatus: 'normal' as const,
      drainLeakStatus: 'normal' as const,
      pressureGaugeStatus: 'normal' as const,
      alarmSystemStatus: 'normal' as const,
      doorSealStatus: 'normal' as const,
      overallStatus: 'normal' as const,
      abnormalReasons: '',
      inspectorName: inspector,
      notes: 'ปกติ ไม่พบน้ำรั่วซึมและเสียงสั่นสะเทือน',
    },
    {
      id: 'insp-or01-d0',
      roomId: 'room-or-01',
      roomName: 'ห้องผ่าตัด 1 (OR 1 - ศัลยกรรมทั่วไป)',
      roomType: 'OR' as const,
      checkDate: today,
      checkShift: 'morning' as const,
      sourceType: 'iot_sensor' as const,
      temperature: 20.2,
      humidity: 52,
      differentialPressure: 16.5,
      airChanges: 22,
      ahuStatus: 'normal' as const,
      supplyFanStatus: 'normal' as const,
      exhaustFanStatus: 'normal' as const,
      preFilterStatus: 'clean' as const,
      mediumFilterStatus: 'clean' as const,
      hepaFilterStatus: 'clean' as const,
      noiseVibrationStatus: 'normal' as const,
      drainLeakStatus: 'normal' as const,
      pressureGaugeStatus: 'normal' as const,
      alarmSystemStatus: 'normal' as const,
      doorSealStatus: 'normal' as const,
      overallStatus: 'normal' as const,
      abnormalReasons: '',
      inspectorName: inspector,
      notes: 'ตรวจรับรองค่าจาก Sensor Modbus และตรวจสอบหน้างานครบถ้วน',
    },
    {
      id: 'insp-or02-d1',
      roomId: 'room-or-02',
      roomName: 'ห้องผ่าตัด 2 (OR 2 - ออร์โธปิดิกส์)',
      roomType: 'OR' as const,
      checkDate: yesterday,
      checkShift: 'morning' as const,
      sourceType: 'manual' as const,
      temperature: 21.0,
      humidity: 57,
      differentialPressure: 15.4,
      airChanges: 24,
      ahuStatus: 'normal' as const,
      supplyFanStatus: 'normal' as const,
      exhaustFanStatus: 'normal' as const,
      preFilterStatus: 'dirty' as const,
      mediumFilterStatus: 'clean' as const,
      hepaFilterStatus: 'clean' as const,
      noiseVibrationStatus: 'normal' as const,
      drainLeakStatus: 'normal' as const,
      pressureGaugeStatus: 'normal' as const,
      alarmSystemStatus: 'normal' as const,
      doorSealStatus: 'normal' as const,
      overallStatus: 'normal' as const,
      abnormalReasons: '',
      inspectorName: inspector,
      notes: 'เริ่มพบฝุ่นสะสมที่ Pre-filter นัดล้างทำความสะอาด',
    },
    {
      id: 'insp-or02-d0',
      roomId: 'room-or-02',
      roomName: 'ห้องผ่าตัด 2 (OR 2 - ออร์โธปิดิกส์)',
      roomType: 'OR' as const,
      checkDate: today,
      checkShift: 'morning' as const,
      sourceType: 'manual' as const,
      temperature: 23.1,
      humidity: 64,
      differentialPressure: 9.2,
      airChanges: 18,
      ahuStatus: 'abnormal' as const,
      supplyFanStatus: 'normal' as const,
      exhaustFanStatus: 'normal' as const,
      preFilterStatus: 'dirty' as const,
      mediumFilterStatus: 'dirty' as const,
      hepaFilterStatus: 'clean' as const,
      noiseVibrationStatus: 'normal' as const,
      drainLeakStatus: 'normal' as const,
      pressureGaugeStatus: 'normal' as const,
      alarmSystemStatus: 'normal' as const,
      doorSealStatus: 'normal' as const,
      overallStatus: 'abnormal' as const,
      abnormalReasons:
        'อุณหภูมิ 23.1°C เกินเกณฑ์ (18–21°C); ความชื้น 64%RH เกินเกณฑ์ (45–58%RH); ความดันแตกต่าง +9.2 Pa ต่ำกว่าเกณฑ์ (+15 ถึง +30 Pa)',
      inspectorName: inspector,
      notes: 'เปิดใบแจ้งซ่อม CM-2026-001 ตรวจสอบ Chilled Water 2-Way Valve และล้างฟิลเตอร์ด่วน',
    },
    {
      id: 'insp-aiir01-d0',
      roomId: 'room-aiir-01',
      roomName: 'ห้องแยกโรคความดันลบ 1 (AIIR 1 - อายุรกรรม)',
      roomType: 'NEGATIVE_PRESSURE' as const,
      checkDate: today,
      checkShift: 'morning' as const,
      sourceType: 'manual' as const,
      temperature: 23.0,
      humidity: 51,
      differentialPressure: -12.4,
      airChanges: 14,
      ahuStatus: 'normal' as const,
      supplyFanStatus: 'normal' as const,
      exhaustFanStatus: 'normal' as const,
      preFilterStatus: 'clean' as const,
      mediumFilterStatus: 'clean' as const,
      hepaFilterStatus: 'clean' as const,
      noiseVibrationStatus: 'normal' as const,
      drainLeakStatus: 'normal' as const,
      pressureGaugeStatus: 'normal' as const,
      alarmSystemStatus: 'normal' as const,
      doorSealStatus: 'normal' as const,
      overallStatus: 'normal' as const,
      abnormalReasons: '',
      inspectorName: inspector,
      notes: 'แรงดันลบคงที่ -12.4 Pa ประตู Anteroom ปิดสนิท ระบบเสียงเตือนทำงานปกติ',
    },
    {
      id: 'insp-aiir02-d0',
      roomId: 'room-aiir-02',
      roomName: 'ห้องแยกโรคความดันลบ 2 (AIIR 2 - ICU ติดเชื้อ)',
      roomType: 'NEGATIVE_PRESSURE' as const,
      checkDate: today,
      checkShift: 'morning' as const,
      sourceType: 'manual' as const,
      temperature: 23.6,
      humidity: 55,
      differentialPressure: -2.1,
      airChanges: 10,
      ahuStatus: 'normal' as const,
      supplyFanStatus: 'normal' as const,
      exhaustFanStatus: 'abnormal' as const,
      preFilterStatus: 'clean' as const,
      mediumFilterStatus: 'clean' as const,
      hepaFilterStatus: 'dirty' as const,
      noiseVibrationStatus: 'abnormal' as const,
      drainLeakStatus: 'normal' as const,
      pressureGaugeStatus: 'normal' as const,
      alarmSystemStatus: 'normal' as const,
      doorSealStatus: 'leak' as const,
      overallStatus: 'abnormal' as const,
      abnormalReasons:
        'ความดันแตกต่าง -2.1 Pa ต่ำกว่าเกณฑ์ความดันลบ (-20 ถึง -5 Pa); พัดลม Exhaust ผิดปกติ; พบอากาศรั่วขอบประตู',
      inspectorName: inspector,
      notes: 'แจ้งงดรับผู้ป่วยติดเชื้อทางอากาศชั่วคราวจนกว่าจะซ่อมสายพาน Exhaust และเปลี่ยนยางขอบประตูเสร็จ',
    },
  ];

  for (const insp of inspections) {
    const { id, ...rest } = insp;
    try {
      await setDoc(doc(db, 'inspections', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `inspections/${id}`);
    }
  }

  // Step 4: PM Plans
  const pmPlans = [
    {
      id: 'pm-or01-monthly',
      roomId: 'room-or-01',
      roomName: 'ห้องผ่าตัด 1 (OR 1 - ศัลยกรรมทั่วไป)',
      equipmentId: 'eq-ahu-or01',
      equipmentName: 'SRH-AHU-OR01 · AHU-01',
      title: 'บำรุงรักษารายเดือน AHU-01 ล้าง Pre-filter และตรวจสายพานพัดลม',
      frequency: 'monthly' as const,
      checklistSummary:
        'ถอดล้าง Pre-filter, วัดแรงดันตกคร่อม Medium/HEPA, ตรวจความตึงสายพาน, ตรวจถาดน้ำทิ้งและน้ำยาฆ่าเชื้อคอยล์เย็น',
      dueDate: addDaysIso(today, 3),
      assignedTo: 'ทีมช่างปรับอากาศ ชุด A',
      status: 'scheduled' as const,
      completedDate: '',
      completedBy: '',
      resultNotes: '',
      vendorId: 'vnd-srh-cleanair',
      vendorName: 'บริษัท อีสาน คลีนแอร์ เอ็นจิเนียริ่ง จำกัด',
      serviceCost: 6500,
    },
    {
      id: 'pm-or02-filter',
      roomId: 'room-or-02',
      roomName: 'ห้องผ่าตัด 2 (OR 2 - ออร์โธปิดิกส์)',
      equipmentId: 'eq-ahu-or02',
      equipmentName: 'SRH-AHU-OR02 · AHU-02',
      title: 'เปลี่ยนแผ่นกรอง Medium Filter F8 และทำความสะอาดคอยล์เย็น AHU-02',
      frequency: 'quarterly' as const,
      checklistSummary:
        'เปลี่ยน Medium Filter F8 ครบชุด, ล้างคอยล์เย็นและถาดน้ำทิ้ง, ทดสอบความเร็วลมหน้าหัวจ่าย Laminar',
      dueDate: addDaysIso(today, -1),
      assignedTo: 'นายสมชาย วิศวกรรม',
      status: 'in_progress' as const,
      completedDate: '',
      completedBy: '',
      resultNotes: 'กำลังเบิกแผ่นกรอง Medium F8 จากคลังพัสดุ',
      vendorId: 'vnd-srh-cleanair',
      vendorName: 'บริษัท อีสาน คลีนแอร์ เอ็นจิเนียริ่ง จำกัด',
      serviceCost: 9800,
    },
    {
      id: 'pm-aiir01-dp',
      roomId: 'room-aiir-01',
      roomName: 'ห้องแยกโรคความดันลบ 1 (AIIR 1 - อายุรกรรม)',
      equipmentId: 'eq-exh-aiir01',
      equipmentName: 'SRH-EXH-AIIR01 · พัดลมดูดอากาศ BIBO',
      title: 'สอบเทียบ Differential Pressure Gauge และทดสอบเสียงแจ้งเตือน AIIR 1',
      frequency: 'quarterly' as const,
      checklistSummary:
        'Zero-check DP Monitor, จำลองเปิดประตูทดสอบ Delay Alarm, ตรวจซีลยางขอบประตูและระบบ Interlock',
      dueDate: addDaysIso(today, 12),
      assignedTo: 'นายธนพล ช่างเครื่องมือแพทย์',
      status: 'scheduled' as const,
      completedDate: '',
      completedBy: '',
      resultNotes: '',
      vendorId: 'vnd-srh-medcool',
      vendorName: 'หจก. สุรินทร์ เมดิคอล คูลลิ่ง แอนด์ เซอร์วิส',
      serviceCost: 3800,
    },
    {
      id: 'pm-or03-hepa-done',
      roomId: 'room-or-03',
      roomName: 'ห้องผ่าตัด 3 (OR 3 - สูตินรีเวช)',
      equipmentId: 'eq-hepa-or03',
      equipmentName: 'SRH-HEPA-OR03 · Terminal HEPA H14',
      title: 'ตรวจนับอนุภาคฝุ่นและวัดอัตราถ่ายเทอากาศ (ACH) ประจำครึ่งปี OR 3',
      frequency: 'semi_annual' as const,
      checklistSummary:
        'Particle Count ISO Class 7, Air Velocity & ACH Calculation, ตรวจ DOP Integrity และบันทึกใบรับรอง',
      dueDate: addDaysIso(today, -5),
      assignedTo: 'กลุ่มงานวิศวกรรมทางการแพทย์',
      status: 'completed' as const,
      completedDate: addDaysIso(today, -5),
      completedBy: inspector,
      resultNotes: 'ผ่านเกณฑ์ ISO Class 7 ทุกจุด วัด ACH ได้ 21.4 รอบ/ชั่วโมง แรงดัน +15.8 Pa',
      vendorId: 'vnd-srh-calib',
      vendorName: 'บริษัท พรีซิชั่น คลีนรูม เทสติ้ง จำกัด',
      serviceCost: 12000,
    },
  ];

  for (const pm of pmPlans) {
    const { id, ...rest } = pm;
    try {
      await setDoc(doc(db, 'pmPlans', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `pmPlans/${id}`);
    }
  }

  // Step 5: CM Tickets
  const cmTickets = [
    {
      id: 'cm-2026-001',
      ticketCode: 'CM-2026-001',
      buildingId: 'bld-srh-surg',
      buildingName: 'อาคารศัลยกรรมและอุบัติเหตุ',
      floor: 'ชั้น 3',
      roomId: 'room-or-02',
      roomName: 'ห้องผ่าตัด 2 (OR 2 - ออร์โธปิดิกส์)',
      equipmentId: 'eq-ahu-or02',
      equipmentName: 'SRH-AHU-OR02 · AHU-02',
      issueTitle: 'อุณหภูมิและความชื้น OR 2 สูงเกินเกณฑ์มาตรฐาน พร้อมแรงดันบวกลดต่ำ',
      issueDescription:
        'ตรวจวัดช่วงเช้าได้ 23.1°C ความชื้น 64%RH แรงดันบวกลดลงเหลือ +9.2 Pa คาดว่าวาล์วน้ำเย็นเปิดไม่สุดและแผ่นกรองอุดตัน',
      priority: 'critical' as const,
      status: 'in_progress' as const,
      reportedByName: inspector,
      assignedTo: 'นายสมชาย วิศวกรรม',
      rootCause: 'Actuator วาล์วน้ำเย็น 2-Way ค้างที่ตำแหน่ง 55% และ Medium Filter ตัน',
      repairAction: 'กำลังถอดตรวจเช็ก Actuator และเตรียมเปลี่ยนแผ่นกรองชุดใหม่',
      partsUsed: 'Medium Filter F8 จำนวน 4 แผ่น',
      resolvedByName: '',
      resolvedDate: '',
      vendorId: 'vnd-srh-cleanair',
      vendorName: 'บริษัท อีสาน คลีนแอร์ เอ็นจิเนียริ่ง จำกัด',
      repairCost: 14500,
    },
    {
      id: 'cm-2026-002',
      ticketCode: 'CM-2026-002',
      buildingId: 'bld-srh-med',
      buildingName: 'อาคารอายุรกรรม 10 ชั้น',
      floor: 'ชั้น 5',
      roomId: 'room-aiir-02',
      roomName: 'ห้องแยกโรคความดันลบ 2 (AIIR 2 - ICU ติดเชื้อ)',
      equipmentId: 'eq-dp-aiir02',
      equipmentName: 'SRH-DPM-AIIR02 · ระบบ Exhaust & DP Monitor',
      issueTitle: 'แรงดันลบ AIIR 2 ตกเหลือ -2.1 Pa และพัดลม Exhaust มีเสียงดังผิดปกติ',
      issueDescription:
        'พัดลมระบายอากาศสั่นสะเทือนและเสียงดัง ค่าแรงดันลบไม่ถึงเกณฑ์ -5 Pa พร้อมพบลมรั่วบริเวณยางขอบประตู Anteroom',
      priority: 'high' as const,
      status: 'assigned' as const,
      reportedByName: inspector,
      assignedTo: 'ทีมช่างปรับอากาศ ชุด B',
      rootCause: '',
      repairAction: '',
      partsUsed: '',
      resolvedByName: '',
      resolvedDate: '',
      vendorId: 'vnd-srh-medcool',
      vendorName: 'หจก. สุรินทร์ เมดิคอล คูลลิ่ง แอนด์ เซอร์วิส',
      repairCost: 5200,
    },
    {
      id: 'cm-2026-003',
      ticketCode: 'CM-2026-003',
      buildingId: 'bld-srh-med',
      buildingName: 'อาคารอายุรกรรม 10 ชั้น',
      floor: 'ชั้น 6',
      roomId: 'room-pe-01',
      roomName: 'ห้องความดันบวกคุ้มกันภูมิคุ้มกัน (PE 1 - เคมีบำบัด)',
      equipmentId: 'eq-sup-pe01',
      equipmentName: 'SRH-SUP-PE01 · Positive Pressure Unit',
      issueTitle: 'หน้าจอแสดงผลแรงดันบวกกะพริบและท่อน้ำทิ้งหยดซึม',
      issueDescription:
        'พยาบาลประจำหอผู้ป่วยแจ้งพบหยดน้ำที่ท่อน้ำทิ้งใต้ฝ้าและไฟแสดงสถานะหน้าจอกะพริบ',
      priority: 'medium' as const,
      status: 'resolved' as const,
      reportedByName: 'พยาบาลหัวหน้าเวร ชั้น 6',
      assignedTo: 'นายธนพล ช่างเครื่องมือแพทย์',
      rootCause: 'ท่อน้ำทิ้งอุดตันจากตะไคร่และขั้วสายไฟ 24VDC หลวม',
      repairAction: 'ล้างเป่าท่อน้ำทิ้งด้วยแรงดันน้ำ ขันแน่นขั้วสายไฟ และทดสอบแรงดันบวก +11.6 Pa ปกติ',
      partsUsed: 'ฉนวนหุ้มท่อน้ำทิ้ง 1 เส้น',
      resolvedByName: 'นายธนพล ช่างเครื่องมือแพทย์',
      resolvedDate: yesterday,
      vendorId: 'vnd-srh-medcool',
      vendorName: 'หจก. สุรินทร์ เมดิคอล คูลลิ่ง แอนด์ เซอร์วิส',
      repairCost: 1850,
    },
  ];

  for (const ticket of cmTickets) {
    const { id, ...rest } = ticket;
    try {
      await setDoc(doc(db, 'cmTickets', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `cmTickets/${id}`);
    }
  }

  // Step 6: Active Alarms
  const alarms = [
    {
      id: 'alarm-or02-composite',
      roomId: 'room-or-02',
      roomName: 'ห้องผ่าตัด 2 (OR 2 - ออร์โธปิดิกส์)',
      parameter: 'composite' as const,
      measuredValue: '23.1°C · 64%RH · +9.2 Pa',
      standardRange: '18–21°C · 45–58%RH · +15..+30 Pa',
      severity: 'critical' as const,
      message: 'ค่าอุณหภูมิ ความชื้น และความดันบวก OR 2 ออกนอกเกณฑ์มาตรฐานห้องผ่าตัดออร์โธปิดิกส์',
      status: 'active' as const,
      acknowledgedBy: '',
      linkedCmTicketCode: 'CM-2026-001',
    },
    {
      id: 'alarm-aiir02-pressure',
      roomId: 'room-aiir-02',
      roomName: 'ห้องแยกโรคความดันลบ 2 (AIIR 2 - ICU ติดเชื้อ)',
      parameter: 'pressure' as const,
      measuredValue: '-2.1 Pa',
      standardRange: '-20.0 ถึง -5.0 Pa',
      severity: 'critical' as const,
      message: 'แรงดันลบ AIIR 2 ต่ำกว่าเกณฑ์ความปลอดภัย (-5 Pa) และพัดลม Exhaust มีอาการสั่นผิดปกติ',
      status: 'active' as const,
      acknowledgedBy: '',
      linkedCmTicketCode: 'CM-2026-002',
    },
  ];

  for (const alarm of alarms) {
    const { id, ...rest } = alarm;
    try {
      await setDoc(doc(db, 'alarms', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `alarms/${id}`);
    }
  }
}

/**
 * Seeds sample General Hospital HVAC units (หอผู้ป่วย / สำนักงาน / ห้องตรวจ OPD / ห้องประชุม)
 * along with a dedicated general AC cleaning contractor and initial PM cleaning schedules.
 */
export async function seedSurinGeneralHospitalAc(
  uid: string,
  existingBuildings: { id: string; name: string; floors: string[] }[]
): Promise<void> {
  const today = todayIsoDate();

  // Ensure baseline buildings exist if hospital has no buildings yet
  let bldPool = existingBuildings;
  if (bldPool.length === 0) {
    await seedSurinHospitalBuildings(uid);
    bldPool = SURIN_BASELINE_BUILDINGS.map((b) => ({
      id: b.id,
      name: b.name,
      floors: b.floors,
    }));
  }

  const pickBld = (preferredId: string, fallbackIndex: number) =>
    bldPool.find((b) => b.id === preferredId) ||
    bldPool[fallbackIndex % bldPool.length] ||
    bldPool[0];

  const bldInpatient = pickBld('bld-chalerm', 0);
  const bldMain = pickBld('bld-100y', 1);
  const bldOpd = pickBld('bld-er-diag', 2);

  // Create dedicated general AC cleaning vendor
  const generalVendorId = 'vnd-srh-genac';
  const generalVendorName = 'หจก. สุรินทร์ แอร์เซอร์วิส แอนด์ คลีนนิ่ง';
  try {
    await setDoc(doc(db, 'vendors', generalVendorId), {
      hospitalId: HOSPITAL_ID,
      code: 'VND-GEN01',
      name: generalVendorName,
      contractNo: 'สญ.รพ.สร. 205/2569',
      contactPerson: 'คุณสมศักดิ์ ใจมั่น',
      phone: '044-512-908',
      serviceScope:
        'ล้างทำความสะอาดและซ่อมบำรุงเครื่องปรับอากาศทั่วไป (หอผู้ป่วย สำนักงาน ห้องตรวจ OPD และห้องประชุม)',
      contractStart: '2026-01-01',
      contractEnd: '2026-12-31',
      status: 'active',
      notes: 'สัญญาเหมาล้างเครื่องปรับอากาศทั่วไป โรงพยาบาลสุรินทร์ รอบทุก 6 เดือน',
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `vendors/${generalVendorId}`);
  }

  const generalUnits = [
    {
      id: 'eq-gen-ward-med1',
      serviceGroup: 'general' as const,
      areaType: 'WARD' as const,
      departmentName: 'หอผู้ป่วยอายุรกรรมชาย 1',
      btuCapacity: 36000,
      buildingId: bldInpatient.id,
      buildingName: bldInpatient.name,
      floor: bldInpatient.floors[2] || 'ชั้น 3',
      roomId: '',
      roomName: '',
      assetCode: 'SRH-AC-WD01',
      durableGoodsNo: '4120-002-0101/66',
      name: 'แอร์แขวนใต้ฝ้า หอผู้ป่วยอายุรกรรมชาย 1 (ตัวที่ 1)',
      category: 'CEILING_SUSPENDED' as const,
      brand: 'Carrier',
      model: '42TVEA036',
      serialNumber: 'CRR-WD-2023-101',
      location: `${bldInpatient.name} ${bldInpatient.floors[2] || 'ชั้น 3'} โซนเตียงผู้ป่วย 1–12`,
      installDate: '2023-05-10',
      pmCycle: 'semi_annual' as const,
      status: 'operational' as const,
      vendorId: generalVendorId,
      vendorName: generalVendorName,
      cleaningCostPerCycle: 900,
      notes: 'เปิดใช้งานตลอด 24 ชม. ล้างคอยล์เย็นและถาดน้ำทิ้งทุก 6 เดือน',
    },
    {
      id: 'eq-gen-ward-surg2',
      serviceGroup: 'general' as const,
      areaType: 'WARD' as const,
      departmentName: 'หอผู้ป่วยพิเศษศัลยกรรม ชั้น 7 (ห้องพิเศษ 704)',
      btuCapacity: 18000,
      buildingId: bldInpatient.id,
      buildingName: bldInpatient.name,
      floor: bldInpatient.floors[6] || bldInpatient.floors[bldInpatient.floors.length - 1] || 'ชั้น 7',
      roomId: '',
      roomName: '',
      assetCode: 'SRH-AC-WD02',
      durableGoodsNo: '4120-002-0148/67',
      name: 'แอร์ติดผนัง Inverter ห้องพิเศษ 704',
      category: 'SPLIT_WALL' as const,
      brand: 'Daikin',
      model: 'FTKQ18YV2S',
      serialNumber: 'DKN-WD-2024-704',
      location: `${bldInpatient.name} ห้องพิเศษ 704`,
      installDate: '2024-02-15',
      pmCycle: 'semi_annual' as const,
      status: 'operational' as const,
      vendorId: generalVendorId,
      vendorName: generalVendorName,
      cleaningCostPerCycle: 550,
      notes: 'ระบบ Inverter ประหยัดไฟ ใช้งานปกติ',
    },
    {
      id: 'eq-gen-opd-med3',
      serviceGroup: 'general' as const,
      areaType: 'OPD_CLINIC' as const,
      departmentName: 'คลินิกอายุรกรรมผู้ป่วยนอก (ห้องตรวจ 3)',
      btuCapacity: 24000,
      buildingId: bldOpd.id,
      buildingName: bldOpd.name,
      floor: bldOpd.floors[1] || 'ชั้น 2',
      roomId: '',
      roomName: '',
      assetCode: 'SRH-AC-OPD03',
      durableGoodsNo: '4120-002-0203/66',
      name: 'แอร์ฝังฝ้า 4 ทิศทาง ห้องตรวจอายุรกรรม 3',
      category: 'CASSETTE' as const,
      brand: 'Mitsubishi Electric',
      model: 'PLZ-M24EA',
      serialNumber: 'MIT-OPD-2023-203',
      location: `${bldOpd.name} ${bldOpd.floors[1] || 'ชั้น 2'} ห้องตรวจ 3`,
      installDate: '2023-08-01',
      pmCycle: 'quarterly' as const,
      status: 'warning' as const,
      vendorId: generalVendorId,
      vendorName: generalVendorName,
      cleaningCostPerCycle: 1100,
      notes: 'ผู้รับบริการหนาแน่น มีน้ำหยดเล็กน้อยช่วงบ่าย ควรล้างปั๊มน้ำทิ้งตามรอบ',
    },
    {
      id: 'eq-gen-off-fin',
      serviceGroup: 'general' as const,
      areaType: 'OFFICE' as const,
      departmentName: 'กลุ่มงานการเงินและบัญชี',
      btuCapacity: 36000,
      buildingId: bldMain.id,
      buildingName: bldMain.name,
      floor: bldMain.floors[1] || 'ชั้น 2',
      roomId: '',
      roomName: '',
      assetCode: 'SRH-AC-OFF01',
      durableGoodsNo: '4120-002-0311/65',
      name: 'แอร์ฝังฝ้า 4 ทิศทาง สำนักงานการเงิน (โซนเคาน์เตอร์)',
      category: 'CASSETTE' as const,
      brand: 'Daikin',
      model: 'FCFC36DVM',
      serialNumber: 'DKN-OFF-2022-311',
      location: `${bldMain.name} ${bldMain.floors[1] || 'ชั้น 2'} กลุ่มงานการเงิน`,
      installDate: '2022-11-18',
      pmCycle: 'semi_annual' as const,
      status: 'operational' as const,
      vendorId: generalVendorId,
      vendorName: generalVendorName,
      cleaningCostPerCycle: 1200,
      notes: 'เปิดใช้งานเวลาราชการ 08:00–16:30 น.',
    },
    {
      id: 'eq-gen-off-hr',
      serviceGroup: 'general' as const,
      areaType: 'OFFICE' as const,
      departmentName: 'กลุ่มงานทรัพยากรบุคคล (HR)',
      btuCapacity: 18000,
      buildingId: bldMain.id,
      buildingName: bldMain.name,
      floor: bldMain.floors[1] || 'ชั้น 2',
      roomId: '',
      roomName: '',
      assetCode: 'SRH-AC-OFF02',
      durableGoodsNo: '4120-002-0315/67',
      name: 'แอร์ติดผนัง สำนักงานทรัพยากรบุคคล',
      category: 'SPLIT_WALL' as const,
      brand: 'Mitsubishi Heavy Duty',
      model: 'SRK18YYS-W1',
      serialNumber: 'MHI-OFF-2024-019',
      location: `${bldMain.name} ${bldMain.floors[1] || 'ชั้น 2'} ห้องฝ่ายบุคคล`,
      installDate: '2024-04-05',
      pmCycle: 'semi_annual' as const,
      status: 'operational' as const,
      vendorId: generalVendorId,
      vendorName: generalVendorName,
      cleaningCostPerCycle: 550,
      notes: 'ใช้งานปกติ เย็นสม่ำเสมอ',
    },
    {
      id: 'eq-gen-meet-01',
      serviceGroup: 'general' as const,
      areaType: 'MEETING_SUPPORT' as const,
      departmentName: 'ห้องประชุมศรีสุรินทร์ (ห้องประชุมใหญ่)',
      btuCapacity: 48000,
      buildingId: bldMain.id,
      buildingName: bldMain.name,
      floor: bldMain.floors[4] || bldMain.floors[bldMain.floors.length - 1] || 'ชั้น 5',
      roomId: '',
      roomName: '',
      assetCode: 'SRH-AC-MTG01',
      durableGoodsNo: '4120-002-0402/65',
      name: 'แอร์ตั้งพื้นขนาดใหญ่ ห้องประชุมศรีสุรินทร์ (ตัวที่ 1)',
      category: 'FLOOR_STANDING' as const,
      brand: 'Trane',
      model: 'MCX548GB',
      serialNumber: 'TRN-MTG-2022-402',
      location: `${bldMain.name} ห้องประชุมศรีสุรินทร์ ฝั่งหน้าเวที`,
      installDate: '2022-06-20',
      pmCycle: 'semi_annual' as const,
      status: 'operational' as const,
      vendorId: generalVendorId,
      vendorName: generalVendorName,
      cleaningCostPerCycle: 1400,
      notes: 'รองรับการประชุมวิชาการและคณะกรรมการโรงพยาบาล',
    },
  ];

  for (const unit of generalUnits) {
    const { id, ...rest } = unit;
    try {
      await setDoc(doc(db, 'equipment', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `equipment/${id}`);
    }
  }

  // Create initial PM cleaning plans for general AC units
  const generalPmPlans = [
    {
      id: 'pm-gen-ward-med1',
      serviceGroup: 'general' as const,
      buildingId: bldInpatient.id,
      buildingName: bldInpatient.name,
      floor: bldInpatient.floors[2] || 'ชั้น 3',
      departmentName: 'หอผู้ป่วยอายุรกรรมชาย 1',
      roomId: '',
      roomName: '',
      equipmentId: 'eq-gen-ward-med1',
      equipmentName: 'SRH-AC-WD01 · แอร์แขวนใต้ฝ้า หอผู้ป่วยอายุรกรรมชาย 1 (ตัวที่ 1)',
      title: 'ล้างทำความสะอาดแอร์ตามรอบ 6 เดือน (หอผู้ป่วยอายุรกรรมชาย 1)',
      frequency: 'semi_annual' as const,
      checklistSummary:
        'ถอดล้างแผ่นกรองอากาศ, ล้างคอยล์เย็น-คอยล์ร้อนด้วยน้ำแรงดัน, เป่าท่อน้ำทิ้ง, วัดกระแสไฟและแรงดันน้ำยา',
      dueDate: addDaysIso(today, 7),
      assignedTo: 'ทีมช่างแอร์ทั่วไป · กลุ่มงานวิศวกรรม',
      status: 'scheduled' as const,
      completedDate: '',
      completedBy: '',
      resultNotes: '',
      vendorId: generalVendorId,
      vendorName: generalVendorName,
      serviceCost: 900,
    },
    {
      id: 'pm-gen-opd-med3',
      serviceGroup: 'general' as const,
      buildingId: bldOpd.id,
      buildingName: bldOpd.name,
      floor: bldOpd.floors[1] || 'ชั้น 2',
      departmentName: 'คลินิกอายุรกรรมผู้ป่วยนอก (ห้องตรวจ 3)',
      roomId: '',
      roomName: '',
      equipmentId: 'eq-gen-opd-med3',
      equipmentName: 'SRH-AC-OPD03 · แอร์ฝังฝ้า 4 ทิศทาง ห้องตรวจอายุรกรรม 3',
      title: 'ล้างแอร์ฝังฝ้าและตรวจเช็กปั๊มน้ำทิ้ง (ห้องตรวจอายุรกรรม 3)',
      frequency: 'quarterly' as const,
      checklistSummary:
        'ถอดหน้ากากล้างฟิลเตอร์, ล้างถาดน้ำทิ้งและปั๊มเดรน, ตรวจวัดอุณหภูมิลมส่งและกระแสคอมเพรสเซอร์',
      dueDate: addDaysIso(today, 2),
      assignedTo: 'ทีมช่างแอร์ทั่วไป · กลุ่มงานวิศวกรรม',
      status: 'scheduled' as const,
      completedDate: '',
      completedBy: '',
      resultNotes: '',
      vendorId: generalVendorId,
      vendorName: generalVendorName,
      serviceCost: 1100,
    },
  ];

  for (const pm of generalPmPlans) {
    const { id, ...rest } = pm;
    try {
      await setDoc(doc(db, 'pmPlans', id), {
        hospitalId: HOSPITAL_ID,
        ...rest,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `pmPlans/${id}`);
    }
  }
}

