import React from 'react';
import { AlertTriangle, Banknote, Bike, ShieldAlert, X } from 'lucide-react';
import { formatRupiah, getBikeById } from '../game/data/bikes';
import { SaveState } from '../game/types';

interface PoliceTicketModalProps {
  mode: 'TICKET' | 'IMPOUND';
  bikeId?: string;
  save: SaveState;
  onPayFine: () => boolean;
  onSurrenderBike: () => void;
  onReleaseImpounded: (bikeId: string) => boolean;
  onClose: () => void;
}

const FINE_AMOUNT = 190000;

export const PoliceTicketModal: React.FC<PoliceTicketModalProps> = ({
  mode,
  bikeId,
  save,
  onPayFine,
  onSurrenderBike,
  onReleaseImpounded,
  onClose,
}) => {
  const canPay = save.money >= FINE_AMOUNT;
  const targetBike = bikeId ? getBikeById(bikeId) : getBikeById(save.activeBikeId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border-2 border-blue-500/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-gradient-to-r from-blue-950/80 via-slate-950 to-rose-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-500/20 border border-blue-400/50 text-blue-300">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg sm:text-xl text-white">
                {mode === 'TICKET' ? 'Razia Polisi — Tilang Balap Liar!' : 'Pos Polisi — Penebusan Motor'}
              </h2>
              <p className="text-xs text-slate-300">
                Duit Kamu: <span className="font-mono-num font-bold text-amber-300">{formatRupiah(save.money)}</span>
              </p>
            </div>
          </div>

          {mode === 'IMPOUND' && (
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              aria-label="Tutup Pos Polisi"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {mode === 'TICKET' ? (
          <div className="p-6 space-y-5">
            <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/40 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Patroli Polantas menghentikanmu karena melaju sangat kencang di jalan umum memakai{' '}
                <span className="font-bold text-amber-300">
                  {targetBike.brand} {targetBike.name}
                </span>
                ! Untuk balapan resmi, gunakan Sirkuit Drag atau Sirkuit Timur.
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={!canPay}
                onClick={() => {
                  if (onPayFine()) onClose();
                }}
                className={`w-full p-4 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                  canPay
                    ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400 cursor-pointer'
                    : 'bg-slate-950/60 border-slate-800 opacity-55 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Banknote className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div>
                    <div className="font-display font-bold text-sm text-white">
                      Bayar Denda Tilang di Tempat
                    </div>
                    <div className="text-xs text-slate-400">
                      Motor aman dan langsung bisa lanjut berkendara
                    </div>
                  </div>
                </div>
                <span className="font-mono-num font-black text-sm text-emerald-300 shrink-0">
                  {formatRupiah(FINE_AMOUNT)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSurrenderBike();
                  onClose();
                }}
                className="w-full p-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/50 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Bike className="w-5 h-5 text-rose-400 shrink-0" />
                  <div>
                    <div className="font-display font-bold text-sm text-rose-200">
                      Biarkan Motor Diambil / Disita Polisi
                    </div>
                    <div className="text-xs text-slate-400">
                      Gratis sekarang, tapi motor ditahan di Pos Polisi (bisa ditebus Rp 190.000)
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold text-rose-300 shrink-0">Disita</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-4 max-h-[68vh] overflow-y-auto">
            {save.impoundedBikeIds.length === 0 ? (
              <div className="p-5 rounded-xl bg-slate-950/70 border border-slate-800 text-center space-y-1">
                <div className="font-display font-bold text-sm text-emerald-300">
                  Tidak Ada Motor yang Disita
                </div>
                <p className="text-xs text-slate-400">
                  Patuhi batas kecepatan di boulevard kota agar tidak terkena razia balap liar!
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-300">
                  Daftar motor kamu yang disita polisi. Bayar denda tilang sebesar{' '}
                  <span className="font-mono-num font-bold text-amber-300">
                    {formatRupiah(FINE_AMOUNT)}
                  </span>{' '}
                  untuk membebaskannya:
                </p>
                {save.impoundedBikeIds.map((id) => {
                  const b = getBikeById(id);
                  return (
                    <div
                      key={id}
                      className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-[11px] text-slate-400">
                          {b.brand} · {b.category}
                        </div>
                        <div className="font-display font-bold text-sm text-white">{b.name}</div>
                      </div>
                      <button
                        disabled={!canPay}
                        onClick={() => onReleaseImpounded(id)}
                        className={`px-4 py-2 rounded-lg text-xs font-bold ${
                          canPay
                            ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        Tebus {formatRupiah(FINE_AMOUNT)}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
