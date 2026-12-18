import type { AppThemeId } from '../types/hvac';

export interface AppThemeOption {
  id: AppThemeId;
  name: string;
  shortName: string;
  description: string;
  isDark: boolean;
  swatchPrimary: string;
  swatchSidebar: string;
  swatchCanvas: string;
}

export const APP_THEMES: AppThemeOption[] = [
  {
    id: 'surin-teal',
    name: 'เขียวมรกตการแพทย์',
    shortName: 'มรกตการแพทย์',
    description: 'โทนมาตรฐานวิศวกรรมโรงพยาบาล สุขุม อ่านง่าย',
    isDark: false,
    swatchPrimary: '#0F766E',
    swatchSidebar: '#0B1524',
    swatchCanvas: '#F8FAFC',
  },
  {
    id: 'royal-navy',
    name: 'น้ำเงินกรมท่าโรงพยาบาล',
    shortName: 'น้ำเงินกรมท่า',
    description: 'โทนน้ำเงินราชการและงานบริหารอาคาร',
    isDark: false,
    swatchPrimary: '#1D4ED8',
    swatchSidebar: '#0C1933',
    swatchCanvas: '#F5F8FC',
  },
  {
    id: 'emerald-care',
    name: 'เขียวสาธารณสุข',
    shortName: 'เขียวสาธารณสุข',
    description: 'โทนเขียวกระทรวงสาธารณสุข สบายตา',
    isDark: false,
    swatchPrimary: '#047857',
    swatchSidebar: '#0A1F1A',
    swatchCanvas: '#F6FAF8',
  },
  {
    id: 'indigo-tech',
    name: 'ครามวิศวกรรม',
    shortName: 'ครามวิศวกรรม',
    description: 'โทนครามเทคนิคสำหรับงานวิเคราะห์ข้อมูล',
    isDark: false,
    swatchPrimary: '#4338CA',
    swatchSidebar: '#121633',
    swatchCanvas: '#F7F8FC',
  },
  {
    id: 'warm-amber',
    name: 'ทองอำพันสุรินทร์',
    shortName: 'ทองอำพัน',
    description: 'โทนอบอุ่นลดแสงสีฟ้า สำหรับใช้งานต่อเนื่อง',
    isDark: false,
    swatchPrimary: '#B45309',
    swatchSidebar: '#1C1714',
    swatchCanvas: '#FAF8F5',
  },
  {
    id: 'midnight-dark',
    name: 'โหมดกลางคืน (Control Room)',
    shortName: 'กลางคืน Dark',
    description: 'โหมดมืดถนอมสายตา สำหรับห้องควบคุมเวรดึก',
    isDark: true,
    swatchPrimary: '#0D9488',
    swatchSidebar: '#090F1A',
    swatchCanvas: '#0B1120',
  },
];

const THEME_STORAGE_KEY = 'surin_hvac_theme_v1';

export function getStoredThemeId(): AppThemeId {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw && APP_THEMES.some((t) => t.id === raw)) {
      return raw as AppThemeId;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return 'surin-teal';
}

export function applyAppTheme(themeId: AppThemeId): void {
  const theme = APP_THEMES.find((t) => t.id === themeId) || APP_THEMES[0];
  const root = document.documentElement;
  root.setAttribute('data-theme', theme.id);
  if (theme.isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme.id);
  } catch {
    // Ignore storage write errors
  }
}
