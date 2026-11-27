import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from '../audio/soundEngine';
import { computeBikeStats, formatRupiah, getBikeById, getPartById } from '../data/bikes';
import { findRedeemCode } from '../data/redeemCodes';
import { getQuestById, MAIN_QUESTS, SIDE_QUESTS } from '../data/quests';
import {
  BUILDINGS,
  MUD_PATCHES,
  NPCS,
  RACES,
  ROADS,
  STREET_LAMPS,
  TREES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  ZONES,
} from '../data/world';
import {
  EnemyRuntime,
  GameSettings,
  HudSnapshot,
  NpcRuntime,
  QuestDef,
  QuestStep,
  RaceDef,
  SaveState,
  WeatherType,
} from '../types';
import { persistSaveState } from '../engine/storage';
import {
  BikeRig3D,
  CharacterRig3D,
  createBuilding3D,
  createCharacter3D,
  createMotorcycle3D,
  createTree3D,
} from './models3d';
import {
  createContactShadowTexture,
  createGrassTexture,
  createRoadTexture,
} from './textures';

export interface EngineCallbacks3D {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onOpenNpcDialogue: (
    npc: NpcRuntime,
    questContext: { quest: QuestDef; step: QuestStep; isMain: boolean } | null
  ) => void;
  onOpenFacility: (type: 'GARAGE' | 'WARUNG' | 'RACE' | 'CLINIC') => void;
  onTriggerEnding: (save: SaveState) => void;
  onSaveChanged: (save: SaveState) => void;
}

const SCALE = 0.1; // 10 world px = 1 meter (360m x 280m playable town)
const WEATHER_ORDER: WeatherType[] = ['CERAH', 'SENJA', 'MALAM', 'MENDUNG', 'HUJAN'];

// Module-scope reusable math helpers (zero GC inside tick)
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _skyColor = new THREE.Color();
const _fogColor = new THREE.Color();
const _sunColor = new THREE.Color();

function to3DX(x2d: number): number {
  return (x2d - WORLD_WIDTH / 2) * SCALE;
}

function to3DZ(y2d: number): number {
  return (y2d - WORLD_HEIGHT / 2) * SCALE;
}

