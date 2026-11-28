import React from 'react';
import { BedDouble, Heart, Home, Moon, Sun, X, Zap } from 'lucide-react';
import { SaveState, WeatherType } from '../game/types';

interface HomeModalProps {
  save: SaveState;
  weather: WeatherType;
  onSleep: () => void;
  onClose: () => void;
}

export const HomeModal: React.FC<HomeModalProps> = ({ save, weather, onSleep, onClose }) => {
  const isNight = weather === 'MALAM' || weather === 'SENJA';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400">
              <Home className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-xl text-white">Rumah Pribadi Kamu</h2>
              <p className="text-xs text-slate-400">Istirahat, isi penuh Darah &amp; Stamina, serta lewati malam</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup Rumah"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
              <Heart className="w-4 h-4 text-rose-400 mx-auto mb-1" />
              <div className="text-[11px] text-slate-400">Darah</div>
              <div className="font-mono-num font-bold text-sm text-white">
                {Math.round(save.hp)}/{save.maxHp}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
              <Zap className="w-4 h-4 text-amber-400 mx-auto mb-1" />
              <div className="text-[11px] text-slate-400">Stamina</div>
              <div className="font-mono-num font-bold text-sm text-white">
                {Math.round(save.stamina)}/{save.maxStamina}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/75 border border-slate-800">
              {isNight ? (
                <Moon className="w-4 h-4 text-indigo-300 mx-auto mb-1" />
              ) : (
                <Sun className="w-4 h-4 text-amber-400 mx-auto mb-1" />
              )}
              <div className="text-[11px] text-slate-400">Cuaca Saat Ini</div>
              <div className="font-display font-bold text-sm text-white">{weather}</div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-emerald-950/35 border border-emerald-500/35 text-xs text-emerald-100 leading-relaxed">
            {isNight
              ? 'Di luar sedang malam / senja. Tidur di rumahmu sekarang untuk memulihkan Darah & Stamina 100% dan langsung bangun pada pagi hari yang Cerah (Siang)!'
              : 'Tidur sebentar di rumah untuk memulihkan Darah & Stamina kembali penuh 100% dan membuat cuaca kota Cerah.'}
          </div>

          <div className="flex items-center justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold cursor-pointer"
            >
              Keluar Rumah
            </button>
            <button
              onClick={() => {
                onSleep();
                onClose();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
            >
              <BedDouble className="w-4 h-4" />
              <span>{isNight ? 'Tidur Sekarang (Langsung Siang)' : 'Istirahat & Pulih 100%'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
