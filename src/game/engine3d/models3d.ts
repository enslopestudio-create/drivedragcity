import * as THREE from 'three';
import { BikeSpec, Building, HelmetSpec, PlateStyle } from '../types';
import {
  createLicensePlateTexture,
  createPalmBarkTexture,
  createRoofTexture,
  createSignTexture,
  createWallNormalMap,
  createWallTexture,
} from './textures';

export interface BikeRig3D {
  root: THREE.Group;
  leanGroup: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  forkGroup: THREE.Group;
  nosFlame: THREE.Mesh;
  headlightGlow: THREE.Mesh;
  headlightBeam: THREE.Mesh;
  riderGroup: THREE.Group | null;
}

export interface PoliceBikeRig3D extends BikeRig3D {
  sirenRed: THREE.Mesh;
  sirenBlue: THREE.Mesh;
}

export interface BikeBuildOptions {
  plateText?: string;
  plateStyle?: PlateStyle;
  helmet?: HelmetSpec;
  stickerUrl?: string;
  stickerPlacement?: 'body' | 'tank' | 'full';
  maxAnisotropy?: number;
}

export interface CharacterRig3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  umbrella: THREE.Group;
  questMarker: THREE.Mesh | null;
  windupRing: THREE.Mesh | null;
  hpBarBg: THREE.Mesh | null;
  hpBarFill: THREE.Mesh | null;
}

// Shared cached procedural textures (saves GPU RAM on mobile WebGL)
let cachedPalmBarkTex: THREE.CanvasTexture | null = null;
function getPalmBarkTexture(maxAniso: number): THREE.CanvasTexture {
  if (!cachedPalmBarkTex) {
    cachedPalmBarkTex = createPalmBarkTexture(maxAniso);
  }
  return cachedPalmBarkTex;
}

let cachedWallNormalTex: THREE.DataTexture | null = null;
function getWallNormalTexture(maxAniso: number): THREE.DataTexture {
  if (!cachedWallNormalTex) {
    cachedWallNormalTex = createWallNormalMap(maxAniso);
  }
  return cachedWallNormalTex;
}

const cachedWallTexMap = new Map<string, { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture }>();
function getCachedWallTextures(wallColor: string, maxAniso: number) {
  let entry = cachedWallTexMap.get(wallColor);
  if (!entry) {
    entry = createWallTexture(wallColor, maxAniso);
    cachedWallTexMap.set(wallColor, entry);
  }
  return entry;
}

const cachedRoofTexMap = new Map<string, THREE.CanvasTexture>();
function getCachedRoofTexture(roofColor: string, maxAniso: number) {
  let tex = cachedRoofTexMap.get(roofColor);
  if (!tex) {
    tex = createRoofTexture(roofColor, maxAniso);
    cachedRoofTexMap.set(roofColor, tex);
  }
  return tex;
}

function makeWheel(
  radius: number,
  width: number,
  rimColor: number,
  caliperColor: number,
  isKnobby: boolean,
  isSpokeWheel: boolean
): THREE.Group {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x101318,
    roughness: 0.86,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: rimColor,
    roughness: 0.16,
    metalness: 0.92,
    clearcoat: 0.6,
    anisotropy: 0.5,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.22,
    metalness: 0.94,
  });

  // High-resolution tire carcass
  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.74, radius * 0.255, 20, 36),
    tireMat
  );
  tire.castShadow = true;
  wheel.add(tire);

  // Inner alloy wheel barrel + rim lip stripe
  const rimRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.53, radius * 0.048, 12, 32),
    rimMat
  );
  wheel.add(rimRing);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, width * 0.74, 16),
    rimMat
  );
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);

  // Split Y-spokes or wire spokes
  const spokeCount = isSpokeWheel ? 12 : 6;
  for (let i = 0; i < spokeCount; i++) {
    const ang = (i * Math.PI * 2) / spokeCount;
    if (isSpokeWheel) {
      const spoke = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.008, radius * 0.52, 6),
        rimMat
      );
      spoke.position.set(Math.cos(ang) * radius * 0.34, Math.sin(ang) * radius * 0.34, (i % 2 === 0 ? 1 : -1) * 0.028);
      spoke.rotation.z = ang + Math.PI / 2 + 0.18;
      wheel.add(spoke);
    } else {
      for (const branch of [-0.14, 0.14]) {
        const spoke = new THREE.Mesh(
          new THREE.BoxGeometry(radius * 0.44, 0.028, width * 0.2),
          rimMat
        );
        const a = ang + branch;
        spoke.position.set(Math.cos(a) * radius * 0.33, Math.sin(a) * radius * 0.33, 0);
        spoke.rotation.z = a;
        wheel.add(spoke);
      }
    }
  }

  // Drilled Stainless Steel Brake Rotor + Inner Carrier
  const rotorCarrier = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.28, radius * 0.28, 0.022, 18),
    new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.88 })
  );
  rotorCarrier.rotation.x = Math.PI / 2;
  rotorCarrier.position.z = width * 0.4;
  wheel.add(rotorCarrier);

  const brakeDisc = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.27, radius * 0.45, 28),
    discMat
  );
  brakeDisc.position.z = width * 0.42;
  wheel.add(brakeDisc);
  const brakeDiscBack = brakeDisc.clone();
  brakeDiscBack.rotation.y = Math.PI;
  brakeDiscBack.position.z = width * 0.4;
  wheel.add(brakeDiscBack);

  // Brembo-style multi-piston brake caliper
  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(radius * 0.22, radius * 0.3, 0.075),
    new THREE.MeshPhysicalMaterial({ color: caliperColor, roughness: 0.22, metalness: 0.65, clearcoat: 0.8 })
  );
  caliper.position.set(-radius * 0.36, radius * 0.15, width * 0.43);
  wheel.add(caliper);

  // Knobby trail/offroad tire blocks
  if (isKnobby) {
    const studGeo = new THREE.BoxGeometry(0.072, 0.052, width * 0.94);
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const stud = new THREE.Mesh(studGeo, tireMat);
      stud.position.set(Math.cos(ang) * radius * 0.99, Math.sin(ang) * radius * 0.99, 0);
      stud.rotation.z = ang + Math.PI / 2;
      wheel.add(stud);
    }
  }

  return wheel;
}

