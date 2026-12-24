import type {
  AppThemeId,
  ColorMode,
  DisplaySettings,
  ModeAppearanceProfile,
  UiFontFamily,
} from '../types/hvac';

export interface AppThemeOption {
  id: AppThemeId;
  name: string;
  shortName: string;
  description: string;
  isDark: boolean;
  swatchPrimary: string;
  swatchSidebar: string;
  swatchCanvas: string;
  defaultText: string;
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
    defaultText: '#0F172A',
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
    defaultText: '#0F172A',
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
    defaultText: '#0F172A',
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
    defaultText: '#0F172A',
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
    defaultText: '#1C1917',
  },
  {
    id: 'midnight-dark',
    name: 'โหมดกลางคืน (Control Room)',
    shortName: 'กลางคืน Dark',
    description: 'โหมดมืดถนอมสายตา สำหรับห้องควบคุมเวรดึก',
    isDark: true,
    swatchPrimary: '#0D9488',
    swatchSidebar: '#070C16',
    swatchCanvas: '#0B1120',
    defaultText: '#F1F5F9',
  },
];

export interface AccentColorPreset {
  id: string;
  label: string;
  hex: string; // '' = theme default
}

export const ACCENT_COLOR_PRESETS: AccentColorPreset[] = [
  { id: 'default', label: 'ค่าเริ่มต้น', hex: '' },
  { id: 'teal', label: 'เขียวมรกต', hex: '#0F766E' },
  { id: 'blue', label: 'น้ำเงินราชการ', hex: '#2563EB' },
  { id: 'emerald', label: 'เขียวสาธารณสุข', hex: '#059669' },
  { id: 'indigo', label: 'น้ำเงินคราม', hex: '#4F46E5' },
  { id: 'amber', label: 'ส้มอำพัน', hex: '#D97706' },
  { id: 'rose', label: 'แดงทับทิม', hex: '#BE123C' },
  { id: 'slate', label: 'เทาเข้มสุขุม', hex: '#334155' },
];

export interface FontFamilyOption {
  id: UiFontFamily;
  label: string;
  description: string;
  cssValue: string;
}

export const FONT_FAMILY_OPTIONS: FontFamilyOption[] = [
  {
    id: 'ibm-plex',
    label: 'IBM Plex Sans Thai',
    description: 'คมชัด ทันสมัย เหมาะกับข้อมูลและตัวเลข',
    cssValue: '"IBM Plex Sans Thai", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'sarabun',
    label: 'Sarabun (สารบรรณ)',
    description: 'มาตรฐานเอกสารราชการไทย อ่านต่อเนื่องสบายตา',
    cssValue: '"Sarabun", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'noto-thai',
    label: 'Noto Sans Thai',
    description: 'เรียบง่าย เป็นกลาง รองรับทุกขนาดหน้าจอ',
    cssValue: '"Noto Sans Thai", ui-sans-serif, system-ui, sans-serif',
  },
  {
    id: 'prompt',
    label: 'Prompt',
    description: 'โมเดิร์น โปร่งตา หัวข้อเด่นชัด',
    cssValue: '"Prompt", ui-sans-serif, system-ui, sans-serif',
  },
];

export const DEFAULT_LIGHT_PROFILE: ModeAppearanceProfile = {
  themeId: 'surin-teal',
  accentColor: '',
  backgroundColor: '',
  foregroundColor: '',
};

export const DEFAULT_DARK_PROFILE: ModeAppearanceProfile = {
  themeId: 'midnight-dark',
  accentColor: '',
  backgroundColor: '',
  foregroundColor: '',
};

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  colorMode: 'light',
  highContrast: false,
  separateLightDark: false,
  lightProfile: { ...DEFAULT_LIGHT_PROFILE },
  darkProfile: { ...DEFAULT_DARK_PROFILE },
  fontFamily: 'ibm-plex',
  uiFontSize: 14,
  codeFontSize: 12,
  reduceMotion: 'system',
  streamerMode: false,
  diffIndicatorStyle: 'color',
};

