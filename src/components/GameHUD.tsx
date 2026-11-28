import React from 'react';
import {
  Award,
  CloudRain,
  Sun,
  Moon,
  Sunset,
  Cloud,
  Volume2,
  VolumeX,
  Pause,
  MapPin,
  Wrench,
  BookOpen,
  Heart,
  Trophy,
  Zap,
  Camera,
  ArrowUp,
  Gift,
  Maximize2,
  ShieldAlert,
  Activity,
  Smartphone,
  Monitor,
} from 'lucide-react';
import { MOTOR_ACHIEVEMENTS } from '../game/data/achievements';
import { formatRupiah } from '../game/data/bikes';
import { WORLD_HEIGHT, WORLD_WIDTH, ZONES } from '../game/data/world';
import { GameSettings, HudSnapshot, SaveState, WeatherType } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  save: SaveState;
  settings: GameSettings;
  focusedKind: 'MAIN' | 'SIDE';
  onSwitchFocusKind: (kind: 'MAIN' | 'SIDE') => void;
  onToggleTouchControls: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onOpenQuestLog: () => void;
  onOpenAchievements: () => void;
  onOpenRedeem: () => void;
  onOpenMap: () => void;
  onInteract: () => void;
  onToggleRide: () => void;
  onAttack: () => void;
  onJump: () => void;
  onCycleCamera: () => void;
}

