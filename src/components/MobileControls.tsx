import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Hand,
  Megaphone,
  Octagon,
  Swords,
  UserCheck,
  Volume2,
  Zap,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface MobileControlsProps {
  hud: HudSnapshot;
  onMoveAnalog: (x: number, y: number) => void;
  onCameraAnalog: (x: number, y: number) => void;
  onTouchAction: (action: 'gas' | 'brake' | 'nos', active: boolean) => void;
  onJump: () => void;
  onInteract: () => void;
  onToggleRide: () => void;
  onAttack: () => void;
  onHorn: () => void;
}

interface AnalogStickProps {
  label: string;
  size?: number;
  knobSize?: number;
  transparentLevel?: 'move' | 'camera';
  showDirectionalArrows?: boolean;
  icon?: React.ReactNode;
  onChange: (x: number, y: number) => void;
}

const AnalogStick: React.FC<AnalogStickProps> = ({
  label,
  size = 124,
  knobSize = 48,
  transparentLevel = 'move',
  showDirectionalArrows = false,
  icon,
  onChange,
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const maxRadius = (size - knobSize) * 0.5;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onChange(dx / maxRadius, dy / maxRadius);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onChange(0, 0);
  };

  const bgClass =
    transparentLevel === 'camera'
      ? 'bg-slate-950/28 border-white/22'
      : 'bg-slate-950/36 border-white/28';

  const knobClass =
    transparentLevel === 'camera'
      ? active
        ? 'bg-sky-400/55 border-sky-200/80'
        : 'bg-white/32 border-white/55'
      : active
        ? 'bg-amber-400/60 border-amber-200/85'
        : 'bg-white/38 border-white/60';

  return (
    <div className="flex flex-col items-center gap-1 select-none touch-none">
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          pointerIdRef.current = e.pointerId;
          setActive(true);
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.preventDefault();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          resetStick();
        }}
        style={{ width: size, height: size }}
        className={`relative rounded-full border-2 ${bgClass} flex items-center justify-center touch-none cursor-pointer transition-colors`}
        role="slider"
        aria-label={label}
        aria-valuetext={`${Math.round(knobOffset.x)}, ${Math.round(knobOffset.y)}`}
      >
        {showDirectionalArrows && (
          <>
            <ChevronUp className="absolute top-1.5 w-4 h-4 text-white/45 pointer-events-none" />
            <ChevronDown className="absolute bottom-1.5 w-4 h-4 text-white/45 pointer-events-none" />
            <ChevronLeft className="absolute left-1.5 w-4 h-4 text-white/45 pointer-events-none" />
            <ChevronRight className="absolute right-1.5 w-4 h-4 text-white/45 pointer-events-none" />
          </>
        )}

        <div
          style={{
            width: knobSize,
            height: knobSize,
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
          className={`rounded-full border-2 ${knobClass} flex items-center justify-center shadow-lg pointer-events-none`}
        >
          {icon}
        </div>
      </div>
      <span className="text-[10px] font-bold tracking-wider uppercase text-white/75 drop-shadow">
        {label}
      </span>
    </div>
  );
};

interface HoldButtonProps {
  onHoldChange: (active: boolean) => void;
  className: string;
  activeClassName: string;
  ariaLabel: string;
  children: React.ReactNode;
}

const HoldButton: React.FC<HoldButtonProps> = ({
  onHoldChange,
  className,
  activeClassName,
  ariaLabel,
  children,
}) => {
  const [pressed, setPressed] = useState(false);
  const pointerIdRef = useRef<number | null>(null);

  const release = () => {
    if (pointerIdRef.current !== null) {
      pointerIdRef.current = null;
      setPressed(false);
      onHoldChange(false);
    }
  };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerIdRef.current = e.pointerId;
        setPressed(true);
        onHoldChange(true);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        release();
      }}
      onPointerCancel={release}
      onLostPointerCapture={release}
      className={`${className} ${pressed ? activeClassName : ''} touch-none select-none cursor-pointer`}
    >
      {children}
    </button>
  );
};

