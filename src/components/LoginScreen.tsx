import { useState, type FormEvent } from 'react';
import {
  ShieldCheck,
  Wind,
  Gauge,
  ClipboardCheck,
  Wrench,
  LogIn,
  UserPlus,
  Mail,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { EmailRegisterInput } from '../hooks/useHvacData';
import type { AppThemeId, StaffRole } from '../types/hvac';
import { ThemePicker } from './ThemePicker';

interface LoginScreenProps {
  onLoginGoogle: () => Promise<void>;
  onLoginEmail: (email: string, password: string) => Promise<void>;
  onRegisterEmail: (input: EmailRegisterInput) => Promise<void>;
  onPasswordReset: (email: string) => Promise<boolean>;
  authError: string | null;
  authNotice: string | null;
  authSubmitting: boolean;
  themeId: AppThemeId;
  onChangeTheme: (id: AppThemeId) => void;
}

type AuthTab = 'login' | 'register' | 'reset';

export function LoginScreen({
  onLoginGoogle,
  onLoginEmail,
  onRegisterEmail,
  onPasswordReset,
  authError,
  authNotice,
  authSubmitting,
  themeId,
  onChangeTheme,
}: LoginScreenProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register form state
  const [regName, setRegName] = useState('');
  const [regDepartment, setRegDepartment] = useState(
    'กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์'
  );
  const [regPosition, setRegPosition] = useState('');
  const [regRequestedRole, setRegRequestedRole] = useState<StaffRole>('technician');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');

  // Reset password state
  const [resetEmail, setResetEmail] = useState('');

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!loginEmail.trim() || !loginPassword) {
      setLocalError('กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน');
      return;
    }
    await onLoginEmail(loginEmail, loginPassword);
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!regName.trim()) {
      setLocalError('กรุณากรอกชื่อ-นามสกุลผู้ใช้งาน');
      return;
    }
    if (!regDepartment.trim()) {
      setLocalError('กรุณาระบุหน่วยงานหรือหอผู้ป่วย');
      return;
    }
    if (!regEmail.trim()) {
      setLocalError('กรุณากรอกอีเมลสำหรับเข้าสู่ระบบ');
      return;
    }
    if (regPassword.length < 6) {
      setLocalError('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      setLocalError('รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    await onRegisterEmail({
      email: regEmail,
      password: regPassword,
      displayName: regName,
      department: regDepartment,
      positionTitle: regPosition,
      requestedRole: regRequestedRole,
    });
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (!resetEmail.trim()) {
      setLocalError('กรุณากรอกอีเมลที่ลงทะเบียนไว้');
      return;
    }
    const ok = await onPasswordReset(resetEmail);
    if (ok) {
      setTab('login');
      setLoginEmail(resetEmail.trim());
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Structural Clinical Engineering Column */}
      <div
        className="lg:w-[50%] text-white px-8 py-10 lg:px-14 lg:py-14 flex flex-col justify-between"
        style={{ backgroundColor: 'var(--theme-sidebar-bg)' }}
      >
        <div>
          <div className="flex items-center gap-3 text-teal-400 text-sm font-medium tracking-wide">
            <ShieldCheck className="w-5 h-5 shrink-0" />
            <span>โรงพยาบาลสุรินทร์ · กลุ่มงานโครงสร้างพื้นฐานและวิศวกรรมทางการแพทย์</span>
          </div>

          <h1 className="mt-7 text-3xl lg:text-4xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance]">
            ระบบบริหารจัดการบำรุงรักษาระบบปรับอากาศโรงพยาบาลสุรินทร์
          </h1>

          <p className="mt-4 text-slate-300 text-sm lg:text-base leading-relaxed max-w-xl">
            ครอบคลุมทั้งหมวดเครื่องปรับอากาศเฉพาะทาง (ห้องผ่าตัด OR และห้องควบคุมแรงดันบวก/ลบ)
            และหมวดเครื่องปรับอากาศทั่วไป (หอผู้ป่วย สำนักงาน OPD ห้องประชุม)
            พร้อมระบบกำหนดสิทธิ์ผู้ใช้งาน 4 ระดับเพื่อความปลอดภัยของข้อมูล
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-6 border-t border-slate-800 pt-8">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-teal-400 text-sm font-semibold">
                <Wind className="w-4 h-4 shrink-0" />
                <span>หมวด 1 · แอร์เฉพาะทาง OR/แรงดัน</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                ติดตามอุณหภูมิ ความชื้นสัมพัทธ์ ACH ความดันต่าง และสถานะ AHU / HEPA Filter
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-teal-400 text-sm font-semibold">
                <Gauge className="w-4 h-4 shrink-0" />
                <span>หมวด 2 · แอร์ทั่วไปโรงพยาบาล</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                บริหารทะเบียนแอร์หอผู้ป่วย สำนักงาน OPD ห้องประชุม แยกขนาด BTU และอาคาร/ชั้น
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-teal-400 text-sm font-semibold">
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>PM / CM · แผนบำรุงรักษาและแจ้งซ่อม</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                ติดตามบริษัทผู้ดูแล ต้นทุนค่าล้าง/ค่าซ่อม แยกตามรายเครื่อง รายอาคาร และรายสัญญา
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-teal-400 text-sm font-semibold">
                <Wrench className="w-4 h-4 shrink-0" />
                <span>RBAC · ระบบสิทธิ์ 4 ระดับ</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                ผู้ดูแลระบบ วิศวกร ช่างเทคนิค และผู้ดูข้อมูล บังคับใช้สิทธิ์ทั้งหน้าจอและฐานข้อมูล
              </p>
            </div>
          </div>
        </div>

        <p className="mt-10 text-xs text-slate-400">
          AIR CONDITIONING MANAGEMENT · SURIN HOSPITAL MEDICAL ENGINEERING
        </p>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:w-[50%] flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white">
        <div className="flex justify-end">
          <ThemePicker themeId={themeId} onChangeTheme={onChangeTheme} variant="inline" />
        </div>

        <div className="w-full max-w-md mx-auto my-6">
          <p className="text-xs font-medium text-teal-700 tracking-wide">
            ยืนยันตัวตนเจ้าหน้าที่โรงพยาบาลสุรินทร์
          </p>
          <h2 className="mt-1.5 text-2xl font-semibold text-slate-900">
            {tab === 'login'
              ? 'เข้าสู่ระบบปฏิบัติงาน'
              : tab === 'register'
                ? 'สมัครบัญชีผู้ใช้งานใหม่'
                : 'รีเซ็ตรหัสผ่าน'}
          </h2>

          {/* Mode Tabs */}
          {tab !== 'reset' && (
            <div className="mt-5 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setLocalError(null);
                }}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  tab === 'login'
                    ? 'bg-white text-teal-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LogIn className="w-3.5 h-3.5 shrink-0" />
                <span>เข้าสู่ระบบ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setLocalError(null);
                }}
                className={`inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  tab === 'register'
                    ? 'bg-white text-teal-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5 shrink-0" />
                <span>สมัครเข้าใช้งาน</span>
              </button>
            </div>
          )}

          {displayError && (
            <div className="mt-4 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 flex items-start gap-2.5 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{displayError}</span>
            </div>
          )}

          {authNotice && (
            <div className="mt-4 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{authNotice}</span>
            </div>
          )}

          {/* TAB 1: EMAIL / PASSWORD LOGIN */}
          {tab === 'login' && (
            <form onSubmit={handleLoginSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  อีเมลผู้ใช้งาน (Username / Email)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="name@surinhospital.go.th หรือ gmail.com"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    รหัสผ่าน (Password)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(loginEmail);
                      setLocalError(null);
                      setTab('reset');
                    }}
                    className="text-xs text-teal-700 hover:underline cursor-pointer"
                  >
                    ลืมรหัสผ่าน?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="กรอกรหัสผ่านของคุณ"
                    className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>{authSubmitting ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบด้วยอีเมลและรหัสผ่าน'}</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="px-3 text-xs text-slate-400">หรือ</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                disabled={authSubmitting}
                onClick={onLoginGoogle}
                className="w-full flex items-center justify-center gap-2.5 px-5 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>เข้าสู่ระบบด้วยบัญชี Google</span>
              </button>
            </form>
          )}

          {/* TAB 2: REGISTER NEW USER */}
          {tab === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ชื่อ-นามสกุล *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="เช่น นายสมชาย ใจดี"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ตำแหน่งงาน
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={regPosition}
                    onChange={(e) => setRegPosition(e.target.value)}
                    placeholder="เช่น นายช่างไฟฟ้า / วิศวกร"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  หน่วยงาน / หอผู้ป่วย / กลุ่มงาน *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={regDepartment}
                  onChange={(e) => setRegDepartment(e.target.value)}
                  placeholder="ระบุหน่วยงานที่สังกัด"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ระดับสิทธิ์ที่ขอใช้งาน
                </label>
                <select
                  value={regRequestedRole}
                  onChange={(e) => setRegRequestedRole(e.target.value as StaffRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
                  <option value="technician">ช่างเทคนิค (ตรวจประจำวัน / PM / แจ้งซ่อม CM)</option>
                  <option value="engineer">วิศวกร / ผู้ควบคุมงาน (จัดการทะเบียน + PM + CM)</option>
                  <option value="viewer">ผู้ดูข้อมูล / หอผู้ป่วย (ดูสถานะและรายงานอย่างเดียว)</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  เพื่อความปลอดภัย บัญชีที่สมัครใหม่จะอยู่ในสถานะ &quot;รอการอนุมัติ&quot; และยังไม่สามารถเข้าดูข้อมูลได้จนกว่าผู้ดูแลระบบ (Admin) จะอนุมัติ
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  อีเมลสำหรับเข้าสู่ระบบ *
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="example@surinhospital.go.th"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    รหัสผ่าน (อย่างน้อย 6 ตัว) *
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    ยืนยันรหัสผ่าน *
                  </label>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showPassword}
                  onChange={(e) => setShowPassword(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                />
                <span>แสดงรหัสผ่าน</span>
              </label>

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>{authSubmitting ? 'กำลังสร้างบัญชี...' : 'สมัครเข้าใช้งานระบบ'}</span>
              </button>
            </form>
          )}

          {/* TAB 3: PASSWORD RESET */}
          {tab === 'reset' && (
            <form onSubmit={handleResetSubmit} className="mt-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                กรอกอีเมลที่ลงทะเบียนไว้ ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ไปยังอีเมลของคุณ
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  อีเมลที่ลงทะเบียน
                </label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="name@surinhospital.go.th"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setLocalError(null);
                  }}
                  className="flex-1 py-2.5 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  ย้อนกลับ
                </button>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>{authSubmitting ? 'กำลังส่ง...' : 'ส่งลิงก์รีเซ็ต'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="pt-4 border-t border-slate-200 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>รองรับคอมพิวเตอร์ แท็บเล็ต และมือถือ</span>
          <span>ควบคุมสิทธิ์ตามบทบาท (RBAC)</span>
        </div>
      </div>
    </div>
  );
}
