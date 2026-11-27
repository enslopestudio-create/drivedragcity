import React, { useState } from 'react';
import { Award, CheckCircle2, Lock, Trophy, X, Bike, Gauge } from 'lucide-react';
import { MOTOR_ACHIEVEMENTS } from '../game/data/achievements';
import { BIKES, computeBikeStats, formatRupiah } from '../game/data/bikes';
import { SaveState } from '../game/types';

interface AchievementsModalProps {
  save: SaveState;
  onClaimAchievement: (id: string, rewardMoney: number, rewardPoints: number) => void;
  onSelectBike?: (bikeId: string) => void;
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  save,
  onClaimAchievement,
  onSelectBike,
  onClose,
}) => {
  const [tab, setTab] = useState<'ACHIEVEMENTS' | 'COLLECTION'>('ACHIEVEMENTS');

  const unlockedCount = MOTOR_ACHIEVEMENTS.filter((a) => a.evaluate(save).unlocked).length;
  const offroadOwned = BIKES.filter(
    (b) => b.category === 'OFFROAD' && save.ownedBikeIds.includes(b.id)
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-3 sm:p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-800 gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-white">
                Achievement &amp; Koleksi Motor
              </h2>
              <p className="text-xs text-slate-400">
                Pencapaian: <span className="font-mono-num text-amber-300 font-bold">{unlockedCount}/{MOTOR_ACHIEVEMENTS.length}</span>
                {' · '}Koleksi Garasi: <span className="font-mono-num text-emerald-300 font-bold">{save.ownedBikeIds.length}/{BIKES.length}</span>
                {' · '}Offroad: <span className="font-mono-num text-sky-300 font-bold">{offroadOwned}/3</span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup Achievement Motor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 sm:px-6 pt-3 flex items-center gap-2 border-b border-slate-800 pb-3">
          <button
            onClick={() => setTab('ACHIEVEMENTS')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
              tab === 'ACHIEVEMENTS'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            Daftar Achievement ({unlockedCount}/{MOTOR_ACHIEVEMENTS.length})
          </button>
          <button
            onClick={() => setTab('COLLECTION')}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
              tab === 'COLLECTION'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            Katalog 18 Motor ({save.ownedBikeIds.length}/{BIKES.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {tab === 'ACHIEVEMENTS' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {MOTOR_ACHIEVEMENTS.map((ach) => {
                const status = ach.evaluate(save);
                const claimed = save.claimedAchievements.includes(ach.id);
                const pct = Math.min(100, Math.round((status.current / status.target) * 100));

                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      claimed
                        ? 'bg-emerald-950/25 border-emerald-500/40'
                        : status.unlocked
                          ? 'bg-amber-950/30 border-amber-400/70'
                          : 'bg-slate-950/60 border-slate-800'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {status.unlocked ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                          ) : (
                            <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                          )}
                          <h3 className="font-display font-bold text-sm sm:text-base text-white">
                            {ach.title}
                          </h3>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold shrink-0 ${
                            claimed
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : status.unlocked
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {claimed ? 'Diklaim' : status.unlocked ? 'Siap Klaim' : 'Terkunci'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed">{ach.description}</p>

                      {/* Progress Bar */}
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-mono-num text-slate-400">
                          <span>Progres</span>
                          <span>
                            {status.current}/{status.target}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              status.unlocked ? 'bg-emerald-400' : 'bg-amber-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                      <div className="text-xs font-mono-num">
                        <span className="text-amber-300 font-bold">{formatRupiah(ach.rewardMoney)}</span>
                        <span className="text-slate-500"> · </span>
                        <span className="text-emerald-300 font-bold">+{ach.rewardPoints} Poin</span>
                      </div>

                      {status.unlocked && !claimed && (
                        <button
                          onClick={() =>
                            onClaimAchievement(ach.id, ach.rewardMoney, ach.rewardPoints)
                          }
                          className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
                        >
                          Klaim Bonus
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {BIKES.map((bike) => {
                const owned = save.ownedBikeIds.includes(bike.id);
                const isActive = save.activeBikeId === bike.id;
                const stats = computeBikeStats(bike, save.bikeUpgrades);
                const bestRun = save.bestTimes[bike.id];

                return (
                  <div
                    key={bike.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      isActive
                        ? 'bg-amber-950/30 border-amber-400'
                        : owned
                          ? 'bg-slate-950/75 border-slate-700'
                          : 'bg-slate-950/40 border-slate-800/80 opacity-75'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-bold tracking-wider uppercase text-amber-400">
                          {bike.brand} · {bike.category}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                            owned
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {owned ? (
                            <>
                              <Bike className="w-3 h-3" /> Dimiliki
                            </>
                          ) : (
                            <>
                              <Lock className="w-3 h-3" /> Terkunci
                            </>
                          )}
                        </span>
                      </div>

                      <h3 className="font-display font-bold text-base text-white">{bike.name}</h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">{bike.unlockSource}</p>
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-800/80 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 inline-flex items-center gap-1">
                          <Gauge className="w-3.5 h-3.5 text-sky-400" /> Top Speed
                        </span>
                        <span className="font-mono-num font-bold text-white">{stats.topSpeed} km/j</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 inline-flex items-center gap-1">
                          <Trophy className="w-3.5 h-3.5 text-emerald-400" /> Time Speed 400m
                        </span>
                        <span className="font-mono-num font-bold text-emerald-300">
                          {stats.timeSpeed.toFixed(2)}s
                        </span>
                      </div>
                      {bestRun && (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">Rekor Balap</span>
                          <span className="font-mono-num font-bold text-amber-300">
                            {bestRun.toFixed(2)}s
                          </span>
                        </div>
                      )}
                    </div>

                    {owned && onSelectBike && (
                      <button
                        onClick={() => onSelectBike(bike.id)}
                        disabled={isActive}
                        className={`w-full py-2 rounded-lg text-xs font-bold cursor-pointer ${
                          isActive
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 cursor-default'
                            : 'bg-slate-800 hover:bg-slate-700 text-white'
                        }`}
                      >
                        {isActive ? 'Sedang Dipakai' : 'Pakai Motor Ini'}
                      </button>
                    )}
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
