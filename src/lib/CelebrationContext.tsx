import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CheckCircle2, PartyPopper, Sparkles, Trash2, X } from 'lucide-react';

export type CelebrationVariant = 'success' | 'create' | 'complete' | 'delete' | 'info';

export interface CelebrationOptions {
  title: string;
  subtitle?: string;
  variant?: CelebrationVariant;
  durationMs?: number;
}

interface CelebrationState extends CelebrationOptions {
  id: number;
  variant: CelebrationVariant;
  durationMs: number;
}

interface CelebrationContextValue {
  celebrate: (options: CelebrationOptions) => void;
  dismiss: () => void;
}

const CelebrationContext = createContext<CelebrationContextValue | null>(null);

const CONFETTI_PALETTE = [
  '#f43f5e', // rose
  '#fb7185', // coral pink
  '#f97316', // orange
  '#f59e0b', // amber
  '#facc15', // sunshine yellow
  '#84cc16', // lime
  '#10b981', // emerald
  '#14b8a6', // teal
  '#06b6d4', // cyan
  '#38bdf8', // sky
  '#6366f1', // indigo
  '#8b5cf6', // violet
  '#d946ef', // fuchsia
  '#ec4899', // pink
];

type ConfettiShape = 'rect' | 'ribbon' | 'circle' | 'diamond' | 'triangle';

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  color: string;
  shape: ConfettiShape;
  rotation: number;
  rotationSpeed: number;
  tiltAngle: number;
  tiltSpeed: number;
  gravity: number;
  drag: number;
  wobble: number;
  wobbleSpeed: number;
  life: number;
  maxLife: number;
}

const SHAPES: ConfettiShape[] = ['rect', 'ribbon', 'circle', 'diamond', 'triangle'];

function randomBetween(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

function createBurstParticles(
  originX: number,
  originY: number,
  count: number,
  angleCenterRad: number,
  spreadRad: number,
  speedMin: number,
  speedMax: number
): ConfettiParticle[] {
  const particles: ConfettiParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    const angle = angleCenterRad + randomBetween(-spreadRad / 2, spreadRad / 2);
    const speed = randomBetween(speedMin, speedMax);
    const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
    const sizeBase = randomBetween(7, 13);
    particles.push({
      x: originX + randomBetween(-12, 12),
      y: originY + randomBetween(-8, 8),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      width: shape === 'ribbon' ? sizeBase * 1.9 : sizeBase,
      height: shape === 'ribbon' ? sizeBase * 0.48 : sizeBase * randomBetween(0.55, 0.9),
      color: CONFETTI_PALETTE[Math.floor(Math.random() * CONFETTI_PALETTE.length)],
      shape,
      rotation: randomBetween(0, Math.PI * 2),
      rotationSpeed: randomBetween(-0.18, 0.18),
      tiltAngle: randomBetween(0, Math.PI * 2),
      tiltSpeed: randomBetween(0.08, 0.22),
      gravity: randomBetween(0.24, 0.36),
      drag: randomBetween(0.972, 0.986),
      wobble: randomBetween(0, Math.PI * 2),
      wobbleSpeed: randomBetween(0.06, 0.14),
      life: 0,
      maxLife: randomBetween(135, 225),
    });
  }
  return particles;
}

function drawParticle(ctx: CanvasRenderingContext2D, p: ConfettiParticle) {
  const progress = p.life / p.maxLife;
  const alpha = progress < 0.65 ? 1 : Math.max(0, 1 - (progress - 0.65) / 0.35);
  if (alpha <= 0.01) return;

  const flipScaleY = Math.cos(p.tiltAngle);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.x + Math.sin(p.wobble) * 2.2, p.y);
  ctx.rotate(p.rotation);
  ctx.scale(1, Math.abs(flipScaleY) < 0.15 ? 0.15 : flipScaleY);
  ctx.fillStyle = p.color;

  if (p.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, p.width * 0.42, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.shape === 'diamond') {
    const hw = p.width * 0.5;
    const hh = p.height * 0.65;
    ctx.beginPath();
    ctx.moveTo(0, -hh);
    ctx.lineTo(hw, 0);
    ctx.lineTo(0, hh);
    ctx.lineTo(-hw, 0);
    ctx.closePath();
    ctx.fill();
  } else if (p.shape === 'triangle') {
    const s = p.width * 0.58;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s, s * 0.85);
    ctx.lineTo(-s, s * 0.85);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
  }
  ctx.restore();
}