function buildHelmetMesh(helmet?: HelmetSpec): THREE.Group {
  const group = new THREE.Group();
  const shellHex = helmet?.color ?? '#F59E0B';
  const accentHex = helmet?.accentColor ?? '#1E293B';
  const visorHex = helmet?.visorColor ?? '#020617';
  const style = helmet?.style ?? 'halfface';

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(shellHex),
    roughness: 0.12,
    metalness: 0.32,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(accentHex),
    roughness: 0.26,
    metalness: 0.55,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(visorHex),
    roughness: 0.04,
    metalness: 0.78,
    clearcoat: 1.0,
    iridescence: style === 'motogp' || style === 'fullface' ? 0.65 : 0.2,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });

  // Sculpted aerodynamic shell
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.188, 22, 18), shellMat);
  shell.scale.set(1.08, 1.0, 0.94);
  shell.castShadow = true;
  group.add(shell);

  // Dual aero top vents & racing stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.065), accentMat);
  stripe.position.set(-0.02, 0.165, 0);
  group.add(stripe);

  if (style === 'fullface' || style === 'motogp') {
    const chin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.155, 0.12, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9), shellMat);
    chin.rotation.y = Math.PI / 2;
    chin.position.set(0.08, -0.095, 0);
    group.add(chin);
  }

  // Curved polycarbonate visor shield
  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(
      0.192,
      0.192,
      style === 'halfface' ? 0.115 : 0.095,
      18,
      1,
      true,
      -Math.PI * 0.36,
      Math.PI * 0.72
    ),
    visorMat
  );
  visor.rotation.y = Math.PI / 2;
  visor.position.set(0.02, 0.012, 0);
  group.add(visor);

  if (style === 'cross') {
    const peak = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.23), accentMat);
    peak.position.set(0.17, 0.145, 0);
    peak.rotation.z = -0.2;
    group.add(peak);

    const chinMx = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.095, 0.21), accentMat);
    chinMx.position.set(0.13, -0.09, 0);
    group.add(chinMx);
  } else if (style === 'motogp') {
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.22), accentMat);
    spoiler.position.set(-0.185, 0.105, 0);
    spoiler.rotation.z = 0.28;
    group.add(spoiler);
  }

  return group;
}

