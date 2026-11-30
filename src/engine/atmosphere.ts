import * as THREE from 'three';

export interface AtmosphereRig {
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  lampEmissiveMat: THREE.MeshStandardMaterial;
  windowGlowMat: THREE.MeshStandardMaterial;
  updateTimeOfDay: (minutes: number, isSoftwareGl: boolean) => void;
}

const _skyColor = new THREE.Color();
const _horizonColor = new THREE.Color();
const _groundColor = new THREE.Color();
const _sunColor = new THREE.Color();

const MORNING_SKY = new THREE.Color('#8EC5E8');
const NOON_SKY = new THREE.Color('#5CA9E0');
const SUNSET_SKY = new THREE.Color('#E88F52');
const NIGHT_SKY = new THREE.Color('#0E1525');

const MORNING_SUN = new THREE.Color('#FFE0B2');
const NOON_SUN = new THREE.Color('#FFF8E7');
const SUNSET_SUN = new THREE.Color('#FFB25C');
const NIGHT_SUN = new THREE.Color('#5A78A8');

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

  const lampEmissiveMat = new THREE.MeshStandardMaterial({
    color: '#FFF4C2',
    emissive: '#F4C430',
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });

  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: '#2A3A48',
    emissive: '#FFD07B',
    emissiveIntensity: 0.05,
    roughness: 0.18,
    metalness: 0.3,
  });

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
      // Soft moonlight from opposite angle
      sunLight.position.set(-28, 38, -24);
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
      sunLight.intensity = 1.55 - t * 1.15;
      hemiLight.intensity = 0.65 - t * 0.35;
      nightWeight = 0.35 + t * 0.65;
    } else if (hour >= 4.5 && hour < 6) {
      const t = (hour - 4.5) / 1.5;
      _skyColor.copy(NIGHT_SKY).lerp(MORNING_SKY, t);
      _sunColor.copy(NIGHT_SUN).lerp(MORNING_SUN, t);
      sunLight.intensity = 0.4 + t * 1.15;
      hemiLight.intensity = 0.3 + t * 0.45;
      nightWeight = 1 - t;
    } else {
      _skyColor.copy(NIGHT_SKY);
      _sunColor.copy(NIGHT_SUN);
      sunLight.intensity = 0.42;
      hemiLight.intensity = 0.32;
      nightWeight = 1;
    }

    _horizonColor.copy(_skyColor);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(_horizonColor);
    }
    fog.color.copy(_horizonColor);
    fog.density = 0.0058 + nightWeight * 0.0022;

    sunLight.color.copy(_sunColor);
    hemiLight.color.copy(_skyColor);
    _groundColor.set('#5E4938').lerp(NIGHT_SKY, nightWeight * 0.75);
    hemiLight.groundColor.copy(_groundColor);

    lampEmissiveMat.emissiveIntensity = 0.12 + nightWeight * 2.4;
    windowGlowMat.emissiveIntensity = 0.05 + nightWeight * 1.35;
  }

  return {
    sunLight,
    hemiLight,
    fog,
    lampEmissiveMat,
    windowGlowMat,
    updateTimeOfDay,
  };
}
