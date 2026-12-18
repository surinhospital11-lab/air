import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { HOSPITAL_ID, type PressureMode, type RoomType } from '../types/hvac';

export const AIRBORN_VENDOR_ID = 'vnd-airborn-eng';
export const AIRBORN_VENDOR_NAME = 'บริษัท แอร์บอร์น เอ็นจิเนียริ่ง จำกัด';

const resolveAssetUrl = (fileName: string) =>
  `${import.meta.env.BASE_URL}assets/aistudio/${fileName}`;

export interface AirbornPmContractDoc {
  id: string;
  quotationNo: string;
  quotationDate: string;
  shortTitle: string;
  department: string;
  buildingId: string;
  buildingName: string;
  floor: string;
  primaryRoomId: string;
  primaryRoomName: string;
  primaryEquipmentId: string;
  primaryEquipmentLabel: string;
  equipmentSpec: string;
  pricePreVat: number;
  vat7: number;
  totalPerRound: number;
  torBudget: number;
  paymentTerms: string;
  scheduleWeekNote: string;
  roundsDates: [string, string, string, string];
  roundFilterSpecs: [string, string, string, string];
  pdfUrl: string;
  fileName: string;
}

export const AIRBORN_PM_2570_DOCS: AirbornPmContractDoc[] = [
  {
    id: 'qt2610241',
    quotationNo: 'ABE-S-QT2610241',
    quotationDate: '2026-02-10',
    shortTitle: 'ห้องส่องกล้องความดันลบ (Endoscope)',
    department: 'ศูนย์ส่องกล้อง',
    buildingId: 'bld-srh-endo',
    buildingName: 'ศูนย์ส่องกล้อง (Endoscope)',
    floor: 'ชั้น 1',
    primaryRoomId: 'room-abe-endo-01',
    primaryRoomName: 'ห้องส่องกล้องความดันลบ (Endoscope)',
    primaryEquipmentId: 'eq-abe-endo-01',
    primaryEquipmentLabel: 'SRH-ABE-ENDO1 · AHU 1,400 cfm + CDU 30,000 BTU (2 ชุด) + EXF 250 cfm',
    equipmentSpec: 'AHU 1,400 cfm (1), CDU 30,000 BTU (2), EXF 250 cfm (1)',
    pricePreVat: 38752,
    vat7: 2712.64,
    totalPerRound: 41464.64,
    torBudget: 155000,
    paymentTerms: '4 งวด/ปี (งวดละ 41,464.64 บาท รวม VAT)',
    scheduleWeekNote: 'สัปดาห์ที่ 4 (พ.ย. 69, ก.พ. 70, พ.ค. 70, ส.ค. 70)',
    roundsDates: ['2026-11-25', '2027-02-24', '2027-05-26', '2027-08-25'],
    roundFilterSpecs: [
      'เปลี่ยน Pre Filter 24"x24"x2" (1 ชิ้น) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter 24"x24"x2" (1), Medium Filter 24"x24"x4" (1) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter 24"x24"x2" (1 ชิ้น) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre (1), Medium (1), HEPA 24"x24"x12" (1) · Air flow / Pressure / Temp & RH / HEPA Leak / Dust count',
    ],
    pdfUrl: resolveAssetUrl('10-241___________________PM______Endoscope_________1_6c2524cf.pdf'),
    fileName: '10-241 โรงพยาบาลสุรินทร์ PM ห้อง Endoscope ครั้งที่1.pdf',
  },
  {
    id: 'qt2610242',
    quotationNo: 'ABE-S-QT2610242',
    quotationDate: '2026-02-10',
    shortTitle: 'แผนกจ่ายกลาง CSSD 4 Zone (ห้องล้าง/นึ่งฆ่าเชื้อ-บรรจุ-จัดเก็บ)',
    department: 'งานจ่ายกลาง (CSSD)',
    buildingId: 'bld-srh-cssd',
    buildingName: 'อาคารงานจ่ายกลาง (CSSD)',
    floor: 'ชั้น 1',
    primaryRoomId: 'room-abe-cssd-z1',
    primaryRoomName: 'แผนกจ่ายกลาง CSSD Zone 1 (ห้องเครื่องล้างและนึ่งฆ่าเชื้อ)',
    primaryEquipmentId: 'eq-abe-cssd-z1',
    primaryEquipmentLabel: 'SRH-ABE-CSSD1 · ระบบปรับอากาศ CSSD 4 Zone (AHU 4 ชุด + CDU 8 ชุด + EXF 1 ชุด)',
    equipmentSpec: 'Zone 1–4: AHU 6,300/4,300/2,900/4,000 cfm, CDU 8 ชุด, EXF 1 ชุด',
    pricePreVat: 112500,
    vat7: 7875,
    totalPerRound: 120375,
    torBudget: 480000,
    paymentTerms: '4 งวด/ปี (งวดละ 120,375.00 บาท รวม VAT)',
    scheduleWeekNote: 'สัปดาห์ที่ 4 (พ.ย. 69, ก.พ. 70, พ.ค. 70, ส.ค. 70)',
    roundsDates: ['2026-11-25', '2027-02-24', '2027-05-26', '2027-08-25'],
    roundFilterSpecs: [
      'เปลี่ยน Pre Filter ครบ 4 Zone (24"x24"x2" 9 ชิ้น, 24"x12"x2" 6 ชิ้น) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter (15 ชิ้น) + Medium Filter ครบ 4 Zone (24"x24"x4" 9 ชิ้น, 24"x12"x4" 6 ชิ้น) · ทดสอบลม/แรงดัน',
      'เปลี่ยน Pre Filter ครบ 4 Zone (24"x24"x2" 9 ชิ้น, 24"x12"x2" 6 ชิ้น) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter (15 ชิ้น) + Medium Filter ครบ 4 Zone (15 ชิ้น) · Air flow / Pressure / Temp & RH test ครบ Zone 1-4',
    ],
    pdfUrl: resolveAssetUrl('10-242___________________PM______CSSD_________1_adb18787.pdf'),
    fileName: '10-242 โรงพยาบาลสุรินทร์ PM แผนก CSSD ครั้งที่1.pdf',
  },
  {
    id: 'qt2610243',
    quotationNo: 'ABE-S-QT2610243',
    quotationDate: '2026-02-10',
    shortTitle: 'แผนก ICU Negative 1–3 (Cohort Ward / ICU Covid 1–3)',
    department: 'หอผู้ป่วยอายุรกรรม',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    primaryRoomId: 'room-abe-icucovid-01',
    primaryRoomName: 'ห้องแยกความดันลบ ICU Negative 1 (Cohort Ward 1)',
    primaryEquipmentId: 'eq-abe-icucovid-01',
    primaryEquipmentLabel: 'SRH-ABE-ICUC1 · AHU + CDU 136,000 BTU + EXF Filter (รวม 3 ห้อง)',
    equipmentSpec: '3 ห้อง: AHU (3), CDU 136,000 BTU (3), Exhaust fan filter (3)',
    pricePreVat: 71250,
    vat7: 4987.5,
    totalPerRound: 76237.5,
    torBudget: 290000,
    paymentTerms: '4 งวด/ปี (งวดละ 76,237.50 บาท รวม VAT)',
    scheduleWeekNote: 'สัปดาห์ที่ 4 (พ.ย. 69, ก.พ. 70, พ.ค. 70, ส.ค. 70)',
    roundsDates: ['2026-11-25', '2027-02-24', '2027-05-26', '2027-08-25'],
    roundFilterSpecs: [
      'เปลี่ยน Pre Filter 24"x24"x2" ห้องละ 2 ชิ้น (รวม 6 ชิ้น) · Air flow / Pressure / Temp & RH test ครบ 3 ห้อง',
      'เปลี่ยน Pre (6 ชิ้น) + Medium Filter 24"x24"x4" ห้องละ 2 ชิ้น (รวม 6 ชิ้น) · ทดสอบลม/แรงดัน/Temp&RH',
      'เปลี่ยน Pre Filter 24"x24"x2" ห้องละ 2 ชิ้น (รวม 6 ชิ้น) · Air flow / Pressure / Temp & RH test ครบ 3 ห้อง',
      'เปลี่ยน Pre (6), Medium (6), HEPA 24"x24"x12" ห้องละ 2 ชิ้น (รวม 6) · Air flow / Pressure / Temp & RH / HEPA Leak test',
    ],
    pdfUrl: resolveAssetUrl('10-243___________________PM______ICU_Negative_________1_e422eebf.pdf'),
    fileName: '10-243 โรงพยาบาลสุรินทร์ PM แผนก ICU Negative ครั้งที่1.pdf',
  },
  {
    id: 'qt2610244',
    quotationNo: 'ABE-S-QT2610244',
    quotationDate: '2026-02-10',
    shortTitle: 'ห้องแยกโรคความดันลบ ER AIIR',
    department: 'หอผู้ป่วยอุบัติเหตุและฉุกเฉิน',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 1',
    primaryRoomId: 'room-abe-er-aiir',
    primaryRoomName: 'ห้องแยกความดันลบ ER AIIR (อุบัติเหตุและฉุกเฉิน)',
    primaryEquipmentId: 'eq-abe-er-aiir',
    primaryEquipmentLabel: 'SRH-ABE-ERAIIR · AHU + CDU 120,000 BTU + Exhaust fan filter',
    equipmentSpec: 'AHU (1), CDU 120,000 BTU (1), Exhaust fan filter (1)',
    pricePreVat: 38750,
    vat7: 2712.5,
    totalPerRound: 41462.5,
    torBudget: 400000,
    paymentTerms: '4 งวด/ปี (งวดละ 41,462.50 บาท รวม VAT)',
    scheduleWeekNote: 'สัปดาห์ที่ 4 (พ.ย. 69, ก.พ. 70, พ.ค. 70, ส.ค. 70)',
    roundsDates: ['2026-11-25', '2027-02-24', '2027-05-26', '2027-08-25'],
    roundFilterSpecs: [
      'เปลี่ยน Pre Filter 24"x24"x2" (2 ชิ้น) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter 24"x24"x2" (2), Medium Filter 24"x24"x4" (2) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter 24"x24"x2" (2 ชิ้น) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre (2), Medium (2), HEPA 24"x24"x12" (2) · Air flow / Pressure / Temp & RH / HEPA Leak test',
    ],
    pdfUrl: resolveAssetUrl('10-244___________________PM_____________ER_________e4e96f1f.pdf'),
    fileName: '10-244 โรงพยาบาลสุรินทร์ PM ห้อง แยกโรค ER ครั้งที่1.pdf',
  },
  {
    id: 'qt2610245',
    quotationNo: 'ABE-S-QT2610245',
    quotationDate: '2026-02-10',
    shortTitle: 'ห้องแยกโรคความดันลบ 1 — ICU AIIR ห้องที่ 1 (B7)',
    department: 'หอผู้ป่วยอายุรกรรม',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    primaryRoomId: 'room-abe-icu-b7',
    primaryRoomName: 'ห้องแยกโรคความดันลบ 1 — ICU AIIR ห้องที่ 1 (B7)',
    primaryEquipmentId: 'eq-abe-icu-b7',
    primaryEquipmentLabel: 'SRH-ABE-ICUB7 · AHU + CDU 120,000 BTU + Exhaust fan filter',
    equipmentSpec: 'AHU (1), CDU 120,000 BTU (1), Exhaust fan filter (1)',
    pricePreVat: 36215,
    vat7: 2535.05,
    totalPerRound: 38750.05,
    torBudget: 155000,
    paymentTerms: '4 งวด/ปี (งวดละ 38,750.05 บาท รวม VAT)',
    scheduleWeekNote: 'สัปดาห์ที่ 4 (พ.ย. 69, ก.พ. 70, พ.ค. 70, ส.ค. 70)',
    roundsDates: ['2026-11-25', '2027-02-24', '2027-05-26', '2027-08-25'],
    roundFilterSpecs: [
      'เปลี่ยน Pre Filter 24"x24"x2" (2 ชิ้น) · Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter 24"x24"x2" (2), Medium Filter 24"x24"x4" (2) · Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter 24"x24"x2" (2 ชิ้น) · Pressure / Temp & RH test',
      'เปลี่ยน Pre (2), Medium (2), HEPA 24"x24"x12" (2) · Air flow / Pressure / Temp & RH / HEPA Leak test',
    ],
    pdfUrl: resolveAssetUrl('10-245___________________PM_____________1_________1ed4dafe.pdf'),
    fileName: '10-245 โรงพยาบาลสุรินทร์ PM ห้อง แยกโรค 1 ครั้งที่1.pdf',
  },
  {
    id: 'qt2610246',
    quotationNo: 'ABE-S-QT2610246',
    quotationDate: '2026-02-10',
    shortTitle: 'ห้องแยกโรคความดันลบ 2 — ICU AIIR ห้องที่ 2 (B8)',
    department: 'หอผู้ป่วยอายุรกรรม',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    primaryRoomId: 'room-abe-icu-b8',
    primaryRoomName: 'ห้องแยกโรคความดันลบ 2 — ICU AIIR ห้องที่ 2 (B8)',
    primaryEquipmentId: 'eq-abe-icu-b8',
    primaryEquipmentLabel: 'SRH-ABE-ICUB8 · AHU + CDU 120,000 BTU + Exhaust fan filter',
    equipmentSpec: 'AHU (1), CDU 120,000 BTU (1), Exhaust fan filter (1)',
    pricePreVat: 38750,
    vat7: 2712.5,
    totalPerRound: 41462.5,
    torBudget: 155000,
    paymentTerms: '4 งวด/ปี (งวดละ 41,462.50 บาท รวม VAT)',
    scheduleWeekNote: 'สัปดาห์ที่ 4 (พ.ย. 69, ก.พ. 70, พ.ค. 70, ส.ค. 70)',
    roundsDates: ['2026-11-25', '2027-02-24', '2027-05-26', '2027-08-25'],
    roundFilterSpecs: [
      'เปลี่ยน Pre Filter 24"x24"x2" (2 ชิ้น) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter 24"x24"x2" (2), Medium Filter 24"x24"x4" (2) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter 24"x24"x2" (2 ชิ้น) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre (2), Medium (2), HEPA 24"x24"x12" (2) · Air flow / Pressure / Temp & RH / HEPA Leak test',
    ],
    pdfUrl: resolveAssetUrl('10-246___________________PM_____________2_________c19c28aa.pdf'),
    fileName: '10-246 โรงพยาบาลสุรินทร์ PM ห้อง แยกโรค 2 ครั้งที่1.pdf',
  },
  {
    id: 'qt2610247',
    quotationNo: 'ABE-S-QT2610247',
    quotationDate: '2026-02-10',
    shortTitle: 'ห้องคลอดความดันลบ AIIR (Covid19 Negative Pressure)',
    department: 'ห้องคลอด (LR)',
    buildingId: 'bld-srh-04',
    buildingName: 'อาคาร 4',
    floor: 'ชั้น 1',
    primaryRoomId: 'room-abe-lr-covid',
    primaryRoomName: 'ห้องคลอดความดันลบ AIIR (Covid19 Negative Pressure)',
    primaryEquipmentId: 'eq-abe-lr-covid',
    primaryEquipmentLabel: 'SRH-ABE-LRCOV · AHU 1,500 cfm + CDU 36,000 BTU (2 ชุด) + EXF 350 cfm',
    equipmentSpec: 'AHU 1,500 cfm (1), CDU 36,000 BTU (2), EXF 350 cfm (1)',
    pricePreVat: 42056,
    vat7: 2943.92,
    totalPerRound: 44999.92,
    torBudget: 180000,
    paymentTerms: '4 งวด/ปี (งวดละ 44,999.92 บาท รวม VAT)',
    scheduleWeekNote: 'สัปดาห์ที่ 3 (พ.ย. 69, ก.พ. 70, พ.ค. 70, ส.ค. 70)',
    roundsDates: ['2026-11-18', '2027-02-17', '2027-05-19', '2027-08-18'],
    roundFilterSpecs: [
      'เปลี่ยน Pre Filter 24"x24"x2" (1), 24"x12"x2" (2) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre (1+2 ชิ้น) + Medium Filter 24"x24"x4" (1), 24"x12"x4" (1) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre Filter 24"x24"x2" (1), 24"x12"x2" (2) · Air flow / Pressure / Temp & RH test',
      'เปลี่ยน Pre (1+2), Medium (1+1), HEPA 24"x24"x12" (2) & 24"x12"x12" (1) · Air flow / Pressure / Temp & RH / HEPA Leak',
    ],
    pdfUrl: resolveAssetUrl('10-247___________________PM___________Covid_________1_60ca8c45.pdf'),
    fileName: '10-247 โรงพยาบาลสุรินทร์ PM ห้อง คลอด Covid ครั้งที่1.pdf',
  },
];

