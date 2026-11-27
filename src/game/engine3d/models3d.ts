import * as THREE from 'three';
import { BikeSpec, Building } from '../types';
import { createSignTexture } from './textures';

export interface BikeRig3D {
  root: THREE.Group;
  leanGroup: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  forkGroup: THREE.Group;
  nosFlame: THREE.Mesh;
  headlightGlow: THREE.Mesh;
  riderGroup: THREE.Group | null;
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

function makeWheel(radius: number, width: number, rimColor: number, isKnobby: boolean): THREE.Group {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16191f,
    roughness: 0.9,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.22,
    metalness: 0.85,
  });

  // Tire
  const tireGeo = new THREE.TorusGeometry(radius * 0.72, radius * 0.28, 12, 22);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheel.add(tire);

  // Rim hub + spokes
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, width * 0.65, 12),
    rimMat
  );
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);

  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(radius * 1.05, 0.05, width * 0.35),
      rimMat
    );
    spoke.rotation.z = (i * Math.PI) / 3;
    wheel.add(spoke);
  }

  // Knobby studs for Offroad tires
  if (isKnobby) {
    const studGeo = new THREE.BoxGeometry(0.08, 0.06, width * 0.95);
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const stud = new THREE.Mesh(studGeo, tireMat);
      stud.position.set(Math.cos(ang) * radius * 0.98, Math.sin(ang) * radius * 0.98, 0);
      stud.rotation.z = ang + Math.PI / 2;
      wheel.add(stud);
    }
  }

  return wheel;
}

