import React, { useState } from 'react';
import { CheckCircle2, Gift, Sparkles, Ticket, X, AlertCircle } from 'lucide-react';
import { formatRupiah } from '../game/data/bikes';
import { REDEEM_CODES } from '../game/data/redeemCodes';
import { SaveState } from '../game/types';

interface RedeemCodeModalProps {
  save: SaveState;
  onRedeem: (code: string) => { ok: boolean; message: string; rewardMoney?: number };
  onClose: () => void;
}

export const RedeemCodeModal: React.FC<RedeemCodeModalProps> = ({
  save,
  onRedeem,
  onClose,
}) => {
  const [inputCode, setInputCode] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCode.trim()) {
      setFeedback({ ok: false, text: 'Masukkan kode redeem terlebih dahulu.' });
      return;
    }
    const res = onRedeem(inputCode);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setInputCode('');
    }
  };

  const claimedItems = REDEEM_CODES.filter((item) => save.redeemedCodes.includes(item.code));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4">
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700/80 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400">
              <Gift className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-white">Code Redeem</h2>
              <p className="text-xs text-slate-400">
                Duit saat ini:{' '}
                <span className="font-mono-num font-bold text-amber-300">
                  {formatRupiah(save.money)}
                </span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Tutup Code Redeem"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="block text-xs font-semibold text-slate-300">
              Masukkan Kode Hadiah
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Ticket className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={inputCode}
                  onChange={(e) => setInputCode(e.target.value)}
                  placeholder="Ketik kode redeem..."
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-display font-extrabold text-sm cursor-pointer whitespace-nowrap shrink-0"
              >
                Klaim
              </button>
            </div>
          </form>

          {feedback && (
            <div
              className={`flex items-start gap-2.5 px-3.5 py-3 rounded-xl border text-xs font-medium ${
                feedback.ok
                  ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-200'
                  : 'bg-rose-950/50 border-rose-500/50 text-rose-200'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Claimed Codes History */}
          <div className="pt-3 border-t border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                Kode Sudah Diklaim
              </span>
              <span className="font-mono-num text-slate-400">
                {claimedItems.length}/{REDEEM_CODES.length}
              </span>
            </div>

            {claimedItems.length === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-950/50 border border-slate-800/80 rounded-xl px-3.5 py-3">
                Belum ada kode yang diklaim. Tukarkan kode redeem untuk mendapatkan tambahan duit modifikasi motor.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {claimedItems.map((item) => (
                  <div
                    key={item.code}
                    className="flex items-center justify-between px-3 py-2 rounded-lg bg-emerald-950/25 border border-emerald-500/30 text-xs"
                  >
                    <div>
                      <span className="font-mono-num font-bold text-white">{item.code}</span>
                      <span className="text-slate-400 ml-2">· {item.label}</span>
                    </div>
                    <span className="font-mono-num font-bold text-emerald-300">
                      +{formatRupiah(item.rewardMoney)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
