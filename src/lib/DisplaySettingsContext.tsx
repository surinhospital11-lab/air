import React, { createContext, useContext } from 'react';
import type { DiffIndicatorStyle, DisplaySettings } from '../types/hvac';
import {
  DEFAULT_DISPLAY_SETTINGS,
  maskEmailValue,
  maskPhoneValue,
} from './themes';

interface DisplaySettingsContextValue {
  settings: DisplaySettings;
  effectiveMode: 'light' | 'dark';
  streamerMode: boolean;
  diffIndicatorStyle: DiffIndicatorStyle;
  maskEmail: (email: string) => string;
  maskPhone: (phone: string) => string;
}

const DisplaySettingsContext = createContext<DisplaySettingsContextValue>({
  settings: DEFAULT_DISPLAY_SETTINGS,
  effectiveMode: 'light',
  streamerMode: false,
  diffIndicatorStyle: 'color',
  maskEmail: (v) => v,
  maskPhone: (v) => v,
});

interface DisplaySettingsProviderProps {
  settings: DisplaySettings;
  effectiveMode: 'light' | 'dark';
  children: React.ReactNode;
}

export function DisplaySettingsProvider({
  settings,
  effectiveMode,
  children,
}: DisplaySettingsProviderProps) {
  const value: DisplaySettingsContextValue = {
    settings,
    effectiveMode,
    streamerMode: settings.streamerMode,
    diffIndicatorStyle: settings.diffIndicatorStyle,
    maskEmail: (email: string) => maskEmailValue(email, settings.streamerMode),
    maskPhone: (phone: string) => maskPhoneValue(phone, settings.streamerMode),
  };

  return (
    <DisplaySettingsContext.Provider value={value}>
      {children}
    </DisplaySettingsContext.Provider>
  );
}

export function useDisplaySettings() {
  return useContext(DisplaySettingsContext);
}