export const MobileControls: React.FC<MobileControlsProps> = ({
  hud,
  onMoveAnalog,
  onCameraAnalog,
  onTouchAction,
  onJump,
  onInteract,
  onToggleRide,
  onAttack,
  onHorn,
}) => {
  const interactShortLabel = hud.nearbyNpc
    ? `Bicara: ${hud.nearbyNpc.name.split(' ')[0]}`
    : hud.nearbyFacility === 'GARAGE'
      ? 'Bengkel'
      : hud.nearbyFacility === 'WARUNG'
        ? 'Warung'
        : hud.nearbyFacility === 'RACE'
          ? 'Balapan'
          : hud.nearbyFacility === 'CLINIC'
            ? 'Puskesmas'
            : hud.nearbyFacility === 'HELMET_SHOP'
              ? 'Toko Helm'
              : hud.nearbyFacility === 'HOME'
                ? 'Rumah'
                : hud.nearbyFacility === 'POLICE'
                  ? 'Pos Polisi'
                  : 'Interaksi';

  return (
    <div className="fixed inset-0 z-25 pointer-events-none select-none">
      {/* LEFT BOTTOM: Transparent Move Forward/Backward/Steer Analog + Ride Toggle */}
      <div className="absolute left-2 sm:left-6 bottom-3 sm:bottom-6 flex items-end gap-2 sm:gap-3 pointer-events-auto">
        <AnalogStick
          label={hud.isRiding ? 'Maju · Belok' : 'Gerak'}
          size={112}
          knobSize={44}
          transparentLevel="move"
          showDirectionalArrows
          onChange={onMoveAnalog}
        />

        <div className="flex flex-col gap-1.5 sm:gap-2 pb-4 sm:pb-5">
          <button
            type="button"
            onClick={onToggleRide}
            className="min-w-[46px] min-h-[46px] sm:min-w-[50px] sm:min-h-[50px] px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-slate-950/60 hover:bg-slate-900/80 active:scale-95 border border-white/25 text-slate-100 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold touch-none cursor-pointer"
          >
            <UserCheck className="w-4 h-4 text-amber-400" />
            <span>{hud.isRiding ? 'Turun' : 'Naik'}</span>
          </button>

          {hud.isRiding && (
            <button
              type="button"
              onClick={onHorn}
              aria-label="Klakson"
              className="min-w-[44px] min-h-[44px] sm:min-w-[46px] sm:min-h-[46px] px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl bg-slate-950/55 hover:bg-slate-900/80 active:scale-95 border border-white/20 text-slate-200 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold touch-none cursor-pointer"
            >
              <Megaphone className="w-4 h-4 text-sky-300" />
              <span>Tin</span>
            </button>
          )}
        </div>
      </div>

      {/* CONTEXTUAL INTERACT BUTTON (pops up when approaching NPC or interactable facility) */}
      {hud.nearbyPrompt && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-36 sm:bottom-32 pointer-events-auto">
          <button
            type="button"
            onClick={onInteract}
            className="min-h-[50px] sm:min-h-[54px] px-5 sm:px-6 py-2.5 sm:py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-95 border-2 border-amber-200 text-slate-950 font-display font-black text-xs sm:text-sm shadow-2xl flex items-center gap-2 touch-none cursor-pointer whitespace-nowrap"
          >
            <Hand className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>INTERACT · {interactShortLabel}</span>
          </button>
        </div>
      )}

      {/* RIGHT SIDE: Camera Analog (only while riding; on-foot uses GTA auto-follow 360 camera) + Action Buttons */}
      <div className="absolute right-2 sm:right-6 bottom-3 sm:bottom-6 flex flex-col items-end gap-2 sm:gap-3 pointer-events-auto">
        {hud.isRiding && (
          <div className="pr-1">
            <AnalogStick
              label="Kamera"
              size={86}
              knobSize={34}
              transparentLevel="camera"
              icon={<Camera className="w-4 h-4 text-white/85" />}
              onChange={onCameraAnalog}
            />
          </div>
        )}

        {hud.isRiding ? (
          <div className="flex items-end gap-2 sm:gap-2.5">
            {/* NOS + LOMPAT Stack */}
            <div className="flex flex-col gap-2">
              <HoldButton
                ariaLabel="NOS Boost"
                onHoldChange={(active) => onTouchAction('nos', active)}
                className="min-w-[54px] min-h-[52px] px-3 py-2 rounded-2xl bg-sky-600/75 border-2 border-sky-300/60 text-white font-display font-bold text-xs flex flex-col items-center justify-center gap-0.5 shadow-lg"
                activeClassName="bg-sky-400 scale-95 text-slate-950"
              >
                <Zap className="w-4 h-4" />
                <span>NOS</span>
              </HoldButton>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  onJump();
                }}
                aria-label="Jumping Motor"
                className="min-w-[56px] min-h-[56px] px-3 py-2 rounded-2xl bg-indigo-600/80 hover:bg-indigo-500 active:scale-95 border-2 border-indigo-300/70 text-white font-display font-extrabold text-xs flex flex-col items-center justify-center gap-0.5 shadow-lg touch-none cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
                <span>JUMP</span>
              </button>
            </div>

            {/* REM (Brake) */}
            <HoldButton
              ariaLabel="Rem Motor"
              onHoldChange={(active) => onTouchAction('brake', active)}
              className="min-w-[64px] min-h-[68px] px-3.5 py-2.5 rounded-2xl bg-rose-600/80 border-2 border-rose-300/70 text-white font-display font-extrabold text-xs flex flex-col items-center justify-center gap-1 shadow-lg"
              activeClassName="bg-rose-500 scale-95"
            >
              <Octagon className="w-5 h-5" />
              <span>REM</span>
            </HoldButton>

            {/* GAS (Throttle) */}
            <HoldButton
              ariaLabel="Gas Motor"
              onHoldChange={(active) => onTouchAction('gas', active)}
              className="min-w-[74px] min-h-[96px] px-4 py-3 rounded-2xl bg-emerald-500/85 border-2 border-emerald-200/80 text-slate-950 font-display font-black text-sm flex flex-col items-center justify-center gap-1 shadow-xl"
              activeClassName="bg-emerald-400 scale-95"
            >
              <Volume2 className="w-5 h-5" />
              <span>GAS</span>
            </HoldButton>
          </div>
        ) : (
          <div className="flex items-end gap-2.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onJump();
              }}
              aria-label="Lompat"
              className="min-w-[60px] min-h-[60px] px-3.5 py-2.5 rounded-2xl bg-indigo-600/85 active:scale-95 border-2 border-indigo-300/70 text-white font-display font-extrabold text-xs flex flex-col items-center justify-center gap-1 shadow-lg touch-none cursor-pointer"
            >
              <ArrowUp className="w-5 h-5" />
              <span>LOMPAT</span>
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onAttack();
              }}
              aria-label="Pukul"
              className="min-w-[72px] min-h-[72px] px-4 py-3 rounded-2xl bg-rose-600/90 active:scale-95 border-2 border-rose-300/80 text-white font-display font-black text-sm flex flex-col items-center justify-center gap-1 shadow-xl touch-none cursor-pointer"
            >
              <Swords className="w-6 h-6" />
              <span>PUKUL</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