export function createMotorcycle3D(
  bike: BikeSpec,
  withRider: boolean,
  shadowTex: THREE.Texture,
  options?: BikeBuildOptions
): BikeRig3D {
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  const isOffroad = bike.category === 'OFFROAD';
  const isMatic = bike.category === 'MATIC';
  const isBebek = bike.category === 'BEBEK';
  const isHyper = bike.category === 'HYPER';
  const isSport = bike.category === 'SPORT';

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bike.color),
    roughness: 0.14,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bike.accentColor),
    roughness: 0.26,
    metalness: 0.55,
    clearcoat: 0.55,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: 0xe5e7eb,
    roughness: 0.1,
    metalness: 0.96,
    anisotropy: 0.65,
  });
  const goldForkMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    roughness: 0.16,
    metalness: 0.9,
    anisotropy: 0.7,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x161e2e,
    roughness: 0.46,
    metalness: 0.76,
  });
  const carbonMat = new THREE.MeshPhysicalMaterial({
    color: 0x111827,
    roughness: 0.34,
    metalness: 0.35,
    clearcoat: 0.75,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x141418,
    roughness: 0.84,
    metalness: 0.06,
  });

  // Ground contact shadow
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 1.45),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.6, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const wheelRadius = isOffroad ? 0.44 : isMatic ? 0.33 : isBebek ? 0.36 : 0.39;
  const wheelWidth = isHyper ? 0.28 : isSport ? 0.24 : 0.19;
  const rimHex = isHyper || isSport ? 0xd4af37 : isOffroad ? 0x1e293b : 0xdbeafe;
  const caliperColor = isHyper || isSport ? 0xef4444 : 0xf59e0b;

  // Rear wheel + sculpted swingarm + coil suspension
  const rearWheel = makeWheel(wheelRadius, wheelWidth, rimHex, caliperColor, isOffroad, isOffroad || isBebek);
  rearWheel.position.set(-0.79, wheelRadius, 0);
  leanGroup.add(rearWheel);

  for (const s of [-0.135, 0.135]) {
    const swingarm = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.072, 0.048),
      isSport || isHyper ? chromeMat : darkMetalMat
    );
    swingarm.position.set(-0.46, wheelRadius + 0.02, s);
    swingarm.rotation.z = -0.06;
    leanGroup.add(swingarm);
  }

  // Rear spring shock(s) with visible coil rings
  const shockPositions = isMatic || isBebek ? [-0.145, 0.145] : [0];
  for (const sz of shockPositions) {
    const shockCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.34, 8),
      chromeMat
    );
    shockCore.position.set(-0.46, wheelRadius + 0.24, sz);
    shockCore.rotation.z = 0.44;
    leanGroup.add(shockCore);

    const springMat = new THREE.MeshStandardMaterial({
      color: isOffroad || isSport ? 0xfacc15 : 0xef4444,
      roughness: 0.28,
      metalness: 0.5,
    });
    for (let c = -2; c <= 2; c++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.01, 6, 12), springMat);
      coil.position.set(-0.46 - c * 0.022, wheelRadius + 0.24 + c * 0.045, sz);
      coil.rotation.x = Math.PI / 2;
      coil.rotation.y = 0.44;
      leanGroup.add(coil);
    }
  }

  // Front fork assembly + triple clamp
  const forkGroup = new THREE.Group();
  forkGroup.position.set(0.76, wheelRadius, 0);
  leanGroup.add(forkGroup);

  const frontWheel = makeWheel(wheelRadius, wheelWidth * 0.9, rimHex, caliperColor, isOffroad, isOffroad || isBebek);
  forkGroup.add(frontWheel);

  const forkHeight = isOffroad ? 0.98 : isMatic ? 0.74 : 0.8;
  const upperForkMat = isSport || isHyper || isOffroad ? goldForkMat : darkMetalMat;
  for (const side of [-0.135, 0.135]) {
    const lowerTube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, forkHeight * 0.56, 12), chromeMat);
    lowerTube.position.set(-0.04, forkHeight * 0.25, side);
    lowerTube.rotation.z = 0.29;
    forkGroup.add(lowerTube);

    const upperUsd = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, forkHeight * 0.52, 12), upperForkMat);
    upperUsd.position.set(-0.14, forkHeight * 0.68, side);
    upperUsd.rotation.z = 0.29;
    forkGroup.add(upperUsd);
  }
  const tripleClamp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.32), darkMetalMat);
  tripleClamp.position.set(-0.18, forkHeight * 0.82, 0);
  forkGroup.add(tripleClamp);

  // Sculpted front mudguard
  const fender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.19, 14, 1, false, -0.4, 1.5),
    bodyMat
  );
  fender.rotation.x = Math.PI / 2;
  fender.position.set(isOffroad ? 0.05 : 0.01, isOffroad ? 0.44 : 0.16, 0);
  fender.rotation.z = isOffroad ? -0.35 : 0.05;
  forkGroup.add(fender);

  // Handlebar, grips, brake/clutch levers & mirrors
  const barWidth = isOffroad ? 0.82 : isSport || isHyper ? 0.56 : 0.66;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, barWidth, 12), chromeMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(-0.2, forkHeight * 0.9, 0);
  forkGroup.add(bar);

  for (const s of [-1, 1]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 12), seatMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(-0.2, forkHeight * 0.9, s * (barWidth * 0.44));
    forkGroup.add(grip);

    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 0.11), chromeMat);
    lever.position.set(-0.14, forkHeight * 0.88, s * (barWidth * 0.39));
    lever.rotation.y = s * 0.22;
    forkGroup.add(lever);

    if (!isOffroad) {
      const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), darkMetalMat);
      mirrorStem.position.set(-0.18, forkHeight * 0.99, s * (barWidth * 0.34));
      forkGroup.add(mirrorStem);
      const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.072, 0.12), carbonMat);
      mirrorHead.position.set(-0.2, forkHeight * 1.07, s * (barWidth * 0.37));
      forkGroup.add(mirrorHead);
    }
  }

  // TFT Digital Speedometer Cluster
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 0.068, 0.17),
    new THREE.MeshStandardMaterial({ color: 0x09101d, emissive: 0x38bdf8, emissiveIntensity: 0.75, roughness: 0.2 })
  );
  dash.position.set(-0.12, forkHeight * 0.91, 0);
  dash.rotation.z = -0.45;
  forkGroup.add(dash);

  // Authentic Front Cowl + Projector Headlight + DRL Wing + Volumetric Beam Cone
  const headHousing = new THREE.Mesh(
    new THREE.BoxGeometry(isSport || isHyper ? 0.36 : 0.23, isMatic ? 0.24 : 0.19, isSport || isHyper ? 0.36 : 0.26),
    isSport || isHyper ? bodyMat : accentMat
  );
  headHousing.position.set(-0.02, forkHeight * 0.72, 0);
  headHousing.rotation.z = -0.18;
  forkGroup.add(headHousing);

  const headlightGlow = new THREE.Mesh(
    isSport || isHyper
      ? new THREE.BoxGeometry(0.055, 0.075, 0.3)
      : new THREE.CylinderGeometry(0.076, 0.076, 0.048, 16),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 1.85,
      roughness: 0.08,
    })
  );
  if (!(isSport || isHyper)) headlightGlow.rotation.z = Math.PI / 2;
  headlightGlow.position.set(isSport || isHyper ? 0.15 : 0.095, forkHeight * 0.71, 0);
  forkGroup.add(headlightGlow);

  // Translucent light cone beam visible during dusk/night/rain
  const beamGeo = new THREE.ConeGeometry(1.65, 9.5, 16, 1, true);
  beamGeo.translate(0, -4.75, 0);
  beamGeo.rotateZ(Math.PI / 2 - 0.14);
  const headlightBeam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  headlightBeam.position.set(0.22, forkHeight * 0.7, 0);
  headlightBeam.visible = false;
  forkGroup.add(headlightBeam);

  // Embossed Front License Plate
  const maxAniso = options?.maxAnisotropy ?? 4;
  const plateTex = createLicensePlateTexture(
    options?.plateText ?? 'B 4412 EDC',
    options?.plateStyle ?? 'black',
    maxAniso
  );
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.28, metalness: 0.24 });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.098, 0.215), plateMat);
  frontPlate.position.set(0.115, isOffroad ? forkHeight * 0.56 : forkHeight * 0.5, 0);
  frontPlate.rotation.z = -0.16;
  forkGroup.add(frontPlate);

  // Engine block, cylinder cooling fins, radiator & polished crankcase
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.31), darkMetalMat);
  engineBlock.position.set(-0.06, wheelRadius + 0.09, 0);
  engineBlock.castShadow = true;
  leanGroup.add(engineBlock);

  const radiator = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.32), darkMetalMat);
  radiator.position.set(0.32, wheelRadius + 0.2, 0);
  radiator.rotation.z = 0.24;
  leanGroup.add(radiator);

  const crankcase = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.37, 16), chromeMat);
  crankcase.rotation.x = Math.PI / 2;
  crankcase.position.set(-0.1, wheelRadius + 0.03, 0);
  leanGroup.add(crankcase);

  if (isMatic) {
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.075, 0.42), darkMetalMat);
    floor.position.set(0.08, wheelRadius + 0.01, 0);
    leanGroup.add(floor);

    const legShield = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.44), bodyMat);
    legShield.position.set(0.5, wheelRadius + 0.34, 0);
    legShield.rotation.z = 0.26;
    legShield.castShadow = true;
    leanGroup.add(legShield);

    const shieldTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.26), accentMat);
    shieldTrim.position.set(0.55, wheelRadius + 0.36, 0);
    shieldTrim.rotation.z = 0.26;
    leanGroup.add(shieldTrim);

    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.36, 0.44), bodyMat);
    rearBody.position.set(-0.56, wheelRadius + 0.31, 0);
    rearBody.castShadow = true;
    leanGroup.add(rearBody);

    const cvt = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.07), darkMetalMat);
    cvt.position.set(-0.48, wheelRadius + 0.05, -0.19);
    leanGroup.add(cvt);
  } else if (isBebek) {
    const backbone = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.24), bodyMat);
    backbone.position.set(0.05, wheelRadius + 0.32, 0);
    backbone.rotation.z = -0.12;
    leanGroup.add(backbone);

    const frontWing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.36), bodyMat);
    frontWing.position.set(0.45, wheelRadius + 0.34, 0);
    frontWing.rotation.z = 0.22;
    frontWing.castShadow = true;
    leanGroup.add(frontWing);

    const underCowl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.26), accentMat);
    underCowl.position.set(0.05, wheelRadius - 0.02, 0);
    leanGroup.add(underCowl);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.18, 0.28), bodyMat);
    tail.position.set(-0.66, wheelRadius + 0.44, 0);
    tail.rotation.z = 0.16;
    tail.castShadow = true;
    leanGroup.add(tail);
  } else {
    // Sculpted Tank (rounded cylinder/sphere blend + tank pad)
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(isOffroad ? 0.14 : 0.19, isOffroad ? 0.16 : 0.22, isOffroad ? 0.48 : 0.62, 14),
      bodyMat
    );
    tank.rotation.z = Math.PI / 2 - 0.1;
    tank.scale.set(0.82, 1, 1.05);
    tank.position.set(0.16, wheelRadius + (isOffroad ? 0.49 : 0.48), 0);
    tank.castShadow = true;
    leanGroup.add(tank);

    const fuelCap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), chromeMat);
    fuelCap.position.set(0.18, wheelRadius + (isOffroad ? 0.63 : 0.65), 0);
    leanGroup.add(fuelCap);

    const radiatorShroud = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.42), accentMat);
    radiatorShroud.position.set(0.35, wheelRadius + 0.38, 0);
    radiatorShroud.rotation.z = 0.18;
    leanGroup.add(radiatorShroud);

    if (isSport || isHyper) {
      const sideFairing = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.42), bodyMat);
      sideFairing.position.set(0.32, wheelRadius + 0.31, 0);
      sideFairing.castShadow = true;
      leanGroup.add(sideFairing);

      const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.32), carbonMat);
      bellyPan.position.set(0.1, wheelRadius - 0.04, 0);
      leanGroup.add(bellyPan);

      const windshield = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.2, 0.3, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
        new THREE.MeshPhysicalMaterial({
          color: 0x090f1d,
          roughness: 0.05,
          metalness: 0.3,
          clearcoat: 1,
          transparent: true,
          opacity: 0.68,
          side: THREE.DoubleSide,
        })
      );
      windshield.rotation.z = -0.9;
      windshield.position.set(0.56, wheelRadius + 0.65, 0);
      leanGroup.add(windshield);
    }

    if (isHyper) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.034, 0.84), carbonMat);
      wing.position.set(0.46, wheelRadius + 0.43, 0);
      leanGroup.add(wing);
    }

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.15, 0.26), isOffroad ? bodyMat : accentMat);
    tail.position.set(-0.7, wheelRadius + (isOffroad ? 0.56 : 0.5), 0);
    tail.rotation.z = 0.2;
    tail.castShadow = true;
    leanGroup.add(tail);
  }

  // Ergonomic sculpted rider + pillion seat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.11, isMatic ? 0.35 : 0.3), seatMat);
  seat.position.set(-0.36, wheelRadius + (isOffroad ? 0.56 : 0.47), 0);
  leanGroup.add(seat);

  // Header pipe + Carbon/Chrome Racing Muffler + Blued Titanium Exhaust Tip
  const headerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.58, 12), chromeMat);
  headerPipe.rotation.z = Math.PI / 2 - 0.2;
  headerPipe.position.set(-0.08, wheelRadius - 0.05, 0.19);
  leanGroup.add(headerPipe);

  const muffler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.084, 0.72, 16),
    isSport || isHyper ? carbonMat : chromeMat
  );
  muffler.rotation.z = Math.PI / 2 - (isOffroad ? 0.28 : 0.15);
  muffler.position.set(-0.66, wheelRadius + (isOffroad ? 0.32 : 0.14), 0.22);
  muffler.castShadow = true;
  leanGroup.add(muffler);

  const exhaustTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.066, 0.12, 14),
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      metalness: 0.92,
      roughness: 0.15,
      iridescence: 0.9,
    })
  );
  exhaustTip.rotation.z = muffler.rotation.z;
  exhaustTip.position.set(-1.01, wheelRadius + (isOffroad ? 0.42 : 0.2), 0.22);
  leanGroup.add(exhaustTip);

  // NOS Flame Cone
  const nosFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.125, 0.85, 14),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.94 })
  );
  nosFlame.rotation.z = Math.PI / 2;
  nosFlame.position.set(-1.42, wheelRadius + (isOffroad ? 0.44 : 0.2), 0.22);
  nosFlame.visible = false;
  leanGroup.add(nosFlame);

  // LED Taillight + Rear Fender + Rear License Plate
  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.09, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.8 })
  );
  tailLight.position.set(-1.01, wheelRadius + 0.5, 0);
  leanGroup.add(tailLight);

  const rearBracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.08), darkMetalMat);
  rearBracket.position.set(-1.03, wheelRadius + 0.36, 0);
  rearBracket.rotation.z = -0.35;
  leanGroup.add(rearBracket);

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.105, 0.22), plateMat);
  rearPlate.position.set(-1.08, wheelRadius + 0.28, 0);
  rearPlate.rotation.z = -0.32;
  leanGroup.add(rearPlate);

  // Custom Imported Sticker / Livery Decals
  if (options?.stickerUrl) {
    const loader = new THREE.TextureLoader();
    const stickerTex = loader.load(options.stickerUrl);
    stickerTex.colorSpace = THREE.SRGBColorSpace;
    stickerTex.anisotropy = maxAniso;
    const decalMat = new THREE.MeshStandardMaterial({
      map: stickerTex,
      transparent: true,
      roughness: 0.22,
      metalness: 0.22,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const placement = options.stickerPlacement ?? 'body';
    const dW = placement === 'tank' ? 0.38 : placement === 'full' ? 0.72 : 0.56;
    const dH = placement === 'tank' ? 0.2 : placement === 'full' ? 0.34 : 0.28;
    const dx = isMatic ? (placement === 'tank' ? 0.48 : -0.5) : placement === 'tank' ? 0.16 : 0.28;
    const dy = wheelRadius + (placement === 'tank' ? 0.48 : 0.33);
    const dz = isMatic ? 0.228 : placement === 'tank' ? 0.208 : 0.218;

    for (const s of [-1, 1]) {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(dW, dH), decalMat);
      decal.position.set(dx, dy, s * dz);
      decal.rotation.y = s > 0 ? 0 : Math.PI;
      leanGroup.add(decal);
    }
  }

  let riderGroup: THREE.Group | null = null;
  if (withRider) {
    riderGroup = new THREE.Group();
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.58, metalness: 0.15 });
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.35, metalness: 0.45 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x263244, roughness: 0.82 });

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.34, 8, 14), jacketMat);
    torso.scale.set(0.85, 1, 1.15);
    torso.position.set(-0.22, wheelRadius + 0.82, 0);
    torso.rotation.z = isSport || isHyper ? -0.46 : -0.22;
    torso.castShadow = true;
    riderGroup.add(torso);

    const helmetMesh = buildHelmetMesh(options?.helmet);
    helmetMesh.position.set(-0.08, wheelRadius + 1.22, 0);
    riderGroup.add(helmetMesh);

    for (const s of [-0.19, 0.19]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.34, 6, 10), jacketMat);
      arm.position.set(0.08, wheelRadius + 0.9, s * 1.12);
      arm.rotation.z = 0.85;
      riderGroup.add(arm);

      const glove = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), armorMat);
      glove.position.set(0.29, wheelRadius + 0.78, s * 1.18);
      riderGroup.add(glove);

      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.38, 6, 10), pantsMat);
      leg.position.set(-0.18, wheelRadius + 0.34, s);
      leg.rotation.z = 0.25;
      riderGroup.add(leg);
    }
    leanGroup.add(riderGroup);
  }

  return {
    root,
    leanGroup,
    frontWheel,
    rearWheel,
    forkGroup,
    nosFlame,
    headlightGlow,
    headlightBeam,
    riderGroup,
  };
}

