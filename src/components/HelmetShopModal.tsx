import React from 'react';
import { Check, HardHat, Shield, Wind, X } from 'lucide-react';
import { formatRupiah } from '../game/data/bikes';
import { HELMETS } from '../game/data/helmets';
import { SaveState } from '../game/types';

interface HelmetShopModalProps {
  save: SaveState;
  onBuyOrEquipHelmet: (helmetId: string) => boolean;
  onClose: () => void;
}

export const HelmetShopModal: React.FC<HelmetShopModalProps> = ({
  save,
  onBuyOrEquipHelmet,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-orange-500/15 border border-orange-500/35 text-orange-400">
              <HardHat className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-xl text-white">
                Toko Helm Racing Studio
              </h2>
              <p className="text-xs text-slate-400">
                Helm tampil 3D saat berkendara &amp; menambah regenerasi Stamina + perlindungan benturan · Duit:{' '}
                <span className="font-mono-num text-amber-300 font-semibold">
                  {formatRupiah(save.money)}
                </span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup Toko Helm"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {HELMETS.map((helmet) => {
            const owned = save.ownedHelmetIds.includes(helmet.id);
            const active = save.activeHelmetId === helmet.id;
            const canAfford = save.money >= helmet.price;

            return (
              <div
                key={helmet.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  active
                    ? 'bg-amber-500/12 border-amber-500'
                    : owned
                      ? 'bg-slate-950/75 border-slate-700'
                      : 'bg-slate-950/55 border-slate-800'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-orange-300">
                      Tipe: {helmet.style}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-4 h-4 rounded-full border border-white/40"
                        style={{ backgroundColor: helmet.color }}
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/40"
                        style={{ backgroundColor: helmet.accentColor }}
                      />
                    </div>
                  </div>

                  <div className="font-display font-bold text-base text-white">{helmet.name}</div>
                  <p className="text-xs text-slate-400">{helmet.description}</p>

                  <div className="flex flex-wrap gap-3 pt-1 text-[11px] font-mono-num">
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Wind className="w-3.5 h-3.5" />
                      +{helmet.staminaRegenBonus} Stamina/dtk
                    </span>
                    <span className="inline-flex items-center gap-1 text-sky-300">
                      <Shield className="w-3.5 h-3.5" />
                      -{Math.round(helmet.damageReduction * 100)}% Damage
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                  <span className="font-mono-num text-xs font-bold text-amber-300">
                    {helmet.price === 0 ? 'Bawaan' : formatRupiah(helmet.price)}
                  </span>

                  {active ? (
                    <span className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold">
                      <Check className="w-3.5 h-3.5" />
                      Dipakai
                    </span>
                  ) : owned ? (
                    <button
                      onClick={() => onBuyOrEquipHelmet(helmet.id)}
                      className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      Pakai Helm
                    </button>
                  ) : (
                    <button
                      disabled={!canAfford}
                      onClick={() => onBuyOrEquipHelmet(helmet.id)}
                      className={`px-4 py-2 rounded-lg text-xs font-bold ${
                        canAfford
                          ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                          : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {canAfford ? 'Beli & Pakai' : 'Duit Kurang'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
