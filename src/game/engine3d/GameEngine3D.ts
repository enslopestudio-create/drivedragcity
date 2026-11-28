import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { soundEngine } from '../audio/soundEngine';
import { computeBikeStats, formatRupiah, getBikeById, getPartById } from '../data/bikes';
import { getHelmetById } from '../data/helmets';
import { findRedeemCode } from '../data/redeemCodes';
import { getQuestById, MAIN_QUESTS, SIDE_QUESTS } from '../data/quests';
import {
  BUILDINGS,
  MUD_PATCHES,
  NPCS,
  PALM_TREES,
  RACES,
  ROADS,
  STREET_LAMPS,
  TREES,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  ZONES,
} from '../data/world';
import {
  BikeStickerConfig,
  EnemyRuntime,
  FacilityType,
  GameSettings,
  HudSnapshot,
  NpcRuntime,
  PlateStyle,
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
  PoliceBikeRig3D,
  createBuilding3D,
  createCharacter3D,
  createMotorcycle3D,
  createOilPalm3D,
  createPolicePatrolBike3D,
  createTree3D,
  createVillageProp3D,
} from './models3d';
import {
  createContactShadowTexture,
  createGrassNormalMap,
  createGrassTexture,
  createRoadNormalMap,
  createRoadTexture,
  createWaterNormalMap,
} from './textures';

export interface EngineCallbacks3D {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onOpenNpcDialogue: (
    npc: NpcRuntime,
    questContext: { quest: QuestDef; step: QuestStep; isMain: boolean } | null
  ) => void;
  onOpenFacility: (type: FacilityType) => void;
  onOpenPoliceTicket: (bikeId: string) => void;
  onTriggerEnding: (save: SaveState) => void;
  onSaveChanged: (save: SaveState) => void;
}

const SCALE = 0.1; // 10 world px = 1 meter
const WEATHER_ORDER: WeatherType[] = ['CERAH', 'SENJA', 'MALAM', 'MENDUNG', 'HUJAN'];
const POLICE_FINE_AMOUNT = 190000;