export function createPolicePatrolBike3D(shadowTex: THREE.Texture): PoliceBikeRig3D {
  const policeBike: BikeSpec = {
    id: 'police_patrol',
    name: 'Patroli Polantas 250',
    brand: 'Polri',
    category: 'SPORT',
    color: '#F8FAFC',
    accentColor: '#1D4ED8',
    baseTopSpeed: 170,
    baseAccel: 75,
    baseHandling: 85,
    offroadGrip: 0.7,
    baseTimeSpeed: 10.5,
    exhaustType: '4tak',
    unlockSource: 'NPC',
    description: 'Unit Patroli Polisi Lalu Lintas',
  };
  const rig = createMotorcycle3D(policeBike, true, shadowTex, {
    plateText: 'POL 110',
    plateStyle: 'white',
    helmet: {
      id: 'pol_helmet',
      name: 'Helm Polantas',
      brand: 'Polri',
      style: 'halfface',
      price: 0,
      color: '#FFFFFF',
      accentColor: '#1D4ED8',
      visorColor: '#020617',
      staminaRegenBonus: 0,
      damageReduction: 0,
      description: '',
    },
  });

  const sirenRed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.058, 0.13, 12),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 2.0 })
  );
  sirenRed.position.set(-0.9, 0.98, -0.16);
  rig.leanGroup.add(sirenRed);

  const sirenBlue = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.058, 0.13, 12),
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 2.0 })
  );
  sirenBlue.position.set(-0.9, 0.98, 0.16);
  rig.leanGroup.add(sirenBlue);

  return { ...rig, sirenRed, sirenBlue };
}

