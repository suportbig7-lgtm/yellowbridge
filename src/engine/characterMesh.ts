import * as THREE from 'three';
import type {
  CharacterAppearance,
  CharacterEmote,
  CharacterHeldProp,
  FacialExpressionId,
} from '../game/types';
import { getCharacterPBRTextures } from './characterTextures';
import { createNameTagSprite } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  pelvisGroup: THREE.Group;
  spineGroup: THREE.Group;
  chestGroup: THREE.Group;
  neckGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftElbowPivot: THREE.Group;
  rightElbowPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightKneePivot: THREE.Group;
  updateAppearance: (appearance: CharacterAppearance) => void;
  setExpression: (expr: FacialExpressionId) => void;
  setEmote: (emote: CharacterEmote) => void;
  setGoodsVisible?: (visible: boolean) => void;
  animateGait: (
    distanceMoved: number,
    speed: number,
    elapsed: number,
    isSitting: boolean,
    isLeaningCorner?: boolean,
    jumpY?: number
  ) => void;
  dispose: () => void;
}

/**
 * Builds an organically contoured cranium + cheekbone + jawline geometry
 * by sculpting a high-segment sphere along facial landmarks.
 */
function createSculptedHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.134, 28, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / 0.134; // -1 .. 1
    const nz = z / 0.134;

    // Athletic young-adult oval face: narrower cheeks, chiseled jawline & defined chin
    if (ny < 0) {
      const t = Math.min(1, -ny);
      x *= 0.87 * (1 - t * 0.28);
      y *= 1.16;
      if (nz > 0.12) {
        z += t * 0.025 * Math.max(0, 1 - Math.abs(x) / 0.075);
      } else if (nz < -0.1) {
        z *= 1 - t * 0.18;
      }
    } else {
      y *= 1.09;
      x *= 0.88;
      z *= 1.02;
    }

    // Defined zygomatic cheekbone contour
    if (nz > 0.38 && ny > -0.22 && ny < 0.3) {
      const cheek = Math.exp(-Math.pow((Math.abs(x) - 0.048) / 0.032, 2));
      z += cheek * 0.008;
    }
    // Crisp eye socket recession
    if (nz > 0.5 && ny > 0.0 && ny < 0.28) {
      const socket = Math.exp(-Math.pow((Math.abs(x) - 0.041) / 0.024, 2));
      z -= socket * 0.013;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createLatheLimb(
  points: ReadonlyArray<[number, number]>,
  segments = 16
): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedHand(skinMat: THREE.Material): THREE.Group {
  const hand = new THREE.Group();

  // Contoured palm
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.084, 0.032), skinMat);
  palm.position.set(0, -0.042, 0);
  palm.castShadow = true;
  hand.add(palm);

  const palmPad = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 10), skinMat);
  palmPad.scale.set(1.0, 1.15, 0.52);
  palmPad.position.set(0, -0.042, 0);
  hand.add(palmPad);

  // Thumb angled naturally forward/inward
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(0, -0.03, 0.024);
  thumbPivot.rotation.set(0.42, 0, 0.25);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.034, 4, 8), skinMat);
  thumb.position.set(0, -0.02, 0);
  thumbPivot.add(thumb);
  hand.add(thumbPivot);

  // Four individually tapered, slightly curved fingers
  const fingerSpecs: ReadonlyArray<[number, number, number]> = [
    [-0.024, 0.046, 0.0095],
    [-0.008, 0.052, 0.01],
    [0.008, 0.049, 0.0095],
    [0.023, 0.04, 0.0085],
  ];
  for (const [fz, len, rad] of fingerSpecs) {
    const fBase = new THREE.Group();
    fBase.position.set(0, -0.082, fz * 0.9);
    fBase.rotation.z = 0.16;
    const prox = new THREE.Mesh(new THREE.CapsuleGeometry(rad, len * 0.55, 4, 8), skinMat);
    prox.position.set(0, -len * 0.35, 0);
    const dist = new THREE.Mesh(new THREE.CapsuleGeometry(rad * 0.85, len * 0.42, 4, 8), skinMat);
    dist.position.set(0.004, -len * 0.78, 0);
    dist.rotation.z = 0.22;
    fBase.add(prox, dist);
    hand.add(fBase);
  }

  return hand;
}

function createSculptedSneaker(
  shoeMainMat: THREE.Material,
  shoeSoleMat: THREE.Material,
  shoeVampMat: THREE.Material,
  shoeTrimMat: THREE.Material,
  shoeLaceMat: THREE.Material
): THREE.Group {
  const shoe = new THREE.Group();

  // Thick sculpted rubber outsole + midsole matching high-top streetwear silhouette
  const outsole = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.022, 0.275), shoeMainMat);
  outsole.position.set(0, 0.011, 0.038);
  outsole.castShadow = true;

  const midsole = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.032, 0.27), shoeSoleMat);
  midsole.position.set(0, 0.036, 0.038);
  midsole.castShadow = true;

  // Orange-yellow heel air-wedge stabilizer
  const heelWedge = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.018, 0.075), shoeTrimMat);
  heelWedge.position.set(0, 0.036, -0.058);

  // Vamp & rounded toe box (tan-grey mesh/suede)
  const toeBox = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), shoeVampMat);
  toeBox.scale.set(1.0, 0.58, 1.45);
  toeBox.position.set(0, 0.068, 0.1);
  toeBox.castShadow = true;

  const vampBase = new THREE.Mesh(new THREE.BoxGeometry(0.108, 0.055, 0.195), shoeVampMat);
  vampBase.position.set(0, 0.072, 0.035);
  vampBase.castShadow = true;

  // Purple suede heel counter & high-top ankle collar
  const heelCounter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.058, 0.115, 14),
    shoeMainMat
  );
  heelCounter.scale.set(1.02, 1.0, 1.18);
  heelCounter.position.set(0, 0.104, -0.035);
  heelCounter.castShadow = true;

  const ankleCollar = new THREE.Mesh(
    new THREE.TorusGeometry(0.052, 0.016, 8, 16),
    shoeMainMat
  );
  ankleCollar.rotation.x = Math.PI / 2;
  ankleCollar.scale.set(1.02, 1.18, 1);
  ankleCollar.position.set(0, 0.158, -0.03);

  // Golden-yellow side wing panels + high tongue
  for (const sx of [-0.054, 0.054]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.042, 0.095), shoeTrimMat);
    wing.position.set(sx, 0.088, 0.025);
    wing.rotation.x = -0.22;
    shoe.add(wing);
  }

  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.095, 0.022), shoeTrimMat);
  tongue.position.set(0, 0.128, 0.022);
  tongue.rotation.x = -0.35;

  // Crossed laces
  for (let i = 0; i < 3; i++) {
    const lace = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.068, 6), shoeLaceMat);
    lace.rotation.z = Math.PI / 2;
    lace.position.set(0, 0.092 + i * 0.017, 0.058 - i * 0.016);
    shoe.add(lace);
  }

  shoe.add(outsole, midsole, heelWedge, toeBox, vampBase, heelCounter, ankleCollar, tongue);
  return shoe;
}

function createZungueiraBaciaProp(): {
  group: THREE.Group;
  materials: THREE.Material[];
} {
  const group = new THREE.Group();
  const materials: THREE.Material[] = [];
  const track = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Traditional head cloth cushion (rodilha)
  const clothMat = track(new THREE.MeshStandardMaterial({ color: '#E05A47', roughness: 0.78 }));
  const rodilha = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.032, 10, 20), clothMat);
  rodilha.rotation.x = Math.PI / 2;
  rodilha.position.set(0, 0.245, -0.005);
  group.add(rodilha);

  // Wide flared colorful plastic bacia (basin)
  const baciaMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1E6FB8',
      roughness: 0.36,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })
  );
  const baciaGeo = createLatheLimb(
    [
      [0.01, 0],
      [0.145, 0.005],
      [0.215, 0.07],
      [0.275, 0.145],
      [0.285, 0.155],
    ],
    22
  );
  const bacia = new THREE.Mesh(baciaGeo, baciaMat);
  bacia.position.set(0, 0.265, -0.005);
  bacia.castShadow = true;
  group.add(bacia);

  // Rim stripe
  const rimMat = track(new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.4 }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.014, 8, 24), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 0.42, -0.005);
  group.add(rim);

  // Ice & cold drinks / snacks stocked inside the basin
  const iceMat = track(new THREE.MeshStandardMaterial({ color: '#DCEEF8', roughness: 0.25 }));
  const iceBed = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.16, 0.04, 16), iceMat);
  iceBed.position.set(0, 0.32, -0.005);
  group.add(iceBed);

  const bottleSpecs: ReadonlyArray<[number, number, string, number]> = [
    [-0.11, -0.06, '#39A879', 0.15], // Sumo / garrafa verde
    [0.02, -0.09, '#F4C430', 0.16],  // Sumo de múcua
    [0.12, -0.02, '#4AAEE8', 0.14],  // Água mineral
    [-0.08, 0.08, '#E05A47', 0.145], // Refrigerante
    [0.07, 0.09, '#38BDF8', 0.135],  // Água gelada
  ];
  const capMat = track(new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.35 }));
  for (const [bx, bz, col, bh] of bottleSpecs) {
    const bMat = track(
      new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.22,
        clearcoat: 0.85,
      })
    );
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, bh, 10), bMat);
    bottle.position.set(bx, 0.34 + bh * 0.45, bz);
    bottle.rotation.z = bx * 0.4;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.022, 8), capMat);
    cap.position.set(bx - bx * 0.06, 0.34 + bh * 0.95, bz);
    group.add(bottle, cap);
  }

  // Wrapped ginguba / magoga packs
  const snackMat = track(new THREE.MeshStandardMaterial({ color: '#D99B52', roughness: 0.72 }));
  for (const [sx, sz] of [
    [-0.01, 0.02],
    [-0.14, 0.03],
    [0.14, 0.06],
  ]) {
    const pack = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), snackMat);
    pack.scale.set(1.25, 0.75, 0.95);
    pack.position.set(sx, 0.355, sz);
    group.add(pack);
  }

  return { group, materials };
}

