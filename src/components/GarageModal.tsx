import React, { useState } from 'react';
import { X, Wrench, Bike, Check, Lock, ImagePlus, Trash2, Tag } from 'lucide-react';
import {
  BIKES,
  UPGRADE_PARTS,
  computeBikeStats,
  formatRupiah,
  getBikeById,
} from '../game/data/bikes';
import { BikeStickerConfig, PlateStyle, SaveState, UpgradeSlot } from '../game/types';

interface GarageModalProps {
  save: SaveState;
  onSelectBike: (bikeId: string) => void;
  onBuyPart: (partId: string) => boolean;
  onUpdatePlate: (plateText: string, plateStyle: PlateStyle) => void;
  onSetBikeSticker: (bikeId: string, sticker: BikeStickerConfig | null) => void;
  onClose: () => void;
}

const SLOTS: { id: UpgradeSlot; label: string }[] = [
  { id: 'engine', label: 'Mesin & Bore-Up' },
  { id: 'exhaust', label: 'Knalpot Racing' },
  { id: 'ecu', label: 'ECU & Karburator' },
  { id: 'gearbox', label: 'Gearbox & Rasio CVT' },
  { id: 'brakes', label: 'Rem Cakram & Kaliper' },
  { id: 'suspension', label: 'Suspensi USD & Monoshock' },
  { id: 'tires', label: 'Ban Aspal / Offroad' },
  { id: 'nitro', label: 'Sistem NOS' },
];

const PLATE_STYLES: { id: PlateStyle; label: string; bg: string; fg: string; border: string }[] = [
  { id: 'black', label: 'Hitam Standar', bg: '#0B0F17', fg: '#F8FAFC', border: '#E2E8F0' },
  { id: 'white', label: 'Putih Baru', bg: '#F8FAFC', fg: '#0F172A', border: '#1E293B' },
  { id: 'yellow', label: 'Kuning Balap', bg: '#FACC15', fg: '#0F172A', border: '#1E293B' },
  { id: 'red', label: 'Merah Racing', bg: '#DC2626', fg: '#FFFFFF', border: '#FDE047' },
  { id: 'gold', label: 'Emas Juara', bg: '#1E1B0E', fg: '#FDE047', border: '#F59E0B' },
];

function makePresetStickerDataUrl(kind: 'flame' | 'enslope' | 'sawit'): string {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 384, 192);

  if (kind === 'flame') {
    const grad = ctx.createLinearGradient(0, 0, 384, 0);
    grad.addColorStop(0, '#FACC15');
    grad.addColorStop(0.5, '#F97316');
    grad.addColorStop(1, '#DC2626');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(20, 150);
    ctx.quadraticCurveTo(130, 10, 360, 75);
    ctx.quadraticCurveTo(220, 110, 340, 155);
    ctx.quadraticCurveTo(160, 145, 20, 150);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 34px Outfit, sans-serif';
    ctx.fillText('TURBO DRAG', 48, 120);
  } else if (kind === 'enslope') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(14, 34, 356, 124);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 8;
    ctx.strokeRect(14, 34, 356, 124);
    ctx.fillStyle = '#F59E0B';
    ctx.font = '900 42px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ENSLOPE 01', 192, 102);
    ctx.fillStyle = '#38BDF8';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('RACING DIVISION', 192, 138);
  } else {
    ctx.fillStyle = '#14532D';
    ctx.fillRect(16, 40, 352, 112);
    ctx.strokeStyle = '#84CC16';
    ctx.lineWidth = 7;
    ctx.strokeRect(16, 40, 352, 112);
    ctx.fillStyle = '#BEF264';
    ctx.font = '900 36px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SAWIT OFFROAD', 192, 105);
  }
  return canvas.toDataURL('image/png');
}