export function createCharacter3D(
  shirtHex: string,
  hairHex: string,
  options: { isQuestTarget?: boolean; isEnemy?: boolean; shadowTex: THREE.Texture; variantSeed?: number }
): CharacterRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: options.shadowTex, transparent: true, opacity: 0.5, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const seed = options.variantSeed ?? 0;
  const skinTones = [0xeeb982, 0xdca16a, 0xf2c89c, 0xc98b55];
  const pantTones = [0x1e293b, 0x334155, 0x1e3a5f, 0x292524];

  const skinMat = new THREE.MeshStandardMaterial({ color: skinTones[seed % skinTones.length], roughness: 0.68 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(shirtHex), roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantTones[seed % pantTones.length], roughness: 0.84 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(hairHex), roughness: 0.82 });

  const legGeo = new THREE.CapsuleGeometry(0.088, 0.54, 6, 10);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(0, 0.39, -0.125);
  leftLeg.castShadow = true;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0, 0.39, 0.125);
  rightLeg.castShadow = true;
  bodyGroup.add(rightLeg);

  // Sneakers
  for (const lz of [-0.125, 0.125]) {
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.16), shoeMat);
    shoe.position.set(0.04, 0.05, lz);
    bodyGroup.add(shoe);
  }

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.38, 8, 14), shirtMat);
  torso.scale.set(0.85, 1, 1.18);
  torso.position.set(0, 1.07, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  const armGeo = new THREE.CapsuleGeometry(0.07, 0.38, 6, 10);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(0, 1.05, -0.3);
  leftArm.castShadow = true;
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0, 1.05, 0.3);
  rightArm.castShadow = true;
  bodyGroup.add(rightArm);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.205, 18, 16), skinMat);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.222, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(-0.02, 1.65, 0);
  bodyGroup.add(hair);

  // Outfit / Accessory variety for rich village crowd silhouettes
  if (!options.isEnemy && seed > 0) {
    const accType = seed % 5;
    if (accType === 1) {
      // Baseball cap
      const capMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.225, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), capMat);
      dome.position.set(0, 1.68, 0);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.24), capMat);
      brim.position.set(0.18, 1.72, 0);
      bodyGroup.add(dome, brim);
    } else if (accType === 2) {
      // Indonesian Peci / Kopiah
      const peci = new THREE.Mesh(
        new THREE.CylinderGeometry(0.19, 0.205, 0.14, 14),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 })
      );
      peci.position.set(0, 1.81, 0);
      bodyGroup.add(peci);
    } else if (accType === 3) {
      // School / Rider Backpack
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.4, 0.32),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.7 })
      );
      pack.position.set(-0.22, 1.1, 0);
      pack.castShadow = true;
      bodyGroup.add(pack);
    } else if (accType === 4) {
      // Warung / Market Apron
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.48, 0.34),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.78 })
      );
      apron.position.set(0.15, 0.96, 0);
      bodyGroup.add(apron);
    }
  }

  const umbrella = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.85, 8),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75 })
  );
  pole.position.set(0.15, 2.0, 0.2);
  umbrella.add(pole);
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 0.25, 14),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 })
  );
  canopy.position.set(0.15, 2.42, 0.2);
  umbrella.add(canopy);
  umbrella.visible = false;
  bodyGroup.add(umbrella);

  let questMarker: THREE.Mesh | null = null;
  if (options.isQuestTarget !== undefined) {
    questMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.15,
        roughness: 0.2,
      })
    );
    questMarker.position.set(0, 2.5, 0);
    questMarker.visible = false;
    root.add(questMarker);
  }

  let windupRing: THREE.Mesh | null = null;
  let hpBarBg: THREE.Mesh | null = null;
  let hpBarFill: THREE.Mesh | null = null;
  if (options.isEnemy) {
    windupRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.25, 24),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    windupRing.rotation.x = -Math.PI / 2;
    windupRing.position.y = 0.06;
    windupRing.visible = false;
    root.add(windupRing);

    hpBarBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide })
    );
    hpBarBg.position.set(0, 2.2, 0);
    root.add(hpBarBg);

    hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.04, 0.09),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide })
    );
    hpBarFill.position.set(0, 2.2, 0.01);
    root.add(hpBarFill);
  }

  return {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    umbrella,
    questMarker,
    windupRing,
    hpBarBg,
    hpBarFill,
  };
}

