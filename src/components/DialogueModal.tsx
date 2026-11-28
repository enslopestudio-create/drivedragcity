import React from 'react';
import { MessageSquare, ArrowRight, Wrench, Coffee, Flag, HeartPulse, HardHat, Home, ShieldAlert } from 'lucide-react';
import { FacilityType, NpcRuntime, QuestDef, QuestStep } from '../game/types';

interface DialogueModalProps {
  npc: NpcRuntime;
  questContext: { quest: QuestDef; step: QuestStep; isMain: boolean } | null;
  onAdvanceQuest: (kind: 'MAIN' | 'SIDE') => void;
  onOpenFacility: (type: FacilityType) => void;
  onClose: () => void;
}

export const DialogueModal: React.FC<DialogueModalProps> = ({
  npc,
  questContext,
  onAdvanceQuest,
  onOpenFacility,
  onClose,
}) => {
  const line =
    questContext?.step.dialogueLine ??
    npc.dialogues[Math.floor(Math.random() * npc.dialogues.length)];

  return (
    <div className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-slate-950/65 p-4">
      <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center border border-white/15 font-display font-bold text-slate-950"
              style={{ backgroundColor: npc.shirtColor }}
            >
              {npc.name[0]}
            </div>
            <div>
              <div className="font-display font-bold text-base text-white">{npc.name}</div>
              <div className="text-xs text-slate-400">
                {npc.role} · {npc.zoneName}
              </div>
            </div>
          </div>

          {questContext && (
            <span className="text-xs font-bold text-amber-400">
              {questContext.isMain ? 'Misi Utama' : 'Side Quest'}
            </span>
          )}
        </div>

        <div className="p-6 space-y-5">
          {questContext && (
            <div className="text-xs font-semibold text-amber-300">
              {questContext.quest.title}
            </div>
          )}

          <div className="flex items-start gap-3">
            <MessageSquare className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-slate-100 text-sm md:text-base leading-relaxed">“{line}”</p>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            {npc.actionType && (
              <button
                onClick={() => {
                  onClose();
                  onOpenFacility(npc.actionType!);
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-xs cursor-pointer"
              >
                {npc.actionType === 'GARAGE' && <Wrench className="w-4 h-4" />}
                {npc.actionType === 'WARUNG' && <Coffee className="w-4 h-4" />}
                {npc.actionType === 'RACE' && <Flag className="w-4 h-4" />}
                {npc.actionType === 'CLINIC' && <HeartPulse className="w-4 h-4" />}
                {npc.actionType === 'HELMET_SHOP' && <HardHat className="w-4 h-4" />}
                {npc.actionType === 'HOME' && <Home className="w-4 h-4" />}
                {npc.actionType === 'POLICE' && <ShieldAlert className="w-4 h-4" />}
                <span>
                  {npc.actionType === 'GARAGE'
                    ? 'Buka Bengkel Modifikasi'
                    : npc.actionType === 'WARUNG'
                      ? 'Beli Makanan / Isi Stamina'
                      : npc.actionType === 'RACE'
                        ? 'Daftar Balapan'
                        : npc.actionType === 'HELMET_SHOP'
                          ? 'Buka Toko Helm'
                          : npc.actionType === 'HOME'
                            ? 'Masuk Rumah'
                            : npc.actionType === 'POLICE'
                              ? 'Cek Pos Polisi / Tebus Motor'
                              : 'Pulihkan Kesehatan'}
                </span>
              </button>
            )}

            {questContext ? (
              <button
                onClick={() => {
                  onAdvanceQuest(questContext.isMain ? 'MAIN' : 'SIDE');
                  onClose();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
              >
                <span>Lanjutkan Misi</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
              >
                Tutup
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
