import { useState } from 'react';
import { Check, Palette, SlidersHorizontal, X } from 'lucide-react';
import { APP_THEMES } from '../lib/themes';
import type { AppThemeId } from '../types/hvac';

interface ThemePickerProps {
  themeId: AppThemeId;
  onChangeTheme: (id: AppThemeId) => void;
  onOpenDisplaySettings?: () => void;
  variant?: 'sidebar' | 'inline';
}

export function ThemePicker({
  themeId,
  onChangeTheme,
  onOpenDisplaySettings,
  variant = 'sidebar',
}: ThemePickerProps) {
  const [open, setOpen] = useState(false);
  const activeTheme = APP_THEMES.find((t) => t.id === themeId) || APP_THEMES[0];

  if (variant === 'inline') {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white">
        <Palette className="w-3.5 h-3.5 text-slate-500 shrink-0" />
        <span className="text-xs text-slate-600 hidden sm:inline whitespace-nowrap">ธีมสี:</span>
        <div className="flex items-center gap-1.5">
          {APP_THEMES.map((theme) => {
            const selected = theme.id === themeId;
            return (
              <button
                key={theme.id}
                type="button"
                title={theme.name}
                aria-label={`เปลี่ยนธีมสี ${theme.name}`}
                onClick={() => onChangeTheme(theme.id)}
                className={`w-5 h-5 rounded-full flex items-center justify-center border transition-transform cursor-pointer ${
                  selected
                    ? 'scale-110 ring-2 ring-offset-1 ring-slate-500 border-white'
                    : 'border-slate-300 hover:scale-105'
                }`}
                style={{ backgroundColor: theme.isDark ? '#0f172a' : theme.swatchPrimary }}
              >
                {selected && <Check className="w-3 h-3 text-white" />}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white border border-slate-700/90 hover:border-slate-500 rounded-lg transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className="w-3.5 h-3.5 rounded-full border border-white/40 shrink-0"
            style={{ backgroundColor: activeTheme.swatchPrimary }}
          />
          <span className="truncate">ธีม: {activeTheme.shortName}</span>
        </span>
        <Palette className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute bottom-full left-0 right-0 mb-2 bg-slate-900 border border-slate-700 rounded-xl shadow-xl p-3 z-50 space-y-2">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
            <span className="text-xs font-semibold text-white">เลือกสีธีมระบบ (6 แบบ)</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="ปิดหน้าต่างเลือกธีม"
              className="p-1 text-slate-400 hover:text-white rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {APP_THEMES.map((theme) => {
              const selected = theme.id === themeId;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => {
                    onChangeTheme(theme.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-slate-800 text-white ring-1 ring-teal-500'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex items-center shrink-0 overflow-hidden rounded-md border border-slate-600 w-7 h-5">
                      <span
                        className="w-3.5 h-full"
                        style={{ backgroundColor: theme.swatchSidebar }}
                      />
                      <span
                        className="w-3.5 h-full"
                        style={{ backgroundColor: theme.swatchPrimary }}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{theme.name}</p>
                      <p className="text-[11px] text-slate-400 truncate">{theme.description}</p>
                    </div>
                  </div>
                  {selected && <Check className="w-3.5 h-3.5 text-teal-400 shrink-0" />}
                </button>
              );
            })}
          </div>
          {onOpenDisplaySettings && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenDisplaySettings();
              }}
              className="w-full mt-1 pt-2 border-t border-slate-800 flex items-center justify-center gap-1.5 text-xs font-medium text-teal-300 hover:text-teal-200 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>ตั้งค่าการแสดงผลขั้นสูง...</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
