import * as THREE from 'three';

export interface ProceduralTexturePack {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  redEarth: THREE.CanvasTexture;
  plasterBump: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  brick: THREE.CanvasTexture;
  concreteRoof: THREE.CanvasTexture;
  mural: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. Asphalt Road with crisp lane markings & subtle surface grain
  const [asphC, asphCtx] = makeCanvas(512, 512);
  asphCtx.fillStyle = '#2A2E35';
  asphCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 32 + Math.floor(Math.random() * 24);
    asphCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    asphCtx.fillRect(x, y, 2, 2);
  }
  // White edge lines
  asphCtx.fillStyle = '#E8E5DC';
  asphCtx.fillRect(18, 0, 10, 512);
  asphCtx.fillRect(484, 0, 10, 512);
  // Yellow dashed center divider
  asphCtx.fillStyle = '#F4C430';
  for (let y = 20; y < 512; y += 96) {
    asphCtx.fillRect(250, y, 12, 54);
  }
  const asphalt = finalizeTexture(asphC, true, aniso, 1, 16);

  // 2. Sidewalk Calçada
  const [sideC, sideCtx] = makeCanvas(256, 256);
  sideCtx.fillStyle = '#B8B2A6';
  sideCtx.fillRect(0, 0, 256, 256);
  sideCtx.strokeStyle = '#979084';
  sideCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      const shade = 172 + Math.floor(Math.random() * 18);
      sideCtx.fillStyle = `rgb(${shade},${shade - 4},${shade - 10})`;
      sideCtx.fillRect(x + 1, y + 1, 30, 30);
      sideCtx.strokeRect(x, y, 32, 32);
    }
  }
  const sidewalk = finalizeTexture(sideC, true, aniso, 8, 8);

  // 3. Angolan Red Laterite Earth
  const [redC, redCtx] = makeCanvas(256, 256);
  redCtx.fillStyle = '#9B4D33';
  redCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 135 + Math.floor(Math.random() * 45);
    const g = 65 + Math.floor(Math.random() * 28);
    const b = 40 + Math.floor(Math.random() * 20);
    redCtx.fillStyle = `rgb(${r},${g},${b})`;
    redCtx.fillRect(x, y, 3, 3);
  }
  const redEarth = finalizeTexture(redC, true, aniso, 12, 12);

  // 4. Plaster Micro-relief Bump Map
  const [bumpC, bumpCtx] = makeCanvas(256, 256);
  bumpCtx.fillStyle = '#808080';
  bumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const v = 100 + Math.floor(Math.random() * 55);
    bumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    bumpCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const plasterBump = finalizeTexture(bumpC, false, aniso, 2, 2);

  // 5. Tropical / Highland Grass
  const [grassC, grassCtx] = makeCanvas(256, 256);
  grassCtx.fillStyle = '#4B7D43';
  grassCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const g = 108 + Math.floor(Math.random() * 46);
    grassCtx.fillStyle = `rgb(${Math.floor(g * 0.56)},${g},${Math.floor(g * 0.44)})`;
    grassCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 4);
  }
  const grass = finalizeTexture(grassC, true, aniso, 18, 18);

  // 6. Terracotta Roof Tiles
  const [roofC, roofCtx] = makeCanvas(256, 256);
  roofCtx.fillStyle = '#A84B2E';
  roofCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    for (let x = 0; x < 256; x += 16) {
      const delta = (Math.random() - 0.5) * 26;
      roofCtx.fillStyle = `rgb(${172 + delta},${76 + delta * 0.5},${44 + delta * 0.4})`;
      roofCtx.fillRect(x, y, 15, 22);
    }
    roofCtx.fillStyle = 'rgba(30,12,8,0.35)';
    roofCtx.fillRect(0, y + 21, 256, 3);
  }
  const roofTile = finalizeTexture(roofC, true, aniso, 4, 4);

  // 6b. Exposed Terracotta Brick Masonry (tijolo aparente para CAOP)
  const [brickC, brickCtx] = makeCanvas(256, 256);
  brickCtx.fillStyle = '#4B322A'; // Mortar base
  brickCtx.fillRect(0, 0, 256, 256);
  const brickRows = 16;
  const brickCols = 8;
  const bH = 256 / brickRows;
  const bW = 256 / brickCols;
  for (let row = 0; row < brickRows; row++) {
    const offset = (row % 2) * (bW * 0.5);
    for (let col = -1; col <= brickCols; col++) {
      const shade = ((row * 17 + col * 31) % 24) - 12;
      const r = Math.min(205, Math.max(118, 152 + shade));
      const g = Math.min(108, Math.max(52, 74 + Math.round(shade * 0.5)));
      const b = Math.min(82, Math.max(36, 52 + Math.round(shade * 0.35)));
      brickCtx.fillStyle = `rgb(${r},${g},${b})`;
      brickCtx.fillRect(col * bW + offset + 1.5, row * bH + 1.5, bW - 3, bH - 3);
      // Subtle top highlight per brick
      brickCtx.fillStyle = 'rgba(255,215,180,0.09)';
      brickCtx.fillRect(col * bW + offset + 2, row * bH + 2, bW - 4, 2.5);
    }
  }
  const brick = finalizeTexture(brickC, true, aniso, 2.4, 1.8);

  // 6c. Weathered Concrete Roof Slab (laje de betão para CAOP)
  const [concC, concCtx] = makeCanvas(256, 256);
  concCtx.fillStyle = '#757B84';
  concCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 98 + ((i * 29) % 36);
    concCtx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    concCtx.fillRect((i * 53) % 256, (i * 97) % 256, 3, 3);
  }
  concCtx.strokeStyle = 'rgba(42, 46, 54, 0.25)';
  concCtx.lineWidth = 2;
  concCtx.strokeRect(4, 4, 248, 248);
  concCtx.beginPath();
  concCtx.moveTo(0, 128);
  concCtx.lineTo(256, 128);
  concCtx.moveTo(128, 0);
  concCtx.lineTo(128, 256);
  concCtx.stroke();
  const concreteRoof = finalizeTexture(concC, true, aniso, 1.5, 1.5);

  // 7. Vibrant Angolan Street Art Mural (matching reference corner building!)
  const [muralC, muralCtx] = makeCanvas(256, 256);
  const grad = muralCtx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#1D5E82');
  grad.addColorStop(0.5, '#F4C430');
  grad.addColorStop(1, '#C94D38');
  muralCtx.fillStyle = grad;
  muralCtx.fillRect(0, 0, 256, 256);
  // Geometric Samakaka-inspired diamonds & sun motif
  muralCtx.strokeStyle = '#17191F';
  muralCtx.lineWidth = 6;
  for (let i = 0; i < 4; i++) {
    muralCtx.strokeRect(20 + i * 16, 20 + i * 16, 216 - i * 32, 216 - i * 32);
  }
  muralCtx.fillStyle = '#252B36';
  muralCtx.beginPath();
  muralCtx.arc(128, 134, 52, 0, Math.PI * 2);
  muralCtx.fill();
  muralCtx.fillStyle = '#F4C430';
  muralCtx.beginPath();
  muralCtx.arc(128, 118, 30, 0, Math.PI * 2);
  muralCtx.fill();
  muralCtx.fillStyle = '#E8E5DC';
  muralCtx.fillRect(72, 28, 112, 16);
  const mural = finalizeTexture(muralC, true, aniso, 1, 1);

  // 8. Golden Beach Sand (Ilha de Luanda)
  const [sandC, sandCtx] = makeCanvas(256, 256);
  sandCtx.fillStyle = '#DFC48D';
  sandCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const shade = 200 + Math.floor(Math.random() * 36);
    sandCtx.fillStyle = `rgb(${shade},${Math.floor(shade * 0.88)},${Math.floor(shade * 0.63)})`;
    sandCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const sand = finalizeTexture(sandC, true, aniso, 14, 14);

  // 9. Cobblestone / Calçada Portuguesa for Plazas & Alleys
  const [cobC, cobCtx] = makeCanvas(256, 256);
  cobCtx.fillStyle = '#6C6A67';
  cobCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    for (let x = 0; x < 256; x += 24) {
      const offset = (y / 24) % 2 === 0 ? 0 : 12;
      const v = 96 + Math.floor(Math.random() * 44);
      cobCtx.fillStyle = `rgb(${v},${v - 2},${v - 5})`;
      cobCtx.fillRect((x + offset) % 256, y + 1, 21, 21);
    }
  }
  const cobble = finalizeTexture(cobC, true, aniso, 10, 10);

  // 10. Soft Radial Contact Shadow Disc
  const [shadC, shadCtx] = makeCanvas(128, 128);
  const sGrad = shadCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sGrad.addColorStop(0, 'rgba(10, 12, 16, 0.58)');
  sGrad.addColorStop(0.6, 'rgba(10, 12, 16, 0.22)');
  sGrad.addColorStop(1, 'rgba(10, 12, 16, 0)');
  shadCtx.fillStyle = sGrad;
  shadCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(shadC, true, 1, 1, 1);
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  return {
    asphalt,
    sidewalk,
    redEarth,
    plasterBump,
    grass,
    roofTile,
    brick,
    concreteRoof,
    mural,
    sand,
    cobble,
    contactShadow,
    dispose: () => {
      asphalt.dispose();
      sidewalk.dispose();
      redEarth.dispose();
      plasterBump.dispose();
      grass.dispose();
      roofTile.dispose();
      brick.dispose();
      concreteRoof.dispose();
      mural.dispose();
      sand.dispose();
      cobble.dispose();
      contactShadow.dispose();
    },
  };
}

