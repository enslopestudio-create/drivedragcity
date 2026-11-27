import React, { useState } from 'react';
import { X, CheckCircle2, Circle, MapPin } from 'lucide-react';
import { formatRupiah, getBikeById } from '../game/data/bikes';
import { MAIN_QUESTS, SIDE_QUESTS } from '../game/data/quests';
import { SaveState } from '../game/types';

interface QuestLogModalProps {
  save: SaveState;
  onFocusQuestKind: (kind: 'MAIN' | 'SIDE') => void;
  onClose: () => void;
}

export const QuestLogModal: React.FC<QuestLogModalProps> = ({
  save,
  onFocusQuestKind,
  onClose,
}) => {
  const [tab, setTab] = useState<'MAIN' | 'SIDE'>('MAIN');
  const quests = tab === 'MAIN' ? MAIN_QUESTS : SIDE_QUESTS;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div>
            <h2 className="font-display font-extrabold text-xl text-amber-400">
              Buku Misi &amp; Petunjuk
            </h2>
            <p className="text-xs text-slate-400">
              Misi Utama {save.completedMainQuests.length}/11 · Side Quest {save.completedSideQuests.length}/6
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-800 rounded-lg">
              <button
                onClick={() => setTab('MAIN')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === 'MAIN' ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Misi Utama (11)
              </button>
              <button
                onClick={() => setTab('SIDE')}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === 'SIDE' ? 'bg-sky-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                Side Quest (6)
              </button>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-3 overflow-y-auto">
          {quests.map((q) => {
            const done =
              tab === 'MAIN'
                ? save.completedMainQuests.includes(q.id)
                : save.completedSideQuests.includes(q.id);
            const isActive =
              tab === 'MAIN' ? save.activeMainQuestId === q.id : save.activeSideQuestId === q.id;
            const stepIdx = tab === 'MAIN' ? save.activeMainStepIndex : save.activeSideStepIndex;
            const bike = getBikeById(q.rewardBikeId);

            return (
              <div
                key={q.id}
                className={`p-4 rounded-xl border space-y-2 ${
                  isActive
                    ? 'bg-amber-500/10 border-amber-500/70'
                    : done
                    ? 'bg-emerald-950/25 border-emerald-500/40'
                    : 'bg-slate-950/60 border-slate-800 opacity-70'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <h3 className="font-display font-bold text-sm md:text-base text-white">
                      {q.title}
                    </h3>
                  </div>
                  <span className="text-xs font-mono-num text-amber-300 shrink-0">
                    +{formatRupiah(q.rewardMoney)}
                  </span>
                </div>

                <p className="text-xs text-slate-300">{q.summary}</p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <span className="text-emerald-300 font-semibold">
                    Hadiah Motor: {bike.brand} {bike.name} ({bike.category})
                  </span>
                  {isActive && (
                    <button
                      onClick={() => {
                        onFocusQuestKind(tab);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                    >
                      <MapPin className="w-3 h-3" />
                      Fokuskan Petunjuk Radar
                    </button>
                  )}
                </div>

                {isActive && q.steps[stepIdx] && (
                  <div className="mt-2 p-2.5 rounded-lg bg-slate-950/80 border border-amber-500/30 text-xs text-amber-200">
                    {q.steps[stepIdx].clueText}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