// Module-scope reusable math helpers (zero GC inside tick)
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _skyColor = new THREE.Color();
const _skyTopColor = new THREE.Color();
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
  private lobbyCinematic = false;
  private lobbyCinematicTimer = 0;
  private lobbyOrbitAngle = 0.5;
  private hudTimer = 0;
  private cameraMode: 0 | 1 | 2 = 0; // 0: Chase, 1: Wide, 2: High

  // Lights, Post-Processing & Sky Dome
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private bikeSpotLight!: THREE.SpotLight;
  private skyDomeMat!: THREE.ShaderMaterial;
  private skyDomeMesh!: THREE.Mesh;
  private waterNormalTex!: THREE.DataTexture;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private sunOffset = new THREE.Vector3(38, 66, 28);
  private roadMaterials: { mat: THREE.MeshStandardMaterial; baseRoughness: number }[] = [];
  private buildingWallMats: THREE.MeshStandardMaterial[] = [];
  private lampBulbs: THREE.Mesh[] = [];
  private lampHalos: THREE.Mesh[] = [];
  private lampCones: THREE.Mesh[] = [];
  private wargaLampMats: THREE.MeshStandardMaterial[] = [];
  private wargaLampHalos: THREE.Mesh[] = [];
  private lightAnchors: { x: number; y: number; z: number; maxIntensity: number }[] = [];
  private dynamicPointLights: THREE.PointLight[] = [];
  private closestLightIndices: number[] = [];
  private closestLightDists: number[] = [];
  private lampGlowFactor = 0;

  // Input state
  private heldKeys = new Set<string>();
  private justPressed = new Set<string>();
  private moveAnalog = { x: 0, y: 0 };
  private cameraAnalog = { x: 0, y: 0 };
  private camYawOffset = 0;
  private camPitchOffset = 0;
  private camZoomOffset = 0;
  private mouseOrbitActive = false;
  private orbitPointerId: number | null = null;
  private lastMousePos = { x: 0, y: 0 };
  private touchActions = { gas: false, brake: false, nos: false };
  private policeAlert = 0;
  private policeTicketCooldown = 0;
  private staminaDrainWarnTimer = 0;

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
  private bikeMeshSignature = '';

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

  private policePatrol!: {
    x: number;
    y: number;
    angle: number;
    dir: 1 | -1;
    minX: number;
    maxX: number;
    rig: PoliceBikeRig3D;
  };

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
    const dprCap = this.settings.graphicsQuality === 'BALANCED' ? 1.5 : 2.0;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, dprCap));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x7dd3fc);
    this.scene.fog = new THREE.FogExp2(0x7dd3fc, 0.0046);

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 450);

    // Studio Environment Map (PMREM + RoomEnvironment) for crisp metallic/clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
    pmrem.dispose();

    this.contactShadowTex = createContactShadowTexture();

    this.setupLighting();
    this.buildWorld3D();
    this.buildPlayerActors();
    this.initNpcsAndTraffic3D();
    this.buildMarkersAndRain3D();
    this.syncQuestEnemiesAndCheckpoints();
    this.rebuildPostProcessing();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private rebuildPostProcessing() {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
    }

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dprCap = this.settings.graphicsQuality === 'BALANCED' ? 1.5 : 2.0;
    const pr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, dprCap);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);

    if (this.sunLight && !this.isSoftwareGl) {
      const sSize = this.settings.graphicsQuality === 'BALANCED' ? 1024 : 2048;
      if (this.sunLight.shadow.mapSize.width !== sSize) {
        this.sunLight.shadow.mapSize.set(sSize, sSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    if (this.isSoftwareGl || this.settings.graphicsQuality === 'BALANCED') {
      return;
    }

    const target = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(w * pr)), Math.max(1, Math.floor(h * pr)), {
      type: THREE.HalfFloatType,
      samples: this.settings.graphicsQuality === 'ULTRA' ? 4 : 0,
    });
    const composer = new EffectComposer(this.renderer, target);
    composer.setPixelRatio(pr);
    composer.setSize(w, h);
    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloom = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      this.settings.graphicsQuality === 'ULTRA' ? 0.3 : 0.22,
      0.48,
      0.86
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());

    this.composer = composer;
    this.bloomPass = bloom;
  }

  private setupLighting() {
    this.hemiLight = new THREE.HemisphereLight(0xbae6fd, 0x3f6212, 0.82);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.95);
    this.sunLight.position.copy(this.sunOffset);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const sSize = this.settings.graphicsQuality === 'BALANCED' ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(sSize, sSize);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 200;
    const d = 62;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.radius = 2.5;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Cool sky fill / rim directional light for realistic depth contrast
    this.fillLight = new THREE.DirectionalLight(0x93c5fd, 0.42);
    this.fillLight.position.set(-45, 32, -38);
    this.scene.add(this.fillLight);

    // Player Headlight SpotLight
    this.bikeSpotLight = new THREE.SpotLight(0xfef3c7, 0, 44, Math.PI / 4.8, 0.52, 1.35);
    this.scene.add(this.bikeSpotLight);
    this.scene.add(this.bikeSpotLight.target);

    // Reusable pool of 8 real PointLights attached dynamically to nearest street lamps & warga houses at night
    for (let i = 0; i < 8; i++) {
      const pt = new THREE.PointLight(0xfde68a, 0, 26, 1.55);
      this.scene.add(pt);
      this.dynamicPointLights.push(pt);
      this.closestLightIndices.push(-1);
      this.closestLightDists.push(Infinity);
    }

    // Realistic Atmospheric Sky Dome with Sun Disc, Clouds & Night Stars
    this.skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x0284c7) },
        uHorizonColor: { value: new THREE.Color(0xbae6fd) },
        uCloudColor: { value: new THREE.Color(0xffffff) },
        uSunColor: { value: new THREE.Color(0xfffbeb) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.65, 0.35).normalize() },
        uCloudCover: { value: 0.45 },
        uStarStrength: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uCloudColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform float uCloudCover;
        uniform float uStarStrength;
        uniform float uTime;
        varying vec3 vDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.04;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vDir);
          float h = clamp(dir.y * 1.45, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.62));

          // Sun / Moon Glow & Disc
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 10.0) * 0.35;
          col += uSunColor * smoothstep(0.9965, 0.9992, sunDot) * 1.65;

          // Twinkling stars at night
          if (uStarStrength > 0.01 && dir.y > 0.06) {
            vec2 starUv = dir.xz / (dir.y + 0.35) * 38.0;
            float s = hash(floor(starUv));
            float distCell = length(fract(starUv) - 0.5);
            float star = step(0.985, s) * smoothstep(0.24, 0.02, distCell);
            col += vec3(0.9, 0.95, 1.0) * star * uStarStrength * smoothstep(0.06, 0.35, dir.y);
          }

          // Volumetric-look layered clouds above horizon
          if (dir.y > 0.02) {
            vec2 cloudUv = dir.xz / (dir.y + 0.22) * 1.45 + vec2(uTime * 0.018, uTime * 0.008);
            float c = fbm(cloudUv);
            float cloudMask = smoothstep(0.54 - uCloudCover * 0.32, 0.82 - uCloudCover * 0.18, c);
            cloudMask *= smoothstep(0.02, 0.22, dir.y);
            vec3 shadedCloud = mix(uCloudColor * 0.82, uCloudColor * 1.08, smoothstep(0.3, 0.85, c) + pow(sunDot, 4.0) * 0.25);
            col = mix(col, shadedCloud, cloudMask * 0.78);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(410, 24, 16), this.skyDomeMat);
    this.skyDomeMesh.frustumCulled = false;
    this.scene.add(this.skyDomeMesh);
  }

  private buildWorld3D() {
    // Expansive Countryside Ground with HD Grass Diffuse + Normal Map
    const grassTex = createGrassTexture(this.maxAnisotropy);
    const grassNormal = createGrassNormalMap(this.maxAnisotropy);
    const groundGeo = new THREE.PlaneGeometry(780, 780, 72, 72);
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
      new THREE.MeshStandardMaterial({
        map: grassTex,
        normalMap: grassNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Animated HD Ocean Water & Sandy Beach
    this.waterNormalTex = createWaterNormalMap(this.maxAnisotropy);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0369a1,
      normalMap: this.waterNormalTex,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.09,
      metalness: 0.42,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.45,
    });
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(820, 230), waterMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -0.08, to3DZ(-900));
    this.scene.add(ocean);

    const beach = new THREE.Mesh(
      new THREE.PlaneGeometry(780, 15),
      new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.88 })
    );
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(0, 0.015, to3DZ(60));
    beach.receiveShadow = true;
    this.scene.add(beach);

    // Distant Layered Mountain Range
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x264d21, roughness: 0.94 });
    for (let i = 0; i < 32; i++) {
      const ang = (i / 32) * Math.PI * 2;
      const dist = 290 + (i % 3) * 30;
      if (Math.sin(ang) < -0.55) continue;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(36 + (i % 4) * 11, 28 + (i % 5) * 7, 9), hillMat);
      hill.position.set(Math.cos(ang) * dist, 12, Math.sin(ang) * dist);
      this.scene.add(hill);
    }

    // Zone Ground Pads (y = 0.03)
    for (const z of ZONES) {
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(z.w * SCALE, z.h * SCALE),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(z.groundColor),
          roughness: 0.88,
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

    // HD Asphalt, Drag & Dirt Roads with Normal Maps
    const asphaltTex = createRoadTexture('asphalt', this.maxAnisotropy);
    const dragTex = createRoadTexture('drag', this.maxAnisotropy);
    const dirtTex = createRoadTexture('dirt', this.maxAnisotropy);
    const asphaltNorm = createRoadNormalMap('asphalt', this.maxAnisotropy);
    const dirtNorm = createRoadNormalMap('dirt', this.maxAnisotropy);

    for (const r of ROADS) {
      const rw = r.w * SCALE;
      const rd = r.h * SCALE;
      const baseTex = r.surface === 'dirt' ? dirtTex : r.surface === 'drag' ? dragTex : asphaltTex;
      const baseNorm = r.surface === 'dirt' ? dirtNorm : asphaltNorm;
      const repX = rw > rd ? Math.max(1, rw / 12) : 1;
      const repY = rw > rd ? 1 : Math.max(1, rd / 12);

      const tex = baseTex.clone();
      tex.needsUpdate = true;
      tex.repeat.set(repX, repY);

      const norm = baseNorm.clone();
      norm.needsUpdate = true;
      norm.repeat.set(repX, repY);

      const baseRoughness = r.surface === 'dirt' ? 0.94 : 0.66;
      const roadMat = new THREE.MeshStandardMaterial({
        map: tex,
        normalMap: norm,
        normalScale: new THREE.Vector2(r.surface === 'dirt' ? 1.15 : 0.72, r.surface === 'dirt' ? 1.15 : 0.72),
        roughness: baseRoughness,
        metalness: r.surface === 'dirt' ? 0.02 : 0.1,
        envMapIntensity: r.surface === 'dirt' ? 0.65 : 1.0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      if (r.surface !== 'dirt') {
        this.roadMaterials.push({ mat: roadMat, baseRoughness });
      }
      const roadMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(rw, rd),
        roadMat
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
    addFacilityRing(2090, 1140, 0xf59e0b); // Bengkel
    addFacilityRing(935, 1150, 0xec4899);  // Warung
    addFacilityRing(520, 440, 0xef4444);   // Drag Strip
    addFacilityRing(3730, 890, 0xef4444);  // Sirkuit Timur
    addFacilityRing(980, 1690, 0x38bdf8);  // Puskesmas
    addFacilityRing(1540, 1930, 0x10b981); // Rumah Kamu
    addFacilityRing(2460, 1920, 0xf97316); // Toko Helm
    addFacilityRing(1550, 1255, 0x3b82f6); // Pos Polisi
    addFacilityRing(860, 2940, 0x84cc16);  // Start Kebun Sawit Race

    // Danau Asri (South Park Lake + Wooden Pier) with Animated Water Normal Map
    const lakeMesh = new THREE.Mesh(
      new THREE.CircleGeometry(21, 36),
      waterMat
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
      new THREE.CylinderGeometry(1.15, 1.8, 11.5, 16),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
    );
    lhBase.position.y = 5.75;
    lhBase.castShadow = true;
    const lhBand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.38, 1.54, 3.2, 16),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 })
    );
    lhBand.position.y = 6.2;
    const lhLamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 0.95, 1.5, 16),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.8 })
    );
    lhLamp.position.y = 12.1;
    const lhCap = new THREE.Mesh(
      new THREE.ConeGeometry(1.25, 1.3, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    );
    lhCap.position.y = 13.5;
    lighthouse.add(lhBase, lhBand, lhLamp, lhCap);
    this.scene.add(lighthouse);

    // 3D Buildings + collect wall materials, warga porch lamps, and light anchors
    for (const b of BUILDINGS) {
      const b3d = createBuilding3D(b, SCALE, WORLD_WIDTH, WORLD_HEIGHT, this.maxAnisotropy);
      if (b3d.userData.wallMat) {
        this.buildingWallMats.push(b3d.userData.wallMat as THREE.MeshStandardMaterial);
      }
      const wMats = b3d.userData.wargaLanternMats as THREE.MeshStandardMaterial[] | undefined;
      if (wMats) {
        for (const m of wMats) this.wargaLampMats.push(m);
      }
      const wHalos = b3d.userData.wargaHalos as THREE.Mesh[] | undefined;
      if (wHalos) {
        for (const h of wHalos) this.wargaLampHalos.push(h);
      }
      const wOffsets = b3d.userData.wargaLightWorldOffsets as { dx: number; y: number; dz: number }[] | undefined;
      if (wOffsets) {
        for (const off of wOffsets) {
          this.lightAnchors.push({
            x: b3d.position.x + off.dx,
            y: off.y,
            z: b3d.position.z + off.dz,
            maxIntensity: 4.2,
          });
        }
      }
      this.scene.add(b3d);
    }

    // 3D Trees
    for (const t of TREES) {
      const tree = createTree3D(t.r);
      tree.position.set(to3DX(t.x), groundHeightAt(t.x, t.y), to3DZ(t.y));
      this.scene.add(tree);
    }

    // 3D Oil Palm Trees (Kebun Sawit)
    for (const p of PALM_TREES) {
      const palm = createOilPalm3D(p.scale, this.maxAnisotropy);
      palm.position.set(to3DX(p.x), groundHeightAt(p.x, p.y), to3DZ(p.y));
      this.scene.add(palm);
    }

    // Lively Indonesian Village Street Props (Gerobak, Umbul-umbul, Benches, Shrubs, Parked Scooters)
    const gerobakSpots = [
      { x: 1030, y: 1230, rot: 0, color: 0xef4444 },   // Bakso dekat Warung Mbah
      { x: 1270, y: 1050, rot: 1.4, color: 0x0ea5e9 }, // Es Teh Alun-Alun
      { x: 1580, y: 840, rot: -0.6, color: 0xf59e0b }, // Martabak Alun-Alun
      { x: 520, y: 840, rot: 0.2, color: 0x10b981 },   // Jajanan depan SMA Harapan
      { x: 2220, y: 1245, rot: 3.14, color: 0xea580c },// Kopi dekat Bengkel
      { x: 2560, y: 1255, rot: 0, color: 0xec4899 },   // Gerobak Pasar Sentral
      { x: 2210, y: 2430, rot: 0.4, color: 0x22c55e }, // Cilok Taman Danau Asri
    ];
    for (const gp of gerobakSpots) {
      const g = createVillageProp3D('gerobak', gp.color);
      g.position.set(to3DX(gp.x), groundHeightAt(gp.x, gp.y), to3DZ(gp.y));
      g.rotation.y = gp.rot;
      const glowMats = g.userData.glowMats as THREE.MeshStandardMaterial[] | undefined;
      if (glowMats) {
        for (const gm of glowMats) this.wargaLampMats.push(gm);
      }
      this.scene.add(g);
    }

    const umbulColors = [0xdc2626, 0xfacc15, 0x2563eb, 0x16a34a, 0xf97316];
    const umbulSpots = [
      { x: 1160, y: 1280 }, { x: 1320, y: 1280 }, { x: 1480, y: 1280 }, { x: 1640, y: 1280 },
      { x: 1200, y: 780 }, { x: 1410, y: 780 }, { x: 1620, y: 780 },
      { x: 560, y: 250 }, { x: 1000, y: 250 }, { x: 1500, y: 250 }, { x: 2000, y: 250 }, { x: 2500, y: 250 }, { x: 2980, y: 250 },
      { x: 860, y: 2880 }, { x: 960, y: 2880 },
    ];
    umbulSpots.forEach((up, idx) => {
      const u = createVillageProp3D('umbul', umbulColors[idx % umbulColors.length]);
      u.position.set(to3DX(up.x), groundHeightAt(up.x, up.y), to3DZ(up.y));
      u.rotation.y = (idx * 0.7) % Math.PI;
      this.scene.add(u);
    });

    const benchSpots = [
      { x: 1340, y: 900, rot: 0 }, { x: 1480, y: 900, rot: 0 },
      { x: 1340, y: 990, rot: Math.PI }, { x: 1480, y: 990, rot: Math.PI },
      { x: 2180, y: 2520, rot: 0.5 }, { x: 2420, y: 2520, rot: -0.5 },
      { x: 1460, y: 1960, rot: 0 }, { x: 1960, y: 1960, rot: 0 },
      { x: 520, y: 760, rot: 0 },
    ];
    for (const bp of benchSpots) {
      const b = createVillageProp3D('bench');
      b.position.set(to3DX(bp.x), groundHeightAt(bp.x, bp.y), to3DZ(bp.y));
      b.rotation.y = bp.rot;
      this.scene.add(b);
    }

    const shrubColors = [0xf43f5e, 0xfacc15, 0xa855f7, 0xf97316];
    const shrubSpots = [
      { x: 1310, y: 940 }, { x: 1510, y: 940 }, { x: 1410, y: 860 }, { x: 1410, y: 1020 },
      { x: 1620, y: 1940 }, { x: 2040, y: 1940 }, { x: 2400, y: 1940 },
      { x: 870, y: 1180 }, { x: 2150, y: 1180 }, { x: 2140, y: 2630 }, { x: 2460, y: 2630 },
    ];
    shrubSpots.forEach((sp, idx) => {
      const sh = createVillageProp3D('shrub', shrubColors[idx % shrubColors.length]);
      sh.position.set(to3DX(sp.x), groundHeightAt(sp.x, sp.y), to3DZ(sp.y));
      this.scene.add(sh);
    });

    // Parked civilian village motorcycles near Warung, Pasar, Sekolah & Bengkel
    const parkedDefs = [
      { id: 'beat_street', x: 890, y: 1215, ang: 0.4 },
      { id: 'supra_x125', x: 2015, y: 1220, ang: -0.3 },
      { id: 'vario_160', x: 2510, y: 1230, ang: 0.7 },
      { id: 'mio_m3', x: 470, y: 805, ang: 1.1 },
      { id: 'klx_150', x: 910, y: 2945, ang: -0.5 },
    ];
    for (const pd of parkedDefs) {
      const pb = createMotorcycle3D(getBikeById(pd.id), false, this.contactShadowTex, {
        maxAnisotropy: this.maxAnisotropy,
      });
      pb.root.position.set(to3DX(pd.x), groundHeightAt(pd.x, pd.y), to3DZ(pd.y));
      pb.root.rotation.y = -pd.ang;
      this.scene.add(pb.root);
    }

    // 3D Street Lamps + Cobra-Head Fixture + Downward Light Cone + Warm Ground Pools at Night/Senja
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.34 });
    const haloGeo = new THREE.CircleGeometry(5.6, 22);
    const coneGeo = new THREE.ConeGeometry(3.4, 5.2, 16, 1, true);
    for (const l of STREET_LAMPS) {
      const lamp = new THREE.Group();
      const lx3 = to3DX(l.x);
      const lz3 = to3DZ(l.y);
      const ly3 = groundHeightAt(l.x, l.y);
      lamp.position.set(lx3, ly3, lz3);

      const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.42, 10), postMat);
      basePlinth.position.y = 0.21;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 5.4, 10), postMat);
      post.position.y = 2.7;
      post.castShadow = true;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.09, 0.1), postMat);
      arm.position.set(0.45, 5.38, 0);
      arm.rotation.z = 0.1;
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.28), postMat);
      hood.position.set(0.95, 5.44, 0);

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 10),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.2 })
      );
      bulb.position.set(0.95, 5.33, 0);

      const cone = new THREE.Mesh(
        coneGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        })
      );
      cone.position.set(0.95, 2.7, 0);
      this.lampCones.push(cone);

      const halo = new THREE.Mesh(
        haloGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfde68a,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(0.95, 0.085, 0);
      this.lampHalos.push(halo);

      lamp.add(basePlinth, post, arm, hood, bulb, cone, halo);
      this.lampBulbs.push(bulb);
      this.lightAnchors.push({ x: lx3 + 0.95, y: ly3 + 5.1, z: lz3, maxIntensity: 6.2 });
      this.scene.add(lamp);
    }
  }

  private getBikeAppearanceSignature(): string {
    const sticker = this.save.bikeStickers?.[this.save.activeBikeId];
    return `${this.save.activeBikeId}|${this.save.activeHelmetId}|${this.save.plateText}|${this.save.plateStyle}|${sticker?.dataUrl ?? ''}|${sticker?.placement ?? ''}`;
  }

  private createPlayerBikeOptions() {
    const sticker = this.save.bikeStickers?.[this.save.activeBikeId];
    return {
      plateText: this.save.plateText,
      plateStyle: this.save.plateStyle,
      helmet: getHelmetById(this.save.activeHelmetId),
      stickerUrl: sticker?.dataUrl,
      stickerPlacement: sticker?.placement ?? 'body',
      maxAnisotropy: this.maxAnisotropy,
    };
  }

  private buildPlayerActors() {
    const bike = getBikeById(this.save.activeBikeId);
    this.bikeMeshSignature = this.getBikeAppearanceSignature();
    const opts = this.createPlayerBikeOptions();

    this.playerBikeRig = createMotorcycle3D(bike, true, this.contactShadowTex, opts);
    this.scene.add(this.playerBikeRig.root);

    this.parkedBikeRig = createMotorcycle3D(bike, false, this.contactShadowTex, opts);
    this.parkedBikeRig.root.visible = false;
    this.scene.add(this.parkedBikeRig.root);

    this.playerWalkerRig = createCharacter3D('#F59E0B', '#0F172A', { shadowTex: this.contactShadowTex });
    this.playerWalkerRig.root.visible = false;
    this.scene.add(this.playerWalkerRig.root);
  }

  private rebuildPlayerBikeMesh(force = false) {
    const sig = this.getBikeAppearanceSignature();
    if (!force && this.bikeMeshSignature === sig) return;
    this.bikeMeshSignature = sig;

    const bike = getBikeById(this.save.activeBikeId);
    const opts = this.createPlayerBikeOptions();

    this.scene.remove(this.playerBikeRig.root);
    this.scene.remove(this.parkedBikeRig.root);

    this.playerBikeRig = createMotorcycle3D(bike, true, this.contactShadowTex, opts);
    this.scene.add(this.playerBikeRig.root);

    this.parkedBikeRig = createMotorcycle3D(bike, false, this.contactShadowTex, opts);
    this.parkedBikeRig.root.visible = !this.player.isRiding;
    this.scene.add(this.parkedBikeRig.root);
  }

  private initNpcsAndTraffic3D() {
    this.npcs = NPCS.map((n, idx) => {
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
        variantSeed: idx + 1,
      });
      rig.root.position.set(to3DX(n.homeX), groundHeightAt(n.homeX, n.homeY), to3DZ(n.homeY));
      this.scene.add(rig.root);
      this.npcRigs.set(n.id, rig);
      return runtime;
    });

    const colors = ['#38BDF8', '#F43F5E', '#A855F7', '#FACC15', '#10B981', '#E2E8F0', '#F97316', '#2563EB'];
    const trafficBikeIds = ['mio_m3', 'beat_street', 'supra_x125', 'vario_160', 'vixion_150', 'klx_150', 'ninja_rr'];
    const defs = [
      { x: 400, y: 1320, angle: 0, color: colors[0], axis: 'x' as const, min: 240, max: 3360, speed: 155 },
      { x: 1650, y: 1320, angle: 0, color: colors[6], axis: 'x' as const, min: 240, max: 3360, speed: 175 },
      { x: 2900, y: 1385, angle: Math.PI, color: colors[1], axis: 'x' as const, min: 240, max: 3360, speed: -165 },
      { x: 1100, y: 1385, angle: Math.PI, color: colors[7], axis: 'x' as const, min: 240, max: 3360, speed: -145 },
      { x: 950, y: 310, angle: 0, color: colors[3], axis: 'x' as const, min: 350, max: 3250, speed: 210 },
      { x: 2400, y: 350, angle: Math.PI, color: colors[4], axis: 'x' as const, min: 350, max: 3250, speed: -195 },
      { x: 1400, y: 2075, angle: 0, color: colors[2], axis: 'x' as const, min: 860, max: 2800, speed: 130 },
      { x: 2250, y: 2110, angle: Math.PI, color: colors[5], axis: 'x' as const, min: 860, max: 2800, speed: -138 },
      { x: 1450, y: 2850, angle: 0, color: colors[6], axis: 'x' as const, min: 650, max: 3000, speed: 125 },
      { x: 740, y: 500, angle: Math.PI / 2, color: colors[3], axis: 'y' as const, min: 300, max: 1360, speed: 145 },
      { x: 780, y: 1100, angle: -Math.PI / 2, color: colors[1], axis: 'y' as const, min: 300, max: 1360, speed: -140 },
      { x: 1800, y: 2100, angle: -Math.PI / 2, color: colors[4], axis: 'y' as const, min: 450, max: 2300, speed: -155 },
      { x: 1845, y: 900, angle: Math.PI / 2, color: colors[0], axis: 'y' as const, min: 450, max: 2300, speed: 162 },
      { x: 2820, y: 700, angle: Math.PI / 2, color: colors[5], axis: 'y' as const, min: 450, max: 2250, speed: 150 },
      { x: 2860, y: 1800, angle: -Math.PI / 2, color: colors[7], axis: 'y' as const, min: 450, max: 2250, speed: -158 },
      { x: 3730, y: 1200, angle: Math.PI / 2, color: colors[2], axis: 'y' as const, min: 450, max: 2200, speed: 185 },
    ];
    this.traffic = defs.map((d, idx) => {
      const spec = getBikeById(trafficBikeIds[idx % trafficBikeIds.length]);
      const dummyBike = { ...spec, color: d.color, accentColor: '#0F172A' };
      const rig = createMotorcycle3D(dummyBike, true, this.contactShadowTex, {
        maxAnisotropy: this.maxAnisotropy,
      });
      this.scene.add(rig.root);
      return { ...d, rig };
    });

    // Police Traffic Patrol Unit on Boulevard & Drag Strip perimeter
    const polRig = createPolicePatrolBike3D(this.contactShadowTex);
    this.scene.add(polRig.root);
    this.policePatrol = {
      x: 1550,
      y: 1350,
      angle: 0,
      dir: 1,
      minX: 480,
      maxX: 3150,
      rig: polRig,
    };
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
    if (this.composer) {
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.paused || this.lobbyMode) return;
    if (this.orbitPointerId === null && (e.pointerType === 'touch' || e.button === 0 || e.button === 2)) {
      this.orbitPointerId = e.pointerId;
      this.mouseOrbitActive = true;
      this.lastMousePos = { x: e.clientX, y: e.clientY };
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.mouseOrbitActive || e.pointerId !== this.orbitPointerId || this.paused || this.lobbyMode) return;
    const dx = e.clientX - this.lastMousePos.x;
    const dy = e.clientY - this.lastMousePos.y;
    this.lastMousePos = { x: e.clientX, y: e.clientY };
    const sens = e.pointerType === 'touch' ? 0.008 : 0.0065;
    this.camYawOffset += dx * sens;
    this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset + dy * sens * 0.7, -0.3, 0.72);
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.pointerId === this.orbitPointerId) {
      this.orbitPointerId = null;
      this.mouseOrbitActive = false;
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.paused || this.lobbyMode) return;
    e.preventDefault();
    this.camZoomOffset = THREE.MathUtils.clamp(this.camZoomOffset + e.deltaY * 0.005, -2.0, 5.5);
  };

  private handleCanvasContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
    this.renderer.domElement.addEventListener('contextmenu', this.handleCanvasContextMenu);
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
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleCanvasContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    soundEngine.updateEngine(false, 0, 'matic', false, false);
    this.composer?.dispose();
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

      if (this.composer && !this.isSoftwareGl) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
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
    this.lobbyOrbitAngle += dt * (this.lobbyCinematic ? 0.36 : 0.28);
    this.lobbyCinematicTimer += dt;
    const px = to3DX(this.player.x);
    const pz = to3DZ(this.player.y);
    const py = groundHeightAt(this.player.x, this.player.y);

    this.playerBikeRig.root.position.set(px, py, pz);
    this.playerBikeRig.root.rotation.y = -this.player.angle;
    this.playerBikeRig.root.visible = true;

    this.updateTraffic(dt);
    this.updateNpcs(dt);
    this.syncVisuals3D(dt);

    if (this.lobbyCinematic) {
      const shotIdx = Math.floor(this.lobbyCinematicTimer / 5.5) % 4;
      const t = this.lobbyCinematicTimer;
      if (shotIdx === 0) {
        // Low-angle hero orbit showing front plate & USD fork
        const r = 4.2;
        _camTargetPos.set(px + Math.cos(t * 0.45) * r, py + 1.15, pz + Math.sin(t * 0.45) * r);
        _camLookAt.set(px, py + 0.8, pz);
      } else if (shotIdx === 1) {
        // Side rolling exhaust & wheel showcase
        const sweep = ((t % 5.5) / 5.5 - 0.5) * 4.5;
        _camTargetPos.set(px + sweep, py + 1.35, pz + 4.4);
        _camLookAt.set(px, py + 0.72, pz);
      } else if (shotIdx === 2) {
        // Rear 3/4 tail & license plate reveal
        _camTargetPos.set(px - 3.6, py + 1.55 + Math.sin(t * 0.9) * 0.25, pz - 2.4);
        _camLookAt.set(px + 0.6, py + 0.75, pz);
      } else {
        // Sweeping elevated town vista
        const r = 8.4;
        _camTargetPos.set(px + Math.cos(t * 0.35) * r, py + 4.4, pz + Math.sin(t * 0.35) * r);
        _camLookAt.set(px, py + 0.85, pz);
      }
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 3.8, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 3.8, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 3.8, dt);
      this.camera.lookAt(_camLookAt);
    } else {
      const radius = 5.4;
      this.camera.position.set(
        px + Math.cos(this.lobbyOrbitAngle) * radius,
        py + 2.35,
        pz + Math.sin(this.lobbyOrbitAngle) * radius
      );
      this.camera.lookAt(px, py + 0.9, pz);
    }
  }

  public setLobbyMode(active: boolean) {
    this.lobbyMode = active;
    if (!active) {
      this.lobbyCinematic = false;
      this.emitHud();
    } else {
      soundEngine.updateEngine(false, 0, 'matic', false, false);
    }
  }

  public setLobbyCinematic(enabled: boolean) {
    this.lobbyCinematic = enabled;
    this.lobbyCinematicTimer = 0;
  }

  public setPaused(p: boolean) {
    this.paused = p;
    if (p) {
      this.heldKeys.clear();
      this.justPressed.clear();
      this.moveAnalog = { x: 0, y: 0 };
      this.cameraAnalog = { x: 0, y: 0 };
      this.mouseOrbitActive = false;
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

  private consumeStamina(amount: number) {
    if (this.save.stamina > 0) {
      this.save.stamina = Math.max(0, this.save.stamina - amount);
    } else {
      // Stamina depleted: drains player HP!
      this.save.hp = Math.max(1, this.save.hp - Math.max(1, Math.round(amount * 0.45)));
      if (this.staminaDrainWarnTimer <= 0) {
        this.staminaDrainWarnTimer = 3.5;
        this.showNotification('Stamina habis! Darah mulai berkurang — istirahat di Rumah atau jajan Warung!', 3.2);
      }
    }
  }

  public triggerJump() {
    if (this.paused || this.lobbyMode) return;
    if (this.player.airHeight > 0.05) return;
    soundEngine.init();
    this.consumeStamina(this.player.isRiding ? 6 : 9);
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
    const qualityChanged = next.graphicsQuality !== this.settings.graphicsQuality;
    this.settings = { ...next };
    soundEngine.applySettings(next);
    if (!next.autoWeather) {
      this.weather = next.manualWeather;
    }
    if (qualityChanged) {
      this.rebuildPostProcessing();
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
    this.consumeStamina(10);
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
    this.save.stamina = Math.min(this.save.maxStamina, this.save.stamina + Math.round(amount * 0.9));
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(`${itemLabel} dinikmati! Darah +${amount} & Stamina pulih!`);
    this.emitHud();
    return true;
  }

  public sleepAtHome() {
    const wasNight = this.weather === 'MALAM' || this.weather === 'SENJA';
    this.save.hp = this.save.maxHp;
    this.save.stamina = this.save.maxStamina;
    this.weather = 'CERAH';
    this.weatherIndex = 0;
    this.weatherTimer = 0;
    if (!this.settings.autoWeather) {
      this.settings.manualWeather = 'CERAH';
    }
    soundEngine.playQuestComplete();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(
      wasNight
        ? 'Tidur nyenyak! Malam berganti Siang Cerah · Darah & Stamina 100%.'
        : 'Istirahat di Rumah selesai! Darah & Stamina penuh 100%.',
      5
    );
    this.emitHud();
  }

  public buyAndEquipHelmet(helmetId: string): boolean {
    const helmet = getHelmetById(helmetId);
    if (this.save.ownedHelmetIds.includes(helmetId)) {
      this.save.activeHelmetId = helmetId;
      this.rebuildPlayerBikeMesh(true);
      soundEngine.playUiClick();
      persistSaveState(this.save);
      this.callbacks.onSaveChanged({ ...this.save });
      this.showNotification(`Helm dipakai: ${helmet.name}`);
      this.emitHud();
      return true;
    }
    if (this.save.money < helmet.price) {
      this.showNotification('Duit tidak cukup untuk membeli helm ini!');
      return false;
    }
    this.save.money -= helmet.price;
    this.save.ownedHelmetIds = [...this.save.ownedHelmetIds, helmetId];
    this.save.activeHelmetId = helmetId;
    this.rebuildPlayerBikeMesh(true);
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(`Helm baru dibeli & dipakai: ${helmet.name}!`);
    this.emitHud();
    return true;
  }

  public updatePlate(plateText: string, plateStyle: PlateStyle) {
    const clean = plateText.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 11) || 'B 4412 EDC';
    this.save.plateText = clean;
    this.save.plateStyle = plateStyle;
    this.rebuildPlayerBikeMesh(true);
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(`Plat Depan & Belakang diperbarui: ${clean}`);
    this.emitHud();
  }

  public setBikeSticker(bikeId: string, sticker: BikeStickerConfig | null) {
    const nextStickers = { ...(this.save.bikeStickers ?? {}) };
    if (sticker) {
      nextStickers[bikeId] = sticker;
    } else {
      delete nextStickers[bikeId];
    }
    this.save.bikeStickers = nextStickers;
    this.rebuildPlayerBikeMesh(true);
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(sticker ? 'Stiker / Livery berhasil ditempel ke motor!' : 'Stiker motor dilepas.');
    this.emitHud();
  }

  public payPoliceFine(): boolean {
    if (this.save.money < POLICE_FINE_AMOUNT) {
      this.showNotification(`Duit kurang dari ${formatRupiah(POLICE_FINE_AMOUNT)}!`);
      return false;
    }
    this.save.money -= POLICE_FINE_AMOUNT;
    this.policeAlert = 0;
    this.policeTicketCooldown = 14;
    this.player.speed = 0;
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(`Denda tilang ${formatRupiah(POLICE_FINE_AMOUNT)} dibayar. Jangan kebut di jalan umum!`);
    this.emitHud();
    return true;
  }

  public surrenderBikeToPolice() {
    const takenId = this.save.activeBikeId;
    const takenBike = getBikeById(takenId);
    if (!this.save.impoundedBikeIds.includes(takenId)) {
      this.save.impoundedBikeIds = [...this.save.impoundedBikeIds, takenId];
    }
    const remaining = this.save.ownedBikeIds.filter((id) => id !== takenId);
    this.save.ownedBikeIds = remaining.length > 0 ? remaining : ['mio_m3'];
    if (remaining.length === 0 && !this.save.ownedBikeIds.includes('mio_m3')) {
      this.save.ownedBikeIds = ['mio_m3'];
    }
    this.save.activeBikeId = this.save.ownedBikeIds[0];
    this.policeAlert = 0;
    this.policeTicketCooldown = 14;
    this.player.speed = 0;
    this.player.isRiding = remaining.length > 0;
    this.rebuildPlayerBikeMesh(true);
    soundEngine.playHurt();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    this.showNotification(
      `${takenBike.brand} ${takenBike.name} disita ke Pos Polisi! Tebus Rp 190.000 di Pos Polisi.`,
      6
    );
    this.emitHud();
  }

  public releaseImpoundedBike(bikeId: string): boolean {
    if (this.save.money < POLICE_FINE_AMOUNT) {
      this.showNotification(`Duit kurang! Butuh ${formatRupiah(POLICE_FINE_AMOUNT)} untuk tebus motor.`);
      return false;
    }
    this.save.money -= POLICE_FINE_AMOUNT;
    this.save.impoundedBikeIds = this.save.impoundedBikeIds.filter((id) => id !== bikeId);
    if (!this.save.ownedBikeIds.includes(bikeId)) {
      this.save.ownedBikeIds = [...this.save.ownedBikeIds, bikeId];
    }
    this.save.activeBikeId = bikeId;
    this.player.isRiding = true;
    this.rebuildPlayerBikeMesh(true);
    soundEngine.playCashOrUpgrade();
    persistSaveState(this.save);
    this.callbacks.onSaveChanged({ ...this.save });
    const b = getBikeById(bikeId);
    this.showNotification(`${b.brand} ${b.name} berhasil ditebus dari Pos Polisi!`);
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

    // Atmosphere, SkyDome, Clouds, Stars & Lighting smoothly damped
    let targetTopSky = 0x0284c7;
    let targetHorizonSky = 0xbae6fd;
    let targetCloudHex = 0xffffff;
    let targetFog = 0x93c5fd;
    let fogDensity = 0.0036;
    let sunIntensity = 1.95;
    let sunHex = 0xfffbeb;
    let hemiIntensity = 0.84;
    let cloudCover = 0.42;
    let starStrength = 0.0;
    let sunOffX = 38;
    let sunOffY = 66;
    let sunOffZ = 28;
    let headlightOn = false;

    if (this.weather === 'SENJA') {
      targetTopSky = 0x4c1d95;
      targetHorizonSky = 0xf97316;
      targetCloudHex = 0xfdba74;
      targetFog = 0xfb923c;
      fogDensity = 0.0048;
      sunIntensity = 1.65;
      sunHex = 0xfb923c;
      hemiIntensity = 0.68;
      cloudCover = 0.48;
      sunOffX = -64;
      sunOffY = 22;
      sunOffZ = 34;
      headlightOn = true;
    } else if (this.weather === 'MALAM') {
      targetTopSky = 0x020617;
      targetHorizonSky = 0x0f172a;
      targetCloudHex = 0x1e293b;
      targetFog = 0x0b1220;
      fogDensity = 0.0066;
      sunIntensity = 0.52;
      sunHex = 0x93c5fd;
      hemiIntensity = 0.42;
      cloudCover = 0.25;
      starStrength = 1.0;
      sunOffX = -28;
      sunOffY = 58;
      sunOffZ = -24;
      headlightOn = true;
    } else if (this.weather === 'MENDUNG') {
      targetTopSky = 0x475569;
      targetHorizonSky = 0x94a3b8;
      targetCloudHex = 0xcbd5e1;
      targetFog = 0x94a3b8;
      fogDensity = 0.0056;
      sunIntensity = 0.95;
      sunHex = 0xe2e8f0;
      hemiIntensity = 0.72;
      cloudCover = 0.85;
    } else if (this.weather === 'HUJAN') {
      targetTopSky = 0x1e293b;
      targetHorizonSky = 0x475569;
      targetCloudHex = 0x64748b;
      targetFog = 0x475569;
      fogDensity = 0.0074;
      sunIntensity = 0.75 + this.lightningFlash * 2.4;
      sunHex = this.lightningFlash > 0.2 ? 0xffffff : 0xcbd5e1;
      hemiIntensity = 0.56;
      cloudCover = 0.95;
      headlightOn = true;
    }

    _skyTopColor.setHex(targetTopSky);
    _skyColor.setHex(targetHorizonSky);
    _fogColor.setHex(targetFog);
    _sunColor.setHex(sunHex);
    (this.scene.background as THREE.Color).lerp(_skyColor, Math.min(1, dt * 2.5));
    (this.skyDomeMat.uniforms.uTopColor.value as THREE.Color).lerp(_skyTopColor, Math.min(1, dt * 2.5));
    (this.skyDomeMat.uniforms.uHorizonColor.value as THREE.Color).lerp(_skyColor, Math.min(1, dt * 2.5));
    (this.skyDomeMat.uniforms.uCloudColor.value as THREE.Color).setHex(targetCloudHex);
    (this.skyDomeMat.uniforms.uSunColor.value as THREE.Color).lerp(_sunColor, Math.min(1, dt * 4));
    this.skyDomeMat.uniforms.uCloudCover.value = THREE.MathUtils.damp(this.skyDomeMat.uniforms.uCloudCover.value, cloudCover, 2.2, dt);
    this.skyDomeMat.uniforms.uStarStrength.value = THREE.MathUtils.damp(this.skyDomeMat.uniforms.uStarStrength.value, starStrength, 2.2, dt);
    this.skyDomeMat.uniforms.uTime.value += dt;

    this.sunOffset.x = THREE.MathUtils.damp(this.sunOffset.x, sunOffX, 2.0, dt);
    this.sunOffset.y = THREE.MathUtils.damp(this.sunOffset.y, sunOffY, 2.0, dt);
    this.sunOffset.z = THREE.MathUtils.damp(this.sunOffset.z, sunOffZ, 2.0, dt);
    (this.skyDomeMat.uniforms.uSunDir.value as THREE.Vector3).copy(this.sunOffset).normalize();

    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.lerp(_fogColor, Math.min(1, dt * 2.5));
    fog.density = THREE.MathUtils.damp(fog.density, fogDensity, 3, dt);

    this.sunLight.color.lerp(_sunColor, Math.min(1, dt * 4));
    this.sunLight.intensity = THREE.MathUtils.damp(this.sunLight.intensity, sunIntensity, 4, dt);
    this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, hemiIntensity, 3, dt);

    // Wet asphalt mirror-sheen during HUJAN
    const rainRoadRough = this.weather === 'HUJAN' ? 0.16 : null;
    const targetEnv = this.weather === 'HUJAN' ? 1.85 : 1.0;
    for (const r of this.roadMaterials) {
      const targetR = rainRoadRough ?? r.baseRoughness;
      r.mat.roughness = THREE.MathUtils.damp(r.mat.roughness, targetR, 3, dt);
      r.mat.envMapIntensity = THREE.MathUtils.damp(r.mat.envMapIntensity, targetEnv, 3, dt);
    }

    // Building windows glow warmly at Senja / Malam / Hujan
    const targetLampFactor = headlightOn ? (this.weather === 'MALAM' ? 1.0 : 0.8) : 0.0;
    this.lampGlowFactor = THREE.MathUtils.damp(this.lampGlowFactor, targetLampFactor, 3.2, dt);

    const winGlow = headlightOn ? 1.48 : 0.06;
    for (const wMat of this.buildingWallMats) {
      wMat.emissiveIntensity = THREE.MathUtils.damp(wMat.emissiveIntensity, winGlow, 3, dt);
    }

    this.bikeSpotLight.intensity = headlightOn && this.player.isRiding ? 5.8 : 0;
    this.playerBikeRig.headlightBeam.visible = headlightOn && this.player.isRiding;

    const lampOn = 0.12 + this.lampGlowFactor * 2.75;
    const haloOpacity = this.lampGlowFactor * 0.34;
    const coneOpacity = this.lampGlowFactor * 0.085;
    for (let i = 0; i < this.lampBulbs.length; i++) {
      const mat = this.lampBulbs[i].material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = lampOn;
      if (this.lampHalos[i]) {
        const hMat = this.lampHalos[i].material as THREE.MeshBasicMaterial;
        hMat.opacity = haloOpacity;
      }
      if (this.lampCones[i]) {
        const cMat = this.lampCones[i].material as THREE.MeshBasicMaterial;
        cMat.opacity = coneOpacity;
      }
    }

    // All Warga House Porch Lamps & Street Cart Lights turn on warmly at night/dusk/rain
    const wargaIntensity = 0.12 + this.lampGlowFactor * 2.4;
    for (const wMat of this.wargaLampMats) {
      wMat.emissiveIntensity = wargaIntensity;
    }
    const wargaHaloOpacity = this.lampGlowFactor * 0.28;
    for (const wh of this.wargaLampHalos) {
      (wh.material as THREE.MeshBasicMaterial).opacity = wargaHaloOpacity;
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

    if (this.staminaDrainWarnTimer > 0) this.staminaDrainWarnTimer -= dt;
    if (this.policeTicketCooldown > 0) this.policeTicketCooldown -= dt;

    const helmet = getHelmetById(this.save.activeHelmetId);
    const staminaRegenRate = 9.5 + helmet.staminaRegenBonus;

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

      // Stamina drains slightly on high-speed/offroad/NOS riding; regenerates slowly when cruising/idle
      if (boosting || surface === 'mud' || Math.abs(this.player.speed) > maxPxSpeed * 0.82) {
        this.consumeStamina((boosting ? 4.8 : 2.6) * dt);
      } else {
        this.save.stamina = Math.min(this.save.maxStamina, this.save.stamina + staminaRegenRate * 0.6 * dt);
      }

      // Police Illegal-Racing Radar Check (Polisi Tilang Balap Liar)
      const speedKmh = Math.round((Math.abs(this.player.speed) / (210 + stats.topSpeed * 2.35)) * stats.topSpeed * (boosting ? 1.2 : 1));
      const nearPolice = this.policePatrol && Math.hypot(this.player.x - this.policePatrol.x, this.player.y - this.policePatrol.y) < 380;
      const nearBoulevard = this.player.y > 1200 && this.player.y < 1460;
      if (!this.raceState && this.policeTicketCooldown <= 0 && speedKmh > 115 && (nearBoulevard || nearPolice || speedKmh > 138)) {
        const gainRate = nearPolice ? 42 : 22;
        this.policeAlert = Math.min(100, this.policeAlert + gainRate * dt);
        if (this.policeAlert >= 100) {
          this.policeAlert = 0;
          this.policeTicketCooldown = 14;
          this.player.speed = 0;
          this.player.vx = 0;
          this.player.vy = 0;
          soundEngine.playHorn();
          this.callbacks.onOpenPoliceTicket(this.save.activeBikeId);
          return;
        }
      } else {
        this.policeAlert = Math.max(0, this.policeAlert - 18 * dt);
      }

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
      this.policeAlert = Math.max(0, this.policeAlert - 30 * dt);

      let keyX = 0;
      let keyY = 0;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) keyY -= 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) keyY += 1;
      if (left) keyX -= 1;
      if (right) keyX += 1;

      const hasAnalogWalk = Math.hypot(this.moveAnalog.x, this.moveAnalog.y) > 0.16;
      const walkSpeed = 195;

      if (hasAnalogWalk) {
        // GTA-style on-foot movement: single analog rotates & walks relative to current 360 camera, and camera swings behind automatically!
        const forwardAng = this.player.angle + this.camYawOffset;
        const fwdInput = -this.moveAnalog.y;
        const sideInput = this.moveAnalog.x;
        const wx = Math.cos(forwardAng) * fwdInput - Math.sin(forwardAng) * sideInput;
        const wy = Math.sin(forwardAng) * fwdInput + Math.cos(forwardAng) * sideInput;
        const mag = Math.min(1, Math.hypot(this.moveAnalog.x, this.moveAnalog.y));
        const len = Math.max(0.001, Math.hypot(wx, wy));
        const normX = wx / len;
        const normY = wy / len;

        const targetAngle = Math.atan2(normY, normX);
        let diff = targetAngle - this.player.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.player.angle += diff * Math.min(1, dt * 10);

        // Smoothly pull 360 camera behind the direction of movement when turning with left analog
        this.camYawOffset = THREE.MathUtils.damp(this.camYawOffset, 0, 2.4, dt);

        this.player.walkPhase += dt * 11 * mag;
        this.moveWithBuildingCollisions(normX * walkSpeed * mag * dt, normY * walkSpeed * mag * dt, 12);
        this.player.speed = walkSpeed * mag;
        if (mag > 0.65) {
          this.consumeStamina(4.2 * dt);
        }
      } else {
        const len = Math.hypot(keyX, keyY);
        if (len > 0) {
          // On PC WASD, also move smoothly relative to camera yaw if mouse-orbited
          const forwardAng = this.player.angle + this.camYawOffset;
          const fwdInput = -keyY / len;
          const sideInput = keyX / len;
          const wx = Math.cos(forwardAng) * fwdInput - Math.sin(forwardAng) * sideInput;
          const wy = Math.sin(forwardAng) * fwdInput + Math.cos(forwardAng) * sideInput;
          const targetAngle = Math.atan2(wy, wx);
          let diff = targetAngle - this.player.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.player.angle += diff * Math.min(1, dt * 10);
          if (!this.mouseOrbitActive) {
            this.camYawOffset = THREE.MathUtils.damp(this.camYawOffset, 0, 2.2, dt);
          }
          this.player.walkPhase += dt * 11;
          this.moveWithBuildingCollisions(wx * walkSpeed * dt, wy * walkSpeed * dt, 12);
          this.player.speed = walkSpeed;
          this.consumeStamina(3.5 * dt);
        } else {
          this.player.speed = 0;
          this.save.stamina = Math.min(this.save.maxStamina, this.save.stamina + staminaRegenRate * dt);
        }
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

    if (this.policePatrol) {
      const p = this.policePatrol;
      p.x += p.dir * 165 * dt;
      if (p.x >= p.maxX) {
        p.x = p.maxX;
        p.dir = -1;
        p.angle = Math.PI;
      } else if (p.x <= p.minX) {
        p.x = p.minX;
        p.dir = 1;
        p.angle = 0;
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
            const helmet = getHelmetById(this.save.activeHelmetId);
            const baseDmg = this.player.isRiding ? Math.ceil(e.attackPower * 0.5) : e.attackPower;
            const dmg = Math.max(2, Math.round(baseDmg * (1 - helmet.damageReduction)));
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

    // Sun shadow follows player smoothly along dynamic sunOffset
    this.sunLight.position.set(px + this.sunOffset.x, this.sunOffset.y, pz + this.sunOffset.z);
    this.sunLight.target.position.set(px, py, pz);

    // Animate ocean & lake water ripples
    if (this.waterNormalTex) {
      this.waterNormalTex.offset.x = (this.waterNormalTex.offset.x + dt * 0.035) % 1;
      this.waterNormalTex.offset.y = (this.waterNormalTex.offset.y + dt * 0.022) % 1;
    }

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

    // Police Patrol Bike + Siren Blink
    if (this.policePatrol) {
      const p = this.policePatrol;
      p.rig.root.position.set(to3DX(p.x), groundHeightAt(p.x, p.y), to3DZ(p.y));
      p.rig.root.rotation.y = -p.angle;
      p.rig.frontWheel.rotation.z -= dt * 16;
      p.rig.rearWheel.rotation.z -= dt * 16;
      const flash = Math.sin(tNow * 4.5) > 0;
      (p.rig.sirenRed.material as THREE.MeshStandardMaterial).emissiveIntensity = flash ? 2.4 : 0.2;
      (p.rig.sirenBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = flash ? 0.2 : 2.4;
    }

    // Keep sky dome centered on player so horizon never clips
    this.skyDomeMesh.position.set(px, 0, pz);

    // Dynamic 8-PointLight Pool: snaps seamlessly to closest street lamps & warga houses at night/dusk/rain
    const lightPoolSize = this.dynamicPointLights.length;
    if (this.lampGlowFactor <= 0.02) {
      for (let k = 0; k < lightPoolSize; k++) {
        this.dynamicPointLights[k].intensity = 0;
      }
    } else {
      for (let k = 0; k < lightPoolSize; k++) {
        this.closestLightIndices[k] = -1;
        this.closestLightDists[k] = Infinity;
      }
      for (let i = 0; i < this.lightAnchors.length; i++) {
        const a = this.lightAnchors[i];
        const dx = a.x - px;
        const dz = a.z - pz;
        const distSq = dx * dx + dz * dz;
        if (distSq > 6400) continue; // > 80m away
        // Insert into small 8-slot sorted buffer (zero allocations)
        let worstSlot = 0;
        for (let k = 1; k < lightPoolSize; k++) {
          if (this.closestLightDists[k] > this.closestLightDists[worstSlot]) {
            worstSlot = k;
          }
        }
        if (distSq < this.closestLightDists[worstSlot]) {
          this.closestLightDists[worstSlot] = distSq;
          this.closestLightIndices[worstSlot] = i;
        }
      }
      for (let k = 0; k < lightPoolSize; k++) {
        const pt = this.dynamicPointLights[k];
        const idx = this.closestLightIndices[k];
        if (idx >= 0) {
          const anchor = this.lightAnchors[idx];
          pt.position.set(anchor.x, anchor.y, anchor.z);
          pt.intensity = this.lampGlowFactor * anchor.maxIntensity;
        } else {
          pt.intensity = 0;
        }
      }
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
      // High Tactical Angled Camera (also responds to camera analog yaw & PC wheel zoom)
      const tacticalDist = 16 + this.camZoomOffset;
      const yaw = Math.PI / 2 + this.camYawOffset;
      _camTargetPos.set(px + Math.cos(yaw) * tacticalDist + sx, py + 24 + this.camPitchOffset * 8 + this.camZoomOffset * 1.1, pz + Math.sin(yaw) * tacticalDist + sy);
      _camLookAt.set(px, py + 1, pz);
    } else {
      // Smooth 3rd-Person Chase Camera behind player angle + transparent camera analog / mouse orbit / wheel zoom
      const baseDist = this.player.isRiding ? (this.cameraMode === 1 ? 10.5 : 6.8) : 5.4;
      const backDist = Math.max(3.2, baseDist + this.camZoomOffset);
      const height = (this.player.isRiding ? (this.cameraMode === 1 ? 5.2 : 3.2) : 2.8) + this.camPitchOffset * 4.5 + this.camZoomOffset * 0.25;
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

  private getNearbyFacility(): FacilityType | null {
    if (Math.hypot(this.player.x - 2090, this.player.y - 1140) < 120) return 'GARAGE';
    if (Math.hypot(this.player.x - 935, this.player.y - 1150) < 110) return 'WARUNG';
    if (Math.hypot(this.player.x - 520, this.player.y - 440) < 120) return 'RACE';
    if (Math.hypot(this.player.x - 3730, this.player.y - 890) < 120) return 'RACE';
    if (Math.hypot(this.player.x - 860, this.player.y - 2940) < 120) return 'RACE';
    if (Math.hypot(this.player.x - 980, this.player.y - 1690) < 110) return 'CLINIC';
    if (Math.hypot(this.player.x - 2460, this.player.y - 1920) < 115) return 'HELMET_SHOP';
    if (Math.hypot(this.player.x - 1540, this.player.y - 1930) < 115) return 'HOME';
    if (Math.hypot(this.player.x - 1550, this.player.y - 1255) < 110) return 'POLICE';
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
    else if (nearbyFacility === 'RACE') nearbyPrompt = '[E] Daftar Balap Drag / Reli / Sawit';
    else if (nearbyFacility === 'CLINIC') nearbyPrompt = '[E] Pulihkan Darah di Puskesmas';
    else if (nearbyFacility === 'HELMET_SHOP') nearbyPrompt = '[E] Beli & Pakai Helm di Toko Helm';
    else if (nearbyFacility === 'HOME') nearbyPrompt = '[E] Masuk Rumah (Tidur Siang & Pulihkan Stamina)';
    else if (nearbyFacility === 'POLICE') nearbyPrompt = '[E] Pos Polisi (Tebus Motor Sitaan)';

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
      hp: Math.round(this.save.hp),
      maxHp: this.save.maxHp,
      stamina: Math.round(this.save.stamina),
      maxStamina: this.save.maxStamina,
      speedKmh,
      nitro: Math.round(this.player.nitro),
      policeAlert: Math.round(this.policeAlert),
      isRiding: this.player.isRiding,
      onOffroad: surface === 'dirt' || surface === 'grass',
      onMud: surface === 'mud',
      weather: this.weather,
      zoneName: this.getCurrentZoneName(),
      activeBike: bike,
      activeHelmet: getHelmetById(this.save.activeHelmetId),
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