export const AIRBORN_TOTAL_PER_ROUND = AIRBORN_PM_2570_DOCS.reduce(
  (sum, d) => sum + d.totalPerRound,
  0
);
export const AIRBORN_TOTAL_ANNUAL = AIRBORN_TOTAL_PER_ROUND * 4;
export const AIRBORN_TOTAL_TOR_BUDGET = AIRBORN_PM_2570_DOCS.reduce(
  (sum, d) => sum + d.torBudget,
  0
);

export const AIRBORN_PM_PLAN_IDS: string[] = AIRBORN_PM_2570_DOCS.flatMap((docItem) =>
  [1, 2, 3, 4].map((round) => `pm-abe-${docItem.id}-r${round}`)
);

interface BuildingSeedRow {
  id: string;
  code: string;
  name: string;
  zone: string;
  totalFloors: number;
  floors: string[];
  notes: string;
}

const AIRBORN_BUILDINGS: BuildingSeedRow[] = [
  {
    id: 'bld-srh-14-2',
    code: 'BLD-14-2',
    name: 'อาคาร 14/2',
    zone: 'ER AIIR · ICU AIIR B7/B8 · Cohort Ward ICU Negative 1-3',
    totalFloors: 4,
    floors: ['ชั้น 1', 'ชั้น 2', 'ชั้น 3', 'ชั้น 4'],
    notes: 'สถานที่ส่งมอบพัสดุ PM งบฯ 2570 (QT2610243–QT2610246) ดูแลโดย บจก. แอร์บอร์น เอ็นจิเนียริ่ง',
  },
  {
    id: 'bld-srh-04',
    code: 'BLD-04',
    name: 'อาคาร 4',
    zone: 'ห้องคลอดความดันลบ AIIR (Covid19 Negative Pressure)',
    totalFloors: 4,
    floors: ['ชั้น 1', 'ชั้น 2', 'ชั้น 3', 'ชั้น 4'],
    notes: 'สถานที่ส่งมอบพัสดุ PM งบฯ 2570 ห้องคลอดความดันลบ ชั้น 1 (QT2610247)',
  },
  {
    id: 'bld-srh-cssd',
    code: 'BLD-CSSD',
    name: 'อาคารงานจ่ายกลาง (CSSD)',
    zone: 'แผนกจ่ายกลาง CSSD 4 Zone (ห้องล้าง/นึ่งฆ่าเชื้อ-บรรจุ-จัดเก็บ)',
    totalFloors: 2,
    floors: ['ชั้น 1', 'ชั้น 2'],
    notes: 'สถานที่ส่งมอบพัสดุ PM งบฯ 2570 งานจ่ายกลาง CSSD 4 Zone (QT2610242)',
  },
  {
    id: 'bld-srh-endo',
    code: 'BLD-ENDO',
    name: 'ศูนย์ส่องกล้อง (Endoscope)',
    zone: 'ศูนย์ส่องกล้อง ห้องส่องกล้องความดันลบ',
    totalFloors: 2,
    floors: ['ชั้น 1', 'ชั้น 2'],
    notes: 'สถานที่ส่งมอบพัสดุ PM งบฯ 2570 ศูนย์ส่องกล้อง (QT2610241)',
  },
];