const THEME_STORAGE_KEY = 'surin_hvac_theme_v1';
const DISPLAY_SETTINGS_KEY = 'surin_hvac_display_settings_v2';

const TEAL_SCALE_VARS = [
  '--color-teal-50',
  '--color-teal-100',
  '--color-teal-200',
  '--color-teal-300',
  '--color-teal-400',
  '--color-teal-500',
  '--color-teal-600',
  '--color-teal-700',
  '--color-teal-800',
  '--color-teal-900',
  '--color-teal-950',
] as const;

export function isValidHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value.trim());
}

export function normalizeHex(value: string): string {
  const cleaned = value.trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(cleaned)) {
    return cleaned.toUpperCase();
  }
  return cleaned;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(baseHex: string, targetHex: string, weight: number): string {
  const [r1, g1, b1] = hexToRgb(baseHex);
  const [r2, g2, b2] = hexToRgb(targetHex);
  return rgbToHex(
    r1 + (r2 - r1) * weight,
    g1 + (g2 - g1) * weight,
    b1 + (b2 - b1) * weight
  );
}

function sanitizeProfile(
  input: Partial<ModeAppearanceProfile> | undefined,
  fallback: ModeAppearanceProfile
): ModeAppearanceProfile {
  const validTheme =
    input?.themeId && APP_THEMES.some((t) => t.id === input.themeId)
      ? input.themeId
      : fallback.themeId;
  return {
    themeId: validTheme,
    accentColor:
      typeof input?.accentColor === 'string' &&
      (input.accentColor === '' || isValidHexColor(input.accentColor))
        ? input.accentColor.toUpperCase()
        : fallback.accentColor,
    backgroundColor:
      typeof input?.backgroundColor === 'string' &&
      (input.backgroundColor === '' || isValidHexColor(input.backgroundColor))
        ? input.backgroundColor.toUpperCase()
        : fallback.backgroundColor,
    foregroundColor:
      typeof input?.foregroundColor === 'string' &&
      (input.foregroundColor === '' || isValidHexColor(input.foregroundColor))
        ? input.foregroundColor.toUpperCase()
        : fallback.foregroundColor,
  };
}

export function sanitizeDisplaySettings(raw: unknown): DisplaySettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_DISPLAY_SETTINGS,
      lightProfile: { ...DEFAULT_LIGHT_PROFILE },
      darkProfile: { ...DEFAULT_DARK_PROFILE },
    };
  }
  const obj = raw as Partial<DisplaySettings>;
  const colorMode: ColorMode =
    obj.colorMode === 'system' || obj.colorMode === 'light' || obj.colorMode === 'dark'
      ? obj.colorMode
      : 'light';
  const fontFamily: UiFontFamily = FONT_FAMILY_OPTIONS.some((f) => f.id === obj.fontFamily)
    ? (obj.fontFamily as UiFontFamily)
    : 'ibm-plex';
  const uiFontSize =
    typeof obj.uiFontSize === 'number' && Number.isFinite(obj.uiFontSize)
      ? Math.max(12, Math.min(20, Math.round(obj.uiFontSize)))
      : 14;
  const codeFontSize =
    typeof obj.codeFontSize === 'number' && Number.isFinite(obj.codeFontSize)
      ? Math.max(10, Math.min(18, Math.round(obj.codeFontSize)))
      : 12;
  const reduceMotion =
    obj.reduceMotion === 'system' || obj.reduceMotion === 'on' || obj.reduceMotion === 'off'
      ? obj.reduceMotion
      : 'system';
  const diffIndicatorStyle =
    obj.diffIndicatorStyle === 'color' || obj.diffIndicatorStyle === 'symbols'
      ? obj.diffIndicatorStyle
      : 'color';

  return {
    colorMode,
    highContrast: Boolean(obj.highContrast),
    separateLightDark: Boolean(obj.separateLightDark),
    lightProfile: sanitizeProfile(obj.lightProfile, DEFAULT_LIGHT_PROFILE),
    darkProfile: sanitizeProfile(obj.darkProfile, DEFAULT_DARK_PROFILE),
    fontFamily,
    uiFontSize,
    codeFontSize,
    reduceMotion,
    streamerMode: Boolean(obj.streamerMode),
    diffIndicatorStyle,
  };
}

