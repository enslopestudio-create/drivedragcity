export type WeatherType = 'CERAH' | 'MENDUNG' | 'HUJAN' | 'SENJA' | 'MALAM';

export type BikeCategory = 'MATIC' | 'BEBEK' | 'SPORT' | 'OFFROAD' | 'HYPER';

export type ExhaustType = 'matic' | '2tak' | '4tak' | 'trail' | 'hyper';

export type UpgradeSlot =
  | 'engine'
  | 'exhaust'
  | 'ecu'
  | 'tires'
  | 'nitro'
  | 'brakes'
  | 'suspension'
  | 'gearbox';

export type PlateStyle = 'black' | 'white' | 'yellow' | 'red' | 'gold';

export type FacilityType = 'GARAGE' | 'WARUNG' | 'RACE' | 'CLINIC' | 'HELMET_SHOP' | 'HOME' | 'POLICE';

export interface BikeStickerConfig {
  dataUrl: string;
  label: string;
  placement: 'body' | 'tank' | 'full';
}

export interface HelmetSpec {
  id: string;
  name: string;
  brand: string;
  style: 'halfface' | 'fullface' | 'cross' | 'motogp';
  price: number;
  color: string;
  accentColor: string;
  visorColor: string;
  staminaRegenBonus: number;
  damageReduction: number;
  description: string;
}

export interface BikeSpec {
  id: string;
  name: string;
  brand: string;
  category: BikeCategory;
  exhaustType: ExhaustType;
  baseTopSpeed: number; // km/h display & physics scaled
  baseAccel: number; // 1..100
  baseHandling: number; // 1..100
  offroadGrip: number; // 0.35..1.0
  baseTimeSpeed: number; // 400m drag time in seconds (lower = faster)
  color: string;
  accentColor: string;
  unlockSource: string;
  description: string;
}

export interface UpgradePart {
  id: string;
  slot: UpgradeSlot;
  tier: number;
  name: string;
  price: number;
  topSpeedBonus: number;
  accelBonus: number;
  handlingBonus: number;
  offroadBonus: number;
  timeSpeedReduction: number;
  description: string;
}

export type BikeUpgradesMap = Record<string, Partial<Record<UpgradeSlot, string>>>;

export type QuestStepType =
  | 'TALK_NPC'
  | 'GO_TO'
  | 'DEFEAT_ENEMIES'
  | 'WIN_RACE'
  | 'OFFROAD_CHECKPOINT';

export interface QuestStep {
  id: string;
  type: QuestStepType;
  clueText: string;
  targetNpcId?: string;
  targetPos?: { x: number; y: number };
  targetLabel?: string;
  enemyWave?: {
    count: number;
    label: string;
    hp: number;
    attackPower: number;
    color: string;
    spawnCenter: { x: number; y: number };
  };
  raceId?: string;
  checkpoints?: { x: number; y: number; label: string }[];
  dialogueLine?: string;
}

export interface QuestDef {
  id: string;
  kind: 'MAIN' | 'SIDE';
  order: number;
  title: string;
  giverNpcId: string;
  summary: string;
  rewardMoney: number;
  rewardPoints: number;
  rewardBikeId: string;
  steps: QuestStep[];
}

export type ZoneType =
  | 'SCHOOL'
  | 'PLAZA'
  | 'MARKET'
  | 'GARAGE'
  | 'OFFROAD'
  | 'DRAGSTRIP'
  | 'HOUSING'
  | 'WARUNG'
  | 'WAREHOUSE'
  | 'CLINIC'
  | 'LAKE'
  | 'COAST'
  | 'CIRCUIT'
  | 'PALM'
  | 'HOME'
  | 'HELMET_SHOP';

export interface WorldZone {
  id: string;
  name: string;
  type: ZoneType;
  x: number;
  y: number;
  w: number;
  h: number;
  groundColor: string;
}

