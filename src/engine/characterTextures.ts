import * as THREE from 'three';

export interface CharacterPBRTextures {
  skinBump: THREE.CanvasTexture;
  hairBump: THREE.CanvasTexture;
  jacketBump: THREE.CanvasTexture;
  ribbedBump: THREE.CanvasTexture;
  denimBump: THREE.CanvasTexture;
  denimWashMap: THREE.CanvasTexture;
  cottonBump: THREE.CanvasTexture;
  sneakerTreadBump: THREE.CanvasTexture;
}

let cachedTextures: CharacterPBRTextures | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeMap(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates shared procedural PBR surface textures (bump, wash, twill, knit, curls)
 * cached once per session so player + all NPCs share GPU memory with zero external 404s.
 */
export function getCharacterPBRTextures(): CharacterPBRTextures {
  if (cachedTextures) return cachedTextures;

  // 1. Skin micro-grain bump (subtle natural skin tone variation)
  const [skinC, skinCtx] = makeCanvas(128, 128);
  skinCtx.fillStyle = '#808080';
  skinCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1800; i++) {
    const v = 118 + ((i * 37) % 22);
    skinCtx.fillStyle = `rgb(${v},${v},${v})`;
    skinCtx.fillRect((i * 73) % 128, (i * 41) % 128, 1, 1);
  }
  const skinBump = finalizeMap(skinC, false, 2, 2);

  // 2. Afro-twist hair curl relief
  const [hairC, hairCtx] = makeCanvas(128, 128);
  hairCtx.fillStyle = '#404040';
  hairCtx.fillRect(0, 0, 128, 128);
  for (let y = 4; y < 128; y += 8) {
    for (let x = 4; x < 128; x += 8) {
      const ox = ((y / 8) % 2) * 3;
      const g = hairCtx.createRadialGradient(x + ox, y, 1, x + ox, y, 4.2);
      g.addColorStop(0, '#F0F0F0');
      g.addColorStop(0.65, '#8A8A8A');
      g.addColorStop(1, '#262626');
      hairCtx.fillStyle = g;
      hairCtx.beginPath();
      hairCtx.arc(x + ox, y, 4.2, 0, Math.PI * 2);
      hairCtx.fill();
    }
  }
  const hairBump = finalizeMap(hairC, false, 3, 3);

  // 3. Urban Bomber Jacket grain + fold creases
  const [jacC, jacCtx] = makeCanvas(256, 256);
  jacCtx.fillStyle = '#808080';
  jacCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 112 + ((i * 53) % 34);
    jacCtx.fillStyle = `rgb(${v},${v},${v})`;
    jacCtx.fillRect((i * 97) % 256, (i * 61) % 256, 2, 2);
  }
  // Subtle horizontal fabric fold lines
  jacCtx.strokeStyle = 'rgba(210,210,210,0.22)';
  jacCtx.lineWidth = 3;
  for (let y = 26; y < 256; y += 44) {
    jacCtx.beginPath();
    jacCtx.moveTo(0, y);
    jacCtx.bezierCurveTo(85, y + 7, 170, y - 6, 256, y + 2);
    jacCtx.stroke();
  }
  const jacketBump = finalizeMap(jacC, false, 1, 1);

  // 4. Ribbed knit (collar, sleeve cuffs, bomber waistband)
  const [ribC, ribCtx] = makeCanvas(128, 64);
  ribCtx.fillStyle = '#505050';
  ribCtx.fillRect(0, 0, 128, 64);
  for (let x = 0; x < 128; x += 6) {
    ribCtx.fillStyle = '#D4D4D4';
    ribCtx.fillRect(x, 0, 3, 64);
  }
  const ribbedBump = finalizeMap(ribC, false, 4, 1);

  // 5. Denim Twill Bump + subtle faded wash albedo texture (tinted by material.color)
  const [denBC, denBCtx] = makeCanvas(256, 256);
  denBCtx.fillStyle = '#787878';
  denBCtx.fillRect(0, 0, 256, 256);
  denBCtx.strokeStyle = 'rgba(185,185,185,0.4)';
  denBCtx.lineWidth = 1;
  for (let i = -256; i < 512; i += 4) {
    denBCtx.beginPath();
    denBCtx.moveTo(i, 0);
    denBCtx.lineTo(i + 256, 256);
    denBCtx.stroke();
  }
  const denimBump = finalizeMap(denBC, false, 2, 2);

  const [denWC, denWCtx] = makeCanvas(256, 256);
  denWCtx.fillStyle = '#E8ECF2';
  denWCtx.fillRect(0, 0, 256, 256);
  // Subtle washed knee/thigh highlight + vertical seam line
  const washGrad = denWCtx.createLinearGradient(0, 0, 256, 0);
  washGrad.addColorStop(0, '#CBD4E1');
  washGrad.addColorStop(0.5, '#FFFFFF');
  washGrad.addColorStop(1, '#CBD4E1');
  denWCtx.fillStyle = washGrad;
  denWCtx.fillRect(0, 0, 256, 256);
  // Contrast stitching dashes
  denWCtx.strokeStyle = '#C9964B';
  denWCtx.lineWidth = 2;
  denWCtx.setLineDash([5, 4]);
  denWCtx.beginPath();
  denWCtx.moveTo(12, 0);
  denWCtx.lineTo(12, 256);
  denWCtx.moveTo(244, 0);
  denWCtx.lineTo(244, 256);
  denWCtx.stroke();
  const denimWashMap = finalizeMap(denWC, true, 1, 1);

  // 6. Cotton Knit Bump
  const [cotC, cotCtx] = makeCanvas(128, 128);
  cotCtx.fillStyle = '#808080';
  cotCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 3) {
    cotCtx.fillStyle = y % 6 === 0 ? '#969696' : '#6E6E6E';
    cotCtx.fillRect(0, y, 128, 1);
  }
  const cottonBump = finalizeMap(cotC, false, 3, 3);

  // 7. Sneaker Midsole Tread Bump
  const [snkC, snkCtx] = makeCanvas(128, 64);
  snkCtx.fillStyle = '#888888';
  snkCtx.fillRect(0, 0, 128, 64);
  for (let x = 0; x < 128; x += 8) {
    snkCtx.fillStyle = '#DEDEDE';
    snkCtx.fillRect(x, 6, 4, 52);
  }
  const sneakerTreadBump = finalizeMap(snkC, false, 2, 1);

  cachedTextures = {
    skinBump,
    hairBump,
    jacketBump,
    ribbedBump,
    denimBump,
    denimWashMap,
    cottonBump,
    sneakerTreadBump,
  };
  return cachedTextures;
}
