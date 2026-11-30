import * as THREE from 'three';
import { INTERIOR_META } from '../game/constants';
import { YOUNG_FINE_GROUP_PHOTOS } from '../game/musicCatalog';
import type {
  AABBCollider,
  InteractablePoint,
  InteriorId,
  NPCDefinition,
  RegionId,
} from '../game/types';
import type { AtmosphereRig } from './atmosphere';
import type { ProceduralTexturePack } from './textures';
import { createSignTexture } from './textures';
import type { BuiltRegionWorld } from './worldBuilder';

export function buildInteriorWorld(
  interiorId: InteriorId,
  returnRegion: RegionId,
  housingLevel: number,
  textures: ProceduralTexturePack,
  atmosphere: AtmosphereRig
): BuiltRegionWorld {
  const root = new THREE.Group();
  const colliders: AABBCollider[] = [];
  const interactables: InteractablePoint[] = [];
  const interactMarkers: THREE.Mesh[] = [];
  const walkableMeshes: THREE.Object3D[] = [];
  const clickableMeshes: THREE.Object3D[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const disposableMaterials: THREE.Material[] = [];

  const meta = INTERIOR_META[interiorId];
  const roomW = interiorId === 'house' && housingLevel >= 3 ? 18 : 16;
  const roomD = interiorId === 'house' && housingLevel >= 3 ? 15 : 14;
  const wallH = 3.8;
  const halfW = roomW * 0.5;
  const halfD = roomD * 0.5;

  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };

  const markerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#F4C430',
      emissive: '#F4C430',
      emissiveIntensity: 0.78,
      roughness: 0.25,
      metalness: 0.3,
    })
  );

  function tagClickable(obj: THREE.Object3D, point: InteractablePoint) {
    obj.traverse((child) => {
      child.userData.interactable = point;
    });
    clickableMeshes.push(obj);
  }

  function addInteriorStation(point: InteractablePoint, propGroup?: THREE.Object3D) {
    interactables.push(point);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 24), markerMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(point.x, 0.08, point.z);
    ring.userData.interactable = point;
    root.add(ring);
    clickableMeshes.push(ring);

    const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), markerMat);
    diamond.position.set(point.x, 1.45, point.z);
    diamond.userData.interactable = point;
    root.add(diamond);
    interactMarkers.push(diamond);
    clickableMeshes.push(diamond);

    if (propGroup) {
      tagClickable(propGroup, point);
      root.add(propGroup);
    }
  }

  // Outer neutral studio backdrop around the cutaway room (like Vida na Banda / Sims)
  const voidFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 180),
    trackMat(new THREE.MeshStandardMaterial({ color: '#C8C2B4', roughness: 0.96 }))
  );
  voidFloor.rotation.x = -Math.PI / 2;
  voidFloor.position.y = -0.05;
  root.add(voidFloor);

  // Room Interior Floor (walkable via click-to-move)
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: interiorId === 'restaurant' || interiorId === 'market' ? textures.cobble : textures.sidewalk,
      color: meta.floorColor,
      roughness: 0.72,
    })
  );
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.16, roomD), floorMat);
  floorMesh.position.y = -0.08;
  floorMesh.receiveShadow = true;
  floorMesh.userData.walkableGround = true;
  walkableMeshes.push(floorMesh);
  root.add(floorMesh);

  // Cutaway Walls: full North, West, East walls + low South front trim so camera sees inside cleanly
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: meta.wallColor,
      bumpMap: textures.plasterBump,
      bumpScale: 0.02,
      roughness: 0.82,
    })
  );
  const baseboardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: meta.accentColor, roughness: 0.55 })
  );
  const trimMat = trackMat(new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.5 }));

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.36, wallH, 0.28), wallMat);
  backWall.position.set(0, wallH * 0.5, -halfD - 0.12);
  backWall.castShadow = true;
  backWall.receiveShadow = true;

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, wallH, roomD + 0.36), wallMat);
  leftWall.position.set(-halfW - 0.12, wallH * 0.5, 0);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.28, wallH, roomD + 0.36), wallMat);
  rightWall.position.set(halfW + 0.12, wallH * 0.5, 0);
  rightWall.castShadow = true;
  rightWall.receiveShadow = true;

  const frontCutawayWall = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.36, 0.42, 0.24), baseboardMat);
  frontCutawayWall.position.set(0, 0.21, halfD + 0.1);

  const backBaseboard = new THREE.Mesh(new THREE.BoxGeometry(roomW, 0.52, 0.08), baseboardMat);
  backBaseboard.position.set(0, 0.26, -halfD + 0.04);

  root.add(backWall, leftWall, rightWall, frontCutawayWall, backBaseboard);

  // Room boundary colliders (strictly keep player inside the room)
  colliders.push(
    { id: 'int_wall_n', minX: -halfW - 1, maxX: halfW + 1, minZ: -halfD - 1, maxZ: -halfD + 0.35 },
    { id: 'int_wall_s', minX: -halfW - 1, maxX: halfW + 1, minZ: halfD - 0.35, maxZ: halfD + 1 },
    { id: 'int_wall_w', minX: -halfW - 1, maxX: -halfW + 0.35, minZ: -halfD - 1, maxZ: halfD + 1 },
    { id: 'int_wall_e', minX: halfW - 0.35, maxX: halfW + 1, minZ: -halfD - 1, maxZ: halfD + 1 }
  );

  // Interior Windows on North wall (replaced by framed Young Fine portraits inside 'studio')
  if (interiorId !== 'studio') {
    for (const wx of [-4.4, 0, 4.4]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.4, 0.1), trimMat);
      frame.position.set(wx, 2.25, -halfD + 0.05);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.12, 0.12), atmosphere.windowGlowMat);
      glass.position.set(wx, 2.25, -halfD + 0.06);
      root.add(frame, glass);
    }
  }

  // Room Banner Plaque above back wall
  const plaqueTex = createSignTexture(meta.title, '#17191F', meta.accentColor);
  disposableTextures.push(plaqueTex);
  const plaque = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.9, 0.12),
    trackMat(new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.38 }))
  );
  plaque.position.set(0, 3.35, -halfD + 0.08);
  root.add(plaque);

  // Exit Door & Welcome Mat on East-South corner (easy exit from any interior)
  const exitGroup = new THREE.Group();
  exitGroup.position.set(halfW - 1.8, 0, halfD - 0.85);
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.05, 1.2),
    trackMat(new THREE.MeshStandardMaterial({ color: '#8A5634', roughness: 0.88 }))
  );
  matMesh.position.y = 0.025;
  const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.3, 0.18), trimMat);
  exitFrame.position.set(0, 1.15, 0.72);
  const exitLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 2.15, 0.12),
    trackMat(new THREE.MeshStandardMaterial({ color: '#4A2C1A', roughness: 0.55 }))
  );
  exitLeaf.position.set(0, 1.1, 0.7);
  const exitSignTex = createSignTexture('SAIR', '#17191F', '#F4C430');
  disposableTextures.push(exitSignTex);
  const exitSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.38, 0.1),
    trackMat(new THREE.MeshStandardMaterial({ map: exitSignTex, roughness: 0.35 }))
  );
  exitSign.position.set(0, 2.55, 0.68);
  exitGroup.add(matMesh, exitFrame, exitLeaf, exitSign);

  addInteriorStation(
    {
      id: 'int_exit_door',
      region: returnRegion,
      type: 'exit_building',
      title: 'Sair para a Rua',
      subtitle: 'Regressar ao exterior da cidade',
      x: halfW - 1.8,
      z: halfD - 1.3,
      radius: 2.3,
    },
    exitGroup
  );

  const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6E472B', roughness: 0.68 }));
  const darkWoodMat = trackMat(new THREE.MeshStandardMaterial({ color: '#442A18', roughness: 0.7 }));
  const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F5F6F8', roughness: 0.4 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: '#6B7482', roughness: 0.35, metalness: 0.65 }));
  const clothGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.65 }));
  const clothGreenMat = trackMat(new THREE.MeshStandardMaterial({ color: '#39A879', roughness: 0.65 }));
  const clothBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: '#26679A', roughness: 0.65 }));
  const plantMat = trackMat(new THREE.MeshStandardMaterial({ color: '#398A54', roughness: 0.75 }));

  // Potted corner plant helper
  const addPlant = (px: number, pz: number) => {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.5, 10), woodMat);
    pot.position.set(px, 0.25, pz);
    const leaves = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), plantMat);
    leaves.position.set(px, 0.78, pz);
    root.add(pot, leaves);
  };
  addPlant(-halfW + 0.85, -halfD + 0.85);
  addPlant(halfW - 0.85, -halfD + 0.85);

  const npcDefs: NPCDefinition[] = [];

  if (interiorId === 'house') {
    // Bed (North-West)
    const bedGroup = new THREE.Group();
    bedGroup.position.set(-4.5, 0, -4.2);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.38, 3.2), darkWoodMat);
    frame.position.y = 0.25;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.32, 2.95), whiteMat);
    mattress.position.y = 0.56;
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.34, 1.8), clothGoldMat);
    blanket.position.set(0, 0.57, 0.55);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 0.55), whiteMat);
    pillow.position.set(0, 0.78, -1.0);
    bedGroup.add(frame, mattress, blanket, pillow);
    colliders.push({ id: 'furn_bed', minX: -5.8, maxX: -3.2, minZ: -5.9, maxZ: -2.5 });
    addInteriorStation(
      {
        id: 'int_home_bed',
        region: returnRegion,
        type: 'interior_bed',
        title: 'Cama · Dormir & Ampliar Casa',
        subtitle: 'Descansar ou melhorar propriedade',
        x: -2.4,
        z: -4.2,
        radius: 2.5,
      },
      bedGroup
    );

    // Kitchen Stove & Fridge (North-East)
    const stoveGroup = new THREE.Group();
    stoveGroup.position.set(3.8, 0, -4.8);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.95, 1.1), woodMat);
    counter.position.set(0, 0.48, 0);
    const stoveTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.98, 1.12), whiteMat);
    stoveTop.position.set(-0.6, 0.49, 0);
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 1.1), whiteMat);
    fridge.position.set(2.2, 1.1, 0);
    stoveGroup.add(counter, stoveTop, fridge);
    colliders.push({ id: 'furn_stove', minX: 2.1, maxX: 6.6, minZ: -5.5, maxZ: -4.1 });
    addInteriorStation(
      {
        id: 'int_home_stove',
        region: returnRegion,
        type: 'interior_stove',
        title: 'Fogão da Cozinha',
        subtitle: 'Cozinhar prato caseiro (+38 Fome)',
        x: 3.8,
        z: -3.2,
        radius: 2.4,
      },
      stoveGroup
    );

    // Bathroom Shower & Sink (South-West)
    const bathGroup = new THREE.Group();
    bathGroup.position.set(-4.8, 0, 2.2);
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.6, 1.1), whiteMat);
    tub.position.set(0, 0.3, 0);
    const showerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 8), steelMat);
    showerPole.position.set(-0.7, 1.05, -0.35);
    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.85, 0.65), whiteMat);
    sink.position.set(1.6, 0.42, -0.2);
    bathGroup.add(tub, showerPole, sink);
    colliders.push({ id: 'furn_bath', minX: -5.8, maxX: -2.6, minZ: 1.5, maxZ: 2.9 });
    addInteriorStation(
      {
        id: 'int_home_bath',
        region: returnRegion,
        type: 'interior_bath',
        title: 'Duche & Casa de Banho',
        subtitle: 'Tomar duche (+55 Higiene · +10 Energia)',
        x: -3.2,
        z: 3.4,
        radius: 2.4,
      },
      bathGroup
    );

    // Living Room Rug & Sittable Sofa
    const rug = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.04, 3.0), clothGreenMat);
    rug.position.set(0, 0.02, 0.5);
    const sofaGroup = new THREE.Group();
    sofaGroup.position.set(0, 0, -0.8);
    const sofaSeat = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.48, 1.05), clothBlueMat);
    sofaSeat.position.set(0, 0.24, 0);
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.52, 0.24), clothBlueMat);
    sofaBack.position.set(0, 0.62, -0.4);
    sofaGroup.add(sofaSeat, sofaBack);
    root.add(rug);
    colliders.push({ id: 'furn_sofa', minX: -1.5, maxX: 1.5, minZ: -1.4, maxZ: -0.2 });
    addInteriorStation(
      {
        id: 'int_home_sofa',
        region: returnRegion,
        type: 'bench',
        title: 'Sofá da Sala',
        subtitle: 'Sentar para descansar (+14 Energia)',
        x: 0,
        z: 0.45,
        radius: 2.2,
        seatX: 0,
        seatZ: -0.6,
        seatRotY: 0,
      },
      sofaGroup
    );
  } else if (interiorId === 'restaurant' || interiorId === 'market') {
    // Serving Counter + Kitchen Appliances + Dining Tables (matching Vida na Banda restaurant style!)
    const counterGroup = new THREE.Group();
    counterGroup.position.set(0, 0, -3.4);
    const mainBar = new THREE.Mesh(new THREE.BoxGeometry(6.4, 1.05, 1.1), darkWoodMat);
    mainBar.position.set(0, 0.52, 0);
    const barTop = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.1, 1.25), whiteMat);
    barTop.position.set(0, 1.08, 0);
    const stove = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.0, 1.0), whiteMat);
    stove.position.set(-1.6, 0.5, -1.7);
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.3, 1.0), whiteMat);
    fridge.position.set(2.4, 1.15, -1.7);
    counterGroup.add(mainBar, barTop, stove, fridge);
    colliders.push({ id: 'furn_counter', minX: -3.4, maxX: 3.4, minZ: -4.2, maxZ: -2.7 });

    addInteriorStation(
      {
        id: 'int_interior_shop',
        region: returnRegion,
        type: interiorId === 'market' ? 'market' : 'restaurant',
        title: interiorId === 'market' ? 'Banca de Produtos & Compra' : 'Balcão · Pedir Comida',
        subtitle: 'Comprar Muamba, Mufete, Sumo e mantimentos',
        x: 0,
        z: -1.6,
        radius: 2.8,
      },
      counterGroup
    );

    // 4 Dining / Market Tables with Chairs
    for (const [tx, tz] of [
      [-4.2, 0.8],
      [4.2, 0.8],
      [-4.2, 3.6],
      [2.2, 3.2],
    ]) {
      const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.08, 12), woodMat);
      tbl.position.set(tx, 0.78, tz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.76, 8), steelMat);
      leg.position.set(tx, 0.38, tz);
      const ch1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), clothGoldMat);
      ch1.position.set(tx - 0.9, 0.24, tz);
      const ch2 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), clothGoldMat);
      ch2.position.set(tx + 0.9, 0.24, tz);
      root.add(tbl, leg, ch1, ch2);
      colliders.push({ id: `tbl_${tx}_${tz}`, minX: tx - 0.8, maxX: tx + 0.8, minZ: tz - 0.8, maxZ: tz + 0.8 });
    }

    // Sittable restaurant seat beside the front-left table
    const restSeatMarker = new THREE.Group();
    addInteriorStation(
      {
        id: 'int_rest_chair',
        region: returnRegion,
        type: 'bench',
        title: 'Mesa & Cadeira do Salão',
        subtitle: 'Sentar e descansar à mesa',
        x: -4.2,
        z: 2.0,
        radius: 2.1,
        seatX: -5.1,
        seatZ: 0.8,
        seatRotY: Math.PI / 2,
      },
      restSeatMarker
    );

    npcDefs.push({
      id: `npc_int_${interiorId}`,
      region: returnRegion,
      name: interiorId === 'market' ? 'Dona Conceição' : 'Chef Mateus',
      role: interiorId === 'market' ? 'Vendedora do Pavilhão' : 'Empregado de Mesa',
      roleKind: 'civilian',
      routineLabel: 'Atende clientes no interior',
      appearance: {
        skinTone: '#6F422B',
        hairStyle: 'bun',
        hairColor: '#18181D',
        shirtColor: '#F4C430',
        pantsColor: '#23314A',
        accessory: 'none',
      },
      homeX: 0,
      homeZ: -4.5,
      waypoints: [
        { x: -1.5, z: -4.5 },
        { x: 1.5, z: -4.5 },
      ],
      dialogues: ['Bem-vindo! Podes fazer o teu pedido directamente ao balcão.'],
    });
  } else if (interiorId === 'police') {
    // Police Reception Desk + Holding Cell
    const deskGroup = new THREE.Group();
    deskGroup.position.set(-1.6, 0, -3.5);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.05, 1.1), clothBlueMat);
    desk.position.y = 0.52;
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.5, 0.1), steelMat);
    monitor.position.set(-0.6, 1.3, 0);
    deskGroup.add(desk, monitor);
    colliders.push({ id: 'furn_pol_desk', minX: -4.2, maxX: 1.0, minZ: -4.2, maxZ: -2.8 });

    addInteriorStation(
      {
        id: 'int_interior_police',
        region: returnRegion,
        type: 'police',
        title: 'Balcão de Ocorrências',
        subtitle: 'Denunciar assaltos e recuperar bens',
        x: -1.6,
        z: -1.7,
        radius: 2.8,
      },
      deskGroup
    );

    // Security Cell Bars (North-East corner)
    const cellFloor = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.06, 3.6), steelMat);
    cellFloor.position.set(4.8, 0.03, -4.4);
    root.add(cellFloor);
    for (let bx = 3.0; bx <= 6.6; bx += 0.55) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.0, 8), steelMat);
      bar.position.set(bx, 1.5, -2.6);
      root.add(bar);
    }
    colliders.push({ id: 'furn_pol_cell', minX: 2.7, maxX: 7.0, minZ: -6.4, maxZ: -2.4 });

    npcDefs.push({
      id: 'npc_int_police_chief',
      region: returnRegion,
      name: 'Subinspector Gaspar',
      role: 'Chefe de Turno · Esquadra',
      roleKind: 'police',
      routineLabel: 'Recebe queixas e coordena patrulhas',
      appearance: {
        skinTone: '#4B2C20',
        hairStyle: 'fade',
        hairColor: '#18181D',
        shirtColor: '#252B36',
        pantsColor: '#23314A',
        accessory: 'cap',
      },
      homeX: -1.6,
      homeZ: -4.9,
      waypoints: [{ x: -1.6, z: -4.9 }, { x: -0.4, z: -4.9 }],
      dialogues: ['A esquadra está aberta 24h. Regista qualquer ocorrência no balcão!'],
    });

    // Waiting bench in police station
    const waitBench = new THREE.Group();
    waitBench.position.set(-5.4, 0, 1.4);
    const wbSeat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.46, 2.4), woodMat);
    wbSeat.position.y = 0.23;
    const wbBack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.5, 2.4), woodMat);
    wbBack.position.set(-0.36, 0.62, 0);
    waitBench.add(wbSeat, wbBack);
    colliders.push({ id: 'furn_pol_bench', minX: -6.0, maxX: -4.8, minZ: 0.1, maxZ: 2.7 });
    addInteriorStation(
      {
        id: 'int_pol_bench',
        region: returnRegion,
        type: 'bench',
        title: 'Banco da Espera · Esquadra',
        subtitle: 'Sentar enquanto aguardas atendimento',
        x: -4.1,
        z: 1.4,
        radius: 2.2,
        seatX: -5.3,
        seatZ: 1.4,
        seatRotY: Math.PI / 2,
      },
      waitBench
    );
  } else if (interiorId === 'hospital') {
    // Reception Desk + 2 Medical Beds
    const deskGroup = new THREE.Group();
    deskGroup.position.set(-3.2, 0, -3.5);
    const desk = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.05, 1.0), whiteMat);
    desk.position.y = 0.52;
    const crossV = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.7, 0.14),
      trackMat(new THREE.MeshStandardMaterial({ color: '#E05A47', roughness: 0.4 }))
    );
    crossV.position.set(0, 0.55, 0.52);
    const crossH = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.24, 0.14),
      trackMat(new THREE.MeshStandardMaterial({ color: '#E05A47', roughness: 0.4 }))
    );
    crossH.position.set(0, 0.55, 0.52);
    deskGroup.add(desk, crossV, crossH);
    colliders.push({ id: 'furn_hosp_desk', minX: -5.4, maxX: -1.0, minZ: -4.2, maxZ: -2.8 });

    addInteriorStation(
      {
        id: 'int_interior_hospital',
        region: returnRegion,
        type: 'hospital',
        title: 'Recepção Médica & Consultas',
        subtitle: 'Tratar saúde, energia e vacinação',
        x: -3.2,
        z: -1.8,
        radius: 2.8,
      },
      deskGroup
    );

    const medBedGroup = new THREE.Group();
    medBedGroup.position.set(3.8, 0, -3.6);
    for (const bx of [-1.2, 1.2]) {
      const mFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 2.6), steelMat);
      mFrame.position.set(bx, 0.28, 0);
      const mPad = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.24, 2.45), whiteMat);
      mPad.position.set(bx, 0.58, 0);
      medBedGroup.add(mFrame, mPad);
    }
    colliders.push({ id: 'furn_hosp_beds', minX: 1.7, maxX: 5.9, minZ: -5.0, maxZ: -2.1 });
    addInteriorStation(
      {
        id: 'int_interior_medbed',
        region: returnRegion,
        type: 'interior_medical_bed',
        title: 'Maca da Enfermaria',
        subtitle: 'Repousar gratuitamente (+20 Saúde · +15 Energia)',
        x: 3.8,
        z: -1.4,
        radius: 2.6,
      },
      medBedGroup
    );

    npcDefs.push({
      id: 'npc_int_doctor',
      region: returnRegion,
      name: 'Dra. Beatriz',
      role: 'Médica de Serviço',
      roleKind: 'civilian',
      routineLabel: 'Atende pacientes na clínica',
      appearance: {
        skinTone: '#9B6542',
        hairStyle: 'bun',
        hairColor: '#18181D',
        shirtColor: '#E8E5DC',
        pantsColor: '#23314A',
        accessory: 'glasses',
      },
      homeX: -3.2,
      homeZ: -4.9,
      waypoints: [{ x: -3.2, z: -4.9 }, { x: -2.0, z: -4.9 }],
      dialogues: ['Cuida da tua saúde e hidratação. Estamos aqui para ajudar!'],
    });

    // Hospital waiting bench
    const hospBench = new THREE.Group();
    hospBench.position.set(-4.6, 0, 2.0);
    const hbSeat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 0.85), clothBlueMat);
    hbSeat.position.y = 0.23;
    hospBench.add(hbSeat);
    colliders.push({ id: 'furn_hosp_bench', minX: -5.9, maxX: -3.3, minZ: 1.5, maxZ: 2.5 });
    addInteriorStation(
      {
        id: 'int_hosp_bench',
        region: returnRegion,
        type: 'bench',
        title: 'Banco da Clínica',
        subtitle: 'Sentar na sala de espera',
        x: -4.6,
        z: 0.9,
        radius: 2.2,
        seatX: -4.6,
        seatZ: 2.0,
        seatRotY: 0,
      },
      hospBench
    );
  } else if (interiorId === 'school') {
    // Blackboard + Teacher Desk + Student Desks
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(5.8, 2.1, 0.14),
      trackMat(new THREE.MeshStandardMaterial({ color: '#214A35', roughness: 0.7 }))
    );
    board.position.set(0, 2.15, -halfD + 0.16);
    root.add(board);

    const deskGroup = new THREE.Group();
    deskGroup.position.set(0, 0, -4.1);
    const tDesk = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.9, 1.1), woodMat);
    tDesk.position.y = 0.45;
    deskGroup.add(tDesk);
    colliders.push({ id: 'furn_sch_desk', minX: -1.7, maxX: 1.7, minZ: -4.8, maxZ: -3.4 });

    addInteriorStation(
      {
        id: 'int_interior_school',
        region: returnRegion,
        type: 'school',
        title: 'Quadro & Formação Técnica',
        subtitle: 'Fazer cursos e subir competências',
        x: 0,
        z: -2.4,
        radius: 2.8,
      },
      deskGroup
    );

    for (const [dx, dz] of [
      [-3.5, 0.8],
      [0, 0.8],
      [3.5, 0.8],
      [-3.5, 3.2],
      [0, 3.2],
    ]) {
      const sDesk = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 0.85), woodMat);
      sDesk.position.set(dx, 0.38, dz);
      const sChair = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.48, 0.6), clothGoldMat);
      sChair.position.set(dx, 0.24, dz + 0.75);
      root.add(sDesk, sChair);
      colliders.push({ id: `sch_${dx}_${dz}`, minX: dx - 0.85, maxX: dx + 0.85, minZ: dz - 0.5, maxZ: dz + 1.0 });
    }
    const schSeatMarker = new THREE.Group();
    addInteriorStation(
      {
        id: 'int_school_seat',
        region: returnRegion,
        type: 'bench',
        title: 'Carteira da Sala de Aulas',
        subtitle: 'Sentar na carteira escolar',
        x: 3.5,
        z: 2.8,
        radius: 2.2,
        seatX: 3.5,
        seatZ: 1.55,
        seatRotY: Math.PI,
      },
      schSeatMarker
    );
  } else if (interiorId === 'studio') {
    // Recording Booth & Mixing Console
    const consoleGroup = new THREE.Group();
    consoleGroup.position.set(0, 0, -3.5);
    const mixer = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.0, 1.2), steelMat);
    mixer.position.y = 0.5;
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.25, 0.2), clothGoldMat);
    ledBar.position.set(0, 1.1, 0);
    const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6, 8), steelMat);
    mic.position.set(-4.2, 0.8, 0.5);
    consoleGroup.add(mixer, ledBar, mic);
    colliders.push({ id: 'furn_studio', minX: -2.4, maxX: 2.4, minZ: -4.2, maxZ: -2.8 });

    addInteriorStation(
      {
        id: 'int_interior_studio',
        region: returnRegion,
        type: 'interior_studio',
        title: 'Mesa de Som & Cabine Young Fine',
        subtitle: 'Gravar faixa Hip Hop (+Kz · +35 XP · +Reputação)',
        x: 0,
        z: -1.7,
        radius: 2.9,
      },
      consoleGroup
    );

    // 3 Framed Portraits of the Young Fine group mounted on the back studio wall
    const texLoader = new THREE.TextureLoader();
    const frameOuterMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#14151B', roughness: 0.35, metalness: 0.55 })
    );
    const frameGoldMat = trackMat(
      new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.3, metalness: 0.65 })
    );
    const wallSlots = [-4.6, 0, 4.6];
    YOUNG_FINE_GROUP_PHOTOS.forEach((photo, idx) => {
      const px = wallSlots[idx] ?? 0;
      const py = 2.05;
      const pz = -halfD + 0.14;
      const portraitGroup = new THREE.Group();
      portraitGroup.position.set(px, py, pz);

      const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.82, 0.1), frameOuterMat);
      const innerGold = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.64, 0.115), frameGoldMat);

      const tex = texLoader.load(photo.url);
      tex.colorSpace = THREE.SRGBColorSpace;
      disposableTextures.push(tex);
      const artMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: tex,
          color: '#FFFFFF',
          roughness: 0.42,
          metalness: 0.05,
        })
      );
      const artPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.16, 1.44), artMat);
      artPlane.position.z = 0.068;

      const spotHousing = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.16), frameGoldMat);
      spotHousing.position.set(0, 1.0, 0.16);
      const plaqueTex = createSignTexture(photo.title.slice(0, 26), '#17191F', '#F4C430');
      disposableTextures.push(plaqueTex);
      const brassPlaque = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.22, 0.04),
        trackMat(new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.35 }))
      );
      brassPlaque.position.set(0, -1.04, 0.06);

      portraitGroup.add(outerFrame, innerGold, artPlane, spotHousing, brassPlaque);
      root.add(portraitGroup);
    });

    // Sittable leather producer sofa inside the Young Fine studio
    const studioSofa = new THREE.Group();
    studioSofa.position.set(-4.6, 0, 2.2);
    const sofaMat = trackMat(new THREE.MeshStandardMaterial({ color: '#1B1E28', roughness: 0.45 }));
    const sSeat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.46, 0.95), sofaMat);
    sSeat.position.y = 0.23;
    const sBack = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.52, 0.22), sofaMat);
    sBack.position.set(0, 0.62, 0.36);
    studioSofa.add(sSeat, sBack);
    colliders.push({ id: 'furn_studio_sofa', minX: -6.0, maxX: -3.2, minZ: 1.6, maxZ: 2.8 });
    addInteriorStation(
      {
        id: 'int_studio_sofa',
        region: returnRegion,
        type: 'bench',
        title: 'Sofá Lounge do Estúdio',
        subtitle: 'Sentar para relaxar e ouvir batidas',
        x: -4.6,
        z: 1.0,
        radius: 2.2,
        seatX: -4.6,
        seatZ: 2.1,
        seatRotY: Math.PI,
      },
      studioSofa
    );
  } else {
    // Civic Auditorium (Elections / Auctions)
    const podiumGroup = new THREE.Group();
    podiumGroup.position.set(0, 0, -3.6);
    const podium = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.2, 1.2), darkWoodMat);
    podium.position.y = 0.6;
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 0.14), clothGoldMat);
    emblem.position.set(0, 0.7, 0.62);
    podiumGroup.add(podium, emblem);
    colliders.push({ id: 'furn_civic', minX: -1.5, maxX: 1.5, minZ: -4.3, maxZ: -2.9 });

    addInteriorStation(
      {
        id: 'int_interior_civic',
        region: returnRegion,
        type: 'election',
        title: 'Tribuna Cívica · Eleições & Eventos',
        subtitle: 'Votar, candidatar-se ou ver leilões',
        x: 0,
        z: -1.8,
        radius: 2.9,
      },
      podiumGroup
    );
  }

  return {
    region: returnRegion,
    root,
    colliders,
    interactables,
    vehicles: [],
    npcDefs,
    interactMarkers,
    collectibleMeshes: new Map(),
    festivalLights: [],
    stageSpotBeams: [],
    walkableMeshes,
    clickableMeshes,
    updateStageLed: () => {},
    updatePlayerHouseVisual: () => {},
    updateNightLighting: () => {},
    groundHeightAt: () => 0,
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
