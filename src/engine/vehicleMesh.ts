import * as THREE from 'three';

export type VehicleKind = 'candongueiro' | 'bus' | 'sedan' | 'moto';

export interface VehicleInstance {
  id: string;
  label: string;
  kind: VehicleKind;
  group: THREE.Group;
  wheels: THREE.Mesh[];
  headlights: THREE.MeshStandardMaterial;
  x: number;
  z: number;
  rotY: number;
  speed: number;
  laneAxis?: 'x' | 'z';
  laneDir?: 1 | -1;
  laneMin?: number;
  laneMax?: number;
  isPlayerControlled: boolean;
}

export function createVehicleMesh(
  kind: VehicleKind,
  primaryColor: string,
  contactShadowTex: THREE.Texture
): { group: THREE.Group; wheels: THREE.Mesh[]; headlightsMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: primaryColor,
    roughness: 0.28,
    metalness: 0.35,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#F2EFE6', roughness: 0.35, metalness: 0.15 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#1A2B38',
    roughness: 0.12,
    metalness: 0.45,
    transparent: true,
    opacity: 0.86,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#17191F', roughness: 0.85, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#C8CDD6', roughness: 0.28, metalness: 0.78 });
  const bumperMat = new THREE.MeshStandardMaterial({ color: '#22262E', roughness: 0.55, metalness: 0.25 });
  const headlightsMat = new THREE.MeshStandardMaterial({
    color: '#FFF6D1',
    emissive: '#F4C430',
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: '#C93A2B',
    emissive: '#B82518',
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });

  function addWheel(x: number, y: number, z: number, radius = 0.36, width = 0.24) {
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 16), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(x, y, z);
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.02, 12), rimMat);
    tire.add(rim);
    group.add(tire);
    wheels.push(tire);
  }

  // Contact shadow underneath
  const shadowLen = kind === 'bus' ? 7.6 : kind === 'candongueiro' ? 4.6 : 4.0;
  const shadowWid = kind === 'moto' ? 1.2 : 2.3;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowWid, shadowLen),
    new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.45, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  if (kind === 'candongueiro') {
    // Classic Angolan Hiace-style taxi van (Azul/Branco ou Amarelo)
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.78, 4.25), bodyMat);
    lowerHull.position.y = 0.72;
    lowerHull.castShadow = true;
    const upperCabin = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.76, 3.85), whiteMat);
    upperCabin.position.set(0, 1.48, -0.14);
    upperCabin.castShadow = true;

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.58, 0.14), glassMat);
    windshield.position.set(0, 1.46, 1.80);
    windshield.rotation.x = -0.22;

    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.48, 2.95), glassMat);
    sideGlass.position.set(0, 1.50, -0.25);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.90, 0.16, 4.27), new THREE.MeshStandardMaterial({ color: '#F4C430', roughness: 0.4 }));
    stripe.position.y = 1.05;

    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.08, 2.7), bumperMat);
    roofRack.position.set(0, 1.91, -0.35);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.22, 0.24), bumperMat);
    frontBumper.position.set(0, 0.42, 2.12);

    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.08), headlightsMat);
    hlL.position.set(-0.62, 0.72, 2.14);
    const hlR = hlL.clone();
    hlR.position.x = 0.62;

    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.08), tailLightMat);
    tlL.position.set(-0.66, 0.74, -2.14);
    const tlR = tlL.clone();
    tlR.position.x = 0.66;

    group.add(lowerHull, upperCabin, windshield, sideGlass, stripe, roofRack, frontBumper, hlL, hlR, tlL, tlR);
    addWheel(-0.90, 0.36, 1.32);
    addWheel(0.90, 0.36, 1.32);
    addWheel(-0.90, 0.36, -1.32);
    addWheel(0.90, 0.36, -1.32);
  } else if (kind === 'bus') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.28, 2.15, 7.2), bodyMat);
    chassis.position.y = 1.48;
    chassis.castShadow = true;
    const windows = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.82, 6.4), glassMat);
    windows.position.y = 1.86;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.14, 6.9), whiteMat);
    roof.position.y = 2.60;
    const destBoard = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.24, 0.1), bumperMat);
    destBoard.position.set(0, 2.38, 3.60);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.08), headlightsMat);
    hlL.position.set(-0.78, 0.78, 3.62);
    const hlR = hlL.clone();
    hlR.position.x = 0.78;
    group.add(chassis, windows, roof, destBoard, hlL, hlR);
    addWheel(-1.08, 0.44, 2.2, 0.44, 0.28);
    addWheel(1.08, 0.44, 2.2, 0.44, 0.28);
    addWheel(-1.08, 0.44, -2.1, 0.44, 0.28);
    addWheel(1.08, 0.44, -2.1, 0.44, 0.28);
  } else {
    // Urban Sedan / Taxi
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.58, 3.85), bodyMat);
    body.position.y = 0.62;
    body.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.54, 1.98), bodyMat);
    cabin.position.set(0, 1.15, -0.18);
    cabin.castShadow = true;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.42, 1.78), glassMat);
    glass.position.set(0, 1.15, -0.18);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.80, 0.18, 0.18), bumperMat);
    bumper.position.set(0, 0.40, 1.90);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.08), headlightsMat);
    hlL.position.set(-0.62, 0.66, 1.94);
    const hlR = hlL.clone();
    hlR.position.x = 0.62;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.08), tailLightMat);
    tlL.position.set(-0.62, 0.66, -1.94);
    const tlR = tlL.clone();
    tlR.position.x = 0.62;
    group.add(body, cabin, glass, bumper, hlL, hlR, tlL, tlR);
    addWheel(-0.84, 0.32, 1.16, 0.32, 0.22);
    addWheel(0.84, 0.32, 1.16, 0.32, 0.22);
    addWheel(-0.84, 0.32, -1.16, 0.32, 0.22);
    addWheel(0.84, 0.32, -1.16, 0.32, 0.22);
  }

  return { group, wheels, headlightsMat };
}