interface RoomSeedRow {
  id: string;
  code: string;
  name: string;
  buildingId: string;
  building: string;
  floor: string;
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
}

const AIRBORN_ROOMS: RoomSeedRow[] = [
  {
    id: 'room-abe-endo-01',
    code: 'ENDO-NP01',
    name: 'ห้องส่องกล้องความดันลบ (Endoscope)',
    buildingId: 'bld-srh-endo',
    building: 'ศูนย์ส่องกล้อง (Endoscope)',
    floor: 'ชั้น 1',
    roomType: 'NEGATIVE_PRESSURE',
    pressureMode: 'negative',
    tempMin: 20,
    tempMax: 24,
    rhMin: 45,
    rhMax: 60,
    pressureMin: -15,
    pressureMax: -5,
    targetAch: 12,
    iotNodeId: 'SRH-ABE-ENDO1',
  },
  {
    id: 'room-abe-cssd-z1',
    code: 'CSSD-Z1',
    name: 'แผนกจ่ายกลาง CSSD Zone 1 (ห้องเครื่องล้างและนึ่งฆ่าเชื้อ)',
    buildingId: 'bld-srh-cssd',
    building: 'อาคารงานจ่ายกลาง (CSSD)',
    floor: 'ชั้น 1',
    roomType: 'CLEANROOM',
    pressureMode: 'negative',
    tempMin: 18,
    tempMax: 23,
    rhMin: 30,
    rhMax: 60,
    pressureMin: -10,
    pressureMax: -2.5,
    targetAch: 10,
    iotNodeId: 'SRH-ABE-CSSD1',
  },
  {
    id: 'room-abe-cssd-z2',
    code: 'CSSD-Z2',
    name: 'แผนกจ่ายกลาง CSSD Zone 2 (ห้องบรรจุอุปกรณ์ผ่าตัด)',
    buildingId: 'bld-srh-cssd',
    building: 'อาคารงานจ่ายกลาง (CSSD)',
    floor: 'ชั้น 1',
    roomType: 'CLEANROOM',
    pressureMode: 'positive',
    tempMin: 18,
    tempMax: 23,
    rhMin: 30,
    rhMax: 60,
    pressureMin: 2.5,
    pressureMax: 15,
    targetAch: 10,
    iotNodeId: 'SRH-ABE-CSSD2',
  },
  {
    id: 'room-abe-cssd-z3',
    code: 'CSSD-Z3',
    name: 'แผนกจ่ายกลาง CSSD Zone 3 (ห้องเตรียมและตรวจสอบ)',
    buildingId: 'bld-srh-cssd',
    building: 'อาคารงานจ่ายกลาง (CSSD)',
    floor: 'ชั้น 1',
    roomType: 'CLEANROOM',
    pressureMode: 'positive',
    tempMin: 18,
    tempMax: 23,
    rhMin: 30,
    rhMax: 60,
    pressureMin: 2.5,
    pressureMax: 15,
    targetAch: 10,
    iotNodeId: 'SRH-ABE-CSSD3',
  },
  {
    id: 'room-abe-cssd-z4',
    code: 'CSSD-Z4',
    name: 'แผนกจ่ายกลาง CSSD Zone 4 (ห้องจัดเก็บอุปกรณ์ปราศจากเชื้อ)',
    buildingId: 'bld-srh-cssd',
    building: 'อาคารงานจ่ายกลาง (CSSD)',
    floor: 'ชั้น 1',
    roomType: 'CLEANROOM',
    pressureMode: 'positive',
    tempMin: 18,
    tempMax: 23,
    rhMin: 30,
    rhMax: 60,
    pressureMin: 2.5,
    pressureMax: 15,
    targetAch: 10,
    iotNodeId: 'SRH-ABE-CSSD4',
  },
  {
    id: 'room-abe-icucovid-01',
    code: 'ICUNEG-01',
    name: 'ห้องแยกความดันลบ ICU Negative 1 (Cohort Ward 1)',
    buildingId: 'bld-srh-14-2',
    building: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomType: 'NEGATIVE_PRESSURE',
    pressureMode: 'negative',
    tempMin: 21,
    tempMax: 24,
    rhMin: 45,
    rhMax: 60,
    pressureMin: -15,
    pressureMax: -2.5,
    targetAch: 12,
    iotNodeId: 'SRH-ABE-ICUC1',
  },
  {
    id: 'room-abe-icucovid-02',
    code: 'ICUNEG-02',
    name: 'ห้องแยกความดันลบ ICU Negative 2 (Cohort Ward 2)',
    buildingId: 'bld-srh-14-2',
    building: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomType: 'NEGATIVE_PRESSURE',
    pressureMode: 'negative',
    tempMin: 21,
    tempMax: 24,
    rhMin: 45,
    rhMax: 60,
    pressureMin: -15,
    pressureMax: -2.5,
    targetAch: 12,
    iotNodeId: 'SRH-ABE-ICUC2',
  },
  {
    id: 'room-abe-icucovid-03',
    code: 'ICUNEG-03',
    name: 'ห้องแยกความดันลบ ICU Negative 3 (Cohort Ward 3)',
    buildingId: 'bld-srh-14-2',
    building: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomType: 'NEGATIVE_PRESSURE',
    pressureMode: 'negative',
    tempMin: 21,
    tempMax: 24,
    rhMin: 45,
    rhMax: 60,
    pressureMin: -15,
    pressureMax: -2.5,
    targetAch: 12,
    iotNodeId: 'SRH-ABE-ICUC3',
  },
  {
    id: 'room-abe-er-aiir',
    code: 'ER-AIIR01',
    name: 'ห้องแยกความดันลบ ER AIIR (อุบัติเหตุและฉุกเฉิน)',
    buildingId: 'bld-srh-14-2',
    building: 'อาคาร 14/2',
    floor: 'ชั้น 1',
    roomType: 'NEGATIVE_PRESSURE',
    pressureMode: 'negative',
    tempMin: 21,
    tempMax: 24,
    rhMin: 45,
    rhMax: 60,
    pressureMin: -15,
    pressureMax: -2.5,
    targetAch: 12,
    iotNodeId: 'SRH-ABE-ERAIIR',
  },
  {
    id: 'room-abe-icu-b7',
    code: 'ICU-AIIR-B7',
    name: 'ห้องแยกโรคความดันลบ 1 — ICU AIIR ห้องที่ 1 (B7)',
    buildingId: 'bld-srh-14-2',
    building: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomType: 'NEGATIVE_PRESSURE',
    pressureMode: 'negative',
    tempMin: 21,
    tempMax: 24,
    rhMin: 45,
    rhMax: 60,
    pressureMin: -15,
    pressureMax: -2.5,
    targetAch: 12,
    iotNodeId: 'SRH-ABE-ICUB7',
  },
  {
    id: 'room-abe-icu-b8',
    code: 'ICU-AIIR-B8',
    name: 'ห้องแยกโรคความดันลบ 2 — ICU AIIR ห้องที่ 2 (B8)',
    buildingId: 'bld-srh-14-2',
    building: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomType: 'NEGATIVE_PRESSURE',
    pressureMode: 'negative',
    tempMin: 21,
    tempMax: 24,
    rhMin: 45,
    rhMax: 60,
    pressureMin: -15,
    pressureMax: -2.5,
    targetAch: 12,
    iotNodeId: 'SRH-ABE-ICUB8',
  },
  {
    id: 'room-abe-lr-covid',
    code: 'LR-COVID-NP',
    name: 'ห้องคลอดความดันลบ AIIR (Covid19 Negative Pressure)',
    buildingId: 'bld-srh-04',
    building: 'อาคาร 4',
    floor: 'ชั้น 1',
    roomType: 'NEGATIVE_PRESSURE',
    pressureMode: 'negative',
    tempMin: 21,
    tempMax: 24,
    rhMin: 45,
    rhMax: 60,
    pressureMin: -15,
    pressureMax: -2.5,
    targetAch: 12,
    iotNodeId: 'SRH-ABE-LRCOV',
  },
];

