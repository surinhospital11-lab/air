import { useEffect, useState } from 'react';
import { FileText, LayoutGrid, Rows3 } from 'lucide-react';
import type { ViewMode } from '../types/hvac';

interface ViewModeSwitcherProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  className?: string;
}

const MODES: { id: ViewMode; label: string; icon: typeof Rows3 }[] = [
  { id: 'table', label: 'แถว', icon: Rows3 },
  { id: 'card', label: 'ป้าย', icon: LayoutGrid },
  { id: 'detail', label: 'แบบละเอียด', icon: FileText },
];

export function ViewModeSwitcher({ value, onChange, className = '' }: ViewModeSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="เลือกรูปแบบมุมมอง"
      className={`inline-flex items-center gap-0.5 p-0.5 bg-slate-100 border border-slate-200 rounded-lg shrink-0 ${className}`}
    >
      {MODES.map((m) => {
        const Icon = m.icon;
        const active = value === m.id;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => onChange(m.id)}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-white text-teal-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function useViewMode(storageKey: string, defaultMode: ViewMode = 'table') {
  const [mode, setMode] = useState<ViewMode>(() => {
    try {
      const saved = window.localStorage.getItem(`surin_hvac_view_${storageKey}`);
      if (saved === 'table' || saved === 'card' || saved === 'detail') {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return defaultMode;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(`surin_hvac_view_${storageKey}`, mode);
    } catch {
      // Ignore storage write errors
    }
  }, [storageKey, mode]);

  return [mode, setMode] as const;
}