export function createSignTexture(title: string, bgHex = '#17191F', accentHex = '#F4C430'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#E8E5DC';
  ctx.font = 'bold 42px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), 256, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createNameTagSprite(
  name: string,
  role?: string,
  accentColor = '#F4C430'
): THREE.Sprite {
  const [c, ctx] = makeCanvas(384, 96);
  ctx.fillStyle = 'rgba(23, 25, 31, 0.88)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 360, 72, 14);
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.font = 'bold 28px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name, 192, role ? 42 : 56);
  if (role) {
    ctx.fillStyle = '#E8E5DC';
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(role, 192, 68);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.1, 0.52, 1);
  sprite.position.set(0, 2.28, 0);
  return sprite;
}

function drawCrown(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, fill = '#F4C430') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#17191F';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-28, 16);
  ctx.lineTo(-34, -14);
  ctx.lineTo(-14, 0);
  ctx.lineTo(0, -22);
  ctx.lineTo(14, 0);
  ctx.lineTo(34, -14);
  ctx.lineTo(28, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function createYoungFineArchTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  ctx.fillStyle = '#14161D';
  ctx.fillRect(0, 0, 1024, 256);

  // Yellow side distress flares matching reference banner
  ctx.fillStyle = '#F4C430';
  ctx.fillRect(0, 0, 74, 256);
  ctx.fillRect(950, 0, 74, 256);
  ctx.fillStyle = '#14161D';
  ctx.beginPath();
  ctx.moveTo(40, 0);
  ctx.lineTo(110, 256);
  ctx.lineTo(74, 256);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#F4C430';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 1004, 236);

  drawCrown(ctx, 512, 46, 0.95);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'italic 900 78px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('YOUNG FINE STREET', 512, 154);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createYoungFinePoleBannerTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 512);
  ctx.fillStyle = '#14161D';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#F4C430';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, 236, 492);

  drawCrown(ctx, 128, 170, 0.9);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'italic 900 44px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('YOUNG', 128, 255);
  ctx.fillStyle = '#F4C430';
  ctx.fillText('FINE', 128, 306);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createYoungFineGraffitiTexture(variant: 'portraits' | 'tag'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 384);
  if (variant === 'portraits') {
    const bg = ctx.createLinearGradient(0, 0, 512, 384);
    bg.addColorStop(0, '#222630');
    bg.addColorStop(0.55, '#3E363A');
    bg.addColorStop(1, '#D68928');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 384);

    // Spray splatter dots
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(244,196,48,0.22)' : 'rgba(232,229,220,0.12)';
      ctx.beginPath();
      ctx.arc((i * 73) % 512, (i * 47) % 384, 3 + (i % 7), 0, Math.PI * 2);
      ctx.fill();
    }

    // Two stylized artist portraits with sunglasses & cap/beanie
    for (const [px, py, scale, hatCol] of [
      [175, 195, 1.0, '#17191F'],
      [345, 210, 0.86, '#C8C4BA'],
    ] as const) {
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(scale, scale);
      ctx.fillStyle = '#2B211C';
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.fill();
      // Shoulders
      ctx.fillStyle = '#17191F';
      ctx.fillRect(-76, 60, 152, 120);
      // Cap/beanie
      ctx.fillStyle = hatCol;
      ctx.beginPath();
      ctx.arc(0, -34, 62, Math.PI, 0);
      ctx.fill();
      // Sunglasses
      ctx.fillStyle = '#0D0E12';
      ctx.strokeStyle = '#F4C430';
      ctx.lineWidth = 3;
      ctx.fillRect(-46, -16, 40, 24);
      ctx.strokeRect(-46, -16, 40, 24);
      ctx.fillRect(6, -16, 40, 24);
      ctx.strokeRect(6, -16, 40, 24);
      ctx.restore();
    }

    drawCrown(ctx, 256, 52, 0.75);
  } else {
    const bg = ctx.createLinearGradient(0, 0, 512, 384);
    bg.addColorStop(0, '#6B2FA0');
    bg.addColorStop(0.5, '#F4C430');
    bg.addColorStop(1, '#E05A47');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 384);

    ctx.fillStyle = 'rgba(23,25,31,0.58)';
    ctx.fillRect(18, 18, 476, 348);

    drawCrown(ctx, 256, 84, 1.15);
    ctx.font = 'italic 900 84px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#17191F';
    ctx.strokeText('YOUNG', 256, 194);
    ctx.fillStyle = '#F4C430';
    ctx.fillText('YOUNG', 256, 194);
    ctx.strokeText('FINE', 256, 286);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('FINE', 256, 286);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function drawYoungFineLedCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  trackTitle: string,
  artist: string,
  isPlaying: boolean,
  bgImage?: HTMLImageElement | null
) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#3B136B');
  grad.addColorStop(0.5, '#681996');
  grad.addColorStop(1, '#D88218');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Composite uploaded Young Fine videoclip / group frame when loaded
  if (bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = isPlaying ? 0.62 : 0.45;
    const scale = Math.max(w / bgImage.naturalWidth, h / bgImage.naturalHeight);
    const dw = bgImage.naturalWidth * scale;
    const dh = bgImage.naturalHeight * scale;
    ctx.drawImage(bgImage, (w - dw) * 0.5, (h - dh) * 0.42, dw, dh);
    ctx.restore();

    const vignette = ctx.createLinearGradient(0, 0, 0, h);
    vignette.addColorStop(0, 'rgba(20, 12, 34, 0.52)');
    vignette.addColorStop(0.55, 'rgba(24, 14, 42, 0.36)');
    vignette.addColorStop(1, 'rgba(14, 14, 22, 0.90)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
  }

  // Diagonal neon concert beams
  ctx.save();
  ctx.fillStyle = 'rgba(244, 196, 48, 0.20)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(w * 0.28, 0);
  ctx.lineTo(w * 0.44, 0);
  ctx.lineTo(w * 0.16, h);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, h);
  ctx.lineTo(w * 0.72, 0);
  ctx.lineTo(w * 0.56, 0);
  ctx.lineTo(w * 0.84, h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  drawCrown(ctx, w * 0.5, h * 0.19, 1.25);

  ctx.textAlign = 'center';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(15, 14, 22, 0.88)';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'italic 900 96px Outfit, sans-serif';
  ctx.strokeText('YOUNG FINE', w * 0.5, h * 0.44);
  ctx.fillText('YOUNG FINE', w * 0.5, h * 0.44);

  // Animated-style spectrum bars beside the title
  const barCount = 26;
  const barW = 14;
  const gap = 8;
  const startX = w * 0.5 - ((barCount * (barW + gap)) - gap) * 0.5;
  for (let i = 0; i < barCount; i++) {
    const amp = isPlaying ? 26 + ((i * 37) % 52) : 14 + ((i * 19) % 24);
    ctx.fillStyle = i % 2 === 0 ? '#F4C430' : '#39A879';
    ctx.fillRect(startX + i * (barW + gap), h * 0.69 - amp, barW, amp);
  }

  // Bottom live track & YouTube video ticker strip
  ctx.fillStyle = 'rgba(18, 16, 24, 0.88)';
  ctx.fillRect(48, h * 0.75, w - 96, h * 0.19);
  ctx.strokeStyle = isPlaying ? '#39A879' : '#F4C430';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, h * 0.75, w - 96, h * 0.19);

  ctx.fillStyle = isPlaying ? '#5CE0A8' : '#F4C430';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  const statusLabel = isPlaying ? `▶ VIDEOCLIPE & PALCO AO VIVO · ${artist}` : '▶ CLICA NO PALCO PARA VER O VÍDEO @YOUNGFINE';
  ctx.fillText(statusLabel, w * 0.5, h * 0.82);

  ctx.fillStyle = '#E8E5DC';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(trackTitle.slice(0, 50), w * 0.5, h * 0.89);
}

export function createBarSignTexture(title: string): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = '#2A1811';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#C95A42';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 144);

  ctx.fillStyle = '#F4C430';
  ctx.font = 'bold 48px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 68);

  // Stylized mustache silhouette matching Bar do Bigode screenshot
  ctx.fillStyle = '#121010';
  ctx.beginPath();
  ctx.ellipse(222, 114, 38, 15, -0.18, 0, Math.PI * 2);
  ctx.ellipse(290, 114, 38, 15, 0.18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

