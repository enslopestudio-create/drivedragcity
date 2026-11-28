import React, { useEffect } from 'react';
import { Settings, Play, Volume2, VolumeX, Trophy, Bike, Award, Gift, Film, X, Smartphone, Monitor } from 'lucide-react';
import { MOTOR_ACHIEVEMENTS } from '../game/data/achievements';
import { formatRupiah, getBikeById } from '../game/data/bikes';
import { GameSettings, SaveState } from '../game/types';

interface LobbyScreenProps {
  save: SaveState;
  settings: GameSettings;
  cinematicMode: boolean;
  onToggleCinematic: () => void;
  onToggleTouchControls: () => void;
  onStart: () => void;
  onOpenSettings: () => void;
  onOpenAchievements: () => void;
  onOpenRedeem: () => void;
  onToggleMute: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  save,
  settings,
  cinematicMode,
  onToggleCinematic,
  onToggleTouchControls,
  onStart,
  onOpenSettings,
  onOpenAchievements,
  onOpenRedeem,
  onToggleMute,
}) => {
  const activeBike = getBikeById(save.activeBikeId);
  const unlockedAch = MOTOR_ACHIEVEMENTS.filter((a) => a.evaluate(save).unlocked).length;
  const hasProgress =
    save.completedMainQuests.length > 0 ||
    save.completedSideQuests.length > 0 ||
    save.racePoints > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (cinematicMode && e.key === 'Escape') {
        onToggleCinematic();
        return;
      }
      if (!cinematicMode && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStart, cinematicMode, onToggleCinematic]);

  if (cinematicMode) {
    return (
      <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-5 sm:p-8">
        <div className="flex items-center justify-between pointer-events-auto">
          <div className="px-4 py-2 rounded-xl bg-slate-950/75 border border-amber-500/40 text-xs text-amber-200 font-display font-bold tracking-wider uppercase">
            Mode Cinematik · {activeBike.brand} {activeBike.name} · {save.plateText}
          </div>

          <button
            onClick={onToggleCinematic}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950/85 hover:bg-slate-900 border border-slate-700 text-slate-100 text-xs font-bold cursor-pointer"
          >
            <X className="w-4 h-4 text-amber-400" />
            <span>Keluar Cinematik</span>
          </button>
        </div>

        <div className="flex items-end justify-between pointer-events-auto">
          <div className="text-xs text-slate-300 bg-slate-950/65 px-3.5 py-2 rounded-lg border border-slate-800">
            ENSLOPE STUDIO · 3D Motor Showcase &amp; Open World
          </div>
          <button
            onClick={onStart}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-xs shadow-lg cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" />
            <span>Langsung Bermain</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-10 overflow-hidden flex flex-col justify-between pointer-events-none">
      {/* Contrast Scrim leaving right 3D motorcycle showcase clear */}
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/55 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/45" />

      {/* Top Strip: Studio Credit & Audio Mute */}
      <header className="relative z-10 flex items-center justify-between px-5 sm:px-8 pt-5 sm:pt-7 pointer-events-auto">
        <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm text-amber-200/90 tracking-wide">
          <span className="font-display font-bold text-amber-400">ENSLOPE STUDIO</span>
          <span aria-hidden="true" className="hidden sm:inline text-slate-500">·</span>
          <span className="hidden sm:inline text-slate-300">3D Open-World Street &amp; Offroad Adventure</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleTouchControls}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              settings.showTouchControls
                ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/50 text-sky-200'
            }`}
            title="Pilih mode tampilan kontrol HP (Sentuh) atau PC (Keyboard & Mouse)"
          >
            {settings.showTouchControls ? (
              <>
                <Smartphone className="w-4 h-4" />
                <span>Mode: HP</span>
              </>
            ) : (
              <>
                <Monitor className="w-4 h-4" />
                <span>Mode: PC</span>
              </>
            )}
          </button>

          <button
            onClick={onToggleCinematic}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900/75 hover:bg-slate-800 border border-amber-500/45 text-amber-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Film className="w-4 h-4" />
            <span className="hidden sm:inline">Cinematik</span>
          </button>

          <button
            onClick={onToggleMute}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-900/75 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Toggle suara"
          >
            {settings.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
            <span>{settings.muted ? 'Suara Mati' : 'Suara Aktif'}</span>
          </button>
        </div>
      </header>

      {/* Main Focal Content */}
      <main className="relative z-10 px-5 sm:px-8 md:px-14 max-w-2xl my-auto pointer-events-auto">
        <div className="mb-4 sm:mb-5">
          <svg
            viewBox="0 0 640 132"
            className="w-full max-w-[340px] sm:max-w-[540px] h-auto drop-shadow-[0_10px_28px_rgba(0,0,0,0.85)]"
            role="img"
            aria-label="Drag Drive City by Enslope Studio"
          >
            <defs>
              <linearGradient id="ddcTitleGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#FDE68A" />
                <stop offset="50%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#EA580C" />
              </linearGradient>
            </defs>
            <path d="M8 22 L54 22 L44 30 L0 30 Z" fill="#F59E0B" />
            <path d="M64 22 L92 22 L82 30 L54 30 Z" fill="#FB923C" />
            <text
              x="0"
              y="88"
              fill="url(#ddcTitleGrad)"
              fontFamily="Outfit, sans-serif"
              fontWeight="900"
              fontSize="74"
              letterSpacing="-1.5"
            >
              DRAG DRIVE CITY
            </text>
            <text
              x="4"
              y="120"
              fill="#E2E8F0"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="700"
              fontSize="20"
              letterSpacing="5"
            >
              BY ENSLOPE STUDIO · 3D EDITION
            </text>
          </svg>
        </div>

        <p className="text-slate-200 text-sm sm:text-base md:text-lg leading-relaxed max-w-xl mb-5 sm:mb-7">
          Jelajahi kota desa 3D mulai dari motor Mio standar—lintasi sekolah, pasar, kebun sawit, sawah lumpur offroad, dan sirkuit drag 400m. Selesaikan 11 Misi Utama dan Side Quest untuk membuka motor lebih cepat hingga kejuaraan final.
        </p>

        {/* Quiet Unboxed Progress Summary */}
        <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-4 gap-y-1.5 text-xs md:text-sm text-slate-300 mb-6 sm:mb-8">
          <span className="inline-flex items-center gap-1.5 font-medium text-amber-300">
            <Bike className="w-4 h-4" />
            {activeBike.brand} {activeBike.name} ({save.plateText})
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono-num">Misi {save.completedMainQuests.length}/11</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono-num">Side {save.completedSideQuests.length}/6</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="inline-flex items-center gap-1.5 font-mono-num text-emerald-300">
            <Trophy className="w-3.5 h-3.5" />
            {save.racePoints} Poin
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono-num text-slate-200">{formatRupiah(save.money)}</span>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <button
            onClick={onStart}
            className="inline-flex items-center gap-2.5 px-6 sm:px-8 py-3.5 sm:py-4 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] text-slate-950 font-display font-extrabold text-base sm:text-lg shadow-lg shadow-amber-500/25 transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-slate-950" />
            <span>{hasProgress ? 'Lanjutkan Bermain' : 'Mulai Bermain'}</span>
          </button>

          <button
            onClick={onOpenAchievements}
            className="inline-flex items-center gap-2 px-5 py-3.5 sm:py-4 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-slate-100 font-display font-bold text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Award className="w-5 h-5 text-amber-400" />
            <span>Achievement ({unlockedAch}/{MOTOR_ACHIEVEMENTS.length})</span>
          </button>

          <button
            onClick={onOpenRedeem}
            className="inline-flex items-center gap-2 px-5 py-3.5 sm:py-4 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-slate-100 font-display font-bold text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Gift className="w-5 h-5 text-emerald-400" />
            <span>Code Redeem</span>
          </button>

          <button
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 px-5 py-3.5 sm:py-4 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-slate-100 font-display font-bold text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="w-5 h-5 text-amber-400" />
            <span>Setting</span>
          </button>
        </div>
      </main>

      {/* Bottom Control Hint Bar */}
      <footer className="relative z-10 px-5 sm:px-8 pb-4 sm:pb-6 hidden md:flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300 pointer-events-auto">
        <div className="tracking-wide">
          WASD / Panah Kemudi · Geser Mouse Kamera 360° · Shift NOS · Space Rem / Pukul · J Lompat · F Naik/Turun · E Interaksi
        </div>
        <div className="text-slate-400">Tekan Enter atau klik Mulai untuk masuk kota 3D</div>
      </footer>
    </div>
  );
};
