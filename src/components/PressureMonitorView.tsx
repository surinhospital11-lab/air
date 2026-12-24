import React, { useMemo, useState } from 'react';
import { Gauge, AlertTriangle, CheckCircle2, Search, RotateCcw } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { InspectionFormInput } from '../hooks/useHvacData';
import { useDisplaySettings } from '../lib/DisplaySettingsContext';
import {
  buildLocationFilterOptions,
  getFloorsForBuildingSelection,
  roomMatchesLocation,
} from '../lib/filterUtils';
import {
  extractBuildingAndFloor,
  formatPressure,
  formatThaiDate,
  PRESSURE_MODE_LABELS,
  todayIsoDate,
} from '../lib/validation';
import type { ControlledRoom, DailyInspection, HospitalBuilding } from '../types/hvac';

interface PressureMonitorViewProps {
  buildings: HospitalBuilding[];
  rooms: ControlledRoom[];
  inspections: DailyInspection[];
  defaultInspectorName: string;
  onRecordInspection: (
    input: InspectionFormInput
  ) => Promise<{ overallStatus: 'normal' | 'abnormal'; reasons: string[] }>;
}

export function PressureMonitorView({
  buildings,
  rooms,
  inspections,
  defaultInspectorName,
  onRecordInspection,
}: PressureMonitorViewProps) {
  const { diffIndicatorStyle } = useDisplaySettings();
  const [modeFilter, setModeFilter] = useState<'all' | 'positive' | 'negative'>('all');
  const [buildingFilter, setBuildingFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [specFilter, setSpecFilter] = useState<'all' | 'normal' | 'abnormal'>('all');
  const [search, setSearch] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState<string>(rooms[0]?.id || '');

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms),
    [buildings, rooms]
  );

  const floorOptions = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, buildingFilter),
    [locationOptions, buildingFilter]
  );

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) || rooms[0] || null,
    [rooms, selectedRoomId]
  );

  const [quickPressure, setQuickPressure] = useState<number>(
    activeRoom?.hasReading ? activeRoom.latestPressure : activeRoom?.pressureMin ?? 15
  );
  const [gaugeStatus, setGaugeStatus] = useState<'normal' | 'abnormal'>('normal');
  const [alarmStatus, setAlarmStatus] = useState<'normal' | 'abnormal'>('normal');
  const [doorSeal, setDoorSeal] = useState<'normal' | 'leak'>('normal');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rooms.filter((r) => {
      if (!roomMatchesLocation(r, buildingFilter, floorFilter)) return false;
      if (modeFilter === 'positive' && r.pressureMode !== 'positive') return false;
      if (modeFilter === 'negative' && r.pressureMode !== 'negative') return false;
      const outOfSpec =
        r.hasReading &&
        (r.latestPressure < r.pressureMin || r.latestPressure > r.pressureMax);
      if (specFilter === 'abnormal' && !outOfSpec) return false;
      if (specFilter === 'normal' && (!r.hasReading || outOfSpec)) return false;
      if (q) {
        const { buildingName, floorLabel } = extractBuildingAndFloor(r);
        return (
          r.code.toLowerCase().includes(q) ||
          r.name.toLowerCase().includes(q) ||
          buildingName.toLowerCase().includes(q) ||
          floorLabel.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rooms, buildingFilter, floorFilter, modeFilter, specFilter, search]);

  const hasFilters =
    modeFilter !== 'all' ||
    buildingFilter !== 'all' ||
    floorFilter !== 'all' ||
    specFilter !== 'all' ||
    search !== '';

  const chartData = useMemo(() => {
    if (!activeRoom) return [];
    return inspections
      .filter((i) => i.roomId === activeRoom.id)
      .slice(0, 15)
      .reverse()
      .map((i) => ({
        date: i.checkDate.slice(5),
        pa: i.differentialPressure,
      }));
  }, [inspections, activeRoom]);

  const handleSelectRoom = (room: ControlledRoom) => {
    setSelectedRoomId(room.id);
    setQuickPressure(
      room.hasReading
        ? room.latestPressure
        : Number(((room.pressureMin + room.pressureMax) / 2).toFixed(1))
    );
    setNotice(null);
  };

  const handleQuickLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await onRecordInspection({
        roomId: activeRoom.id,
        checkDate: todayIsoDate(),
        checkShift: 'morning',
        sourceType: 'manual',
        temperature: activeRoom.hasReading
          ? activeRoom.latestTemp
          : Number(((activeRoom.tempMin + activeRoom.tempMax) / 2).toFixed(1)),
        humidity: activeRoom.hasReading
          ? activeRoom.latestRh
          : Math.round((activeRoom.rhMin + activeRoom.rhMax) / 2),
        differentialPressure: quickPressure,
        airChanges: activeRoom.hasReading ? activeRoom.latestAch : activeRoom.targetAch,
        ahuStatus: 'normal',
        supplyFanStatus: 'normal',
        exhaustFanStatus: 'normal',
        preFilterStatus: 'clean',
        mediumFilterStatus: 'clean',
        hepaFilterStatus: 'clean',
        noiseVibrationStatus: 'normal',
        drainLeakStatus: 'normal',
        pressureGaugeStatus: gaugeStatus,
        alarmSystemStatus: alarmStatus,
        doorSealStatus: doorSeal,
        inspectorName: defaultInspectorName,
        notes: notes || 'บันทึกตรวจวัดแรงดันอากาศและระบบประตูห้องควบคุมแรงดัน',
      });
      setNotice(
        res.overallStatus === 'abnormal'
          ? `บันทึกค่าแรงดัน ${formatPressure(quickPressure)} แล้ว — พบค่าผิดเกณฑ์และส่งแจ้งเตือน Alarm`
          : `บันทึกค่าแรงดัน ${formatPressure(quickPressure)} สำหรับ ${activeRoom.code} เรียบร้อย (ผ่านเกณฑ์)`
      );
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  const getGaugePercent = (value: number) => {
    // Visual scale from -30 Pa to +30 Pa
    const clamped = Math.max(-30, Math.min(30, value));
    return ((clamped + 30) / 60) * 100;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">
            ระบบตรวจวัดและบันทึกค่าควบคุมแรงดันอากาศ (Differential Pressure)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ติดตามแรงดันบวก (Positive Pressure: OR / PE) และแรงดันลบ (Negative Pressure: AIIR) แยกตามเกณฑ์ของแต่ละห้อง
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(
            [
              { id: 'all', label: 'ทุกห้อง' },
              { id: 'positive', label: 'แรงดันบวก (+)' },
              { id: 'negative', label: 'แรงดันลบ (-)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModeFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                modeFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Detailed Location & Pressure Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-center">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาห้องควบคุม..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={buildingFilter}
          onChange={(e) => {
            setBuildingFilter(e.target.value);
            setFloorFilter('all');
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
          value={floorFilter}
          onChange={(e) => setFloorFilter(e.target.value)}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="all">ทุกชั้น</option>
          {floorOptions.map((fl) => (
            <option key={fl} value={fl}>
              {fl}
            </option>
          ))}
        </select>
        <select
          value={specFilter}
          onChange={(e) => setSpecFilter(e.target.value as 'all' | 'normal' | 'abnormal')}
          className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="all">ทุกสถานะแรงดัน</option>
          <option value="normal">ผ่านเกณฑ์แรงดัน</option>
          <option value="abnormal">เฉพาะแรงดันผิดเกณฑ์</option>
        </select>
        <div className="flex items-center justify-between sm:justify-end gap-2 text-xs">
          <span className="text-slate-500 font-mono tabular-nums">
            แสดง {filteredRooms.length} ห้อง
          </span>
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setModeFilter('all');
                setBuildingFilter('all');
                setFloorFilter('all');
                setSpecFilter('all');
                setSearch('');
              }}
              className="inline-flex items-center gap-1 text-teal-700 font-medium hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>ล้าง</span>
            </button>
          )}
        </div>
      </div>

      {/* Room Pressure Cards Grid (Flat single-elevation) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredRooms.map((room) => {
          const isOutOfSpec =
            room.hasReading &&
            (room.latestPressure < room.pressureMin ||
              room.latestPressure > room.pressureMax);
          const isSelected = activeRoom?.id === room.id;
          const minPct = getGaugePercent(room.pressureMin);
          const maxPct = getGaugePercent(room.pressureMax);
          const valPct = getGaugePercent(room.latestPressure);
          const loc = extractBuildingAndFloor(room);

          return (
            <button
              key={room.id}
              type="button"
              onClick={() => handleSelectRoom(room)}
              className={`text-left bg-white border rounded-xl p-5 transition-colors cursor-pointer ${
                isSelected
                  ? 'border-teal-700 ring-1 ring-teal-700'
                  : isOutOfSpec
                    ? 'border-red-300'
                    : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-mono text-slate-500">
                    {room.code} · {PRESSURE_MODE_LABELS[room.pressureMode]}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
                    {room.name}
                  </p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">
                    {loc.buildingName} · {loc.floorLabel}
                  </p>
                </div>
                {room.hasReading ? (
                  isOutOfSpec ? (
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  )
                ) : (
                  <Gauge className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span
                    className={`text-2xl font-semibold font-mono tabular-nums ${
                      !room.hasReading
                        ? 'text-slate-400'
                        : isOutOfSpec
                          ? 'text-red-700'
                          : 'text-slate-900'
                    }`}
                  >
                    {room.hasReading ? formatPressure(room.latestPressure) : '-- Pa'}
                  </span>
                  {diffIndicatorStyle === 'symbols' && room.hasReading && isOutOfSpec && (
                    <span className="text-xs font-mono font-semibold text-red-700 tabular-nums whitespace-nowrap">
                      {room.latestPressure > room.pressureMax
                        ? `+${(room.latestPressure - room.pressureMax).toFixed(1)}`
                        : `−${(room.pressureMin - room.latestPressure).toFixed(1)}`}
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500 font-mono tabular-nums shrink-0">
                  เกณฑ์ {formatPressure(room.pressureMin)} .. {formatPressure(room.pressureMax)}
                </span>
              </div>

              {/* Clean Clinical Differential Pressure Bar (-30 to +30 Pa) */}
              <div className="mt-3">
                <div className="relative h-2 bg-slate-100 rounded-full overflow-hidden">
                  {/* Zero midpoint line */}
                  <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-300" />
                  {/* Target acceptable zone */}
                  <div
                    className="absolute top-0 bottom-0 bg-emerald-200"
                    style={{
                      left: `${minPct}%`,
                      width: `${Math.max(4, maxPct - minPct)}%`,
                    }}
                  />
                  {/* Current value indicator */}
                  {room.hasReading && (
                    <div
                      className={`absolute top-0 bottom-0 w-1.5 -ml-[3px] rounded-full ${
                        isOutOfSpec ? 'bg-red-700' : 'bg-teal-800'
                      }`}
                      style={{ left: `${valPct}%` }}
                    />
                  )}
                </div>
                <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1">
                  <span>-30 Pa</span>
                  <span>0 Pa</span>
                  <span>+30 Pa</span>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-500">
                ตรวจล่าสุด: {room.latestCheckDate ? formatThaiDate(room.latestCheckDate) : 'รอข้อมูล'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Trend Chart + Quick Pressure Log */}
      {activeRoom && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-base font-semibold text-slate-900">
              แนวโน้มแรงดันแตกต่าง · {activeRoom.name}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              ช่วงเกณฑ์มาตรฐาน: {formatPressure(activeRoom.pressureMin)} ถึง{' '}
              {formatPressure(activeRoom.pressureMax)}
            </p>
            <div className="h-64 mt-4">
              {chartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                  ยังไม่มีประวัติค่าแรงดันสำหรับห้องนี้
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip />
                    <ReferenceLine y={0} stroke="#94a3b8" />
                    <ReferenceLine
                      y={activeRoom.pressureMin}
                      stroke="#dc2626"
                      strokeDasharray="4 4"
                    />
                    <ReferenceLine
                      y={activeRoom.pressureMax}
                      stroke="#0f766e"
                      strokeDasharray="4 4"
                    />
                    <Line
                      type="monotone"
                      dataKey="pa"
                      name="ความดันต่าง (Pa)"
                      stroke="#1d4ed8"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-base font-semibold text-slate-900">
              บันทึกค่าแรงดันด่วน · {activeRoom.code}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ตรวจ Differential Pressure, Gauge, Alarm และซีลประตู
            </p>

            {notice && (
              <div className="mt-3 p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900">
                {notice}
              </div>
            )}

            <form onSubmit={handleQuickLog} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ค่าแรงดันต่างที่อ่านได้ (Pa)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={quickPressure}
                  onChange={(e) => setQuickPressure(Number(e.target.value))}
                  className="w-full px-3 py-2 text-base font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Differential Pressure Gauge
                </label>
                <select
                  value={gaugeStatus}
                  onChange={(e) => setGaugeStatus(e.target.value as 'normal' | 'abnormal')}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปกติ</option>
                  <option value="abnormal">ผิดปกติ / เพี้ยน</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  ระบบแจ้งเตือนแรงดัน (Alarm)
                </label>
                <select
                  value={alarmStatus}
                  onChange={(e) => setAlarmStatus(e.target.value as 'normal' | 'abnormal')}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปกติ / ทดสอบผ่าน</option>
                  <option value="abnormal">ผิดปกติ</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  ประตูและการรั่วไหลของอากาศ
                </label>
                <select
                  value={doorSeal}
                  onChange={(e) => setDoorSeal(e.target.value as 'normal' | 'leak')}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="normal">ปิดสนิท / ไม่รั่วไหล</option>
                  <option value="leak">พบซีลเสื่อม / ลมรั่ว</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">หมายเหตุ</label>
                <input
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ระบุเพิ่มเติม (ถ้ามี)"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึกค่าแรงดันอากาศ'}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