export function createMotorcycle3D(bike: BikeSpec, withRider: boolean, shadowTex: THREE.Texture): BikeRig3D {
  const root = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(leanGroup);

  const isOffroad = bike.category === 'OFFROAD';
  const isMatic = bike.category === 'MATIC';
  const isHyper = bike.category === 'HYPER';
  const isSport = bike.category === 'SPORT';

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(bike.color),
    roughness: 0.22,
    metalness: 0.38,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(bike.accentColor),
    roughness: 0.35,
    metalness: 0.45,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ee,
    roughness: 0.18,
    metalness: 0.92,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.65,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.85,
    metalness: 0.05,
  });

  // Contact shadow grounded at y = 0.02
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.8, 1.25),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.52, depthWrite: false })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  root.add(contactShadow);

  const wheelRadius = isOffroad ? 0.44 : isMatic ? 0.33 : 0.39;
  const wheelWidth = isHyper ? 0.26 : 0.19;
  const rimHex = isHyper || isSport ? 0xd4af37 : 0xcbd5e1;

  // Rear & Front wheels (local +X is forward)
  const rearWheel = makeWheel(wheelRadius, wheelWidth, rimHex, isOffroad);
  rearWheel.position.set(-0.78, wheelRadius, 0);
  leanGroup.add(rearWheel);

  const forkGroup = new THREE.Group();
  forkGroup.position.set(0.76, wheelRadius, 0);
  leanGroup.add(forkGroup);

  const frontWheel = makeWheel(wheelRadius, wheelWidth * 0.9, rimHex, isOffroad);
  forkGroup.add(frontWheel);

  // Fork tubes & handlebar
  const forkHeight = isOffroad ? 0.95 : 0.78;
  for (const side of [-0.13, 0.13]) {
    const forkTube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, forkHeight, 8), chromeMat);
    forkTube.position.set(-0.08, forkHeight * 0.45, side);
    forkTube.rotation.z = 0.3;
    forkGroup.add(forkTube);
  }

  // Front mudguard (high beak for Offroad, low hugger for sport/matic)
  const fender = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.06, 0.22),
    bodyMat
  );
  fender.position.set(0.05, isOffroad ? 0.46 : 0.28, 0);
  fender.rotation.z = isOffroad ? -0.18 : 0.12;
  forkGroup.add(fender);

  // Handlebar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, isOffroad ? 0.78 : 0.64, 8), chromeMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(-0.18, forkHeight * 0.88, 0);
  forkGroup.add(bar);

  // Headlight housing + glowing lens
  const headHousing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.26), accentMat);
  headHousing.position.set(0.0, forkHeight * 0.68, 0);
  forkGroup.add(headHousing);

  const headlightGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.04, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );
  headlightGlow.rotation.z = Math.PI / 2;
  headlightGlow.position.set(0.12, forkHeight * 0.68, 0);
  forkGroup.add(headlightGlow);

  // Chassis & Engine block
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.38, 0.34), darkMetalMat);
  engineBlock.position.set(-0.08, wheelRadius + 0.1, 0);
  engineBlock.castShadow = true;
  leanGroup.add(engineBlock);

  if (isMatic) {
    // Scooter legshield + step-through floor + wide rear body (Mio / Beat / Vespa)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.42), darkMetalMat);
    floor.position.set(0.06, wheelRadius + 0.02, 0);
    leanGroup.add(floor);

    const legShield = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.44), bodyMat);
    legShield.position.set(0.52, wheelRadius + 0.34, 0);
    legShield.rotation.z = 0.26;
    legShield.castShadow = true;
    leanGroup.add(legShield);

    const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.38, 0.46), bodyMat);
    rearBody.position.set(-0.56, wheelRadius + 0.32, 0);
    rearBody.castShadow = true;
    leanGroup.add(rearBody);
  } else {
    // Tank + Sport/Offroad/Hyper fairing
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.3, 0.36), bodyMat);
    tank.position.set(0.16, wheelRadius + 0.48, 0);
    tank.castShadow = true;
    leanGroup.add(tank);

    if (isSport || isHyper) {
      const sideFairing = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.44, 0.4), bodyMat);
      sideFairing.position.set(0.32, wheelRadius + 0.34, 0);
      sideFairing.castShadow = true;
      leanGroup.add(sideFairing);

      const windshield = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.24, 0.3),
        new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.72 })
      );
      windshield.position.set(0.54, wheelRadius + 0.64, 0);
      windshield.rotation.z = -0.55;
      leanGroup.add(windshield);
    }

    if (isHyper) {
      // Aero winglets
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.76), accentMat);
      wing.position.set(0.45, wheelRadius + 0.42, 0);
      leanGroup.add(wing);
    }

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.28), accentMat);
    tail.position.set(-0.68, wheelRadius + 0.5, 0);
    tail.rotation.z = 0.2;
    tail.castShadow = true;
    leanGroup.add(tail);
  }

  // Seat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.12, 0.32), seatMat);
  seat.position.set(-0.36, wheelRadius + (isOffroad ? 0.56 : 0.48), 0);
  leanGroup.add(seat);

  // Exhaust Pipe & Muffler
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.72, 10), chromeMat);
  muffler.rotation.z = Math.PI / 2 - 0.14;
  muffler.position.set(-0.65, wheelRadius + 0.12, 0.22);
  muffler.castShadow = true;
  leanGroup.add(muffler);

  // NOS Flame cone (hidden unless boosting)
  const nosFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.75, 10),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
  );
  nosFlame.rotation.z = Math.PI / 2;
  nosFlame.position.set(-1.32, wheelRadius + 0.18, 0.22);
  nosFlame.visible = false;
  leanGroup.add(nosFlame);

  // Tail Light
  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.09, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.2 })
  );
  tailLight.position.set(-0.98, wheelRadius + 0.48, 0);
  leanGroup.add(tailLight);

  let riderGroup: THREE.Group | null = null;
  if (withRider) {
    riderGroup = new THREE.Group();
    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    const helmetMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(bike.accentColor === '#FFFFFF' ? '#F59E0B' : bike.accentColor),
      roughness: 0.2,
      clearcoat: 0.85,
    });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.42), jacketMat);
    torso.position.set(-0.22, wheelRadius + 0.82, 0);
    torso.rotation.z = isSport || isHyper ? -0.45 : -0.2;
    torso.castShadow = true;
    riderGroup.add(torso);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), helmetMat);
    helmet.position.set(-0.08, wheelRadius + 1.2, 0);
    helmet.castShadow = true;
    riderGroup.add(helmet);

    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.1, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.1, metalness: 0.8 })
    );
    visor.position.set(0.06, wheelRadius + 1.2, 0);
    riderGroup.add(visor);

    for (const s of [-0.19, 0.19]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.48, 0.14), pantsMat);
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
    riderGroup,
  };
}

