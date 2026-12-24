import React, { useState } from 'react';
import {
  Activity,
  ClipboardCheck,
  CalendarClock,
  Wrench,
  Gauge,
  Thermometer,
  Cpu,
  FileBarChart2,
  Menu,
  X,
  LogOut,
  Plus,
  Wind,
  ShieldCheck,
  Eye,
  ListChecks,
  SlidersHorizontal,
  BarChart3,
} from 'lucide-react';
import type { AppThemeId, NavSection, UserPermissions } from '../types/hvac';
import { ThemePicker } from './ThemePicker';

interface LayoutShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  activeAlarmCount: number;
  openCmCount: number;
  pendingPmCount: number;
  generalAcCount: number;
  pendingCleaningPlan2570Count: number;
  pendingRoleCount: number;
  userDisplayName: string;
  userRoleLabel: string;
  permissions: UserPermissions;
  themeId: AppThemeId;
  onChangeTheme: (id: AppThemeId) => void;
  onLogout: () => void;
  onQuickInspect: () => void;
  onQuickCm: () => void;
  children: React.ReactNode;
}

interface NavItemConfig {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_GROUPS: { title: string; items: NavItemConfig[] }[] = [
  {
    title: 'หมวด 1 · แอร์เฉพาะทาง (OR/แรงดัน)',
    items: [
      { id: 'dashboard', label: 'ภาพรวมแอร์เฉพาะทาง OR/แรงดัน', shortLabel: 'ภาพรวม OR', icon: Activity },
      { id: 'daily-check', label: 'ตรวจสอบประจำวัน', shortLabel: 'ตรวจประจำวัน', icon: ClipboardCheck },
      { id: 'pressure', label: 'บันทึกค่าควบคุมแรงดัน', shortLabel: 'แรงดันอากาศ', icon: Gauge },
      { id: 'temp-humidity', label: 'บันทึกอุณหภูมิและความชื้น', shortLabel: 'อุณหภูมิ/ความชื้น', icon: Thermometer },
    ],
  },
  {
    title: 'หมวด 2 · แอร์ทั่วไปโรงพยาบาล',
    items: [
      {
        id: 'general-ac',
        label: 'แอร์หอผู้ป่วย / สำนักงาน / ห้องทั่วไป',
        shortLabel: 'แอร์ทั่วไป',
        icon: Wind,
      },
    ],
  },
  {
    title: 'บริหารงานซ่อมและทะเบียนร่วม',
    items: [
      {
        id: 'repair-dashboard',
        label: 'แดชบอร์ดการซ่อมและประวัติ',
        shortLabel: 'แดชบอร์ดซ่อม',
        icon: BarChart3,
      },
      { id: 'cleaning-plan-2570', label: 'แผนล้างแอร์ปี 2570', shortLabel: 'แผนล้างปี 70', icon: ListChecks },
      { id: 'pm', label: 'แผนบำรุงรักษา PM', shortLabel: 'แผน PM', icon: CalendarClock },
      { id: 'cm', label: 'แจ้งซ่อมและติดตามงาน CM', shortLabel: 'แจ้งซ่อม CM', icon: Wrench },
      { id: 'assets', label: 'ทะเบียนอาคาร/ห้อง/เครื่อง/บริษัท', shortLabel: 'ทะเบียนหลัก', icon: Cpu },
      { id: 'reports', label: 'รายงานและประวัติการซ่อม', shortLabel: 'รายงาน', icon: FileBarChart2 },
    ],
  },
  {
    title: 'ระบบและการตั้งค่า',
    items: [
      {
        id: 'users',
        label: 'ผู้ใช้งานและสิทธิ์การเข้าถึง',
        shortLabel: 'สิทธิ์ผู้ใช้',
        icon: ShieldCheck,
      },
      {
        id: 'display',
        label: 'การแสดงผลและธีม',
        shortLabel: 'การแสดงผล',
        icon: SlidersHorizontal,
      },
    ],
  },
];

const ALL_NAV_ITEMS: NavItemConfig[] = NAV_GROUPS.flatMap((g) => g.items);

export function LayoutShell({
  activeSection,
  onSelectSection,
  activeAlarmCount,
  openCmCount,
  pendingPmCount,
  generalAcCount,
  pendingCleaningPlan2570Count,
  pendingRoleCount,
  userDisplayName,
  userRoleLabel,
  permissions,
  themeId,
  onChangeTheme,
  onLogout,
  onQuickInspect,
  onQuickCm,
  children,
}: LayoutShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNav = ALL_NAV_ITEMS.find((item) => item.id === activeSection) || ALL_NAV_ITEMS[0];

  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    setMobileMenuOpen(false);
  };