export interface Building {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  height: number;
  roofColor: string;
  wallColor: string;
  label: string;
  sublabel?: string;
  zoneId: string;
}

export interface RoadRect {
  x: number;
  y: number;
  w: number;
  h: number;
  surface: 'asphalt' | 'dirt' | 'drag';
}

export interface MudPatch {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

export interface NpcDef {
  id: string;
  name: string;
  role: string;
  zoneName: string;
  homeX: number;
  homeY: number;
  shirtColor: string;
  hairColor: string;
  isRoamer: boolean;
  roamRadius?: number;
  actionType?: FacilityType;
  dialogues: string[];
}

export interface NpcRuntime extends NpcDef {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  walkPhase: number;
  waitTimer: number;
  targetX: number;
  targetY: number;
}

export interface EnemyRuntime {
  id: string;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  attackPower: number;
  state: 'IDLE' | 'CHASE' | 'WINDUP' | 'ATTACK' | 'STUNNED' | 'DEAD';
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  angle: number;
  color: string;
  questTag: string;
}

export interface RaceDef {
  id: string;
  name: string;
  category: 'DRAG' | 'CIRCUIT' | 'OFFROAD';
  description: string;
  entryFee: number;
  rewardMoney: number;
  rewardPoints: number;
  rivalName: string;
  rivalBikeName: string;
  rivalSpeed: number; // world px/s equivalent
  rivalTimeSpeed: number; // target 400m time
  startPos: { x: number; y: number };
  startAngle: number;
  checkpoints: { x: number; y: number }[];
  recommendedCategory?: BikeCategory;
}

export type GraphicsQuality = 'BALANCED' | 'HD' | 'ULTRA';

export interface GameSettings {
  masterVolume: number;
  engineVolume: number;
  sfxVolume: number;
  muted: boolean;
  autoWeather: boolean;
  manualWeather: WeatherType;
  particleDensity: 'LOW' | 'HIGH';
  graphicsQuality: GraphicsQuality;
  showTouchControls: boolean;
}

export interface SaveState {
  money: number;
  racePoints: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  ownedBikeIds: string[];
  impoundedBikeIds: string[];
  activeBikeId: string;
  ownedHelmetIds: string[];
  activeHelmetId: string;
  plateText: string;
  plateStyle: PlateStyle;
  bikeStickers: Record<string, BikeStickerConfig>;
  bikeUpgrades: BikeUpgradesMap;
  completedMainQuests: string[];
  completedSideQuests: string[];
  activeMainQuestId: string | null;
  activeMainStepIndex: number;
  activeSideQuestId: string | null;
  activeSideStepIndex: number;
  bestTimes: Record<string, number>;
  totalRacesWon: number;
  enemiesDefeated: number;
  claimedAchievements: string[];
  redeemedCodes: string[];
  gameCompleted: boolean;
}

export interface HudSnapshot {
  money: number;
  racePoints: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  policeAlert: number;
  speedKmh: number;
  nitro: number;
  isRiding: boolean;
  onOffroad: boolean;
  onMud: boolean;
  weather: WeatherType;
  zoneName: string;
  activeBike: BikeSpec;
  activeHelmet: HelmetSpec;
  computedStats: {
    topSpeed: number;
    accel: number;
    handling: number;
    offroadGrip: number;
    timeSpeed: number;
  };
  nearbyNpc: NpcRuntime | null;
  nearbyPrompt: string | null;
  nearbyFacility: FacilityType | null;
  activeClueTitle: string;
  activeClueText: string;
  activeClueDistance: number;
  activeRaceHud: {
    active: boolean;
    raceName: string;
    countdown: number;
    elapsed: number;
    checkpointIndex: number;
    totalCheckpoints: number;
    playerPlace: 1 | 2;
    finished: boolean;
    won: boolean;
    finishTime: number;
  } | null;
  playerPos: { x: number; y: number };
  clueTargetPos: { x: number; y: number } | null;
  notification: string | null;
}