const VARIANT_STYLES: Record<
  CelebrationVariant,
  {
    accentBar: string;
    iconWrap: string;
    ringColor: string;
    button: string;
    progressBar: string;
    badgeText: string;
    badgeClass: string;
  }
> = {
  success: {
    accentBar: 'from-emerald-400 via-teal-400 to-sky-400',
    iconWrap: 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-emerald-500/30',
    ringColor: 'border-emerald-400/60',
    button:
      'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-600/20',
    progressBar: 'from-emerald-400 via-teal-400 to-sky-400',
    badgeText: 'บันทึกสำเร็จ',
    badgeClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  create: {
    accentBar: 'from-rose-400 via-amber-400 to-emerald-400',
    iconWrap: 'bg-gradient-to-br from-amber-500 via-rose-500 to-pink-500 text-white shadow-rose-500/30',
    ringColor: 'border-amber-400/70',
    button:
      'bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 shadow-teal-600/20',
    progressBar: 'from-rose-400 via-amber-400 to-emerald-400',
    badgeText: 'เพิ่มข้อมูลเรียบร้อย',
    badgeClass: 'text-amber-700 bg-amber-50 border-amber-200',
  },
  complete: {
    accentBar: 'from-sky-400 via-indigo-400 to-fuchsia-400',
    iconWrap: 'bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 text-white shadow-indigo-500/30',
    ringColor: 'border-indigo-400/60',
    button:
      'bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 shadow-indigo-600/20',
    progressBar: 'from-sky-400 via-indigo-400 to-fuchsia-400',
    badgeText: 'ดำเนินการเสร็จสิ้น',
    badgeClass: 'text-indigo-700 bg-indigo-50 border-indigo-200',
  },
  delete: {
    accentBar: 'from-amber-400 via-orange-400 to-rose-400',
    iconWrap: 'bg-gradient-to-br from-orange-500 to-rose-500 text-white shadow-rose-500/25',
    ringColor: 'border-orange-400/60',
    button:
      'bg-gradient-to-r from-slate-700 to-slate-800 hover:from-slate-800 hover:to-slate-900 shadow-slate-700/20',
    progressBar: 'from-amber-400 via-orange-400 to-rose-400',
    badgeText: 'ลบรายการแล้ว',
    badgeClass: 'text-orange-700 bg-orange-50 border-orange-200',
  },
  info: {
    accentBar: 'from-cyan-400 via-teal-400 to-emerald-400',
    iconWrap: 'bg-gradient-to-br from-cyan-500 to-teal-600 text-white shadow-cyan-500/30',
    ringColor: 'border-cyan-400/60',
    button:
      'bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-700 hover:to-teal-700 shadow-cyan-600/20',
    progressBar: 'from-cyan-400 via-teal-400 to-emerald-400',
    badgeText: 'อัปเดตเรียบร้อย',
    badgeClass: 'text-cyan-700 bg-cyan-50 border-cyan-200',
  },
};

function renderVariantIcon(variant: CelebrationVariant) {
  switch (variant) {
    case 'create':
    case 'complete':
      return <PartyPopper className="w-8 h-8" strokeWidth={2} />;
    case 'delete':
      return <Trash2 className="w-7 h-7" strokeWidth={2} />;
    case 'info':
      return <Sparkles className="w-8 h-8" strokeWidth={2} />;
    case 'success':
    default:
      return <CheckCircle2 className="w-8 h-8" strokeWidth={2.2} />;
  }
}

export function CelebrationProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<CelebrationState | null>(null);
  const [paused, setPaused] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<ConfettiParticle[]>([]);
  const rafRef = useRef<number | null>(null);
  const followUpTimerRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const idCounterRef = useRef(0);

  const stopConfettiLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (followUpTimerRef.current !== null) {
      window.clearTimeout(followUpTimerRef.current);
      followUpTimerRef.current = null;
    }
  }, []);

  const launchConfetti = useCallback(
    (variant: CelebrationVariant) => {
      if (typeof window === 'undefined') return;
      if (document.documentElement.classList.contains('reduce-motion')) return;

      const canvas = canvasRef.current;
      if (!canvas) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth;
      const height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const scale = variant === 'delete' ? 0.65 : 1;
      const centerX = width * 0.5;
      const centerY = height * 0.44;

      const burstCenter = createBurstParticles(
        centerX,
        centerY,
        Math.round(70 * scale),
        -Math.PI / 2,
        Math.PI * 1.35,
        7,
        17
      );
      const burstLeft = createBurstParticles(
        Math.max(24, width * 0.14),
        height * 0.78,
        Math.round(45 * scale),
        -Math.PI * 0.36,
        Math.PI * 0.45,
        11,
        22
      );
      const burstRight = createBurstParticles(
        Math.min(width - 24, width * 0.86),
        height * 0.78,
        Math.round(45 * scale),
        -Math.PI * 0.64,
        Math.PI * 0.45,
        11,
        22
      );

      particlesRef.current = [...particlesRef.current, ...burstCenter, ...burstLeft, ...burstRight];

      if (followUpTimerRef.current !== null) {
        window.clearTimeout(followUpTimerRef.current);
      }
      followUpTimerRef.current = window.setTimeout(() => {
        const currentW = window.innerWidth;
        const currentH = window.innerHeight;
        const topLeft = createBurstParticles(
          currentW * 0.3,
          currentH * 0.28,
          Math.round(32 * scale),
          -Math.PI / 2,
          Math.PI * 1.1,
          5,
          13
        );
        const topRight = createBurstParticles(
          currentW * 0.7,
          currentH * 0.28,
          Math.round(32 * scale),
          -Math.PI / 2,
          Math.PI * 1.1,
          5,
          13
        );
        particlesRef.current = [...particlesRef.current, ...topLeft, ...topRight];
      }, 240);

      if (rafRef.current !== null) return;

      const tick = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const c = canvasRef.current;
        if (!c) {
          rafRef.current = null;
          return;
        }
        const context = c.getContext('2d');
        if (!context) {
          rafRef.current = null;
          return;
        }
        const currDpr = Math.min(window.devicePixelRatio || 1, 2);
        context.setTransform(currDpr, 0, 0, currDpr, 0, 0);
        context.clearRect(0, 0, w, h);

        const next: ConfettiParticle[] = [];
        for (const p of particlesRef.current) {
          p.life += 1;
          if (p.life >= p.maxLife || p.y > h + 40) continue;
          p.vx *= p.drag;
          p.vy = p.vy * p.drag + p.gravity;
          p.x += p.vx;
          p.y += p.vy;
          p.rotation += p.rotationSpeed;
          p.tiltAngle += p.tiltSpeed;
          p.wobble += p.wobbleSpeed;
          drawParticle(context, p);
          next.push(p);
        }
        particlesRef.current = next;

        if (next.length > 0) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          context.clearRect(0, 0, w, h);
          rafRef.current = null;
        }
      };

      rafRef.current = window.requestAnimationFrame(tick);
    },
    []
  );

  const dismiss = useCallback(() => {
    setActive(null);
    setPaused(false);
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
  }, []);

  const celebrate = useCallback(
    (options: CelebrationOptions) => {
      const variant: CelebrationVariant = options.variant || 'success';
      const durationMs = options.durationMs ?? 2800;
      idCounterRef.current += 1;
      setPaused(false);
      setActive({
        id: idCounterRef.current,
        title: options.title,
        subtitle: options.subtitle,
        variant,
        durationMs,
      });
      launchConfetti(variant);
    },
    [launchConfetti]
  );

  useEffect(() => {
    if (!active || paused) return;
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      setActive(null);
      dismissTimerRef.current = null;
    }, active.durationMs);
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
        dismissTimerRef.current = null;
      }
    };
  }, [active, paused]);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, dismiss]);

  useEffect(() => {
    return () => {
      stopConfettiLoop();
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, [stopConfettiLoop]);

  const styles = active ? VARIANT_STYLES[active.variant] : null;

  return (
    <CelebrationContext.Provider value={{ celebrate, dismiss }}>
      {children}

      {/* Fullscreen Confetti Canvas Overlay */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="no-print fixed inset-0 pointer-events-none z-[9999]"
      />

      {/* Celebratory Success Popup */}
      {active && styles && (
        <div
          className="no-print fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/30 backdrop-blur-[2px] celebration-backdrop-in"
          onClick={dismiss}
          role="dialog"
          aria-modal="true"
          aria-live="polite"
          aria-label={active.title}
        >
          <div
            key={active.id}
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            className="relative w-full max-w-sm overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-2xl celebration-pop-in"
          >
            {/* Top colorful celebration ribbon */}
            <div className={`h-2 w-full bg-gradient-to-r ${styles.accentBar}`} />

            {/* Decorative festive confetti dots inside card */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-7 left-7 w-2.5 h-2.5 rounded-full bg-rose-400/80 celebration-float"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-11 right-8 w-2 h-2 rounded-full bg-amber-400/90 celebration-float-delay"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-20 left-10 w-2 h-2 rotate-45 bg-sky-400/80 celebration-float-delay"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-20 right-12 w-2.5 h-1.5 -rotate-12 rounded-sm bg-emerald-400/80 celebration-float"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-8 left-16 w-1.5 h-1.5 rounded-full bg-violet-400/80 celebration-float"
            />

            {/* Close button */}
            <button
              type="button"
              onClick={dismiss}
              aria-label="ปิดหน้าต่างแจ้งเตือน"
              className="absolute top-3.5 right-3.5 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Main content */}
            <div className="px-6 pt-7 pb-6 text-center space-y-4">
              {/* Animated Icon Halo */}
              <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                <span
                  aria-hidden="true"
                  className={`absolute inset-0 rounded-full border-2 ${styles.ringColor} celebration-ring-pulse`}
                />
                <div
                  className={`relative w-16 h-16 rounded-full flex items-center justify-center shadow-lg celebration-icon-bounce ${styles.iconWrap}`}
                >
                  {renderVariantIcon(active.variant)}
                </div>
              </div>

              <div className="space-y-1.5">
                <span
                  className={`inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${styles.badgeClass}`}
                >
                  {styles.badgeText}
                </span>
                <h3 className="text-lg font-bold text-slate-900 leading-snug pt-0.5">
                  {active.title}
                </h3>
                {active.subtitle && (
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {active.subtitle}
                  </p>
                )}
              </div>

              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  autoFocus
                  onClick={dismiss}
                  className={`inline-flex items-center justify-center min-w-[132px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white shadow-md transition-all active:scale-95 cursor-pointer ${styles.button}`}
                >
                  ตกลง
                </button>
              </div>
            </div>

            {/* Auto-dismiss progress bar */}
            <div className="h-1 w-full bg-slate-100 overflow-hidden">
              <div
                key={`prog-${active.id}`}
                className={`h-full w-full origin-left bg-gradient-to-r ${styles.progressBar} celebration-progress`}
                style={{
                  animationDuration: `${active.durationMs}ms`,
                  animationPlayState: paused ? 'paused' : 'running',
                }}
              />
            </div>
          </div>
        </div>
      )}
    </CelebrationContext.Provider>
  );
}

export function useCelebration(): CelebrationContextValue {
  const ctx = useContext(CelebrationContext);
  if (!ctx) {
    return {
      celebrate: () => {},
      dismiss: () => {},
    };
  }
  return ctx;
}
