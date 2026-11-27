import React, { useState } from 'react';
import { X, Wrench, Bike, Check, Lock } from 'lucide-react';
import {
  BIKES,
  UPGRADE_PARTS,
  computeBikeStats,
  formatRupiah,
  getBikeById,
} from '../game/data/bikes';
import { SaveState, UpgradeSlot } from '../game/types';

interface GarageModalProps {
  save: SaveState;
  onSelectBike: (bikeId: string) => void;
  onBuyPart: (partId: string) => boolean;
  onClose: () => void;
}

const SLOTS: { id: UpgradeSlot; label: string }[] = [
  { id: 'engine', label: 'Mesin & Bore-Up' },
  { id: 'exhaust', label: 'Knalpot Racing' },
  { id: 'ecu', label: 'ECU & Karburator' },
  { id: 'tires', label: 'Ban Aspal / Offroad' },
  { id: 'nitro', label: 'Sistem NOS' },
];

export const GarageModal: React.FC<GarageModalProps> = ({
  save,
  onSelectBike,
  onBuyPart,
  onClose,
}) => {
  const [tab, setTab] = useState<'UPGRADE' | 'BIKES'>('UPGRADE');
  const [activeSlot, setActiveSlot] = useState<UpgradeSlot>('engine');

  const activeBike = getBikeById(save.activeBikeId);
  const stats = computeBikeStats(activeBike, save.bikeUpgrades);
  const installedMap = save.bikeUpgrades[activeBike.id] ?? {};

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4">
      <div className="w-full max-w-4xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div>
            <h2 className="font-display font-extrabold text-xl text-amber-400">
              Bengkel Modifikasi Enslope
            </h2>
            <p className="text-xs text-slate-400">
              Motor Aktif: {activeBike.brand} {activeBike.name} · Duit:{' '}
              <span className="font-mono-num text-amber-300 font-semibold">
                {formatRupiah(save.money)}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-800 rounded-lg">
              <button
                onClick={() => setTab('UPGRADE')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === 'UPGRADE' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Modifikasi Sparepart</span>
              </button>
              <button
                onClick={() => setTab('BIKES')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === 'BIKES' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Bike className="w-3.5 h-3.5" />
                <span>Koleksi Motor ({save.ownedBikeIds.length}/{BIKES.length})</span>
              </button>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Tutup bengkel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'UPGRADE' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Left: Active Bike Stats & Slot Picker */}
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
                  <div>
                    <div className="text-xs text-slate-400">{activeBike.brand} · {activeBike.category}</div>
                    <div className="font-display font-bold text-lg text-white">{activeBike.name}</div>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Top Speed</span>
                      <span className="font-mono-num font-bold text-amber-300">{stats.topSpeed} km/j</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Akselerasi</span>
                      <span className="font-mono-num font-bold text-sky-300">{stats.accel}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Handling</span>
                      <span className="font-mono-num font-bold text-slate-200">{stats.handling}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Grip Offroad / Lumpur</span>
                      <span className="font-mono-num font-bold text-emerald-300">
                        {Math.round(stats.offroadGrip * 100)}%
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-slate-800">
                      <span className="text-slate-300 font-semibold">Time Speed 400m</span>
                      <span className="font-mono-num font-black text-emerald-400">
                        {stats.timeSpeed.toFixed(2)}s
                      </span>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {SLOTS.map((s) => {
                    const installedId = installedMap[s.id];
                    return (
                      <button
                        key={s.id}
                        onClick={() => setActiveSlot(s.id)}
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          activeSlot === s.id
                            ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                            : 'bg-slate-800/60 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span>{s.label}</span>
                        <span className="text-[11px] text-slate-400">
                          {installedId ? 'Terpasang' : 'Standar'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Parts List for Selected Slot */}
              <div className="md:col-span-2 space-y-3">
                <h3 className="font-display font-bold text-base text-slate-100">
                  Pilih Sparepart: {SLOTS.find((s) => s.id === activeSlot)?.label}
                </h3>
                <div className="space-y-3">
                  {UPGRADE_PARTS.filter((p) => p.slot === activeSlot).map((part) => {
                    const isInstalled = installedMap[activeSlot] === part.id;
                    const canAfford = save.money >= part.price;

                    return (
                      <div
                        key={part.id}
                        className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          isInstalled
                            ? 'bg-emerald-950/30 border-emerald-500/50'
                            : 'bg-slate-950/60 border-slate-800'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs text-amber-400 font-semibold">
                            <span>Level {part.tier}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num">{formatRupiah(part.price)}</span>
                          </div>
                          <div className="font-display font-bold text-base text-white">
                            {part.name}
                          </div>
                          <p className="text-xs text-slate-400">{part.description}</p>
                          <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-mono-num text-emerald-300">
                            <span>+{part.topSpeedBonus} km/j</span>
                            <span>+{part.accelBonus} Accel</span>
                            {part.offroadBonus > 0 && (
                              <span>+{Math.round(part.offroadBonus * 100)}% Offroad</span>
                            )}
                            <span>-{part.timeSpeedReduction.toFixed(2)}s Time Speed</span>
                          </div>
                        </div>

                        <div className="shrink-0">
                          {isInstalled ? (
                            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                              <Check className="w-4 h-4" />
                              Terpasang
                            </span>
                          ) : (
                            <button
                              disabled={!canAfford}
                              onClick={() => onBuyPart(part.id)}
                              className={`px-4 py-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                canAfford
                                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              }`}
                            >
                              {canAfford ? 'Beli & Pasang' : 'Duit Kurang'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {BIKES.map((bike) => {
                const owned = save.ownedBikeIds.includes(bike.id);
                const isSelected = save.activeBikeId === bike.id;
                const bStats = computeBikeStats(bike, save.bikeUpgrades);
                const best = save.bestTimes[bike.id];

                return (
                  <div
                    key={bike.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'bg-amber-500/10 border-amber-500'
                        : owned
                        ? 'bg-slate-950/70 border-slate-800'
                        : 'bg-slate-950/35 border-slate-800/60 opacity-75'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-400">
                          {bike.brand} · {bike.category}
                        </span>
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/30"
                          style={{ backgroundColor: bike.color }}
                        />
                      </div>
                      <div className="font-display font-bold text-base text-white">
                        {bike.name}
                      </div>
                      <p className="text-xs text-slate-400 line-clamp-2">{bike.description}</p>

                      <div className="grid grid-cols-2 gap-1 pt-2 text-[11px] font-mono-num text-slate-300">
                        <span>Top: {bStats.topSpeed} km/j</span>
                        <span className="text-emerald-400">Time: {bStats.timeSpeed.toFixed(2)}s</span>
                        <span>Offroad: {Math.round(bStats.offroadGrip * 100)}%</span>
                        <span>{best ? `Rekor: ${best.toFixed(2)}s` : 'Belum Balap'}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-800 flex items-center justify-between">
                      <span className="text-[11px] text-amber-300/90">{bike.unlockSource}</span>
                      {owned ? (
                        <button
                          onClick={() => onSelectBike(bike.id)}
                          disabled={isSelected}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                            isSelected
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                          }`}
                        >
                          {isSelected ? 'Dipakai' : 'Pakai'}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <Lock className="w-3 h-3" /> Terkunci
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