function WeatherIcon({ weather }: { weather: WeatherType }) {
  switch (weather) {
    case 'CERAH':
      return <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />;
    case 'SENJA':
      return <Sunset className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-400" />;
    case 'MALAM':
      return <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-300" />;
    case 'MENDUNG':
      return <Cloud className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-300" />;
    case 'HUJAN':
      return <CloudRain className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400" />;
  }
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  save,
  settings,
  focusedKind,
  onSwitchFocusKind,
  onToggleTouchControls,
  onToggleMute,
  onPause,
  onOpenQuestLog,
  onOpenAchievements,
  onOpenRedeem,
  onOpenMap,
  onInteract,
  onToggleRide,
  onAttack,
  onJump,
  onCycleCamera,
}) => {
  const hpPct = Math.max(0, Math.min(100, Math.round((hud.hp / hud.maxHp) * 100)));
  const staminaPct = Math.max(0, Math.min(100, Math.round((hud.stamina / hud.maxStamina) * 100)));
  const unlockedAch = MOTOR_ACHIEVEMENTS.filter((a) => a.evaluate(save).unlocked).length;
  const claimableAch = MOTOR_ACHIEVEMENTS.filter(
    (a) => a.evaluate(save).unlocked && !save.claimedAchievements.includes(a.id)
  ).length;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* TOP-LEFT: Darah, Stamina, Polisi, Duit, Poin Balap, Cuaca & Lokasi */}
        <div className="bg-slate-950/88 border border-slate-800 rounded-xl px-3 py-2 sm:px-4 sm:py-3 shadow-lg w-[195px] sm:w-auto sm:min-w-[235px] sm:max-w-xs space-y-1.5 sm:space-y-2 pointer-events-auto">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-rose-300">
              <Heart className="w-3.5 h-3.5 fill-rose-500 text-rose-500" />
              <span>Darah</span>
            </div>
            <span className="font-mono-num text-[11px] sm:text-xs font-bold text-slate-100">
              {hud.hp}/{hud.maxHp}
            </span>
          </div>
          <div className="w-full h-1.5 sm:h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${
                hpPct > 50 ? 'bg-emerald-500' : hpPct > 25 ? 'bg-amber-500' : 'bg-rose-500'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          {/* Stamina Bar */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-amber-300">
              <Activity className="w-3.5 h-3.5 text-amber-400" />
              <span>Stamina</span>
            </div>
            <span className="font-mono-num text-[11px] sm:text-xs font-bold text-slate-100">
              {hud.stamina}/{hud.maxStamina}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${
                staminaPct > 30 ? 'bg-amber-400' : 'bg-rose-500'
              }`}
              style={{ width: `${staminaPct}%` }}
            />
          </div>
          {hud.stamina <= 0 && (
            <div className="text-[10px] font-bold text-rose-400">
              Stamina habis! Darah berkurang!
            </div>
          )}

          {hud.policeAlert > 10 && (
            <div className="pt-0.5 space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold text-blue-300">
                <span className="inline-flex items-center gap-1">
                  <ShieldAlert className="w-3 h-3 text-rose-400" /> Razia Polisi
                </span>
                <span className="font-mono-num">{hud.policeAlert}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-rose-500 transition-all duration-100"
                  style={{ width: `${hud.policeAlert}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] sm:text-xs">
            <span className="font-mono-num font-bold text-amber-400 truncate">
              {formatRupiah(hud.money)}
            </span>
            <span className="inline-flex items-center gap-1 font-mono-num font-bold text-emerald-300 shrink-0">
              <Trophy className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              {hud.racePoints}
            </span>
          </div>

          <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/90 text-[10px] sm:text-[11px] text-slate-300">
            <WeatherIcon weather={hud.weather} />
            <span className="font-medium">{hud.weather}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="truncate text-slate-400">{hud.zoneName}</span>
          </div>
        </div>

        {/* TOP-CENTER: Notification Banner & Active Race */}
        <div className="flex-1 flex flex-col items-center gap-1.5 pt-0.5 min-w-0">
          {hud.notification && (
            <div className="px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-slate-950/92 border border-amber-500/60 text-amber-200 text-[11px] sm:text-sm font-semibold shadow-xl text-center max-w-md">
              {hud.notification}
            </div>
          )}

          {hud.activeRaceHud && (
            <div className="px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-slate-950/92 border border-emerald-500/60 shadow-xl text-center">
              <div className="text-[11px] sm:text-xs font-bold text-emerald-300">
                {hud.activeRaceHud.raceName}
              </div>
              {hud.activeRaceHud.countdown > 0 ? (
                <div className="font-display font-black text-2xl sm:text-3xl text-amber-400 font-mono-num">
                  {hud.activeRaceHud.countdown}
                </div>
              ) : hud.activeRaceHud.finished ? (
                <div className="font-display font-extrabold text-sm sm:text-lg text-amber-300">
                  {hud.activeRaceHud.won ? 'JUARA 1!' : 'POSISI 2'} ·{' '}
                  <span className="font-mono-num">{hud.activeRaceHud.finishTime.toFixed(2)}s</span>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 sm:gap-4 text-[11px] sm:text-xs font-mono-num text-slate-100 mt-0.5">
                  <span>Posisi {hud.activeRaceHud.playerPlace}/2</span>
                  <span>·</span>
                  <span>{hud.activeRaceHud.elapsed.toFixed(2)}s</span>
                  <span>·</span>
                  <span>
                    Titik {hud.activeRaceHud.checkpointIndex + 1}/{hud.activeRaceHud.totalCheckpoints}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Action Buttons + Radar Minimap + Petunjuk Misi */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2 pointer-events-auto">
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <button
              onClick={onOpenAchievements}
              className="relative inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-slate-800 text-[11px] sm:text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
              aria-label="Achievement Motor"
            >
              <Award className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Achievement</span>
              <span className="font-mono-num text-amber-300">
                {unlockedAch}/{MOTOR_ACHIEVEMENTS.length}
              </span>
              {claimableAch > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded bg-emerald-500 text-slate-950 text-[10px] font-black">
                  {claimableAch}
                </span>
              )}
            </button>

            <button
              onClick={onOpenQuestLog}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-slate-800 text-[11px] sm:text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Misi</span>
              <span className="font-mono-num">({save.completedMainQuests.length}/11)</span>
            </button>

            <button
              onClick={onOpenRedeem}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-slate-800 text-[11px] sm:text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
              aria-label="Code Redeem"
            >
              <Gift className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden md:inline">Redeem</span>
            </button>

            <button
              onClick={onToggleTouchControls}
              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                settings.showTouchControls
                  ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/60 text-emerald-200'
                  : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/60 text-sky-200'
              }`}
              title="Pindah cepat antara kontrol HP (Sentuh) dan PC (Keyboard + Mouse)"
              aria-label="Ganti Mode HP atau PC"
            >
              {settings.showTouchControls ? (
                <>
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>HP</span>
                </>
              ) : (
                <>
                  <Monitor className="w-3.5 h-3.5" />
                  <span>PC</span>
                </>
              )}
            </button>

            <button
              onClick={onCycleCamera}
              className="p-2 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-slate-800 text-slate-200 cursor-pointer"
              aria-label="Ganti Kamera 3D"
            >
              <Camera className="w-4 h-4 text-sky-300" />
            </button>

            <button
              onClick={onToggleMute}
              className="p-2 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-slate-800 text-slate-200 cursor-pointer"
              aria-label="Toggle suara"
            >
              {settings.muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-400" />
              )}
            </button>

            <button
              onClick={onPause}
              className="p-2 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-slate-800 text-slate-200 cursor-pointer"
              aria-label="Jeda game"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Minimap & Active Clue Card */}
          <div className="bg-slate-950/88 border border-slate-800 rounded-xl p-2 sm:p-2.5 shadow-lg w-44 sm:w-64 space-y-1.5 sm:space-y-2">
            <button
              type="button"
              onClick={onOpenMap}
              className="relative block w-full h-20 sm:h-32 rounded-lg bg-slate-900 border border-slate-800 hover:border-amber-400/70 overflow-hidden cursor-pointer group"
              aria-label="Buka Peta Kota Lengkap"
            >
              <span className="absolute right-1.5 top-1.5 z-10 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950/85 border border-slate-700 text-[9px] font-bold text-amber-300 group-hover:bg-amber-500 group-hover:text-slate-950 transition-colors">
                <Maximize2 className="w-2.5 h-2.5" />
                <span>Peta</span>
              </span>
              {ZONES.map((z) => (
                <div
                  key={z.id}
                  style={{
                    left: `${(z.x / WORLD_WIDTH) * 100}%`,
                    top: `${(z.y / WORLD_HEIGHT) * 100}%`,
                    width: `${(z.w / WORLD_WIDTH) * 100}%`,
                    height: `${(z.h / WORLD_HEIGHT) * 100}%`,
                    backgroundColor: z.groundColor,
                  }}
                  className="absolute opacity-50"
                />
              ))}

              {hud.clueTargetPos && (
                <div
                  style={{
                    left: `${(hud.clueTargetPos.x / WORLD_WIDTH) * 100}%`,
                    top: `${(hud.clueTargetPos.y / WORLD_HEIGHT) * 100}%`,
                  }}
                  className="absolute w-2.5 h-2.5 -ml-1.5 -mt-1.5 rounded-full bg-amber-400 ring-2 ring-amber-200"
                />
              )}

              <div
                style={{
                  left: `${(hud.playerPos.x / WORLD_WIDTH) * 100}%`,
                  top: `${(hud.playerPos.y / WORLD_HEIGHT) * 100}%`,
                }}
                className="absolute w-2.5 h-2.5 -ml-1.5 -mt-1.5 rounded-full bg-sky-400 ring-2 ring-white"
              />
            </button>

            <div className="flex items-center gap-1 p-0.5 bg-slate-900 rounded-lg text-[10px] sm:text-[11px]">
              <button
                onClick={() => onSwitchFocusKind('MAIN')}
                className={`flex-1 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                  focusedKind === 'MAIN' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Misi Utama
              </button>
              <button
                onClick={() => onSwitchFocusKind('SIDE')}
                className={`flex-1 py-1 rounded-md font-semibold cursor-pointer transition-colors ${
                  focusedKind === 'SIDE' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Side Quest
              </button>
            </div>

            <div className="space-y-0.5 sm:space-y-1">
              <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold text-amber-300">
                <span className="truncate">{hud.activeClueTitle}</span>
                {hud.clueTargetPos && (
                  <span className="inline-flex items-center gap-0.5 font-mono-num text-slate-300 shrink-0">
                    <MapPin className="w-3 h-3 text-amber-400" />
                    {hud.activeClueDistance}m
                  </span>
                )}
              </div>
              <p className="text-[10px] sm:text-[11px] leading-snug text-slate-300 line-clamp-2 sm:line-clamp-none">
                {hud.activeClueText}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ROW */}
      {settings.showTouchControls ? (
        /* MOBILE TOUCH MODE: Centered compact Speedometer raised safely above narrow-phone bottom thumb controls */
        <div className="flex justify-center pb-32 sm:pb-1 pointer-events-none">
          <div className="bg-slate-950/88 border border-slate-800 rounded-xl px-3.5 py-2 shadow-lg min-w-[195px] sm:min-w-[240px]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400 truncate">
                  {hud.activeBike.brand} · {hud.activeBike.category}
                </div>
                <div className="font-display font-bold text-xs sm:text-sm text-amber-300 truncate">
                  {hud.activeBike.name}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono-num font-black text-xl sm:text-2xl leading-none text-white">
                  {hud.speedKmh}
                </div>
                <div className="text-[9px] text-slate-400 font-semibold">KM/J</div>
              </div>
            </div>

            <div className="mt-1.5 pt-1.5 border-t border-slate-800 flex items-center justify-between gap-3 text-[10px] sm:text-xs">
              <span className="text-slate-400">
                400m:{' '}
                <span className="font-mono-num font-bold text-emerald-400">
                  {hud.computedStats.timeSpeed.toFixed(2)}s
                </span>
              </span>
              {hud.isRiding && (
                <span className="inline-flex items-center gap-1 font-mono-num font-bold text-sky-300">
                  <Zap className="w-3 h-3" /> NOS {hud.nitro}%
                </span>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* DESKTOP MODE: Classic Action Bar + Bottom-Right Speedometer */
        <div className="flex items-end justify-between gap-4">
          <div className="flex flex-col gap-2 pointer-events-auto">
            {hud.nearbyPrompt && (
              <button
                onClick={onInteract}
                className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm shadow-lg cursor-pointer"
              >
                {hud.nearbyFacility === 'GARAGE' && <Wrench className="w-4 h-4" />}
                <span>{hud.nearbyPrompt}</span>
              </button>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onToggleRide}
                className="px-3 py-1.5 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                [F] {hud.isRiding ? 'Turun Motor' : 'Naik Motor'}
              </button>
              <button
                onClick={onJump}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5 text-indigo-400" />
                <span>[J] Lompat</span>
              </button>
              <button
                onClick={onCycleCamera}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950/88 hover:bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                <span>[C] Kamera 3D</span>
              </button>
              {!hud.isRiding && (
                <button
                  onClick={onAttack}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white cursor-pointer"
                >
                  [Space] Pukul / Berkelahi
                </button>
              )}
            </div>

            <div className="hidden md:block text-[11px] text-slate-300 bg-slate-950/75 px-3 py-1.5 rounded-lg border border-slate-800/80">
              WASD / Panah Gerak · Geser Mouse Kamera 360° · Shift NOS · Space {hud.isRiding ? 'Rem' : 'Pukul'} · J Lompat · F Naik/Turun · E Interaksi · C Kamera · H Klakson
            </div>
          </div>

          <div className="bg-slate-950/88 border border-slate-800 rounded-xl px-4 py-3 shadow-lg min-w-[235px] pointer-events-auto">
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-slate-400">
                  {hud.activeBike.brand} · {hud.activeBike.category}
                </div>
                <div className="font-display font-bold text-sm text-amber-300">
                  {hud.activeBike.name}
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono-num font-black text-2xl leading-none text-white">
                  {hud.speedKmh}
                </div>
                <div className="text-[10px] text-slate-400 font-semibold">KM/J</div>
              </div>
            </div>

            <div className="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
              <span className="text-slate-400">Time Speed 400m</span>
              <span className="font-mono-num font-bold text-emerald-400">
                {hud.computedStats.timeSpeed.toFixed(2)}s
              </span>
            </div>

            {hud.isRiding && (
              <div className="mt-2 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                    <Zap className="w-3 h-3" /> NOS
                  </span>
                  <span className="font-mono-num text-slate-300">{hud.nitro}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-all duration-75"
                    style={{ width: `${hud.nitro}%` }}
                  />
                </div>
              </div>
            )}

            {(hud.onMud || hud.onOffroad) && hud.isRiding && (
              <div className="mt-1.5 text-[11px] font-medium text-amber-400">
                {hud.onMud ? 'Medan Lumpur Berat' : 'Jalur Tanah / Offroad'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

