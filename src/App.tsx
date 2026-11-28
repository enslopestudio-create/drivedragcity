/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './game/audio/soundEngine';
import { GameEngine3D } from './game/engine3d/GameEngine3D';
import {
  clearSaveState,
  loadSaveState,
  loadSettings,
  persistSaveState,
  persistSettings,
} from './game/engine/storage';
import {
  FacilityType,
  GameSettings,
  HudSnapshot,
  NpcRuntime,
  QuestDef,
  QuestStep,
  SaveState,
} from './game/types';
import { LobbyScreen } from './components/LobbyScreen';
import { SettingsModal } from './components/SettingsModal';
import { GameHUD } from './components/GameHUD';
import { GarageModal } from './components/GarageModal';
import { DialogueModal } from './components/DialogueModal';
import { WarungModal } from './components/WarungModal';
import { RaceSelectorModal } from './components/RaceSelectorModal';
import { QuestLogModal } from './components/QuestLogModal';
import { EndingCinematic } from './components/EndingCinematic';
import { MobileControls } from './components/MobileControls';
import { AchievementsModal } from './components/AchievementsModal';
import { RedeemCodeModal } from './components/RedeemCodeModal';
import { WorldMapModal } from './components/WorldMapModal';
import { HelmetShopModal } from './components/HelmetShopModal';
import { HomeModal } from './components/HomeModal';
import { PoliceTicketModal } from './components/PoliceTicketModal';

type ActiveOverlay =
  | null
  | 'PAUSED'
  | 'SETTINGS'
  | 'GARAGE'
  | 'WARUNG'
  | 'CLINIC'
  | 'RACE'
  | 'HELMET_SHOP'
  | 'HOME'
  | 'POLICE'
  | 'POLICE_TICKET'
  | 'QUESTLOG'
  | 'ACHIEVEMENTS'
  | 'REDEEM'
  | 'MAP'
  | 'ENDING';

