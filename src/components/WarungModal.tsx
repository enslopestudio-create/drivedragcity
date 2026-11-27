import React from 'react';
import { X, Heart } from 'lucide-react';
import { formatRupiah } from '../game/data/bikes';
import { SaveState } from '../game/types';

interface WarungModalProps {
  mode: 'WARUNG' | 'CLINIC';
  save: SaveState;
  onHeal: (cost: number, amount: number, label: string) => boolean;
  onClose: () => void;
}

const WARUNG_ITEMS = [
  { id: 'esteh', name: 'Es Teh Manis & Gorengan', cost: 15000, heal: 25, desc: 'Segar setelah balapan di bawah terik matahari.' },
  { id: 'nasgor', name: 'Nasi Goreng Kampung Spesial', cost: 40000, heal: 55, desc: 'Mengisi tenaga dan memulihkan luka memar.' },
  { id: 'jamu', name: 'Jamu Stamina Mbah Lengkap', cost: 75000, heal: 100, desc: 'Memulihkan darah penuh 100% langsung siap tempur.' },
];

const CLINIC_ITEMS = [
  { id: 'p3k', name: 'Perban & Vitamin Puskesmas', cost: 25000, heal: 50, desc: 'Perawatan cepat luka ringan.' },
  { id: 'rawat', name: 'Perawatan Medis Penuh', cost: 60000, heal: 100, desc: 'Pulihkan darah hingga 100/100.' },
];

export const WarungModal: React.FC<WarungModalProps> = ({
  mode,
  save,
  onHeal,
  onClose,
}) => {
  const items = mode === 'WARUNG' ? WARUNG_ITEMS : CLINIC_ITEMS;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div>
            <h2 className="font-display font-extrabold text-xl text-amber-400">
              {mode === 'WARUNG' ? 'Warung Mbah & Pos Ronda' : 'Puskesmas Desa'}
            </h2>
            <p className="text-xs text-slate-400">
              Darah: <span className="font-mono-num text-rose-300 font-semibold">{save.hp}/{save.maxHp}</span> · Duit:{' '}
              <span className="font-mono-num text-amber-300 font-semibold">{formatRupiah(save.money)}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {items.map((item) => {
            const full = save.hp >= save.maxHp;
            const affordable = save.money >= item.cost;
            return (
              <div
                key={item.id}
                className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="font-display font-bold text-sm text-white">{item.name}</div>
                  <p className="text-xs text-slate-400">{item.desc}</p>
                  <div className="flex items-center gap-3 text-xs font-mono-num">
                    <span className="text-amber-300 font-semibold">{formatRupiah(item.cost)}</span>
                    <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                      <Heart className="w-3 h-3" /> +{item.heal} Darah
                    </span>
                  </div>
                </div>

                <button
                  disabled={full || !affordable}
                  onClick={() => onHeal(item.cost, item.heal, item.name)}
                  className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap ${
                    full
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : affordable
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {full ? 'Darah Penuh' : affordable ? 'Beli' : 'Duit Kurang'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
