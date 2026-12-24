import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  ACCENT_COLOR_PRESETS,
  APP_THEMES,
  DEFAULT_DISPLAY_SETTINGS,
  FONT_FAMILY_OPTIONS,
  isValidHexColor,
  maskEmailValue,
  maskPhoneValue,
  normalizeHex,
  sanitizeDisplaySettings,
} from '../lib/themes';
import type {
  AppThemeId,
  ColorMode,
  DiffIndicatorStyle,
  DisplaySettings,
  ModeAppearanceProfile,
  ReduceMotionMode,
  UiFontFamily,
} from '../types/hvac';

interface DisplaySettingsViewProps {
  settings: DisplaySettings;
  effectiveMode: 'light' | 'dark';
  userEmail?: string;
  onChangeSettings: (next: DisplaySettings) => void;
}

function ModePreviewThumbnail({ mode }: { mode: ColorMode }) {
  if (mode === 'system') {
    return (
      <span className="flex w-[64px] h-[42px] rounded-lg overflow-hidden border border-slate-300/80 shrink-0">
        {/* Left light half */}
        <span className="w-1/2 h-full bg-[#f8fafc] p-1.5 flex flex-col justify-between">
          <span className="flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
          </span>
          <span className="space-y-1 pl-2">
            <span className="block h-1 w-full rounded bg-slate-300" />
            <span className="block h-1 w-4/5 rounded bg-blue-400" />
            <span className="block h-1 w-3/5 rounded bg-slate-300" />
          </span>
        </span>
        {/* Right dark half */}
        <span className="w-1/2 h-full bg-[#0f172a] p-1.5 flex flex-col justify-between border-l border-slate-600/50">
          <span className="block h-1 w-3/4 rounded bg-slate-700" />
          <span className="space-y-1">
            <span className="block h-1 w-full rounded bg-slate-600" />
            <span className="block h-1 w-4/5 rounded bg-teal-400" />
            <span className="block h-1 w-2/3 rounded bg-slate-600" />
          </span>
        </span>
      </span>
    );
  }

  if (mode === 'light') {
    return (
      <span className="flex flex-col justify-between w-[64px] h-[42px] rounded-lg overflow-hidden border border-slate-300/80 bg-white p-1.5 shrink-0">
        <span className="flex items-center justify-between">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
          <span className="w-6 h-1 rounded bg-slate-200" />
        </span>
        <span className="space-y-1 pl-2">
          <span className="block h-1 w-4/5 rounded bg-slate-300" />
          <span className="block h-1 w-full rounded bg-blue-500" />
          <span className="block h-1 w-3/5 rounded bg-slate-200" />
        </span>
      </span>
    );
  }

  return (
    <span className="flex flex-col justify-between w-[64px] h-[42px] rounded-lg overflow-hidden border border-slate-700 bg-[#0b1120] p-1.5 shrink-0">
      <span className="flex items-center justify-between">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-600" />
        <span className="w-6 h-1 rounded bg-slate-700" />
      </span>
      <span className="space-y-1 pl-2">
        <span className="block h-1 w-4/5 rounded bg-slate-600" />
        <span className="block h-1 w-full rounded bg-teal-400" />
        <span className="block h-1 w-3/5 rounded bg-slate-700" />
      </span>
    </span>
  );
}

interface SwitchProps {
  checked: boolean;
  label: string;
  onToggle: () => void;
}