export function createBuilding3D(b: Building, scale: number, worldW: number, worldH: number, maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();
  const w = b.w * scale;
  const d = b.h * scale;
  const h = Math.max(4.0, b.height * 0.168);

  const cx = (b.x + b.w / 2 - worldW / 2) * scale;
  const cz = (b.y + b.h / 2 - worldH / 2) * scale;
  group.position.set(cx, 0, cz);

  // Concrete stepped foundation plinth + front teras step
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.4, d + 0.8), trimMat);
  plinth.position.y = 0.2;
  plinth.receiveShadow = true;
  group.add(plinth);

  const porchFloor = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w + 0.4, w * 0.85), 0.24, 1.85), trimMat);
  porchFloor.position.set(0, 0.12, d / 2 + 1.05);
  porchFloor.receiveShadow = true;
  group.add(porchFloor);

  // HD Textured stucco & stone wainscot walls + normal map + all-window night glow
  const { map: wallMap, emissiveMap: wallEmissive } = getCachedWallTextures(b.wallColor, maxAnisotropy);
  const wallNormal = getWallNormalTexture(maxAnisotropy);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallMap,
    normalMap: wallNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    emissive: 0xfdba74,
    emissiveMap: wallEmissive,
    emissiveIntensity: 0.08,
    roughness: 0.74,
    metalness: 0.06,
  });
  group.userData.wallMat = wallMat;

  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  walls.position.y = 0.4 + h / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  // Horizontal mid-wall cornice trim belt & base stone skirt molding (breaks plain flat facades)
  const midBelt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.22, d + 0.24), trimMat);
  midBelt.position.y = 0.4 + h * 0.34;
  group.add(midBelt);

  const baseSkirt = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.65, d + 0.2), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 }));
  baseSkirt.position.y = 0.4 + 0.325;
  group.add(baseSkirt);

  // Corner architectural pilasters
  const pilasterMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.38, h + 0.1, 0.38), pilasterMat);
      col.position.set(sx * (w / 2 - 0.02), 0.4 + h / 2, sz * (d / 2 - 0.02));
      group.add(col);
    }
  }

  // Overhanging eaves + ribbed tile pitched roof
  const roofEave = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.95, 0.26, d + 0.95),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.68 })
  );
  roofEave.position.y = 0.4 + h + 0.1;
  group.add(roofEave);

  const roofTex = getCachedRoofTexture(b.roofColor, maxAnisotropy);
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofTex,
    roughness: 0.54,
    metalness: 0.16,
  });

  if (b.id === 'b_masjid') {
    // Iconic Village Mosque: flat roof parapet + central green dome + golden crescent spire + minaret
    const parapet = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.3, 0.65, d + 0.3),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.65 })
    );
    parapet.position.y = 0.4 + h + 0.42;
    group.add(parapet);

    const domeMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.3, metalness: 0.35 });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(Math.min(w, d) * 0.34, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), domeMat);
    dome.position.y = 0.4 + h + 0.5;
    dome.castShadow = true;
    group.add(dome);

    const finial = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 1.3, 10),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
    );
    finial.position.y = 0.4 + h + Math.min(w, d) * 0.34 + 0.9;
    group.add(finial);

    // Minaret Tower on right corner
    const minaret = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, h + 4.4, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
    );
    minaret.position.set(w / 2 - 0.65, (h + 4.4) / 2, d / 2 - 0.65);
    minaret.castShadow = true;
    const minDome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), domeMat);
    minDome.position.set(w / 2 - 0.65, h + 4.35, d / 2 - 0.65);
    group.add(minaret, minDome);
  } else {
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.76, 2.65, 4),
      roofMat
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set((w + 0.65) / Math.max(w, d), 1, (d + 0.65) / Math.max(w, d));
    roof.position.y = 0.4 + h + 1.36;
    roof.castShadow = true;
    group.add(roof);
  }

  // Front Teras Awning Canopy + Twin Supporting Porch Pillars
  const canopyW = Math.min(w * 0.68, 5.6);
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(canopyW, 0.16, 1.65),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(b.roofColor), roughness: 0.48 })
  );
  canopy.position.set(0, 0.4 + h * 0.62, d / 2 + 0.78);
  canopy.rotation.x = 0.12;
  canopy.castShadow = true;
  group.add(canopy);

  for (const sx of [-1, 1]) {
    const pillarH = 0.4 + h * 0.62 - 0.12;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, pillarH, 10), trimMat);
    pillar.position.set(sx * (canopyW * 0.43), pillarH / 2 + 0.15, d / 2 + 1.42);
    pillar.castShadow = true;
    group.add(pillar);
  }

  // Timber door frame + Reflective Glass Entrance Door
  const doorW = Math.min(2.45, w * 0.28);
  const doorH = h * 0.56;
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.24, doorH + 0.16, 0.22), woodMat);
  doorFrame.position.set(0, 0.4 + doorH / 2, d / 2 + 0.04);
  group.add(doorFrame);

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.06,
    metalness: 0.82,
    clearcoat: 1.0,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
  });
  const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.26), glassMat);
  door.position.set(0, 0.4 + doorH / 2, d / 2 + 0.05);
  group.add(door);

  // Side Wall Outdoor AC Condenser Unit (for commercial, school, clinic, house buildings)
  if (w > 6 && b.id !== 'b_masjid') {
    const acBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.58, 0.82),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, metalness: 0.2 })
    );
    acBox.position.set(w / 2 + 0.19, 0.4 + h * 0.62, 0.4);
    const acFan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12),
      darkMetalMat
    );
    acFan.rotation.z = Math.PI / 2;
    acFan.position.set(w / 2 + 0.38, 0.4 + h * 0.62, 0.4);
    group.add(acBox, acFan);
  }

  // Rooftop Water Tank ("Toren Air") on village homes, warung, clinic, pos polisi
  if (
    b.id.startsWith('b_rumah') ||
    b.id === 'b_puskesmas' ||
    b.id === 'b_warung_mbah' ||
    b.id === 'b_pos_polisi'
  ) {
    const torenStand = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.7, 1.0), darkMetalMat);
    torenStand.position.set(-w * 0.28, 0.4 + h + 0.6, -d * 0.24);
    const torenBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.48, 1.15, 14),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.36, metalness: 0.12 })
    );
    torenBody.position.set(-w * 0.28, 0.4 + h + 1.5, -d * 0.24);
    torenBody.castShadow = true;
    group.add(torenStand, torenBody);
  }

  // Flower Planters flanking front porch
  const planterWoodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
  const leafBushMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 });
  const flowerDotMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.5 });
  for (const sx of [-1, 1]) {
    if (w < 6.5) continue;
    const px = sx * (canopyW * 0.58);
    const pz = d / 2 + 0.85;
    const pot = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.38, 0.55), planterWoodMat);
    pot.position.set(px, 0.19, pz);
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), leafBushMat);
    bush.position.set(px, 0.48, pz);
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), flowerDotMat);
    bloom.position.set(px + sx * 0.1, 0.68, pz + 0.12);
    group.add(pot, bush, bloom);
  }

  // Specific Landmark Props (Bengkel, Warung/Pasar/Kafe, Pos Polisi)
  if (b.id === 'b_bengkel' || b.id === 'b_paddock_timur' || b.id === 'b_showroom') {
    const roller = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(3.4, w * 0.36), h * 0.54, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.68 })
    );
    roller.position.set(w * 0.24, 0.4 + h * 0.27, d / 2 + 0.08);
    group.add(roller);

    // Stacked rubber tires + workshop oil drum outside
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88 });
    for (let t = 0; t < 2; t++) {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.12, 8, 14), tireMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(-w * 0.34, 0.14 + t * 0.24, d / 2 + 1.55);
      group.add(tire);
    }
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.85, 12),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.4 })
    );
    drum.position.set(w * 0.38, 0.425, d / 2 + 1.55);
    drum.castShadow = true;
    group.add(drum);
  } else if (b.id === 'b_warung_mbah' || b.id === 'b_pasar_1' || b.id === 'b_pasar_2' || b.id === 'b_kafe_pantai') {
    // Outdoor eating wooden table + stools
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.85), woodMat);
    tableTop.position.set(-w * 0.26, 0.72, d / 2 + 1.6);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.7), darkMetalMat);
    legL.position.set(-w * 0.26 - 0.55, 0.35, d / 2 + 1.6);
    const legR = legL.clone();
    legR.position.set(-w * 0.26 + 0.55, 0.35, d / 2 + 1.6);
    group.add(tableTop, legL, legR);
  } else if (b.id === 'b_pos_polisi') {
    // Police station roof beacons
    const beaconR = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.6 })
    );
    beaconR.position.set(-0.7, 0.4 + h + 0.35, d / 2 + 0.35);
    const beaconB = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 1.6 })
    );
    beaconB.position.set(0.7, 0.4 + h + 0.35, d / 2 + 0.35);
    group.add(beaconR, beaconB);
  }

  // Warga Porch Lamps ("Lampu Teras Warga") on EVERY building — illuminates at night/dusk/rain!
  const wargaLanternMats: THREE.MeshStandardMaterial[] = [];
  const wargaHalos: THREE.Mesh[] = [];
  const wargaLightWorldOffsets: { dx: number; y: number; dz: number }[] = [];

  const haloGeo = new THREE.CircleGeometry(3.2, 16);
  const lampPositions: { lx: number; lz: number; rotY: number }[] = [
    { lx: -canopyW * 0.43, lz: d / 2 + 1.46, rotY: 0 },
    { lx: canopyW * 0.43, lz: d / 2 + 1.46, rotY: 0 },
  ];
  if (w > 10) {
    lampPositions.push({ lx: 0, lz: -d / 2 - 0.18, rotY: Math.PI });
  }

  for (const lp of lampPositions) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.24), darkMetalMat);
    bracket.position.set(lp.lx, 0.4 + h * 0.54, lp.lz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 8), darkMetalMat);
    cap.position.set(lp.lx, 0.4 + h * 0.54 + 0.05, lp.lz + (lp.rotY === 0 ? 0.1 : -0.1));
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.15,
      roughness: 0.25,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bulbMat);
    bulb.position.set(lp.lx, 0.4 + h * 0.54 - 0.08, lp.lz + (lp.rotY === 0 ? 0.1 : -0.1));
    group.add(bracket, cap, bulb);
    wargaLanternMats.push(bulbMat);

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
    halo.position.set(lp.lx, 0.085, lp.lz + (lp.rotY === 0 ? 0.35 : -0.35));
    group.add(halo);
    wargaHalos.push(halo);
  }
  wargaLightWorldOffsets.push({ dx: 0, y: 2.8, dz: d / 2 + 1.8 });

  group.userData.wargaLanternMats = wargaLanternMats;
  group.userData.wargaHalos = wargaHalos;
  group.userData.wargaLightWorldOffsets = wargaLightWorldOffsets;

  // Illuminated fascia signboard
  const signTex = createSignTexture(b.label, b.sublabel, b.roofColor, maxAnisotropy);
  const signW = Math.min(w * 0.85, 9.5);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(signW, signW * 0.25),
    new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.32,
      emissiveMap: signTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.28,
    })
  );
  sign.position.set(0, 0.4 + h + 0.12, d / 2 + 0.49);
  group.add(sign);

  const signBack = sign.clone();
  signBack.rotation.y = Math.PI;
  signBack.position.set(0, 0.4 + h + 0.12, -d / 2 - 0.49);
  group.add(signBack);

  return group;
}