interface EquipmentSeedRow {
  id: string;
  buildingId: string;
  buildingName: string;
  floor: string;
  roomId: string;
  roomName: string;
  assetCode: string;
  durableGoodsNo: string;
  name: string;
  brand: string;
  model: string;
  location: string;
  cleaningCostPerCycle: number;
  notes: string;
}

const AIRBORN_EQUIPMENT: EquipmentSeedRow[] = [
  {
    id: 'eq-abe-endo-01',
    buildingId: 'bld-srh-endo',
    buildingName: 'ศูนย์ส่องกล้อง (Endoscope)',
    floor: 'ชั้น 1',
    roomId: 'room-abe-endo-01',
    roomName: 'ห้องส่องกล้องความดันลบ (Endoscope)',
    assetCode: 'SRH-ABE-ENDO1',
    durableGoodsNo: 'QT2610241',
    name: 'ชุดระบบปรับอากาศห้องส่องกล้อง AHU 1,400 cfm + CDU 30,000 BTU (2 ชุด) + EXF 250 cfm',
    brand: 'Airborn Engineering',
    model: 'AHU 1,400 cfm + CDU 30k BTU x2 + EXF 250 cfm',
    location: 'ศูนย์ส่องกล้อง ชั้น 1 ห้องส่องกล้องความดันลบ',
    cleaningCostPerCycle: 41464.64,
    notes: 'QT2610241 · Pre 24"x24"x2"(1), Med 24"x24"x4"(1), HEPA 24"x24"x12"(1) · PM 4 ครั้ง/ปี งบ TOR 155,000 บ.',
  },
  {
    id: 'eq-abe-cssd-z1',
    buildingId: 'bld-srh-cssd',
    buildingName: 'อาคารงานจ่ายกลาง (CSSD)',
    floor: 'ชั้น 1',
    roomId: 'room-abe-cssd-z1',
    roomName: 'แผนกจ่ายกลาง CSSD Zone 1 (ห้องเครื่องล้างและนึ่งฆ่าเชื้อ)',
    assetCode: 'SRH-ABE-CSSD1',
    durableGoodsNo: 'QT2610242-Z1',
    name: 'ชุดปรับอากาศ CSSD Zone 1: AHU 6,300 cfm (1) + CDU 120,000 BTU (2)',
    brand: 'Airborn Engineering',
    model: 'AHU 6,300 cfm + CDU 120,000 BTU x2',
    location: 'อาคารงานจ่ายกลาง (CSSD) ชั้น 1 Zone 1',
    cleaningCostPerCycle: 30093.75,
    notes: 'QT2610242 (ส่วนแบ่ง 1/4 ของงวด 120,375 บ.) · Pre 24"x24"x2"(4), Med 24"x24"x4"(4)',
  },
  {
    id: 'eq-abe-cssd-z2',
    buildingId: 'bld-srh-cssd',
    buildingName: 'อาคารงานจ่ายกลาง (CSSD)',
    floor: 'ชั้น 1',
    roomId: 'room-abe-cssd-z2',
    roomName: 'แผนกจ่ายกลาง CSSD Zone 2 (ห้องบรรจุอุปกรณ์ผ่าตัด)',
    assetCode: 'SRH-ABE-CSSD2',
    durableGoodsNo: 'QT2610242-Z2',
    name: 'ชุดปรับอากาศ CSSD Zone 2: AHU 4,300 cfm (1) + CDU 100,000 BTU (2)',
    brand: 'Airborn Engineering',
    model: 'AHU 4,300 cfm + CDU 100,000 BTU x2',
    location: 'อาคารงานจ่ายกลาง (CSSD) ชั้น 1 Zone 2',
    cleaningCostPerCycle: 30093.75,
    notes: 'QT2610242 (ส่วนแบ่ง 1/4 ของงวด 120,375 บ.) · Pre 24x24(2)+24x12(2), Med 24x24(2)+24x12(2)',
  },
  {
    id: 'eq-abe-cssd-z3',
    buildingId: 'bld-srh-cssd',
    buildingName: 'อาคารงานจ่ายกลาง (CSSD)',
    floor: 'ชั้น 1',
    roomId: 'room-abe-cssd-z3',
    roomName: 'แผนกจ่ายกลาง CSSD Zone 3 (ห้องเตรียมและตรวจสอบ)',
    assetCode: 'SRH-ABE-CSSD3',
    durableGoodsNo: 'QT2610242-Z3',
    name: 'ชุดปรับอากาศ CSSD Zone 3: AHU 2,900 cfm (1) + CDU 60,000 BTU (2)',
    brand: 'Airborn Engineering',
    model: 'AHU 2,900 cfm + CDU 60,000 BTU x2',
    location: 'อาคารงานจ่ายกลาง (CSSD) ชั้น 1 Zone 3',
    cleaningCostPerCycle: 30093.75,
    notes: 'QT2610242 (ส่วนแบ่ง 1/4 ของงวด 120,375 บ.) · Pre 24x24(1)+24x12(2), Med 24x24(1)+24x12(2)',
  },
  {
    id: 'eq-abe-cssd-z4',
    buildingId: 'bld-srh-cssd',
    buildingName: 'อาคารงานจ่ายกลาง (CSSD)',
    floor: 'ชั้น 1',
    roomId: 'room-abe-cssd-z4',
    roomName: 'แผนกจ่ายกลาง CSSD Zone 4 (ห้องจัดเก็บอุปกรณ์ปราศจากเชื้อ)',
    assetCode: 'SRH-ABE-CSSD4',
    durableGoodsNo: 'QT2610242-Z4',
    name: 'ชุดปรับอากาศ CSSD Zone 4: AHU 4,000 cfm (1) + CDU 100,000 BTU (2) + EXF (1)',
    brand: 'Airborn Engineering',
    model: 'AHU 4,000 cfm + CDU 100,000 BTU x2 + EXF',
    location: 'อาคารงานจ่ายกลาง (CSSD) ชั้น 1 Zone 4',
    cleaningCostPerCycle: 30093.75,
    notes: 'QT2610242 (ส่วนแบ่ง 1/4 ของงวด 120,375 บ.) · Pre 24x24(2)+24x12(2), Med 24x24(2)+24x12(2)',
  },
  {
    id: 'eq-abe-icucovid-01',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomId: 'room-abe-icucovid-01',
    roomName: 'ห้องแยกความดันลบ ICU Negative 1 (Cohort Ward 1)',
    assetCode: 'SRH-ABE-ICUC1',
    durableGoodsNo: 'QT2610243-1',
    name: 'ชุดปรับอากาศ ICU Negative 1: AHU (1) + CDU 136,000 BTU (1) + Exhaust fan filter (1)',
    brand: 'Airborn Engineering',
    model: 'AHU + CDU 136,000 BTU + EXF Filter',
    location: 'อาคาร 14/2 ชั้น 2 Cohort Ward 1 (ICU Covid 1)',
    cleaningCostPerCycle: 25412.5,
    notes: 'QT2610243 · 23,750 + VAT 7% = 25,412.50 บ./รอบ · Pre(2), Med(2), HEPA(2)',
  },
  {
    id: 'eq-abe-icucovid-02',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomId: 'room-abe-icucovid-02',
    roomName: 'ห้องแยกความดันลบ ICU Negative 2 (Cohort Ward 2)',
    assetCode: 'SRH-ABE-ICUC2',
    durableGoodsNo: 'QT2610243-2',
    name: 'ชุดปรับอากาศ ICU Negative 2: AHU (1) + CDU 136,000 BTU (1) + Exhaust fan filter (1)',
    brand: 'Airborn Engineering',
    model: 'AHU + CDU 136,000 BTU + EXF Filter',
    location: 'อาคาร 14/2 ชั้น 2 Cohort Ward 2 (ICU Covid 2)',
    cleaningCostPerCycle: 25412.5,
    notes: 'QT2610243 · 23,750 + VAT 7% = 25,412.50 บ./รอบ · Pre(2), Med(2), HEPA(2)',
  },
  {
    id: 'eq-abe-icucovid-03',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomId: 'room-abe-icucovid-03',
    roomName: 'ห้องแยกความดันลบ ICU Negative 3 (Cohort Ward 3)',
    assetCode: 'SRH-ABE-ICUC3',
    durableGoodsNo: 'QT2610243-3',
    name: 'ชุดปรับอากาศ ICU Negative 3: AHU (1) + CDU 136,000 BTU (1) + Exhaust fan filter (1)',
    brand: 'Airborn Engineering',
    model: 'AHU + CDU 136,000 BTU + EXF Filter',
    location: 'อาคาร 14/2 ชั้น 2 Cohort Ward 3 (ICU Covid 3)',
    cleaningCostPerCycle: 25412.5,
    notes: 'QT2610243 · 23,750 + VAT 7% = 25,412.50 บ./รอบ · Pre(2), Med(2), HEPA(2)',
  },
  {
    id: 'eq-abe-er-aiir',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 1',
    roomId: 'room-abe-er-aiir',
    roomName: 'ห้องแยกความดันลบ ER AIIR (อุบัติเหตุและฉุกเฉิน)',
    assetCode: 'SRH-ABE-ERAIIR',
    durableGoodsNo: 'QT2610244',
    name: 'ชุดปรับอากาศ ER AIIR: AHU (1) + CDU 120,000 BTU (1) + Exhaust fan filter (1)',
    brand: 'Airborn Engineering',
    model: 'AHU + CDU 120,000 BTU + EXF Filter',
    location: 'อาคาร 14/2 ชั้น 1 ห้องแยกความดันลบ ER AIIR',
    cleaningCostPerCycle: 41462.5,
    notes: 'QT2610244 · Pre 24"x24"x2"(2), Med 24"x24"x4"(2), HEPA 24"x24"x12"(2) · PM 4 ครั้ง/ปี',
  },
  {
    id: 'eq-abe-icu-b7',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomId: 'room-abe-icu-b7',
    roomName: 'ห้องแยกโรคความดันลบ 1 — ICU AIIR ห้องที่ 1 (B7)',
    assetCode: 'SRH-ABE-ICUB7',
    durableGoodsNo: 'QT2610245',
    name: 'ชุดปรับอากาศ ICU AIIR ห้องที่ 1 (B7): AHU (1) + CDU 120,000 BTU (1) + EXF Filter (1)',
    brand: 'Airborn Engineering',
    model: 'AHU + CDU 120,000 BTU + EXF Filter',
    location: 'อาคาร 14/2 ชั้น 2 ห้องแยกโรคความดันลบ 1 (B7)',
    cleaningCostPerCycle: 38750.05,
    notes: 'QT2610245 · Pre 24"x24"x2"(2), Med 24"x24"x4"(2), HEPA 24"x24"x12"(2) · งบ TOR 155,000 บ.',
  },
  {
    id: 'eq-abe-icu-b8',
    buildingId: 'bld-srh-14-2',
    buildingName: 'อาคาร 14/2',
    floor: 'ชั้น 2',
    roomId: 'room-abe-icu-b8',
    roomName: 'ห้องแยกโรคความดันลบ 2 — ICU AIIR ห้องที่ 2 (B8)',
    assetCode: 'SRH-ABE-ICUB8',
    durableGoodsNo: 'QT2610246',
    name: 'ชุดปรับอากาศ ICU AIIR ห้องที่ 2 (B8): AHU (1) + CDU 120,000 BTU (1) + EXF Filter (1)',
    brand: 'Airborn Engineering',
    model: 'AHU + CDU 120,000 BTU + EXF Filter',
    location: 'อาคาร 14/2 ชั้น 2 ห้องแยกโรคความดันลบ 2 (B8)',
    cleaningCostPerCycle: 41462.5,
    notes: 'QT2610246 · Pre 24"x24"x2"(2), Med 24"x24"x4"(2), HEPA 24"x24"x12"(2) · งบ TOR 155,000 บ.',
  },
  {
    id: 'eq-abe-lr-covid',
    buildingId: 'bld-srh-04',
    buildingName: 'อาคาร 4',
    floor: 'ชั้น 1',
    roomId: 'room-abe-lr-covid',
    roomName: 'ห้องคลอดความดันลบ AIIR (Covid19 Negative Pressure)',
    assetCode: 'SRH-ABE-LRCOV',
    durableGoodsNo: 'QT2610247',
    name: 'ชุดปรับอากาศห้องคลอดความดันลบ: AHU 1,500 cfm + CDU 36,000 BTU (2) + EXF 350 cfm',
    brand: 'Airborn Engineering',
    model: 'AHU 1,500 cfm + CDU 36k BTU x2 + EXF 350 cfm',
    location: 'อาคาร 4 ชั้น 1 ห้องแยก AIIR (ห้องคลอดความดันลบ)',
    cleaningCostPerCycle: 44999.92,
    notes: 'QT2610247 · Pre(1+2), Med(1+1), HEPA(2+1) · PM 4 ครั้ง/ปี สัปดาห์ที่ 3 งบ TOR 180,000 บ.',
  },
];