function ToggleSwitch({ checked, label, onToggle }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
        checked
          ? 'bg-teal-700 border-teal-700'
          : 'bg-slate-200 border-slate-300'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function DisplaySettingsView({
  settings,
  effectiveMode,
  userEmail = 'surin.hospital11@gmail.com',
  onChangeSettings,
}: DisplaySettingsViewProps) {
  const [advancedOpen, setAdvancedOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [editingProfileMode, setEditingProfileMode] = useState<'light' | 'dark'>(
    effectiveMode
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTargetMode: 'light' | 'dark' = settings.separateLightDark
    ? editingProfileMode
    : effectiveMode;

  const targetProfile: ModeAppearanceProfile = settings.separateLightDark
    ? activeTargetMode === 'dark'
      ? settings.darkProfile
      : settings.lightProfile
    : {
        themeId:
          effectiveMode === 'dark'
            ? 'midnight-dark'
            : settings.lightProfile.themeId,
        accentColor: settings.lightProfile.accentColor,
        backgroundColor:
          effectiveMode === 'dark'
            ? settings.darkProfile.backgroundColor
            : settings.lightProfile.backgroundColor,
        foregroundColor:
          effectiveMode === 'dark'
            ? settings.darkProfile.foregroundColor
            : settings.lightProfile.foregroundColor,
      };

  const activeTheme =
    APP_THEMES.find((t) => t.id === targetProfile.themeId) || APP_THEMES[0];

  const [bgDraft, setBgDraft] = useState<string | null>(null);
  const [fgDraft, setFgDraft] = useState<string | null>(null);

  const displayedBg =
    bgDraft ?? (targetProfile.backgroundColor || activeTheme.swatchCanvas);
  const displayedFg =
    fgDraft ?? (targetProfile.foregroundColor || activeTheme.defaultText);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const updateProfile = (patch: Partial<ModeAppearanceProfile>) => {
    if (settings.separateLightDark) {
      if (activeTargetMode === 'dark') {
        onChangeSettings({
          ...settings,
          darkProfile: { ...settings.darkProfile, ...patch },
        });
      } else {
        onChangeSettings({
          ...settings,
          lightProfile: { ...settings.lightProfile, ...patch },
        });
      }
      return;
    }

    // Unified mode: theme & accent share lightProfile; bg/fg follow active mode slot
    const nextLight = { ...settings.lightProfile };
    const nextDark = { ...settings.darkProfile };

    if (patch.themeId !== undefined) {
      if (patch.themeId === 'midnight-dark') {
        onChangeSettings({
          ...settings,
          colorMode: 'dark',
          darkProfile: { ...nextDark, themeId: 'midnight-dark' },
        });
        return;
      }
      nextLight.themeId = patch.themeId;
      onChangeSettings({
        ...settings,
        colorMode: 'light',
        lightProfile: nextLight,
      });
      return;
    }

    if (patch.accentColor !== undefined) {
      nextLight.accentColor = patch.accentColor;
    }
    if (patch.backgroundColor !== undefined) {
      if (effectiveMode === 'dark') {
        nextDark.backgroundColor = patch.backgroundColor;
      } else {
        nextLight.backgroundColor = patch.backgroundColor;
      }
    }
    if (patch.foregroundColor !== undefined) {
      if (effectiveMode === 'dark') {
        nextDark.foregroundColor = patch.foregroundColor;
      } else {
        nextLight.foregroundColor = patch.foregroundColor;
      }
    }

    onChangeSettings({
      ...settings,
      lightProfile: nextLight,
      darkProfile: nextDark,
    });
  };

  const handleSelectColorMode = (mode: ColorMode) => {
    setBgDraft(null);
    setFgDraft(null);
    onChangeSettings({ ...settings, colorMode: mode });
    if (mode === 'light' || mode === 'dark') {
      setEditingProfileMode(mode);
    }
  };

  const handleSelectTheme = (themeId: AppThemeId) => {
    setBgDraft(null);
    setFgDraft(null);
    updateProfile({
      themeId,
      accentColor: '',
      backgroundColor: '',
      foregroundColor: '',
    });
  };

  const handleBgInput = (raw: string) => {
    setBgDraft(raw);
    if (isValidHexColor(raw)) {
      updateProfile({ backgroundColor: normalizeHex(raw) });
    }
  };

  const handleFgInput = (raw: string) => {
    setFgDraft(raw);
    if (isValidHexColor(raw)) {
      updateProfile({ foregroundColor: normalizeHex(raw) });
    }
  };

  const handleCopySettings = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(settings, null, 2));
      setCopied(true);
      showToast('คัดลอกการตั้งค่าธีมเป็น JSON แล้ว');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('ไม่สามารถคัดลอกได้ กรุณาใช้ปุ่มดาวน์โหลด JSON แทน');
    }
  };

  const handleExportSettings = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'surin-hvac-display-theme.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('ส่งออกไฟล์การตั้งค่าธีมเรียบร้อยแล้ว');
  };

  const handleImportSettings = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const clean = sanitizeDisplaySettings(parsed);
      setBgDraft(null);
      setFgDraft(null);
      onChangeSettings(clean);
      showToast('นำเข้าการตั้งค่าธีมเรียบร้อยแล้ว');
    } catch {
      showToast('ไฟล์ JSON ไม่ถูกต้อง ไม่สามารถนำเข้าได้');
    }
  };

  const handleResetAll = () => {
    setBgDraft(null);
    setFgDraft(null);
    onChangeSettings({
      ...DEFAULT_DISPLAY_SETTINGS,
      lightProfile: { ...DEFAULT_DISPLAY_SETTINGS.lightProfile },
      darkProfile: { ...DEFAULT_DISPLAY_SETTINGS.darkProfile },
    });
    showToast('คืนค่าการแสดงผลเริ่มต้นแล้ว');
  };

  const accentPresetMatch = ACCENT_COLOR_PRESETS.find(
    (p) => p.hex.toUpperCase() === (targetProfile.accentColor || '').toUpperCase()
  );
  const currentAccentSwatch =
    targetProfile.accentColor || activeTheme.swatchPrimary;

  const sampleEmail = userEmail || 'surin.hospital11@gmail.com';
  const samplePhone = '086-566-5482';

  return (
    <div className="max-w-3xl space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">การแสดงผล</h2>
          <p className="text-sm text-slate-500 mt-0.5">
            เลือกสีและฟอนต์ที่แสดงในแอป
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportSettings}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>นำเข้า JSON</span>
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>คืนค่าเริ่มต้น</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="px-3.5 py-2 text-xs font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded-lg">
          {feedback}
        </div>
      )}

      {/* Primary Section: รูปแบบการแสดงผล */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-slate-700">รูปแบบการแสดงผล</h3>
          {settings.separateLightDark && (
            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setBgDraft(null);
                  setFgDraft(null);
                  setEditingProfileMode('light');
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeTargetMode === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                แก้ไขโหมดสว่าง
              </button>
              <button
                type="button"
                onClick={() => {
                  setBgDraft(null);
                  setFgDraft(null);
                  setEditingProfileMode('dark');
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  activeTargetMode === 'dark'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                แก้ไขโหมดมืด
              </button>
            </div>
          )}
        </div>

        <div className="border-t border-b border-slate-200 divide-y divide-slate-200 bg-white/60 rounded-xl px-4 sm:px-5 border">
          {/* 1. โหมดสี */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">โหมดสี</p>
              <p className="text-xs text-slate-500 mt-0.5">
                ใช้โหมดสว่างหรือโหมดมืด หรือปรับตามการตั้งค่าระบบของคุณ
              </p>
            </div>
            <div
              className="flex items-center gap-2 shrink-0"
              role="radiogroup"
              aria-label="เลือกโหมดสี"
            >
              {(
                [
                  { id: 'system', label: 'ตามระบบ' },
                  { id: 'light', label: 'โหมดสว่าง' },
                  { id: 'dark', label: 'โหมดมืด' },
                ] as { id: ColorMode; label: string }[]
              ).map((option) => {
                const active = settings.colorMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    title={option.label}
                    aria-label={option.label}
                    onClick={() => handleSelectColorMode(option.id)}
                    className={`p-1 rounded-xl border-2 transition-all cursor-pointer ${
                      active
                        ? 'border-slate-900 dark:border-teal-400 shadow-xs'
                        : 'border-transparent hover:border-slate-300'
                    }`}
                  >
                    <ModePreviewThumbnail mode={option.id} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. โหมดคอนทราสต์สูง */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">โหมดคอนทราสต์สูง</p>
              <p className="text-xs text-slate-500 mt-0.5">
                ทำให้มองเห็นข้อความ ไอคอน และตัวควบคุมที่มีสีจางได้ง่ายขึ้น
              </p>
            </div>
            <div className="shrink-0">
              <select
                aria-label="โหมดคอนทราสต์สูง"
                value={settings.highContrast ? 'on' : 'off'}
                onChange={(e) =>
                  onChangeSettings({
                    ...settings,
                    highContrast: e.target.value === 'on',
                  })
                }
                className="px-3.5 py-1.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-full hover:border-slate-400 transition-colors cursor-pointer min-w-[92px]"
              >
                <option value="off">ปิด</option>
                <option value="on">เปิด</option>
              </select>
            </div>
          </div>

          {/* 3. ธีม */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">ธีม</p>
              <p className="text-xs text-slate-500 mt-0.5">
                เริ่มจากธีมสำเร็จรูป แล้วปรับสีและแบบอักษร
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={handleExportSettings}
                title="ดาวน์โหลดการตั้งค่าธีม (JSON)"
                aria-label="ดาวน์โหลดการตั้งค่าธีมเป็น JSON"
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleCopySettings}
                title="คัดลอกการตั้งค่าธีม (JSON)"
                aria-label="คัดลอกการตั้งค่าธีม"
                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <div className="relative flex items-center bg-white border border-slate-300 rounded-full pl-2 pr-3 py-1">
                <span
                  className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-semibold mr-2 shrink-0 border border-slate-200"
                  style={{
                    backgroundColor: activeTheme.swatchCanvas,
                    color: activeTheme.swatchPrimary,
                  }}
                >
                  Aa
                </span>
                <select
                  aria-label="เลือกธีมสำเร็จรูป"
                  value={targetProfile.themeId}
                  onChange={(e) => handleSelectTheme(e.target.value as AppThemeId)}
                  className="bg-transparent text-sm font-medium text-slate-900 focus:outline-none cursor-pointer pr-1 border-0"
                >
                  {APP_THEMES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.shortName}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* 4. สีหลัก */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">สีหลัก</p>
              <p className="text-xs text-slate-500 mt-0.5">
                กำหนดสีสำหรับส่วนที่ไฮไลต์และตัวควบคุมที่เลือก
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative flex items-center bg-white border border-slate-300 rounded-full pl-2.5 pr-3 py-1 gap-2">
                <label
                  className="w-4 h-4 rounded-full border border-slate-300 shrink-0 cursor-pointer overflow-hidden relative"
                  style={{ backgroundColor: currentAccentSwatch }}
                  title="เลือกสีหลักเอง"
                >
                  <input
                    type="color"
                    aria-label="เลือกสีหลักแบบกำหนดเอง"
                    value={
                      isValidHexColor(currentAccentSwatch)
                        ? currentAccentSwatch
                        : '#0F766E'
                    }
                    onChange={(e) =>
                      updateProfile({ accentColor: normalizeHex(e.target.value) })
                    }
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  />
                </label>
                <select
                  aria-label="เลือกสีหลัก"
                  value={accentPresetMatch ? accentPresetMatch.hex : 'custom'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === 'custom') return;
                    updateProfile({ accentColor: val });
                  }}
                  className="bg-transparent text-sm font-medium text-slate-900 focus:outline-none cursor-pointer border-0"
                >
                  {ACCENT_COLOR_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.hex}>
                      {preset.label}
                    </option>
                  ))}
                  {!accentPresetMatch && (
                    <option value="custom">
                      กำหนดเอง ({targetProfile.accentColor})
                    </option>
                  )}
                </select>
              </div>
            </div>
          </div>

          {/* 5. พื้นหลัง */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">พื้นหลัง</p>
              <p className="text-xs text-slate-500 mt-0.5">
                ตั้งค่าสีพื้นหลังของคอนเทนต์ในแอป
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {targetProfile.backgroundColor && (
                <button
                  type="button"
                  onClick={() => {
                    setBgDraft(null);
                    updateProfile({ backgroundColor: '' });
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  รีเซ็ต
                </button>
              )}
              <div className="flex items-center gap-2 bg-white border border-slate-300 rounded-full pl-2 pr-3 py-1">
                <label
                  className="w-4.5 h-4.5 rounded-full border border-slate-300 shrink-0 cursor-pointer relative overflow-hidden"
                  style={{
                    backgroundColor: isValidHexColor(displayedBg)
                      ? displayedBg
                      : activeTheme.swatchCanvas,
                  }}
                  title="เลือกสีพื้นหลัง"
                >
                  <input
                    type="color"
                    aria-label="เลือกสีพื้นหลัง"
                    value={
                      isValidHexColor(displayedBg)
                        ? displayedBg
                        : activeTheme.swatchCanvas
                    }
                    onChange={(e) => {
                      const hex = normalizeHex(e.target.value);
                      setBgDraft(null);
                      updateProfile({ backgroundColor: hex });
                    }}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  />
                </label>
                <input
                  type="text"
                  aria-label="รหัสสีพื้นหลัง Hex"
                  value={displayedBg}
                  onChange={(e) => handleBgInput(e.target.value)}
                  onBlur={() => setBgDraft(null)}
                  maxLength={7}
                  className="w-[74px] bg-transparent font-mono text-xs font-medium text-slate-900 focus:outline-none border-0"
                />
              </div>
            </div>
          </div>

          {/* 6. พื้นหน้า */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">พื้นหน้า</p>
              <p className="text-xs text-slate-500 mt-0.5">เลือกสีข้อความหลัก</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {targetProfile.foregroundColor && (
                <button
                  type="button"
                  onClick={() => {
                    setFgDraft(null);
                    updateProfile({ foregroundColor: '' });
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  รีเซ็ต
                </button>
              )}
              <div className="flex items-center gap-2 bg-white border border-slate-300 rounded-full pl-2 pr-3 py-1">
                <label
                  className="w-4.5 h-4.5 rounded-full border border-slate-300 shrink-0 cursor-pointer relative overflow-hidden"
                  style={{
                    backgroundColor: isValidHexColor(displayedFg)
                      ? displayedFg
                      : activeTheme.defaultText,
                  }}
                  title="เลือกสีข้อความหลัก"
                >
                  <input
                    type="color"
                    aria-label="เลือกสีข้อความหลัก"
                    value={
                      isValidHexColor(displayedFg)
                        ? displayedFg
                        : activeTheme.defaultText
                    }
                    onChange={(e) => {
                      const hex = normalizeHex(e.target.value);
                      setFgDraft(null);
                      updateProfile({ foregroundColor: hex });
                    }}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                  />
                </label>
                <input
                  type="text"
                  aria-label="รหัสสีข้อความหลัก Hex"
                  value={displayedFg}
                  onChange={(e) => handleFgInput(e.target.value)}
                  onBlur={() => setFgDraft(null)}
                  maxLength={7}
                  className="w-[74px] bg-transparent font-mono text-xs font-medium text-slate-900 focus:outline-none border-0"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Advanced Settings Toggle */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          aria-expanded={advancedOpen}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium text-slate-900 bg-white border border-slate-900/80 dark:border-slate-400 rounded-full hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <span>การตั้งค่าขั้นสูง</span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${
              advancedOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {/* Advanced Settings Panel */}
      {advancedOpen && (
        <section className="border-t border-b border-slate-200 divide-y divide-slate-200 bg-white/60 rounded-xl px-4 sm:px-5 border">
          {/* Font Family */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">แบบอักษรหลัก (ฟอนต์)</p>
              <p className="text-xs text-slate-500 mt-0.5">
                เลือกฟอนต์ภาษาไทยที่ใช้แสดงผลทั่วทั้งระบบ
              </p>
            </div>
            <select
              aria-label="เลือกแบบอักษรหลัก"
              value={settings.fontFamily}
              onChange={(e) =>
                onChangeSettings({
                  ...settings,
                  fontFamily: e.target.value as UiFontFamily,
                })
              }
              className="px-3 py-1.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg cursor-pointer shrink-0"
            >
              {FONT_FAMILY_OPTIONS.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </select>
          </div>

          {/* 1. ขนาดแบบอักษร UI */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">ขนาดแบบอักษร UI</p>
              <p className="text-xs text-slate-500 mt-0.5">
                ปรับขนาดแบบอักษรพื้นฐานที่ใช้ในระบบ (12–20 px)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="number"
                min={12}
                max={20}
                step={1}
                aria-label="ขนาดแบบอักษร UI (px)"
                value={settings.uiFontSize}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onChangeSettings({
                    ...settings,
                    uiFontSize: Math.max(12, Math.min(20, Math.round(val))),
                  });
                }}
                className="w-20 px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg text-center"
              />
              <span className="text-xs text-slate-500 w-5">px</span>
            </div>
          </div>

          {/* 2. ขนาดแบบอักษรสำหรับรหัส/โค้ด */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                ขนาดแบบอักษรสำหรับโค้ด / รหัสครุภัณฑ์
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                ปรับขนาดแบบอักษร Monospace สำหรับรหัสเครื่อง ค่าแรงดัน และตัวเลขตาราง (10–18 px)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                type="number"
                min={10}
                max={18}
                step={1}
                aria-label="ขนาดแบบอักษรสำหรับโค้ด (px)"
                value={settings.codeFontSize}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val)) return;
                  onChangeSettings({
                    ...settings,
                    codeFontSize: Math.max(10, Math.min(18, Math.round(val))),
                  });
                }}
                className="w-20 px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg text-center"
              />
              <span className="text-xs text-slate-500 w-5">px</span>
            </div>
          </div>

          {/* 3. ลดการเคลื่อนไหว */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">ลดการเคลื่อนไหว</p>
              <p className="text-xs text-slate-500 mt-0.5">
                ลดแอนิเมชันหรือใช้ตามระบบ
              </p>
            </div>
            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-full border border-slate-200 shrink-0">
              {(
                [
                  { id: 'system', label: 'ระบบ' },
                  { id: 'on', label: 'เปิด' },
                  { id: 'off', label: 'ปิด' },
                ] as { id: ReduceMotionMode; label: string }[]
              ).map((opt) => {
                const active = settings.reduceMotion === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeSettings({ ...settings, reduceMotion: opt.id })
                    }
                    className={`px-3.5 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. แยกการตั้งค่าโหมดสว่างและโหมดมืด */}
          <div className="py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                แยกการตั้งค่าโหมดสว่างและโหมดมืด
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                เลือกธีม สี และแบบอักษรสำหรับแต่ละโหมดแยกจากกัน
              </p>
            </div>
            <ToggleSwitch
              checked={settings.separateLightDark}
              label="แยกการตั้งค่าโหมดสว่างและโหมดมืด"
              onToggle={() => {
                setBgDraft(null);
                setFgDraft(null);
                setEditingProfileMode(effectiveMode);
                onChangeSettings({
                  ...settings,
                  separateLightDark: !settings.separateLightDark,
                });
              }}
            />
          </div>

          {/* 5. โหมดสตรีมเมอร์ */}
          <div className="py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">โหมดสตรีมเมอร์</p>
              <p className="text-xs text-slate-500 mt-0.5">
                ซ่อนและปกปิดข้อมูลที่มีความละเอียดอ่อน เช่น อีเมล ชื่อผู้ใช้ และหมายเลขโทรศัพท์เมื่อนำเสนอหน้าจอ
              </p>
            </div>
            <ToggleSwitch
              checked={settings.streamerMode}
              label="โหมดสตรีมเมอร์"
              onToggle={() =>
                onChangeSettings({
                  ...settings,
                  streamerMode: !settings.streamerMode,
                })
              }
            />
          </div>

          {/* 6. เครื่องหมายแสดงความแตกต่าง */}
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                เครื่องหมายแสดงความแตกต่าง
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                แสดงค่าส่วนต่างและการเปลี่ยนแปลงด้วยสีหรือเครื่องหมาย +/−
              </p>
            </div>
            <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-full border border-slate-200 shrink-0">
              {(
                [
                  { id: 'color', label: 'สี' },
                  { id: 'symbols', label: '+/−' },
                ] as { id: DiffIndicatorStyle; label: string }[]
              ).map((opt) => {
                const active = settings.diffIndicatorStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() =>
                      onChangeSettings({
                        ...settings,
                        diffIndicatorStyle: opt.id,
                      })
                    }
                    className={`px-3.5 py-1 text-xs font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap min-w-[52px] ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Live Preview Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-slate-600">
            ตัวอย่างการแสดงผลจริง
          </h4>
          <span className="text-xs text-slate-500">
            {FONT_FAMILY_OPTIONS.find((f) => f.id === settings.fontFamily)?.label} ·{' '}
            {settings.uiFontSize}px / รหัส {settings.codeFontSize}px
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-1 border-t border-slate-100">
          <div className="space-y-1">
            <p className="text-slate-500">ข้อมูลติดต่อ (โหมดสตรีมเมอร์)</p>
            <p className="font-mono text-slate-800 truncate">
              {maskEmailValue(sampleEmail, settings.streamerMode)}
            </p>
            <p className="font-mono text-slate-600">
              {maskPhoneValue(samplePhone, settings.streamerMode)}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-slate-500">ค่าส่วนต่างแรงดัน / อุณหภูมิ</p>
            <div className="flex items-center gap-3 font-mono tabular-nums">
              {settings.diffIndicatorStyle === 'symbols' ? (
                <>
                  <span className="font-semibold text-emerald-700">+1.2 Pa</span>
                  <span className="font-semibold text-rose-700">−0.8 °C</span>
                </>
              ) : (
                <>
                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                    1.2 Pa
                  </span>
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-semibold">
                    0.8 °C
                  </span>
                </>
              )}
            </div>
          </div>
          <div className="flex items-end sm:justify-end">
            <span className="inline-flex items-center px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg">
              ปุ่มสีหลักของระบบ
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