export function createCharacterRig(
  initialAppearance: CharacterAppearance,
  contactShadowTex: THREE.Texture,
  label?: { name: string; role?: string; accentColor?: string },
  heldProp: CharacterHeldProp = 'none'
): CharacterRig {
  const pbr = getCharacterPBRTextures();

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Soft radial contact shadow disc grounded at y = 0.015
  const shadowGeo = new THREE.CircleGeometry(0.5, 22);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.015;
  root.add(shadowMesh);

  // --- MATERIAL LIBRARY (Distinct PBR roughness/metalness + procedural textures) ---
  const skinMat = new THREE.MeshStandardMaterial({
    color: initialAppearance.skinTone,
    bumpMap: pbr.skinBump,
    bumpScale: 0.0025,
    roughness: 0.56,
    metalness: 0.02,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: initialAppearance.shirtColor,
    bumpMap: pbr.jacketBump,
    bumpScale: 0.008,
    roughness: 0.56,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const ribbedMat = new THREE.MeshStandardMaterial({
    color: '#1F2733',
    bumpMap: pbr.ribbedBump,
    bumpScale: 0.01,
    roughness: 0.82,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const teeMat = new THREE.MeshStandardMaterial({
    color: '#F4C430',
    bumpMap: pbr.cottonBump,
    bumpScale: 0.004,
    roughness: 0.84,
    metalness: 0.0,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: initialAppearance.pantsColor,
    map: pbr.denimWashMap,
    bumpMap: pbr.denimBump,
    bumpScale: 0.006,
    roughness: 0.82,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: initialAppearance.hairColor,
    bumpMap: pbr.hairBump,
    bumpScale: 0.014,
    roughness: 0.92,
    metalness: 0.0,
  });
  const hairFadeMat = new THREE.MeshStandardMaterial({
    color: initialAppearance.hairColor,
    bumpMap: pbr.hairBump,
    bumpScale: 0.008,
    roughness: 0.88,
    metalness: 0.0,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: '#F4C430',
    roughness: 0.42,
    metalness: 0.14,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: '#D5DCE6',
    roughness: 0.22,
    metalness: 0.88,
  });
  const shoeMainMat = new THREE.MeshStandardMaterial({
    color: '#6D3B8E',
    roughness: 0.65,
    metalness: 0.06,
  });
  const shoeVampMat = new THREE.MeshStandardMaterial({
    color: '#B5AA99',
    roughness: 0.78,
    metalness: 0.02,
  });
  const shoeSoleMat = new THREE.MeshStandardMaterial({
    color: '#F1F5F9',
    bumpMap: pbr.sneakerTreadBump,
    bumpScale: 0.004,
    roughness: 0.68,
    metalness: 0.02,
  });
  const shoeTrimMat = new THREE.MeshStandardMaterial({
    color: '#F5B724',
    roughness: 0.52,
    metalness: 0.06,
  });
  const shoeLaceMat = new THREE.MeshStandardMaterial({
    color: '#7E3FA6',
    roughness: 0.7,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#161920',
    roughness: 0.24,
    metalness: 0.42,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: '#F8FAFC',
    roughness: 0.2,
  });
  const irisMat = new THREE.MeshStandardMaterial({
    color: '#2B1810',
    roughness: 0.15,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: '#0B0B0E',
    roughness: 0.1,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: '#4F281E',
    roughness: 0.44,
  });

  // --- FULL ANATOMICAL SKELETON HIERARCHY ---
  // Root -> bodyGroup -> pelvisGroup -> spineGroup -> chestGroup -> neckGroup -> headGroup
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.88, 0);
  bodyGroup.add(pelvisGroup);

  const spineGroup = new THREE.Group();
  spineGroup.position.set(0, 0.1, 0);
  pelvisGroup.add(spineGroup);

  const chestGroup = new THREE.Group();
  chestGroup.position.set(0, 0.2, 0);
  spineGroup.add(chestGroup);

  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.245, 0);
  chestGroup.add(neckGroup);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.148, 0.006);
  neckGroup.add(headGroup);

  // --- SCULPTED HEAD & FACE ANATOMY ---
  const craniumGeo = createSculptedHeadGeometry();
  const cranium = new THREE.Mesh(craniumGeo, skinMat);
  cranium.castShadow = true;
  headGroup.add(cranium);

  // Sculpted ears tucked naturally at sides
  [-0.114, 0.114].forEach((ex) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(ex, -0.008, -0.008);
    earGroup.rotation.y = ex < 0 ? -0.22 : 0.22;
    const outerEar = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), skinMat);
    outerEar.scale.set(0.42, 1.15, 0.8);
    earGroup.add(outerEar);
    headGroup.add(earGroup);
  });

  // Modeled nose (bridge + tip)
  const noseBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.036, 4, 8), skinMat);
  noseBridge.position.set(0, -0.003, 0.129);
  noseBridge.rotation.x = -0.24;
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0145, 10, 10), skinMat);
  noseTip.scale.set(1.18, 0.82, 0.92);
  noseTip.position.set(0, -0.025, 0.141);
  headGroup.add(noseBridge, noseTip);

  // Recessed expressive eyes (sclera, iris, pupil, specular catchlight, upper eyelid)
  const leftEye = new THREE.Group();
  const rightEye = new THREE.Group();
  leftEye.position.set(-0.041, 0.016, 0.114);
  rightEye.position.set(0.041, 0.016, 0.114);

  const eyelidL = new THREE.Mesh(
    new THREE.SphereGeometry(0.0245, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
    skinMat
  );
  const eyelidR = eyelidL.clone();

  [
    [leftEye, eyelidL],
    [rightEye, eyelidR],
  ].forEach(([eye, lid]) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.023, 14, 12), eyeWhiteMat);
    sclera.scale.set(1.15, 0.84, 0.62);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), irisMat);
    iris.scale.set(1, 1, 0.55);
    iris.position.set(0, 0, 0.0095);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 8), pupilMat);
    pupil.position.set(0, 0, 0.0135);
    const catchlight = new THREE.Mesh(new THREE.SphereGeometry(0.0028, 6, 6), eyeWhiteMat);
    catchlight.position.set(0.0045, 0.0045, 0.0165);
    lid.scale.set(1.18, 0.9, 0.72);
    lid.rotation.x = -0.26;
    eye.add(sclera, iris, pupil, catchlight, lid);
    headGroup.add(eye);
  });

  // Two-part expressive contoured eyebrows
  const leftBrow = new THREE.Group();
  const rightBrow = new THREE.Group();
  leftBrow.position.set(-0.041, 0.047, 0.123);
  rightBrow.position.set(0.041, 0.047, 0.123);
  [
    [leftBrow, -1],
    [rightBrow, 1],
  ].forEach(([brow, dir]) => {
    const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.0068, 0.024, 4, 8), hairMat);
    inner.rotation.z = Math.PI / 2 + (dir as number) * 0.08;
    inner.position.set(-(dir as number) * 0.008, 0.001, 0);
    const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.0052, 0.018, 4, 8), hairMat);
    outer.rotation.z = Math.PI / 2 - (dir as number) * 0.24;
    outer.position.set((dir as number) * 0.013, -0.003, -0.004);
    (brow as THREE.Group).add(inner, outer);
    headGroup.add(brow as THREE.Group);
  });

  // Sculpted upper & lower lips
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.064, 0.122);
  const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0072, 0.036, 4, 10), lipMat);
  upperLip.rotation.z = Math.PI / 2;
  upperLip.scale.set(1, 1, 0.78);
  upperLip.position.y = 0.0045;
  const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.03, 4, 10), lipMat);
  lowerLip.rotation.z = Math.PI / 2;
  lowerLip.scale.set(1, 1, 0.85);
  lowerLip.position.y = -0.0048;
  mouthGroup.add(upperLip, lowerLip);
  headGroup.add(mouthGroup);

  // Hair Variants Container
  const hairContainer = new THREE.Group();
  headGroup.add(hairContainer);

  // Head Accessories (Glasses + Cap)
  const glassesGroup = new THREE.Group();
  const lensGeo = new THREE.BoxGeometry(0.052, 0.032, 0.012);
  const leftLens = new THREE.Mesh(lensGeo, darkMat);
  leftLens.position.set(-0.044, 0.018, 0.149);
  const rightLens = new THREE.Mesh(lensGeo, darkMat);
  rightLens.position.set(0.044, 0.018, 0.149);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.008, 0.01), accentMat);
  bridge.position.set(0, 0.022, 0.15);
  glassesGroup.add(leftLens, rightLens, bridge);
  headGroup.add(glassesGroup);

  const capGroup = new THREE.Group();
  const capCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.148, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    accentMat
  );
  capCrown.position.set(0, 0.048, -0.004);
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.018, 0.13), darkMat);
  capVisor.position.set(0, 0.064, 0.14);
  capVisor.rotation.x = 0.14;
  capGroup.add(capCrown, capVisor);
  headGroup.add(capGroup);

  // Optional Zungueira Head-Carried Bacia
  let baciaPropGroup: THREE.Group | null = null;
  const propMaterials: THREE.Material[] = [];
  if (heldProp === 'bacia') {
    const builtBacia = createZungueiraBaciaProp();
    baciaPropGroup = builtBacia.group;
    propMaterials.push(...builtBacia.materials);
    headGroup.add(baciaPropGroup);
  }

  // Sculpted Neck (clearly visible between collar and jaw)
  const neckGeo = createLatheLimb(
    [
      [0.058, -0.03],
      [0.049, 0.045],
      [0.047, 0.145],
    ],
    14
  );
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.castShadow = true;
  neckGroup.add(neckMesh);

  // --- PELVIS / WAIST (Trimmed denim top) ---
  const pelvisGeo = createLatheLimb(
    [
      [0.132, -0.06],
      [0.142, 0.02],
      [0.135, 0.1],
    ],
    18
  );
  const pelvisMesh = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvisMesh.scale.set(1.12, 1.0, 0.74);
  pelvisMesh.castShadow = true;
  pelvisGroup.add(pelvisMesh);

  // Traditional Angolan Pano wrap skirt (used for 80-90kg Zungueiras & curvy_heavy builds)
  const panoMat = new THREE.MeshStandardMaterial({
    color: '#D96B27',
    bumpMap: pbr.cottonBump,
    bumpScale: 0.008,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const panoGroup = new THREE.Group();
  panoGroup.visible = false;
  const panoSkirtGeo = createLatheLimb(
    [
      [0.21, -0.44],
      [0.23, -0.26],
      [0.215, -0.08],
      [0.185, 0.09],
    ],
    22
  );
  const panoSkirt = new THREE.Mesh(panoSkirtGeo, panoMat);
  panoSkirt.scale.set(1.14, 1.0, 0.92);
  panoSkirt.castShadow = true;
  const panoBand = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 22), accentMat);
  panoBand.rotation.x = Math.PI / 2;
  panoBand.scale.set(1.12, 0.92, 1);
  panoBand.position.y = 0.08;
  panoGroup.add(panoSkirt, panoBand);
  pelvisGroup.add(panoGroup);

  // --- TORSO & LAYERED OUTFITS (Urban Bomber Jacket + Yellow Tee, Tech Hoodie, Classic) ---
  // Golden-yellow cotton undershirt (clearly visible through front jacket opening & bottom hem)
  const teeGeo = createLatheLimb(
    [
      [0.144, -0.225],
      [0.138, -0.06],
      [0.155, 0.12],
      [0.165, 0.22],
      [0.072, 0.255],
    ],
    18
  );
  const teeMesh = new THREE.Mesh(teeGeo, teeMat);
  teeMesh.scale.set(1.12, 1.0, 0.73);
  teeMesh.castShadow = true;
  chestGroup.add(teeMesh);

  // Silver chain + rectangular dog-tag pendant resting visibly on the yellow tee
  const necklaceGroup = new THREE.Group();
  const chainTorus = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0038, 6, 18), metalMat);
  chainTorus.rotation.x = Math.PI * 0.44;
  chainTorus.position.set(0, 0.18, 0.058);
  const pendant = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.006), metalMat);
  pendant.position.set(0, 0.09, 0.128);
  pendant.rotation.x = -0.1;
  necklaceGroup.add(chainTorus, pendant);
  chestGroup.add(necklaceGroup);

  // Sculpted Urban Bomber Jacket Shell (open down +Z front + ribbed collar + waistband + pockets + 3 yellow bars + shoulder stripes)
  const jacketGroup = new THREE.Group();
  chestGroup.add(jacketGroup);

  // LatheGeometry phi=0 points to +Z, so phiStart=0.35..2*PI-0.35 opens squarely down the front (+Z)!
  const jacketArcGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.154, -0.165),
      new THREE.Vector2(0.165, -0.04),
      new THREE.Vector2(0.178, 0.12),
      new THREE.Vector2(0.179, 0.215),
      new THREE.Vector2(0.095, 0.246),
    ],
    22,
    0.35,
    Math.PI * 2 - 0.7
  );
  jacketArcGeo.computeVertexNormals();
  const jacketShell = new THREE.Mesh(jacketArcGeo, jacketMat);
  jacketShell.scale.set(1.13, 1.0, 0.77);
  jacketShell.castShadow = true;
  jacketGroup.add(jacketShell);

  // Ribbed Bomber Waistband (open front aligned with jacket lapels)
  const waistRibGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.148, -0.205),
      new THREE.Vector2(0.156, -0.165),
    ],
    22,
    0.35,
    Math.PI * 2 - 0.7
  );
  const waistRib = new THREE.Mesh(waistRibGeo, ribbedMat);
  waistRib.scale.set(1.13, 1.0, 0.77);
  jacketGroup.add(waistRib);

  // Stand-up Ribbed Collar + yellow front collar tabs + back yellow collar tag (open at +Z)
  const collarStandGeo = new THREE.CylinderGeometry(0.082, 0.094, 0.056, 20, 1, true, 0.36, Math.PI * 2 - 0.72);
  const collarStand = new THREE.Mesh(collarStandGeo, jacketMat);
  collarStand.position.set(0, 0.252, 0.006);
  collarStand.castShadow = true;
  jacketGroup.add(collarStand);

  const collarBackTag = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.02, 0.012), accentMat);
  collarBackTag.position.set(0, 0.26, -0.084);
  jacketGroup.add(collarBackTag);

  for (const sx of [-1, 1]) {
    const collarTab = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.02, 0.02), accentMat);
    collarTab.position.set(sx * 0.036, 0.258, 0.08);
    jacketGroup.add(collarTab);

    // Metallic front zipper trim & slanted welt pockets
    const zipTrim = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.385, 0.014), metalMat);
    zipTrim.position.set(sx * 0.062, 0.015, 0.126);
    jacketGroup.add(zipTrim);

    const pocketWelt = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.016, 0.014), ribbedMat);
    pocketWelt.position.set(sx * 0.122, -0.085, 0.102);
    pocketWelt.rotation.z = sx * -0.65;
    pocketWelt.rotation.y = sx * 0.36;
    jacketGroup.add(pocketWelt);

    // Bold golden-yellow shoulder stripe wrapping top-outer shoulder
    const shoulderStripe = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.018, 0.048), accentMat);
    shoulderStripe.position.set(sx * 0.168, 0.222, 0.0);
    shoulderStripe.rotation.z = sx * -0.28;
    jacketGroup.add(shoulderStripe);
  }

  // Three crisp horizontal yellow chest bars on left chest (viewer's right, character's left +X)
  for (let i = 0; i < 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.01, 0.01), accentMat);
    bar.position.set(0.116, 0.145 - i * 0.019, 0.122);
    bar.rotation.y = 0.32;
    jacketGroup.add(bar);
  }

  // Tech Hoodie draped hood (toggled for 'tech_hoodie' style)
  const hoodMesh = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 14), jacketMat);
  hoodMesh.scale.set(1.02, 0.84, 0.88);
  hoodMesh.position.set(0, 0.18, -0.11);
  hoodMesh.visible = false;
  hoodMesh.castShadow = true;
  chestGroup.add(hoodMesh);

  // Backpack Accessory
  const backpackGroup = new THREE.Group();
  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.32, 0.11), accentMat);
  packBody.position.set(0, 0.02, -0.17);
  packBody.castShadow = true;
  const packPocket = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.04), darkMat);
  packPocket.position.set(0, -0.05, -0.225);
  backpackGroup.add(packBody, packPocket);
  chestGroup.add(backpackGroup);

  // --- ARTICULATED ARMS (Athletic Shoulder -> Upper Sleeve -> Elbow -> Forearm -> Watch/Bracelets -> Sculpted Hand) ---
  function createArm(side: -1 | 1) {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * 0.205, 0.175, 0);

    // Contoured athletic deltoid cap
    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), jacketMat);
    shoulderCap.scale.set(0.88, 0.94, 0.88);
    shoulderCap.castShadow = true;
    armPivot.add(shoulderCap);

    // Sculpted upper sleeve (tapered lathe with pushed-up jacket fold & ribbed cuff)
    const upperSleeveGeo = createLatheLimb(
      [
        [0.052, -0.26],
        [0.058, -0.18],
        [0.066, -0.09],
        [0.065, 0],
      ],
      14
    );
    const upperSleeve = new THREE.Mesh(upperSleeveGeo, jacketMat);
    upperSleeve.castShadow = true;
    armPivot.add(upperSleeve);

    const sleeveFold = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 6, 14), jacketMat);
    sleeveFold.rotation.x = Math.PI / 2;
    sleeveFold.position.y = -0.21;
    armPivot.add(sleeveFold);

    const sleeveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.051, 0.042, 14), ribbedMat);
    sleeveCuff.position.y = -0.255;
    armPivot.add(sleeveCuff);

    // Elbow Pivot & Forearm
    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.265, 0);
    armPivot.add(elbowPivot);

    const forearmGeo = createLatheLimb(
      [
        [0.036, -0.22],
        [0.042, -0.12],
        [0.048, -0.02],
        [0.045, 0.02],
      ],
      12
    );
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;
    elbowPivot.add(forearm);

    // Wrist accessories matching reference: Smartwatch on left wrist (+1 side), dark bracelets on right wrist (-1 side)
    if (side === 1) {
      const watchStrap = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.007, 6, 14), darkMat);
      watchStrap.rotation.x = Math.PI / 2;
      watchStrap.position.y = -0.19;
      const watchFace = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.032, 0.012), darkMat);
      watchFace.position.set(0.04, -0.19, 0);
      watchFace.rotation.y = Math.PI / 2;
      elbowPivot.add(watchStrap, watchFace);
    } else {
      for (const by of [-0.185, -0.202]) {
        const bracelet = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.0055, 6, 14), darkMat);
        bracelet.rotation.x = Math.PI / 2;
        bracelet.position.y = by;
        elbowPivot.add(bracelet);
      }
    }

    const hand = createSculptedHand(skinMat);
    hand.position.set(0, -0.22, 0);
    if (side === -1) hand.scale.x = -1;
    elbowPivot.add(hand);

    return { armPivot, elbowPivot, forearm, hand, upperSleeve, sleeveCuff, sleeveFold, shoulderCap };
  }

  const leftArm = createArm(-1);
  const rightArm = createArm(1);
  chestGroup.add(leftArm.armPivot, rightArm.armPivot);

  // Optional robber corner props attached to right hand
  if (heldProp === 'cigarette') {
    const cigMat = new THREE.MeshStandardMaterial({ color: '#F5F2EA', roughness: 0.7 });
    const emberMat = new THREE.MeshStandardMaterial({
      color: '#FF5A1F',
      emissive: '#FF5A1F',
      emissiveIntensity: 1.8,
      roughness: 0.3,
    });
    propMaterials.push(cigMat, emberMat);
    const cig = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.11, 6), cigMat);
    cig.rotation.x = Math.PI * 0.45;
    cig.position.set(0, -0.28, 0.08);
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), emberMat);
    ember.position.set(0, -0.28, 0.135);
    rightArm.elbowPivot.add(cig, ember);
  } else if (heldProp === 'bat') {
    const batMat = new THREE.MeshStandardMaterial({ color: '#5A3A24', roughness: 0.72 });
    propMaterials.push(batMat);
    const bat = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.016, 0.52, 8), batMat);
    bat.rotation.x = Math.PI * 0.38;
    bat.position.set(0, -0.27, 0.22);
    bat.castShadow = true;
    rightArm.elbowPivot.add(bat);
  }

  // --- ARTICULATED CARGO DENIM LEGS & SCULPTED SNEAKERS ---
  function createLeg(side: -1 | 1) {
    const legPivot = new THREE.Group();
    legPivot.position.set(side * 0.1, -0.02, 0);

    // Tapered thigh with natural knee fold
    const thighGeo = createLatheLimb(
      [
        [0.068, -0.4],
        [0.078, -0.22],
        [0.092, -0.02],
        [0.088, 0.04],
      ],
      16
    );
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;
    legPivot.add(thigh);

    // 3D Sculpted Side Cargo Pocket + Flap + Subtle Yellow YB Tag (matching reference!)
    const pocketGroup = new THREE.Group();
    pocketGroup.position.set(side * 0.084, -0.22, 0.0);
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.145, 0.115), pantsMat);
    pouch.castShadow = true;
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.034, 0.122), pantsMat);
    flap.position.y = 0.062;
    const tagYB = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.02, 0.028), accentMat);
    tagYB.position.set(side * 0.016, -0.045, 0.032);
    pocketGroup.add(pouch, flap, tagYB);
    legPivot.add(pocketGroup);

    // Knee Pivot & Tapered Calf + Jogger Cuff
    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.4, 0);
    legPivot.add(kneePivot);

    const shinGeo = createLatheLimb(
      [
        [0.052, -0.36],
        [0.062, -0.2],
        [0.069, -0.04],
        [0.066, 0.03],
      ],
      16
    );
    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.castShadow = true;
    kneePivot.add(shin);

    const ankleCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.052, 0.042, 14), ribbedMat);
    ankleCuff.position.y = -0.355;
    kneePivot.add(ankleCuff);

    const footGroup = new THREE.Group();
    footGroup.position.set(0, -0.46, 0);
    const sneaker = createSculptedSneaker(shoeMainMat, shoeSoleMat, shoeVampMat, shoeTrimMat, shoeLaceMat);
    footGroup.add(sneaker);
    kneePivot.add(footGroup);

    return { legPivot, kneePivot, footGroup, thigh, shin, pocketGroup };
  }

  const leftLeg = createLeg(-1);
  const rightLeg = createLeg(1);
  pelvisGroup.add(leftLeg.legPivot, rightLeg.legPivot);

  // --- HAIR BUILDER (7 Detailed Sculpted Angolan & Urban Haircuts) ---
  function rebuildHair(style: CharacterAppearance['hairStyle']) {
    while (hairContainer.children.length > 0) {
      const child = hairContainer.children[0];
      hairContainer.remove(child);
      child.traverse((sub) => {
        if ((sub as THREE.Mesh).isMesh) (sub as THREE.Mesh).geometry.dispose();
      });
    }

    const addSideburns = (height = 0.055, yCenter = 0.032) => {
      for (const sx of [-1, 1]) {
        const sb = new THREE.Mesh(new THREE.BoxGeometry(0.016, height, 0.026), hairFadeMat);
        sb.position.set(sx * 0.106, yCenter, 0.032);
        sb.rotation.z = sx * 0.14;
        hairContainer.add(sb);
      }
    };

    const addTempleLineup = (yPos = 0.095, width = 0.156) => {
      const lineupBar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.022, 0.034), hairMat);
      lineupBar.position.set(0, yPos, 0.102);
      hairContainer.add(lineupBar);
      for (const sx of [-1, 1]) {
        const cShape = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.038, 0.036), hairMat);
        cShape.position.set(sx * (width * 0.5 + 0.004), yPos - 0.015, 0.088);
        cShape.rotation.y = sx * 0.42;
        hairContainer.add(cShape);
      }
    };

    if (style === 'afro') {
      // Tapered temple fade + sharp line-up + dense sponge-twist afro crown
      const fadeBase = new THREE.Mesh(
        new THREE.SphereGeometry(0.132, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
        hairFadeMat
      );
      fadeBase.scale.set(0.9, 1.07, 1.02);
      fadeBase.position.set(0, 0.026, -0.008);
      hairContainer.add(fadeBase);
      addSideburns(0.054, 0.032);
      addTempleLineup(0.098, 0.155);

      const twistCrown = new THREE.Group();
      twistCrown.position.set(0, 0.134, -0.006);
      const ringSpecs: ReadonlyArray<[number, number, number, number]> = [
        [1, 0, 0.044, 0.028],
        [6, 0.038, 0.04, 0.027],
        [10, 0.072, 0.028, 0.025],
        [14, 0.098, 0.008, 0.022],
      ];
      for (let r = 0; r < ringSpecs.length; r++) {
        const [count, rad, py, size] = ringSpecs[r];
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + r * 0.42;
          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), hairMat);
          puff.position.set(Math.cos(ang) * rad * 0.94, py, Math.sin(ang) * rad * 1.04);
          puff.scale.set(0.96, 1.2, 0.96);
          puff.castShadow = true;
          twistCrown.add(puff);
        }
      }
      hairContainer.add(twistCrown);
    } else if (style === 'fade') {
      // Modern Angolan high-top taper fade with sharp line-up, razor temple part & textured curl top
      const lowerTaper = new THREE.Mesh(
        new THREE.SphereGeometry(0.128, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hairFadeMat
      );
      lowerTaper.scale.set(0.91, 1.04, 1.02);
      lowerTaper.position.set(0, 0.022, -0.008);
      hairContainer.add(lowerTaper);
      addSideburns(0.06, 0.03);

      // Mid-fade sculpted crown collar
      const midFade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.108, 0.118, 0.056, 20),
        hairMat
      );
      midFade.scale.set(0.92, 1, 1.04);
      midFade.position.set(0, 0.122, -0.004);
      midFade.castShadow = true;
      hairContainer.add(midFade);
      addTempleLineup(0.104, 0.158);

      // Crisp left-temple razor part stripe
      const razorPart = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.009, 0.115), skinMat);
      razorPart.position.set(-0.072, 0.146, 0.02);
      razorPart.rotation.y = 0.08;
      hairContainer.add(razorPart);

      // Textured sponge curls crowning the top of the high-top fade
      const topCluster = new THREE.Group();
      topCluster.position.set(0, 0.152, -0.004);
      const fadeRings: ReadonlyArray<[number, number, number, number]> = [
        [1, 0, 0.018, 0.024],
        [6, 0.04, 0.016, 0.022],
        [11, 0.078, 0.012, 0.02],
      ];
      for (let r = 0; r < fadeRings.length; r++) {
        const [cnt, rad, py, sz] = fadeRings[r];
        for (let i = 0; i < cnt; i++) {
          const ang = (i / cnt) * Math.PI * 2 + r * 0.55;
          const curl = new THREE.Mesh(new THREE.DodecahedronGeometry(sz, 0), hairMat);
          curl.position.set(Math.cos(ang) * rad * 0.9, py, Math.sin(ang) * rad * 1.06);
          curl.scale.set(1.0, 0.85, 1.0);
          curl.castShadow = true;
          topCluster.add(curl);
        }
      }
      hairContainer.add(topCluster);
    } else if (style === 'braids') {
      // Detailed scalp cornrows leading back into articulated hanging box-braids with gold cuffs
      const fadeScalp = new THREE.Mesh(
        new THREE.SphereGeometry(0.129, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
        hairFadeMat
      );
      fadeScalp.scale.set(0.92, 1.04, 1.02);
      fadeScalp.position.set(0, 0.026, -0.008);
      hairContainer.add(fadeScalp);

      // 7 sculpted cornrow ridges sweeping front-to-back across crown
      for (let i = -3; i <= 3; i++) {
        const xOff = i * 0.028;
        const arcLift = Math.cos((i / 4) * 1.1) * 0.018;
        const cornrowCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(xOff * 0.82, 0.092 + arcLift * 0.3, 0.108 - Math.abs(i) * 0.01),
          new THREE.Vector3(xOff * 0.95, 0.15 + arcLift, 0.03),
          new THREE.Vector3(xOff, 0.138 + arcLift * 0.6, -0.07),
          new THREE.Vector3(xOff * 0.9, 0.05, -0.132),
        ]);
        const cornrow = new THREE.Mesh(new THREE.TubeGeometry(cornrowCurve, 14, 0.012, 7, false), hairMat);
        cornrow.castShadow = true;
        hairContainer.add(cornrow);
      }

      // 9 hanging box-braids draping naturally down the nape & shoulders with gold cuffs
      for (let i = -4; i <= 4; i++) {
        const bx = i * 0.027;
        const bz = -0.118 + Math.abs(i) * 0.014;
        const swayOut = i * 0.009;
        const braidCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(bx * 0.9, 0.07, bz),
          new THREE.Vector3(bx + swayOut * 0.5, -0.035, bz - 0.025),
          new THREE.Vector3(bx + swayOut, -0.145, bz - 0.032),
        ]);
        const braid = new THREE.Mesh(new THREE.TubeGeometry(braidCurve, 10, 0.0125, 7, false), hairMat);
        braid.castShadow = true;
        hairContainer.add(braid);

        if (Math.abs(i) % 2 === 1) {
          const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.022, 8), accentMat);
          cuff.position.set(bx + swayOut * 0.85, -0.115, bz - 0.03);
          hairContainer.add(cuff);
        }
      }
    } else if (style === 'locs') {
      // Sculpted urban dreadlocks sweeping across the crown & cascading around the sides/back
      const scalp = new THREE.Mesh(
        new THREE.SphereGeometry(0.136, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hairMat
      );
      scalp.scale.set(0.92, 1.05, 1.03);
      scalp.position.set(0, 0.028, -0.006);
      hairContainer.add(scalp);

      // Layered dreadlock strands fanning from crown forward/sideways/back
      const locConfigs: ReadonlyArray<[number, number, number, number, boolean]> = [
        [-0.085, 0.075, -0.118, 0.04, true],
        [-0.06, 0.095, -0.115, -0.02, false],
        [-0.032, 0.115, -0.11, -0.08, true],
        [0, 0.125, -0.112, -0.09, false],
        [0.032, 0.115, -0.11, -0.08, true],
        [0.06, 0.095, -0.115, -0.02, false],
        [0.085, 0.075, -0.118, 0.04, true],
        // Side-swept temple & front-crown locs framing forehead/cheeks
        [-0.095, 0.11, 0.055, -0.12, false],
        [-0.065, 0.135, 0.078, -0.08, true],
        [-0.024, 0.142, 0.088, -0.05, false],
        [0.024, 0.142, 0.088, 0.05, true],
        [0.065, 0.135, 0.078, 0.08, false],
        [0.095, 0.11, 0.055, 0.12, true],
      ];
      locConfigs.forEach(([sx, sy, sz, outX, hasCuff], idx) => {
        const isFront = sz > 0;
        const curve = isFront
          ? new THREE.CatmullRomCurve3([
              new THREE.Vector3(sx * 0.55, 0.155, 0.01),
              new THREE.Vector3(sx * 0.92, sy + 0.025, sz + 0.015),
              new THREE.Vector3(sx + outX * 0.25, sy - 0.07, sz - 0.015),
              new THREE.Vector3(sx + outX * 0.45, sy - 0.155, sz - 0.045),
            ])
          : new THREE.CatmullRomCurve3([
              new THREE.Vector3(sx * 0.45, 0.155, 0.02),
              new THREE.Vector3(sx * 0.85, sy + 0.045, sz + 0.04),
              new THREE.Vector3(sx + outX * 0.4, 0.02, sz - 0.025),
              new THREE.Vector3(sx + outX * 0.7, -0.11 - (idx % 2) * 0.025, sz - 0.042),
            ]);
        const loc = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.016, 7, false), hairMat);
        loc.castShadow = true;
        hairContainer.add(loc);

        if (hasCuff) {
          const tip = curve.getPoint(0.84);
          const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.02, 8), accentMat);
          cuff.position.copy(tip);
          hairContainer.add(cuff);
        }
      });
    } else if (style === 'bun') {
      // Sleek pulled-back hair base + sculpted hair band + textured curly high puff bun
      const sleekBase = new THREE.Mesh(
        new THREE.SphereGeometry(0.135, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
        hairMat
      );
      sleekBase.scale.set(0.92, 1.06, 1.03);
      sleekBase.position.set(0, 0.028, -0.008);
      hairContainer.add(sleekBase);

      // Gold elastic wrap band at base of high puff
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.01, 8, 20), accentMat);
      band.rotation.x = Math.PI / 2 - 0.22;
      band.position.set(0, 0.158, -0.036);
      hairContainer.add(band);

      // Lush sculpted puff/bun cluster
      const puffGroup = new THREE.Group();
      puffGroup.position.set(0, 0.204, -0.046);
      const centerPuff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.062, 1), hairMat);
      centerPuff.castShadow = true;
      puffGroup.add(centerPuff);
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        const lobe = new THREE.Mesh(new THREE.DodecahedronGeometry(0.032, 0), hairMat);
        lobe.position.set(Math.cos(ang) * 0.044, (i % 2 === 0 ? 0.014 : -0.01), Math.sin(ang) * 0.044);
        lobe.castShadow = true;
        puffGroup.add(lobe);
      }
      hairContainer.add(puffGroup);
    } else if (style === 'wavy') {
      // Tapered sides + sculpted layered wavy crop sweeping forward & right
      const fadeSides = new THREE.Mesh(
        new THREE.SphereGeometry(0.129, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
        hairFadeMat
      );
      fadeSides.scale.set(0.91, 1.04, 1.02);
      fadeSides.position.set(0, 0.025, -0.008);
      hairContainer.add(fadeSides);
      addSideburns(0.058, 0.03);

      // Sculpted layered wave ridges sweeping across crown
      for (let row = 0; row < 5; row++) {
        const zBase = -0.065 + row * 0.038;
        const yBase = 0.142 - Math.abs(row - 2) * 0.012;
        const waveCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.088, yBase - 0.018, zBase - 0.015),
          new THREE.Vector3(-0.025, yBase + 0.014, zBase + 0.012),
          new THREE.Vector3(0.035, yBase + 0.006, zBase - 0.006),
          new THREE.Vector3(0.092, yBase - 0.02, zBase + 0.015),
        ]);
        const waveRidge = new THREE.Mesh(new THREE.TubeGeometry(waveCurve, 14, 0.022, 8, false), hairMat);
        waveRidge.scale.set(1, 0.72, 1.08);
        waveRidge.castShadow = true;
        hairContainer.add(waveRidge);
      }
    } else {
      // 'buzz' — Clean Angolan Máquina Zero / Low Caesar with sharp line-up & diagonal razor part
      const buzzCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
        hairFadeMat
      );
      buzzCap.scale.set(0.91, 1.05, 1.02);
      buzzCap.position.set(0, 0.026, -0.008);
      hairContainer.add(buzzCap);

      const buzzCrown = new THREE.Mesh(
        new THREE.SphereGeometry(0.124, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
        hairMat
      );
      buzzCrown.scale.set(0.92, 1.05, 1.03);
      buzzCrown.position.set(0, 0.034, -0.006);
      hairContainer.add(buzzCrown);

      addSideburns(0.056, 0.03);
      addTempleLineup(0.098, 0.158);

      // Signature diagonal barber razor part on left temple
      const partSlash = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.008, 0.11), skinMat);
      partSlash.position.set(-0.068, 0.138, 0.022);
      partSlash.rotation.y = 0.22;
      hairContainer.add(partSlash);
    }
  }

  // --- EXPRESSIVE FACIAL ANIMATION (5 Expressions) ---
  function setExpression(expr: FacialExpressionId) {
    leftBrow.rotation.z = 0;
    rightBrow.rotation.z = 0;
    leftBrow.position.y = 0.047;
    rightBrow.position.y = 0.047;
    eyelidL.rotation.x = -0.25;
    eyelidR.rotation.x = -0.25;
    leftEye.scale.set(1, 1, 1);
    rightEye.scale.set(1, 1, 1);
    mouthGroup.scale.set(1, 1, 1);
    mouthGroup.rotation.z = 0;
    upperLip.position.y = 0.0045;
    lowerLip.position.y = -0.0045;

    if (expr === 'happy') {
      leftBrow.position.y = 0.054;
      rightBrow.position.y = 0.054;
      leftBrow.rotation.z = 0.08;
      rightBrow.rotation.z = -0.08;
      mouthGroup.scale.set(1.24, 1.15, 1);
      lowerLip.position.y = -0.007;
    } else if (expr === 'angry') {
      leftBrow.rotation.z = -0.32;
      rightBrow.rotation.z = 0.32;
      leftBrow.position.y = 0.041;
      rightBrow.position.y = 0.041;
      eyelidL.rotation.x = 0.05;
      eyelidR.rotation.x = 0.05;
      mouthGroup.scale.set(0.88, 0.92, 1);
    } else if (expr === 'surprised') {
      leftEye.scale.set(1.18, 1.24, 1);
      rightEye.scale.set(1.18, 1.24, 1);
      eyelidL.rotation.x = -0.45;
      eyelidR.rotation.x = -0.45;
      leftBrow.position.y = 0.062;
      rightBrow.position.y = 0.062;
      mouthGroup.scale.set(0.68, 1.85, 1);
      lowerLip.position.y = -0.009;
    } else if (expr === 'confident') {
      rightBrow.position.y = 0.056;
      leftBrow.rotation.z = -0.1;
      eyelidL.rotation.x = -0.1;
      eyelidR.rotation.x = -0.1;
      mouthGroup.rotation.z = 0.14;
      mouthGroup.scale.set(1.12, 1.0, 1);
    }
  }

  function updateAppearance(app: CharacterAppearance) {
    skinMat.color.set(app.skinTone);
    jacketMat.color.set(app.shirtColor);
    pantsMat.color.set(app.pantsColor);
    hairMat.color.set(app.hairColor);
    hairFadeMat.color.copy(skinMat.color).lerp(hairMat.color, 0.55);

    const style = app.outfitStyle ?? 'urban_jacket';
    if (style === 'tech_hoodie') {
      hoodMesh.visible = true;
      jacketShell.visible = true;
      waistRib.visible = true;
      collarStand.visible = false;
      necklaceGroup.visible = false;
      teeMat.color.set('#06B6D4');
      ribbedMat.color.set('#181C24');
      accentMat.color.set('#06B6D4');
      accentMat.emissive.set('#0891B2');
      accentMat.emissiveIntensity = 0.4;
      shoeMainMat.color.set('#F8FAFC');
      shoeVampMat.color.set('#CBD5E1');
      shoeTrimMat.color.set('#06B6D4');
      shoeSoleMat.color.set('#0F172A');
      shoeLaceMat.color.set('#06B6D4');
    } else if (style === 'urban_jacket') {
      hoodMesh.visible = false;
      jacketShell.visible = true;
      waistRib.visible = true;
      collarStand.visible = true;
      necklaceGroup.visible = true;
      teeMat.color.set('#F4C430');
      ribbedMat.color.set('#222B38');
      accentMat.color.set('#F4C430');
      accentMat.emissive.set('#000000');
      accentMat.emissiveIntensity = 0;
      shoeMainMat.color.set('#6D3B8E');
      shoeVampMat.color.set('#B5AA99');
      shoeTrimMat.color.set('#F5B724');
      shoeSoleMat.color.set('#F1F5F9');
      shoeLaceMat.color.set('#7E3FA6');
    } else {
      // Classic Free Tee/Shirt
      hoodMesh.visible = false;
      jacketShell.visible = false;
      waistRib.visible = false;
      collarStand.visible = false;
      necklaceGroup.visible = true;
      teeMat.color.set(app.shirtColor);
      ribbedMat.color.set('#1F242D');
      accentMat.color.set('#F4C430');
      accentMat.emissive.set('#000000');
      accentMat.emissiveIntensity = 0;
      shoeMainMat.color.set('#1B1D24');
      shoeVampMat.color.set('#E2E8F0');
      shoeTrimMat.color.set('#F4C430');
      shoeSoleMat.color.set('#F1F5F9');
      shoeLaceMat.color.set('#F4C430');
    }

    // Also keep upper sleeves matching classic tee color when classic mode active
    leftArm.upperSleeve.material = style === 'classic' ? teeMat : jacketMat;
    rightArm.upperSleeve.material = style === 'classic' ? teeMat : jacketMat;
    leftArm.shoulderCap.material = style === 'classic' ? teeMat : jacketMat;
    rightArm.shoulderCap.material = style === 'classic' ? teeMat : jacketMat;
    leftArm.sleeveCuff.visible = style !== 'classic';
    rightArm.sleeveCuff.visible = style !== 'classic';
    leftArm.sleeveFold.visible = style === 'urban_jacket';
    rightArm.sleeveFold.visible = style === 'urban_jacket';

    // Apply body build proportions (80-90kg fuller build for Zungueiras vs athletic)
    const isHeavy = app.bodyBuild === 'curvy_heavy' || heldProp === 'bacia';
    if (isHeavy) {
      cranium.scale.set(1.06, 0.98, 1.05);
      pelvisMesh.scale.set(1.42, 1.04, 1.04);
      teeMesh.scale.set(1.36, 1.02, 0.98);
      jacketShell.scale.set(1.36, 1.02, 0.98);
      waistRib.scale.set(1.36, 1.02, 0.98);
      leftArm.armPivot.position.x = -0.25;
      rightArm.armPivot.position.x = 0.25;
      leftArm.upperSleeve.scale.set(1.24, 1.0, 1.24);
      rightArm.upperSleeve.scale.set(1.24, 1.0, 1.24);
      leftArm.forearm.scale.set(1.2, 1.0, 1.2);
      rightArm.forearm.scale.set(1.2, 1.0, 1.2);
      leftLeg.legPivot.position.x = -0.125;
      rightLeg.legPivot.position.x = 0.125;
      leftLeg.thigh.scale.set(1.28, 1.0, 1.28);
      rightLeg.thigh.scale.set(1.28, 1.0, 1.28);
      leftLeg.shin.scale.set(1.22, 1.0, 1.22);
      rightLeg.shin.scale.set(1.22, 1.0, 1.22);
      leftLeg.pocketGroup.visible = false;
      rightLeg.pocketGroup.visible = false;
      panoGroup.visible = true;
      panoMat.color.set(app.pantsColor === '#23314A' ? '#D96B27' : app.pantsColor);
    } else {
      cranium.scale.set(1, 1, 1);
      pelvisMesh.scale.set(1.12, 1.0, 0.74);
      teeMesh.scale.set(1.12, 1.0, 0.73);
      jacketShell.scale.set(1.13, 1.0, 0.77);
      waistRib.scale.set(1.13, 1.0, 0.77);
      leftArm.armPivot.position.x = -0.205;
      rightArm.armPivot.position.x = 0.205;
      leftArm.upperSleeve.scale.set(1, 1, 1);
      rightArm.upperSleeve.scale.set(1, 1, 1);
      leftArm.forearm.scale.set(1, 1, 1);
      rightArm.forearm.scale.set(1, 1, 1);
      leftLeg.legPivot.position.x = -0.1;
      rightLeg.legPivot.position.x = 0.1;
      leftLeg.thigh.scale.set(1, 1, 1);
      rightLeg.thigh.scale.set(1, 1, 1);
      leftLeg.shin.scale.set(1, 1, 1);
      rightLeg.shin.scale.set(1, 1, 1);
      leftLeg.pocketGroup.visible = true;
      rightLeg.pocketGroup.visible = true;
      panoGroup.visible = false;
    }

    rebuildHair(app.hairStyle);
    glassesGroup.visible = app.accessory === 'glasses';
    capGroup.visible = app.accessory === 'cap';
    backpackGroup.visible = app.accessory === 'backpack';
    setExpression(app.expression ?? (heldProp === 'cigarette' || heldProp === 'bat' ? 'angry' : 'neutral'));
  }

  updateAppearance(initialAppearance);

  let nameSprite: THREE.Sprite | null = null;
  if (label) {
    nameSprite = createNameTagSprite(label.name, label.role, label.accentColor);
    nameSprite.position.y = heldProp === 'bacia' ? 2.46 : 2.26;
    root.add(nameSprite);
  }

  let gaitPhase = 0;
  let activeEmote: CharacterEmote = 'none';

  function setEmote(emote: CharacterEmote) {
    activeEmote = emote;
  }

  function setGoodsVisible(visible: boolean) {
    if (baciaPropGroup) {
      baciaPropGroup.visible = visible;
    }
  }

  function animateGait(
    distanceMoved: number,
    speed: number,
    elapsed: number,
    isSitting: boolean,
    isLeaningCorner = false,
    jumpY = 0
  ) {
    const carryingHeadBacia = heldProp === 'bacia' && (!baciaPropGroup || baciaPropGroup.visible);
    const safeJumpY = Math.max(0, jumpY);
    bodyGroup.position.y = safeJumpY;
    const shadowScale = Math.max(0.55, 1 - safeJumpY * 0.28);
    shadowMesh.scale.setScalar(shadowScale);
    shadowMat.opacity = Math.max(0.18, 0.52 - safeJumpY * 0.22);

    if (isSitting) {
      pelvisGroup.position.y = 0.48;
      pelvisGroup.rotation.set(0, 0, 0);
      spineGroup.rotation.set(0.05, 0, 0);
      chestGroup.rotation.set(0, 0, 0);
      leftLeg.legPivot.rotation.set(-Math.PI * 0.48, 0, -0.04);
      rightLeg.legPivot.rotation.set(-Math.PI * 0.48, 0, 0.04);
      leftLeg.kneePivot.rotation.x = Math.PI * 0.48;
      rightLeg.kneePivot.rotation.x = Math.PI * 0.48;
      leftLeg.footGroup.rotation.x = 0;
      rightLeg.footGroup.rotation.x = 0;
      leftArm.armPivot.rotation.set(-0.46, 0, -0.08);
      rightArm.armPivot.rotation.set(-0.46, 0, 0.08);
      leftArm.elbowPivot.rotation.x = -0.42;
      rightArm.elbowPivot.rotation.x = -0.42;
      headGroup.rotation.set(-0.02, Math.sin(elapsed * 0.7) * 0.06, 0);
      return;
    }

    if (safeJumpY > 0.04) {
      pelvisGroup.position.y = 0.88;
      pelvisGroup.rotation.set(0.04, 0, 0);
      spineGroup.rotation.set(0.12, 0, 0);
      chestGroup.rotation.set(0.04, 0, 0);
      leftLeg.legPivot.rotation.set(-0.48, 0, -0.06);
      rightLeg.legPivot.rotation.set(-0.24, 0, 0.06);
      leftLeg.kneePivot.rotation.x = 0.76;
      rightLeg.kneePivot.rotation.x = 0.46;
      leftArm.armPivot.rotation.set(-0.85, 0, -0.35);
      rightArm.armPivot.rotation.set(-0.85, 0, 0.35);
      leftArm.elbowPivot.rotation.x = -0.75;
      rightArm.elbowPivot.rotation.x = -0.75;
      headGroup.rotation.set(-0.05, 0, 0);
      return;
    }

    if (distanceMoved > 0.0005 && speed > 0.1) {
      const isRunning = speed > 6.4;
      gaitPhase += distanceMoved * (isRunning ? 2.65 : 2.25);

      const s = Math.sin(gaitPhase);
      const c = Math.cos(gaitPhase);
      const hipAmp = isRunning ? 0.82 : Math.min(0.62, 0.34 + speed * 0.05);

      // Hip & knee flexion (realistic bent knee on forward swing, straighter plant)
      leftLeg.legPivot.rotation.set(s * hipAmp, 0, 0);
      rightLeg.legPivot.rotation.set(-s * hipAmp, 0, 0);
      leftLeg.kneePivot.rotation.x = Math.max(0.06, -c * (isRunning ? 0.92 : 0.58) + 0.16);
      rightLeg.kneePivot.rotation.x = Math.max(0.06, c * (isRunning ? 0.92 : 0.58) + 0.16);

      // Foot contact pitch
      leftLeg.footGroup.rotation.x = c * 0.18;
      rightLeg.footGroup.rotation.x = -c * 0.18;

      // Counter-rotating shoulders/chest & bent elbows
      const armAmp = isRunning ? 0.92 : 0.58;
      if (carryingHeadBacia) {
        // One arm gracefully steadying or natural gentle sway while head balances bacia
        rightArm.armPivot.rotation.set(-0.55, 0, 0.28);
        rightArm.elbowPivot.rotation.x = -1.35;
        leftArm.armPivot.rotation.set(s * 0.35, 0, -0.1);
        leftArm.elbowPivot.rotation.x = -0.28;
        headGroup.rotation.set(0, 0, 0);
        chestGroup.rotation.set(0, s * 0.04, 0);
        spineGroup.rotation.set(0.02, 0, 0);
      } else {
        leftArm.armPivot.rotation.set(-s * armAmp, 0, -0.09);
        rightArm.armPivot.rotation.set(s * armAmp, 0, 0.09);
        leftArm.elbowPivot.rotation.x = isRunning ? -1.12 + Math.max(0, -s) * 0.35 : -0.35 - Math.max(0, s) * 0.3;
        rightArm.elbowPivot.rotation.x = isRunning ? -1.12 + Math.max(0, s) * 0.35 : -0.35 - Math.max(0, -s) * 0.3;

        spineGroup.rotation.set(isRunning ? 0.14 : 0.04, -s * (isRunning ? 0.12 : 0.07), 0);
        chestGroup.rotation.set(0, -s * 0.06, 0);
        headGroup.rotation.set(isRunning ? -0.08 : -0.02, s * 0.04, 0);
      }

      pelvisGroup.position.y = 0.88 + Math.abs(c) * (isRunning ? 0.055 : 0.024);
      pelvisGroup.rotation.set(0, s * 0.06, c * 0.025);
      return;
    }

    if (activeEmote === 'dance') {
      const beat = elapsed * 6.4;
      pelvisGroup.position.y = 0.88 + Math.abs(Math.sin(beat)) * 0.1;
      pelvisGroup.rotation.y = Math.sin(beat * 0.5) * 0.24;
      spineGroup.rotation.set(0.06, Math.sin(beat) * 0.12, Math.sin(beat * 0.5) * 0.08);
      headGroup.rotation.set(Math.sin(beat * 2) * 0.1, Math.sin(beat * 0.5) * 0.15, 0);
      leftArm.armPivot.rotation.set(-0.95 + Math.sin(beat) * 0.45, 0, -0.32);
      rightArm.armPivot.rotation.set(-0.95 - Math.sin(beat) * 0.45, 0, 0.32);
      leftArm.elbowPivot.rotation.x = -0.85;
      rightArm.elbowPivot.rotation.x = -0.85;
      leftLeg.legPivot.rotation.x = Math.sin(beat) * 0.22;
      rightLeg.legPivot.rotation.x = -Math.sin(beat) * 0.22;
      leftLeg.kneePivot.rotation.x = 0.28;
      rightLeg.kneePivot.rotation.x = 0.28;
      return;
    }

    if (activeEmote === 'clap') {
      const clap = elapsed * 9.0;
      pelvisGroup.position.y = 0.88 + Math.abs(Math.sin(clap * 0.5)) * 0.03;
      pelvisGroup.rotation.set(0, 0, 0);
      spineGroup.rotation.set(0.03, 0, 0);
      leftArm.armPivot.rotation.set(-0.95, 0.34 + Math.sin(clap) * 0.2, 0);
      rightArm.armPivot.rotation.set(-0.95, -0.34 - Math.sin(clap) * 0.2, 0);
      leftArm.elbowPivot.rotation.x = -0.9;
      rightArm.elbowPivot.rotation.x = -0.9;
      leftLeg.legPivot.rotation.x *= 0.82;
      rightLeg.legPivot.rotation.x *= 0.82;
      leftLeg.kneePivot.rotation.x = 0.08;
      rightLeg.kneePivot.rotation.x = 0.08;
      headGroup.rotation.x = Math.sin(clap * 0.5) * 0.07;
      return;
    }

    if (activeEmote === 'celebrate') {
      const cheer = elapsed * 5.2;
      pelvisGroup.position.y = 0.88 + Math.abs(Math.sin(cheer)) * 0.14;
      pelvisGroup.rotation.set(0, Math.sin(cheer * 0.5) * 0.12, 0);
      spineGroup.rotation.set(-0.04, 0, 0);
      leftArm.armPivot.rotation.set(-2.45 + Math.sin(cheer) * 0.22, 0, -0.24);
      rightArm.armPivot.rotation.set(-2.45 - Math.sin(cheer) * 0.22, 0, 0.24);
      leftArm.elbowPivot.rotation.x = -0.25;
      rightArm.elbowPivot.rotation.x = -0.25;
      leftLeg.legPivot.rotation.x = 0;
      rightLeg.legPivot.rotation.x = 0;
      leftLeg.kneePivot.rotation.x = 0.08;
      rightLeg.kneePivot.rotation.x = 0.08;
      return;
    }

    if (isLeaningCorner) {
      pelvisGroup.position.y = 0.87 + Math.sin(elapsed * 1.4) * 0.008;
      pelvisGroup.rotation.set(-0.08, 0, 0.05);
      spineGroup.rotation.set(-0.04, 0, 0.03);
      leftLeg.legPivot.rotation.x = -0.14;
      rightLeg.legPivot.rotation.x = 0.22;
      leftLeg.kneePivot.rotation.x = 0.14;
      rightLeg.kneePivot.rotation.x = 0.28;
      leftArm.armPivot.rotation.set(0.16, 0, -0.12);
      rightArm.armPivot.rotation.set(
        heldProp === 'cigarette' ? -0.78 + Math.sin(elapsed * 1.1) * 0.1 : -0.32,
        0,
        0.1
      );
      rightArm.elbowPivot.rotation.x = heldProp === 'cigarette' ? -0.95 : -0.45;
      headGroup.rotation.y = Math.sin(elapsed * 0.85) * 0.24;
      headGroup.rotation.x = 0.04;
      return;
    }

    // Natural organic idle breathing + subtle weight shift & relaxed arm flare
    const breath = Math.sin(elapsed * 2.1);
    const sway = Math.sin(elapsed * 0.95);
    pelvisGroup.position.y = 0.88 + breath * 0.008;
    pelvisGroup.rotation.set(0, sway * 0.035, sway * 0.015);
    spineGroup.rotation.set(breath * 0.015, -sway * 0.025, 0);
    chestGroup.rotation.set(breath * 0.018, 0, 0);

    leftLeg.legPivot.rotation.x *= 0.84;
    rightLeg.legPivot.rotation.x *= 0.84;
    leftLeg.kneePivot.rotation.x *= 0.84;
    rightLeg.kneePivot.rotation.x *= 0.84;
    leftLeg.footGroup.rotation.x *= 0.84;
    rightLeg.footGroup.rotation.x *= 0.84;

    if (carryingHeadBacia) {
      rightArm.armPivot.rotation.set(-0.48, 0, 0.26);
      rightArm.elbowPivot.rotation.x = -1.25;
      leftArm.armPivot.rotation.set(-0.04, 0, -0.12);
      leftArm.elbowPivot.rotation.x = -0.22;
      headGroup.rotation.set(0, sway * 0.05, 0);
    } else {
      leftArm.armPivot.rotation.x = leftArm.armPivot.rotation.x * 0.84 + (-0.04 + breath * 0.02) * 0.16;
      leftArm.armPivot.rotation.y *= 0.84;
      leftArm.armPivot.rotation.z = leftArm.armPivot.rotation.z * 0.84 + -0.14 * 0.16;
      leftArm.elbowPivot.rotation.x = leftArm.elbowPivot.rotation.x * 0.84 + -0.24 * 0.16;

      rightArm.armPivot.rotation.x = rightArm.armPivot.rotation.x * 0.84 + (-0.04 + breath * 0.02) * 0.16;
      rightArm.armPivot.rotation.y *= 0.84;
      rightArm.armPivot.rotation.z = rightArm.armPivot.rotation.z * 0.84 + 0.14 * 0.16;
      rightArm.elbowPivot.rotation.x = rightArm.elbowPivot.rotation.x * 0.84 + -0.24 * 0.16;

      headGroup.rotation.y = sway * 0.08;
      headGroup.rotation.x = breath * 0.02;
    }
  }

  return {
    root,
    bodyGroup,
    pelvisGroup,
    spineGroup,
    chestGroup,
    neckGroup,
    headGroup,
    leftArmPivot: leftArm.armPivot,
    rightArmPivot: rightArm.armPivot,
    leftElbowPivot: leftArm.elbowPivot,
    rightElbowPivot: rightArm.elbowPivot,
    leftLegPivot: leftLeg.legPivot,
    rightLegPivot: rightLeg.legPivot,
    leftKneePivot: leftLeg.kneePivot,
    rightKneePivot: rightLeg.kneePivot,
    updateAppearance,
    setExpression,
    setEmote,
    setGoodsVisible,
    animateGait,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      skinMat.dispose();
      jacketMat.dispose();
      ribbedMat.dispose();
      teeMat.dispose();
      pantsMat.dispose();
      hairMat.dispose();
      hairFadeMat.dispose();
      accentMat.dispose();
      metalMat.dispose();
      shoeMainMat.dispose();
      shoeVampMat.dispose();
      shoeSoleMat.dispose();
      shoeTrimMat.dispose();
      shoeLaceMat.dispose();
      darkMat.dispose();
      eyeWhiteMat.dispose();
      irisMat.dispose();
      pupilMat.dispose();
      lipMat.dispose();
      panoMat.dispose();
      shadowMat.dispose();
      propMaterials.forEach((m) => m.dispose());
      if (nameSprite) {
        nameSprite.material.map?.dispose();
        nameSprite.material.dispose();
      }
    },
  };
}
