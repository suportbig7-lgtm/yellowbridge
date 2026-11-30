import * as THREE from 'three';
import { COLLECTIBLE_POINTS, NPCS, YOUNG_FINE_STAGE_POS } from '../game/constants';
import type { AABBCollider, InteractablePoint, NPCDefinition, RegionId } from '../game/types';
import type { AtmosphereRig } from './atmosphere';
import type { ProceduralTexturePack } from './textures';
import {
  createBarSignTexture,
  createSignTexture,
  createYoungFineArchTexture,
  createYoungFineGraffitiTexture,
  createYoungFinePoleBannerTexture,
  drawYoungFineLedCanvas,
} from './textures';
import { createVehicleMesh, type VehicleInstance } from './vehicleMesh';

export interface BuiltRegionWorld {
  region: RegionId;
  root: THREE.Group;
  colliders: AABBCollider[];
  interactables: InteractablePoint[];
  vehicles: VehicleInstance[];
  npcDefs: NPCDefinition[];
  interactMarkers: THREE.Mesh[];
  collectibleMeshes: Map<string, THREE.Group>;
  festivalLights: THREE.MeshStandardMaterial[];
  stageSpotBeams: THREE.Mesh[];
  walkableMeshes: THREE.Object3D[];
  clickableMeshes: THREE.Object3D[];
  updateStageLed: (trackTitle: string, artist: string, isPlaying: boolean) => void;
  updatePlayerHouseVisual: (level: number) => void;
  groundHeightAt: (x: number, z: number) => number;
  dispose: () => void;
}

