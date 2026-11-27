import React from 'react';
import { X, Flag, Trophy, Mountain } from 'lucide-react';
import { computeBikeStats, formatRupiah, getBikeById } from '../game/data/bikes';
import { RACES } from '../game/data/world';
import { SaveState } from '../game/types';

interface RaceSelectorModalProps {
  save: SaveState;
  onStartRace: (raceId: string) => void;
  onClose: () => void;
}

export const RaceSelectorModal: React.FC<RaceSelectorModalProps> = ({
  save,
  onStartRace,
  onClose,
}) => {
  const bike = getBikeById(save.activeBikeId);
  const stats = computeBikeStats(bike, save.bikeUpgrades);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div>
            <h2 className="font-display font-extrabold text-xl text-amber-400">
              Pendaftaran Balap Drag &amp; Reli
            </h2>
            <p className="text-xs text-slate-400">
              Motor: {bike.brand} {bike.name} · Time Speed:{' '}
              <span className="font-mono-num text-emerald-400 font-bold">
                {stats.timeSpeed.toFixed(2)}s
              </span>{' '}
              · Poin Anda:{' '}
              <span className="font-mono-num text-amber-300 font-bold">{save.racePoints}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-3 overflow-y-auto">
          {RACES.map((race) => {
            const affordable = save.money >= race.entryFee;
            return (
              <div
                key={race.id}
                className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 font-bold text-amber-400">
                      {race.category === 'OFFROAD' ? (
                        <Mountain className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Flag className="w-3.5 h-3.5" />
                      )}
                      {race.category}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-300">
                      Lawan: {race.rivalName} ({race.rivalBikeName})
                    </span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="font-mono-num text-rose-300">
                      Target {race.rivalTimeSpeed.toFixed(2)}s
                    </span>
                  </div>

                  <div className="font-display font-bold text-base text-white">{race.name}</div>
                  <p className="text-xs text-slate-400">{race.description}</p>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-mono-num">
                    <span className="text-slate-300">
                      Biaya: {race.entryFee === 0 ? 'Gratis' : formatRupiah(race.entryFee)}
                    </span>
                    <span className="text-amber-300 font-semibold">
                      Hadiah: {formatRupiah(race.rewardMoney)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                      <Trophy className="w-3.5 h-3.5" /> +{race.rewardPoints} Poin
                    </span>
                  </div>
                </div>

                <button
                  disabled={!affordable}
                  onClick={() => {
                    onClose();
                    onStartRace(race.id);
                  }}
                  className={`px-5 py-2.5 rounded-xl font-display font-bold text-xs whitespace-nowrap shrink-0 ${
                    affordable
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {affordable ? 'Mulai Balap' : 'Duit Kurang'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