  const renderSidebarContent = () => (
    <div
      className="flex flex-col h-full text-slate-200"
      style={{ backgroundColor: 'var(--theme-sidebar-bg)' }}
    >
      <div
        className="px-5 py-5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--theme-sidebar-border)' }}
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate">โรงพยาบาลสุรินทร์</p>
          <p className="text-xs text-slate-400 truncate mt-0.5">
            ระบบบริหารจัดการเครื่องปรับอากาศ
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="ปิดเมนู"
          className="lg:hidden p-2 text-slate-400 hover:text-white rounded-md cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="เมนูหลักของระบบ">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-semibold text-slate-400 tracking-wide truncate">
              {group.title}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              let count: number | null = null;
              if (item.id === 'dashboard' && activeAlarmCount > 0) count = activeAlarmCount;
              if (item.id === 'general-ac' && generalAcCount > 0) count = generalAcCount;
              if (item.id === 'cleaning-plan-2570' && pendingCleaningPlan2570Count > 0) {
                count = pendingCleaningPlan2570Count;
              }
              if (item.id === 'pm' && pendingPmCount > 0) count = pendingPmCount;
              if (item.id === 'cm' && openCmCount > 0) count = openCmCount;
              if (item.id === 'users' && permissions.canManageUsers && pendingRoleCount > 0) {
                count = pendingRoleCount;
              }

              const displayLabel =
                item.id === 'users' && !permissions.canManageUsers
                  ? 'บัญชีและสิทธิ์ของฉัน'
                  : item.label;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-xs sm:text-sm rounded-lg transition-colors text-left cursor-pointer ${
                    isActive
                      ? 'bg-teal-700 text-white font-medium'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{displayLabel}</span>
                  </span>
                  {count !== null && (
                    <span
                      className={`font-mono tabular-nums text-xs shrink-0 ${
                        isActive
                          ? 'text-teal-100'
                          : item.id === 'dashboard'
                            ? 'text-red-400 font-semibold'
                            : item.id === 'users'
                              ? 'text-amber-400 font-semibold'
                              : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div
        className="p-4 border-t space-y-2.5"
        style={{ borderColor: 'var(--theme-sidebar-border)' }}
      >
        <ThemePicker
          themeId={themeId}
          onChangeTheme={onChangeTheme}
          onOpenDisplaySettings={() => handleNavClick('display')}
          variant="sidebar"
        />
        <div className="min-w-0 pt-1">
          <p className="text-xs font-medium text-white truncate">{userDisplayName}</p>
          <p className="text-xs text-slate-400 truncate mt-0.5">{userRoleLabel}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white border border-slate-700 hover:border-slate-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span>ออกจากระบบ</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen flex overflow-x-hidden"
      style={{ backgroundColor: 'var(--theme-canvas-bg)' }}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 fixed inset-y-0 left-0 z-30 no-print">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print flex">
          <div className="w-[268px] max-w-[82vw] h-full shadow-xl">
            {renderSidebarContent()}
          </div>
          <button
            type="button"
            aria-label="ปิดแถบเมนู"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-slate-950/50 cursor-pointer"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 w-full lg:pl-[248px]">
        {/* Top Bar Contract: Context Breadcrumb on left, 1-2 single-line primary actions on right */}
        <header className="sticky top-0 z-20 h-14 bg-white border-b border-slate-200 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="เปิดเมนูนำทาง"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-500 whitespace-nowrap shrink-0">
                วิศวกรรมทางการแพทย์
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {currentNav.id === 'users' && !permissions.canManageUsers
                  ? 'บัญชีและสิทธิ์ของฉัน'
                  : currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {permissions.canRecordOps ? (
              <>
                <button
                  type="button"
                  onClick={onQuickCm}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Wrench className="w-3.5 h-3.5 shrink-0" />
                  <span>แจ้งซ่อม CM</span>
                </button>
                <button
                  type="button"
                  onClick={onQuickInspect}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>บันทึกตรวจประจำวัน</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleNavClick('users')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 shrink-0 text-teal-700" />
                <span>โหมดอ่านอย่างเดียว · ขอปรับสิทธิ์</span>
              </button>
            )}
          </div>
        </header>

        {/* Read-only role contextual notice */}
        {permissions.isReadOnly && activeSection !== 'users' && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 sm:px-6 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              บัญชีของคุณอยู่ในสิทธิ์ <strong>ผู้ดูข้อมูล (Read-Only)</strong> สามารถดูข้อมูลและออกรายงานได้ทุกส่วน แต่ไม่สามารถบันทึกหรือแก้ไขข้อมูล
            </span>
            <button
              type="button"
              onClick={() => handleNavClick('users')}
              className="font-semibold text-teal-800 hover:underline whitespace-nowrap cursor-pointer"
            >
              ตรวจสอบหรือขอปรับสิทธิ์ →
            </button>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 px-3 sm:px-5 lg:px-6 py-5 max-w-[1440px] w-full mx-auto min-w-0">
          {children}
        </main>
      </div>
    </div>
  );
}