export function createVillageProp3D(
  kind: 'gerobak' | 'umbul' | 'bench' | 'shrub',
  accentColor = 0xef4444
): THREE.Group {
  const g = new THREE.Group();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82 });

  if (kind === 'gerobak') {
    const cartMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.82, 1.05), cartMat);
    base.position.y = 0.72;
    base.castShadow = true;
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.2,
      roughness: 0.18,
      transparent: true,
      opacity: 0.86,
    });
    const vitrine = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.65, 0.92), glassMat);
    vitrine.position.set(-0.2, 1.45, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 1.35), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }));
    roof.position.y = 2.05;
    roof.castShadow = true;
    for (const sx of [-0.98, 0.98]) {
      for (const sz of [-0.42, 0.42]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 6), darkMetal);
        post.position.set(sx, 1.56, sz);
        g.add(post);
      }
    }
    for (const wz of [-0.56, 0.56]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.09, 14), darkMetal);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(0.15, 0.32, wz);
      g.add(wheel);
    }
    g.add(base, vitrine, roof);
    g.userData.glowMats = [glassMat];
  } else if (kind === 'umbul') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 5.2, 8), wood);
    pole.position.y = 2.6;
    pole.castShadow = true;
    const bannerMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.62, side: THREE.DoubleSide });
    const flag = new THREE.Mesh(new THREE.ConeGeometry(0.42, 3.3, 4), bannerMat);
    flag.position.set(0.32, 3.45, 0);
    flag.rotation.z = Math.PI;
    flag.scale.set(0.75, 1, 0.12);
    g.add(pole, flag);
  } else if (kind === 'bench') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.65), wood);
    seat.position.y = 0.46;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.09), wood);
    back.position.set(0, 0.78, -0.28);
    back.rotation.x = -0.14;
    for (const sx of [-0.85, 0.85]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.62), darkMetal);
      leg.position.set(sx, 0.23, 0);
      g.add(leg);
    }
    g.add(seat, back);
  } else {
    const bushMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78 });
    const bushMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.74 });
    const m1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), bushMat1);
    m1.position.y = 0.42;
    m1.scale.set(1.25, 0.78, 1.0);
    m1.castShadow = true;
    const m2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 1), bushMat2);
    m2.position.set(0.45, 0.36, 0.2);
    const flower = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.5 }));
    flower.position.set(-0.15, 0.78, 0.22);
    g.add(m1, m2, flower);
  }

  return g;
}