export const GarageModal: React.FC<GarageModalProps> = ({
  save,
  onSelectBike,
  onBuyPart,
  onUpdatePlate,
  onSetBikeSticker,
  onClose,
}) => {
  const [tab, setTab] = useState<'UPGRADE' | 'PLATE' | 'STICKER' | 'BIKES'>('UPGRADE');
  const [activeSlot, setActiveSlot] = useState<UpgradeSlot>('engine');
  const [plateInput, setPlateInput] = useState(save.plateText || 'B 4412 EDC');
  const [plateStyle, setPlateStyle] = useState<PlateStyle>(save.plateStyle || 'black');

  const activeBike = getBikeById(save.activeBikeId);
  const stats = computeBikeStats(activeBike, save.bikeUpgrades);
  const installedMap = save.bikeUpgrades[activeBike.id] ?? {};
  const currentSticker = save.bikeStickers?.[activeBike.id];
  const [placement, setPlacement] = useState<'body' | 'tank' | 'full'>(
    currentSticker?.placement ?? 'body'
  );

  const selectedPlatePal = PLATE_STYLES.find((p) => p.id === plateStyle) ?? PLATE_STYLES[0];

  const handleStickerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const cw = Math.max(64, Math.round(img.width * scale));
        const ch = Math.max(64, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0, cw, ch);
        const dataUrl = canvas.toDataURL('image/png');
        onSetBikeSticker(activeBike.id, { dataUrl, label: file.name.slice(0, 24), placement });
      };
      if (typeof reader.result === 'string') img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4">
      <div className="w-full max-w-5xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-800 bg-slate-950/60">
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

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-800 rounded-lg">
              <button
                onClick={() => setTab('UPGRADE')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === 'UPGRADE' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Sparepart (8)</span>
              </button>
              <button
                onClick={() => setTab('PLATE')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === 'PLATE' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Tag className="w-3.5 h-3.5" />
                <span>Plat Nomor</span>
              </button>
              <button
                onClick={() => setTab('STICKER')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === 'STICKER' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Import Stiker</span>
              </button>
              <button
                onClick={() => setTab('BIKES')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === 'BIKES' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Bike className="w-3.5 h-3.5" />
                <span>Motor ({save.ownedBikeIds.length}/{BIKES.length})</span>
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
          {tab === 'UPGRADE' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
                      <span className="text-slate-400">Handling &amp; Pengereman</span>
                      <span className="font-mono-num font-bold text-slate-200">{stats.handling}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Grip Offroad / Sawit</span>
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
                        className={`w-full flex items-center justify-between px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          activeSlot === s.id
                            ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                            : 'bg-slate-800/60 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate">{s.label}</span>
                        <span className="text-[11px] text-slate-400 shrink-0 ml-2">
                          {installedId ? 'Terpasang' : 'Standar'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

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
                            {part.topSpeedBonus > 0 && <span>+{part.topSpeedBonus} km/j</span>}
                            {part.accelBonus > 0 && <span>+{part.accelBonus} Accel</span>}
                            {part.handlingBonus > 0 && <span>+{part.handlingBonus} Handling</span>}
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
          )}

          {tab === 'PLATE' && (
            <div className="max-w-xl mx-auto space-y-6">
              <div className="text-center space-y-2">
                <h3 className="font-display font-bold text-lg text-white">
                  Modifikasi Plat Nomor Depan &amp; Belakang
                </h3>
                <p className="text-xs text-slate-400">
                  Plat kustom langsung terpasang di bagian depan dan spakbor belakang motor 3D kamu.
                </p>
              </div>

              <div className="flex justify-center">
                <div
                  style={{
                    backgroundColor: selectedPlatePal.bg,
                    color: selectedPlatePal.fg,
                    borderColor: selectedPlatePal.border,
                  }}
                  className="px-8 py-4 rounded-xl border-4 shadow-xl text-center min-w-[260px]"
                >
                  <div className="font-mono-num font-black text-3xl tracking-wider">
                    {(plateInput || 'B 4412 EDC').toUpperCase()}
                  </div>
                  <div className="text-[11px] font-bold tracking-widest opacity-80 mt-1">
                    11 · 29 ENSLOPE
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-slate-300">
                  Nomor Polisi / Teks Plat (Maks 11 Karakter)
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={plateInput}
                  onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: B 1234 GZR"
                  className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 outline-none text-white font-mono-num font-bold tracking-wider uppercase"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">Warna &amp; Gaya Plat</div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {PLATE_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setPlateStyle(st.id)}
                      className={`p-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        plateStyle === st.id
                          ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300'
                      }`}
                    >
                      <div
                        className="w-full h-5 rounded border mb-1.5"
                        style={{ backgroundColor: st.bg, borderColor: st.border }}
                      />
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onUpdatePlate(plateInput, plateStyle)}
                className="w-full py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
              >
                Pasang Plat Depan &amp; Belakang ke Motor
              </button>
            </div>
          )}

          {tab === 'STICKER' && (
            <div className="max-w-2xl mx-auto space-y-6">
              <div className="space-y-1">
                <h3 className="font-display font-bold text-lg text-white">
                  Import Stiker / Livery untuk {activeBike.brand} {activeBike.name}
                </h3>
                <p className="text-xs text-slate-400">
                  Upload file gambar (PNG/JPG/WebP) dari perangkatmu atau pilih desain bawaan untuk langsung ditempel ke bodi 3D motor!
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">Area Penempelan Stiker</div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'body' as const, label: 'Samping Bodi' },
                    { id: 'tank' as const, label: 'Tangki / Dek' },
                    { id: 'full' as const, label: 'Livery Besar' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPlacement(opt.id);
                        if (currentSticker) {
                          onSetBikeSticker(activeBike.id, {
                            ...currentSticker,
                            placement: opt.id,
                          });
                        }
                      }}
                      className={`py-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                        placement === opt.id
                          ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                          : 'bg-slate-950/60 border-slate-800 text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-5 rounded-xl bg-slate-950/70 border border-dashed border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="font-display font-bold text-sm text-white">
                    Upload Gambar Stiker Sendiri
                  </div>
                  <div className="text-xs text-slate-400">
                    Mendukung PNG transparan, JPG, dan logo komunitas motor kamu
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-xs cursor-pointer shrink-0">
                  <ImagePlus className="w-4 h-4" />
                  <span>Pilih Gambar...</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleStickerUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-300">Atau Pilih Stiker Instan Studio</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { id: 'flame' as const, label: 'Stiker Api Turbo Drag' },
                    { id: 'enslope' as const, label: 'Livery Enslope Racing' },
                    { id: 'sawit' as const, label: 'Stiker Sawit Offroad' },
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onSetBikeSticker(activeBike.id, {
                          dataUrl: makePresetStickerDataUrl(preset.id),
                          label: preset.label,
                          placement,
                        })
                      }
                      className="p-3 rounded-xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 text-left space-y-2 cursor-pointer"
                    >
                      <img
                        src={makePresetStickerDataUrl(preset.id)}
                        alt={preset.label}
                        className="w-full h-16 object-contain rounded bg-slate-900"
                      />
                      <div className="text-xs font-bold text-slate-200">{preset.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              {currentSticker && (
                <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/40 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={currentSticker.dataUrl}
                      alt={currentSticker.label || 'Stiker Terpasang'}
                      className="w-16 h-12 object-contain rounded bg-slate-950 border border-slate-700"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-emerald-300">
                        Stiker Aktif: {currentSticker.label || 'Custom'}
                      </div>
                      <div className="text-slate-400">Posisi: {currentSticker.placement}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSetBikeSticker(activeBike.id, null)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Stiker</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'BIKES' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {BIKES.map((bike) => {
                const owned = save.ownedBikeIds.includes(bike.id);
                const impounded = save.impoundedBikeIds.includes(bike.id);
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
                      <span className="text-[11px] text-amber-300/90">
                        {impounded ? 'Disita di Pos Polisi' : bike.unlockSource}
                      </span>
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
                          <Lock className="w-3 h-3" /> {impounded ? 'Disita' : 'Terkunci'}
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
