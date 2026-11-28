import { GameSettings, SaveState } from '../types';

const SAVE_KEY = 'drag_drive_city_save_v1';
const SETTINGS_KEY = 'drag_drive_city_settings_v1';

function detectTouchDeviceDefault(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia?.('(pointer: coarse)').matches === true
  );
}

export function createInitialSaveState(): SaveState {
  return {
    money: 250000,
    racePoints: 0,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    ownedBikeIds: ['mio_m3'],
    impoundedBikeIds: [],
    activeBikeId: 'mio_m3',
    ownedHelmetIds: ['helmet_std'],
    activeHelmetId: 'helmet_std',
    plateText: 'B 4646 DDC',
    plateStyle: 'black',
    bikeStickers: {},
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
      stamina: parsed.stamina ?? base.stamina,
      maxStamina: parsed.maxStamina ?? base.maxStamina,
      ownedBikeIds: parsed.ownedBikeIds?.length ? parsed.ownedBikeIds : base.ownedBikeIds,
      impoundedBikeIds: parsed.impoundedBikeIds ?? [],
      ownedHelmetIds: parsed.ownedHelmetIds?.length ? parsed.ownedHelmetIds : base.ownedHelmetIds,
      activeHelmetId: parsed.activeHelmetId ?? base.activeHelmetId,
      plateText: parsed.plateText ?? base.plateText,
      plateStyle: parsed.plateStyle ?? base.plateStyle,
      bikeStickers: parsed.bikeStickers ?? {},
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
  const defaultTouch = detectTouchDeviceDefault();
  const defaultQuality = defaultTouch ? 'HD' : 'ULTRA';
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
        graphicsQuality: defaultQuality,
        showTouchControls: defaultTouch,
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
      graphicsQuality: defaultQuality,
      showTouchControls: defaultTouch,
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
      graphicsQuality: defaultQuality,
      showTouchControls: defaultTouch,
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