export function loadDisplaySettings(): DisplaySettings {
  try {
    const saved = window.localStorage.getItem(DISPLAY_SETTINGS_KEY);
    if (saved) {
      return sanitizeDisplaySettings(JSON.parse(saved));
    }
    // Migrate legacy v1 single theme selection cleanly
    const legacyTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (legacyTheme && APP_THEMES.some((t) => t.id === legacyTheme)) {
      if (legacyTheme === 'midnight-dark') {
        return {
          ...DEFAULT_DISPLAY_SETTINGS,
          colorMode: 'dark',
          lightProfile: { ...DEFAULT_LIGHT_PROFILE },
          darkProfile: { ...DEFAULT_DARK_PROFILE, themeId: 'midnight-dark' },
        };
      }
      return {
        ...DEFAULT_DISPLAY_SETTINGS,
        colorMode: 'light',
        lightProfile: { ...DEFAULT_LIGHT_PROFILE, themeId: legacyTheme as AppThemeId },
        darkProfile: { ...DEFAULT_DARK_PROFILE },
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return sanitizeDisplaySettings(null);
}

export function saveDisplaySettings(settings: DisplaySettings): void {
  try {
    window.localStorage.setItem(DISPLAY_SETTINGS_KEY, JSON.stringify(settings));
    const effectiveMode = resolveEffectiveMode(settings.colorMode);
    const activeTheme = getActiveThemeId(settings, effectiveMode);
    window.localStorage.setItem(THEME_STORAGE_KEY, activeTheme);
  } catch {
    // Ignore storage write errors
  }
}

export function resolveEffectiveMode(colorMode: ColorMode): 'light' | 'dark' {
  if (colorMode === 'dark') return 'dark';
  if (colorMode === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

export function getActiveProfile(
  settings: DisplaySettings,
  effectiveMode: 'light' | 'dark'
): ModeAppearanceProfile {
  if (settings.separateLightDark) {
    return effectiveMode === 'dark' ? settings.darkProfile : settings.lightProfile;
  }
  // When unified, lightProfile stores the shared preset/accent; bg/fg follow mode if not overridden
  return effectiveMode === 'dark' ? settings.darkProfile : settings.lightProfile;
}

export function getActiveThemeId(
  settings: DisplaySettings,
  effectiveMode: 'light' | 'dark'
): AppThemeId {
  if (effectiveMode === 'dark') {
    return settings.separateLightDark ? settings.darkProfile.themeId : 'midnight-dark';
  }
  return settings.lightProfile.themeId === 'midnight-dark'
    ? 'surin-teal'
    : settings.lightProfile.themeId;
}

export function applyDisplaySettings(settings: DisplaySettings): 'light' | 'dark' {
  const root = document.documentElement;
  const effectiveMode = resolveEffectiveMode(settings.colorMode);
  const isDark = effectiveMode === 'dark';

  const profile = settings.separateLightDark
    ? isDark
      ? settings.darkProfile
      : settings.lightProfile
    : {
        themeId: isDark ? ('midnight-dark' as AppThemeId) : settings.lightProfile.themeId,
        accentColor: settings.lightProfile.accentColor,
        backgroundColor: isDark
          ? settings.darkProfile.backgroundColor
          : settings.lightProfile.backgroundColor,
        foregroundColor: isDark
          ? settings.darkProfile.foregroundColor
          : settings.lightProfile.foregroundColor,
      };

  const resolvedThemeId: AppThemeId =
    isDark && profile.themeId !== 'midnight-dark'
      ? 'midnight-dark'
      : !isDark && profile.themeId === 'midnight-dark'
        ? 'surin-teal'
        : profile.themeId;

  const theme = APP_THEMES.find((t) => t.id === resolvedThemeId) || APP_THEMES[0];
  root.setAttribute('data-theme', theme.id);
  root.classList.toggle('dark', isDark);
  root.classList.toggle('high-contrast', settings.highContrast);

  const shouldReduceMotion =
    settings.reduceMotion === 'on' ||
    (settings.reduceMotion === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  root.classList.toggle('reduce-motion', shouldReduceMotion);
  root.classList.toggle('streamer-mode', settings.streamerMode);

  // Font family
  const fontOption =
    FONT_FAMILY_OPTIONS.find((f) => f.id === settings.fontFamily) || FONT_FAMILY_OPTIONS[0];
  root.style.setProperty('--font-sans', fontOption.cssValue);

  // UI & code font sizes (14px UI baseline = 16px root rem so Tailwind utilities stay true at default)
  const rootPx = (settings.uiFontSize / 14) * 16;
  root.style.fontSize = `${rootPx.toFixed(2)}px`;
  root.style.setProperty('--ui-font-size', `${settings.uiFontSize}px`);
  root.style.setProperty('--code-font-size', `${settings.codeFontSize}px`);

  // Accent color overrides (maps to --color-teal-50..950)
  const activeAccent =
    isValidHexColor(profile.accentColor)
      ? profile.accentColor
      : isDark && settings.separateLightDark && settings.darkProfile.themeId !== 'midnight-dark'
        ? (APP_THEMES.find((t) => t.id === settings.darkProfile.themeId)?.swatchPrimary || '')
        : '';

  if (activeAccent && isValidHexColor(activeAccent)) {
    if (isDark) {
      root.style.setProperty('--color-teal-50', mixHex(activeAccent, '#0B1120', 0.85));
      root.style.setProperty('--color-teal-100', mixHex(activeAccent, '#0B1120', 0.72));
      root.style.setProperty('--color-teal-200', mixHex(activeAccent, '#0B1120', 0.55));
      root.style.setProperty('--color-teal-300', mixHex(activeAccent, '#FFFFFF', 0.45));
      root.style.setProperty('--color-teal-400', mixHex(activeAccent, '#FFFFFF', 0.25));
      root.style.setProperty('--color-teal-500', mixHex(activeAccent, '#FFFFFF', 0.1));
      root.style.setProperty('--color-teal-600', activeAccent);
      root.style.setProperty('--color-teal-700', activeAccent);
      root.style.setProperty('--color-teal-800', mixHex(activeAccent, '#000000', 0.18));
      root.style.setProperty('--color-teal-900', mixHex(activeAccent, '#FFFFFF', 0.78));
      root.style.setProperty('--color-teal-950', mixHex(activeAccent, '#FFFFFF', 0.9));
    } else {
      root.style.setProperty('--color-teal-50', mixHex(activeAccent, '#FFFFFF', 0.93));
      root.style.setProperty('--color-teal-100', mixHex(activeAccent, '#FFFFFF', 0.84));
      root.style.setProperty('--color-teal-200', mixHex(activeAccent, '#FFFFFF', 0.68));
      root.style.setProperty('--color-teal-300', mixHex(activeAccent, '#FFFFFF', 0.48));
      root.style.setProperty('--color-teal-400', mixHex(activeAccent, '#FFFFFF', 0.26));
      root.style.setProperty('--color-teal-500', mixHex(activeAccent, '#FFFFFF', 0.08));
      root.style.setProperty('--color-teal-600', mixHex(activeAccent, '#000000', 0.04));
      root.style.setProperty('--color-teal-700', activeAccent);
      root.style.setProperty('--color-teal-800', mixHex(activeAccent, '#000000', 0.16));
      root.style.setProperty('--color-teal-900', mixHex(activeAccent, '#000000', 0.3));
      root.style.setProperty('--color-teal-950', mixHex(activeAccent, '#000000', 0.45));
    }
    root.style.setProperty('--accent-color', activeAccent);
  } else {
    TEAL_SCALE_VARS.forEach((v) => root.style.removeProperty(v));
    root.style.removeProperty('--accent-color');
  }

  // Custom background color
  if (isValidHexColor(profile.backgroundColor)) {
    const bg = profile.backgroundColor;
    root.style.setProperty('--theme-canvas-bg', bg);
    root.style.setProperty('--custom-canvas-bg', bg);
    root.style.setProperty(
      '--custom-surface-bg',
      isDark ? mixHex(bg, '#FFFFFF', 0.06) : mixHex(bg, '#FFFFFF', 0.72)
    );
    root.setAttribute('data-custom-bg', 'true');
  } else {
    root.style.removeProperty('--theme-canvas-bg');
    root.style.removeProperty('--custom-canvas-bg');
    root.style.removeProperty('--custom-surface-bg');
    root.removeAttribute('data-custom-bg');
  }

  // Custom foreground / primary text color
  if (isValidHexColor(profile.foregroundColor)) {
    const fg = profile.foregroundColor;
    root.style.setProperty('--theme-text', fg);
    root.style.setProperty('--custom-fg', fg);
    root.style.setProperty(
      '--custom-fg-muted',
      isDark ? mixHex(fg, '#0B1120', 0.32) : mixHex(fg, '#FFFFFF', 0.38)
    );
    root.setAttribute('data-custom-fg', 'true');
  } else {
    root.style.removeProperty('--theme-text');
    root.style.removeProperty('--custom-fg');
    root.style.removeProperty('--custom-fg-muted');
    root.removeAttribute('data-custom-fg');
  }

  saveDisplaySettings(settings);
  return effectiveMode;
}

// Legacy helpers retained for seamless compatibility
export function getStoredThemeId(): AppThemeId {
  const s = loadDisplaySettings();
  return getActiveThemeId(s, resolveEffectiveMode(s.colorMode));
}

export function applyAppTheme(themeId: AppThemeId): void {
  const current = loadDisplaySettings();
  const isDark = themeId === 'midnight-dark';
  const next: DisplaySettings = {
    ...current,
    colorMode: isDark ? 'dark' : 'light',
    lightProfile: isDark
      ? current.lightProfile
      : { ...current.lightProfile, themeId },
    darkProfile: isDark
      ? { ...current.darkProfile, themeId: 'midnight-dark' }
      : current.darkProfile,
  };
  applyDisplaySettings(next);
}

// Streamer / Privacy masking helpers
export function maskEmailValue(email: string, enabled: boolean): string {
  if (!enabled || !email) return email;
  const parts = email.split('@');
  if (parts.length !== 2) return maskGenericValue(email, true);
  const [local, domain] = parts;
  const visibleLocal = local.length <= 2 ? local.charAt(0) : local.slice(0, 2);
  const domainParts = domain.split('.');
  const dHead = domainParts[0] || '';
  const dTail = domainParts.slice(1).join('.');
  const maskedDomain =
    dHead.length <= 2 ? `${dHead.charAt(0)}***` : `${dHead.slice(0, 1)}***`;
  return `${visibleLocal}***@${maskedDomain}${dTail ? `.${dTail}` : ''}`;
}

export function maskPhoneValue(phone: string, enabled: boolean): string {
  if (!enabled || !phone) return phone;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7) return '•••-••••';
  return `${digits.slice(0, 3)}-•••-${digits.slice(-2)}`;
}

export function maskGenericValue(text: string, enabled: boolean): string {
  if (!enabled || !text) return text;
  if (text.length <= 2) return '••';
  return `${text.slice(0, 1)}••••${text.slice(-1)}`;
}