export function groundHeightAt(x2d: number, y2d: number): number {
  // Smooth rolling offroad hills in southwest rural belt (x < 780, y > 1520)
  if (x2d < 780 && y2d > 1520) {
    const hill = Math.sin(x2d * 0.008) * Math.cos(y2d * 0.007) * 0.85 + 0.55;
    return Math.max(0, hill * 0.8);
  }
  // Gentle Southeast Bukit Panorama offroad rise (x > 2950, y > 2400)
  if (x2d > 2950 && y2d > 2400) {
    const hill = Math.sin((x2d - 2950) * 0.006) * Math.cos((y2d - 2400) * 0.006) * 0.9 + 0.45;
    return Math.max(0, hill * 0.75);
  }
  return 0;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export class GameEngine3D {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;
  private callbacks: EngineCallbacks3D;

  private save: SaveState;
  private settings: GameSettings;

  private rafId = 0;
  private timerId = 0;
  private destroyed = false;
  private lastTime = 0;
  private paused = false;
  private lobbyMode = true;
  private lobbyOrbitAngle = 0.5;
  private hudTimer = 0;
  private cameraMode: 0 | 1 | 2 = 0; // 0: Chase, 1: Wide, 2: High

  // Lights
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private bikeSpotLight!: THREE.SpotLight;
  private lampBulbs: THREE.Mesh[] = [];

  // Input state
  private heldKeys = new Set<string>();
  private justPressed = new Set<string>();
  private moveAnalog = { x: 0, y: 0 };
  private cameraAnalog = { x: 0, y: 0 };
  private camYawOffset = 0;
  private camPitchOffset = 0;
  private touchActions = { gas: false, brake: false, nos: false };

  // Player state (2D simulation coordinates mapped into 3D)
  private player = {
    x: 1800,
    y: 1350,
    vx: 0,
    vy: 0,
    angle: 0,
    steerVisual: 0,
    leanVisual: 0,
    speed: 0,
    isRiding: true,
    nitro: 100,
    boosting: false,
    bikePos: { x: 1800, y: 1350, angle: 0 },
    attackTimer: 0,
    attackCooldown: 0,
    invulnTimer: 0,
    hitFlash: 0,
    walkPhase: 0,
    wheelSpin: 0,
    airHeight: 0,
    airVelY: 0,
    jumpPitch: 0,
  };

  private camShake = 0;
  private hitstopTimer = 0;

  // 3D Actor Rigs
  private contactShadowTex: THREE.Texture;
  private playerBikeRig!: BikeRig3D;
  private parkedBikeRig!: BikeRig3D;
  private playerWalkerRig!: CharacterRig3D;
  private builtBikeId = '';

  private npcs: NpcRuntime[] = [];
  private npcRigs: Map<string, CharacterRig3D> = new Map();

  private enemies: EnemyRuntime[] = [];
  private enemyRigs: Map<string, CharacterRig3D> = new Map();
  private spawnedWaveKey: string | null = null;
  private offroadProgressIndex = 0;
  private activeOffroadKey: string | null = null;

  private traffic: {
    x: number;
    y: number;
    angle: number;
    axis: 'x' | 'y';
    min: number;
    max: number;
    speed: number;
    rig: BikeRig3D;
  }[] = [];

  private rivalBikeRig: BikeRig3D | null = null;

  // Clue Beacon & Compass Arrow in 3D
  private clueBeaconGroup!: THREE.Group;
  private clueCompassGroup!: THREE.Group;
  private raceCpRing!: THREE.Mesh;

  // Weather & 3D Particles
  private weatherIndex = 0;
  private weatherTimer = 0;
  private weather: WeatherType = 'CERAH';
  private lightningFlash = 0;
  private thunderCooldown = 8;
  private rainLines!: THREE.LineSegments;
  private rainPositions!: Float32Array;
  private particles3D: Particle3D[] = [];
  private particleGeo = new THREE.SphereGeometry(0.16, 6, 6);

  // Active Race
  private raceState: {
    def: RaceDef;
    countdown: number;
    lastBeep: number;
    elapsed: number;
    checkpointIndex: number;
    rivalX: number;
    rivalY: number;
    rivalAngle: number;
    rivalCheckpointIndex: number;
    rivalFinished: boolean;
    rivalFinishTime: number;
    finished: boolean;
    won: boolean;
    finishTime: number;
    postTimer: number;
  } | null = null;

  private notificationText: string | null = null;
  private notificationTimer = 0;
  private focusedQuestKind: 'MAIN' | 'SIDE' = 'MAIN';

  constructor(
    container: HTMLElement,
    initialSave: SaveState,
    initialSettings: GameSettings,
    callbacks: EngineCallbacks3D
  ) {
    this.container = container;
    this.save = { ...initialSave };
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;
    this.weather = this.settings.autoWeather ? 'CERAH' : this.settings.manualWeather;

    // Detect software WebGL cleanly via renderer string
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.FogExp2(0x7dd3fc, 0.0052);

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 420);

    // Studio Environment Map (PMREM + RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.contactShadowTex = createContactShadowTexture();

    this.setupLighting();
    this.buildWorld3D();
    this.buildPlayerActors();
    this.initNpcsAndTraffic3D();
    this.buildMarkersAndRain3D();
    this.syncQuestEnemiesAndCheckpoints();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x4d7c0f, 0.75);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    this.sunLight.position.set(45, 72, 35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 180;
    const d = 55;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Player Headlight SpotLight
    this.bikeSpotLight = new THREE.SpotLight(0xfef08a, 0, 38, Math.PI / 5, 0.45, 1.4);
    this.scene.add(this.bikeSpotLight);
    this.scene.add(this.bikeSpotLight.target);
  }

  private buildWorld3D() {
    // Expansive Countryside Ground extending well beyond playable zone
    const grassTex = createGrassTexture(this.maxAnisotropy);
    const groundGeo = new THREE.PlaneGeometry(760, 760, 64, 64);
    groundGeo.rotateX(-Math.PI / 2);

    // Subtle elevation on offroad hills
    const posAttr = groundGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const wx = posAttr.getX(i);
      const wz = posAttr.getZ(i);
      const x2d = wx / SCALE + WORLD_WIDTH / 2;
      const y2d = wz / SCALE + WORLD_HEIGHT / 2;
      posAttr.setY(i, groundHeightAt(x2d, y2d));
    }
    groundGeo.computeVertexNormals();

    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0.02 })
    );
    ground.receiveShadow = true;
    this.scene.add(ground);

    // North Coastal Ocean & Sandy Beach
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(800, 220),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.18, metalness: 0.35 })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -0.08, to3DZ(-900));
    this.scene.add(ocean);

    const beach = new THREE.Mesh(
      new THREE.PlaneGeometry(760, 14),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.9 })
    );
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(0, 0.015, to3DZ(60));
    beach.receiveShadow = true;
    this.scene.add(beach);

    // Distant Natural Mountain Perimeter Hills (so world never ends in void)
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.95 });
    for (let i = 0; i < 28; i++) {
      const ang = (i / 28) * Math.PI * 2;
      const dist = 285 + (i % 3) * 28;
      // Leave north coast open to sea
      if (Math.sin(ang) < -0.55) continue;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(34 + (i % 4) * 10, 26 + (i % 5) * 6, 7), hillMat);
      hill.position.set(Math.cos(ang) * dist, 11, Math.sin(ang) * dist);
      this.scene.add(hill);
    }

    // Zone Ground Pads (y = 0.03)
    for (const z of ZONES) {
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(z.w * SCALE, z.h * SCALE),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(z.groundColor),
          roughness: 0.9,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(to3DX(z.x + z.w / 2), 0.03, to3DZ(z.y + z.h / 2));
      pad.receiveShadow = true;
      this.scene.add(pad);
    }

    // Roads (y = 0.06)
    const asphaltTex = createRoadTexture('asphalt', this.maxAnisotropy);
    const dragTex = createRoadTexture('drag', this.maxAnisotropy);
    const dirtTex = createRoadTexture('dirt', this.maxAnisotropy);

    for (const r of ROADS) {
      const rw = r.w * SCALE;
      const rd = r.h * SCALE;
      const baseTex = r.surface === 'dirt' ? dirtTex : r.surface === 'drag' ? dragTex : asphaltTex;
      const tex = baseTex.clone();
      tex.needsUpdate = true;
      if (rw > rd) {
        tex.repeat.set(Math.max(1, rw / 12), 1);
      } else {
        tex.repeat.set(1, Math.max(1, rd / 12));
      }

      const roadMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(rw, rd),
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: r.surface === 'dirt' ? 0.96 : 0.72,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      roadMesh.rotation.x = -Math.PI / 2;
      if (rw > rd) {
        roadMesh.rotation.z = Math.PI / 2;
        roadMesh.geometry.dispose();
        roadMesh.geometry = new THREE.PlaneGeometry(rd, rw);
      }
      roadMesh.position.set(to3DX(r.x + r.w / 2), 0.06, to3DZ(r.y + r.h / 2));
      roadMesh.receiveShadow = true;
      this.scene.add(roadMesh);
    }

    // Mud Patches in Offroad Sawah
    const mudMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.35, metalness: 0.1 });
    for (const m of MUD_PATCHES) {
      const mud = new THREE.Mesh(new THREE.CircleGeometry(m.rx * SCALE, 18), mudMat);
      mud.rotation.x = -Math.PI / 2;
      mud.scale.set(1, m.ry / m.rx, 1);
      mud.position.set(to3DX(m.x), 0.08, to3DZ(m.y));
      mud.receiveShadow = true;
      this.scene.add(mud);
    }

    // Irrigation River & Wooden Bridges
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(62, 2.8),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.2, metalness: 0.3 })
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(to3DX(470), 0.05, to3DZ(1823));
    this.scene.add(river);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    for (const bx of [515, 270]) {
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.3, 3.6), woodMat);
      bridge.position.set(to3DX(bx), 0.18, to3DZ(1823));
      bridge.castShadow = true;
      bridge.receiveShadow = true;
      this.scene.add(bridge);
    }

    // Drag Strip Start & Finish Gantry Arches
    for (const gx of [500, 3050]) {
      const arch = new THREE.Group();
      const pillarMat = new THREE.MeshStandardMaterial({ color: gx === 500 ? 0xf59e0b : 0x22c55e, roughness: 0.4, metalness: 0.5 });
      const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.5, 0.6), pillarMat);
      leftP.position.set(0, 2.75, -8.5);
      const rightP = leftP.clone();
      rightP.position.set(0, 2.75, 8.5);
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.2, 18), pillarMat);
      topBeam.position.set(0, 5.6, 0);
      arch.add(leftP, rightP, topBeam);
      arch.position.set(to3DX(gx), 0, to3DZ(320));
      this.scene.add(arch);
    }

    // Alun-Alun Central Tugu Monument
    const tugu = new THREE.Group();
    tugu.position.set(to3DX(1410), 0, to3DZ(940));
    const tuguBase = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 5.0, 0.7, 16),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 })
    );
    tuguBase.position.y = 0.35;
    const tuguSpire = new THREE.Mesh(
      new THREE.ConeGeometry(1.2, 8.5, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    tuguSpire.position.y = 4.5;
    tuguSpire.castShadow = true;
    const tuguFlame = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.9, 0),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.6, metalness: 0.7 })
    );
    tuguFlame.position.y = 9.2;
    tugu.add(tuguBase, tuguSpire, tuguFlame);
    this.scene.add(tugu);

    // SMA Harapan School Flagpole (Indonesian Flag Merah Putih)
    const poleGroup = new THREE.Group();
    poleGroup.position.set(to3DX(448), 0, to3DZ(720));
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.1, 7.5, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8 })
    );
    pole.position.y = 3.75;
    const redStripe = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.6, 0.06), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    redStripe.position.set(1.05, 7.0, 0);
    const whiteStripe = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.6, 0.06), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    whiteStripe.position.set(1.05, 6.4, 0);
    poleGroup.add(pole, redStripe, whiteStripe);
    this.scene.add(poleGroup);

    // Facility Glowing Ground Rings
    const addFacilityRing = (x2d: number, y2d: number, color: number) => {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.8, 3.4, 28),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(to3DX(x2d), 0.12, to3DZ(y2d));
      this.scene.add(ring);
    };
    addFacilityRing(2090, 1140, 0xf59e0b);
    addFacilityRing(935, 1150, 0xec4899);
    addFacilityRing(520, 440, 0xef4444);
    addFacilityRing(3730, 890, 0xef4444);
    addFacilityRing(980, 1690, 0x38bdf8);

    // Danau Asri (South Park Lake + Wooden Pier)
    const lakeMesh = new THREE.Mesh(
      new THREE.CircleGeometry(21, 32),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.14, metalness: 0.35 })
    );
    lakeMesh.rotation.x = -Math.PI / 2;
    lakeMesh.scale.set(1.55, 0.72, 1);
    lakeMesh.position.set(to3DX(2300), 0.055, to3DZ(2540));
    this.scene.add(lakeMesh);

    const lakePier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 7.5), woodMat);
    lakePier.position.set(to3DX(2300), 0.16, to3DZ(2710));
    lakePier.castShadow = true;
    lakePier.receiveShadow = true;
    this.scene.add(lakePier);

    // Mercusuar Dermaga Timur (North-East Coast Lighthouse + Pier)
    const coastPier = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 14), woodMat);
    coastPier.position.set(to3DX(4080), 0.2, to3DZ(110));
    this.scene.add(coastPier);

    const lighthouse = new THREE.Group();
    lighthouse.position.set(to3DX(4120), 0, to3DZ(190));
    const lhBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.8, 11.5, 12),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
    );
    lhBase.position.y = 5.75;
    lhBase.castShadow = true;
    const lhBand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.54, 3.2, 12),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
    );
    lhBand.position.y = 6.2;
    const lhLamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 1.5, 12),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.5 })
    );
    lhLamp.position.y = 12.1;
    const lhCap = new THREE.Mesh(
      new THREE.ConeGeometry(1.25, 1.3, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    );
    lhCap.position.y = 13.5;
    lighthouse.add(lhBase, lhBand, lhLamp, lhCap);
    this.scene.add(lighthouse);

    // 3D Buildings
    for (const b of BUILDINGS) {
      const b3d = createBuilding3D(b, SCALE, WORLD_WIDTH, WORLD_HEIGHT, this.maxAnisotropy);
      this.scene.add(b3d);
    }

    // 3D Trees
    for (const t of TREES) {
      const tree = createTree3D(t.r);
      tree.position.set(to3DX(t.x), groundHeightAt(t.x, t.y), to3DZ(t.y));
      this.scene.add(tree);
    }

    // 3D Street Lamps
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
    for (const l of STREET_LAMPS) {
      const lamp = new THREE.Group();
      lamp.position.set(to3DX(l.x), 0, to3DZ(l.y));
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 8), postMat);
      post.position.y = 2.6;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.2 })
      );
      bulb.position.y = 5.3;
      lamp.add(post, bulb);
      this.lampBulbs.push(bulb);
      this.scene.add(lamp);
    }
  }

  private buildPlayerActors() {
    const bike = getBikeById(this.save.activeBikeId);
    this.builtBikeId = bike.id;

    this.playerBikeRig = createMotorcycle3D(bike, true, this.contactShadowTex);
    this.scene.add(this.playerBikeRig.root);

    this.parkedBikeRig = createMotorcycle3D(bike, false, this.contactShadowTex);
    this.parkedBikeRig.root.visible = false;
    this.scene.add(this.parkedBikeRig.root);

    this.playerWalkerRig = createCharacter3D('#F59E0B', '#0F172A', { shadowTex: this.contactShadowTex });
    this.playerWalkerRig.root.visible = false;
    this.scene.add(this.playerWalkerRig.root);
  }

  private rebuildPlayerBikeMesh() {
    const bike = getBikeById(this.save.activeBikeId);
    if (this.builtBikeId === bike.id) return;
    this.builtBikeId = bike.id;

    this.scene.remove(this.playerBikeRig.root);
    this.scene.remove(this.parkedBikeRig.root);

    this.playerBikeRig = createMotorcycle3D(bike, true, this.contactShadowTex);
    this.scene.add(this.playerBikeRig.root);

    this.parkedBikeRig = createMotorcycle3D(bike, false, this.contactShadowTex);
    this.parkedBikeRig.root.visible = !this.player.isRiding;
    this.scene.add(this.parkedBikeRig.root);
  }

  private initNpcsAndTraffic3D() {
    this.npcs = NPCS.map((n) => {
      const runtime: NpcRuntime = {
        ...n,
        x: n.homeX,
        y: n.homeY,
        vx: 0,
        vy: 0,
        angle: Math.PI / 2,
        walkPhase: Math.random() * Math.PI * 2,
        waitTimer: Math.random() * 2,
        targetX: n.homeX,
        targetY: n.homeY,
      };
      const rig = createCharacter3D(n.shirtColor, n.hairColor, {
        isQuestTarget: !n.isRoamer,
        shadowTex: this.contactShadowTex,
      });
      rig.root.position.set(to3DX(n.homeX), groundHeightAt(n.homeX, n.homeY), to3DZ(n.homeY));
      this.scene.add(rig.root);
      this.npcRigs.set(n.id, rig);
      return runtime;
    });

    const colors = ['#38BDF8', '#F43F5E', '#A855F7', '#FACC15', '#10B981', '#E2E8F0'];
    const defs = [
      { x: 400, y: 1320, angle: 0, color: colors[0], axis: 'x' as const, min: 240, max: 3360, speed: 155 },
      { x: 2900, y: 1385, angle: Math.PI, color: colors[1], axis: 'x' as const, min: 240, max: 3360, speed: -165 },
      { x: 1400, y: 2075, angle: 0, color: colors[2], axis: 'x' as const, min: 860, max: 2800, speed: 130 },
      { x: 740, y: 500, angle: Math.PI / 2, color: colors[3], axis: 'y' as const, min: 300, max: 1360, speed: 145 },
      { x: 1800, y: 2100, angle: -Math.PI / 2, color: colors[4], axis: 'y' as const, min: 450, max: 2300, speed: -155 },
      { x: 2820, y: 700, angle: Math.PI / 2, color: colors[5], axis: 'y' as const, min: 450, max: 2250, speed: 150 },
    ];
    this.traffic = defs.map((d) => {
      const dummyBike = { ...getBikeById('mio_m3'), color: d.color, accentColor: '#0F172A' };
      const rig = createMotorcycle3D(dummyBike, true, this.contactShadowTex);
      this.scene.add(rig.root);
      return { ...d, rig };
    });
  }

  private buildMarkersAndRain3D() {
    // Glowing 3D Mission Clue Pillar
    this.clueBeaconGroup = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.4, 24, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 12;
    const baseRing = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.9, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.14;
    this.clueBeaconGroup.add(beam, baseRing);
    this.scene.add(this.clueBeaconGroup);

    // Floating 3D Directional Compass Arrow above Player
    this.clueCompassGroup = new THREE.Group();
    const arrowCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.8 })
    );
    arrowCone.rotation.z = -Math.PI / 2;
    arrowCone.position.x = 2.6;
    this.clueCompassGroup.add(arrowCone);
    this.scene.add(this.clueCompassGroup);

    // Active Race Checkpoint 3D Ring
    this.raceCpRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.5, 0.35, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.8 })
    );
    this.raceCpRing.visible = false;
    this.scene.add(this.raceCpRing);

    // 3D Rain Streak Field
    const dropCount = 450;
    this.rainPositions = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 35;
      const rz = (Math.random() - 0.5) * 90;
      this.rainPositions[i * 6] = rx;
      this.rainPositions[i * 6 + 1] = ry;
      this.rainPositions[i * 6 + 2] = rz;
      this.rainPositions[i * 6 + 3] = rx - 0.35;
      this.rainPositions[i * 6 + 4] = ry - 1.5;
      this.rainPositions[i * 6 + 5] = rz;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainLines = new THREE.LineSegments(
      rainGeo,
      new THREE.LineBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 })
    );
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) && !this.paused && !this.lobbyMode) {
      e.preventDefault();
    }
    if (!this.heldKeys.has(code)) {
      this.justPressed.add(code);
    }
    this.heldKeys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private handleBlur = () => {
    this.heldKeys.clear();
    this.justPressed.clear();
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
  }

  public destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.timerId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    soundEngine.updateEngine(false, 0, 'matic', false, false);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  public start() {
    this.lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.destroyed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timerId = window.setTimeout(cb, 80);
        }
      };
      this.timerId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      if (this.lobbyMode) {
        this.updateLobbyOrbit(dt);
      } else if (!this.paused) {
        this.update(dt);
      } else {
        soundEngine.updateEngine(false, 0, 'matic', false, false);
      }

      this.renderer.render(this.scene, this.camera);
      this.justPressed.clear();

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.rafId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      afterDraw(tick);
    } else {
      this.rafId = requestAnimationFrame(tick);
    }
  }

  private updateLobbyOrbit(dt: number) {
    this.lobbyOrbitAngle += dt * 0.28;
    const px = to3DX(this.player.x);
    const pz = to3DZ(this.player.y);
    const py = groundHeightAt(this.player.x, this.player.y);

    this.playerBikeRig.root.position.set(px, py, pz);
    this.playerBikeRig.root.rotation.y = -this.player.angle;
    this.playerBikeRig.root.visible = true;

    this.updateTraffic(dt);
    this.updateNpcs(dt);
    this.syncVisuals3D(dt);

    const radius = 5.4;
    this.camera.position.set(
      px + Math.cos(this.lobbyOrbitAngle) * radius,
      py + 2.35,
      pz + Math.sin(this.lobbyOrbitAngle) * radius
    );
    this.camera.lookAt(px, py + 0.9, pz);
  }

  public setLobbyMode(active: boolean) {
    this.lobbyMode = active;
    if (active) {
      soundEngine.updateEngine(false, 0, 'matic', false, false);
    } else {
      this.emitHud();
    }
  }

  public setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      this.heldKeys.clear();
      this.justPressed.clear();
      this.moveAnalog = { x: 0, y: 0 };
      this.cameraAnalog = { x: 0, y: 0 };
      this.touchActions = { gas: false, brake: false, nos: false };
    }
  }

  public setMoveAnalog(x: number, y: number) {
    this.moveAnalog.x = THREE.MathUtils.clamp(x, -1, 1);
    this.moveAnalog.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setCameraAnalog(x: number, y: number) {
    this.cameraAnalog.x = THREE.MathUtils.clamp(x, -1, 1);
    this.cameraAnalog.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setTouchAction(action: 'gas' | 'brake' | 'nos', active: boolean) {
    this.touchActions[action] = active;
  }

  public triggerJump() {
    if (this.paused || this.lobbyMode) return;
    if (this.player.airHeight > 0.05) return;
    soundEngine.init();
    this.player.airVelY = this.player.isRiding ? 10.4 : 8.2;
    this.player.airHeight = 0.06;
    if (this.player.isRiding) {
      this.player.jumpPitch = 0.24;
      this.spawnBurst3D(this.player.x, this.player.y, 0xd4d4d8, 4);
    }
    soundEngine.playUiClick();
  }

  public triggerHorn() {
    if (this.paused || this.lobbyMode || !this.player.isRiding) return;
    soundEngine.init();
    soundEngine.playHorn();
  }

  public claimAchievement(id: string, rewardMoney: number, rewardPoints: number) {
    if (this.save.claimedAchievements.includes(id)) return;
    this.save.claimedAchievements = [...this.save.claimedAchievements, id];
    this.save.money += rewardMoney;
    this.save.racePoints += rewardPoints;
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(
      `Achievement Diklaim! +${formatRupiah(rewardMoney)} · +${rewardPoints} Poin`,
      4.5
    );
    this.emitHud();
  }

  public redeemCode(rawInput: string): { ok: boolean; message: string; rewardMoney?: number } {
    const found = findRedeemCode(rawInput);
    if (!found) {
      soundEngine.playUiClick();
      return {
        ok: false,
        message: 'Kode redeem tidak ditemukan. Periksa kembali penulisan kode!',
      };
    }
    if (this.save.redeemedCodes.includes(found.code)) {
      soundEngine.playUiClick();
      return {
        ok: false,
        message: `Kode "${found.code}" sudah pernah diklaim di save ini.`,
      };
    }
    this.save.redeemedCodes = [...this.save.redeemedCodes, found.code];
    this.save.money += found.rewardMoney;
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    const msg = `Berhasil klaim "${found.code}"! Duit +${formatRupiah(found.rewardMoney)}`;
    this.showNotification(msg, 5.0);
    this.emitHud();
    return {
      ok: true,
      message: msg,
      rewardMoney: found.rewardMoney,
    };
  }

  public cycleCamera() {
    this.cameraMode = ((this.cameraMode + 1) % 3) as 0 | 1 | 2;
    this.camYawOffset = 0;
    this.camPitchOffset = 0;
    const labels = ['Kamera Dekat (Chase)', 'Kamera Lebar (Open World)', 'Kamera Atas (Taktis)'];
    this.showNotification(labels[this.cameraMode], 2.0);
  }

  public updateSettings(next: GameSettings) {
    this.settings = { ...next };
    soundEngine.applySettings(next);
    if (!next.autoWeather) {
      this.weather = next.manualWeather;
    }
  }

  public updateSaveState(next: SaveState) {
    this.save = { ...next };
    persistSaveState(this.save);
    this.rebuildPlayerBikeMesh();
    this.syncQuestEnemiesAndCheckpoints();
    this.emitHud();
  }

  public setFocusedQuestKind(kind: 'MAIN' | 'SIDE') {
    this.focusedQuestKind = kind;
    this.syncQuestEnemiesAndCheckpoints();
    this.emitHud();
  }

  public showNotification(text: string, duration = 4.0) {
    this.notificationText = text;
    this.notificationTimer = duration;
  }

  public triggerInteract() {
    if (this.paused || this.lobbyMode) return;
    const nearbyNpc = this.getNearbyNpc();
    if (nearbyNpc) {
      soundEngine.playUiClick();
      const questCtx = this.getNpcQuestContext(nearbyNpc.id);
      this.callbacks.onOpenNpcDialogue(nearbyNpc, questCtx);
      return;
    }
    const facility = this.getNearbyFacility();
    if (facility) {
      soundEngine.playUiClick();
      this.callbacks.onOpenFacility(facility);
    }
  }

  public triggerToggleRide() {
    if (this.paused || this.lobbyMode || this.raceState) return;
    soundEngine.init();
    if (this.player.isRiding) {
      this.player.isRiding = false;
      this.player.bikePos = { x: this.player.x, y: this.player.y, angle: this.player.angle };
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.speed = 0;
      this.player.x += Math.cos(this.player.angle + Math.PI / 2) * 24;
      this.player.y += Math.sin(this.player.angle + Math.PI / 2) * 24;
      soundEngine.playUiClick();
    } else {
      const dist = Math.hypot(this.player.x - this.player.bikePos.x, this.player.y - this.player.bikePos.y);
      if (dist < 115) {
        this.player.isRiding = true;
        this.player.x = this.player.bikePos.x;
        this.player.y = this.player.bikePos.y;
        this.player.angle = this.player.bikePos.angle;
        soundEngine.playUiClick();
      } else {
        this.player.isRiding = true;
        this.player.bikePos = { x: this.player.x, y: this.player.y, angle: this.player.angle };
        this.showNotification('Motor dipanggil ke posisimu!');
      }
    }
  }

  public triggerAttack() {
    if (this.paused || this.lobbyMode || this.player.isRiding || this.player.attackCooldown > 0) return;
    this.player.attackTimer = 0.24;
    this.player.attackCooldown = 0.34;
    let hitAny = false;

    for (const enemy of this.enemies) {
      if (enemy.state === 'DEAD') continue;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      if (Math.hypot(dx, dy) < 72) {
        hitAny = true;
        const dmg = 28 + Math.floor(Math.random() * 10);
        enemy.hp -= dmg;
        enemy.hitFlash = 0.18;
        enemy.state = 'STUNNED';
        enemy.stateTimer = 0.28;
        const pushAngle = Math.atan2(dy, dx);
        enemy.vx = Math.cos(pushAngle) * 240;
        enemy.vy = Math.sin(pushAngle) * 240;
        this.spawnBurst3D(enemy.x, enemy.y, 0xf59e0b, 8);

        if (enemy.hp <= 0) {
          enemy.hp = 0;
          enemy.state = 'DEAD';
          this.save.enemiesDefeated += 1;
          this.save.money += 45000;
          this.spawnBurst3D(enemy.x, enemy.y, 0xef4444, 14);
        }
      }
    }

    if (hitAny) {
      this.hitstopTimer = 0.045;
      this.camShake = 0.38;
      soundEngine.playPunch(true);
      this.checkEnemyWaveCleared();
    } else {
      soundEngine.playPunch(false);
    }
  }

  public getActiveQuestAndStep(kind: 'MAIN' | 'SIDE'): { quest: QuestDef; step: QuestStep } | null {
    const qId = kind === 'MAIN' ? this.save.activeMainQuestId : this.save.activeSideQuestId;
    const stepIdx = kind === 'MAIN' ? this.save.activeMainStepIndex : this.save.activeSideStepIndex;
    const quest = getQuestById(qId);
    if (!quest) return null;
    const step = quest.steps[stepIdx];
    if (!step) return null;
    return { quest, step };
  }

  private getNpcQuestContext(npcId: string): { quest: QuestDef; step: QuestStep; isMain: boolean } | null {
    const mainCtx = this.getActiveQuestAndStep('MAIN');
    if (mainCtx && mainCtx.step.type === 'TALK_NPC' && mainCtx.step.targetNpcId === npcId) {
      return { ...mainCtx, isMain: true };
    }
    const sideCtx = this.getActiveQuestAndStep('SIDE');
    if (sideCtx && sideCtx.step.type === 'TALK_NPC' && sideCtx.step.targetNpcId === npcId) {
      return { ...sideCtx, isMain: false };
    }
    return null;
  }

  public advanceQuestStep(kind: 'MAIN' | 'SIDE') {
    const ctx = this.getActiveQuestAndStep(kind);
    if (!ctx) return;
    const { quest } = ctx;
    const nextIdx = (kind === 'MAIN' ? this.save.activeMainStepIndex : this.save.activeSideStepIndex) + 1;

    if (nextIdx < quest.steps.length) {
      if (kind === 'MAIN') this.save.activeMainStepIndex = nextIdx;
      else this.save.activeSideStepIndex = nextIdx;
      soundEngine.playUiClick();
      this.showNotification(`Petunjuk Baru: ${quest.steps[nextIdx].clueText}`, 5.5);
    } else {
      this.completeQuest(quest);
    }

    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.syncQuestEnemiesAndCheckpoints();
    this.emitHud();
  }

  private completeQuest(quest: QuestDef) {
    this.save.money += quest.rewardMoney;
    this.save.racePoints += quest.rewardPoints;
    const bike = getBikeById(quest.rewardBikeId);
    if (!this.save.ownedBikeIds.includes(quest.rewardBikeId)) {
      this.save.ownedBikeIds = [...this.save.ownedBikeIds, quest.rewardBikeId];
      this.save.activeBikeId = quest.rewardBikeId;
      this.rebuildPlayerBikeMesh();
    }

    if (quest.kind === 'MAIN') {
      if (!this.save.completedMainQuests.includes(quest.id)) {
        this.save.completedMainQuests = [...this.save.completedMainQuests, quest.id];
      }
      const nextMain = MAIN_QUESTS.find((q) => q.order === quest.order + 1);
      if (nextMain) {
        this.save.activeMainQuestId = nextMain.id;
        this.save.activeMainStepIndex = 0;
        soundEngine.playQuestComplete();
        this.showNotification(
          `Misi Utama Selesai! Hadiah: ${bike.brand} ${bike.name} + ${formatRupiah(quest.rewardMoney)}!`,
          6.5
        );
      } else {
        this.save.activeMainQuestId = null;
        this.save.activeMainStepIndex = 0;
        this.save.gameCompleted = true;
        soundEngine.playGrandEndingFanfare();
        persistSaveState(this.save);
        this.callbacks.onSaveChanged({ ...this.save });
        this.callbacks.onTriggerEnding({ ...this.save });
        return;
      }
    } else {
      if (!this.save.completedSideQuests.includes(quest.id)) {
        this.save.completedSideQuests = [...this.save.completedSideQuests, quest.id];
      }
      const nextSide = SIDE_QUESTS.find((q) => q.order === quest.order + 1);
      if (nextSide) {
        this.save.activeSideQuestId = nextSide.id;
        this.save.activeSideStepIndex = 0;
      } else {
        this.save.activeSideQuestId = null;
        this.save.activeSideStepIndex = 0;
      }
      soundEngine.playQuestComplete();
      this.showNotification(`Side Quest Selesai! Motor Baru Terbuka: ${bike.brand} ${bike.name}!`, 6.5);
    }
  }

  private syncQuestEnemiesAndCheckpoints() {
    const targets: { key: string; step: QuestStep }[] = [];
    const mainCtx = this.getActiveQuestAndStep('MAIN');
    if (mainCtx) targets.push({ key: `${mainCtx.quest.id}_${mainCtx.step.id}`, step: mainCtx.step });
    const sideCtx = this.getActiveQuestAndStep('SIDE');
    if (sideCtx) targets.push({ key: `${sideCtx.quest.id}_${sideCtx.step.id}`, step: sideCtx.step });

    const enemyTarget = targets.find((t) => t.step.type === 'DEFEAT_ENEMIES');
    if (enemyTarget && enemyTarget.step.enemyWave) {
      if (this.spawnedWaveKey !== enemyTarget.key) {
        this.clearEnemyRigs();
        this.spawnedWaveKey = enemyTarget.key;
        const w = enemyTarget.step.enemyWave;
        this.enemies = Array.from({ length: w.count }, (_, idx) => {
          const angle = (idx / w.count) * Math.PI * 2;
          const dist = 45 + (idx % 2) * 35;
          const enemy: EnemyRuntime = {
            id: `${enemyTarget.key}_${idx}`,
            name: `${w.label} #${idx + 1}`,
            x: w.spawnCenter.x + Math.cos(angle) * dist,
            y: w.spawnCenter.y + Math.sin(angle) * dist,
            vx: 0,
            vy: 0,
            hp: w.hp,
            maxHp: w.hp,
            attackPower: w.attackPower,
            state: 'IDLE',
            stateTimer: 0,
            attackCooldown: 0.6 + Math.random() * 0.6,
            hitFlash: 0,
            angle: 0,
            color: w.color,
            questTag: enemyTarget.key,
          };
          const rig = createCharacter3D(w.color, '#09090B', {
            isEnemy: true,
            shadowTex: this.contactShadowTex,
          });
          this.scene.add(rig.root);
          this.enemyRigs.set(enemy.id, rig);
          return enemy;
        });
      }
    } else {
      this.clearEnemyRigs();
      this.enemies = [];
      this.spawnedWaveKey = null;
    }

    const cpTarget = targets.find((t) => t.step.type === 'OFFROAD_CHECKPOINT');
    if (cpTarget) {
      if (this.activeOffroadKey !== cpTarget.key) {
        this.activeOffroadKey = cpTarget.key;
        this.offroadProgressIndex = 0;
      }
    } else {
      this.activeOffroadKey = null;
      this.offroadProgressIndex = 0;
    }
  }

  private clearEnemyRigs() {
    for (const rig of this.enemyRigs.values()) {
      this.scene.remove(rig.root);
    }
    this.enemyRigs.clear();
  }

  private checkEnemyWaveCleared() {
    if (!this.spawnedWaveKey) return;
    const alive = this.enemies.some((e) => e.state !== 'DEAD');
    if (!alive) {
      const mainCtx = this.getActiveQuestAndStep('MAIN');
      if (mainCtx && `${mainCtx.quest.id}_${mainCtx.step.id}` === this.spawnedWaveKey) {
        this.spawnedWaveKey = null;
        this.advanceQuestStep('MAIN');
        return;
      }
      const sideCtx = this.getActiveQuestAndStep('SIDE');
      if (sideCtx && `${sideCtx.quest.id}_${sideCtx.step.id}` === this.spawnedWaveKey) {
        this.spawnedWaveKey = null;
        this.advanceQuestStep('SIDE');
      }
    }
  }

  public startRace(raceId: string) {
    const def = RACES.find((r) => r.id === raceId);
    if (!def) return;
    if (this.save.money < def.entryFee) {
      this.showNotification(`Duit kurang! Butuh ${formatRupiah(def.entryFee)}.`);
      return;
    }
    if (def.entryFee > 0) {
      this.save.money -= def.entryFee;
      persistSaveState(this.save);
      this.callbacks.onSaveChanged({ ...this.save });
    }

    this.player.isRiding = true;
    this.player.x = def.startPos.x;
    this.player.y = def.startPos.y;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.speed = 0;
    this.player.angle = def.startAngle;
    this.player.nitro = 100;

    if (this.rivalBikeRig) {
      this.scene.remove(this.rivalBikeRig.root);
    }
    const rivalBikeSpec = { ...getBikeById('cbr_250rr'), color: '#EF4444', accentColor: '#FDE047' };
    this.rivalBikeRig = createMotorcycle3D(rivalBikeSpec, true, this.contactShadowTex);
    this.scene.add(this.rivalBikeRig.root);

    const laneOffsetAngle = def.startAngle + Math.PI / 2;
    this.raceState = {
      def,
      countdown: 3.3,
      lastBeep: 4,
      elapsed: 0,
      checkpointIndex: 0,
      rivalX: def.startPos.x + Math.cos(laneOffsetAngle) * 42,
      rivalY: def.startPos.y + Math.sin(laneOffsetAngle) * 42,
      rivalAngle: def.startAngle,
      rivalCheckpointIndex: 0,
      rivalFinished: false,
      rivalFinishTime: 0,
      finished: false,
      won: false,
      finishTime: 0,
      postTimer: 0,
    };
    soundEngine.init();
    this.showNotification(`Balapan Dimulai: ${def.name}!`, 3.5);
  }

  public healAtWarungOrClinic(cost: number, amount: number, itemLabel: string) {
    if (this.save.money < cost) {
      this.showNotification('Duit tidak cukup!');
      return false;
    }
    this.save.money -= cost;
    this.save.hp = Math.min(this.save.maxHp, this.save.hp + amount);
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(`${itemLabel} dinikmati! Darah +${amount}`);
    this.emitHud();
    return true;
  }

  public selectBike(bikeId: string) {
    if (!this.save.ownedBikeIds.includes(bikeId)) return;
    this.save.activeBikeId = bikeId;
    this.rebuildPlayerBikeMesh();
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    const b = getBikeById(bikeId);
    this.showNotification(`Menggunakan motor: ${b.brand} ${b.name}`);
    this.emitHud();
  }

  public buyAndInstallPart(partId: string): boolean {
    const part = getPartById(partId);
    if (!part) return false;
    const currentBikeId = this.save.activeBikeId;
    const existing = this.save.bikeUpgrades[currentBikeId]?.[part.slot];
    if (existing === part.id) return false;
    if (this.save.money < part.price) {
      this.showNotification('Duit tidak cukup untuk sparepart ini!');
      return false;
    }
    this.save.money -= part.price;
    this.save.bikeUpgrades = {
      ...this.save.bikeUpgrades,
      [currentBikeId]: {
        ...(this.save.bikeUpgrades[currentBikeId] ?? {}),
        [part.slot]: part.id,
      },
    };
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(`Sparepart terpasang: ${part.name}!`);
    this.emitHud();
    return true;
  }

  private update(dt: number) {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    if (this.notificationTimer > 0) {
      this.notificationTimer -= dt;
      if (this.notificationTimer <= 0) this.notificationText = null;
    }

    this.updateWeather(dt);
    this.updatePlayer(dt);
    this.updateNpcs(dt);
    this.updateTraffic(dt);
    this.updateEnemies(dt);
    this.updateRace(dt);
    this.updateOffroadCheckpoints();
    this.updateParticles3D(dt);

    if (this.justPressed.has('KeyE')) this.triggerInteract();
    if (this.justPressed.has('KeyF')) this.triggerToggleRide();
    if (this.justPressed.has('KeyC')) this.cycleCamera();
    if (this.justPressed.has('KeyJ')) this.triggerJump();
    if (this.justPressed.has('KeyH') && this.player.isRiding) soundEngine.playHorn();
    if (this.justPressed.has('Space') && !this.player.isRiding) this.triggerAttack();

    this.syncVisuals3D(dt);
    this.updateChaseCamera(dt);

    this.hudTimer += dt;
    if (this.hudTimer >= 0.08) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updateWeather(dt: number) {
    if (this.settings.autoWeather) {
      this.weatherTimer += dt;
      if (this.weatherTimer >= 35) {
        this.weatherTimer = 0;
        this.weatherIndex = (this.weatherIndex + 1) % WEATHER_ORDER.length;
        this.weather = WEATHER_ORDER[this.weatherIndex];
        this.showNotification(`Cuaca berubah: ${this.weather}`, 3.0);
      }
    } else {
      this.weather = this.settings.manualWeather;
    }

    if (this.weather === 'HUJAN') {
      this.rainLines.visible = true;
      const px = to3DX(this.player.x);
      const pz = to3DZ(this.player.y);
      this.rainLines.position.set(px, 0, pz);

      for (let i = 0; i < this.rainPositions.length; i += 6) {
        this.rainPositions[i + 1] -= 32 * dt;
        this.rainPositions[i + 4] -= 32 * dt;
        if (this.rainPositions[i + 1] < 0) {
          const ry = 28 + Math.random() * 8;
          this.rainPositions[i + 1] = ry;
          this.rainPositions[i + 4] = ry - 1.5;
        }
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;

      this.thunderCooldown -= dt;
      if (this.thunderCooldown <= 0) {
        this.thunderCooldown = 11 + Math.random() * 14;
        this.lightningFlash = 1.0;
        soundEngine.playThunder();
      }
    } else {
      this.rainLines.visible = false;
    }

    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
    }

    // Atmosphere & Lighting colors smoothly damped
    let targetSky = 0x7dd3fc;
    let targetFog = 0x93c5fd;
    let fogDensity = 0.0042;
    let sunIntensity = 1.8;
    let sunHex = 0xfffbeb;
    let hemiIntensity = 0.78;
    let headlightOn = false;

    if (this.weather === 'SENJA') {
      targetSky = 0xfb923c;
      targetFog = 0xfdba74;
      fogDensity = 0.0058;
      sunIntensity = 1.45;
      sunHex = 0xf97316;
      hemiIntensity = 0.65;
      headlightOn = true;
    } else if (this.weather === 'MALAM') {
      targetSky = 0x0b1120;
      targetFog = 0x0f172a;
      fogDensity = 0.0075;
      sunIntensity = 0.45;
      sunHex = 0x93c5fd;
      hemiIntensity = 0.34;
      headlightOn = true;
    } else if (this.weather === 'MENDUNG') {
      targetSky = 0x94a3b8;
      targetFog = 0x94a3b8;
      fogDensity = 0.0062;
      sunIntensity = 0.95;
      sunHex = 0xe2e8f0;
      hemiIntensity = 0.68;
    } else if (this.weather === 'HUJAN') {
      targetSky = 0x334155;
      targetFog = 0x475569;
      fogDensity = 0.0082;
      sunIntensity = 0.72 + this.lightningFlash * 2.2;
      sunHex = this.lightningFlash > 0.2 ? 0xffffff : 0xcbd5e1;
      hemiIntensity = 0.52;
      headlightOn = true;
    }

    _skyColor.setHex(targetSky);
    _fogColor.setHex(targetFog);
    _sunColor.setHex(sunHex);
    (this.scene.background as THREE.Color).lerp(_skyColor, Math.min(1, dt * 2.5));
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.lerp(_fogColor, Math.min(1, dt * 2.5));
    fog.density = THREE.MathUtils.damp(fog.density, fogDensity, 3, dt);

    this.sunLight.color.lerp(_sunColor, Math.min(1, dt * 4));
    this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, sunIntensity, 4, dt);
    this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, hemiIntensity, 3, dt);

    this.bikeSpotLight.intensity = headlightOn && this.player.isRiding ? 4.5 : 0;
    for (const bulb of this.lampBulbs) {
      const mat = bulb.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = headlightOn ? 2.2 : 0.15;
    }
  }

  private getSurfaceAt(x: number, y: number): 'asphalt' | 'dirt' | 'mud' | 'grass' {
    for (const m of MUD_PATCHES) {
      const dx = (x - m.x) / m.rx;
      const dy = (y - m.y) / m.ry;
      if (dx * dx + dy * dy <= 1) return 'mud';
    }
    for (const r of ROADS) {
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        return r.surface === 'dirt' ? 'dirt' : 'asphalt';
      }
    }
    return 'grass';
  }

  private updatePlayer(dt: number) {
    if (this.player.attackTimer > 0) this.player.attackTimer -= dt;
    if (this.player.attackCooldown > 0) this.player.attackCooldown -= dt;
    if (this.player.invulnTimer > 0) this.player.invulnTimer -= dt;
    if (this.player.hitFlash > 0) this.player.hitFlash -= dt;

    if (this.raceState && this.raceState.countdown > 0) {
      const bike = getBikeById(this.save.activeBikeId);
      const revving =
        this.heldKeys.has('KeyW') ||
        this.heldKeys.has('ArrowUp') ||
        this.touchActions.gas ||
        this.moveAnalog.y < -0.25;
      soundEngine.updateEngine(true, revving ? 0.65 : 0.15, bike.exhaustType, false, this.weather === 'HUJAN');
      return;
    }

    // 3D Vertical Jump Physics (bike & on-foot)
    if (this.player.airHeight > 0 || this.player.airVelY > 0) {
      this.player.airHeight += this.player.airVelY * dt;
      this.player.airVelY -= 25.5 * dt;
      if (this.player.airHeight <= 0) {
        this.player.airHeight = 0;
        this.player.airVelY = 0;
        this.player.jumpPitch = 0;
        if (this.player.isRiding) {
          this.spawnBurst3D(this.player.x, this.player.y, 0xa8a29e, 5);
        }
      } else if (this.player.isRiding) {
        this.player.jumpPitch = THREE.MathUtils.clamp(this.player.airVelY * 0.028, -0.18, 0.28);
      }
    } else {
      this.player.jumpPitch = THREE.MathUtils.damp(this.player.jumpPitch, 0, 12, dt);
    }

    const analogUp = this.moveAnalog.y < -0.22;
    const analogDown = this.moveAnalog.y > 0.28;
    const up = this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp') || this.touchActions.gas || analogUp;
    const down = this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') || analogDown;
    const left = this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft');
    const right = this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight');

    if (this.player.isRiding) {
      const bike = getBikeById(this.save.activeBikeId);
      const stats = computeBikeStats(bike, this.save.bikeUpgrades);
      const surface = this.getSurfaceAt(this.player.x, this.player.y);

      const nosWanted =
        this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight') || this.touchActions.nos;
      const boosting = nosWanted && this.player.nitro > 2 && up;
      if (boosting && !this.player.boosting) soundEngine.playNosPop();
      this.player.boosting = boosting;

      if (boosting) this.player.nitro = Math.max(0, this.player.nitro - 28 * dt);
      else this.player.nitro = Math.min(100, this.player.nitro + 9 * dt);

      let maxPxSpeed = 210 + stats.topSpeed * 2.35;
      if (boosting) maxPxSpeed *= 1.24;

      if (surface === 'mud') maxPxSpeed *= 0.36 + stats.offroadGrip * 0.62;
      else if (surface === 'dirt' || surface === 'grass') maxPxSpeed *= 0.55 + stats.offroadGrip * 0.45;

      const rainGrip = this.weather === 'HUJAN' ? 0.92 : 1.0;
      const throttleStrength = this.touchActions.gas || this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')
        ? 1
        : analogUp
          ? Math.min(1, Math.abs(this.moveAnalog.y))
          : 0;
      const reverseStrength = this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')
        ? 1
        : analogDown
          ? Math.min(1, Math.abs(this.moveAnalog.y))
          : 0;
      const accelRate = (260 + stats.accel * 6.5) * (boosting ? 1.45 : 1.0);
      const braking = this.heldKeys.has('Space') || this.touchActions.brake;

      if (up) this.player.speed += accelRate * Math.max(0.45, throttleStrength) * dt;
      else if (down) this.player.speed -= accelRate * 0.85 * Math.max(0.45, reverseStrength) * dt;
      else this.player.speed *= Math.pow(0.28, dt);

      if (braking) this.player.speed *= Math.pow(0.05, dt);
      this.player.speed = Math.max(-140, Math.min(maxPxSpeed, this.player.speed));

      const turnSpeed = (2.1 + stats.handling * 0.018) * rainGrip;
      const steerFactor = Math.min(1, Math.abs(this.player.speed) / 90);
      const dirSign = this.player.speed >= -5 ? 1 : -1;
      let steerAxis = 0;
      if (left) steerAxis -= 1;
      if (right) steerAxis += 1;
      if (Math.abs(this.moveAnalog.x) > 0.14) {
        steerAxis = THREE.MathUtils.clamp(steerAxis + this.moveAnalog.x, -1, 1);
      }

      if (Math.abs(steerAxis) > 0.05) {
        this.player.angle += turnSpeed * steerFactor * dirSign * steerAxis * dt;
      }
      const steerTarget = -steerAxis * 0.35;

      this.player.steerVisual = THREE.MathUtils.damp(this.player.steerVisual, steerTarget, 10, dt);
      this.player.leanVisual = THREE.MathUtils.damp(
        this.player.leanVisual,
        -steerTarget * steerFactor * 0.85,
        8,
        dt
      );
      this.player.wheelSpin += this.player.speed * SCALE * dt * 2.2;

      const targetVx = Math.cos(this.player.angle) * this.player.speed;
      const targetVy = Math.sin(this.player.angle) * this.player.speed;
      const grip = (surface === 'mud' ? 4.5 : this.weather === 'HUJAN' ? 6.5 : 10.5) * stats.offroadGrip;
      this.player.vx += (targetVx - this.player.vx) * Math.min(1, dt * grip);
      this.player.vy += (targetVy - this.player.vy) * Math.min(1, dt * grip);

      this.moveWithBuildingCollisions(this.player.vx * dt, this.player.vy * dt, 16);
      this.player.bikePos = { x: this.player.x, y: this.player.y, angle: this.player.angle };

      if (
        this.player.airHeight <= 0.05 &&
        (surface === 'mud' || surface === 'dirt') &&
        Math.abs(this.player.speed) > 95 &&
        Math.random() < 0.4
      ) {
        this.spawnBurst3D(
          this.player.x - Math.cos(this.player.angle) * 14,
          this.player.y - Math.sin(this.player.angle) * 14,
          surface === 'mud' ? 0x5c3d1e : 0xa16207,
          1
        );
      }

      soundEngine.updateEngine(
        true,
        Math.abs(this.player.speed) / Math.max(250, maxPxSpeed),
        bike.exhaustType,
        boosting,
        this.weather === 'HUJAN'
      );
    } else {
      soundEngine.updateEngine(false, 0, 'matic', false, this.weather === 'HUJAN');
      let keyX = 0;
      let keyY = 0;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) keyY -= 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) keyY += 1;
      if (left) keyX -= 1;
      if (right) keyX += 1;

      const hasAnalogWalk = Math.hypot(this.moveAnalog.x, this.moveAnalog.y) > 0.16;
      const walkSpeed = 195;

      if (hasAnalogWalk) {
        // Walk relative to current camera yaw when using mobile left analog
        const forwardAng = this.player.angle + this.camYawOffset;
        const fwdInput = -this.moveAnalog.y;
        const sideInput = this.moveAnalog.x;
        const wx = Math.cos(forwardAng) * fwdInput - Math.sin(forwardAng) * sideInput;
        const wy = Math.sin(forwardAng) * fwdInput + Math.cos(forwardAng) * sideInput;
        const mag = Math.min(1, Math.hypot(wx, wy));
        const normX = wx / Math.max(0.001, Math.hypot(wx, wy));
        const normY = wy / Math.max(0.001, Math.hypot(wx, wy));
        this.player.angle = Math.atan2(normY, normX);
        this.player.walkPhase += dt * 11 * mag;
        this.moveWithBuildingCollisions(normX * walkSpeed * mag * dt, normY * walkSpeed * mag * dt, 12);
        this.player.speed = walkSpeed * mag;
      } else {
        const len = Math.hypot(keyX, keyY);
        if (len > 0) {
          keyX /= len;
          keyY /= len;
          this.player.angle = Math.atan2(keyY, keyX);
          this.player.walkPhase += dt * 11;
          this.moveWithBuildingCollisions(keyX * walkSpeed * dt, keyY * walkSpeed * dt, 12);
        }
        this.player.speed = len > 0 ? walkSpeed : 0;
      }
    }
  }

  private moveWithBuildingCollisions(dx: number, dy: number, radius: number) {
    let nx = Math.max(40, Math.min(WORLD_WIDTH - 40, this.player.x + dx));
    let ny = Math.max(40, Math.min(WORLD_HEIGHT - 40, this.player.y + dy));

    for (const b of BUILDINGS) {
      if (nx + radius > b.x && nx - radius < b.x + b.w && ny + radius > b.y && ny - radius < b.y + b.h) {
        if (this.player.x + radius <= b.x || this.player.x - radius >= b.x + b.w) {
          nx = this.player.x;
          this.player.speed *= 0.4;
        }
        if (this.player.y + radius <= b.y || this.player.y - radius >= b.y + b.h) {
          ny = this.player.y;
          this.player.speed *= 0.4;
        }
      }
    }
    this.player.x = nx;
    this.player.y = ny;
  }

  private updateNpcs(dt: number) {
    for (const npc of this.npcs) {
      if (!npc.isRoamer) {
        if (Math.hypot(this.player.x - npc.x, this.player.y - npc.y) < 140) {
          npc.angle = Math.atan2(this.player.y - npc.y, this.player.x - npc.x);
        }
        continue;
      }
      if (npc.waitTimer > 0) {
        npc.waitTimer -= dt;
        continue;
      }
      const dx = npc.targetX - npc.x;
      const dy = npc.targetY - npc.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 10) {
        npc.waitTimer = 1.5 + Math.random() * 2.5;
        const r = npc.roamRadius ?? 120;
        const ang = Math.random() * Math.PI * 2;
        npc.targetX = npc.homeX + Math.cos(ang) * (Math.random() * r);
        npc.targetY = npc.homeY + Math.sin(ang) * (Math.random() * r);
      } else {
        const spd = 48;
        npc.x += (dx / dist) * spd * dt;
        npc.y += (dy / dist) * spd * dt;
        npc.angle = Math.atan2(dy, dx);
        npc.walkPhase += dt * 7;
      }
    }
  }

  private updateTraffic(dt: number) {
    for (const t of this.traffic) {
      if (t.axis === 'x') {
        t.x += t.speed * dt;
        if (t.x > t.max) t.x = t.min;
        if (t.x < t.min) t.x = t.max;
      } else {
        t.y += t.speed * dt;
        if (t.y > t.max) t.y = t.min;
        if (t.y < t.min) t.y = t.max;
      }
    }
  }

  private updateEnemies(dt: number) {
    for (const e of this.enemies) {
      if (e.state === 'DEAD') continue;
      if (e.hitFlash > 0) e.hitFlash -= dt;
      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const dist = Math.hypot(dx, dy);

      if (e.state === 'STUNNED') {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.vx *= Math.pow(0.05, dt);
        e.vy *= Math.pow(0.05, dt);
        if (e.stateTimer <= 0) e.state = 'CHASE';
        continue;
      }

      if (e.state === 'WINDUP') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'ATTACK';
          e.stateTimer = 0.15;
          if (dist < 62 && this.player.invulnTimer <= 0) {
            const dmg = this.player.isRiding ? Math.ceil(e.attackPower * 0.5) : e.attackPower;
            this.save.hp = Math.max(0, this.save.hp - dmg);
            this.player.invulnTimer = 0.55;
            this.player.hitFlash = 0.22;
            this.camShake = 0.42;
            soundEngine.playHurt();
            this.spawnBurst3D(this.player.x, this.player.y, 0xef4444, 7);

            if (this.save.hp <= 0) {
              this.save.hp = this.save.maxHp;
              this.player.isRiding = true;
              this.player.x = 980;
              this.player.y = 1750;
              this.player.speed = 0;
              this.showNotification('Darah habis! Kamu dirawat Dokter Maya di Puskesmas Desa.', 5);
            }
            persistSaveState(this.save);
            this.callbacks.onSaveChanged({ ...this.save });
          }
        }
        continue;
      }

      if (e.state === 'ATTACK') {
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'CHASE';
          e.attackCooldown = 1.0;
        }
        continue;
      }

      if (dist < 420) {
        e.angle = Math.atan2(dy, dx);
        if (dist > 44) {
          e.x += (dx / dist) * 128 * dt;
          e.y += (dy / dist) * 128 * dt;
        } else if (e.attackCooldown <= 0) {
          e.state = 'WINDUP';
          e.stateTimer = 0.45;
        }
      }
    }
  }

  private updateRace(dt: number) {
    if (!this.raceState) return;
    const r = this.raceState;

    if (r.countdown > 0) {
      r.countdown -= dt;
      const ceilSec = Math.ceil(r.countdown);
      if (ceilSec < r.lastBeep && ceilSec >= 1) {
        r.lastBeep = ceilSec;
        soundEngine.playCountdown(false);
      }
      if (r.countdown <= 0) {
        soundEngine.playCountdown(true);
        this.showNotification('GO!! Tancap gas & tekan Shift untuk NOS!', 2.2);
      }
      return;
    }

    if (r.finished) {
      r.postTimer -= dt;
      if (r.postTimer <= 0) {
        this.raceState = null;
        if (this.rivalBikeRig) {
          this.scene.remove(this.rivalBikeRig.root);
          this.rivalBikeRig = null;
        }
      }
      return;
    }

    r.elapsed += dt;

    if (!r.rivalFinished) {
      const targetCp = r.def.checkpoints[r.rivalCheckpointIndex];
      const dx = targetCp.x - r.rivalX;
      const dy = targetCp.y - r.rivalY;
      const dist = Math.hypot(dx, dy);
      r.rivalAngle = Math.atan2(dy, dx);
      const ramp = Math.min(1, r.elapsed / 2.2);
      const spd = r.def.rivalSpeed * (0.45 + 0.55 * ramp);
      r.rivalX += Math.cos(r.rivalAngle) * spd * dt;
      r.rivalY += Math.sin(r.rivalAngle) * spd * dt;

      if (dist < 65) {
        if (r.rivalCheckpointIndex < r.def.checkpoints.length - 1) r.rivalCheckpointIndex += 1;
        else {
          r.rivalFinished = true;
          r.rivalFinishTime = r.elapsed;
        }
      }
    }

    const playerCp = r.def.checkpoints[r.checkpointIndex];
    if (Math.hypot(this.player.x - playerCp.x, this.player.y - playerCp.y) < 95) {
      if (r.checkpointIndex < r.def.checkpoints.length - 1) {
        r.checkpointIndex += 1;
        soundEngine.playUiClick();
      } else {
        r.finished = true;
        r.finishTime = r.elapsed;
        r.won = !r.rivalFinished || r.finishTime <= r.rivalFinishTime;
        r.postTimer = 3.2;

        const earnedPoints = r.won ? r.def.rewardPoints : Math.round(r.def.rewardPoints * 0.35);
        const earnedMoney = r.won ? r.def.rewardMoney : Math.round(r.def.rewardMoney * 0.25);
        this.save.racePoints += earnedPoints;
        this.save.money += earnedMoney;

        const prevBest = this.save.bestTimes[this.save.activeBikeId];
        if (!prevBest || r.finishTime < prevBest) {
          this.save.bestTimes[this.save.activeBikeId] = Number(r.finishTime.toFixed(2));
        }

        if (r.won) {
          this.save.totalRacesWon += 1;
          soundEngine.playQuestComplete();
          this.showNotification(
            `MENANG! Waktu ${r.finishTime.toFixed(2)}d · +${earnedPoints} Poin · +${formatRupiah(earnedMoney)}`,
            6
          );
          const mainCtx = this.getActiveQuestAndStep('MAIN');
          if (mainCtx && mainCtx.step.type === 'WIN_RACE' && mainCtx.step.raceId === r.def.id) {
            this.advanceQuestStep('MAIN');
          }
          const sideCtx = this.getActiveQuestAndStep('SIDE');
          if (sideCtx && sideCtx.step.type === 'WIN_RACE' && sideCtx.step.raceId === r.def.id) {
            this.advanceQuestStep('SIDE');
          }
        } else {
          soundEngine.playUiClick();
          this.showNotification(
            `Finish #2 (${r.finishTime.toFixed(2)}d)! Tetap dapat +${earnedPoints} Poin & ${formatRupiah(earnedMoney)}.`,
            5
          );
        }
        persistSaveState(this.save);
        this.callbacks.onSaveChanged({ ...this.save });
      }
    }
  }

  private updateOffroadCheckpoints() {
    const check = (kind: 'MAIN' | 'SIDE') => {
      const ctx = this.getActiveQuestAndStep(kind);
      if (!ctx || ctx.step.type !== 'OFFROAD_CHECKPOINT' || !ctx.step.checkpoints) return;
      const cp = ctx.step.checkpoints[this.offroadProgressIndex];
      if (!cp) return;
      if (Math.hypot(this.player.x - cp.x, this.player.y - cp.y) < 75) {
        soundEngine.playUiClick();
        this.offroadProgressIndex += 1;
        if (this.offroadProgressIndex >= ctx.step.checkpoints.length) {
          this.activeOffroadKey = null;
          this.advanceQuestStep(kind);
        } else {
          this.showNotification(
            `Checkpoint Offroad ${this.offroadProgressIndex}/${ctx.step.checkpoints.length} tercapai!`,
            2.5
          );
        }
      }
    };
    check('MAIN');
    check('SIDE');
  }

  private spawnBurst3D(x2d: number, y2d: number, colorHex: number, count: number) {
    if (this.particles3D.length > 100) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.set(to3DX(x2d), groundHeightAt(x2d, y2d) + 0.5, to3DZ(y2d));
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = 2 + Math.random() * 6;
      this.particles3D.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: 3 + Math.random() * 4,
        vz: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
      });
    }
  }

  private updateParticles3D(dt: number) {
    for (let i = this.particles3D.length - 1; i >= 0; i--) {
      const p = this.particles3D[i];
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.vy -= 12 * dt;
      p.life -= dt;
      p.mesh.scale.setScalar(Math.max(0.05, p.life / p.maxLife));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles3D.splice(i, 1);
      }
    }
  }

  private syncVisuals3D(dt: number) {
    const px = to3DX(this.player.x);
    const pz = to3DZ(this.player.y);
    const py = groundHeightAt(this.player.x, this.player.y);

    // Sun shadow follows player tightly
    this.sunLight.position.set(px + 35, 62, pz + 28);
    this.sunLight.target.position.set(px, py, pz);

    if (this.player.isRiding) {
      this.playerBikeRig.root.visible = true;
      this.parkedBikeRig.root.visible = false;
      this.playerWalkerRig.root.visible = false;

      this.playerBikeRig.root.position.set(px, py, pz);
      this.playerBikeRig.root.rotation.y = -this.player.angle;
      this.playerBikeRig.leanGroup.position.y = this.player.airHeight;
      this.playerBikeRig.leanGroup.rotation.x = this.player.leanVisual;
      this.playerBikeRig.leanGroup.rotation.z = this.player.jumpPitch;
      this.playerBikeRig.forkGroup.rotation.y = this.player.steerVisual;
      this.playerBikeRig.frontWheel.rotation.z = -this.player.wheelSpin;
      this.playerBikeRig.rearWheel.rotation.z = -this.player.wheelSpin;
      this.playerBikeRig.nosFlame.visible = this.player.boosting;
      if (this.player.boosting) {
        this.playerBikeRig.nosFlame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
      }

      // Update headlight spotlight
      const jumpY = this.player.airHeight;
      this.bikeSpotLight.position.set(
        px + Math.cos(this.player.angle) * 1.1,
        py + 1.0 + jumpY,
        pz + Math.sin(this.player.angle) * 1.1
      );
      this.bikeSpotLight.target.position.set(
        px + Math.cos(this.player.angle) * 16,
        py + 0.1 + jumpY * 0.5,
        pz + Math.sin(this.player.angle) * 16
      );
    } else {
      this.playerBikeRig.root.visible = false;
      this.parkedBikeRig.root.visible = true;
      this.playerWalkerRig.root.visible = true;

      this.parkedBikeRig.root.position.set(
        to3DX(this.player.bikePos.x),
        groundHeightAt(this.player.bikePos.x, this.player.bikePos.y),
        to3DZ(this.player.bikePos.y)
      );
      this.parkedBikeRig.root.rotation.y = -this.player.bikePos.angle;

      this.playerWalkerRig.root.position.set(px, py, pz);
      this.playerWalkerRig.bodyGroup.position.y = this.player.airHeight;
      this.playerWalkerRig.root.rotation.y = -this.player.angle;
      const walkAmp = this.player.speed > 5 && this.player.airHeight <= 0.05 ? 0.55 : 0;
      this.playerWalkerRig.leftLeg.rotation.z = Math.sin(this.player.walkPhase) * walkAmp;
      this.playerWalkerRig.rightLeg.rotation.z = -Math.sin(this.player.walkPhase) * walkAmp;
      this.playerWalkerRig.rightArm.rotation.z =
        this.player.attackTimer > 0 ? 1.45 : -Math.sin(this.player.walkPhase) * walkAmp;
      this.playerWalkerRig.leftArm.rotation.z = Math.sin(this.player.walkPhase) * walkAmp;
      this.playerWalkerRig.umbrella.visible = this.weather === 'HUJAN';
    }

    // NPCs
    const tNow = performance.now() * 0.004;
    for (const npc of this.npcs) {
      const rig = this.npcRigs.get(npc.id);
      if (!rig) continue;
      rig.root.position.set(to3DX(npc.x), groundHeightAt(npc.x, npc.y), to3DZ(npc.y));
      rig.root.rotation.y = -npc.angle;
      rig.umbrella.visible = this.weather === 'HUJAN';
      if (npc.isRoamer) {
        const s = Math.sin(npc.walkPhase) * 0.4;
        rig.leftLeg.rotation.z = s;
        rig.rightLeg.rotation.z = -s;
      }
      if (rig.questMarker) {
        const qCtx = this.getNpcQuestContext(npc.id);
        rig.questMarker.visible = Boolean(qCtx);
        if (qCtx) {
          rig.questMarker.rotation.y = tNow;
          rig.questMarker.position.y = 2.55 + Math.sin(tNow * 2) * 0.16;
          (rig.questMarker.material as THREE.MeshStandardMaterial).color.setHex(qCtx.isMain ? 0xfacc15 : 0x38bdf8);
        }
      }
    }

    // Enemies
    for (const e of this.enemies) {
      const rig = this.enemyRigs.get(e.id);
      if (!rig) continue;
      if (e.state === 'DEAD') {
        rig.root.visible = false;
        continue;
      }
      rig.root.visible = true;
      rig.root.position.set(to3DX(e.x), groundHeightAt(e.x, e.y), to3DZ(e.y));
      rig.root.rotation.y = -e.angle;
      if (rig.windupRing) {
        rig.windupRing.visible = e.state === 'WINDUP';
      }
      if (rig.hpBarBg && rig.hpBarFill) {
        rig.hpBarBg.lookAt(this.camera.position);
        rig.hpBarFill.lookAt(this.camera.position);
        const ratio = Math.max(0.01, e.hp / e.maxHp);
        rig.hpBarFill.scale.x = ratio;
      }
      if (e.state === 'CHASE') {
        const w = Math.sin(tNow * 3) * 0.45;
        rig.leftLeg.rotation.z = w;
        rig.rightLeg.rotation.z = -w;
      }
    }

    // Traffic
    for (const tr of this.traffic) {
      tr.rig.root.position.set(to3DX(tr.x), 0, to3DZ(tr.y));
      tr.rig.root.rotation.y = -tr.angle;
      tr.rig.frontWheel.rotation.z -= dt * 12;
      tr.rig.rearWheel.rotation.z -= dt * 12;
    }

    // Rival Racer
    if (this.raceState && this.rivalBikeRig) {
      const r = this.raceState;
      this.rivalBikeRig.root.position.set(to3DX(r.rivalX), groundHeightAt(r.rivalX, r.rivalY), to3DZ(r.rivalY));
      this.rivalBikeRig.root.rotation.y = -r.rivalAngle;
      this.rivalBikeRig.frontWheel.rotation.z -= dt * 20;
      this.rivalBikeRig.rearWheel.rotation.z -= dt * 20;
    }

    // Clue Beacon & Compass Arrow
    const clue = this.getClueTarget();
    if (clue.pos) {
      const cx = to3DX(clue.pos.x);
      const cz = to3DZ(clue.pos.y);
      const cy = groundHeightAt(clue.pos.x, clue.pos.y);
      this.clueBeaconGroup.visible = true;
      this.clueBeaconGroup.position.set(cx, cy, cz);
      this.clueBeaconGroup.rotation.y = tNow * 0.8;

      const dist2d = Math.hypot(clue.pos.x - this.player.x, clue.pos.y - this.player.y);
      if (dist2d > 110) {
        this.clueCompassGroup.visible = true;
        this.clueCompassGroup.position.set(px, py + 1.85, pz);
        const dirAngle = Math.atan2(clue.pos.y - this.player.y, clue.pos.x - this.player.x);
        this.clueCompassGroup.rotation.y = -dirAngle;
      } else {
        this.clueCompassGroup.visible = false;
      }
    } else {
      this.clueBeaconGroup.visible = false;
      this.clueCompassGroup.visible = false;
    }

    // Active Race Checkpoint 3D Ring
    if (this.raceState && !this.raceState.finished) {
      const cp = this.raceState.def.checkpoints[this.raceState.checkpointIndex];
      this.raceCpRing.visible = true;
      this.raceCpRing.position.set(to3DX(cp.x), groundHeightAt(cp.x, cp.y) + 2.4, to3DZ(cp.y));
      this.raceCpRing.rotation.y = -this.raceState.def.startAngle + Math.PI / 2;
    } else {
      this.raceCpRing.visible = false;
    }
  }

  private updateChaseCamera(dt: number) {
    const px = to3DX(this.player.x);
    const pz = to3DZ(this.player.y);
    const py = groundHeightAt(this.player.x, this.player.y) + this.player.airHeight * 0.6;

    // Continuous transparent camera analog orbit & pitch control
    if (Math.abs(this.cameraAnalog.x) > 0.08) {
      this.camYawOffset += this.cameraAnalog.x * 2.35 * dt;
    }
    if (Math.abs(this.cameraAnalog.y) > 0.08) {
      this.camPitchOffset = THREE.MathUtils.clamp(
        this.camPitchOffset + this.cameraAnalog.y * 1.5 * dt,
        -0.3,
        0.7
      );
    }

    if (this.camShake > 0) {
      this.camShake = Math.max(0, this.camShake - dt * 1.6);
    }
    const sx = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake : 0;
    const sy = this.camShake > 0 ? (Math.random() - 0.5) * this.camShake : 0;

    if (this.cameraMode === 2) {
      // High Tactical Angled Camera (also responds to camera analog yaw)
      const tacticalDist = 16;
      const yaw = Math.PI / 2 + this.camYawOffset;
      _camTargetPos.set(px + Math.cos(yaw) * tacticalDist + sx, py + 24 + this.camPitchOffset * 8, pz + Math.sin(yaw) * tacticalDist + sy);
      _camLookAt.set(px, py + 1, pz);
    } else {
      // Smooth 3rd-Person Chase Camera behind player angle + transparent camera analog orbit
      const backDist = this.player.isRiding ? (this.cameraMode === 1 ? 10.5 : 6.8) : 5.4;
      const height = (this.player.isRiding ? (this.cameraMode === 1 ? 5.2 : 3.2) : 2.8) + this.camPitchOffset * 4.5;
      const camAng = this.player.angle + this.camYawOffset;
      _camTargetPos.set(
        px - Math.cos(camAng) * backDist + sx,
        py + Math.max(1.2, height) + sy,
        pz - Math.sin(camAng) * backDist
      );
      _camLookAt.set(
        px + Math.cos(camAng) * 4.5,
        py + 1.15,
        pz + Math.sin(camAng) * 4.5
      );
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 7.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 7.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 7.5, dt);
    this.camera.lookAt(_camLookAt);

    // Dynamic FOV widening with speed & NOS
    const targetFov = this.player.isRiding
      ? 60 + Math.min(16, (Math.abs(this.player.speed) / 700) * 14) + (this.player.boosting ? 5 : 0)
      : 58;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  private getNearbyNpc(): NpcRuntime | null {
    let best: NpcRuntime | null = null;
    let bestDist = 78;
    for (const n of this.npcs) {
      const d = Math.hypot(this.player.x - n.x, this.player.y - n.y);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  }

  private getNearbyFacility(): 'GARAGE' | 'WARUNG' | 'RACE' | 'CLINIC' | null {
    if (Math.hypot(this.player.x - 2090, this.player.y - 1140) < 120) return 'GARAGE';
    if (Math.hypot(this.player.x - 935, this.player.y - 1150) < 110) return 'WARUNG';
    if (Math.hypot(this.player.x - 520, this.player.y - 440) < 120) return 'RACE';
    if (Math.hypot(this.player.x - 3730, this.player.y - 890) < 120) return 'RACE';
    if (Math.hypot(this.player.x - 980, this.player.y - 1690) < 110) return 'CLINIC';
    return null;
  }

  private getCurrentZoneName(): string {
    for (const z of ZONES) {
      if (this.player.x >= z.x && this.player.x <= z.x + z.w && this.player.y >= z.y && this.player.y <= z.y + z.h) {
        return z.name;
      }
    }
    return 'Jalanan Drag Drive City';
  }

  private getClueTarget(): { title: string; text: string; pos: { x: number; y: number } | null } {
    const primary =
      this.getActiveQuestAndStep(this.focusedQuestKind) ??
      this.getActiveQuestAndStep('MAIN') ??
      this.getActiveQuestAndStep('SIDE');

    if (!primary) {
      return {
        title: 'Mode Jelajah Bebas 3D',
        text: 'Semua misi selesai! Nikmati kota 3D, koleksi motor, dan pecahkan rekor Time Speed.',
        pos: { x: 520, y: 440 },
      };
    }

    const { quest, step } = primary;
    let pos: { x: number; y: number } | null = null;
    if (step.type === 'TALK_NPC' && step.targetNpcId) {
      const npc = this.npcs.find((n) => n.id === step.targetNpcId);
      if (npc) pos = { x: npc.x, y: npc.y };
    } else if (step.type === 'DEFEAT_ENEMIES') {
      const alive = this.enemies.find((e) => e.state !== 'DEAD');
      if (alive) pos = { x: alive.x, y: alive.y };
      else if (step.enemyWave) pos = step.enemyWave.spawnCenter;
    } else if (step.type === 'OFFROAD_CHECKPOINT' && step.checkpoints) {
      const cp = step.checkpoints[this.offroadProgressIndex];
      if (cp) pos = { x: cp.x, y: cp.y };
    } else if (step.targetPos) {
      pos = step.targetPos;
    }
    return { title: quest.title, text: step.clueText, pos };
  }

  private emitHud() {
    const bike = getBikeById(this.save.activeBikeId);
    const stats = computeBikeStats(bike, this.save.bikeUpgrades);
    const nearbyNpc = this.getNearbyNpc();
    const nearbyFacility = this.getNearbyFacility();
    const clue = this.getClueTarget();
    const surface = this.getSurfaceAt(this.player.x, this.player.y);

    let nearbyPrompt: string | null = null;
    if (nearbyNpc) nearbyPrompt = `[E] Bicara dengan ${nearbyNpc.name}`;
    else if (nearbyFacility === 'GARAGE') nearbyPrompt = '[E] Masuk Bengkel Modifikasi';
    else if (nearbyFacility === 'WARUNG') nearbyPrompt = '[E] Jajan di Warung Mbah';
    else if (nearbyFacility === 'RACE') nearbyPrompt = '[E] Daftar Balap Drag / Reli';
    else if (nearbyFacility === 'CLINIC') nearbyPrompt = '[E] Pulihkan Darah di Puskesmas';

    const clueDistance = clue.pos ? Math.round(Math.hypot(clue.pos.x - this.player.x, clue.pos.y - this.player.y) / 10) : 0;
    const maxPx = 210 + stats.topSpeed * 2.35;
    const speedKmh = this.player.isRiding
      ? Math.round((Math.abs(this.player.speed) / maxPx) * stats.topSpeed * (this.player.boosting ? 1.2 : 1))
      : 0;

    const r = this.raceState;
    const activeRaceHud = r
      ? {
          active: true,
          raceName: r.def.name,
          countdown: Math.max(0, Math.ceil(r.countdown)),
          elapsed: r.elapsed,
          checkpointIndex: r.checkpointIndex,
          totalCheckpoints: r.def.checkpoints.length,
          playerPlace: (
            r.checkpointIndex > r.rivalCheckpointIndex ||
            (r.checkpointIndex === r.rivalCheckpointIndex &&
              Math.hypot(this.player.x - r.def.checkpoints[r.checkpointIndex].x, this.player.y - r.def.checkpoints[r.checkpointIndex].y) <=
                Math.hypot(r.rivalX - r.def.checkpoints[r.rivalCheckpointIndex].x, r.rivalY - r.def.checkpoints[r.rivalCheckpointIndex].y))
              ? 1
              : 2
          ) as 1 | 2,
          finished: r.finished,
          won: r.won,
          finishTime: r.finishTime,
        }
      : null;

    this.callbacks.onHudUpdate({
      money: this.save.money,
      racePoints: this.save.racePoints,
      hp: this.save.hp,
      maxHp: this.save.maxHp,
      speedKmh,
      nitro: Math.round(this.player.nitro),
      isRiding: this.player.isRiding,
      onOffroad: surface === 'dirt' || surface === 'grass',
      onMud: surface === 'mud',
      weather: this.weather,
      zoneName: this.getCurrentZoneName(),
      activeBike: bike,
      computedStats: stats,
      nearbyNpc,
      nearbyPrompt,
      nearbyFacility,
      activeClueTitle: clue.title,
      activeClueText: clue.text,
      activeClueDistance: clueDistance,
      activeRaceHud,
      playerPos: { x: this.player.x, y: this.player.y },
      clueTargetPos: clue.pos,
      notification: this.notificationText,
    });
  }
}
