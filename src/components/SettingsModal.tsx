import React, { useState } from 'react';
import { X, Volume2, CloudRain, Sparkles, RotateCcw, Gamepad2 } from 'lucide-react';
import { GameSettings, WeatherType } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onResetSave: () => void;
  onClose: () => void;
}

const WEATHERS: { id: WeatherType; label: string }[] = [
  { id: 'CERAH', label: 'Cerah Terik' },
  { id: 'SENJA', label: 'Senja' },
  { id: 'MALAM', label: 'Malam' },
  { id: 'MENDUNG', label: 'Mendung' },
  { id: 'HUJAN', label: 'Hujan & Petir' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onResetSave,
  onClose,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <h2 className="font-display font-bold text-xl text-slate-100">Pengaturan Game</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Tutup pengaturan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Audio Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
                <Volume2 className="w-4 h-4" />
                <span>Audio &amp; Suara Mesin</span>
              </div>
              <button
                onClick={() => onUpdate({ ...settings, muted: !settings.muted })}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  settings.muted
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                {settings.muted ? 'Semua Suara Mati' : 'Audio Aktif'}
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Volume Utama</span>
                  <span className="font-mono-num">{Math.round(settings.masterVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.masterVolume}
                  onChange={(e) => onUpdate({ ...settings, masterVolume: Number(e.target.value) })}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Suara Knalpot &amp; Mesin Motor</span>
                  <span className="font-mono-num">{Math.round(settings.engineVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.engineVolume}
                  onChange={(e) => onUpdate({ ...settings, engineVolume: Number(e.target.value) })}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs text-slate-300 mb-1">
                  <span>Efek Suara (Pukulan, Hujan, Klakson, Balap)</span>
                  <span className="font-mono-num">{Math.round(settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  onChange={(e) => onUpdate({ ...settings, sfxVolume: Number(e.target.value) })}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </label>
            </div>
          </section>

          {/* Weather Section */}
          <section className="space-y-3 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-sky-400">
                <CloudRain className="w-4 h-4" />
                <span>Sistem Cuaca Kota</span>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-800 rounded-lg">
                <button
                  onClick={() => onUpdate({ ...settings, autoWeather: true })}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    settings.autoWeather ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Otomatis
                </button>
                <button
                  onClick={() => onUpdate({ ...settings, autoWeather: false })}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    !settings.autoWeather ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Pilih Manual
                </button>
              </div>
            </div>

            {!settings.autoWeather && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                {WEATHERS.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => onUpdate({ ...settings, manualWeather: w.id })}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      settings.manualWeather === w.id
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Graphics Quality */}
          <section className="space-y-3 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                  <Sparkles className="w-4 h-4" />
                  <span>Kualitas Grafik 3D &amp; Realisme</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Ultra HD mengaktifkan bayangan 2K, efek Bloom cahaya, MSAA &amp; refleksi aspal basah.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-800 rounded-lg shrink-0">
                {(
                  [
                    { id: 'BALANCED', label: 'Standar' },
                    { id: 'HD', label: 'HD' },
                    { id: 'ULTRA', label: 'Ultra HD' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onUpdate({ ...settings, graphicsQuality: opt.id })}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      settings.graphicsQuality === opt.id
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-300">Kepadatan Partikel &amp; Debu</span>
              <div className="flex items-center gap-1 p-1 bg-slate-800 rounded-lg">
                <button
                  onClick={() => onUpdate({ ...settings, particleDensity: 'LOW' })}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    settings.particleDensity === 'LOW' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Ringan
                </button>
                <button
                  onClick={() => onUpdate({ ...settings, particleDensity: 'HIGH' })}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    settings.particleDensity === 'HIGH' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Tinggi
                </button>
              </div>
            </div>
          </section>

          {/* Dual HP + PC Control Mode */}
          <section className="space-y-2 pt-4 border-t border-slate-800">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-400">
                  <Gamepad2 className="w-4 h-4" />
                  <span>Mode Kontrol: HP (Sentuh) / PC (Keyboard)</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Keyboard &amp; Mouse PC selalu aktif kapan saja. Pilih &quot;Mode HP&quot; untuk menampilkan analog &amp; tombol sentuh di layar, atau &quot;Mode PC&quot; untuk layar bersih.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-800 rounded-lg shrink-0">
                <button
                  onClick={() => onUpdate({ ...settings, showTouchControls: true })}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    settings.showTouchControls ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Mode HP
                </button>
                <button
                  onClick={() => onUpdate({ ...settings, showTouchControls: false })}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    !settings.showTouchControls ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Mode PC
                </button>
              </div>
            </div>
          </section>

          {/* Reset Save */}
          <section className="pt-4 border-t border-slate-800 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-200">Reset Progres</div>
              <div className="text-xs text-slate-400">Ulangi cerita dari motor Mio dan Misi 1.</div>
            </div>
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Data</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    onResetSave();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Ya, Hapus
                </button>
                <button
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs cursor-pointer"
                >
                  Batal
                </button>
              </div>
            )}
          </section>
        </div>

        <div className="px-6 py-4 bg-slate-950/60 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
          >
            Simpan &amp; Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