export function buildRegionWorld(
  region: RegionId,
  textures: ProceduralTexturePack,
  atmosphere: AtmosphereRig
): BuiltRegionWorld {
  const root = new THREE.Group();
  const colliders: AABBCollider[] = [];
  const interactables: InteractablePoint[] = [];
  const vehicles: VehicleInstance[] = [];
  const interactMarkers: THREE.Mesh[] = [];
  const collectibleMeshes = new Map<string, THREE.Group>();
  const festivalLights: THREE.MeshStandardMaterial[] = [];
  const stageSpotBeams: THREE.Mesh[] = [];
  const walkableMeshes: THREE.Object3D[] = [];
  const clickableMeshes: THREE.Object3D[] = [];
  let updateStageLed = (_trackTitle: string, _artist: string, _isPlaying: boolean) => {};
  const disposableTextures: THREE.Texture[] = [];
  const disposableMaterials: THREE.Material[] = [];

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };

  const markerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#F4C430',
      emissive: '#F4C430',
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.3,
    })
  );

  const doorMarkerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#39A879',
      emissive: '#39A879',
      emissiveIntensity: 0.85,
      roughness: 0.25,
      metalness: 0.3,
    })
  );

  function addInteractableMarker(point: InteractablePoint) {
    interactables.push(point);
    const mat = point.type === 'enter_building' ? doorMarkerMat : markerMat;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(point.type === 'enter_building' ? 0.92 : 0.95, 0.08, 10, 28),
      mat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(point.x, 0.14, point.z);
    ring.userData.interactable = point;
    root.add(ring);
    clickableMeshes.push(ring);

    if (point.type === 'enter_building') {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 0.06, 24),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: '#39A879',
            emissive: '#39A879',
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.52,
          })
        )
      );
      pad.position.set(point.x, 0.08, point.z);
      pad.userData.interactable = point;
      root.add(pad);
      clickableMeshes.push(pad);
    }

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(point.type === 'enter_building' ? 0.28 : 0.32, 0),
      mat
    );
    diamond.position.set(point.x, 1.45, point.z);
    diamond.userData.interactable = point;
    root.add(diamond);
    interactMarkers.push(diamond);
    clickableMeshes.push(diamond);
  }

  function addBoxCollider(id: string, cx: number, cz: number, w: number, d: number) {
    colliders.push({
      id,
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
    });
  }

  function addStreetLamp(x: number, z: number, facingDir = 1, working = true) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#242933', roughness: 0.42, metalness: 0.72 }));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.8, 8), poleMat);
    pole.position.y = 2.4;
    pole.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), poleMat);
    arm.position.set(0.45 * facingDir, 4.7, 0);
    const bulbMat = working
      ? atmosphere.lampEmissiveMat
      : trackMat(new THREE.MeshStandardMaterial({ color: '#4B4E56', roughness: 0.7 }));
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), bulbMat);
    bulb.position.set(0.9 * facingDir, 4.58, 0);
    g.add(pole, arm, bulb);
    root.add(g);
  }

  function addRegionCollectibles() {
    const regionLoot = COLLECTIBLE_POINTS.filter((c) => c.region === region);
    for (const loot of regionLoot) {
      const g = new THREE.Group();
      g.position.set(loot.x, 0, loot.z);

      const rarityHex =
        loot.rarity === 'epico' ? '#F4C430' : loot.rarity === 'raro' ? '#4AAEE8' : '#39A879';
      const glowMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: rarityHex,
          emissive: rarityHex,
          emissiveIntensity: 0.85,
          roughness: 0.25,
        })
      );
      const crateMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#3A2D22',
          roughness: 0.65,
          metalness: 0.2,
        })
      );
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 24), glowMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12;

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.42), crateMat);
      box.position.y = 0.24;
      box.castShadow = true;

      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.14), glowMat);
      trim.position.y = 0.44;

      g.add(ring, box, trim);
      root.add(g);
      collectibleMeshes.set(loot.id, g);

      const point: InteractablePoint = {
        id: `int_loot_${loot.id}`,
        region,
        type: 'collectible',
        title: `Explorar: ${loot.name}`,
        subtitle: `Raridade ${loot.rarity.toUpperCase()} · Recolher objecto`,
        x: loot.x,
        z: loot.z,
        radius: 2.8,
        collectibleId: loot.id,
      };
      g.traverse((ch) => {
        ch.userData.interactable = point;
      });
      clickableMeshes.push(g);
      interactables.push(point);
    }
  }

  function addTrafficLight(x: number, z: number, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: '#242933', roughness: 0.4, metalness: 0.75 }));
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.8, 8), poleMat);
    pole.position.y = 1.9;
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 0.32), poleMat);
    box.position.y = 3.5;
    const redL = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      trackMat(new THREE.MeshStandardMaterial({ color: '#E05A47', emissive: '#E05A47', emissiveIntensity: 1.2 }))
    );
    redL.position.set(0, 3.82, 0.16);
    const yelL = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      trackMat(new THREE.MeshStandardMaterial({ color: '#F4C430', emissive: '#F4C430', emissiveIntensity: 0.5 }))
    );
    yelL.position.set(0, 3.5, 0.16);
    const grnL = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 8, 8),
      trackMat(new THREE.MeshStandardMaterial({ color: '#39A879', emissive: '#39A879', emissiveIntensity: 1.4 }))
    );
    grnL.position.set(0, 3.18, 0.16);
    g.add(pole, box, redL, yelL, grnL);
    root.add(g);
  }

  function addStreetKiosk(id: string, x: number, z: number, title: string, accentHex = '#F4C430') {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const bodyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#252B36', roughness: 0.6 }));
    const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.45 }));
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 2.2), bodyMat);
    base.position.y = 1.1;
    base.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.2, 2.8), accentMat);
    roof.position.y = 2.35;
    roof.castShadow = true;
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.15, 0.65), accentMat);
    counter.position.set(0, 1.05, 1.25);
    const sTex = createSignTexture(title, '#17191F', accentHex);
    disposableTextures.push(sTex);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.52, 0.1),
      trackMat(new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.4 }))
    );
    sign.position.set(0, 2.65, 1.12);
    g.add(base, roof, counter, sign);
    root.add(g);
    addBoxCollider(id, x, z, 3.4, 2.4);
  }

  function addPlazaBenchAndPlanter(x: number, z: number, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8A5634', roughness: 0.72 }));
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#242933', roughness: 0.45, metalness: 0.7 }));
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.72), woodMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.1), woodMat);
    back.position.set(0, 0.82, -0.32);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.68), steelMat);
    legL.position.set(-0.9, 0.24, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.68), steelMat);
    legR.position.set(0.9, 0.24, 0);
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.62, 0.95),
      trackMat(new THREE.MeshStandardMaterial({ color: '#C86442', roughness: 0.78 }))
    );
    planter.position.set(1.75, 0.31, 0);
    const shrub = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.55, 0),
      trackMat(new THREE.MeshStandardMaterial({ color: '#398A54', roughness: 0.78 }))
    );
    shrub.position.set(1.75, 0.92, 0);
    g.add(seat, back, legL, legR, planter, shrub);
    root.add(g);
  }

  function addPlazaMonument(x: number, z: number) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const stoneMat = trackMat(new THREE.MeshStandardMaterial({ color: '#D8CFC0', roughness: 0.72 }));
    const waterMat = trackMat(new THREE.MeshPhysicalMaterial({ color: '#1F7EA1', roughness: 0.15, clearcoat: 0.9 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.3, metalness: 0.65 }));
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.7, 0.65, 20), stoneMat);
    rim.position.y = 0.32;
    const pool = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.0, 0.48, 20), waterMat);
    pool.position.y = 0.38;
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.1, 2.8, 12), stoneMat);
    pedestal.position.y = 1.65;
    const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), goldMat);
    emblem.position.y = 3.55;
    g.add(rim, pool, pedestal, emblem);
    root.add(g);
    addBoxCollider('plaza_fountain', x, z, 6.8, 6.8);
  }

  function addCompositeBuilding(opts: {
    id: string;
    x: number;
    z: number;
    w: number;
    h: number;
    d: number;
    wallColor: string;
    trimColor?: string;
    roofType: 'terracotta' | 'flat' | 'tin';
    signTitle?: string;
    signColor?: string;
    facing?: 'south' | 'north' | 'east' | 'west';
    hasMural?: boolean;
    hasVeranda?: boolean;
  }) {
    const {
      id,
      x,
      z,
      w,
      h,
      d,
      wallColor,
      trimColor = '#E8E5DC',
      roofType,
      signTitle,
      signColor = '#17191F',
      facing = 'south',
      hasMural = false,
      hasVeranda = false,
    } = opts;

    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const plinthMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5D6068', roughness: 0.88 }));
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: wallColor,
        bumpMap: textures.plasterBump,
        bumpScale: 0.03,
        roughness: 0.78,
      })
    );
    const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.55 }));
    const doorMat = trackMat(new THREE.MeshStandardMaterial({ color: '#3F281A', roughness: 0.58 }));
    const darkInteriorMat = trackMat(new THREE.MeshStandardMaterial({ color: '#101216', roughness: 0.95 }));

    // 1. Foundation plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.3, d + 0.3), plinthMat);
    plinth.position.y = 0.15;
    plinth.receiveShadow = true;
    g.add(plinth);

    // 2. Main Structural Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    body.position.y = 0.3 + h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // 3. Cornice / Trim band
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.22, d + 0.24), trimMat);
    cornice.position.y = 0.3 + h;
    g.add(cornice);

    // 4. Roof
    if (roofType === 'terracotta') {
      const roofMat = trackMat(
        new THREE.MeshStandardMaterial({ map: textures.roofTile, color: '#ffffff', roughness: 0.72 })
      );
      const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.76, 1.8, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      roof.position.y = 0.3 + h + 0.9;
      roof.castShadow = true;
      g.add(roof);
    } else if (roofType === 'tin') {
      const tinMat = trackMat(new THREE.MeshStandardMaterial({ color: '#79818C', roughness: 0.45, metalness: 0.65 }));
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 0.14, d + 0.6), tinMat);
      roof.position.y = 0.3 + h + 0.16;
      roof.rotation.x = 0.08;
      roof.castShadow = true;
      g.add(roof);
    } else {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.45, d + 0.1), trimMat);
      parapet.position.y = 0.3 + h + 0.22;
      g.add(parapet);
    }

    // Orient facade elements
    const facadeGroup = new THREE.Group();
    if (facing === 'north') facadeGroup.rotation.y = Math.PI;
    else if (facing === 'east') facadeGroup.rotation.y = Math.PI / 2;
    else if (facing === 'west') facadeGroup.rotation.y = -Math.PI / 2;
    g.add(facadeGroup);

    const frontZ = (facing === 'east' || facing === 'west' ? w : d) * 0.5;
    const frontW = facing === 'east' || facing === 'west' ? d : w;

    // 5. Recessed Doorway with solid jambs & header
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.5, 0.18), trimMat);
    doorFrame.position.set(0, 1.55, frontZ + 0.04);
    const doorVoid = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.25, 0.2), darkInteriorMat);
    doorVoid.position.set(0, 1.42, frontZ + 0.05);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.18, 0.08), doorMat);
    doorLeaf.position.set(0, 1.4, frontZ + 0.02);
    facadeGroup.add(doorFrame, doorVoid, doorLeaf);

    // 6. Multi-pane windows with crisp architectural sills & balcony railings on upper floors
    const floors = Math.max(1, Math.floor(h / 3.4));
    const winCols = Math.max(2, Math.floor(frontW / 3.2));
    for (let fl = 0; fl < floors; fl++) {
      const wy = 1.85 + fl * 3.2;
      for (let c = 0; c < winCols; c++) {
        const wx = -frontW * 0.36 + (c / Math.max(1, winCols - 1)) * (frontW * 0.72);
        if (fl === 0 && Math.abs(wx) < 1.3) continue; // skip doorway
        const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.35, 0.14), trimMat);
        frame.position.set(wx, wy, frontZ + 0.03);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.12, 0.16), atmosphere.windowGlowMat);
        glass.position.set(wx, wy, frontZ + 0.04);
        const sill = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.12, 0.24), trimMat);
        sill.position.set(wx, wy - 0.7, frontZ + 0.08);
        facadeGroup.add(frame, glass, sill);
      }

      if (fl >= 1 && frontW >= 8) {
        const balcSlab = new THREE.Mesh(new THREE.BoxGeometry(frontW * 0.62, 0.14, 0.9), plinthMat);
        balcSlab.position.set(0, wy - 0.85, frontZ + 0.45);
        const balcRail = new THREE.Mesh(new THREE.BoxGeometry(frontW * 0.62, 0.08, 0.08), trimMat);
        balcRail.position.set(0, wy - 0.1, frontZ + 0.86);
        facadeGroup.add(balcSlab, balcRail);
      }
    }

    // Rooftop details (water tanks / AC units / aerials)
    if (roofType === 'flat' || roofType === 'tin') {
      const roofTopY = 0.3 + h + (roofType === 'flat' ? 0.24 : 0.26);
      const acMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9EA6B2', roughness: 0.45, metalness: 0.45 }));
      const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.65, 0.9), acMat);
      acUnit.position.set(-w * 0.22, roofTopY + 0.32, -d * 0.18);
      g.add(acUnit);
      if (roofType === 'tin') {
        const tankMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1E6FB8', roughness: 0.35 }));
        const waterTank = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.15, 12), tankMat);
        waterTank.position.set(w * 0.24, roofTopY + 0.58, d * 0.18);
        g.add(waterTank);
      }
    }

    // 7. Optional shaded veranda / awning
    if (hasVeranda) {
      const awningMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.65 }));
      const awning = new THREE.Mesh(new THREE.BoxGeometry(frontW * 0.85, 0.14, 1.8), awningMat);
      awning.position.set(0, 2.85, frontZ + 0.95);
      awning.rotation.x = 0.18;
      awning.castShadow = true;
      facadeGroup.add(awning);

      for (const px of [-frontW * 0.38, frontW * 0.38]) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.75, 8), trimMat);
        col.position.set(px, 1.4, frontZ + 1.65);
        facadeGroup.add(col);
      }
    }

    // 8. Optional Angolan street art mural on side wall
    if (hasMural) {
      const muralMat = trackMat(
        new THREE.MeshStandardMaterial({ map: textures.mural, color: '#ffffff', roughness: 0.7 })
      );
      const muralPanel = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.68, Math.min(h * 0.75, 4.4)), muralMat);
      muralPanel.position.set(w * 0.5 + 0.03, 0.4 + Math.min(h * 0.45, 2.6), 0);
      muralPanel.rotation.y = Math.PI / 2;
      g.add(muralPanel);
    }

    // 9. Storefront Signage
    if (signTitle) {
      const sTex = createSignTexture(signTitle, signColor, '#F4C430');
      disposableTextures.push(sTex);
      const sMat = trackMat(new THREE.MeshStandardMaterial({ map: sTex, color: '#ffffff', roughness: 0.38 }));
      const signBoard = new THREE.Mesh(new THREE.BoxGeometry(Math.min(frontW * 0.75, 5.6), 1.15, 0.14), sMat);
      signBoard.position.set(0, 3.35, frontZ + 0.16);
      facadeGroup.add(signBoard);
    }

    root.add(g);
    addBoxCollider(id, x, z, w + 0.4, d + 0.4);
  }

  function addPalmInstances(positions: Array<{ x: number; z: number; y?: number }>) {
    if (positions.length === 0) return;
    const trunkGeo = new THREE.CylinderGeometry(0.13, 0.28, 6.2, 7);
    trunkGeo.translate(0, 3.1, 0);
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6E503B', roughness: 0.9 }));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
    trunks.castShadow = true;

    // 6 arched tropical fronds per palm tree
    const frondCount = positions.length * 6;
    const frondGeo = new THREE.BoxGeometry(0.46, 0.08, 2.75);
    frondGeo.translate(0, 0, 1.35);
    const frondMat = trackMat(new THREE.MeshStandardMaterial({ color: '#398A54', roughness: 0.72 }));
    const fronds = new THREE.InstancedMesh(frondGeo, frondMat, frondCount);
    fronds.castShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let fIdx = 0;
    positions.forEach((p, idx) => {
      const sc = 0.86 + (idx % 5) * 0.07;
      const baseY = p.y ?? 0;
      dummy.position.set(p.x, baseY, p.z);
      dummy.rotation.set(((idx % 3) - 1) * 0.04, idx * 1.1, ((idx % 2) - 0.5) * 0.05);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      for (let f = 0; f < 6; f++) {
        const yaw = (f / 6) * Math.PI * 2 + idx * 0.45;
        dummy.position.set(p.x, baseY + 6.0 * sc, p.z);
        dummy.rotation.set(0.38 + (f % 2) * 0.14, yaw, 0);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        fronds.setMatrixAt(fIdx, dummy.matrix);
        color.setHex((idx + f) % 2 === 0 ? 0x3b9158 : 0x4aa85d);
        fronds.setColorAt(fIdx, color);
        fIdx++;
      }
    });
    trunks.computeBoundingSphere();
    fronds.computeBoundingSphere();
    root.add(trunks, fronds);
  }

  function addBroadLeafTrees(positions: Array<{ x: number; z: number; y?: number }>) {
    if (positions.length === 0) return;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.4, 7);
    trunkGeo.translate(0, 1.7, 0);
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#5E422E', roughness: 0.92 }));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
    trunks.castShadow = true;

    const canopyGeo = new THREE.DodecahedronGeometry(2.0, 1);
    const canopyMat = trackMat(new THREE.MeshStandardMaterial({ color: '#478C4A', roughness: 0.78 }));
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, positions.length);
    canopies.castShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    positions.forEach((p, idx) => {
      const sc = 0.88 + (idx % 4) * 0.1;
      const baseY = p.y ?? 0;
      dummy.position.set(p.x, baseY, p.z);
      dummy.rotation.set(0, idx * 1.3, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, baseY + 3.8 * sc, p.z);
      dummy.scale.set(sc * 1.3, sc * 0.82, sc * 1.2);
      dummy.updateMatrix();
      canopies.setMatrixAt(idx, dummy.matrix);

      color.setHex(idx % 3 === 0 ? 0x4d924d : idx % 3 === 1 ? 0x3d7b41 : 0x5f9e49);
      canopies.setColorAt(idx, color);
    });
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    root.add(trunks, canopies);
  }

  // Player's upgradeable house group
  const playerHouseGroup = new THREE.Group();
  root.add(playerHouseGroup);

  function updatePlayerHouseVisual(level: number) {
    if (region === 'ilha' || region === 'young_fine') {
      playerHouseGroup.visible = false;
      return;
    }
    playerHouseGroup.visible = true;
    while (playerHouseGroup.children.length > 0) {
      playerHouseGroup.remove(playerHouseGroup.children[0]);
    }
    const wallMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: level === 1 ? '#E3C7A3' : level === 2 ? '#ECE7DA' : '#F4EFE4',
        bumpMap: textures.plasterBump,
        bumpScale: 0.02,
        roughness: 0.76,
      })
    );
    const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F4EDE0', roughness: 0.55 }));
    const roofMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: level < 3 ? textures.roofTile : null,
        color: level === 3 ? '#252B36' : '#ffffff',
        roughness: 0.65,
        metalness: level === 3 ? 0.35 : 0.05,
      })
    );
    const accentMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.4 }));

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(10.2, 0.32, 8.6),
      trackMat(new THREE.MeshStandardMaterial({ color: '#696C73', roughness: 0.9 }))
    );
    base.position.y = 0.16;
    playerHouseGroup.add(base);

    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(8.4, 3.2, 6.6), wallMat);
    floor1.position.y = 1.92;
    floor1.castShadow = true;
    floor1.receiveShadow = true;
    playerHouseGroup.add(floor1);

    // Framed doorway + windows + veranda overhang
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.35, 0.18), trimMat);
    doorFrame.position.set(0, 1.48, 3.32);
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 2.18, 0.22),
      trackMat(new THREE.MeshStandardMaterial({ color: '#452A1B', roughness: 0.55 }))
    );
    door.position.set(0, 1.42, 3.34);
    playerHouseGroup.add(doorFrame, door);

    for (const wx of [-2.6, 2.6]) {
      const wFrame = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.25, 0.16), trimMat);
      wFrame.position.set(wx, 1.95, 3.32);
      const wGlass = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 0.18), atmosphere.windowGlowMat);
      wGlass.position.set(wx, 1.95, 3.34);
      playerHouseGroup.add(wFrame, wGlass);
    }

    const porchAwning = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 1.6), accentMat);
    porchAwning.position.set(0, 2.88, 3.95);
    porchAwning.rotation.x = 0.16;
    playerHouseGroup.add(porchAwning);

    if (level >= 2) {
      const floor2 = new THREE.Mesh(new THREE.BoxGeometry(8.0, 3.0, 6.2), wallMat);
      floor2.position.y = 5.02;
      floor2.castShadow = true;
      const balcony = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.24, 1.7), accentMat);
      balcony.position.set(0, 3.56, 3.6);
      playerHouseGroup.add(floor2, balcony);
      for (const wx of [-2.4, 0, 2.4]) {
        const wGlass = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.15, 0.18), atmosphere.windowGlowMat);
        wGlass.position.set(wx, 5.1, 3.12);
        playerHouseGroup.add(wGlass);
      }
    }

    const roofY = level >= 2 ? 6.65 : 3.65;
    if (level < 3) {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(6.3, 1.7, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.1, 1, 0.9);
      roof.position.y = roofY + 0.72;
      roof.castShadow = true;
      playerHouseGroup.add(roof);
    } else {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.36, 7.4), roofMat);
      roof.position.y = roofY;
      roof.castShadow = true;
      const solarMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1A3459', roughness: 0.18, metalness: 0.72 }));
      const solar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 2.6), solarMat);
      solar.position.set(0, roofY + 0.3, 0);
      solar.rotation.x = 0.2;
      playerHouseGroup.add(roof, solar);
    }
  }

  let groundHeightAt = (_x: number, _z: number) => 0;

  if (region === 'viana') {
    // Ground base extending to horizon
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 360),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.redEarth, color: '#ffffff', roughness: 0.94 }))
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.userData.walkableGround = true;
    walkableMeshes.push(ground);
    root.add(ground);

    // Coastal bay ocean strip to the East/North-East in the distance
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 380),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: '#196B8C',
          roughness: 0.18,
          metalness: 0.15,
          clearcoat: 0.9,
        })
      )
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(200, -0.45, 0);
    root.add(ocean);

    // Main Avenue (East-West along Z=0) + Cross Avenue (North-South along X=0)
    const roadMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.asphalt, color: '#ffffff', roughness: 0.78 }));
    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(170, 12.5), roadMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.rotation.z = Math.PI / 2;
    roadEW.position.y = 0.025;
    roadEW.receiveShadow = true;
    roadEW.userData.walkableGround = true;

    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(12.5, 170), roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.y = 0.03;
    roadNS.receiveShadow = true;
    roadNS.userData.walkableGround = true;
    walkableMeshes.push(roadEW, roadNS);
    root.add(roadEW, roadNS);

    // Sidewalks / urban plazas in the 4 quadrants
    const sideMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.sidewalk, color: '#ffffff', roughness: 0.85 }));
    for (const [qx, qz] of [
      [-26, -26],
      [26, -26],
      [-26, 26],
      [26, 26],
    ]) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(36, 0.14, 36), sideMat);
      pad.position.set(qx, 0.04, qz);
      pad.receiveShadow = true;
      pad.userData.walkableGround = true;
      walkableMeshes.push(pad);
      root.add(pad);
    }

    // Pedestrian Zebra Crosswalks across the central Luanda · Viana intersection
    const zebraMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.72 }));
    for (let s = -4.5; s <= 4.5; s += 1.5) {
      const zNorth = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 2.5), zebraMat);
      zNorth.position.set(s, 0.04, -7.2);
      const zSouth = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.02, 2.5), zebraMat);
      zSouth.position.set(s, 0.04, 7.2);
      const zWest = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.02, 0.75), zebraMat);
      zWest.position.set(-7.2, 0.04, s);
      const zEast = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.02, 0.75), zebraMat);
      zEast.position.set(7.2, 0.04, s);
      root.add(zNorth, zSouth, zWest, zEast);
    }

    // Eastern Viana Rural Periphery Transition (red dirt spur, rural house & imbondeiro trees)
    const dirtSpur = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 9),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.redEarth, color: '#B45B3E', roughness: 0.96 }))
    );
    dirtSpur.rotation.x = -Math.PI / 2;
    dirtSpur.position.set(66, 0.022, -38);
    dirtSpur.receiveShadow = true;
    dirtSpur.userData.walkableGround = true;
    walkableMeshes.push(dirtSpur);
    root.add(dirtSpur);

    const ruralHouse = new THREE.Group();
    ruralHouse.position.set(64, 0, -45);
    const ruralWall = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 2.8, 5.2),
      trackMat(new THREE.MeshStandardMaterial({ color: '#C87852', roughness: 0.9 }))
    );
    ruralWall.position.y = 1.4;
    ruralWall.castShadow = true;
    const ruralRoof = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.14, 5.8),
      trackMat(new THREE.MeshStandardMaterial({ color: '#788491', roughness: 0.55, metalness: 0.45 }))
    );
    ruralRoof.position.y = 2.9;
    ruralRoof.rotation.x = 0.08;
    ruralRoof.castShadow = true;
    ruralHouse.add(ruralWall, ruralRoof);
    root.add(ruralHouse);
    addBoxCollider('bldg_viana_rural', 64, -45, 6.6, 5.6);

    const baobabBarkMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6E523E', roughness: 0.94 }));
    const baobabLeafMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4B8842', roughness: 0.84 }));
    for (const [bx, bz] of [
      [52, -42],
      [74, -44],
      [-52, 42],
    ]) {
      const baobab = new THREE.Group();
      baobab.position.set(bx, 0, bz);
      const bTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.45, 4.4, 9), baobabBarkMat);
      bTrunk.position.y = 2.2;
      bTrunk.castShadow = true;
      baobab.add(bTrunk);
      for (const [cx, cy, cz, r] of [
        [0, 5.0, 0, 2.4],
        [-1.6, 4.5, 0.8, 1.5],
        [1.7, 4.6, -0.7, 1.6],
      ]) {
        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), baobabLeafMat);
        crown.scale.set(1.2, 0.65, 1.2);
        crown.position.set(cx, cy, cz);
        crown.castShadow = true;
        baobab.add(crown);
      }
      root.add(baobab);
    }

    // Urban intersections: Traffic lights, pedestrian benches, plaza monument & street kiosks
    addTrafficLight(-6.8, -6.8, 0);
    addTrafficLight(6.8, -6.8, -Math.PI / 2);
    addTrafficLight(-6.8, 6.8, Math.PI / 2);
    addTrafficLight(6.8, 6.8, Math.PI);

    addPlazaMonument(-11, 30);
    addPlazaBenchAndPlanter(-11, 24.5, 0);
    addPlazaBenchAndPlanter(10.5, -24.5, Math.PI);
    addPlazaBenchAndPlanter(-27, -9.5, 0);
    addStreetKiosk('kiosk_viana_1', 33, -13, 'Quiosque Múcua', '#F4C430');
    addStreetKiosk('kiosk_viana_2', -9.5, 11.5, 'Banca Jornais', '#39A879');

    // Hero Interactive Buildings in Viana
    addCompositeBuilding({
      id: 'bldg_mercado',
      x: -20,
      z: -18,
      w: 13,
      h: 4.8,
      d: 10,
      wallColor: '#E59F52',
      roofType: 'terracotta',
      signTitle: 'Mercado de Viana',
      signColor: '#17191F',
      facing: 'south',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_mercado',
      region: 'viana',
      type: 'market',
      title: 'Mercado Municipal de Viana',
      subtitle: 'Comprar mantimentos ou trabalhar na banca',
      x: -20,
      z: -10.5,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_mercado',
      region: 'viana',
      type: 'enter_building',
      title: 'Entrar no Mercado',
      subtitle: 'Explorar bancas e interiores',
      x: -16.8,
      z: -10.5,
      radius: 2.8,
      interiorId: 'market',
    });

    addCompositeBuilding({
      id: 'bldg_oficina',
      x: 20,
      z: -18,
      w: 12,
      h: 5.0,
      d: 10,
      wallColor: '#315C82',
      roofType: 'tin',
      signTitle: 'Oficina Ngola',
      signColor: '#252B36',
      facing: 'south',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_oficina',
      region: 'viana',
      type: 'workshop',
      title: 'Oficina Mecânica Ngola',
      subtitle: 'Realizar turno de trabalho em Kz',
      x: 20,
      z: -10.5,
      radius: 3.4,
    });

    addCompositeBuilding({
      id: 'bldg_restaurante',
      x: -20,
      z: 20,
      w: 11,
      h: 6.4,
      d: 10,
      wallColor: '#D66957',
      roofType: 'terracotta',
      signTitle: 'Sabores de Angola',
      signColor: '#17191F',
      facing: 'north',
      hasMural: true,
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_restaurante',
      region: 'viana',
      type: 'restaurant',
      title: 'Restaurante Sabores de Angola',
      subtitle: 'Comer Muamba, Mufete e recuperar energia',
      x: -20,
      z: 12.2,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_restaurante',
      region: 'viana',
      type: 'enter_building',
      title: 'Entrar no Restaurante',
      subtitle: 'Sala de refeições e cozinha',
      x: -16.8,
      z: 12.2,
      radius: 2.8,
      interiorId: 'restaurant',
    });

    addCompositeBuilding({
      id: 'bldg_escola',
      x: 20,
      z: 20,
      w: 13,
      h: 7.2,
      d: 10,
      wallColor: '#E4DEC9',
      roofType: 'flat',
      signTitle: 'Centro de Formação',
      signColor: '#252B36',
      facing: 'north',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_escola',
      region: 'viana',
      type: 'school',
      title: 'Centro de Formação de Viana',
      subtitle: 'Estudar mecânica, comércio ou cultura',
      x: 20,
      z: 12.2,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_escola',
      region: 'viana',
      type: 'enter_building',
      title: 'Entrar na Escola',
      subtitle: 'Sala de aulas e quadro técnico',
      x: 16.8,
      z: 12.2,
      radius: 2.8,
      interiorId: 'school',
    });

    // Hospital Municipal de Viana (West Plaza) + Ambulance
    addCompositeBuilding({
      id: 'bldg_viana_hospital',
      x: -36,
      z: 18,
      w: 12,
      h: 6.2,
      d: 10,
      wallColor: '#F2F5F8',
      trimColor: '#E05A47',
      roofType: 'flat',
      signTitle: 'Hospital de Viana',
      signColor: '#E05A47',
      facing: 'north',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_viana_hospital',
      region: 'viana',
      type: 'hospital',
      title: 'Hospital Municipal de Viana',
      subtitle: 'Consultas médicas e recuperação de saúde',
      x: -36,
      z: 10.6,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_viana_hospital',
      region: 'viana',
      type: 'enter_building',
      title: 'Entrar no Hospital',
      subtitle: 'Enfermaria, recepção e macas',
      x: -32.8,
      z: 10.6,
      radius: 2.8,
      interiorId: 'hospital',
    });

    // Esquadra da Polícia de Viana (East Avenue)
    addCompositeBuilding({
      id: 'bldg_viana_esquadra',
      x: 38,
      z: 18,
      w: 11,
      h: 5.4,
      d: 10,
      wallColor: '#DCE4EE',
      trimColor: '#1F6399',
      roofType: 'flat',
      signTitle: 'Esquadra Viana',
      signColor: '#1F6399',
      facing: 'north',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_viana_police',
      region: 'viana',
      type: 'police',
      title: 'Esquadra da Polícia · Viana',
      subtitle: 'Segurança e denúncias',
      x: 38,
      z: 10.6,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_viana_police',
      region: 'viana',
      type: 'enter_building',
      title: 'Entrar na Esquadra',
      subtitle: 'Balcão de ocorrências interior',
      x: 34.8,
      z: 10.6,
      radius: 2.8,
      interiorId: 'police',
    });

    // Player's Evolvable House Plot
    playerHouseGroup.position.set(0, 0, -28);
    updatePlayerHouseVisual(1);
    addBoxCollider('bldg_player_house', 0, -28, 9.2, 7.6);
    addInteractableMarker({
      id: 'int_house',
      region: 'viana',
      type: 'housing',
      title: 'A Tua Casa · Bairro de Viana',
      subtitle: 'Descansar ou ampliar a tua habitação',
      x: 0,
      z: -21.5,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_house_viana',
      region: 'viana',
      type: 'enter_building',
      title: 'Entrar em Casa',
      subtitle: 'Cama, fogão e casa de banho',
      x: 3.2,
      z: -21.5,
      radius: 2.8,
      interiorId: 'house',
    });

    // Interprovincial Bus Stop
    const busStop = new THREE.Group();
    busStop.position.set(14, 0, 8.5);
    const bsMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.45 }));
    const bsRoof = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.16, 2.0), bsMat);
    bsRoof.position.y = 2.6;
    const bsBack = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 2.4, 0.14),
      trackMat(new THREE.MeshStandardMaterial({ color: '#252B36', roughness: 0.6 }))
    );
    bsBack.position.set(0, 1.3, 0.85);
    busStop.add(bsRoof, bsBack);
    root.add(busStop);
    addInteractableMarker({
      id: 'int_bus_viana',
      region: 'viana',
      type: 'bus_stop',
      title: 'Paragem Interprovincial',
      subtitle: 'Viajar para o Planalto do Huambo',
      x: 14,
      z: 10.6,
      radius: 3.0,
    });

    // Surrounding Viana Residential & Luanda Horizon Skyline Towers (matching reference!)
    const skylineSpecs = [
      { x: -38, z: -36, w: 12, h: 12, d: 10, c: '#C7B69B', r: 'flat' as const },
      { x: 38, z: -36, w: 14, h: 16, d: 12, c: '#6E8EA8', r: 'flat' as const },
      { x: -40, z: 36, w: 12, h: 9, d: 11, c: '#D8B47E', r: 'terracotta' as const },
      { x: 40, z: 36, w: 15, h: 24, d: 13, c: '#2D6084', r: 'flat' as const }, // Torre Angola glass tower silhouette
      { x: 58, z: -20, w: 16, h: 28, d: 14, c: '#325C7D', r: 'flat' as const },
      { x: 60, z: 18, w: 14, h: 20, d: 12, c: '#D8CDB8', r: 'flat' as const },
      { x: -56, z: -12, w: 12, h: 7, d: 14, c: '#BA7E5C', r: 'terracotta' as const },
    ];
    skylineSpecs.forEach((b, i) =>
      addCompositeBuilding({
        id: `sky_${i}`,
        x: b.x,
        z: b.z,
        w: b.w,
        h: b.h,
        d: b.d,
        wallColor: b.c,
        roofType: b.r,
        facing: b.z < 0 ? 'south' : 'north',
      })
    );

    // Streetlamps along Avenida de Viana
    for (let sx = -42; sx <= 42; sx += 16) {
      if (Math.abs(sx) < 6) continue;
      addStreetLamp(sx, -7.2, 1);
      addStreetLamp(sx, 7.2, -1);
    }

    // Tropical Palms along Avenue & Plazas
    const palmCoords = [
      { x: -9, z: -8 },
      { x: -28, z: -8 },
      { x: 9, z: -8 },
      { x: 28, z: -8 },
      { x: -9, z: 8 },
      { x: -28, z: 8 },
      { x: 9, z: 8 },
      { x: 28, z: 8 },
      { x: -8, z: -22 },
      { x: 8, z: -22 },
      { x: -34, z: 2 },
      { x: 34, z: -2 },
    ];
    addPalmInstances(palmCoords);

    // Vehicles: Drivable Candongueiro parked by plaza + moving traffic along Avenue
    const parkedCandongueiro = createVehicleMesh('candongueiro', '#1F6399', textures.contactShadow);
    parkedCandongueiro.group.position.set(9.5, 0, 3.8);
    parkedCandongueiro.group.rotation.y = -Math.PI / 2;
    root.add(parkedCandongueiro.group);
    vehicles.push({
      id: 'veh_player_candongueiro',
      label: 'Candongueiro Azul & Branco',
      kind: 'candongueiro',
      group: parkedCandongueiro.group,
      wheels: parkedCandongueiro.wheels,
      headlights: parkedCandongueiro.headlightsMat,
      x: 9.5,
      z: 3.8,
      rotY: -Math.PI / 2,
      speed: 0,
      isPlayerControlled: false,
    });

    const yellowBus = createVehicleMesh('bus', '#F4C430', textures.contactShadow);
    yellowBus.group.position.set(-45, 0, -3.2);
    yellowBus.group.rotation.y = Math.PI / 2;
    root.add(yellowBus.group);
    vehicles.push({
      id: 'veh_traffic_bus',
      label: 'Autocarro Urbano Amarelo',
      kind: 'bus',
      group: yellowBus.group,
      wheels: yellowBus.wheels,
      headlights: yellowBus.headlightsMat,
      x: -45,
      z: -3.2,
      rotY: Math.PI / 2,
      speed: 6.2,
      laneAxis: 'x',
      laneDir: 1,
      laneMin: -72,
      laneMax: 72,
      isPlayerControlled: false,
    });

    const taxiSedan = createVehicleMesh('sedan', '#F4C430', textures.contactShadow);
    taxiSedan.group.position.set(42, 0, 3.2);
    taxiSedan.group.rotation.y = -Math.PI / 2;
    root.add(taxiSedan.group);
    vehicles.push({
      id: 'veh_traffic_taxi',
      label: 'Táxi Urbano de Luanda',
      kind: 'sedan',
      group: taxiSedan.group,
      wheels: taxiSedan.wheels,
      headlights: taxiSedan.headlightsMat,
      x: 42,
      z: 3.2,
      rotY: -Math.PI / 2,
      speed: 7.5,
      laneAxis: 'x',
      laneDir: -1,
      laneMin: -72,
      laneMax: 72,
      isPlayerControlled: false,
    });
  } else if (region === 'cazenga') {
    // REGION 2: LUANDA · CAZENGA (BAIRRO SUBURBANO, BECOS, SEGURANÇA & EXPLORAÇÃO NOCTURNA)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 340),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.redEarth, color: '#ffffff', roughness: 0.94 }))
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.userData.walkableGround = true;
    walkableMeshes.push(ground);
    root.add(ground);

    // Suburban Main Street (asphalt) + narrow cobblestone commercial lanes
    const roadMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.asphalt, color: '#ffffff', roughness: 0.82 }));
    const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(160, 10.5), roadMat);
    roadEW.rotation.x = -Math.PI / 2;
    roadEW.rotation.z = Math.PI / 2;
    roadEW.position.y = 0.025;
    roadEW.receiveShadow = true;
    roadEW.userData.walkableGround = true;

    const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 102), roadMat);
    roadNS.rotation.x = -Math.PI / 2;
    roadNS.position.set(0, 0.03, 27);
    roadNS.receiveShadow = true;
    roadNS.userData.walkableGround = true;
    walkableMeshes.push(roadEW, roadNS);
    root.add(roadEW, roadNS);

    const cobbleMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.cobble, color: '#ffffff', roughness: 0.88 }));
    // Narrow suburban alleys (North-East Construction Alley + South-West Dark Alley)
    const alleyNE = new THREE.Mesh(new THREE.PlaneGeometry(34, 6), cobbleMat);
    alleyNE.rotation.x = -Math.PI / 2;
    alleyNE.position.set(22, 0.028, -24);
    const alleySW = new THREE.Mesh(new THREE.PlaneGeometry(34, 6), cobbleMat);
    alleySW.rotation.x = -Math.PI / 2;
    alleySW.position.set(-22, 0.028, 24);
    root.add(alleyNE, alleySW);

    // Safe Lit Civic Plaza around Police Station
    const plazaPad = new THREE.Mesh(new THREE.BoxGeometry(28, 0.14, 24), cobbleMat);
    plazaPad.position.set(-18, 0.04, -18);
    plazaPad.receiveShadow = true;
    plazaPad.userData.walkableGround = true;
    walkableMeshes.push(plazaPad);
    root.add(plazaPad);

    addTrafficLight(-5.8, -5.8, 0);
    addTrafficLight(5.8, 5.8, Math.PI);
    addStreetKiosk('kiosk_caz_1', -10, 8, 'Banca Ginguba', '#F4C430');
    addPlazaBenchAndPlanter(-10, -10, 0);

    // 1. Esquadra Comunitária (Police Station - Safe Zone)
    addCompositeBuilding({
      id: 'bldg_cazenga_esquadra',
      x: -18,
      z: -20,
      w: 13,
      h: 5.2,
      d: 10,
      wallColor: '#DCE4EE',
      trimColor: '#1F6399',
      roofType: 'flat',
      signTitle: 'Esquadra Cazenga',
      signColor: '#1F6399',
      facing: 'south',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_cazenga_police',
      region: 'cazenga',
      type: 'police',
      title: 'Esquadra Comunitária do Cazenga',
      subtitle: 'Denunciar roubos, recuperar bens e pedir patrulha',
      x: -18,
      z: -12.5,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_cazenga_police',
      region: 'cazenga',
      type: 'enter_building',
      title: 'Entrar na Esquadra',
      subtitle: 'Balcão interior da polícia',
      x: -14.8,
      z: -12.5,
      radius: 2.8,
      interiorId: 'police',
    });

    // 2. Mercado Informal dos Bairros
    addCompositeBuilding({
      id: 'bldg_cazenga_mercado',
      x: 18,
      z: 18,
      w: 14,
      h: 4.4,
      d: 10,
      wallColor: '#D98E4B',
      roofType: 'tin',
      signTitle: 'Mercado Cazenga',
      signColor: '#17191F',
      facing: 'north',
      hasMural: true,
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_cazenga_market',
      region: 'cazenga',
      type: 'market',
      title: 'Mercado Informal & Comércio',
      subtitle: 'Comprar comidas ou vender objectos achados',
      x: 18,
      z: 10.5,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_cazenga_market',
      region: 'cazenga',
      type: 'enter_building',
      title: 'Entrar no Mercado',
      subtitle: 'Pavilhão de bancas',
      x: 14.8,
      z: 10.5,
      radius: 2.8,
      interiorId: 'market',
    });

    // 3. Zona de Obras & Emprego Suburbano
    addCompositeBuilding({
      id: 'bldg_cazenga_obras',
      x: 20,
      z: -14,
      w: 11,
      h: 4.2,
      d: 9,
      wallColor: '#B87255',
      roofType: 'tin',
      signTitle: 'Obras & Electricidade',
      signColor: '#252B36',
      facing: 'south',
    });
    addInteractableMarker({
      id: 'int_cazenga_work',
      region: 'cazenga',
      type: 'workshop',
      title: 'Empreendedorismo & Obras do Bairro',
      subtitle: 'Trabalhar no comércio local ou electrificação',
      x: 16,
      z: -7.5,
      radius: 3.4,
    });

    // 4. Campo de Futebol Comunitário (Z = 22, X = 18? Let's place at X = 0, Z = -36)
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 13),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.grass, color: '#ffffff', roughness: 0.9 }))
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.set(0, 0.04, -34);
    root.add(pitch);
    const lineMat = trackMat(new THREE.MeshStandardMaterial({ color: '#E8E5DC', roughness: 0.5 }));
    const goal1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 4.4), lineMat);
    goal1.position.set(-9.6, 1.1, -34);
    const goal2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.2, 4.4), lineMat);
    goal2.position.set(9.6, 1.1, -34);
    root.add(goal1, goal2);

    // 5. Progressive / Unfinished Suburban Houses with blue rooftop water tanks forming dark alleyways (matching Cazenga reference!)
    const tankMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1F6CA8', roughness: 0.42 }));
    const alleyHouses = [
      { x: 24, z: -32, w: 9, h: 3.6, d: 7, c: '#A66D54', r: 'flat' as const },
      { x: 35, z: -22, w: 8, h: 4.0, d: 10, c: '#8F8B82', r: 'flat' as const },
      { x: -24, z: 32, w: 10, h: 3.8, d: 7, c: '#C49A74', r: 'flat' as const },
      { x: -35, z: 22, w: 8, h: 4.2, d: 10, c: '#9C6850', r: 'terracotta' as const },
      { x: -34, z: -12, w: 11, h: 5.5, d: 9, c: '#E8E5DC', r: 'terracotta' as const }, // Igreja Comunitária
    ];
    alleyHouses.forEach((h, i) => {
      addCompositeBuilding({
        id: `caz_house_${i}`,
        x: h.x,
        z: h.z,
        w: h.w,
        h: h.h,
        d: h.d,
        wallColor: h.c,
        roofType: h.r,
        facing: h.z < 0 ? 'south' : 'north',
        signTitle: i === 4 ? 'Centro Comunitário' : undefined,
      });
      if (h.r === 'flat') {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.05, 10), tankMat);
        tank.position.set(h.x + 1.4, h.h + 0.9, h.z - 0.8);
        root.add(tank);
      }
    });

    // 6. Bar do Bigode — Suburban Night Bar & Terrace (matching Cazenga Bar do Bigode screenshot!)
    const barGroup = new THREE.Group();
    barGroup.position.set(22, 0, 14);
    const barWallMat = trackMat(new THREE.MeshStandardMaterial({ color: '#D6A62A', roughness: 0.78 }));
    const barBrickMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9D4B34', roughness: 0.86 }));
    const barBack = new THREE.Mesh(new THREE.BoxGeometry(10.5, 3.8, 6.2), barWallMat);
    barBack.position.set(0, 1.9, 1.5);
    barBack.castShadow = true;
    const barRoof = new THREE.Mesh(
      new THREE.BoxGeometry(11.2, 0.16, 10.6),
      trackMat(new THREE.MeshStandardMaterial({ color: '#7D8590', roughness: 0.48, metalness: 0.55 }))
    );
    barRoof.position.set(0, 3.85, -0.3);
    barRoof.rotation.x = -0.06;
    const barCounter = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.05, 1.0), barBrickMat);
    barCounter.position.set(0, 0.52, -0.6);
    const barSignTex = createBarSignTexture('Bar do Bigode');
    disposableTextures.push(barSignTex);
    const barSign = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 1.35, 0.16),
      trackMat(new THREE.MeshStandardMaterial({ map: barSignTex, emissive: '#5A2A12', emissiveIntensity: 0.45 }))
    );
    barSign.position.set(0, 3.2, -1.7);
    barGroup.add(barBack, barRoof, barCounter, barSign);

    // Outdoor plastic terrace tables & blue stools
    const tableMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.5 }));
    const chairMat = trackMat(new THREE.MeshStandardMaterial({ color: '#26679A', roughness: 0.55 }));
    for (const [tx, tz] of [
      [-2.8, -3.2],
      [2.6, -3.2],
    ]) {
      const tblTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 1.1), tableMat);
      tblTop.position.set(tx, 0.76, tz);
      const tblLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.74, 8), chairMat);
      tblLeg.position.set(tx, 0.37, tz);
      const stool1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.42), chairMat);
      stool1.position.set(tx - 0.8, 0.23, tz);
      const stool2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.42), chairMat);
      stool2.position.set(tx + 0.8, 0.23, tz);
      barGroup.add(tblTop, tblLeg, stool1, stool2);
    }
    const barBulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), atmosphere.lampEmissiveMat);
    barBulb.position.set(0, 3.45, -2.5);
    barGroup.add(barBulb);
    root.add(barGroup);
    addBoxCollider('bldg_bar_bigode', 22, 15.5, 10.6, 6.4);
    addInteractableMarker({
      id: 'int_bar_bigode',
      region: 'cazenga',
      type: 'restaurant',
      title: 'Bar do Bigode · Esplanada',
      subtitle: 'Comer na brasa, hidratar e conviver à noite',
      x: 22,
      z: 9.2,
      radius: 3.0,
    });
    addInteractableMarker({
      id: 'int_enter_bar_bigode',
      region: 'cazenga',
      type: 'enter_building',
      title: 'Entrar no Bar do Bigode',
      subtitle: 'Mesas e balcão interior',
      x: 25.2,
      z: 9.2,
      radius: 2.6,
      interiorId: 'restaurant',
    });

    // Subtle Dark Risk Zone Ground Rings so players visually read danger alleys
    const riskRingMat = trackMat(
      new THREE.MeshBasicMaterial({ color: '#E05A47', transparent: true, opacity: 0.22, depthWrite: false })
    );
    for (const [rx, rz] of [
      [24, -24],
      [-24, 24],
    ]) {
      const rRing = new THREE.Mesh(new THREE.RingGeometry(11.5, 12.3, 36), riskRingMat);
      rRing.rotation.x = -Math.PI / 2;
      rRing.position.set(rx, 0.05, rz);
      root.add(rRing);
    }

    // Irregular street lighting: working lamps along main street & Esquadra, broken dark lamps in alleys!
    for (const sx of [-24, -10, 10, 24]) {
      addStreetLamp(sx, -6.2, 1, true);
      addStreetLamp(sx, 6.2, -1, sx <= 10); // Eastern end flickers/broken
    }
    addStreetLamp(24, -20, 1, false);
    addStreetLamp(-24, 20, -1, false);

    // Player Plot in Cazenga
    playerHouseGroup.position.set(-16, 0, 14);
    updatePlayerHouseVisual(1);
    addBoxCollider('bldg_cazenga_house', -16, 14, 9.2, 7.6);
    addInteractableMarker({
      id: 'int_cazenga_house',
      region: 'cazenga',
      type: 'housing',
      title: 'Casa Suburbana · Cazenga',
      subtitle: 'Descansar ou melhorar propriedade',
      x: -16,
      z: 7.5,
      radius: 3.0,
    });
    addInteractableMarker({
      id: 'int_enter_cazenga_house',
      region: 'cazenga',
      type: 'enter_building',
      title: 'Entrar em Casa',
      subtitle: 'Interior residencial do Cazenga',
      x: -12.8,
      z: 7.5,
      radius: 2.6,
      interiorId: 'house',
    });

    addInteractableMarker({
      id: 'int_bus_cazenga',
      region: 'cazenga',
      type: 'bus_stop',
      title: 'Paragem do Cazenga',
      subtitle: 'Viajar para Viana, Ilha ou Huambo',
      x: 0,
      z: 9.5,
      radius: 3.2,
    });

    addBroadLeafTrees([
      { x: -10, z: -26 },
      { x: 10, z: -26 },
      { x: -34, z: 4 },
      { x: 34, z: 4 },
      { x: 28, z: 26 },
    ]);

    const cazengaVan = createVehicleMesh('candongueiro', '#F4C430', textures.contactShadow);
    cazengaVan.group.position.set(8, 0, 3.2);
    cazengaVan.group.rotation.y = -Math.PI / 2;
    root.add(cazengaVan.group);
    vehicles.push({
      id: 'veh_cazenga_van',
      label: 'Candongueiro do Cazenga',
      kind: 'candongueiro',
      group: cazengaVan.group,
      wheels: cazengaVan.wheels,
      headlights: cazengaVan.headlightsMat,
      x: 8,
      z: 3.2,
      rotY: -Math.PI / 2,
      speed: 0,
      isPlayerControlled: false,
    });
  } else if (region === 'ilha') {
    // REGION 3: LUANDA · ILHA DE LUANDA & PRAÇA DA FESTA (FESTIVAIS, ELEIÇÕES, LEILÕES & PRAIA)
    const cobbleGround = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 340),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.cobble, color: '#ffffff', roughness: 0.85 }))
    );
    cobbleGround.rotation.x = -Math.PI / 2;
    cobbleGround.receiveShadow = true;
    cobbleGround.userData.walkableGround = true;
    walkableMeshes.push(cobbleGround);
    root.add(cobbleGround);

    // Golden Sand Beach strip on East side (X = 18..58) + Atlantic Ocean beyond X = 52
    const beach = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 320),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.sand, color: '#ffffff', roughness: 0.92 }))
    );
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(36, 0.025, 0);
    beach.receiveShadow = true;
    beach.userData.walkableGround = true;
    walkableMeshes.push(beach);
    root.add(beach);

    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 340),
      trackMat(
        new THREE.MeshPhysicalMaterial({
          color: '#19799E',
          roughness: 0.14,
          metalness: 0.15,
          clearcoat: 0.95,
        })
      )
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(145, -0.18, 0);
    root.add(ocean);

    // Coastal Marginal Avenue (North-South along X = 0)
    const roadMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.asphalt, color: '#ffffff', roughness: 0.78 }));
    const marginalRoad = new THREE.Mesh(new THREE.PlaneGeometry(11, 180), roadMat);
    marginalRoad.rotation.x = -Math.PI / 2;
    marginalRoad.position.y = 0.03;
    marginalRoad.receiveShadow = true;
    marginalRoad.userData.walkableGround = true;
    walkableMeshes.push(marginalRoad);
    root.add(marginalRoad);

    addPlazaMonument(0, -18);
    addPlazaBenchAndPlanter(-9, 2, Math.PI / 2);
    addPlazaBenchAndPlanter(9, 4, -Math.PI / 2);
    addStreetKiosk('kiosk_ilha_1', 12, 2, 'Gelados da Ilha', '#4AAEE8');

    // 1. Palco Principal — Festa da Cidade de Luanda
    const stageGroup = new THREE.Group();
    stageGroup.position.set(-18, 0, -14);
    const stageDeck = new THREE.Mesh(
      new THREE.BoxGeometry(14, 1.2, 10),
      trackMat(new THREE.MeshStandardMaterial({ color: '#1F242E', roughness: 0.55 }))
    );
    stageDeck.position.y = 0.6;
    const stageBack = new THREE.Mesh(
      new THREE.BoxGeometry(13.2, 6.2, 0.5),
      trackMat(new THREE.MeshStandardMaterial({ color: '#17191F', roughness: 0.4 }))
    );
    stageBack.position.set(0, 4.2, -4.4);
    const bannerTex = createSignTexture('FESTA DA CIDADE', '#252B36', '#F4C430');
    disposableTextures.push(bannerTex);
    const stageScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(10.5, 3.6),
      trackMat(
        new THREE.MeshStandardMaterial({
          map: bannerTex,
          emissive: '#F4C430',
          emissiveIntensity: 0.35,
          roughness: 0.25,
        })
      )
    );
    stageScreen.position.set(0, 4.5, -4.1);
    stageGroup.add(stageDeck, stageBack, stageScreen);

    for (const [lx, col] of [
      [-5, '#F4C430'],
      [0, '#39A879'],
      [5, '#E05A47'],
    ] as const) {
      const lightMat = trackMat(
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.8, roughness: 0.2 })
      );
      festivalLights.push(lightMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), lightMat);
      bulb.position.set(lx, 7.1, -3.5);
      stageGroup.add(bulb);
    }
    root.add(stageGroup);
    addBoxCollider('bldg_stage_ilha', -18, -14, 14.2, 10.2);
    addInteractableMarker({
      id: 'int_ilha_festival',
      region: 'ilha',
      type: 'festival',
      title: 'Palco da Festa da Cidade',
      subtitle: 'Participar em espectáculos, música e desafios',
      x: -18,
      z: -6,
      radius: 3.8,
    });

    // 2. Centro Cívico — Eleições Municipais ("VOTA ANGOLA")
    addCompositeBuilding({
      id: 'bldg_ilha_eleicoes',
      x: -18,
      z: 18,
      w: 13,
      h: 6.0,
      d: 10,
      wallColor: '#E8E5DC',
      trimColor: '#F4C430',
      roofType: 'flat',
      signTitle: 'VOTA · Eleições',
      signColor: '#17191F',
      facing: 'north',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_ilha_elections',
      region: 'ilha',
      type: 'election',
      title: 'Centro Cívico · Eleições Municipais',
      subtitle: 'Candidatar-te, apresentar propostas e votar',
      x: -18,
      z: 10.2,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_ilha_civic',
      region: 'ilha',
      type: 'enter_building',
      title: 'Entrar no Centro Cívico',
      subtitle: 'Auditório e tribuna eleitoral',
      x: -14.8,
      z: 10.2,
      radius: 2.8,
      interiorId: 'civic',
    });

    // 3. Pavilhão de Leilões Públicos
    addCompositeBuilding({
      id: 'bldg_ilha_leilao',
      x: 15,
      z: -16,
      w: 12,
      h: 5.5,
      d: 9,
      wallColor: '#252B36',
      trimColor: '#F4C430',
      roofType: 'flat',
      signTitle: 'Leilão Público',
      signColor: '#F4C430',
      facing: 'south',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_ilha_auction',
      region: 'ilha',
      type: 'auction',
      title: 'Pavilhão de Leilões Públicos',
      subtitle: 'Licitar veículos, imóveis e coleccionáveis',
      x: 15,
      z: -9,
      radius: 3.5,
    });

    // 4. Praia da Ilha de Luanda — Umbrellas & Lounge
    for (const [ux, uz, col] of [
      [26, 8, '#F4C430'],
      [32, 16, '#39A879'],
      [28, 24, '#C95A42'],
    ] as const) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8),
        trackMat(new THREE.MeshStandardMaterial({ color: '#7A5236', roughness: 0.8 }))
      );
      pole.position.set(ux, 1.2, uz);
      const canopy = new THREE.Mesh(
        new THREE.ConeGeometry(1.7, 0.65, 8),
        trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }))
      );
      canopy.position.set(ux, 2.4, uz);
      root.add(pole, canopy);
    }
    addInteractableMarker({
      id: 'int_ilha_beach',
      region: 'ilha',
      type: 'beach',
      title: 'Praia da Ilha de Luanda',
      subtitle: 'Relaxar à beira-mar ou trabalhar em eventos',
      x: 24,
      z: 10,
      radius: 3.6,
    });

    addInteractableMarker({
      id: 'int_bus_ilha',
      region: 'ilha',
      type: 'bus_stop',
      title: 'Paragem da Marginal & Ilha',
      subtitle: 'Viajar para Viana, Cazenga ou Huambo',
      x: 0,
      z: 16,
      radius: 3.2,
    });

    addPalmInstances([
      { x: 18, z: -2 },
      { x: 18, z: 12 },
      { x: 18, z: 26 },
      { x: -10, z: 4 },
      { x: -28, z: 2 },
      { x: 24, z: -28 },
    ]);

    for (const sz of [-24, -8, 8, 24]) {
      addStreetLamp(-6.8, sz, 1, true);
      addStreetLamp(6.8, sz, -1, true);
    }

    const coastalSedan = createVehicleMesh('sedan', '#F4C430', textures.contactShadow);
    coastalSedan.group.position.set(3.2, 0, -2);
    coastalSedan.group.rotation.y = 0;
    root.add(coastalSedan.group);
    vehicles.push({
      id: 'veh_ilha_sedan',
      label: 'Viatura da Marginal',
      kind: 'sedan',
      group: coastalSedan.group,
      wheels: coastalSedan.wheels,
      headlights: coastalSedan.headlightsMat,
      x: 3.2,
      z: -2,
      rotY: 0,
      speed: 0,
      isPlayerControlled: false,
    });
  } else if (region === 'young_fine') {
    // REGION 4: LUANDA · YOUNG FINE STREET (CULTURA HIP HOP, GRAFITE, ARCO & PALCO PERMANENTE)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(340, 340),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.cobble, color: '#8A857E', roughness: 0.88 }))
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.userData.walkableGround = true;
    walkableMeshes.push(ground);
    root.add(ground);

    // Main Hip-Hop Boulevard & Sidewalks
    const roadMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.asphalt, color: '#ffffff', roughness: 0.78 }));
    const avenue = new THREE.Mesh(new THREE.PlaneGeometry(14, 140), roadMat);
    avenue.rotation.x = -Math.PI / 2;
    avenue.position.y = 0.03;
    avenue.receiveShadow = true;
    avenue.userData.walkableGround = true;
    walkableMeshes.push(avenue);
    root.add(avenue);

    const sideMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.sidewalk, color: '#ffffff', roughness: 0.85 }));
    for (const sx of [-13.5, 13.5]) {
      const walkway = new THREE.Mesh(new THREE.BoxGeometry(13, 0.14, 110), sideMat);
      walkway.position.set(sx, 0.04, 0);
      walkway.receiveShadow = true;
      walkway.userData.walkableGround = true;
      walkableMeshes.push(walkway);
      root.add(walkway);
    }

    addStreetKiosk('kiosk_yf_1', -10.5, 17.5, 'Streetwear YF', '#F4C430');
    addStreetKiosk('kiosk_yf_2', 10.5, 17.5, 'Sumos & Snacks', '#C548E8');
    addTrafficLight(-7.4, 24, 0);
    addTrafficLight(7.4, 24, Math.PI);

    // Pedestrian Crosswalk Stripes along the street (matching Young Fine Street reference!)
    const stripeMat = trackMat(new THREE.MeshStandardMaterial({ color: '#E8E5DC', roughness: 0.65 }));
    for (const cz of [-2, 11, 19]) {
      for (let i = -5; i <= 5; i++) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 2.2), stripeMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(i * 1.15, 0.045, cz);
        root.add(stripe);
      }
    }

    // 1. Iconic YOUNG FINE STREET Entrance Archway & Golden Crown Emblem (at Z = 16)
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, 16);
    const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1A1D24', roughness: 0.42, metalness: 0.72 }));
    const goldMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.3, metalness: 0.45 }));

    for (const px of [-7.8, 7.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 5.7, 12), steelMat);
      post.position.set(px, 2.85, 0);
      post.castShadow = true;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.9), steelMat);
      base.position.set(px, 0.17, 0);
      archGroup.add(post, base);
      addBoxCollider(`yf_arch_post_${px}`, px, 16, 0.9, 0.9);
    }

    const archTex = createYoungFineArchTexture();
    disposableTextures.push(archTex);
    const archBannerMat = trackMat(
      new THREE.MeshStandardMaterial({ map: archTex, emissive: '#35260A', emissiveIntensity: 0.28, roughness: 0.36 })
    );
    const archBanner = new THREE.Mesh(new THREE.BoxGeometry(16.2, 2.25, 0.36), archBannerMat);
    archBanner.position.set(0, 4.65, 0);
    archBanner.rotation.x = 0.04;
    archBanner.castShadow = true;
    archGroup.add(archBanner);

    // 3D Crown Crest perched above the arch
    const crownBase = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.3, 0.22), goldMat);
    crownBase.position.set(0, 5.9, 0);
    archGroup.add(crownBase);
    for (const [cx, ch] of [
      [-0.8, 0.72],
      [0, 1.0],
      [0.8, 0.72],
    ]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.28, ch, 4), goldMat);
      spike.position.set(cx, 6.1 + ch * 0.4, 0);
      archGroup.add(spike);
    }
    root.add(archGroup);

    // 2. Urban Buildings Flanking Young Fine Street
    addCompositeBuilding({
      id: 'bldg_yf_studio',
      x: -17,
      z: -4,
      w: 11,
      h: 7.4,
      d: 14,
      wallColor: '#D6A667',
      trimColor: '#17191F',
      roofType: 'flat',
      signTitle: 'Young Fine Studio',
      signColor: '#17191F',
      facing: 'east',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_yf_work',
      region: 'young_fine',
      type: 'workshop',
      title: 'Galeria & Estúdio Young Fine',
      subtitle: 'Trabalhar em técnica de palco ou streetwear',
      x: -10.5,
      z: -4,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_yf_studio',
      region: 'young_fine',
      type: 'enter_building',
      title: 'Entrar no Estúdio Young Fine',
      subtitle: 'Mesa de som e cabine de gravação',
      x: -10.5,
      z: -0.4,
      radius: 2.8,
      interiorId: 'studio',
    });

    addCompositeBuilding({
      id: 'bldg_yf_lounge',
      x: 17,
      z: 10.8,
      w: 11,
      h: 6.8,
      d: 11.2,
      wallColor: '#C96E52',
      trimColor: '#E8E5DC',
      roofType: 'flat',
      signTitle: 'Sabores da Banda',
      signColor: '#17191F',
      facing: 'west',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_yf_market',
      region: 'young_fine',
      type: 'market',
      title: 'Banca & Sabores da Rua',
      subtitle: 'Comprar comidas, bebidas e recuperar energia',
      x: 10.5,
      z: 9.2,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_yf_lounge',
      region: 'young_fine',
      type: 'enter_building',
      title: 'Entrar no Restaurante',
      subtitle: 'Sala interior Sabores da Banda',
      x: 10.5,
      z: 12.6,
      radius: 2.8,
      interiorId: 'restaurant',
    });

    // Surrounding multi-story apartments & background Luanda towers
    const yfSurroundings = [
      { x: -18, z: 12, w: 10, h: 6.5, d: 12, c: '#BFA782', f: 'east' as const },
      { x: 18, z: -13, w: 10, h: 8.5, d: 12, c: '#708CA6', f: 'west' as const },
      { x: -24, z: -26, w: 12, h: 14, d: 12, c: '#335B7A', f: 'south' as const },
      { x: 24, z: -26, w: 12, h: 18, d: 12, c: '#C6B79E', f: 'south' as const },
      { x: 20, z: 24.5, w: 10, h: 6.2, d: 10, c: '#8F8B82', f: 'west' as const },
    ];
    yfSurroundings.forEach((b, i) =>
      addCompositeBuilding({
        id: `yf_bldg_${i}`,
        x: b.x,
        z: b.z,
        w: b.w,
        h: b.h,
        d: b.d,
        wallColor: b.c,
        roofType: 'flat',
        facing: b.f,
      })
    );

    // 3. Large Street-Art Graffiti Murals along the street walls
    const portraitsTex = createYoungFineGraffitiTexture('portraits');
    const tagTex = createYoungFineGraffitiTexture('tag');
    disposableTextures.push(portraitsTex, tagTex);

    const muralWall1 = new THREE.Mesh(
      new THREE.PlaneGeometry(8.6, 5.2),
      trackMat(new THREE.MeshStandardMaterial({ map: portraitsTex, roughness: 0.65 }))
    );
    muralWall1.position.set(-12.9, 3.0, 11.5);
    muralWall1.rotation.y = Math.PI / 2;
    root.add(muralWall1);

    const muralWall2 = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 4.4),
      trackMat(new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.62 }))
    );
    muralWall2.position.set(12.9, 2.8, -12.5);
    muralWall2.rotation.y = -Math.PI / 2;
    root.add(muralWall2);

    // 4. Permanent Concert Stage — PALCO YOUNG FINE (at X=0, Z=-22)
    const stageGroup = new THREE.Group();
    stageGroup.position.set(YOUNG_FINE_STAGE_POS.x, 0, YOUNG_FINE_STAGE_POS.z);

    const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(16.5, 1.25, 9.5), steelMat);
    stageDeck.position.y = 0.62;
    stageDeck.castShadow = true;
    stageDeck.receiveShadow = true;
    stageGroup.add(stageDeck);

    // Stage front steps
    for (let st = 0; st < 3; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.32, 0.48), steelMat);
      step.position.set(0, 0.16 + st * 0.34, 4.95 + (2 - st) * 0.45);
      stageGroup.add(step);
    }

    // Truss towers & overhead rig
    const trussMat = trackMat(new THREE.MeshStandardMaterial({ color: '#4B525E', roughness: 0.35, metalness: 0.78 }));
    for (const [tx, tz] of [
      [-7.8, 4.2],
      [7.8, 4.2],
      [-7.8, -4.2],
      [7.8, -4.2],
    ]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.55, 7.6, 0.55), trussMat);
      tower.position.set(tx, 5.05, tz);
      tower.castShadow = true;
      stageGroup.add(tower);
    }
    const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.55, 0.55), trussMat);
    frontBeam.position.set(0, 8.6, 4.2);
    const backBeam = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.55, 0.55), trussMat);
    backBeam.position.set(0, 8.6, -4.2);
    const roofCanopy = new THREE.Mesh(new THREE.BoxGeometry(16.4, 0.18, 9.2), steelMat);
    roofCanopy.position.set(0, 8.95, 0);
    stageGroup.add(frontBeam, backBeam, roofCanopy);

    // Twin Hanging Line-Array Speaker Stacks
    const speakerMat = trackMat(new THREE.MeshStandardMaterial({ color: '#14161B', roughness: 0.5, metalness: 0.35 }));
    for (const sx of [-8.8, 8.8]) {
      const stack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 3.8, 1.05), speakerMat);
      stack.position.set(sx, 5.6, 4.1);
      stack.castShadow = true;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 1.08), goldMat);
      trim.position.set(sx, 7.45, 4.1);
      stageGroup.add(stack, trim);
    }

    // Dynamic LED Backdrop Screen Canvas (preloads Young Fine group video still)
    const ledCanvas = document.createElement('canvas');
    ledCanvas.width = 1024;
    ledCanvas.height = 512;
    const ledCtx = ledCanvas.getContext('2d')!;
    let currentLedTitle = 'Young Fine — Videoclipe Oficial (Palco Principal)';
    let currentLedArtist = 'YOUNG FINE';
    let currentLedPlaying = false;

    const stageStillImg = new Image();
    stageStillImg.onload = () => {
      drawYoungFineLedCanvas(
        ledCtx,
        1024,
        512,
        currentLedTitle,
        currentLedArtist,
        currentLedPlaying,
        stageStillImg
      );
      ledTex.needsUpdate = true;
    };
    stageStillImg.src = '/assets/aistudio/images__17__eb5e7c0f.jfif';

    drawYoungFineLedCanvas(ledCtx, 1024, 512, currentLedTitle, currentLedArtist, false, stageStillImg);
    const ledTex = new THREE.CanvasTexture(ledCanvas);
    ledTex.colorSpace = THREE.SRGBColorSpace;
    disposableTextures.push(ledTex);

    const ledMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: ledTex,
        emissiveMap: ledTex,
        emissive: '#FFFFFF',
        emissiveIntensity: 0.76,
        roughness: 0.25,
      })
    );
    const ledScreen = new THREE.Mesh(new THREE.PlaneGeometry(13.2, 5.4), ledMat);
    ledScreen.position.set(0, 5.2, -3.7);
    stageGroup.add(ledScreen);

    updateStageLed = (trackTitle: string, artist: string, isPlaying: boolean) => {
      currentLedTitle = trackTitle;
      currentLedArtist = artist;
      currentLedPlaying = isPlaying;
      drawYoungFineLedCanvas(ledCtx, 1024, 512, trackTitle, artist, isPlaying, stageStillImg);
      ledTex.needsUpdate = true;
      ledMat.emissiveIntensity = isPlaying ? 1.05 : 0.72;
    };

    // On-Stage DJ Console & Performers
    const djBooth = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 1.2), steelMat);
    djBooth.position.set(2.4, 1.8, 0.4);
    const djDeck = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.08, 1.25), goldMat);
    djDeck.position.set(2.4, 2.38, 0.4);
    const micStand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.6, 8), trussMat);
    micStand.position.set(-2.2, 2.05, 2.4);
    stageGroup.add(djBooth, djDeck, micStand);

    // Stage overhead spotlights + subtle volumetric cones
    const spotPalette = ['#A84DF4', '#F4C430', '#E84AD2', '#F4C430', '#A84DF4', '#E84AD2', '#F4C430'];
    spotPalette.forEach((col, idx) => {
      const lx = -6 + idx * 2;
      const bulbMat = trackMat(
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.7, roughness: 0.2 })
      );
      festivalLights.push(bulbMat);
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.45, 8), steelMat);
      housing.position.set(lx, 8.15, 4.0);
      housing.rotation.x = 0.45;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), bulbMat);
      bulb.position.set(lx, 7.95, 4.18);
      stageGroup.add(housing, bulb);

      const beamMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const beam = new THREE.Mesh(new THREE.ConeGeometry(1.75, 7.2, 12, 1, true), beamMat);
      beam.position.set(lx, 4.5, 5.4);
      beam.rotation.x = -0.32;
      stageSpotBeams.push(beam);
      stageGroup.add(beam);
    });

    // Front Metal Crowd Barricade
    const railMat = trackMat(new THREE.MeshStandardMaterial({ color: '#9BA2AD', roughness: 0.35, metalness: 0.78 }));
    for (let bx = -7.2; bx <= 7.2; bx += 2.4) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.14), railMat);
      bar.position.set(bx, 0.5, 6.4);
      stageGroup.add(bar);
    }

    root.add(stageGroup);
    addBoxCollider('bldg_yf_stage', YOUNG_FINE_STAGE_POS.x, YOUNG_FINE_STAGE_POS.z, 17.2, 10.6);

    const stageInteractable: InteractablePoint = {
      id: 'int_yf_stage',
      region: 'young_fine',
      type: 'stage',
      title: 'PALCO YOUNG FINE · VÍDEO & SOM',
      subtitle: 'Assistir ao videoclipe oficial e ouvir concerto',
      x: 0,
      z: -13.5,
      radius: 5.5,
    };
    ledScreen.userData.interactable = stageInteractable;
    stageDeck.userData.interactable = stageInteractable;
    clickableMeshes.push(ledScreen, stageDeck);
    addInteractableMarker(stageInteractable);

    // 5. Sittable Urban Benches, Trash Bins & Pole Banners
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#8A5634', roughness: 0.72 }));
    const benchConfigs: Array<{ id: string; title: string; bx: number; bz: number; rot: number; seatX: number; seatZ: number; markerX: number; markerZ: number }> = [
      { id: 'int_yf_bench_w', title: 'Banco Oeste · Young Fine St.', bx: -9.2, bz: 4, rot: Math.PI / 2, seatX: -9.05, seatZ: 4, markerX: -8.1, markerZ: 4 },
      { id: 'int_yf_bench_e', title: 'Banco Leste · Young Fine St.', bx: 9.2, bz: -3, rot: -Math.PI / 2, seatX: 9.05, seatZ: -3, markerX: 8.1, markerZ: -3 },
    ];
    for (const bc of benchConfigs) {
      const bench = new THREE.Group();
      bench.position.set(bc.bx, 0.11, bc.bz);
      bench.rotation.y = bc.rot;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.75), woodMat);
      seat.position.y = 0.45;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 0.1), woodMat);
      back.position.set(0, 0.8, -0.32);
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.7), steelMat);
      legL.position.set(-0.9, 0.22, 0);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.7), steelMat);
      legR.position.set(0.9, 0.22, 0);
      bench.add(seat, back, legL, legR);
      const pt: InteractablePoint = {
        id: bc.id,
        region: 'young_fine',
        type: 'bench',
        title: bc.title,
        subtitle: 'Sentar para descansar (+14 Energia)',
        x: bc.markerX,
        z: bc.markerZ,
        radius: 2.5,
        seatX: bc.seatX,
        seatZ: bc.seatZ,
        seatRotY: bc.rot,
      };
      bench.traverse((c) => {
        c.userData.interactable = pt;
      });
      clickableMeshes.push(bench);
      root.add(bench);
      addInteractableMarker(pt);
    }

    // Trash Bins
    for (const [tx, tz] of [
      [-7.8, 12.5],
      [7.8, 12.5],
      [-7.8, -11],
      [7.8, -11],
    ]) {
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.92, 12), steelMat);
      bin.position.set(tx, 0.55, tz);
      bin.castShadow = true;
      root.add(bin);
    }

    // Streetlamps + Vertical YOUNG FINE Pole Banners
    const poleBannerTex = createYoungFinePoleBannerTexture();
    disposableTextures.push(poleBannerTex);
    const poleBannerMat = trackMat(
      new THREE.MeshStandardMaterial({ map: poleBannerTex, roughness: 0.42, side: THREE.DoubleSide })
    );
    for (const sz of [-14, -4, 6, 22]) {
      addStreetLamp(-7.4, sz, 1, true);
      addStreetLamp(7.4, sz, -1, true);
      if (sz === -14 || sz === 6) {
        const bL = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.5), poleBannerMat);
        bL.position.set(-7.4, 3.2, sz + 0.18);
        const bR = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 2.5), poleBannerMat);
        bR.position.set(7.4, 3.2, sz + 0.18);
        root.add(bL, bR);
      }
    }

    addInteractableMarker({
      id: 'int_bus_yf',
      region: 'young_fine',
      type: 'bus_stop',
      title: 'Paragem Young Fine Street',
      subtitle: 'Viajar para Viana, Cazenga, Ilha ou Huambo',
      x: 0,
      z: 26,
      radius: 3.2,
    });

    addPalmInstances([
      { x: -10, z: 20 },
      { x: 10, z: 20 },
      { x: -10, z: -16 },
      { x: 10, z: -16 },
      { x: 10, z: 10 },
      { x: 32, z: 14 },
      { x: 50, z: 14 },
    ]);

    const streetSedan = createVehicleMesh('sedan', '#252B36', textures.contactShadow);
    streetSedan.group.position.set(4.2, 0, 20);
    streetSedan.group.rotation.y = Math.PI;
    root.add(streetSedan.group);
    vehicles.push({
      id: 'veh_yf_sedan',
      label: 'Viatura Young Fine',
      kind: 'sedan',
      group: streetSedan.group,
      wheels: streetSedan.wheels,
      headlights: streetSedan.headlightsMat,
      x: 4.2,
      z: 20,
      rotY: Math.PI,
      speed: 0,
      isPlayerControlled: false,
    });

    // ============================================================
    // 6. SUBURBAN SECTOR ADJACENT EAST OF YOUNG FINE: CAOP A, CAOP B & CAOP C (X = +24 .. +94)
    // ============================================================
    const caopGround = new THREE.Mesh(
      new THREE.PlaneGeometry(88, 90),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.redEarth, color: '#ffffff', roughness: 0.94 }))
    );
    caopGround.rotation.x = -Math.PI / 2;
    caopGround.position.set(66, 0.015, 0);
    caopGround.receiveShadow = true;
    caopGround.userData.walkableGround = true;
    walkableMeshes.push(caopGround);
    root.add(caopGround);

    // Connecting Road East ("Rua da CAOP A · B · C") from Young Fine Boulevard (X=+7..+94, Z=0)
    const caopRoad = new THREE.Mesh(
      new THREE.PlaneGeometry(88, 7.2),
      trackMat(new THREE.MeshStandardMaterial({ map: textures.cobble, color: '#6E665E', roughness: 0.88 }))
    );
    caopRoad.rotation.x = -Math.PI / 2;
    caopRoad.position.set(50, 0.04, 0);
    caopRoad.receiveShadow = true;
    caopRoad.userData.walkableGround = true;
    walkableMeshes.push(caopRoad);
    root.add(caopRoad);

    // North-South side alleys inside CAOP B & CAOP C
    for (const ax of [37, 56, 76, 84]) {
      const alley = new THREE.Mesh(
        new THREE.PlaneGeometry(4.4, 46),
        trackMat(new THREE.MeshStandardMaterial({ color: '#5A4A3E', roughness: 0.94 }))
      );
      alley.rotation.x = -Math.PI / 2;
      alley.position.set(ax, 0.03, 0);
      alley.userData.walkableGround = true;
      walkableMeshes.push(alley);
      root.add(alley);
    }

    // Overhead / roadside zone signboards for CAOP A, CAOP B, CAOP C
    const caopSigns: Array<{ x: number; z: number; title: string; col: string }> = [
      { x: 27, z: -4.2, title: 'CAOP A · COMÉRCIO', col: '#F4C430' },
      { x: 47, z: -4.2, title: 'CAOP B · PRAÇA & NAMORO', col: '#39A879' },
      { x: 67, z: -4.2, title: 'CAOP C · BECOS (PERIGO)', col: '#E05A47' },
    ];
    for (const cs of caopSigns) {
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.6, 8), steelMat);
      pL.position.set(cs.x, 1.8, cs.z);
      const sTex = createSignTexture(cs.title, '#17191F', cs.col);
      disposableTextures.push(sTex);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(4.8, 0.95, 0.14),
        trackMat(new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.35 }))
      );
      board.position.set(cs.x, 3.4, cs.z);
      board.rotation.y = Math.PI / 2;
      root.add(pL, board);
    }

    // --- CAOP A (X = 28..45): Transition Shops, Fiscalizacao Post & Trade Booth ---
    addCompositeBuilding({
      id: 'bldg_caop_a_loja',
      x: 36,
      z: -13,
      w: 10,
      h: 4.5,
      d: 8,
      wallColor: '#E0B973',
      roofType: 'tin',
      signTitle: 'CAOP A · Comércio',
      signColor: '#17191F',
      facing: 'south',
      hasVeranda: true,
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

    // --- CAOP B (X = 48..66): Tin-roof suburban homes & Esplanada dos Namorados ---
    addCompositeBuilding({
      id: 'bldg_caop_b_casa1',
      x: 52,
      z: -14,
      w: 8.5,
      h: 3.8,
      d: 7.5,
      wallColor: '#D6946B',
      roofType: 'tin',
      facing: 'south',
      hasVeranda: true,
    });
    addCompositeBuilding({
      id: 'bldg_caop_b_casa2',
      x: 62,
      z: -14,
      w: 8,
      h: 3.6,
      d: 7,
      wallColor: '#9BAEC2',
      roofType: 'tin',
      facing: 'south',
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

    // Esplanada dos Namorados (CAOP B Plaza with romantic lighting & 2 sittable benches)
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
    root.add(esplanadaArch);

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

    // --- CAOP C (X = 68..90): Dense dark narrow alleys, zinc shacks, parallel market & night dangers ---
    const caopCStructures = [
      { id: 'bldg_caop_c_1', x: 73, z: -13.5, w: 7.5, h: 3.4, d: 7, c: '#7A7670', f: 'south' as const },
      { id: 'bldg_caop_c_2', x: 84, z: -16.5, w: 7.5, h: 3.6, d: 6.5, c: '#656970', f: 'west' as const },
      { id: 'bldg_caop_c_3', x: 73, z: 14, w: 7.5, h: 3.5, d: 6.5, c: '#8F6A52', f: 'north' as const },
      { id: 'bldg_caop_c_4', x: 85, z: 14.5, w: 8, h: 3.8, d: 7, c: '#5B626C', f: 'north' as const },
    ];
    for (const s of caopCStructures) {
      addCompositeBuilding({
        id: s.id,
        x: s.x,
        z: s.z,
        w: s.w,
        h: s.h,
        d: s.d,
        wallColor: s.c,
        roofType: 'tin',
        facing: s.f,
      });
    }

    // Alley cover walls in CAOP C & CAOP B where corner robbers lean
    const alleyWallMat = trackMat(new THREE.MeshStandardMaterial({ color: '#585552', roughness: 0.9 }));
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

    // CAOP streetlamps (CAOP A well lit, CAOP B half lit, CAOP C mostly unlit for night danger)
    addStreetLamp(32, -4.5, 1, true);
    addStreetLamp(42, 4.5, -1, true);
    addStreetLamp(54, -4.5, 1, true);
    addStreetLamp(60, 14.5, -1, true);
    addStreetLamp(72, -4.5, 1, false);
    addStreetLamp(80, 4.5, -1, false);
    addStreetLamp(86, -4.5, 1, false);
  } else {
    // REGION 5: HUAMBO — PLANALTO CENTRAL RURAL
    groundHeightAt = (x: number, z: number) => {
      const dist = Math.hypot(x, z);
      if (dist < 34) return 0;
      return Math.sin(x * 0.05) * Math.cos(z * 0.05) * Math.min(4.2, (dist - 34) * 0.08);
    };

    const terrainGeo = new THREE.PlaneGeometry(340, 340, 44, 44);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      posAttr.setY(i, groundHeightAt(vx, vz));
    }
    terrainGeo.computeVertexNormals();
    const terrain = new THREE.Mesh(
      terrainGeo,
      trackMat(new THREE.MeshStandardMaterial({ map: textures.grass, color: '#ffffff', roughness: 0.92 }))
    );
    terrain.receiveShadow = true;
    terrain.userData.walkableGround = true;
    walkableMeshes.push(terrain);
    root.add(terrain);

    // Red-Earth Main Rural Road (Estrada do Planalto)
    const dirtMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.redEarth, color: '#ffffff', roughness: 0.94 }));
    const dirtEW = new THREE.Mesh(new THREE.PlaneGeometry(160, 10), dirtMat);
    dirtEW.rotation.x = -Math.PI / 2;
    dirtEW.position.y = 0.03;
    dirtEW.receiveShadow = true;
    dirtEW.userData.walkableGround = true;
    const dirtNS = new THREE.Mesh(new THREE.PlaneGeometry(10, 140), dirtMat);
    dirtNS.rotation.x = -Math.PI / 2;
    dirtNS.position.y = 0.035;
    dirtNS.receiveShadow = true;
    dirtNS.userData.walkableGround = true;
    walkableMeshes.push(dirtEW, dirtNS);
    root.add(dirtEW, dirtNS);

    addPlazaBenchAndPlanter(-7, -7, 0);
    addStreetKiosk('kiosk_huambo_1', 10, -24, 'Feira do Mel', '#39A879');

    // Flowing Highland River at Z = -44 + Wooden Bridge
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 14),
      trackMat(new THREE.MeshPhysicalMaterial({ color: '#267A96', roughness: 0.16, clearcoat: 0.9 }))
    );
    river.rotation.x = -Math.PI / 2;
    river.position.set(0, 0.04, -44);
    root.add(river);

    const bridgeDeck = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.35, 16),
      trackMat(new THREE.MeshStandardMaterial({ color: '#7A5236', roughness: 0.85 }))
    );
    bridgeDeck.position.set(0, 0.32, -44);
    root.add(bridgeDeck);

    // Distant Planalto Hills framing Huambo horizon
    const hillMat = trackMat(new THREE.MeshStandardMaterial({ color: '#457644', roughness: 0.94 }));
    for (const [hx, hz, hr, hh] of [
      [-65, -88, 34, 16],
      [12, -96, 42, 20],
      [74, -80, 36, 15],
      [-78, 42, 30, 12],
      [80, 48, 32, 13],
    ]) {
      const hill = new THREE.Mesh(new THREE.ConeGeometry(hr, hh, 7), hillMat);
      hill.position.set(hx, hh * 0.45, hz);
      root.add(hill);
    }

    // Hero Rural Buildings
    addCompositeBuilding({
      id: 'bldg_cooperativa',
      x: -18,
      z: -16,
      w: 13,
      h: 4.5,
      d: 10,
      wallColor: '#C67B53',
      roofType: 'tin',
      signTitle: 'Cooperativa Planalto',
      signColor: '#252B36',
      facing: 'south',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_cooperativa',
      region: 'huambo',
      type: 'farm',
      title: 'Cooperativa Agrícola do Huambo',
      subtitle: 'Trabalhar na colheita & escoamento em Kz',
      x: -18,
      z: -9,
      radius: 3.4,
    });

    addCompositeBuilding({
      id: 'bldg_feira_huambo',
      x: 18,
      z: -16,
      w: 11,
      h: 4.2,
      d: 9,
      wallColor: '#DFC79F',
      roofType: 'terracotta',
      signTitle: 'Feira da Colheita',
      signColor: '#17191F',
      facing: 'south',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_feira_huambo',
      region: 'huambo',
      type: 'market',
      title: 'Feira Rural do Planalto',
      subtitle: 'Comprar alimentos frescos locais',
      x: 18,
      z: -9,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_feira_huambo',
      region: 'huambo',
      type: 'enter_building',
      title: 'Entrar no Mercado Rural',
      subtitle: 'Bancas do planalto',
      x: 14.8,
      z: -9,
      radius: 2.8,
      interiorId: 'market',
    });

    // Adobe & Brick Rural Homestead
    playerHouseGroup.position.set(-18, 0, 18);
    updatePlayerHouseVisual(1);
    addBoxCollider('bldg_huambo_house', -18, 18, 9.2, 7.6);
    addInteractableMarker({
      id: 'int_huambo_house',
      region: 'huambo',
      type: 'housing',
      title: 'Casa de Quintal · Huambo',
      subtitle: 'Descansar ou melhorar propriedade',
      x: -18,
      z: 11.5,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_huambo_house',
      region: 'huambo',
      type: 'enter_building',
      title: 'Entrar em Casa',
      subtitle: 'Interior da moradia rural',
      x: -14.8,
      z: 11.5,
      radius: 2.8,
      interiorId: 'house',
    });

    addCompositeBuilding({
      id: 'bldg_escola_huambo',
      x: 18,
      z: 18,
      w: 12,
      h: 4.6,
      d: 9,
      wallColor: '#E8E5DC',
      roofType: 'terracotta',
      signTitle: 'Escola Comunitária',
      signColor: '#252B36',
      facing: 'north',
      hasVeranda: true,
    });
    addInteractableMarker({
      id: 'int_escola_huambo',
      region: 'huambo',
      type: 'school',
      title: 'Escola do Planalto',
      subtitle: 'Estudar agronomia e cultura',
      x: 18,
      z: 11.2,
      radius: 3.2,
    });
    addInteractableMarker({
      id: 'int_enter_escola_huambo',
      region: 'huambo',
      type: 'enter_building',
      title: 'Entrar na Escola',
      subtitle: 'Sala de aulas do Planalto',
      x: 14.8,
      z: 11.2,
      radius: 2.8,
      interiorId: 'school',
    });

    addInteractableMarker({
      id: 'int_bus_huambo',
      region: 'huambo',
      type: 'bus_stop',
      title: 'Paragem Interprovincial',
      subtitle: 'Viajar de volta para Luanda · Viana',
      x: 0,
      z: -24,
      radius: 3.2,
    });

    // Agricultural Crop Rows (InstancedMesh)
    const cropGeo = new THREE.CylinderGeometry(0.14, 0.2, 1.35, 6);
    cropGeo.translate(0, 0.675, 0);
    const cropMat = trackMat(new THREE.MeshStandardMaterial({ color: '#549B3E', roughness: 0.8 }));
    const crops = new THREE.InstancedMesh(cropGeo, cropMat, 64);
    const dummy = new THREE.Object3D();
    let ci = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        dummy.position.set(-34 + r * 2.1, 0, -2 + c * 2.2);
        dummy.scale.set(1, 0.8 + ((r + c) % 3) * 0.16, 1);
        dummy.updateMatrix();
        crops.setMatrixAt(ci++, dummy.matrix);
      }
    }
    crops.computeBoundingSphere();
    root.add(crops);

    addBroadLeafTrees([
      { x: -10, z: -26 },
      { x: 10, z: -26 },
      { x: -32, z: -24 },
      { x: 32, z: -24 },
      { x: -34, z: 24 },
      { x: 34, z: 24 },
      { x: 28, z: 4 },
      { x: -8, z: 28 },
      { x: 10, z: 28 },
    ]);

    for (const sx of [-24, -8, 8, 24]) {
      addStreetLamp(sx, -6.2, 1);
    }

    // Rural Candongueiro ready to drive
    const ruralVan = createVehicleMesh('candongueiro', '#39A879', textures.contactShadow);
    ruralVan.group.position.set(10, 0, 2.5);
    ruralVan.group.rotation.y = -Math.PI / 2;
    root.add(ruralVan.group);
    vehicles.push({
      id: 'veh_huambo_van',
      label: 'Carrinha Rural do Planalto',
      kind: 'candongueiro',
      group: ruralVan.group,
      wheels: ruralVan.wheels,
      headlights: ruralVan.headlightsMat,
      x: 10,
      z: 2.5,
      rotY: -Math.PI / 2,
      speed: 0,
      isPlayerControlled: false,
    });
  }

  addRegionCollectibles();

  return {
    region,
    root,
    colliders,
    interactables,
    vehicles,
    npcDefs: NPCS.filter((n) => n.region === region),
    interactMarkers,
    collectibleMeshes,
    festivalLights,
    stageSpotBeams,
    walkableMeshes,
    clickableMeshes,
    updateStageLed,
    updatePlayerHouseVisual,
    groundHeightAt,
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      disposableTextures.forEach((t) => t.dispose());
      disposableMaterials.forEach((m) => m.dispose());
    },
  };
}