export function createCharacter3D(
  shirtHex: string,
  hairHex: string,
  options: { isQuestTarget?: boolean; isEnemy?: boolean; shadowTex: THREE.Texture }
): CharacterRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.1),
    new THREE.MeshBasicMaterial({ map: options.shadowTex, transparent: true, opacity: 0.45, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.75 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(shirtHex), roughness: 0.72 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
  const hairMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(hairHex), roughness: 0.85 });

  // Grounded legs (bottom at y = 0)
  const legGeo = new THREE.BoxGeometry(0.18, 0.75, 0.18);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(0, 0.375, -0.13);
  leftLeg.castShadow = true;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0, 0.375, 0.13);
  rightLeg.castShadow = true;
  bodyGroup.add(rightLeg);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.68, 0.46), shirtMat);
  torso.position.set(0, 1.08, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.16, 0.56, 0.16);
  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(0, 1.05, -0.32);
  leftArm.castShadow = true;
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, shirtMat);
  rightArm.position.set(0, 1.05, 0.32);
  rightArm.castShadow = true;
  bodyGroup.add(rightArm);

  // Head + Hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), skinMat);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;
  bodyGroup.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.225, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(-0.02, 1.65, 0);
  bodyGroup.add(hair);

  // Rain Umbrella (hidden unless HUJAN)
  const umbrella = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.85, 6),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7 })
  );
  pole.position.set(0.15, 2.0, 0.2);
  umbrella.add(pole);
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(0.75, 0.25, 10),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5 })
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
        emissiveIntensity: 0.9,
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
  const h = Math.max(3.6, b.height * 0.16);

  const cx = (b.x + b.w / 2 - worldW / 2) * scale;
  const cz = (b.y + b.h / 2 - worldH / 2) * scale;
  group.position.set(cx, 0, cz);

  // Foundation plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.6, 0.35, d + 0.6),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 })
  );
  plinth.position.y = 0.175;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main walls
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(b.wallColor), roughness: 0.78 })
  );
  walls.position.y = 0.35 + h / 2;
  walls.castShadow = true;
  walls.receiveShadow = true;
  group.add(walls);

  // Pitched / sloped roof
  const roofMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(b.roofColor),
    roughness: 0.55,
    metalness: 0.15,
  });
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(w, d) * 0.74, 2.4, 4),
    roofMat
  );
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  roof.position.y = 0.35 + h + 1.15;
  roof.castShadow = true;
  group.add(roof);

  // Door & Windows accent
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.7,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.25,
  });
  const door = new THREE.Mesh(new THREE.BoxGeometry(Math.min(2.2, w * 0.25), h * 0.55, 0.16), glassMat);
  door.position.set(0, 0.35 + h * 0.275, d / 2 + 0.05);
  group.add(door);

  // Signboard mounted above front door
  const signTex = createSignTexture(b.label, b.sublabel, b.roofColor, maxAnisotropy);
  const signW = Math.min(w * 0.85, 9.5);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(signW, signW * 0.25),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 })
  );
  sign.position.set(0, 0.35 + h + 0.1, d / 2 + 0.22);
  group.add(sign);

  // Back sign too so visible from north
  const signBack = sign.clone();
  signBack.rotation.y = Math.PI;
  signBack.position.set(0, 0.35 + h + 0.1, -d / 2 - 0.22);
  group.add(signBack);

  return group;
}

export function createTree3D(radius: number): THREE.Group {
  const tree = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.9 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75 });

  const h = 3.2 + (radius % 5) * 0.45;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, h, 8), trunkMat);
  trunk.position.y = h / 2;
  trunk.castShadow = true;
  tree.add(trunk);

  const canopy1 = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.085, 1), leafMat1);
  canopy1.position.y = h + 0.6;
  canopy1.castShadow = true;
  tree.add(canopy1);

  const canopy2 = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.065, 1), leafMat2);
  canopy2.position.set(0.4, h + 1.5, 0.25);
  canopy2.castShadow = true;
  tree.add(canopy2);

  return tree;
}
