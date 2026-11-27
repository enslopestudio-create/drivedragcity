import { GameSettings, SaveState } from '../types';

const SAVE_KEY = 'drag_drive_city_save_v1';
const SETTINGS_KEY = 'drag_drive_city_settings_v1';

export function createInitialSaveState(): SaveState {
  return {
    money: 250000,
    racePoints: 0,
    hp: 100,
    maxHp: 100,
    ownedBikeIds: ['mio_m3'],
    activeBikeId: 'mio_m3',
    bikeUpgrades: {},
    completedMainQuests: [],
    completedSideQuests: [],
    activeMainQuestId: 'mq_1',
    activeMainStepIndex: 0,
    activeSideQuestId: 'sq_1',
    activeSideStepIndex: 0,
    bestTimes: {},
    totalRacesWon: 0,
    enemiesDefeated: 0,
    claimedAchievements: [],
    redeemedCodes: [],
    gameCompleted: false,
  };
}

export function loadSaveState(): SaveState {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialSaveState();
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const base = createInitialSaveState();
    return {
      ...base,
      ...parsed,
      ownedBikeIds: parsed.ownedBikeIds?.length ? parsed.ownedBikeIds : base.ownedBikeIds,
      bikeUpgrades: parsed.bikeUpgrades ?? {},
      completedMainQuests: parsed.completedMainQuests ?? [],
      completedSideQuests: parsed.completedSideQuests ?? [],
      bestTimes: parsed.bestTimes ?? {},
      claimedAchievements: parsed.claimedAchievements ?? [],
      redeemedCodes: parsed.redeemedCodes ?? [],
    };
  } catch {
    return createInitialSaveState();
  }
}

export function persistSaveState(state: SaveState) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function clearSaveState(): SaveState {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
  return createInitialSaveState();
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return {
        masterVolume: 0.75,
        engineVolume: 0.55,
        sfxVolume: 0.8,
        muted: false,
        autoWeather: true,
        manualWeather: 'CERAH',
        particleDensity: 'HIGH',
        showTouchControls: true,
      };
    }
    return {
      masterVolume: 0.75,
      engineVolume: 0.55,
      sfxVolume: 0.8,
      muted: false,
      autoWeather: true,
      manualWeather: 'CERAH',
      particleDensity: 'HIGH',
      showTouchControls: true,
      ...JSON.parse(raw),
    };
  } catch {
    return {
      masterVolume: 0.75,
      engineVolume: 0.55,
      sfxVolume: 0.8,
      muted: false,
      autoWeather: true,
      manualWeather: 'CERAH',
      particleDensity: 'HIGH',
      showTouchControls: true,
    };
  }
}

export function persistSettings(settings: GameSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
