import React, { useMemo, useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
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
  formatThaiDate,
  ROOM_TYPE_LABELS,
  todayIsoDate,
} from '../lib/validation';
import type {
  ControlledRoom,
  DailyInspection,
  HospitalBuilding,
  RoomType,
} from '../types/hvac';

interface TempHumidityViewProps {
  buildings: HospitalBuilding[];
  rooms: ControlledRoom[];
  inspections: DailyInspection[];
  defaultInspectorName: string;
  onRecordInspection: (
    input: InspectionFormInput
  ) => Promise<{ overallStatus: 'normal' | 'abnormal'; reasons: string[] }>;
}

type TempRhSpecFilter = 'all' | 'normal' | 'abnormal' | 'temp_bad' | 'rh_bad' | 'no_data';

export function TempHumidityView({
  buildings,
  rooms,
  inspections,
  defaultInspectorName,
  onRecordInspection,
}: TempHumidityViewProps) {
  const { diffIndicatorStyle } = useDisplaySettings();
  const [searchQuery, setSearchQuery] = useState('');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [floorFilter, setFloorFilter] = useState<string>('all');
  const [roomTypeFilter, setRoomTypeFilter] = useState<'all' | RoomType>('all');
  const [specFilter, setSpecFilter] = useState<TempRhSpecFilter>('all');

  const locationOptions = useMemo(
    () => buildLocationFilterOptions(buildings, rooms),
    [buildings, rooms]
  );

  const availableFloors = useMemo(
    () => getFloorsForBuildingSelection(locationOptions, buildingFilter),
    [locationOptions, buildingFilter]
  );

  const filteredRooms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rooms.filter((room) => {
      if (!roomMatchesLocation(room, buildingFilter, floorFilter)) return false;
      if (roomTypeFilter !== 'all' && room.roomType !== roomTypeFilter) return false;

      const tempBad =
        room.hasReading && (room.latestTemp < room.tempMin || room.latestTemp > room.tempMax);
      const rhBad =
        room.hasReading && (room.latestRh < room.rhMin || room.latestRh > room.rhMax);

      if (specFilter === 'normal' && (!room.hasReading || tempBad || rhBad)) return false;
      if (specFilter === 'abnormal' && (!room.hasReading || (!tempBad && !rhBad))) return false;
      if (specFilter === 'temp_bad' && !tempBad) return false;
      if (specFilter === 'rh_bad' && !rhBad) return false;
      if (specFilter === 'no_data' && room.hasReading) return false;

      if (q) {
        const { buildingName, floorLabel } = extractBuildingAndFloor(room);
        const haystack = `${room.code} ${room.name} ${buildingName} ${floorLabel}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [rooms, buildingFilter, floorFilter, roomTypeFilter, specFilter, searchQuery]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    buildingFilter !== 'all' ||
    floorFilter !== 'all' ||
    roomTypeFilter !== 'all' ||
    specFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setBuildingFilter('all');
    setFloorFilter('all');
    setRoomTypeFilter('all');
    setSpecFilter('all');
  };

  const [selectedRoomId, setSelectedRoomId] = useState<string>(rooms[0]?.id || '');
  const activeRoom = useMemo(
    () =>
      filteredRooms.find((r) => r.id === selectedRoomId) ||
      filteredRooms[0] ||
      rooms.find((r) => r.id === selectedRoomId) ||
      rooms[0] ||
      null,
    [filteredRooms, rooms, selectedRoomId]
  );

  const [temp, setTemp] = useState<number>(activeRoom?.hasReading ? activeRoom.latestTemp : 20.5);
  const [rh, setRh] = useState<number>(activeRoom?.hasReading ? activeRoom.latestRh : 52);
  const [shift, setShift] = useState<DailyInspection['checkShift']>('morning');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const chartData = useMemo(() => {
    if (!activeRoom) return [];
    return inspections
      .filter((i) => i.roomId === activeRoom.id)
      .slice(0, 15)
      .reverse()
      .map((i) => ({
        date: i.checkDate.slice(5),
        temp: i.temperature,
        rh: i.humidity,
      }));
  }, [inspections, activeRoom]);

  const handleRoomChange = (roomId: string) => {
    setSelectedRoomId(roomId);
    const found = rooms.find((r) => r.id === roomId);
    if (found) {
      setTemp(found.hasReading ? found.latestTemp : Number(((found.tempMin + found.tempMax) / 2).toFixed(1)));
      setRh(found.hasReading ? found.latestRh : Math.round((found.rhMin + found.rhMax) / 2));
    }
    setNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await onRecordInspection({
        roomId: activeRoom.id,
        checkDate: todayIsoDate(),
        checkShift: shift,
        sourceType: 'manual',
        temperature: temp,
        humidity: rh,
        differentialPressure: activeRoom.hasReading
          ? activeRoom.latestPressure
          : Number(((activeRoom.pressureMin + activeRoom.pressureMax) / 2).toFixed(1)),
        airChanges: activeRoom.hasReading ? activeRoom.latestAch : activeRoom.targetAch,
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
        notes: notes || 'บันทึกตรวจวัดอุณหภูมิและความชื้นสัมพัทธ์ตามรอบเวร',
      });
      setNotice(
        res.overallStatus === 'abnormal'
          ? `บันทึก ${temp.toFixed(1)}°C / ${rh}%RH แล้ว — พบค่าเกินเกณฑ์และแจ้งเตือน Alarm อัตโนมัติ`
          : `บันทึกอุณหภูมิและความชื้น ${activeRoom.code} เรียบร้อยแล้ว (ผ่านเกณฑ์มาตรฐาน)`
      );
      setNotes('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-900">
          บันทึกอุณหภูมิและความชื้นสัมพัทธ์ (Temperature &amp; Relative Humidity)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          ควบคุมอุณหภูมิและความชื้นห้องผ่าตัดเพื่อป้องกันการเจริญเติบโตของเชื้อราและรักษาสภาวะปลอดเชื้อ
        </p>
      </div>

      {/* Detailed Filter Bar */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span>กรองห้องตรวจวัดอุณหภูมิและความชื้น</span>
            <span className="font-mono font-normal text-slate-500">
              · แสดง {filteredRooms.length} จาก {rooms.length} ห้อง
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหารหัส / ชื่อห้อง / อาคาร..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
            />
          </div>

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
            value={specFilter}
            onChange={(e) => setSpecFilter(e.target.value as TempRhSpecFilter)}
            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600"
          >
            <option value="all">สถานะเกณฑ์: ทั้งหมด</option>
            <option value="normal">ผ่านเกณฑ์ทั้งคู่</option>
            <option value="abnormal">ออกนอกเกณฑ์ (Temp หรือ RH)</option>
            <option value="temp_bad">เฉพาะอุณหภูมิออกนอกเกณฑ์</option>
            <option value="rh_bad">เฉพาะความชื้นออกนอกเกณฑ์</option>
            <option value="no_data">รอข้อมูลการตรวจวัด</option>
          </select>
        </div>
      </section>

      {/* Comparative Summary Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">ห้องควบคุม / อาคาร · ชั้น</th>
                <th className="py-3 px-4 text-right">อุณหภูมิล่าสุด (°C)</th>
                <th className="py-3 px-4 text-right">เกณฑ์อุณหภูมิ</th>
                <th className="py-3 px-4 text-right">ความชื้นล่าสุด (%RH)</th>
                <th className="py-3 px-4 text-right">เกณฑ์ความชื้น</th>
                <th className="py-3 px-4">วันที่ตรวจ</th>
                <th className="py-3 px-4">สถานะอุณหภูมิ/ความชื้น</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredRooms.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    ไม่พบห้องควบคุมที่ตรงตามเงื่อนไขการกรอง
                  </td>
                </tr>
              ) : (
                filteredRooms.map((room) => {
                  const tempBad =
                    room.hasReading &&
                    (room.latestTemp < room.tempMin || room.latestTemp > room.tempMax);
                  const rhBad =
                    room.hasReading &&
                    (room.latestRh < room.rhMin || room.latestRh > room.rhMax);
                  const { buildingName, floorLabel } = extractBuildingAndFloor(room);
                  return (
                    <tr
                      key={room.id}
                      onClick={() => handleRoomChange(room.id)}
                      className={`cursor-pointer transition-colors ${
                        activeRoom?.id === room.id ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">
                          <span className="font-mono text-xs text-slate-500 mr-2">{room.code}</span>
                          {room.name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {buildingName} · {floorLabel}
                        </p>
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                          tempBad ? 'text-red-700 font-semibold' : 'text-slate-900'
                        }`}
                      >
                        {room.hasReading ? `${room.latestTemp.toFixed(1)} °C` : '--'}
                        {diffIndicatorStyle === 'symbols' && room.hasReading && tempBad && (
                          <span className="ml-1.5 text-[11px] font-semibold text-red-700">
                            {room.latestTemp > room.tempMax
                              ? `+${(room.latestTemp - room.tempMax).toFixed(1)}`
                              : `−${(room.tempMin - room.latestTemp).toFixed(1)}`}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500">
                        {room.tempMin} – {room.tempMax} °C
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                          rhBad ? 'text-red-700 font-semibold' : 'text-slate-900'
                        }`}
                      >
                        {room.hasReading ? `${room.latestRh.toFixed(0)} %RH` : '--'}
                        {diffIndicatorStyle === 'symbols' && room.hasReading && rhBad && (
                          <span className="ml-1.5 text-[11px] font-semibold text-red-700">
                            {room.latestRh > room.rhMax
                              ? `+${(room.latestRh - room.rhMax).toFixed(0)}`
                              : `−${(room.rhMin - room.latestRh).toFixed(0)}`}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500">
                        {room.rhMin} – {room.rhMax} %RH
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-500">
                        {room.latestCheckDate ? formatThaiDate(room.latestCheckDate) : '-'}
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        {!room.hasReading ? (
                          <span className="text-slate-400">รอข้อมูล</span>
                        ) : tempBad || rhBad ? (
                          <span className="text-red-700 font-semibold">ออกนอกเกณฑ์</span>
                        ) : (
                          <span className="text-emerald-700 font-medium">ผ่านเกณฑ์</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Dual-Axis Trend & Quick Form */}
      {activeRoom && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-base font-semibold text-slate-900">
              กราฟเปรียบเทียบอุณหภูมิ (°C) และความชื้น (%RH) · {activeRoom.name}
            </h3>
            <div className="h-64 mt-4">
              {chartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-lg">
                  ยังไม่มีประวัติการตรวจวัดสำหรับห้องนี้
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#0f766e' }} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#0369a1' }}
                    />
                    <Tooltip />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="temp"
                      name="อุณหภูมิ (°C)"
                      stroke="#0f766e"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="rh"
                      name="ความชื้น (%RH)"
                      stroke="#0369a1"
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
              บันทึกอุณหภูมิ/ความชื้น · {activeRoom.code}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              เกณฑ์ {activeRoom.tempMin}–{activeRoom.tempMax}°C · {activeRoom.rhMin}–
              {activeRoom.rhMax}%RH
            </p>
            {notice && (
              <div className="mt-3 p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900">
                {notice}
              </div>
            )}
            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  อุณหภูมิ (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={temp}
                  onChange={(e) => setTemp(Number(e.target.value))}
                  className="w-full px-3 py-2 text-base font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ความชื้นสัมพัทธ์ (%RH)
                </label>
                <input
                  type="number"
                  step="1"
                  required
                  value={rh}
                  onChange={(e) => setRh(Number(e.target.value))}
                  className="w-full px-3 py-2 text-base font-mono tabular-nums border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">รอบเวร</label>
                <select
                  value={shift}
                  onChange={(e) => setShift(e.target.value as DailyInspection['checkShift'])}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="morning">เวรเช้า (08:00)</option>
                  <option value="afternoon">เวรบ่าย (16:00)</option>
                  <option value="night">เวรดึก (00:00)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">หมายเหตุ</label>
                <input
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'กำลังบันทึก...' : 'บันทึกอุณหภูมิและความชื้น'}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
