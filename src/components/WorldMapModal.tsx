import React, { useState } from 'react';
import { Compass, Flag, HeartPulse, MapPin, Navigation, ShoppingBag, Utensils, Wrench, X } from 'lucide-react';
import { MUD_PATCHES, ROADS, WORLD_HEIGHT, WORLD_WIDTH, ZONES } from '../game/data/world';
import { WorldZone } from '../game/types';

interface WorldMapModalProps {
  playerPos: { x: number; y: number };
  clueTargetPos: { x: number; y: number } | null;
  clueTitle?: string;
  onClose: () => void;
}

const LANDMARKS = [
  { id: 'lm_drag', label: 'Sirkuit Drag 400m', x: 520, y: 380, icon: 'race', color: 'bg-rose-500' },
  { id: 'lm_school', label: 'SMA Harapan Desa', x: 380, y: 740, icon: 'pin', color: 'bg-amber-500' },
  { id: 'lm_warung', label: 'Warung Mbah', x: 935, y: 1120, icon: 'food', color: 'bg-pink-500' },
  { id: 'lm_plaza', label: 'Alun-Alun & Balai Desa', x: 1410, y: 880, icon: 'pin', color: 'bg-emerald-500' },
  { id: 'lm_garage', label: 'Bengkel Enslope', x: 2090, y: 1120, icon: 'wrench', color: 'bg-amber-400' },
  { id: 'lm_clinic', label: 'Puskesmas Desa', x: 980, y: 1650, icon: 'clinic', color: 'bg-sky-400' },
  { id: 'lm_market', label: 'Pasar Pagi Desa', x: 2220, y: 1660, icon: 'shop', color: 'bg-teal-400' },
  { id: 'lm_offroad', label: 'Bukit & Sawah Offroad', x: 460, y: 2050, icon: 'pin', color: 'bg-lime-500' },
  { id: 'lm_warehouse', label: 'Gudang Tua (Geng)', x: 3120, y: 1750, icon: 'pin', color: 'bg-zinc-400' },
  { id: 'lm_coast', label: 'Dermaga & Mercusuar', x: 4060, y: 240, icon: 'pin', color: 'bg-orange-400' },
  { id: 'lm_circuit_east', label: 'Sirkuit Aspal Timur', x: 3840, y: 1120, icon: 'race', color: 'bg-rose-500' },
  { id: 'lm_lake', label: 'Taman Kota & Danau Asri', x: 2300, y: 2620, icon: 'pin', color: 'bg-cyan-400' },
  { id: 'lm_home', label: 'Rumah Pribadi Kamu', x: 1540, y: 1850, icon: 'pin', color: 'bg-emerald-400' },
  { id: 'lm_helmet', label: 'Toko Helm Racing Studio', x: 2460, y: 1850, icon: 'shop', color: 'bg-orange-500' },
  { id: 'lm_police', label: 'Pos Polisi Lalu Lintas', x: 1550, y: 1200, icon: 'pin', color: 'bg-blue-500' },
  { id: 'lm_sawit', label: 'Kebun Sawit Raya (Offroad)', x: 860, y: 2940, icon: 'race', color: 'bg-lime-400' },
];

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  playerPos,
  clueTargetPos,
  clueTitle,
  onClose,
}) => {
  const [selectedZone, setSelectedZone] = useState<WorldZone | null>(null);

  const renderIcon = (kind: string) => {
    switch (kind) {
      case 'wrench':
        return <Wrench className="w-3 h-3 text-slate-950" />;
      case 'food':
        return <Utensils className="w-3 h-3 text-slate-950" />;
      case 'race':
        return <Flag className="w-3 h-3 text-white" />;
      case 'clinic':
        return <HeartPulse className="w-3 h-3 text-slate-950" />;
      case 'shop':
        return <ShoppingBag className="w-3 h-3 text-slate-950" />;
      default:
        return <MapPin className="w-3 h-3 text-slate-950" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-white">
                Peta Kota Drag Drive City
              </h2>
              <p className="text-xs text-slate-400">
                15 Zona Terbuka · Kebun Sawit, Rumah Pribadi, Toko Helm, Pos Polisi, Dermaga Pantai, &amp; Sirkuit Timur
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup Peta Kota"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Interactive Map Canvas */}
          <div className="lg:col-span-2 flex flex-col gap-2">
            <div className="relative w-full aspect-[44/34] rounded-xl bg-emerald-950 border border-slate-700 overflow-hidden shadow-inner">
              {/* North Sea Strip */}
              <div
                className="absolute inset-x-0 top-0 bg-sky-700/75 border-b border-sky-400/40"
                style={{ height: '4%' }}
              />

              {/* Zones */}
              {ZONES.map((z) => {
                const isSelected = selectedZone?.id === z.id;
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setSelectedZone(z)}
                    style={{
                      left: `${(z.x / WORLD_WIDTH) * 100}%`,
                      top: `${(z.y / WORLD_HEIGHT) * 100}%`,
                      width: `${(z.w / WORLD_WIDTH) * 100}%`,
                      height: `${(z.h / WORLD_HEIGHT) * 100}%`,
                      backgroundColor: z.groundColor,
                    }}
                    className={`absolute opacity-65 hover:opacity-90 transition-opacity cursor-pointer ${
                      isSelected ? 'ring-2 ring-amber-300 opacity-95 z-10' : ''
                    }`}
                    title={z.name}
                  />
                );
              })}

              {/* Danau Asri Water */}
              <div
                style={{
                  left: `${(2030 / WORLD_WIDTH) * 100}%`,
                  top: `${(2390 / WORLD_HEIGHT) * 100}%`,
                  width: `${(540 / WORLD_WIDTH) * 100}%`,
                  height: `${(300 / WORLD_HEIGHT) * 100}%`,
                }}
                className="absolute rounded-full bg-sky-500/80 border border-sky-300/60 pointer-events-none"
              />

              {/* Roads */}
              {ROADS.map((r, idx) => (
                <div
                  key={idx}
                  style={{
                    left: `${(r.x / WORLD_WIDTH) * 100}%`,
                    top: `${(r.y / WORLD_HEIGHT) * 100}%`,
                    width: `${(r.w / WORLD_WIDTH) * 100}%`,
                    height: `${(r.h / WORLD_HEIGHT) * 100}%`,
                  }}
                  className={`absolute pointer-events-none ${
                    r.surface === 'dirt'
                      ? 'bg-amber-800/85'
                      : r.surface === 'drag'
                        ? 'bg-slate-900 border-y border-amber-400/50'
                        : 'bg-slate-800/95'
                  }`}
                />
              ))}

              {/* Mud Patches */}
              {MUD_PATCHES.map((m, idx) => (
                <div
                  key={idx}
                  style={{
                    left: `${((m.x - m.rx) / WORLD_WIDTH) * 100}%`,
                    top: `${((m.y - m.ry) / WORLD_HEIGHT) * 100}%`,
                    width: `${((m.rx * 2) / WORLD_WIDTH) * 100}%`,
                    height: `${((m.ry * 2) / WORLD_HEIGHT) * 100}%`,
                  }}
                  className="absolute rounded-full bg-amber-950/90 pointer-events-none"
                />
              ))}

              {/* Facility Landmarks */}
              {LANDMARKS.map((lm) => (
                <div
                  key={lm.id}
                  style={{
                    left: `${(lm.x / WORLD_WIDTH) * 100}%`,
                    top: `${(lm.y / WORLD_HEIGHT) * 100}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 group pointer-events-none z-10"
                >
                  <div
                    className={`w-5 h-5 rounded-full ${lm.color} border border-white/80 shadow flex items-center justify-center`}
                  >
                    {renderIcon(lm.icon)}
                  </div>
                </div>
              ))}

              {/* Quest Clue Marker */}
              {clueTargetPos && (
                <div
                  style={{
                    left: `${(clueTargetPos.x / WORLD_WIDTH) * 100}%`,
                    top: `${(clueTargetPos.y / WORLD_HEIGHT) * 100}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none"
                >
                  <div className="w-4 h-4 rounded-full bg-amber-400 ring-4 ring-amber-300/40 border border-white" />
                </div>
              )}

              {/* Player Marker */}
              <div
                style={{
                  left: `${(playerPos.x / WORLD_WIDTH) * 100}%`,
                  top: `${(playerPos.y / WORLD_HEIGHT) * 100}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none"
              >
                <div className="w-5 h-5 rounded-full bg-sky-400 border-2 border-white shadow-lg flex items-center justify-center">
                  <Navigation className="w-3 h-3 text-slate-950 fill-slate-950" />
                </div>
              </div>
            </div>

            {/* Map Key */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-300 px-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-sky-400 border border-white" /> Posisi Kamu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-amber-400 border border-white" /> Tujuan Misi{clueTitle ? ` (${clueTitle})` : ''}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2 bg-slate-800 border border-slate-600" /> Jalan Aspal
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-2 bg-amber-800" /> Jalur Offroad Tanah
              </span>
            </div>
          </div>

          {/* Zone List & Details */}
          <div className="flex flex-col gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
            {selectedZone && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-400/50 p-3 space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Zona Terpilih
                </div>
                <div className="font-display font-bold text-sm text-white">{selectedZone.name}</div>
                <div className="text-xs font-mono-num text-slate-300">
                  Jarak dari posisimu:{' '}
                  {Math.round(
                    Math.hypot(
                      selectedZone.x + selectedZone.w / 2 - playerPos.x,
                      selectedZone.y + selectedZone.h / 2 - playerPos.y
                    ) / 10
                  )}
                  m
                </div>
              </div>
            )}

            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">
              Daftar Wilayah Kota ({ZONES.length})
            </div>

            <div className="space-y-1.5">
              {ZONES.map((z) => {
                const distM = Math.round(
                  Math.hypot(z.x + z.w / 2 - playerPos.x, z.y + z.h / 2 - playerPos.y) / 10
                );
                const isNew =
                  z.id === 'zone_coast' ||
                  z.id === 'zone_circuit' ||
                  z.id === 'zone_lake' ||
                  z.id === 'zone_sawit' ||
                  z.id === 'zone_home' ||
                  z.id === 'zone_helmet';
                return (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => setSelectedZone(z)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      selectedZone?.id === z.id
                        ? 'bg-slate-800 border-amber-400 text-white'
                        : 'bg-slate-950/60 hover:bg-slate-800/80 border-slate-800 text-slate-200'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-white/25"
                        style={{ backgroundColor: z.groundColor }}
                      />
                      <span className="text-xs font-semibold truncate">{z.name}</span>
                      {isNew && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">
                          BARU
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                      {distM}m
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
