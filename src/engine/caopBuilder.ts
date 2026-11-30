import * as THREE from 'three';
import type { InteractablePoint } from '../game/types';
import type { AtmosphereRig } from './atmosphere';
import type { ProceduralTexturePack } from './textures';
import { createSignTexture } from './textures';

export interface CaopBuildContext {
  root: THREE.Group;
  textures: ProceduralTexturePack;
  atmosphere: AtmosphereRig;
  walkableMeshes: THREE.Object3D[];
  clickableMeshes: THREE.Object3D[];
  trackMat: <T extends THREE.Material>(m: T) => T;
  disposableTextures: THREE.Texture[];
  addBoxCollider: (id: string, cx: number, cz: number, w: number, d: number) => void;
  addInteractableMarker: (point: InteractablePoint) => void;
  addStreetKiosk: (id: string, x: number, z: number, title: string, accentHex?: string) => void;
  addStreetLamp: (x: number, z: number, facingDir?: number, working?: boolean) => void;
  nightLights: THREE.PointLight[];
  nightPoolMats: THREE.MeshBasicMaterial[];
}

interface CaopHouseOpts {
  id: string;
  x: number;
  z: number;
  y?: number;
  w: number;
  d: number;
  floors?: 1 | 2 | 3;
  floorH?: number;
  plasterColor: string;
  brickMode?: 'ground_brick' | 'upper_brick' | 'full_brick' | 'split_brick';
  facing?: 'south' | 'north' | 'east' | 'west';
  hasTank?: boolean;
  tankKind?: 'round_blue' | 'square_blue';
  hasStairs?: boolean;
  hasZincAwning?: boolean;
  signTitle?: string;
  collide?: boolean;
}

function createWarmLightPoolTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255, 190, 74, 0.55)');
  grad.addColorStop(0.5, 'rgba(255, 152, 42, 0.22)');
  grad.addColorStop(1, 'rgba(255, 130, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Computes terraced elevation for the CAOP hillside ("Morro da CAOP")
 * along the northern rim (Z < -24.5, X > 29) and eastern rim (X > 93.5).
 */
export function caopHillElevation(x: number, z: number): number {
  let hNorth = 0;
  if (z < -24.2 && x > 28) {
    const xBlend = Math.min(1, (x - 28) / 7.5);
    const depth = -24.2 - z; // positive going north
    if (depth < 4.3) {
      hNorth = (depth / 4.3) * 3.6;
    } else if (depth < 10.6) {
      // Patamar 1 terrace shelf (Z = -28.5 .. -34.8)
      hNorth = 3.6;
    } else if (depth < 16.2) {
      const t = (depth - 10.6) / 5.6;
      hNorth = 3.6 + t * 4.2;
    } else if (depth < 22.8) {
      // Patamar 2 terrace shelf (Z = -40.4 .. -47.0)
      hNorth = 7.8;
    } else {
      const crest = Math.min(10.5, (depth - 22.8) * 0.58);
      const ridgeWave = Math.sin(x * 0.14) * 1.4 + Math.cos(z * 0.16) * 0.8;
      hNorth = 7.8 + crest + Math.max(-0.5, ridgeWave);
    }
    hNorth *= xBlend;
  }

  let hEast = 0;
  if (x > 93.2) {
    const dx = x - 93.2;
    if (dx < 2.8) {
      hEast = (dx / 2.8) * 2.4;
    } else if (dx < 10.5) {
      hEast = 2.4;
    } else {
      const ridge = Math.min(11, (dx - 10.5) * 0.52);
      const wave = Math.cos(z * 0.14) * 1.1;
      hEast = 2.4 + ridge + Math.max(-0.4, wave);
    }
  }

  return Math.max(hNorth, hEast);
}

export function buildCaopSuburb(ctx: CaopBuildContext): void {
  const {
    root,
    textures,
    atmosphere,
    walkableMeshes,
    clickableMeshes,
    trackMat,
    disposableTextures,
    addBoxCollider,
    addInteractableMarker,
    addStreetKiosk,
    addStreetLamp,
    nightLights,
    nightPoolMats,
  } = ctx;

  // ============================================================
  // 1. SHARED CAOP MATERIALS (Brick, Plaster, Concrete Slab, Zinc, Blue Tanks)
  // ============================================================
  const brickMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.brick,
      color: '#ffffff',
      bumpMap: textures.plasterBump,
      bumpScale: 0.04,
      roughness: 0.88,
    })
  );
  const concreteRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.concreteRoof,
      color: '#ffffff',
      roughness: 0.86,
    })
  );
  const parapetMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6E747E', roughness: 0.85 }));
  const plinthMat = trackMat(new THREE.MeshStandardMaterial({ color: '#52565E', roughness: 0.9 }));
  const zincMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#848D98', roughness: 0.44, metalness: 0.25 })
  );
  const blueTankMat = trackMat(
    new THREE.MeshStandardMaterial({ color: '#1F6BE3', roughness: 0.3, metalness: 0.08 })
  );
  const darkBlueTrimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#13499E', roughness: 0.4 }));
  const doorMat = trackMat(new THREE.MeshStandardMaterial({ color: '#38251C', roughness: 0.65 }));
  const frameMat = trackMat(new THREE.MeshStandardMaterial({ color: '#242830', roughness: 0.6 }));
  const stairMat = trackMat(new THREE.MeshStandardMaterial({ color: '#83878E', roughness: 0.88 }));
  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8A5634', roughness: 0.72 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#242933', roughness: 0.45, metalness: 0.68 }));

  const plasterMatCache = new Map<string, THREE.MeshStandardMaterial>();
  const getPlasterMat = (hex: string) => {
    let m = plasterMatCache.get(hex);
    if (!m) {
      m = trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          bumpMap: textures.plasterBump,
          bumpScale: 0.025,
          roughness: 0.82,
        })
      );
      plasterMatCache.set(hex, m);
    }
    return m;
  };

  // ============================================================
  // 2. PAVED GRID STREETS, SIDEWALKS, ALLEYS & CROSSWALKS
  // ============================================================
  // Sub-base paved concrete/cobble urban apron across CAOP blocks (no red-earth gaps inside paved streets!)
  const caopUrbanBase = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 54),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.sidewalk, color: '#BFB9AE', roughness: 0.9 }))
  );
  caopUrbanBase.rotation.x = -Math.PI / 2;
  caopUrbanBase.position.set(60, 0.015, 0);
  caopUrbanBase.receiveShadow = true;
  caopUrbanBase.userData.walkableGround = true;
  walkableMeshes.push(caopUrbanBase);
  root.add(caopUrbanBase);

  // Horizontal & Vertical Asphalt Textures (matching road axis)
  const asphaltNS = textures.asphalt;
  const asphaltEW = textures.asphalt.clone();
  asphaltEW.rotation = Math.PI / 2;
  asphaltEW.repeat.set(1, 16);
  asphaltEW.needsUpdate = true;
  disposableTextures.push(asphaltEW);

  const roadMatNS = trackMat(new THREE.MeshStandardMaterial({ map: asphaltNS, color: '#ffffff', roughness: 0.82 }));
  const roadMatEW = trackMat(new THREE.MeshStandardMaterial({ map: asphaltEW, color: '#ffffff', roughness: 0.82 }));
  const sideMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.sidewalk, color: '#D6D0C4', roughness: 0.84 })
  );
  const alleyMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.cobble, color: '#706B64', roughness: 0.9 })
  );
  const stripeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#EAE6DC', roughness: 0.7 }));

  // Pale concrete sidewalk pads extending right up to the asphalt curbs
  const blockSidewalks: Array<[number, number, number, number]> = [
    [36.6, -11.2, 14.8, 15.6], // CAOP A North block
    [36.6, 11.2, 14.8, 15.6], // CAOP A South block
    [57.0, -11.2, 16.0, 15.6], // CAOP B North block
    [57.0, 11.2, 16.0, 15.6], // CAOP B South block
    [78.8, -11.2, 17.6, 15.6], // CAOP C North block
    [78.8, 11.2, 17.6, 15.6], // CAOP C South block
  ];
  for (const [bx, bz, bw, bd] of blockSidewalks) {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(bw, bd), sideMat);
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(bx, 0.022, bz);
    pad.receiveShadow = true;
    pad.userData.walkableGround = true;
    walkableMeshes.push(pad);
    root.add(pad);
  }

  // Interior narrow dark pedestrian alleys ("becos") cutting through the blocks
  for (const ax of [37, 56, 76, 83]) {
    const alley = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 42), alleyMat);
    alley.rotation.x = -Math.PI / 2;
    alley.position.set(ax, 0.026, 0);
    alley.userData.walkableGround = true;
    walkableMeshes.push(alley);
    root.add(alley);
  }

  // Main E-W Asphalt Street ("Rua da CAOP A · B · C", X=+7..+93, Z=0)
  const mainCaopRoad = new THREE.Mesh(new THREE.PlaneGeometry(86, 6.8), roadMatEW);
  mainCaopRoad.rotation.x = -Math.PI / 2;
  mainCaopRoad.position.set(50, 0.036, 0);
  mainCaopRoad.receiveShadow = true;
  mainCaopRoad.userData.walkableGround = true;
  walkableMeshes.push(mainCaopRoad);
  root.add(mainCaopRoad);

  // North & South Perimeter Asphalt Streets framing the CAOP blocks (Z = -21.5 and +21.5)
  for (const pz of [-21.5, 21.5]) {
    const pRoad = new THREE.Mesh(new THREE.PlaneGeometry(68.5, 5.2), roadMatEW);
    pRoad.rotation.x = -Math.PI / 2;
    pRoad.position.set(58.5, 0.034, pz);
    pRoad.receiveShadow = true;
    pRoad.userData.walkableGround = true;
    walkableMeshes.push(pRoad);
    root.add(pRoad);
  }

  // Cross-streets (X = 26.8, 46.5, 67.5, 90.0)
  for (const rx of [26.8, 46.5, 67.5, 90.0]) {
    const cRoad = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 48.2), roadMatNS);
    cRoad.rotation.x = -Math.PI / 2;
    cRoad.position.set(rx, 0.04, 0);
    cRoad.receiveShadow = true;
    cRoad.userData.walkableGround = true;
    walkableMeshes.push(cRoad);
    root.add(cRoad);
  }

  // Pedestrian Crosswalk Stripes at CAOP intersections
  for (const cx of [29.8, 43.4, 49.6, 64.4, 70.6, 86.8]) {
    for (let i = -2; i <= 2; i++) {
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.55), stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(cx, 0.045, i * 1.15);
      root.add(stripe);
    }
  }
  for (const rx of [26.8, 46.5, 67.5, 90.0]) {
    for (const cz of [-4.2, 4.2]) {
      for (let i = -2; i <= 2; i++) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.5), stripeMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(rx + i * 0.95, 0.045, cz);
        root.add(stripe);
      }
    }
  }

  // ============================================================
  // 3. TERRACED HILLSIDE ("MORRO DA CAOP") & CONCRETE STAIRWAYS
  // ============================================================
  function createHillMesh(w: number, d: number, segW: number, segD: number, cx: number, cz: number) {
    const geo = new THREE.PlaneGeometry(w, d, segW, segD);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const earthCol = new THREE.Color('#8C4A30');
    const darkEarthCol = new THREE.Color('#693624');
    const grassCol = new THREE.Color('#3F6836');
    const darkGrassCol = new THREE.Color('#2E4E28');
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = pos.getX(i) + cx;
      const wz = pos.getZ(i) + cz;
      const wy = caopHillElevation(wx, wz);
      pos.setY(i, wy);

      // Blend red laterite soil on slopes/paths and dark scrub green on steeper hillsides
      const patch = Math.sin(wx * 0.22 + wz * 0.19) * 0.5 + 0.5;
      const onShelf = Math.abs(wy - 3.6) < 0.25 || Math.abs(wy - 7.8) < 0.25 || Math.abs(wy - 2.4) < 0.25;
      if (onShelf) {
        tmpCol.copy(earthCol).lerp(darkEarthCol, patch * 0.45);
      } else if (patch > 0.42) {
        tmpCol.copy(grassCol).lerp(darkGrassCol, (patch - 0.42) * 1.3);
      } else {
        tmpCol.copy(earthCol).lerp(grassCol, patch * 1.1);
      }
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        bumpMap: textures.plasterBump,
        bumpScale: 0.08,
        roughness: 0.94,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // North Terraced Morro (X = 25..123, Z = -24..-72) & Eastern Slope (X = 93..126, Z = -26..+36)
  createHillMesh(98, 48, 40, 22, 74, -48);
  createHillMesh(34, 62, 14, 24, 109, 5);

  // Paved Hillside Road along Patamar 1 (X = 33..92, Z = -31.5, Y = 3.64) + Ramp from Z=-22
  const patamarRoad = new THREE.Mesh(new THREE.PlaneGeometry(59, 4.4), roadMatEW);
  patamarRoad.rotation.x = -Math.PI / 2;
  patamarRoad.position.set(62.5, 3.64, -31.5);
  patamarRoad.receiveShadow = true;
  root.add(patamarRoad);

  const rampSteps = 8;
  for (let i = 0; i < rampSteps; i++) {
    const t = (i + 0.5) / rampSteps;
    const rz = -23.5 - t * 6.5;
    const ry = caopHillElevation(34.5, rz) + 0.08;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.25, 1.1), stairMat);
    seg.position.set(34.5, ry, rz);
    seg.rotation.x = 0.44;
    root.add(seg);
  }

  // Hillside Concrete Stairways ("Escadarias do Morro") climbing Patamar 1 & Patamar 2
  const addHillsideStairway = (x: number, zStart: number, zEnd: number, yStart: number, yEnd: number, width = 2.4) => {
    const steps = 12;
    const totalRun = zStart - zEnd; // positive since zEnd < zStart
    const totalRise = yEnd - yStart;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const sy = yStart + t * totalRise;
      const sz = zStart - t * totalRun;
      const step = new THREE.Mesh(new THREE.BoxGeometry(width, 0.34, (totalRun / steps) + 0.15), stairMat);
      step.position.set(x, sy, sz);
      step.receiveShadow = true;
      root.add(step);
    }
    // Side concrete curbs along stairs
    const length = Math.hypot(totalRun, totalRise);
    const angle = Math.atan2(totalRise, totalRun);
    for (const side of [-width * 0.5 - 0.14, width * 0.5 + 0.14]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, length), parapetMat);
      curb.position.set(x + side, (yStart + yEnd) * 0.5 + 0.14, (zStart + zEnd) * 0.5);
      curb.rotation.x = angle;
      root.add(curb);
    }
  };
  addHillsideStairway(52, -23.8, -29.2, 0.05, 3.68, 2.5);
  addHillsideStairway(74, -23.8, -29.2, 0.05, 3.68, 2.5);
  addHillsideStairway(62, -33.8, -40.8, 3.68, 7.88, 2.3);
  addHillsideStairway(84, -33.8, -40.8, 3.68, 7.88, 2.3);

  // ============================================================
  // 4. BRICK & PLASTER SELF-BUILT CAOP HOUSE GENERATOR
  // ============================================================
  const addCaopHouse = (opts: CaopHouseOpts) => {
    const {
      id,
      x,
      z,
      y = 0,
      w,
      d,
      floors = 2,
      floorH = 2.65,
      plasterColor,
      brickMode = 'ground_brick',
      facing = 'south',
      hasTank = true,
      tankKind = 'round_blue',
      hasStairs = false,
      hasZincAwning = false,
      signTitle,
      collide = true,
    } = opts;

    const g = new THREE.Group();
    g.position.set(x, y, z);

    const plasterMat = getPlasterMat(plasterColor);
    const totalH = floors * floorH;

    // 1. Concrete Foundation Plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.28, d + 0.24), plinthMat);
    plinth.position.y = 0.14;
    plinth.receiveShadow = true;
    g.add(plinth);

    // 2. Stacked Masonry & Plaster Stories
    if (floors === 1) {
      if (brickMode === 'split_brick') {
        const brickPart = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, floorH, d), brickMat);
        brickPart.position.set(-w * 0.26, 0.28 + floorH * 0.5, 0);
        brickPart.castShadow = true;
        brickPart.receiveShadow = true;
        const plastPart = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, floorH, d), plasterMat);
        plastPart.position.set(w * 0.24, 0.28 + floorH * 0.5, 0);
        plastPart.castShadow = true;
        plastPart.receiveShadow = true;
        g.add(brickPart, plastPart);
      } else {
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(w, floorH, d),
          brickMode === 'full_brick' ? brickMat : plasterMat
        );
        body.position.y = 0.28 + floorH * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        g.add(body);
      }
    } else {
      for (let fl = 0; fl < floors; fl++) {
        const fh = fl === 0 ? floorH : floorH * 0.94;
        const fy = 0.28 + (fl === 0 ? fh * 0.5 : floorH + (fl - 1) * floorH * 0.94 + fh * 0.5);
        const useBrick =
          brickMode === 'full_brick' ||
          (brickMode === 'ground_brick' && fl === 0) ||
          (brickMode === 'upper_brick' && fl === floors - 1);

        if (brickMode === 'split_brick' && fl === floors - 1) {
          const leftWing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, fh, d), brickMat);
          leftWing.position.set(-w * 0.26, fy, 0);
          leftWing.castShadow = true;
          leftWing.receiveShadow = true;
          const rightWing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, fh, d * 0.98), plasterMat);
          rightWing.position.set(w * 0.24, fy, 0);
          rightWing.castShadow = true;
          rightWing.receiveShadow = true;
          g.add(leftWing, rightWing);
        } else {
          const flMesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, fh, d),
            useBrick ? brickMat : plasterMat
          );
          flMesh.position.y = fy;
          flMesh.castShadow = true;
          flMesh.receiveShadow = true;
          g.add(flMesh);
        }
      }
    }

    const actualTopY =
      0.28 + (floors === 1 ? floorH : floorH + (floors - 1) * floorH * 0.94);

    // 3. Flat Concrete Slab Roof ("laje de betão") + Raised Parapet Rim ("platibanda")
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.18, d + 0.2), concreteRoofMat);
    slab.position.y = actualTopY + 0.09;
    slab.receiveShadow = true;
    g.add(slab);

    const paraH = 0.34;
    const paraT = 0.18;
    const paraY = actualTopY + 0.18 + paraH * 0.5;
    const pNorth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, paraH, paraT), parapetMat);
    pNorth.position.set(0, paraY, -d * 0.5);
    const pSouth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, paraH, paraT), parapetMat);
    pSouth.position.set(0, paraY, d * 0.5);
    const pWest = new THREE.Mesh(new THREE.BoxGeometry(paraT, paraH, d), parapetMat);
    pWest.position.set(-w * 0.5, paraY, 0);
    const pEast = new THREE.Mesh(new THREE.BoxGeometry(paraT, paraH, d), parapetMat);
    pEast.position.set(w * 0.5, paraY, 0);
    g.add(pNorth, pSouth, pWest, pEast);

    // 4. Rooftop Stair-Access Hatch ("caixa de escada") & Blue Water Tank ("caixa de água")
    const roofSurfaceY = actualTopY + 0.18;
    const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 1.15), parapetMat);
    hatch.position.set(-w * 0.2, roofSurfaceY + 0.36, -d * 0.16);
    const hatchCap = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.1, 1.28), concreteRoofMat);
    hatchCap.position.set(-w * 0.2, roofSurfaceY + 0.76, -d * 0.16);
    g.add(hatch, hatchCap);

    if (hasTank) {
      if (tankKind === 'round_blue') {
        const stand = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.28, 0.92), plinthMat);
        stand.position.set(w * 0.22, roofSurfaceY + 0.14, d * 0.14);
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.95, 10), blueTankMat);
        tank.position.set(w * 0.22, roofSurfaceY + 0.75, d * 0.14);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 10), darkBlueTrimMat);
        lid.position.set(w * 0.22, roofSurfaceY + 1.25, d * 0.14);
        g.add(stand, tank, lid);
      } else {
        const cistern = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.65, 1.1), blueTankMat);
        cistern.position.set(w * 0.18, roofSurfaceY + 0.33, d * 0.16);
        const rim = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.1, 1.16), darkBlueTrimMat);
        rim.position.set(w * 0.18, roofSurfaceY + 0.66, d * 0.16);
        g.add(cistern, rim);
      }
    }

    // 5. Oriented Facade: Doors, Windows (some lit at night), Zinc Awning & Exterior Stairs
    const facade = new THREE.Group();
    if (facing === 'north') facade.rotation.y = Math.PI;
    else if (facing === 'east') facade.rotation.y = Math.PI / 2;
    else if (facing === 'west') facade.rotation.y = -Math.PI / 2;
    g.add(facade);

    const frontZ = (facing === 'east' || facing === 'west' ? w : d) * 0.5;
    const frontW = facing === 'east' || facing === 'west' ? d : w;

    // Ground Doorway
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.05, 0.12), frameMat);
    doorFrame.position.set(-frontW * 0.22, 1.3, frontZ + 0.03);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.92, 0.14), doorMat);
    doorLeaf.position.set(-frontW * 0.22, 1.24, frontZ + 0.04);
    facade.add(doorFrame, doorLeaf);

    // Windows per floor (alternating warm interior glow & shuttered frames)
    const winCount = frontW >= 6 ? 2 : 1;
    for (let fl = 0; fl < floors; fl++) {
      const wy = 1.65 + fl * floorH * 0.94;
      for (let c = 0; c < winCount; c++) {
        const wx = fl === 0 ? frontW * 0.22 : (c === 0 ? -frontW * 0.22 : frontW * 0.24);
        if (fl === 0 && c > 0) continue;
        const wFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.92, 0.12), frameMat);
        wFrame.position.set(wx, wy, frontZ + 0.03);
        const isLit = (fl + c + Math.round(x)) % 2 === 0;
        const wPane = new THREE.Mesh(
          new THREE.BoxGeometry(0.76, 0.74, 0.14),
          isLit ? atmosphere.windowGlowMat : frameMat
        );
        wPane.position.set(wx, wy, frontZ + 0.04);
        facade.add(wFrame, wPane);
      }
    }

    // Optional Corrugated Zinc Veranda Awning ("telheiro de zinco")
    if (hasZincAwning) {
      const awning = new THREE.Mesh(new THREE.BoxGeometry(frontW * 0.88, 0.08, 1.45), zincMat);
      awning.position.set(0, 2.52, frontZ + 0.72);
      awning.rotation.x = 0.22;
      facade.add(awning);
      for (const px of [-frontW * 0.36, frontW * 0.36]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.38, 6), frameMat);
        post.position.set(px, 1.2, frontZ + 1.32);
        facade.add(post);
      }
    }

    // Optional Exterior Stepped Concrete Staircase ("escadaria exterior")
    if (hasStairs && floors >= 2) {
      const stairX = frontW * 0.5 - 0.5;
      const steps = 7;
      for (let s = 0; s < steps; s++) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.36), stairMat);
        st.position.set(stairX, 0.36 + s * 0.34, frontZ + 1.55 - s * 0.24);
        facade.add(st);
      }
      // Upper terrace doorway at top of exterior stairs
      const upDoor = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.85, 0.12), doorMat);
      upDoor.position.set(stairX * 0.65, floorH + 1.2, frontZ + 0.03);
      facade.add(upDoor);
    }

    if (signTitle) {
      const sTex = createSignTexture(signTitle, '#17191F', '#F4C430');
      disposableTextures.push(sTex);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(frontW * 0.78, 4.4), 0.72, 0.14),
        trackMat(new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.38 }))
      );
      sign.position.set(0, Math.min(totalH - 0.3, 3.0), frontZ + 0.12);
      facade.add(sign);
    }

    root.add(g);
    if (collide) {
      addBoxCollider(id, x, z, w + 0.15, d + 0.15);
    }
  };

  // ============================================================
  // 5. ZONE SIGNBOARDS & CAOP A · B · C ARCHITECTURE LAYOUT
  // ============================================================
  const caopSigns: Array<{ x: number; z: number; title: string; col: string }> = [
    { x: 28.5, z: -4.2, title: 'CAOP A · COMÉRCIO', col: '#F4C430' },
    { x: 47.5, z: -4.2, title: 'CAOP B · PRAÇA & NAMORO', col: '#39A879' },
    { x: 68.5, z: -4.2, title: 'CAOP C · BECOS (PERIGO)', col: '#E05A47' },
  ];
  for (const cs of caopSigns) {
    const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8), steelMat);
    pL.position.set(cs.x, 1.8, cs.z);
    const sTex = createSignTexture(cs.title, '#17191F', cs.col);
    disposableTextures.push(sTex);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.92, 0.14),
      trackMat(new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.35 }))
    );
    board.position.set(cs.x, 3.4, cs.z);
    board.rotation.y = Math.PI / 2;
    root.add(pL, board);
  }

  // --- CAOP A (X = 29..44): Dense Brick & Ochre/Teal/Coral Self-Built Shops & Houses ---
  addCaopHouse({
    id: 'bldg_caop_a_loja',
    x: 36.6,
    z: -13.2,
    w: 5.4,
    d: 5.2,
    floors: 2,
    plasterColor: '#D4A82A',
    brickMode: 'ground_brick',
    facing: 'south',
    hasTank: true,
    tankKind: 'round_blue',
    hasStairs: true,
    hasZincAwning: true,
    signTitle: 'CAOP A · Comércio',
  });
  addCaopHouse({
    id: 'bldg_caop_a_n1',
    x: 31.2,
    z: -15.4,
    w: 4.4,
    d: 4.8,
    floors: 2,
    plasterColor: '#487A56',
    brickMode: 'upper_brick',
    facing: 'south',
    hasTank: true,
    tankKind: 'square_blue',
  });
  addCaopHouse({
    id: 'bldg_caop_a_n2',
    x: 41.8,
    z: -15.4,
    w: 4.6,
    d: 4.8,
    floors: 2,
    plasterColor: '#3C7696',
    brickMode: 'ground_brick',
    facing: 'south',
    hasTank: true,
    hasStairs: true,
  });
  addCaopHouse({
    id: 'bldg_caop_a_n3',
    x: 31.2,
    z: -9.8,
    w: 4.2,
    d: 4.2,
    floors: 2,
    plasterColor: '#C86C4A',
    brickMode: 'split_brick',
    facing: 'south',
    hasTank: true,
  });
  addCaopHouse({
    id: 'bldg_caop_a_n4',
    x: 41.8,
    z: -9.8,
    w: 4.4,
    d: 4.2,
    floors: 1,
    plasterColor: '#D4A82A',
    brickMode: 'full_brick',
    facing: 'south',
    hasZincAwning: true,
  });
  addCaopHouse({
    id: 'bldg_caop_a_s1',
    x: 31.4,
    z: 15.8,
    w: 4.6,
    d: 4.6,
    floors: 2,
    plasterColor: '#C86C4A',
    brickMode: 'split_brick',
    facing: 'north',
    hasTank: true,
  });
  addCaopHouse({
    id: 'bldg_caop_a_s2',
    x: 36.6,
    z: 16.0,
    w: 4.6,
    d: 4.4,
    floors: 2,
    plasterColor: '#3C7696',
    brickMode: 'ground_brick',
    facing: 'north',
    hasTank: true,
    tankKind: 'round_blue',
  });
  addCaopHouse({
    id: 'bldg_caop_a_s3',
    x: 41.8,
    z: 15.8,
    w: 4.6,
    d: 4.6,
    floors: 1,
    plasterColor: '#D4A82A',
    brickMode: 'full_brick',
    facing: 'north',
    hasZincAwning: true,
  });

  addStreetKiosk('kiosk_caop_a_1', 31, 10, 'Artigos CAOP A', '#F4C430');
  addStreetKiosk('kiosk_caop_a_2', 41, 10, 'Posto Fiscal CAOP', '#4AAEE8');
  addInteractableMarker({
    id: 'int_caop_a_market',
    region: 'young_fine',
    type: 'caop_market',
    title: 'Banca Comercial · CAOP A',
    subtitle: 'Comprar & vender artigos (cuidado com a fiscalização)',
    x: 36,
    z: -6.2,
    radius: 3.4,
    caopSector: 'caop_a',
  });

  // --- CAOP B (X = 49..65): Dense Multi-Story Brick/Plaster Block + Esplanada dos Namorados ---
  addCaopHouse({
    id: 'bldg_caop_b_casa1',
    x: 51.4,
    z: -11.4,
    w: 4.6,
    d: 4.6,
    floors: 2,
    plasterColor: '#C86C4A',
    brickMode: 'ground_brick',
    facing: 'south',
    hasTank: true,
    hasStairs: true,
    hasZincAwning: true,
  });
  addCaopHouse({
    id: 'bldg_caop_b_casa2',
    x: 57.6,
    z: -11.4,
    w: 5.0,
    d: 4.6,
    floors: 2,
    plasterColor: '#487A56',
    brickMode: 'upper_brick',
    facing: 'south',
    hasTank: true,
    tankKind: 'round_blue',
  });
  addCaopHouse({
    id: 'bldg_caop_b_casa3',
    x: 62.6,
    z: -11.2,
    w: 4.0,
    d: 4.6,
    floors: 2,
    plasterColor: '#D4A82A',
    brickMode: 'split_brick',
    facing: 'west',
    hasTank: false,
  });
  addCaopHouse({
    id: 'bldg_caop_b_casa4',
    x: 51.4,
    z: -16.6,
    w: 4.6,
    d: 4.2,
    floors: 2,
    plasterColor: '#3C7696',
    brickMode: 'upper_brick',
    facing: 'south',
    hasTank: true,
  });
  addCaopHouse({
    id: 'bldg_caop_b_casa5',
    x: 57.2,
    z: -16.6,
    w: 4.6,
    d: 4.2,
    floors: 1,
    plasterColor: '#A95B6E',
    brickMode: 'full_brick',
    facing: 'south',
    hasZincAwning: true,
  });
  // Keep (60..64, -17..-20) clear for npc_caop_assaltante_1 & cover wall; place corner houses south-west/east
  addCaopHouse({
    id: 'bldg_caop_b_s1',
    x: 49.8,
    z: 17.6,
    w: 4.2,
    d: 3.8,
    floors: 2,
    plasterColor: '#A95B6E',
    brickMode: 'ground_brick',
    facing: 'north',
    hasTank: true,
  });
  addCaopHouse({
    id: 'bldg_caop_b_s2',
    x: 63.6,
    z: 17.6,
    w: 4.4,
    d: 3.8,
    floors: 2,
    plasterColor: '#3C7696',
    brickMode: 'upper_brick',
    facing: 'north',
    hasTank: true,
    tankKind: 'square_blue',
  });
  addCaopHouse({
    id: 'bldg_caop_b_s3',
    x: 63.8,
    z: 7.4,
    w: 4.0,
    d: 4.4,
    floors: 2,
    plasterColor: '#D4A82A',
    brickMode: 'ground_brick',
    facing: 'west',
    hasTank: true,
  });

  addInteractableMarker({
    id: 'int_caop_b_market',
    region: 'young_fine',
    type: 'caop_market',
    title: 'Mercado da CAOP B',
    subtitle: 'Revender mercadorias (+14% margem)',
    x: 52,
    z: -7.5,
    radius: 3.1,
    caopSector: 'caop_b',
  });

  // Esplanada dos Namorados (CAOP B Plaza with romantic lighting, twin sign pillars & 2 sittable benches)
  const plazaPad = new THREE.Mesh(
    new THREE.BoxGeometry(11.5, 0.12, 9.5),
    trackMat(new THREE.MeshStandardMaterial({ map: textures.sidewalk, color: '#D9CBB6', roughness: 0.78 }))
  );
  plazaPad.position.set(56, 0.06, 11.5);
  plazaPad.receiveShadow = true;
  root.add(plazaPad);

  const esplanadaSignTex = createSignTexture('ESPLANADA DOS NAMORADOS · CAOP B', '#261428', '#F4C430');
  disposableTextures.push(esplanadaSignTex);
  const esplanadaArch = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 0.85, 0.18),
    trackMat(new THREE.MeshStandardMaterial({ map: esplanadaSignTex, emissive: '#35163B', emissiveIntensity: 0.35 }))
  );
  esplanadaArch.position.set(56, 3.1, 7.2);
  const esplanadaPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.1, 8), steelMat);
  esplanadaPostL.position.set(53.05, 1.55, 7.2);
  const esplanadaPostR = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.1, 8), steelMat);
  esplanadaPostR.position.set(58.95, 1.55, 7.2);
  root.add(esplanadaArch, esplanadaPostL, esplanadaPostR);

  const caopBenches: Array<{ id: string; title: string; bx: number; bz: number; rot: number; markerX: number; markerZ: number }> = [
    { id: 'int_caop_b_bench_1', title: 'Banco dos Namorados · Oeste', bx: 53.2, bz: 11.5, rot: Math.PI / 2, markerX: 54.4, markerZ: 11.5 },
    { id: 'int_caop_b_bench_2', title: 'Banco dos Namorados · Leste', bx: 58.8, bz: 11.5, rot: -Math.PI / 2, markerX: 57.6, markerZ: 11.5 },
  ];
  for (const cb of caopBenches) {
    const bench = new THREE.Group();
    bench.position.set(cb.bx, 0.12, cb.bz);
    bench.rotation.y = cb.rot;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.72), woodMat);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.1), woodMat);
    back.position.set(0, 0.8, -0.32);
    const lL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.68), steelMat);
    lL.position.set(-0.9, 0.22, 0);
    const lR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.68), steelMat);
    lR.position.set(0.9, 0.22, 0);
    bench.add(seat, back, lL, lR);
    const pt: InteractablePoint = {
      id: cb.id,
      region: 'young_fine',
      type: 'bench',
      title: cb.title,
      subtitle: 'Sentar na Esplanada da CAOP B (+14 Energia)',
      x: cb.markerX,
      z: cb.markerZ,
      radius: 2.4,
      seatX: cb.bx,
      seatZ: cb.bz,
      seatRotY: cb.rot,
    };
    bench.traverse((c) => {
      c.userData.interactable = pt;
    });
    clickableMeshes.push(bench);
    root.add(bench);
    addInteractableMarker(pt);
  }

  // --- CAOP C (X = 70..87): Dense Alley Blocks, Raw Brick + Concrete Houses & Night Danger ---
  // Note: keeps (76, -5.8), (81, -12), (82, -16), (79, -16), (83, -12), (77, 12), (82, 15) walkable!
  const caopCBlockHouses: CaopHouseOpts[] = [
    { id: 'bldg_caop_c_1', x: 71.8, z: -15.6, w: 4.6, d: 4.8, floors: 2, plasterColor: '#7E838C', brickMode: 'ground_brick', facing: 'south', hasTank: true },
    { id: 'bldg_caop_c_2', x: 76.6, z: -16.8, w: 4.2, d: 4.4, floors: 3, plasterColor: '#C86C4A', brickMode: 'upper_brick', facing: 'south', hasTank: true, tankKind: 'round_blue' },
    { id: 'bldg_caop_c_3', x: 86.2, z: -16.4, w: 4.4, d: 5.0, floors: 2, plasterColor: '#487A56', brickMode: 'full_brick', facing: 'west', hasStairs: true, hasTank: true },
    { id: 'bldg_caop_c_4', x: 71.8, z: -8.6, w: 4.2, d: 4.2, floors: 2, plasterColor: '#D4A82A', brickMode: 'ground_brick', facing: 'east', hasZincAwning: true },
    { id: 'bldg_caop_c_5', x: 71.8, z: 14.8, w: 4.6, d: 5.0, floors: 2, plasterColor: '#3C7696', brickMode: 'ground_brick', facing: 'north', hasTank: true },
    { id: 'bldg_caop_c_6', x: 71.8, z: 7.4, w: 4.2, d: 4.2, floors: 1, plasterColor: '#A95B6E', brickMode: 'split_brick', facing: 'north', hasZincAwning: true },
    { id: 'bldg_caop_c_7', x: 86.0, z: 7.4, w: 4.4, d: 4.6, floors: 2, plasterColor: '#7E838C', brickMode: 'upper_brick', facing: 'west', hasTank: true, hasStairs: true },
    { id: 'bldg_caop_c_8', x: 86.0, z: 15.2, w: 4.4, d: 4.8, floors: 2, plasterColor: '#D4A82A', brickMode: 'ground_brick', facing: 'north', hasTank: true, tankKind: 'square_blue' },
  ];
  for (const h of caopCBlockHouses) {
    addCaopHouse(h);
  }

  // Alley cover walls in CAOP C & CAOP B where corner robbers lean
  const alleyWallMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.brick, color: '#ffffff', roughness: 0.9 }));
  for (const [wx, wz, ww, wd] of [
    [64, -19, 4.5, 0.7],
    [78, 15.5, 5.2, 0.7],
    [85, -10.5, 0.7, 5.0],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, 2.3, wd), alleyWallMat);
    wall.position.set(wx, 1.15, wz);
    wall.castShadow = true;
    root.add(wall);
    addBoxCollider(`caop_wall_${wx}_${wz}`, wx, wz, ww, wd);
  }

  addStreetKiosk('kiosk_caop_c', 76, -5.8, 'Mercado Paralelo CAOP C', '#E05A47');
  addInteractableMarker({
    id: 'int_caop_c_market',
    region: 'young_fine',
    type: 'caop_market',
    title: 'Banca do Beco · CAOP C',
    subtitle: 'Venda de alto lucro (+32%) — Cuidado com polícia e noite!',
    x: 76,
    z: -2.2,
    radius: 3.2,
    caopSector: 'caop_c',
  });

  // ============================================================
  // 6. DENSE HILLSIDE TERRACED HOUSES (PATAMAR 1 & 2) + EAST PERIMETER BLOCK
  // ============================================================
  const palette = ['#D4A82A', '#487A56', '#C86C4A', '#3C7696', '#A95B6E', '#7E838C'];
  const brickModes: Array<'ground_brick' | 'upper_brick' | 'full_brick' | 'split_brick'> = [
    'ground_brick',
    'upper_brick',
    'split_brick',
    'full_brick',
  ];

  // Patamar 1 hillside row (Z = -27.5 & Z = -34.2, Y = 3.55) — matches image_fb1ebae3.png!
  const patamar1Xs = [38.5, 45.0, 56.8, 63.0, 69.2, 79.0, 85.4, 91.5];
  patamar1Xs.forEach((hx, idx) => {
    addCaopHouse({
      id: `caop_hill_p1_${idx}`,
      x: hx,
      z: -27.2,
      y: 3.55,
      w: 5.0 + (idx % 2) * 0.6,
      d: 4.5,
      floors: idx % 3 === 0 ? 1 : 2,
      plasterColor: palette[idx % palette.length],
      brickMode: brickModes[idx % brickModes.length],
      facing: 'south',
      hasTank: idx % 2 === 0,
      tankKind: idx % 4 === 0 ? 'square_blue' : 'round_blue',
      hasStairs: idx % 2 === 1,
      hasZincAwning: idx % 3 === 0,
      collide: false,
    });
  });

  // Patamar 1 back row (Z = -34.4, Y = 3.55) & Patamar 2 upper ridge houses (Z = -42.5, Y = 7.75)
  [41.5, 48.0, 55.5, 68.0, 75.5, 89.5].forEach((hx, idx) => {
    addCaopHouse({
      id: `caop_hill_p1b_${idx}`,
      x: hx,
      z: -34.8,
      y: 3.55,
      w: 5.2,
      d: 4.6,
      floors: idx % 2 === 0 ? 2 : 1,
      plasterColor: palette[(idx + 2) % palette.length],
      brickMode: brickModes[(idx + 1) % brickModes.length],
      facing: 'south',
      hasTank: true,
      hasStairs: idx % 2 === 0,
      collide: false,
    });
  });

  [44.5, 51.5, 58.2, 66.8, 74.0, 80.5, 88.5].forEach((hx, idx) => {
    addCaopHouse({
      id: `caop_hill_p2_${idx}`,
      x: hx,
      z: -42.8,
      y: 7.75,
      w: 5.4,
      d: 4.8,
      floors: idx % 2 === 0 ? 2 : 3,
      plasterColor: palette[(idx + 3) % palette.length],
      brickMode: brickModes[(idx + 2) % brickModes.length],
      facing: 'south',
      hasTank: idx % 2 === 0,
      hasStairs: true,
      hasZincAwning: idx % 3 === 1,
      collide: false,
    });
  });

  // East Slope & Perimeter Blocks (X = 95.5 .. 102.5, Y = 2.35) framing the eastern skyline
  for (let i = 0; i < 6; i++) {
    const hz = -18 + i * 7.4;
    addCaopHouse({
      id: `caop_east_slope_${i}`,
      x: 97.5,
      z: hz,
      y: 2.35,
      w: 5.2,
      d: 5.6,
      floors: i % 2 === 0 ? 2 : 3,
      plasterColor: palette[(i + 1) % palette.length],
      brickMode: brickModes[i % brickModes.length],
      facing: 'west',
      hasTank: true,
      hasStairs: i % 2 === 1,
      collide: false,
    });
  }

  // South Outer Block Row (Z = 27.5, X = 31..88) framing the aerial grid cleanly on the south edge
  [31.5, 38.0, 44.5, 52.0, 58.5, 65.0, 72.5, 79.0, 86.0].forEach((hx, idx) => {
    addCaopHouse({
      id: `caop_south_rim_${idx}`,
      x: hx,
      z: 27.6,
      y: 0,
      w: 5.2,
      d: 4.8,
      floors: idx % 2 === 0 ? 2 : 1,
      plasterColor: palette[(idx + 4) % palette.length],
      brickMode: brickModes[(idx + 1) % brickModes.length],
      facing: 'north',
      hasTank: true,
      tankKind: idx % 3 === 0 ? 'square_blue' : 'round_blue',
      collide: false,
    });
  });

  // ============================================================
  // 7. FACETED BROADLEAF TREES (INSTANCED) & UTILITY POLES + POWER WIRES
  // ============================================================
  const treeSpots: Array<[number, number, number]> = [
    [29.5, -5.2, 0],
    [43.8, 5.2, 0],
    [49.5, -5.2, 0],
    [64.2, 5.2, 0],
    [69.8, -5.2, 0],
    [87.2, 5.2, 0],
    [29.5, -19.2, 0],
    [54.0, -19.2, 0],
    [76.0, 19.2, 0],
    [50.5, 19.2, 0],
    [39.0, -25.6, 1.4],
    [49.0, -25.8, 1.5],
    [66.0, -25.8, 1.5],
    [81.5, -25.8, 1.5],
    [46.0, -37.2, 5.4],
    [58.0, -37.2, 5.4],
    [71.0, -37.2, 5.4],
    [86.5, -37.2, 5.4],
  ];

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.25, 2.2, 6);
  trunkGeo.translate(0, 1.1, 0);
  const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5A3E2B', roughness: 0.92 }));
  const crownGeo = new THREE.DodecahedronGeometry(1.55, 0);
  crownGeo.translate(0, 3.05, 0);
  const crownMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2F6438', roughness: 0.85 }));

  const trunksInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const crownsInst = new THREE.InstancedMesh(crownGeo, crownMat, treeSpots.length);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  treeSpots.forEach(([tx, tz, ty], i) => {
    const sc = 0.88 + (i % 4) * 0.1;
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, (i * 1.1) % (Math.PI * 2), 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunksInst.setMatrixAt(i, dummy.matrix);
    crownsInst.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.34 + (i % 3) * 0.02, 0.42, 0.24 + (i % 3) * 0.04);
    crownsInst.setColorAt(i, tint);
  });
  trunksInst.computeBoundingSphere();
  crownsInst.computeBoundingSphere();
  if (crownsInst.instanceColor) crownsInst.instanceColor.needsUpdate = true;
  root.add(trunksInst, crownsInst);

  // Utility Poles & Overhead Power Lines along CAOP Streets & Hillside
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4B3A2C', roughness: 0.88 }));
  const crossArmMat = trackMat(new THREE.MeshStandardMaterial({ color: '#2A2E36', roughness: 0.6 }));
  const wireMat = trackMat(new THREE.LineBasicMaterial({ color: '#14171E', transparent: true, opacity: 0.78 }));

  const poleLines: Array<Array<[number, number, number]>> = [
    // South side of Rua da CAOP
    [
      [29.5, 0, 3.8],
      [43.5, 0, 3.8],
      [49.5, 0, 3.8],
      [64.5, 0, 3.8],
      [70.5, 0, 3.8],
      [87.0, 0, 3.8],
    ],
    // North perimeter street
    [
      [29.5, 0, -19.2],
      [44.5, 0, -19.2],
      [59.5, 0, -19.2],
      [74.5, 0, -19.2],
      [88.0, 0, -19.2],
    ],
    // Patamar 1 hillside street
    [
      [35.0, 3.6, -29.6],
      [50.0, 3.6, -29.6],
      [65.0, 3.6, -29.6],
      [80.0, 3.6, -29.6],
      [92.0, 3.6, -29.6],
    ],
  ];

  const wirePositions: number[] = [];
  for (const row of poleLines) {
    for (let i = 0; i < row.length; i++) {
      const [px, py, pz] = row[i];
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.8, 6), poleMat);
      pole.position.set(px, py + 2.9, pz);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.08), crossArmMat);
      arm.position.set(px, py + 5.5, pz);
      root.add(pole, arm);

      if (i > 0) {
        const [qx, qy, qz] = row[i - 1];
        for (const offset of [-0.45, 0.45]) {
          // Segmented sag for power line
          const midX = (px + qx) * 0.5;
          const midY = (py + qy) * 0.5 + 5.15;
          const midZ = (pz + qz) * 0.5 + offset;
          wirePositions.push(qx, qy + 5.5, qz + offset, midX, midY, midZ);
          wirePositions.push(midX, midY, midZ, px, py + 5.5, pz + offset);
        }
      }
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePositions, 3));
  root.add(new THREE.LineSegments(wireGeo, wireMat));

  // ============================================================
  // 8. WARM SODIUM STREETLAMPS + DOWNWARD LIGHT CONES + GROUND POOLS + 3 STRATEGIC POINT LIGHTS
  // ============================================================
  const poolTex = createWarmLightPoolTexture();
  disposableTextures.push(poolTex);
  const poolMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: poolTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
  );
  poolMat.userData.baseOpacity = 0.58;
  const coneMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#FFB23B',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  coneMat.userData.baseOpacity = 0.13;
  nightPoolMats.push(poolMat, coneMat);

  const addCaopLampWithPool = (lx: number, ly: number, lz: number, dir: number, working: boolean) => {
    if (ly <= 0.1) {
      addStreetLamp(lx, lz, dir, working);
    } else {
      const g = new THREE.Group();
      g.position.set(lx, ly, lz);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.4, 8), steelMat);
      pole.position.y = 2.2;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.07), steelMat);
      arm.position.set(0.42 * dir, 4.35, 0);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 8),
        working ? atmosphere.lampEmissiveMat : steelMat
      );
      bulb.position.set(0.82 * dir, 4.24, 0);
      g.add(pole, arm, bulb);
      root.add(g);
    }

    if (working) {
      const pool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 18), poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lx + 0.8 * dir, ly + 0.055, lz);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.1, 12, 1, true), coneMat);
      cone.position.set(lx + 0.8 * dir, ly + 2.18, lz);
      root.add(pool, cone);
    }
  };

  // Streetlamps along CAOP A/B, North Perimeter & Hillside Terraces
  addCaopLampWithPool(32, 0, -4.2, 1, true);
  addCaopLampWithPool(42, 0, 4.2, -1, true);
  addCaopLampWithPool(54, 0, -4.2, 1, true);
  addCaopLampWithPool(60, 0, 14.8, -1, true);
  addCaopLampWithPool(38, 0, -19.0, 1, true);
  addCaopLampWithPool(56, 0, -19.0, 1, true);
  addCaopLampWithPool(72, 0, -4.2, 1, false); // CAOP C darker for night danger
  addCaopLampWithPool(80, 0, 4.2, -1, false);
  // Hillside Patamar 1 & 2 warm sodium lamps (giving the golden night glow in image_fb1ebae3.png!)
  addCaopLampWithPool(44, 3.6, -29.2, 1, true);
  addCaopLampWithPool(61, 3.6, -29.2, 1, true);
  addCaopLampWithPool(78, 3.6, -29.2, 1, true);
  addCaopLampWithPool(56, 7.8, -40.2, 1, true);
  addCaopLampWithPool(76, 7.8, -40.2, 1, true);

  // 3 Strategic Warm Sodium PointLights (budget <= 4) aimed at hillside houses & main street
  for (const [plx, ply, plz] of [
    [40, 5.2, -23.5],
    [58, 7.2, -24.5],
    [76, 7.2, -24.5],
  ]) {
    const pl = new THREE.PointLight('#FFAB3D', 0, 36, 1.35);
    pl.position.set(plx, ply, plz);
    root.add(pl);
    nightLights.push(pl);
  }
}