export function createTree3D(radius: number): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d2e, roughness: 0.92 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x146c35, roughness: 0.78 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x1ea84c, roughness: 0.74 });
  const leafMat3 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72 });

  const h = 3.3 + (radius % 5) * 0.45;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.36, h, 10), trunkMat);
  trunk.position.y = h / 2;
  trunk.castShadow = true;
  tree.add(trunk);

  const baseR = radius * 0.086;
  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(baseR, 1), leafMat1);
  c1.position.set(0, h + 0.55, 0);
  c1.scale.set(1.15, 0.88, 1.15);
  c1.castShadow = true;
  tree.add(c1);

  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(baseR * 0.78, 1), leafMat2);
  c2.position.set(0.45, h + 1.35, 0.3);
  c2.castShadow = true;
  tree.add(c2);

  const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(baseR * 0.65, 1), leafMat3);
  c3.position.set(-0.45, h + 1.05, -0.35);
  c3.castShadow = true;
  tree.add(c3);

  return tree;
}

export function createOilPalm3D(scale = 1, maxAniso = 4): THREE.Group {
  const palm = new THREE.Group();
  const barkTex = getPalmBarkTexture(maxAniso);
  const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.92 });
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.68, side: THREE.DoubleSide });
  const spineMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.78 });
  const fruitMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.42, metalness: 0.08 });

  const h = 5.6 * scale;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * scale, 0.58 * scale, h, 12), trunkMat);
  trunk.position.y = h / 2;
  trunk.castShadow = true;
  palm.add(trunk);

  // Oil palm fruit bunches (Tandan Buah Segar / TBS sawit)
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    const bunch = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32 * scale, 1), fruitMat);
    bunch.position.set(Math.cos(ang) * 0.38 * scale, h - 0.25 * scale, Math.sin(ang) * 0.38 * scale);
    palm.add(bunch);
  }

  // 12 arched pinnate fronds with spine + angled leaflet pairs
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.position.set(0, h + 0.1 * scale, 0);
    frondPivot.rotation.y = ang;

    const droopy = i % 2 === 0 ? 0.14 : -0.26;
    const spine = new THREE.Mesh(new THREE.BoxGeometry(3.3 * scale, 0.06 * scale, 0.08 * scale), spineMat);
    spine.position.set(1.6 * scale, (i % 2 === 0 ? 0.34 : 0.02) * scale, 0);
    spine.rotation.z = droopy;
    frondPivot.add(spine);

    for (let seg = 0; seg < 3; seg++) {
      const dist = (0.75 + seg * 0.92) * scale;
      const wSeg = (0.98 - seg * 0.18) * scale;
      const leaflet = new THREE.Mesh(new THREE.BoxGeometry(0.9 * scale, 0.028 * scale, wSeg), frondMat);
      leaflet.position.set(dist, (i % 2 === 0 ? 0.34 : 0.02) * scale + Math.sin(droopy) * (dist - 1.6 * scale), 0);
      leaflet.rotation.z = droopy - seg * 0.12;
      leaflet.castShadow = true;
      frondPivot.add(leaflet);
    }

    palm.add(frondPivot);
  }

  return palm;
}
