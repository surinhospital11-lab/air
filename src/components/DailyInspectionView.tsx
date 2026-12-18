import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Radio,
  Search,
  Eye,
  X,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react';
import type { InspectionFormInput } from '../hooks/useHvacData';
import {
  buildLocationFilterOptions,
  getFloorsForBuildingSelection,
  roomMatchesLocation,
} from '../lib/filterUtils';
import {
  evaluateRoomInspection,
  extractBuildingAndFloor,
  formatPressure,
  formatThaiDate,
  PRESSURE_MODE_LABELS,
  ROOM_TYPE_LABELS,
  SHIFT_LABELS,
  todayIsoDate,
} from '../lib/validation';
import type { ControlledRoom, DailyInspection, HospitalBuilding } from '../types/hvac';

interface DailyInspectionViewProps {
  buildings: HospitalBuilding[];
  rooms: ControlledRoom[];
  inspections: DailyInspection[];
  defaultInspectorName: string;
  preselectedRoomId?: string;
  onRecordInspection: (
    input: InspectionFormInput
  ) => Promise<{ overallStatus: 'normal' | 'abnormal'; reasons: string[] }>;
}

export function DailyInspectionView({
  buildings,
  rooms,
  inspections,
  defaultInspectorName,
  preselectedRoomId,
  onRecordInspection,
}: DailyInspectionViewProps) {
  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    preselectedRoomId || rooms[0]?.id || ''
  );

  useEffect(() => {
    if (preselectedRoomId && rooms.some((r) => r.id === preselectedRoomId)) {
      setSelectedRoomId(preselectedRoomId);
    } else if (!selectedRoomId && rooms[0]) {
      setSelectedRoomId(rooms[0].id);
    }
  }, [preselectedRoomId, rooms, selectedRoomId]);

  const currentRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || rooms[0] || null,
    [rooms, selectedRoomId]
  );

  const [form, setForm] = useState<Omit<InspectionFormInput, 'roomId'>>({
    checkDate: todayIsoDate(),
    checkShift: 'morning',
    sourceType: 'manual',
    temperature: 20.5,
    humidity: 52,
    differentialPressure: 15.0,
    airChanges: 20,
    ahuStatus: 'normal',
    supplyFanStatus: 'normal',
    exhaustFanStatus: 'normal',
    preFilterStatus: 'clean',
    mediumFilterStatus: 'clean',
    hepaFilterStatus: 'clean',
    noiseVibrationStatus: 'normal',
    drainLeakStatus: 'normal',
    pressureGaugeStatus: 'normal',
    alarmSystemStatus: 'normal',
    doorSealStatus: 'normal',
    inspectorName: defaultInspectorName,
    notes: '',
  });

  // Sync sensible defaults when room changes
  useEffect(() => {
    if (!currentRoom) return;
    setForm((prev) => ({
      ...prev,
      temperature: currentRoom.hasReading
        ? currentRoom.latestTemp
        : Number(((currentRoom.tempMin + currentRoom.tempMax) / 2).toFixed(1)),
      humidity: currentRoom.hasReading
        ? currentRoom.latestRh
        : Math.round((currentRoom.rhMin + currentRoom.rhMax) / 2),
      differentialPressure: currentRoom.hasReading
        ? currentRoom.latestPressure
        : Number(((currentRoom.pressureMin + currentRoom.pressureMax) / 2).toFixed(1)),
      airChanges: currentRoom.hasReading ? currentRoom.latestAch : currentRoom.targetAch,
      inspectorName: prev.inspectorName || defaultInspectorName,
    }));
  }, [currentRoom?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const [historyFilterBuilding, setHistoryFilterBuilding] = useState<string>('all');
  const [historyFilterFloor, setHistoryFilterFloor] = useState<string>('all');
  const [historyFilterRoom, setHistoryFilterRoom] = useState<string>('all');
  const [historyFilterStatus, setHistoryFilterStatus] = useState<'all' | 'normal' | 'abnormal'>('all');
  const [historyFilterShift, setHistoryFilterShift] = useState<'all' | DailyInspection['checkShift']>('all');
  const [historyFilterSource, setHistoryFilterSource] = useState<'all' | DailyInspection['sourceType']>('all');
  const [historyDateFrom, setHistoryDateFrom] = useState<string>('');
  const [historyDateTo, setHistoryDateTo] = useState<string>('');
  const [historySearch, setHistorySearch] = useState('');
  const [detailItem, setDetailItem] = useState<DailyInspection | null>(null);

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms),
    [buildings, rooms]
  );

  const historyFloorOptions = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, historyFilterBuilding),
    [locationOptions, historyFilterBuilding]
  );

  const roomMap = useMemo(() => {
    const m = new Map<string, ControlledRoom>();
    for (const r of rooms) m.set(r.id, r);
    return m;
  }, [rooms]);

  const liveEval = useMemo(() => {
    if (!currentRoom) return null;
    return evaluateRoomInspection(currentRoom, form);
  }, [currentRoom, form]);

  const handleSimulateIotRead = () => {
    if (!currentRoom) return;
    const midTemp = (currentRoom.tempMin + currentRoom.tempMax) / 2;
    const midRh = (currentRoom.rhMin + currentRoom.rhMax) / 2;
    const midPressure = (currentRoom.pressureMin + currentRoom.pressureMax) / 2;
    const jitter = () => (Math.random() - 0.5) * 1.4;
    setForm((prev) => ({
      ...prev,
      sourceType: 'iot_sensor',
      temperature: Number((midTemp + jitter()).toFixed(1)),
      humidity: Math.round(midRh + jitter() * 2),
      differentialPressure: Number((midPressure + jitter()).toFixed(1)),
      airChanges: Math.max(currentRoom.targetAch, Math.round(currentRoom.targetAch + Math.random() * 2)),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRoom) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const result = await onRecordInspection({
        roomId: currentRoom.id,
        ...form,
      });
      if (result.overallStatus === 'abnormal') {
        setFeedback({
          type: 'warning',
          text: `บันทึกผลการตรวจ ${currentRoom.code} เรียบร้อยแล้ว — ระบบตรวจพบค่าผิดเกณฑ์และสร้างรายการแจ้งเตือน (Alarm) อัตโนมัติ`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `บันทึกผลการตรวจ ${currentRoom.code} เรียบร้อยแล้ว — สถานะห้อง: พร้อมใช้งาน`,
        });
      }
      setForm((prev) => ({ ...prev, notes: '' }));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'ไม่สามารถบันทึกผลการตรวจได้',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return inspections.filter((item) => {
      const parentRoom = roomMap.get(item.roomId);
      if (!roomMatchesLocation(parentRoom, historyFilterBuilding, historyFilterFloor)) return false;
      if (historyFilterRoom !== 'all' && item.roomId !== historyFilterRoom) return false;
      if (historyFilterStatus !== 'all' && item.overallStatus !== historyFilterStatus) return false;
      if (historyFilterShift !== 'all' && item.checkShift !== historyFilterShift) return false;
      if (historyFilterSource !== 'all' && item.sourceType !== historyFilterSource) return false;
      if (historyDateFrom && item.checkDate < historyDateFrom) return false;
      if (historyDateTo && item.checkDate > historyDateTo) return false;
      if (q) {
        return (
          item.roomName.toLowerCase().includes(q) ||
          item.inspectorName.toLowerCase().includes(q) ||
          item.checkDate.includes(q) ||
          item.abnormalReasons.toLowerCase().includes(q) ||
          item.notes.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    inspections,
    roomMap,
    historyFilterBuilding,
    historyFilterFloor,
    historyFilterRoom,
    historyFilterStatus,
    historyFilterShift,
    historyFilterSource,
    historyDateFrom,
    historyDateTo,
    historySearch,
  ]);

  const hasHistoryFilters =
    historyFilterBuilding !== 'all' ||
    historyFilterFloor !== 'all' ||
    historyFilterRoom !== 'all' ||
    historyFilterStatus !== 'all' ||
    historyFilterShift !== 'all' ||
    historyFilterSource !== 'all' ||
    historyDateFrom !== '' ||
    historyDateTo !== '' ||
    historySearch !== '';

  const resetHistoryFilters = () => {
    setHistoryFilterBuilding('all');
    setHistoryFilterFloor('all');
    setHistoryFilterRoom('all');
    setHistoryFilterStatus('all');
    setHistoryFilterShift('all');
    setHistoryFilterSource('all');
    setHistoryDateFrom('');
    setHistoryDateTo('');
    setHistorySearch('');
  };

  if (rooms.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
        กรุณาเพิ่มข้อมูลห้องผ่าตัดหรือห้องควบคุมแรงดันในเมนู &quot;ทะเบียนเครื่องปรับอากาศ&quot; ก่อนเริ่มบันทึกการตรวจประจำวัน
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            บันทึกการตรวจสอบทางวิศวกรรมประจำวัน
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            รองรับรายการตรวจสอบระบบปรับอากาศห้องผ่าตัด (OR) และระบบห้องควบคุมแรงดันบวก/ลบ พร้อมตรวจจับค่าผิดเกณฑ์อัตโนมัติ
          </p>
        </div>
        {currentRoom && (
          <button
            type="button"
            onClick={handleSimulateIotRead}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span>อ่านค่าจำลองจาก Sensor ({currentRoom.iotNodeId || currentRoom.code})</span>
          </button>
        )}
      </div>

      {/* Inspection Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        {feedback && (
          <div
            className={`p-4 rounded-lg border text-sm flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : feedback.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Section 1: Room & Session Context */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              เลือกห้องที่ตรวจสอบ
            </label>
            <select
              value={currentRoom?.id || ''}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
            {currentRoom && (
              <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                {ROOM_TYPE_LABELS[currentRoom.roomType]} · {PRESSURE_MODE_LABELS[currentRoom.pressureMode]} · เกณฑ์: {currentRoom.tempMin}–{currentRoom.tempMax}°C / {currentRoom.rhMin}–{currentRoom.rhMax}%RH / {formatPressure(currentRoom.pressureMin)}..{formatPressure(currentRoom.pressureMax)} / ≥{currentRoom.targetAch} ACH
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">วันที่ตรวจ</label>
            <input
              type="date"
              required
              value={form.checkDate}
              onChange={(e) => setForm({ ...form, checkDate: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">รอบเวร / แหล่งข้อมูล</label>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.checkShift}
                onChange={(e) =>
                  setForm({
                    ...form,
                    checkShift: e.target.value as DailyInspection['checkShift'],
                  })
                }
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              >
                {Object.entries(SHIFT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={form.sourceType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sourceType: e.target.value as DailyInspection['sourceType'],
                  })
                }
                className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              >
                <option value="manual">เจ้าหน้าที่กรอก</option>
                <option value="iot_sensor">Sensor IoT</option>
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Numeric Engineering Measurements */}
        <div className="pt-5 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            1. ค่าตรวจวัดทางวิศวกรรม (เทียบกับเกณฑ์มาตรฐานเฉพาะห้อง)
          </h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                อุณหภูมิห้อง (°C)
              </label>
              <input
                type="number"
                step="0.1"
                required
                value={form.temperature}
                onChange={(e) => setForm({ ...form, temperature: Number(e.target.value) })}
                className="w-full px-3 py-2 text-base font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              {currentRoom && (
                <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                  เกณฑ์ {currentRoom.tempMin} – {currentRoom.tempMax} °C
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ความชื้นสัมพัทธ์ (%RH)
              </label>
              <input
                type="number"
                step="1"
                required
                value={form.humidity}
                onChange={(e) => setForm({ ...form, humidity: Number(e.target.value) })}
                className="w-full px-3 py-2 text-base font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              {currentRoom && (
                <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                  เกณฑ์ {currentRoom.rhMin} – {currentRoom.rhMax} %RH
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ความดันแตกต่าง (Pa)
              </label>
              <input
                type="number"
                step="0.1"
                required
                value={form.differentialPressure}
                onChange={(e) =>
                  setForm({ ...form, differentialPressure: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-base font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              {currentRoom && (
                <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                  เกณฑ์ {formatPressure(currentRoom.pressureMin)} ถึง{' '}
                  {formatPressure(currentRoom.pressureMax)}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                อัตราถ่ายเทอากาศ (ACH)
              </label>
              <input
                type="number"
                step="0.5"
                required
                value={form.airChanges}
                onChange={(e) => setForm({ ...form, airChanges: Number(e.target.value) })}
                className="w-full px-3 py-2 text-base font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
              />
              {currentRoom && (
                <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                  มาตรฐาน ≥ {currentRoom.targetAch} รอบ/ชม.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Section 3: Mechanical, Filter & Pressure Hardware Checks */}
        <div className="pt-5 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              2. ระบบเครื่องปรับอากาศ AHU พัดลม และแผ่นกรองอากาศ
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">การทำงาน AHU</label>
                <select
                  value={form.ahuStatus}
                  onChange={(e) =>
                    setForm({ ...form, ahuStatus: e.target.value as DailyInspection['ahuStatus'] })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปกติ</option>
                  <option value="abnormal">ผิดปกติ</option>
                  <option value="off">หยุดทำงาน</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">พัดลม Supply Fan</label>
                <select
                  value={form.supplyFanStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      supplyFanStatus: e.target.value as DailyInspection['supplyFanStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปกติ</option>
                  <option value="abnormal">ผิดปกติ</option>
                  <option value="off">หยุดทำงาน</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">พัดลม Exhaust Fan</label>
                <select
                  value={form.exhaustFanStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      exhaustFanStatus: e.target.value as DailyInspection['exhaustFanStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปกติ</option>
                  <option value="abnormal">ผิดปกติ</option>
                  <option value="off">หยุดทำงาน</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Pre-filter</label>
                <select
                  value={form.preFilterStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      preFilterStatus: e.target.value as DailyInspection['preFilterStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="clean">สะอาด / ปกติ</option>
                  <option value="dirty">เริ่มสกปรก (รอล้าง)</option>
                  <option value="replace">อุดตัน / ต้องเปลี่ยน</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Medium Filter</label>
                <select
                  value={form.mediumFilterStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      mediumFilterStatus: e.target.value as DailyInspection['mediumFilterStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="clean">สะอาด / ปกติ</option>
                  <option value="dirty">แรงดันตกสูง</option>
                  <option value="replace">อุดตัน / ต้องเปลี่ยน</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">HEPA Filter</label>
                <select
                  value={form.hepaFilterStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      hepaFilterStatus: e.target.value as DailyInspection['hepaFilterStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="clean">ผ่านเกณฑ์ / ปกติ</option>
                  <option value="dirty">แรงดันตกสูง (เฝ้าระวัง)</option>
                  <option value="replace">ชำรุด / ต้องเปลี่ยน</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">
              3. การควบคุมแรงดัน เสียง การรั่วซึม และซีลประตู
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Differential Pressure Gauge
                </label>
                <select
                  value={form.pressureGaugeStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      pressureGaugeStatus: e.target.value as DailyInspection['pressureGaugeStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปกติ</option>
                  <option value="abnormal">ผิดปกติ / ต้องสอบเทียบ</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  ระบบแจ้งเตือนแรงดันผิดปกติ
                </label>
                <select
                  value={form.alarmSystemStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      alarmSystemStatus: e.target.value as DailyInspection['alarmSystemStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปกติ / ทดสอบผ่าน</option>
                  <option value="abnormal">ผิดปกติ / ไม่ทำงาน</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  ประตูและการรั่วไหลของอากาศ
                </label>
                <select
                  value={form.doorSealStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      doorSealStatus: e.target.value as DailyInspection['doorSealStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปิดสนิท / ไม่รั่วไหล</option>
                  <option value="leak">พบซีลเสื่อม / ลมรั่ว</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  เสียงและการสั่นสะเทือน
                </label>
                <select
                  value={form.noiseVibrationStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      noiseVibrationStatus: e.target
                        .value as DailyInspection['noiseVibrationStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปกติ</option>
                  <option value="abnormal">ผิดปกติ / สั่นดัง</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-600 mb-1">
                  น้ำทิ้งและการรั่วซึม
                </label>
                <select
                  value={form.drainLeakStatus}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      drainLeakStatus: e.target.value as DailyInspection['drainLeakStatus'],
                    })
                  }
                  className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปกติ ไม่พบการรั่วซึม</option>
                  <option value="leak">พบน้ำทิ้งอุดตันหรือรั่วซึม</option>
                  <option value="na">ไม่เกี่ยวข้อง</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Section 4: Live Evaluation Preview + Inspector & Notes */}
        <div className="pt-5 border-t border-slate-200 space-y-4">
          {liveEval && (
            <div
              className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
                liveEval.overallStatus === 'normal'
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-red-50/70 border-red-200 text-red-900'
              }`}
            >
              {liveEval.overallStatus === 'normal' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
              )}
              <div>
                <p className="font-semibold">
                  {liveEval.overallStatus === 'normal'
                    ? 'ผลการประเมินเบื้องต้น: ค่าทั้งหมดผ่านเกณฑ์มาตรฐาน (พร้อมใช้งาน)'
                    : `ผลการประเมินเบื้องต้น: พบค่าผิดเกณฑ์ ${liveEval.reasons.length} รายการ (ระบบจะแจ้งเตือน Alarm อัตโนมัติ)`}
                </p>
                {liveEval.reasons.length > 0 && (
                  <p className="mt-1 text-red-800">{liveEval.reasons.join(' · ')}</p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                ชื่อผู้ตรวจสอบ
              </label>
              <input
                required
                maxLength={100}
                value={form.inspectorName}
                onChange={(e) => setForm({ ...form, inspectorName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                หมายเหตุ / ข้อเสนอแนะเพิ่มเติม
              </label>
              <input
                maxLength={600}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="บันทึกข้อสังเกตหน้างานหรือการปรับตั้งค่า..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <ClipboardCheck className="w-4 h-4 shrink-0" />
              <span>{submitting ? 'กำลังบันทึกผลตรวจ...' : 'บันทึกผลการตรวจสอบประจำวัน'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Inspection History Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                ประวัติการตรวจสอบประจำวัน ({filteredHistory.length} / {inspections.length} รายการ)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                บันทึกแบบตรวจสอบย้อนหลัง (Immutable Audit Log) กรองตามอาคาร ชั้น ห้อง ผลตรวจ รอบเวร และช่วงวันที่ได้
              </p>
            </div>
            {hasHistoryFilters && (
              <button
                type="button"
                onClick={resetHistoryFilters}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline self-start sm:self-auto cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ล้างตัวกรอง</span>
              </button>
            )}
          </div>

          <div className="p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-lg space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" />
              <span>ตัวกรองประวัติการตรวจแบบละเอียด</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="ผู้ตรวจ / สาเหตุ / หมายเหตุ..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <select
                value={historyFilterBuilding}
                onChange={(e) => {
                  setHistoryFilterBuilding(e.target.value);
                  setHistoryFilterFloor('all');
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
                value={historyFilterFloor}
                onChange={(e) => setHistoryFilterFloor(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกชั้น</option>
                {historyFloorOptions.map((fl) => (
                  <option key={fl} value={fl}>
                    {fl}
                  </option>
                ))}
              </select>
              <select
                value={historyFilterRoom}
                onChange={(e) => setHistoryFilterRoom(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกห้องควบคุม</option>
                {rooms
                  .filter((r) => roomMatchesLocation(r, historyFilterBuilding, historyFilterFloor))
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name}
                    </option>
                  ))}
              </select>
              <select
                value={historyFilterStatus}
                onChange={(e) =>
                  setHistoryFilterStatus(e.target.value as 'all' | 'normal' | 'abnormal')
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกผลการตรวจ</option>
                <option value="normal">เฉพาะผ่านเกณฑ์ปกติ</option>
                <option value="abnormal">เฉพาะพบค่าผิดเกณฑ์</option>
              </select>
              <select
                value={historyFilterShift}
                onChange={(e) =>
                  setHistoryFilterShift(e.target.value as 'all' | DailyInspection['checkShift'])
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกรอบเวร</option>
                {Object.entries(SHIFT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={historyFilterSource}
                onChange={(e) =>
                  setHistoryFilterSource(e.target.value as 'all' | DailyInspection['sourceType'])
                }
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">ทุกแหล่งข้อมูล</option>
                <option value="manual">เจ้าหน้าที่กรอกข้อมูล</option>
                <option value="iot_sensor">Sensor IoT</option>
              </select>
              <input
                type="date"
                value={historyDateFrom}
                onChange={(e) => setHistoryDateFrom(e.target.value)}
                aria-label="ตั้งแต่วันที่"
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
              <input
                type="date"
                value={historyDateTo}
                onChange={(e) => setHistoryDateTo(e.target.value)}
                aria-label="ถึงวันที่"
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">วันที่ / เวร</th>
                <th className="py-3 px-4">ห้องควบคุม</th>
                <th className="py-3 px-4 text-right">อุณหภูมิ</th>
                <th className="py-3 px-4 text-right">ความชื้น</th>
                <th className="py-3 px-4 text-right">แรงดันต่าง</th>
                <th className="py-3 px-4 text-right">ACH</th>
                <th className="py-3 px-4">ผู้ตรวจ</th>
                <th className="py-3 px-4">ผลตรวจ</th>
                <th className="py-3 px-4 text-right">รายละเอียด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-sm text-slate-500">
                    ยังไม่มีบันทึกการตรวจสอบที่ตรงกับเงื่อนไข
                  </td>
                </tr>
              ) : (
                filteredHistory.slice(0, 50).map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 text-xs">
                      <p className="font-mono tabular-nums text-slate-900">
                        {formatThaiDate(item.checkDate)}
                      </p>
                      <p className="text-slate-500 mt-0.5">
                        {SHIFT_LABELS[item.checkShift]} ·{' '}
                        {item.sourceType === 'iot_sensor' ? 'IoT' : 'Manual'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-900">
                      <p>{item.roomName}</p>
                      {roomMap.get(item.roomId) && (
                        <p className="text-slate-500 font-normal mt-0.5">
                          {extractBuildingAndFloor(roomMap.get(item.roomId)!).buildingName} ·{' '}
                          {extractBuildingAndFloor(roomMap.get(item.roomId)!).floorLabel}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {item.temperature.toFixed(1)} °C
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {item.humidity.toFixed(0)} %
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {formatPressure(item.differentialPressure)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      {item.airChanges.toFixed(0)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{item.inspectorName}</td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      {item.overallStatus === 'normal' ? (
                        <span className="text-emerald-700 font-medium">ปกติ</span>
                      ) : (
                        <span className="text-red-700 font-semibold">ผิดเกณฑ์</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setDetailItem(item)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>ดูรายการ</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Inspection Detail Modal */}
      {detailItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90dvh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="min-w-0 pr-2">
                <h3 className="text-base font-semibold text-slate-900 truncate">{detailItem.roomName}</h3>
                <p className="text-xs text-slate-500 font-mono tabular-nums truncate">
                  {formatThaiDate(detailItem.checkDate)} · {SHIFT_LABELS[detailItem.checkShift]} ·
                  ผู้ตรวจ: {detailItem.inspectorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="grid grid-cols-4 gap-3 text-center py-3 bg-slate-50 rounded-lg border border-slate-200 font-mono tabular-nums">
                <div>
                  <p className="text-slate-500 font-sans">อุณหภูมิ</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {detailItem.temperature.toFixed(1)} °C
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 font-sans">ความชื้น</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {detailItem.humidity.toFixed(0)} %RH
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 font-sans">แรงดันต่าง</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {formatPressure(detailItem.differentialPressure)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 font-sans">ACH</p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">
                    {detailItem.airChanges.toFixed(1)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-slate-700">
                <p>AHU: <strong>{detailItem.ahuStatus}</strong></p>
                <p>Supply Fan: <strong>{detailItem.supplyFanStatus}</strong></p>
                <p>Exhaust Fan: <strong>{detailItem.exhaustFanStatus}</strong></p>
                <p>Pre-filter: <strong>{detailItem.preFilterStatus}</strong></p>
                <p>Medium Filter: <strong>{detailItem.mediumFilterStatus}</strong></p>
                <p>HEPA Filter: <strong>{detailItem.hepaFilterStatus}</strong></p>
                <p>เสียง/สั่นสะเทือน: <strong>{detailItem.noiseVibrationStatus}</strong></p>
                <p>น้ำทิ้ง/รั่วซึม: <strong>{detailItem.drainLeakStatus}</strong></p>
                <p>DP Gauge: <strong>{detailItem.pressureGaugeStatus}</strong></p>
                <p>ระบบแจ้งเตือน: <strong>{detailItem.alarmSystemStatus}</strong></p>
                <p>ซีลประตู: <strong>{detailItem.doorSealStatus}</strong></p>
              </div>

              {detailItem.abnormalReasons && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800">
                  <p className="font-semibold mb-0.5">รายการที่พบความผิดปกติ:</p>
                  <p>{detailItem.abnormalReasons}</p>
                </div>
              )}

              {detailItem.notes && (
                <div className="pt-2 border-t border-slate-200 text-slate-600">
                  <p className="font-medium text-slate-800 mb-0.5">หมายเหตุ:</p>
                  <p>{detailItem.notes}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