export default function App() {
  const [screen, setScreen] = useState<'LOBBY' | 'PLAYING'>('LOBBY');
  const [save, setSave] = useState<SaveState>(() => loadSaveState());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  const [lobbyCinematic, setLobbyCinematic] = useState(false);
  const [lobbySettingsOpen, setLobbySettingsOpen] = useState(false);
  const [lobbyAchievementsOpen, setLobbyAchievementsOpen] = useState(false);
  const [lobbyRedeemOpen, setLobbyRedeemOpen] = useState(false);
  const [overlay, setOverlay] = useState<ActiveOverlay>(null);
  const [ticketedBikeId, setTicketedBikeId] = useState<string | undefined>(undefined);
  const [dialogueData, setDialogueData] = useState<{
    npc: NpcRuntime;
    questContext: { quest: QuestDef; step: QuestStep; isMain: boolean } | null;
  } | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [focusedKind, setFocusedKind] = useState<'MAIN' | 'SIDE'>('MAIN');

  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine3D | null>(null);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    persistSettings(next);
    soundEngine.applySettings(next);
    engineRef.current?.updateSettings(next);
  }, []);

  const handleToggleMute = useCallback(() => {
    soundEngine.init();
    setSettings((prev) => {
      const next = { ...prev, muted: !prev.muted };
      persistSettings(next);
      soundEngine.applySettings(next);
      engineRef.current?.updateSettings(next);
      return next;
    });
  }, []);

  const handleToggleTouchControls = useCallback(() => {
    soundEngine.init();
    soundEngine.playUiClick();
    setSettings((prev) => {
      const next = { ...prev, showTouchControls: !prev.showTouchControls };
      persistSettings(next);
      engineRef.current?.updateSettings(next);
      engineRef.current?.showNotification(
        next.showTouchControls
          ? 'Mode HP Aktif (Analog & Tombol Sentuh tampil)'
          : 'Mode PC Aktif (Keyboard WASD & Mouse Kamera)',
        2.6
      );
      return next;
    });
  }, []);

  const handleResetSave = useCallback(() => {
    const fresh = clearSaveState();
    setSave(fresh);
    engineRef.current?.updateSaveState(fresh);
    setOverlay(null);
    setDialogueData(null);
  }, []);

  const handleStartGame = useCallback(() => {
    soundEngine.init();
    soundEngine.playUiClick();
    setLobbyCinematic(false);
    setScreen('PLAYING');
    setOverlay(null);
  }, []);

  // Mount Three.js 3D Engine once inside isolated container
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new GameEngine3D(container, save, settings, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onOpenNpcDialogue: (npc, questContext) => {
        setDialogueData({ npc, questContext });
      },
      onOpenFacility: (type: FacilityType) => {
        setOverlay(type);
      },
      onOpenPoliceTicket: (bikeId: string) => {
        setTicketedBikeId(bikeId);
        setOverlay('POLICE_TICKET');
      },
      onTriggerEnding: (latestSave) => {
        setSave(latestSave);
        setOverlay('ENDING');
      },
      onSaveChanged: (latestSave) => {
        setSave(latestSave);
      },
    });

    engineRef.current = engine;
    engine.setLobbyMode(true);
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // Mount WebGL canvas once for stable 3D lifecycle
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between Lobby 3D orbit showcase and active Playing chase cam
  useEffect(() => {
    engineRef.current?.setLobbyMode(screen === 'LOBBY');
  }, [screen]);

  useEffect(() => {
    engineRef.current?.setLobbyCinematic(lobbyCinematic);
  }, [lobbyCinematic]);

  // Pause simulation whenever any modal/overlay is open
  useEffect(() => {
    if (!engineRef.current) return;
    const shouldPause = overlay !== null || dialogueData !== null;
    engineRef.current.setPaused(shouldPause);
  }, [overlay, dialogueData]);

  // Escape key handling in PLAYING mode
  useEffect(() => {
    if (screen !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (dialogueData) {
          setDialogueData(null);
        } else if (overlay && overlay !== 'ENDING' && overlay !== 'POLICE_TICKET') {
          setOverlay(null);
        } else if (!overlay) {
          setOverlay('PAUSED');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, overlay, dialogueData]);

  // Automatically enable touch controls if user plays with touch screen while in PC mode
  useEffect(() => {
    if (screen !== 'PLAYING' || settings.showTouchControls) return;
    const onFirstTouch = () => {
      setSettings((prev) => {
        if (prev.showTouchControls) return prev;
        const next = { ...prev, showTouchControls: true };
        persistSettings(next);
        engineRef.current?.updateSettings(next);
        engineRef.current?.showNotification('Layar sentuh terdeteksi — Kontrol HP aktif!', 2.5);
        return next;
      });
    };
    window.addEventListener('touchstart', onFirstTouch, { once: true, passive: true });
    return () => window.removeEventListener('touchstart', onFirstTouch);
  }, [screen, settings.showTouchControls]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Isolated 3D WebGL Mount Container */}
      <div ref={mountRef} className="fixed inset-0 w-screen h-screen" />

      {screen === 'LOBBY' && (
        <>
          <LobbyScreen
            save={save}
            settings={settings}
            cinematicMode={lobbyCinematic}
            onToggleCinematic={() => {
              soundEngine.init();
              soundEngine.playUiClick();
              setLobbyCinematic((prev) => !prev);
            }}
            onToggleTouchControls={handleToggleTouchControls}
            onStart={handleStartGame}
            onOpenSettings={() => {
              soundEngine.init();
              soundEngine.playUiClick();
              setLobbySettingsOpen(true);
            }}
            onOpenAchievements={() => {
              soundEngine.init();
              soundEngine.playUiClick();
              setLobbyAchievementsOpen(true);
            }}
            onOpenRedeem={() => {
              soundEngine.init();
              soundEngine.playUiClick();
              setLobbyRedeemOpen(true);
            }}
            onToggleMute={handleToggleMute}
          />
          {lobbySettingsOpen && (
            <SettingsModal
              settings={settings}
              onUpdate={handleUpdateSettings}
              onResetSave={handleResetSave}
              onClose={() => setLobbySettingsOpen(false)}
            />
          )}
          {lobbyAchievementsOpen && (
            <AchievementsModal
              save={save}
              onClaimAchievement={(id, money, points) =>
                engineRef.current?.claimAchievement(id, money, points)
              }
              onSelectBike={(id) => engineRef.current?.selectBike(id)}
              onClose={() => setLobbyAchievementsOpen(false)}
            />
          )}
          {lobbyRedeemOpen && (
            <RedeemCodeModal
              save={save}
              onRedeem={(code) =>
                engineRef.current?.redeemCode(code) ?? {
                  ok: false,
                  message: 'Engine belum siap.',
                }
              }
              onClose={() => setLobbyRedeemOpen(false)}
            />
          )}
        </>
      )}

      {screen === 'PLAYING' && (
        <>
          {/* Low-Occlusion HUD */}
          {hud && (
            <GameHUD
              hud={hud}
              save={save}
              settings={settings}
              focusedKind={focusedKind}
              onSwitchFocusKind={(kind) => {
                setFocusedKind(kind);
                engineRef.current?.setFocusedQuestKind(kind);
              }}
              onToggleTouchControls={handleToggleTouchControls}
              onToggleMute={handleToggleMute}
              onPause={() => setOverlay('PAUSED')}
              onOpenQuestLog={() => setOverlay('QUESTLOG')}
              onOpenAchievements={() => setOverlay('ACHIEVEMENTS')}
              onOpenRedeem={() => setOverlay('REDEEM')}
              onOpenMap={() => setOverlay('MAP')}
              onInteract={() => engineRef.current?.triggerInteract()}
              onToggleRide={() => engineRef.current?.triggerToggleRide()}
              onAttack={() => engineRef.current?.triggerAttack()}
              onJump={() => engineRef.current?.triggerJump()}
              onCycleCamera={() => engineRef.current?.cycleCamera()}
            />
          )}

          {/* Mobile Touch Controls (transparent movement analog + riding camera analog + Gas/Rem/Jump/Interact) */}
          {hud && settings.showTouchControls && !overlay && !dialogueData && (
            <MobileControls
              hud={hud}
              onMoveAnalog={(x, y) => engineRef.current?.setMoveAnalog(x, y)}
              onCameraAnalog={(x, y) => engineRef.current?.setCameraAnalog(x, y)}
              onTouchAction={(action, active) => engineRef.current?.setTouchAction(action, active)}
              onJump={() => engineRef.current?.triggerJump()}
              onInteract={() => engineRef.current?.triggerInteract()}
              onToggleRide={() => engineRef.current?.triggerToggleRide()}
              onAttack={() => engineRef.current?.triggerAttack()}
              onHorn={() => engineRef.current?.triggerHorn()}
            />
          )}

          {/* NPC Dialogue */}
          {dialogueData && (
            <DialogueModal
              npc={dialogueData.npc}
              questContext={dialogueData.questContext}
              onAdvanceQuest={(kind) => engineRef.current?.advanceQuestStep(kind)}
              onOpenFacility={(type) => setOverlay(type)}
              onClose={() => setDialogueData(null)}
            />
          )}

          {/* Garage Modifikasi */}
          {overlay === 'GARAGE' && (
            <GarageModal
              save={save}
              onSelectBike={(id) => engineRef.current?.selectBike(id)}
              onBuyPart={(partId) => engineRef.current?.buyAndInstallPart(partId) ?? false}
              onUpdatePlate={(plateText, plateStyle) =>
                engineRef.current?.updatePlate(plateText, plateStyle)
              }
              onSetBikeSticker={(bikeId, sticker) =>
                engineRef.current?.setBikeSticker(bikeId, sticker)
              }
              onClose={() => setOverlay(null)}
            />
          )}

          {/* Toko Helm */}
          {overlay === 'HELMET_SHOP' && (
            <HelmetShopModal
              save={save}
              onBuyOrEquipHelmet={(helmetId) =>
                engineRef.current?.buyAndEquipHelmet(helmetId) ?? false
              }
              onClose={() => setOverlay(null)}
            />
          )}

          {/* Rumah Pribadi Kamu */}
          {overlay === 'HOME' && (
            <HomeModal
              save={save}
              weather={hud?.weather ?? 'CERAH'}
              onSleep={() => engineRef.current?.sleepAtHome()}
              onClose={() => setOverlay(null)}
            />
          )}

          {/* Polisi Tilang Balap Liar / Pos Polisi */}
          {(overlay === 'POLICE_TICKET' || overlay === 'POLICE') && (
            <PoliceTicketModal
              mode={overlay === 'POLICE_TICKET' ? 'TICKET' : 'IMPOUND'}
              bikeId={ticketedBikeId}
              save={save}
              onPayFine={() => engineRef.current?.payPoliceFine() ?? false}
              onSurrenderBike={() => engineRef.current?.surrenderBikeToPolice()}
              onReleaseImpounded={(id) => engineRef.current?.releaseImpoundedBike(id) ?? false}
              onClose={() => setOverlay(null)}
            />
          )}

          {/* Warung Mbah / Puskesmas */}
          {(overlay === 'WARUNG' || overlay === 'CLINIC') && (
            <WarungModal
              mode={overlay}
              save={save}
              onHeal={(cost, amount, label) =>
                engineRef.current?.healAtWarungOrClinic(cost, amount, label) ?? false
              }
              onClose={() => setOverlay(null)}
            />
          )}

          {/* Race Selector */}
          {overlay === 'RACE' && (
            <RaceSelectorModal
              save={save}
              onStartRace={(raceId) => engineRef.current?.startRace(raceId)}
              onClose={() => setOverlay(null)}
            />
          )}

          {/* Quest Log */}
          {overlay === 'QUESTLOG' && (
            <QuestLogModal
              save={save}
              onFocusQuestKind={(kind) => {
                setFocusedKind(kind);
                engineRef.current?.setFocusedQuestKind(kind);
              }}
              onClose={() => setOverlay(null)}
            />
          )}

          {/* Achievement Motor & Koleksi */}
          {overlay === 'ACHIEVEMENTS' && (
            <AchievementsModal
              save={save}
              onClaimAchievement={(id, money, points) =>
                engineRef.current?.claimAchievement(id, money, points)
              }
              onSelectBike={(id) => engineRef.current?.selectBike(id)}
              onClose={() => setOverlay(null)}
            />
          )}

          {/* Code Redeem */}
          {overlay === 'REDEEM' && (
            <RedeemCodeModal
              save={save}
              onRedeem={(code) =>
                engineRef.current?.redeemCode(code) ?? {
                  ok: false,
                  message: 'Engine belum siap.',
                }
              }
              onClose={() => setOverlay(null)}
            />
          )}

          {/* Peta Kota Lengkap */}
          {overlay === 'MAP' && hud && (
            <WorldMapModal
              playerPos={hud.playerPos}
              clueTargetPos={hud.clueTargetPos}
              clueTitle={hud.activeClueTitle}
              onClose={() => setOverlay(null)}
            />
          )}

          {/* In-Game Settings */}
          {overlay === 'SETTINGS' && (
            <SettingsModal
              settings={settings}
              onUpdate={handleUpdateSettings}
              onResetSave={handleResetSave}
              onClose={() => setOverlay('PAUSED')}
            />
          )}

          {/* Pause Modal */}
          {overlay === 'PAUSED' && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/78 p-4">
              <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-6 space-y-5 text-center">
                <div>
                  <div className="text-xs font-bold tracking-widest text-amber-400">DRAG DRIVE CITY 3D</div>
                  <h2 className="font-display font-extrabold text-2xl text-white mt-1">Game Dijeda</h2>
                </div>

                <div className="space-y-2.5">
                  <button
                    onClick={() => setOverlay(null)}
                    className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
                  >
                    Lanjutkan Bermain
                  </button>
                  <button
                    onClick={() => setOverlay('MAP')}
                    className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
                  >
                    Peta Kota Lengkap (15 Zona)
                  </button>
                  <button
                    onClick={() => setOverlay('REDEEM')}
                    className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-semibold text-sm cursor-pointer"
                  >
                    Code Redeem Hadiah
                  </button>
                  <button
                    onClick={() => setOverlay('ACHIEVEMENTS')}
                    className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
                  >
                    Achievement &amp; Koleksi Motor
                  </button>
                  <button
                    onClick={() => setOverlay('QUESTLOG')}
                    className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
                  >
                    Buku Misi &amp; Petunjuk
                  </button>
                  <button
                    onClick={() => setOverlay('SETTINGS')}
                    className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm cursor-pointer"
                  >
                    Setting Audio, Cuaca &amp; Kontrol
                  </button>
                  <button
                    onClick={() => {
                      persistSaveState(save);
                      setOverlay(null);
                      setDialogueData(null);
                      setScreen('LOBBY');
                    }}
                    className="w-full py-3 rounded-xl bg-rose-950/50 hover:bg-rose-900/60 border border-rose-800/60 text-rose-200 font-semibold text-sm cursor-pointer"
                  >
                    Kembali ke Lobby
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Extraordinary Ending after 11 Main Quests */}
          {overlay === 'ENDING' && (
            <EndingCinematic
              save={save}
              onContinueFreeRoam={() => setOverlay(null)}
              onPlayAgain={() => {
                handleResetSave();
                setScreen('LOBBY');
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
