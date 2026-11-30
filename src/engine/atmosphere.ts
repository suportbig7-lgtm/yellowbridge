import * as THREE from 'three';

export interface AtmosphereRig {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  lampEmissiveMat: THREE.MeshStandardMaterial;
  windowGlowMat: THREE.MeshStandardMaterial;
  updateTimeOfDay: (minutes: number, isSoftwareGl: boolean) => void;
  getNightWeight: () => number;
  dispose: () => void;
}

const _skyColor = new THREE.Color();
const _horizonColor = new THREE.Color();
const _groundColor = new THREE.Color();
const _sunColor = new THREE.Color();

const MORNING_SKY = new THREE.Color('#8EC5E8');
const NOON_SKY = new THREE.Color('#5CA9E0');
const SUNSET_SKY = new THREE.Color('#E88F52');
const NIGHT_SKY = new THREE.Color('#131936');

const MORNING_SUN = new THREE.Color('#FFE0B2');
const NOON_SUN = new THREE.Color('#FFF8E7');
const SUNSET_SUN = new THREE.Color('#FFB25C');
const NIGHT_SUN = new THREE.Color('#6D86BA');

function createSoftGlowTexture(innerRgba: string, midRgba: string, outerRgba: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.38, midRgba);
  grad.addColorStop(1, outerRgba);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAtmosphere(scene: THREE.Scene, isSoftwareGl: boolean): AtmosphereRig {
  const fog = new THREE.FogExp2('#D8B589', 0.0072);
  scene.fog = fog;
  scene.background = new THREE.Color('#D8B589');

  const hemiLight = new THREE.HemisphereLight('#9FD0F0', '#5E4B3C', 0.85);
  hemiLight.position.set(0, 60, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#FFE4B8', 2.0);
  sunLight.position.set(38, 42, 28);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(1024, 1024);
    const d = 58;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 160;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
  }
  scene.add(sunLight);

  // Night Sky Rig: crisp starfield + glowing full moon & subtle moonlit clouds
  const nightSkyGroup = new THREE.Group();
  const starCount = 260;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = ((i * 137.5) % 360) * (Math.PI / 180);
    const phi = 0.14 + ((i * 29) % 100) / 100 * 1.15;
    const r = 178;
    starPos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    starPos[i * 3 + 1] = Math.sin(phi) * r + 14;
    starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: '#EAF0FF',
    size: 1.8,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  nightSkyGroup.add(stars);

  const moonGeo = new THREE.SphereGeometry(5.2, 16, 12);
  const moonMat = new THREE.MeshBasicMaterial({
    color: '#FFF6DB',
    transparent: true,
    opacity: 0,
    fog: false,
  });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.position.set(58, 62, -148);
  nightSkyGroup.add(moonMesh);

  const moonGlowTex = createSoftGlowTexture(
    'rgba(255, 245, 205, 0.72)',
    'rgba(210, 220, 255, 0.22)',
    'rgba(19, 25, 54, 0)'
  );
  const moonHaloMat = new THREE.SpriteMaterial({
    map: moonGlowTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const moonHalo = new THREE.Sprite(moonHaloMat);
  moonHalo.position.set(58, 62, -149);
  moonHalo.scale.set(42, 42, 1);
  nightSkyGroup.add(moonHalo);

  const cloudTex = createSoftGlowTexture(
    'rgba(180, 194, 228, 0.30)',
    'rgba(130, 146, 186, 0.14)',
    'rgba(19, 25, 54, 0)'
  );
  const cloudMat = new THREE.SpriteMaterial({
    map: cloudTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const cloudOffsets: Array<[number, number, number, number, number]> = [
    [42, 54, -142, 56, 16],
    [76, 58, -144, 62, 18],
    [12, 46, -138, 48, 14],
  ];
  for (const [cx, cy, cz, sw, sh] of cloudOffsets) {
    const cSprite = new THREE.Sprite(cloudMat);
    cSprite.position.set(cx, cy, cz);
    cSprite.scale.set(sw, sh, 1);
    nightSkyGroup.add(cSprite);
  }
  scene.add(nightSkyGroup);

  const lampEmissiveMat = new THREE.MeshStandardMaterial({
    color: '#FFD15C',
    emissive: '#FF9E18',
    emissiveIntensity: 0.16,
    roughness: 0.2,
  });

  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: '#2A3A48',
    emissive: '#FFD07B',
    emissiveIntensity: 0.05,
    roughness: 0.18,
    metalness: 0.3,
  });

  let currentNightWeight = 0;

  function updateTimeOfDay(minutes: number) {
    const norm = (((minutes % 1440) + 1440) % 1440) / 1440; // 0..1
    const hour = norm * 24;

    // Sun angle: rises at 06:00 (0 rad), peaks at 12:30 (PI/2), sets at 18:45 (PI)
    const sunArc = ((hour - 6) / 12.75) * Math.PI;
    const isDay = hour >= 5.5 && hour <= 19.2;

    if (isDay) {
      const elev = Math.max(0.14, Math.sin(Math.max(0.05, Math.min(Math.PI - 0.05, sunArc))));
      const azimuth = Math.cos(sunArc) * 65;
      sunLight.position.set(azimuth, 14 + elev * 54, 34);
    } else {
      // Soft moonlight matching the glowing moon direction
      sunLight.position.set(34, 46, -42);
    }

    let nightWeight = 0;
    if (hour >= 6 && hour < 10) {
      const t = (hour - 6) / 4;
      _skyColor.copy(MORNING_SKY).lerp(NOON_SKY, t);
      _sunColor.copy(MORNING_SUN).lerp(NOON_SUN, t);
      sunLight.intensity = 1.55 + t * 0.65;
      hemiLight.intensity = 0.75 + t * 0.2;
    } else if (hour >= 10 && hour < 15.5) {
      _skyColor.copy(NOON_SKY);
      _sunColor.copy(NOON_SUN);
      sunLight.intensity = 2.2;
      hemiLight.intensity = 0.95;
    } else if (hour >= 15.5 && hour < 18.7) {
      const t = (hour - 15.5) / 3.2;
      _skyColor.copy(NOON_SKY).lerp(SUNSET_SKY, t);
      _sunColor.copy(NOON_SUN).lerp(SUNSET_SUN, t);
      sunLight.intensity = 2.1 - t * 0.55;
      hemiLight.intensity = 0.9 - t * 0.25;
      nightWeight = t * 0.35;
    } else if (hour >= 18.7 && hour < 20) {
      const t = (hour - 18.7) / 1.3;
      _skyColor.copy(SUNSET_SKY).lerp(NIGHT_SKY, t);
      _sunColor.copy(SUNSET_SUN).lerp(NIGHT_SUN, t);
      sunLight.intensity = 1.55 - t * 1.05;
      hemiLight.intensity = 0.65 - t * 0.28;
      nightWeight = 0.35 + t * 0.65;
    } else if (hour >= 4.5 && hour < 6) {
      const t = (hour - 4.5) / 1.5;
      _skyColor.copy(NIGHT_SKY).lerp(MORNING_SKY, t);
      _sunColor.copy(NIGHT_SUN).lerp(MORNING_SUN, t);
      sunLight.intensity = 0.48 + t * 1.07;
      hemiLight.intensity = 0.38 + t * 0.37;
      nightWeight = 1 - t;
    } else {
      _skyColor.copy(NIGHT_SKY);
      _sunColor.copy(NIGHT_SUN);
      sunLight.intensity = 0.5;
      hemiLight.intensity = 0.4;
      nightWeight = 1;
    }

    _horizonColor.copy(_skyColor);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(_horizonColor);
    }
    fog.color.copy(_horizonColor);
    fog.density = 0.0056 + nightWeight * 0.0016;

    sunLight.color.copy(_sunColor);
    hemiLight.color.copy(_skyColor);
    _groundColor.set('#5E4938').lerp(NIGHT_SKY, nightWeight * 0.72);
    hemiLight.groundColor.copy(_groundColor);

    lampEmissiveMat.emissiveIntensity = 0.14 + nightWeight * 2.85;
    windowGlowMat.emissiveIntensity = 0.05 + nightWeight * 1.45;

    const showNightSky = nightWeight > 0.25;
    nightSkyGroup.visible = showNightSky;
    const skyAlpha = Math.max(0, (nightWeight - 0.25) / 0.75);
    starMat.opacity = skyAlpha * 0.85;
    moonMat.opacity = skyAlpha * 0.96;
    moonHaloMat.opacity = skyAlpha * 0.85;
    cloudMat.opacity = skyAlpha * 0.48;
    currentNightWeight = nightWeight;
  }

  return {
    sunLight,
    hemiLight,
    fog,
    lampEmissiveMat,
    windowGlowMat,
    updateTimeOfDay,
    getNightWeight: () => currentNightWeight,
    dispose: () => {
      starGeo.dispose();
      starMat.dispose();
      moonGeo.dispose();
      moonMat.dispose();
      moonHaloMat.dispose();
      moonGlowTex.dispose();
      cloudMat.dispose();
      cloudTex.dispose();
      lampEmissiveMat.dispose();
      windowGlowMat.dispose();
    },
  };
}