const ROUND_MONTH_LABELS = [
  'พ.ย. 2569',
  'ก.พ. 2570',
  'พ.ค. 2570',
  'ส.ค. 2570',
] as const;

export interface ExistingIdsSnapshot {
  vendorIds: Set<string>;
  buildingIds: Set<string>;
  roomIds: Set<string>;
  equipmentIds: Set<string>;
  pmIds: Set<string>;
}

export interface ImportAirbornResult {
  addedVendors: number;
  addedBuildings: number;
  addedRooms: number;
  addedEquipment: number;
  addedPmPlans: number;
  skippedCount: number;
}

export async function importAirbornPm2570Data(
  uid: string,
  existing: ExistingIdsSnapshot
): Promise<ImportAirbornResult> {
  const result: ImportAirbornResult = {
    addedVendors: 0,
    addedBuildings: 0,
    addedRooms: 0,
    addedEquipment: 0,
    addedPmPlans: 0,
    skippedCount: 0,
  };

  // 1. Vendor (บจก. แอร์บอร์น เอ็นจิเนียริ่ง จำกัด)
  if (!existing.vendorIds.has(AIRBORN_VENDOR_ID)) {
    try {
      await setDoc(doc(db, 'vendors', AIRBORN_VENDOR_ID), {
        hospitalId: HOSPITAL_ID,
        code: 'VND-ABE',
        name: AIRBORN_VENDOR_NAME,
        contractNo: 'ABE-S-QT2610241-247',
        contactPerson: 'นายเจนจบ นาคนาวา',
        phone: '086-566-5482',
        serviceScope:
          'บำรุงรักษาระบบปรับอากาศห้องแยกความดันลบ ER AIIR, ICU AIIR (B7/B8), Cohort Ward (ICU Negative 1-3), ห้องคลอดความดันลบ, ศูนย์ส่องกล้อง และงานจ่ายกลาง CSSD 4 Zone (4 ครั้ง/ปี งบฯ 2570)',
        contractStart: '2026-11-01',
        contractEnd: '2027-08-31',
        status: 'active',
        notes:
          'โทร. 02-719-1114 / 02-719-0040 · นัดตรวจแก้ไขใน 3 วันทำการ · กรณีด่วน/นอกเวลา 8,500 บาท/ครั้ง · ยืนราคา 90 วัน',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.addedVendors += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `vendors/${AIRBORN_VENDOR_ID}`);
    }
  } else {
    result.skippedCount += 1;
  }

  // 2. Buildings (4 buildings)
  for (const b of AIRBORN_BUILDINGS) {
    if (existing.buildingIds.has(b.id)) {
      result.skippedCount += 1;
      continue;
    }
    try {
      await setDoc(doc(db, 'buildings', b.id), {
        hospitalId: HOSPITAL_ID,
        code: b.code,
        name: b.name,
        zone: b.zone,
        totalFloors: b.totalFloors,
        floors: b.floors,
        notes: b.notes,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.addedBuildings += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `buildings/${b.id}`);
    }
  }

  // 3. Controlled Rooms (12 rooms) — must finish before equipment & pmPlans (roomExists rule)
  for (const r of AIRBORN_ROOMS) {
    if (existing.roomIds.has(r.id)) {
      result.skippedCount += 1;
      continue;
    }
    try {
      await setDoc(doc(db, 'rooms', r.id), {
        hospitalId: HOSPITAL_ID,
        code: r.code,
        name: r.name,
        buildingId: r.buildingId,
        building: r.building,
        floor: r.floor,
        roomType: r.roomType,
        pressureMode: r.pressureMode,
        tempMin: r.tempMin,
        tempMax: r.tempMax,
        rhMin: r.rhMin,
        rhMax: r.rhMax,
        pressureMin: r.pressureMin,
        pressureMax: r.pressureMax,
        targetAch: r.targetAch,
        iotNodeId: r.iotNodeId,
        readinessStatus: 'awaiting_data',
        hasReading: false,
        latestTemp: 0,
        latestRh: 0,
        latestPressure: 0,
        latestAch: 0,
        latestInspectorName: '',
        latestCheckDate: '',
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.addedRooms += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `rooms/${r.id}`);
    }
  }

  // 4. Equipment sets (12 sets)
  for (const eq of AIRBORN_EQUIPMENT) {
    if (existing.equipmentIds.has(eq.id)) {
      result.skippedCount += 1;
      continue;
    }
    try {
      await setDoc(doc(db, 'equipment', eq.id), {
        hospitalId: HOSPITAL_ID,
        buildingId: eq.buildingId,
        buildingName: eq.buildingName,
        floor: eq.floor,
        roomId: eq.roomId,
        roomName: eq.roomName,
        assetCode: eq.assetCode,
        durableGoodsNo: eq.durableGoodsNo,
        name: eq.name,
        category: 'AHU',
        brand: eq.brand,
        model: eq.model,
        serialNumber: '',
        location: eq.location,
        installDate: '2026-11-01',
        pmCycle: 'quarterly',
        status: 'operational',
        vendorId: AIRBORN_VENDOR_ID,
        vendorName: AIRBORN_VENDOR_NAME,
        cleaningCostPerCycle: eq.cleaningCostPerCycle,
        notes: eq.notes,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      result.addedEquipment += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `equipment/${eq.id}`);
    }
  }

  // 5. Quarterly PM Plans (7 contracts × 4 rounds = 28 plans)
  for (const contract of AIRBORN_PM_2570_DOCS) {
    for (let idx = 0; idx < 4; idx += 1) {
      const round = idx + 1;
      const pmId = `pm-abe-${contract.id}-r${round}`;
      if (existing.pmIds.has(pmId)) {
        result.skippedCount += 1;
        continue;
      }
      const title = `PM ครั้งที่ ${round}/2570 (${ROUND_MONTH_LABELS[idx]}) · ${contract.shortTitle} [${contract.quotationNo}]`.slice(
        0,
        150
      );
      const checklistSummary = `ล้างแผ่นคอยล์เย็น ถาดน้ำทิ้ง ท่อน้ำทิ้ง เช็ดตัวเครื่อง AHU ตรวจ Heater ระบบไฟฟ้า ชุดควบคุม เสียง/สั่นสะเทือน · ${contract.roundFilterSpecs[idx]} · อ้างอิง ${contract.quotationNo}`.slice(
        0,
        600
      );

      try {
        await setDoc(doc(db, 'pmPlans', pmId), {
          hospitalId: HOSPITAL_ID,
          roomId: contract.primaryRoomId,
          roomName: contract.primaryRoomName.slice(0, 120),
          equipmentId: contract.primaryEquipmentId,
          equipmentName: contract.primaryEquipmentLabel.slice(0, 120),
          title,
          frequency: 'quarterly',
          checklistSummary,
          dueDate: contract.roundsDates[idx],
          assignedTo: 'บจก. แอร์บอร์น เอ็นจิเนียริ่ง (นายเจนจบ นาคนาวา)',
          status: 'scheduled',
          completedDate: '',
          completedBy: '',
          resultNotes: '',
          vendorId: AIRBORN_VENDOR_ID,
          vendorName: AIRBORN_VENDOR_NAME,
          serviceCost: contract.totalPerRound,
          createdBy: uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        result.addedPmPlans += 1;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `pmPlans/${pmId}`);
      }
    }
  }

  return result;
}
