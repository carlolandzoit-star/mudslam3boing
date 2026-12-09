import * as THREE from 'three';

/**
 * Generates clean, distortion-free UV coordinates for GLB meshes that were exported without TEXCOORD_0.
 * Supports: 'planarXZ', 'cylindricalY', 'cylindricalAuto', 'spherical', 'box'.
 */
export function ensureGeometryUVs(geometry, mode = 'box', scale = 1.0) {
  if (!geometry || !geometry.attributes?.position) return geometry;
  if (geometry.attributes.uv && geometry.attributes.uv.count === geometry.attributes.position.count) {
    return geometry;
  }

  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const sx = Math.max(0.0001, size.x);
  const sy = Math.max(0.0001, size.y);
  const sz = Math.max(0.0001, size.z);

  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const count = pos.count;
  const uvs = new Float32Array(count * 2);

  // Determine dominant axis for cylindricalAuto
  let cylAxis = 'y';
  if (mode === 'cylindricalAuto') {
    if (sx >= sy && sx >= sz) cylAxis = 'x';
    else if (sz >= sy && sz >= sx) cylAxis = 'z';
    else cylAxis = 'y';
  }

  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const lx = x - center.x;
    const ly = y - center.y;
    const lz = z - center.z;

    let u = 0;
    let v = 0;

    if (mode === 'planarXZ') {
      u = ((x - box.min.x) / sx) * scale;
      v = ((z - box.min.z) / sz) * scale;
    } else if (mode === 'cylindricalY' || (mode === 'cylindricalAuto' && cylAxis === 'y')) {
      u = (Math.atan2(lx, lz) / (Math.PI * 2) + 0.5) * scale;
      v = ((y - box.min.y) / sy) * scale;
    } else if (mode === 'cylindricalAuto' && cylAxis === 'x') {
      u = ((x - box.min.x) / sx) * scale;
      v = (Math.atan2(ly, lz) / (Math.PI * 2) + 0.5) * scale;
    } else if (mode === 'cylindricalAuto' && cylAxis === 'z') {
      u = ((z - box.min.z) / sz) * scale;
      v = (Math.atan2(ly, lx) / (Math.PI * 2) + 0.5) * scale;
    } else if (mode === 'spherical') {
      const len = Math.max(0.0001, Math.hypot(lx, ly, lz));
      u = (Math.atan2(lx, lz) / (Math.PI * 2) + 0.5) * scale;
      v = (Math.asin(THREE.MathUtils.clamp(ly / len, -1, 1)) / Math.PI + 0.5) * scale;
    } else {
      // Box / triplanar-style projection based on vertex normal
      const nx = norm ? Math.abs(norm.getX(i)) : 0;
      const ny = norm ? Math.abs(norm.getY(i)) : 1;
      const nz = norm ? Math.abs(norm.getZ(i)) : 0;
      if (ny >= nx && ny >= nz) {
        u = (x - box.min.x) * scale;
        v = (z - box.min.z) * scale;
      } else if (nx >= nz) {
        u = (z - box.min.z) * scale;
        v = (y - box.min.y) * scale;
      } else {
        u = (x - box.min.x) * scale;
        v = (y - box.min.y) * scale;
      }
    }

    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geometry;
}

/**
 * Deterministic PRNG so procedural textures are crisp and consistent across loads.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Converts a grayscale height canvas into a seamless tangent-space normal map CanvasTexture.
 */
export function heightCanvasToNormalTexture(heightCanvas, strength = 2.4, repeatX = 1, repeatY = 1, maxAniso = 8) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hData = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;

  const normCanvas = document.createElement('canvas');
  normCanvas.width = w;
  normCanvas.height = h;
  const nctx = normCanvas.getContext('2d');
  const nImg = nctx.createImageData(w, h);
  const nData = nImg.data;

  const sample = (px, py) => {
    const wx = ((px % w) + w) % w;
    const wy = ((py % h) + h) % h;
    return hData[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // 3x3 Sobel filter for smooth, artifact-free gradients
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * 0.25 * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * 0.25 * strength;
      const invLen = 1 / Math.hypot(dX, dY, 1);

      const idx = (y * w + x) * 4;
      nData[idx] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      nData[idx + 1] = Math.round((-dY * invLen * 0.5 + 0.5) * 255);
      nData[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      nData[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);

  const tex = new THREE.CanvasTexture(normCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Rich, dark, viscous wet espresso-chocolate mud PBR texture set (diffuse + normal + roughness).
 */
export function createWetMudPBR(maxAniso = 8) {
  const size = 1024;
  const rng = mulberry32(90210);

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dctx = diffCanvas.getContext('2d');

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = size;
  heightCanvas.height = size;
  const hctx = heightCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');

  // Deep dark wet chocolate-earth base (rich warm espresso brown — NEVER pale milk or yellow-ochre!)
  const baseGrad = dctx.createRadialGradient(size * 0.5, size * 0.5, 40, size * 0.5, size * 0.5, size * 0.65);
  baseGrad.addColorStop(0, '#32160b');
  baseGrad.addColorStop(0.55, '#220e06');
  baseGrad.addColorStop(1, '#140703');
  dctx.fillStyle = baseGrad;
  dctx.fillRect(0, 0, size, size);

  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Wet clay roughness baseline (~0.24) with liquid slick puddles (~0.05)
  rctx.fillStyle = '#3d3d3d';
  rctx.fillRect(0, 0, size, size);

  // Tile-safe helper draws at 9 wrapped offsets when near edge
  const drawWrapped = (ctx, x, y, r, drawFn) => {
    const oxs = [0];
    const oys = [0];
    if (x - r < 0) oxs.push(size);
    if (x + r > size) oxs.push(-size);
    if (y - r < 0) oys.push(size);
    if (y + r > size) oys.push(-size);
    for (const ox of oxs) {
      for (const oy of oys) {
        drawFn(ctx, x + ox, y + oy);
      }
    }
  };

  // Large churning mud mounds, swirling clay ribbons & slick water puddles
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 16 + rng() * 84;
    const kind = i % 7;
    const isPuddle = kind === 0 || kind === 1;
    const isRidge = kind === 2 || kind === 3;

    drawWrapped(dctx, x, y, r, (ctx, cx, cy) => {
      const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
      if (isPuddle) {
        g.addColorStop(0, 'rgba(12, 5, 2, 0.72)');
        g.addColorStop(0.65, 'rgba(20, 9, 3, 0.35)');
      } else if (isRidge) {
        g.addColorStop(0, 'rgba(68, 34, 14, 0.45)');
        g.addColorStop(0.55, 'rgba(46, 22, 9, 0.25)');
      } else {
        g.addColorStop(0, 'rgba(30, 14, 6, 0.5)');
      }
      g.addColorStop(1, 'rgba(26, 11, 4, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });

    drawWrapped(hctx, x, y, r, (ctx, cx, cy) => {
      const g = ctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
      if (isPuddle) {
        g.addColorStop(0, 'rgba(20, 20, 20, 0.58)');
        g.addColorStop(0.75, 'rgba(80, 80, 80, 0.18)');
      } else if (isRidge) {
        g.addColorStop(0, 'rgba(242, 242, 242, 0.52)');
        g.addColorStop(0.6, 'rgba(180, 180, 180, 0.22)');
      } else {
        g.addColorStop(0, 'rgba(65, 65, 65, 0.4)');
      }
      g.addColorStop(1, 'rgba(128, 128, 128, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });

    drawWrapped(rctx, x, y, r, (ctx, cx, cy) => {
      const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      if (isPuddle) {
        g.addColorStop(0, 'rgba(10, 10, 10, 0.92)');
        g.addColorStop(0.7, 'rgba(22, 22, 22, 0.55)');
      } else if (isRidge) {
        g.addColorStop(0, 'rgba(92, 92, 92, 0.52)');
      } else {
        g.addColorStop(0, 'rgba(32, 32, 32, 0.55)');
      }
      g.addColorStop(1, 'rgba(61, 61, 61, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Fine viscous swirl streaks & boot-churn ridges
  for (let i = 0; i < 160; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 18 + rng() * 55;
    const a0 = rng() * Math.PI * 2;
    const a1 = a0 + 0.8 + rng() * 1.6;
    const lw = 3 + rng() * 7;

    hctx.strokeStyle = i % 2 === 0 ? 'rgba(230,230,230,0.34)' : 'rgba(35,35,35,0.34)';
    hctx.lineWidth = lw;
    hctx.lineCap = 'round';
    hctx.beginPath();
    hctx.arc(x, y, rad, a0, a1);
    hctx.stroke();

    dctx.strokeStyle = i % 2 === 0 ? 'rgba(72,36,15,0.24)' : 'rgba(14,6,2,0.32)';
    dctx.lineWidth = lw;
    dctx.lineCap = 'round';
    dctx.beginPath();
    dctx.arc(x, y, rad, a0, a1);
    dctx.stroke();
  }

  // Fine organic mud pebbles / micro-bubbles for close-up crispness
  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1.5 + rng() * 4.5;
    hctx.fillStyle = rng() > 0.45 ? 'rgba(220,220,220,0.35)' : 'rgba(40,40,40,0.35)';
    hctx.beginPath();
    hctx.arc(x, y, r, 0, Math.PI * 2);
    hctx.fill();
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.2, 2.2);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const normalMap = heightCanvasToNormalTexture(heightCanvas, 3.8, 2.2, 2.2, maxAniso);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.2, 2.2);
  roughnessMap.anisotropy = maxAniso;

  return { map, normalMap, roughnessMap };
}

/**
 * Woven wrestling canvas rim with realistic dark mud scuffs & splatters near the pit edge.
 */
export function createRingCanvasPBR(maxAniso = 8) {
  const size = 512;
  const rng = mulberry32(1337);
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const ctx = diff.getContext('2d');

  const hCan = document.createElement('canvas');
  hCan.width = size;
  hCan.height = size;
  const hctx = hCan.getContext('2d');

  // Rich weathered slate-taupe athletic canvas (won't blow out to white under spots!)
  ctx.fillStyle = '#6c6864';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Canvas fabric weave
  for (let y = 0; y < size; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.055)';
    ctx.fillRect(0, y, size, 2);
    hctx.fillStyle = y % 8 === 0 ? 'rgba(175,175,175,0.4)' : 'rgba(95,95,95,0.4)';
    hctx.fillRect(0, y, size, 2);
  }
  for (let x = 0; x < size; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
    ctx.fillRect(x, 0, 2, size);
    hctx.fillStyle = x % 8 === 0 ? 'rgba(165,165,165,0.35)' : 'rgba(100,100,100,0.35)';
    hctx.fillRect(x, 0, 2, size);
  }

  // Mud scuffs, boot marks & splashed droplets across the canvas rim
  for (let i = 0; i < 140; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 4 + rng() * 28;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(42, 20, 8, 0.58)');
    g.addColorStop(0.55, 'rgba(54, 27, 12, 0.28)');
    g.addColorStop(1, 'rgba(42, 20, 8, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    hctx.fillStyle = 'rgba(210,210,210,0.22)';
    hctx.beginPath();
    hctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
    hctx.fill();
  }

  const map = new THREE.CanvasTexture(diff);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 1);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const normalMap = heightCanvasToNormalTexture(hCan, 1.5, 3, 1, maxAniso);
  return { map, normalMap };
}

/**
 * Dark rubberized ringside mats & polished concrete arena floor textures.
 */
export function createArenaFloorPBR(maxAniso = 8) {
  const size = 512;
  const rng = mulberry32(4242);
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const ctx = diff.getContext('2d');

  const hCan = document.createElement('canvas');
  hCan.width = size;
  hCan.height = size;
  const hctx = hCan.getContext('2d');

  ctx.fillStyle = '#0c0c14';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Subtle industrial concrete slabs & aggregate speckles
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  hctx.strokeStyle = '#383838';
  hctx.lineWidth = 3;
  for (let i = 0; i < size; i += 128) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
    hctx.beginPath(); hctx.moveTo(i, 0); hctx.lineTo(i, size); hctx.stroke();
    hctx.beginPath(); hctx.moveTo(0, i); hctx.lineTo(size, i); hctx.stroke();
  }

  for (let i = 0; i < 650; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 2 + rng() * 18;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.08)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(diff);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(6, 6);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const normalMap = heightCanvasToNormalTexture(hCan, 1.4, 6, 6, maxAniso);
  return { map, normalMap };
}

export function createRingsideMatPBR(maxAniso = 8) {
  const size = 512;
  const rng = mulberry32(8888);
  const diff = document.createElement('canvas');
  diff.width = size;
  diff.height = size;
  const ctx = diff.getContext('2d');

  const hCan = document.createElement('canvas');
  hCan.width = size;
  hCan.height = size;
  const hctx = hCan.getContext('2d');

  ctx.fillStyle = '#111626';
  ctx.fillRect(0, 0, size, size);
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Interlocking padded mat panels
  const tile = 128;
  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      ctx.fillStyle = ((x + y) / tile) % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 1.5, y + 1.5, tile - 3, tile - 3);

      hctx.strokeStyle = '#303030';
      hctx.lineWidth = 4;
      hctx.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
    }
  }

  // Rubber pebble texture + stray ringside mud splatters
  for (let i = 0; i < 450; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 3.5;
    hctx.fillStyle = rng() > 0.5 ? 'rgba(170,170,170,0.28)' : 'rgba(90,90,90,0.28)';
    hctx.fillRect(x, y, r, r);
  }
  for (let i = 0; i < 24; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 6 + rng() * 18;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(38, 18, 7, 0.5)');
    g.addColorStop(1, 'rgba(38, 18, 7, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(diff);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const normalMap = heightCanvasToNormalTexture(hCan, 1.8, 3, 3, maxAniso);
  return { map, normalMap };
}

/**
 * Bold PPV Championship Ring Apron Skirt texture.
 */
export function createApronBannerTexture(maxAniso = 8) {
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 256;
  const ctx = cv.getContext('2d');

  // Deep matte obsidian vinyl with dramatic crimson-gold PPV graphics
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#140c1c');
  bg.addColorStop(0.5, '#0a0710');
  bg.addColorStop(1, '#120810');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle fabric creases & vertical drapery shadows
  for (let x = 0; x < 1024; x += 32) {
    const g = ctx.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.28)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 32, 256);
  }

  // Crimson center banner ribbon + gold borders
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 48, 1024, 152);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 42, 1024, 9);
  ctx.fillRect(0, 198, 1024, 9);

  // Diagonal attitude stripes
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let x = -120; x < 1150; x += 90) {
    ctx.beginPath();
    ctx.moveTo(x, 48);
    ctx.lineTo(x + 36, 48);
    ctx.lineTo(x - 18, 200);
    ctx.lineTo(x - 54, 200);
    ctx.closePath();
    ctx.fill();
  }

  // Bold PPV branding text
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.85)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#fef08a';
  ctx.font = '900 72px Impact, Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MUD-SLAM CHAMPIONSHIP', 512, 122);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#450a0a';
  ctx.strokeText('MUD-SLAM CHAMPIONSHIP', 512, 122);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 24px Impact, Arial Black, sans-serif';
  ctx.fillText('★  TWO BROTHERS LIVE PPV  ★  NO MERCY MUD PIT  ★', 512, 174);
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Braided/taped wrestling rope PBR normal map.
 */
export function createRopeNormalMap(maxAniso = 8) {
  const size = 128;
  const hCan = document.createElement('canvas');
  hCan.width = size;
  hCan.height = size;
  const hctx = hCan.getContext('2d');
  hctx.fillStyle = '#808080';
  hctx.fillRect(0, 0, size, size);

  // Diagonal wrapped wrestling rope tape ridges
  for (let i = -size; i < size * 2; i += 16) {
    hctx.strokeStyle = '#d8d8d8';
    hctx.lineWidth = 5;
    hctx.beginPath();
    hctx.moveTo(i, 0);
    hctx.lineTo(i + size * 0.5, size);
    hctx.stroke();
    hctx.strokeStyle = '#404040';
    hctx.lineWidth = 3;
    hctx.beginPath();
    hctx.moveTo(i + 7, 0);
    hctx.lineTo(i + 7 + size * 0.5, size);
    hctx.stroke();
  }
  return heightCanvasToNormalTexture(hCan, 2.2, 12, 1, maxAniso);
}

/**
 * Soft-edged organic mud splatter decal texture for ring canvas rim & ringside.
 */
export function createMudSplatterDecalTexture(maxAniso = 8) {
  const size = 256;
  const rng = mulberry32(5511);
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d');

  // Central dark wet mud splat + radiating droplets
  const cx = size / 2;
  const cy = size / 2;
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2 + rng() * 0.25;
    const dist = rng() * 54;
    const r = 14 + rng() * 36;
    const x = cx + Math.cos(ang) * dist;
    const y = cy + Math.sin(ang) * dist;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(34, 15, 5, 0.92)');
    g.addColorStop(0.65, 'rgba(46, 22, 8, 0.72)');
    g.addColorStop(1, 'rgba(34, 15, 5, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 36; i++) {
    const ang = rng() * Math.PI * 2;
    const dist = 48 + rng() * 68;
    const r = 3 + rng() * 10;
    ctx.fillStyle = 'rgba(36, 16, 6, 0.85)';
    ctx.beginPath();
    ctx.ellipse(
      cx + Math.cos(ang) * dist,
      cy + Math.sin(ang) * dist,
      r * 1.4,
      r * 0.75,
      ang,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Shared procedural normal maps for fighters (fabric weave, leather boots, silky hair, skin micro-contour).
 */
let _sharedFighterMaps = null;
export function getSharedFighterMaps(maxAniso = 8) {
  if (_sharedFighterMaps) return _sharedFighterMaps;
  const rng = mulberry32(777);

  // 1. Athletic satin fabric weave normal map
  const fabH = document.createElement('canvas');
  fabH.width = 256;
  fabH.height = 256;
  const fctx = fabH.getContext('2d');
  fctx.fillStyle = '#808080';
  fctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    fctx.fillStyle = y % 8 === 0 ? '#a8a8a8' : '#646464';
    fctx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 4) {
    fctx.fillStyle = x % 8 === 0 ? 'rgba(180,180,180,0.5)' : 'rgba(90,90,90,0.5)';
    fctx.fillRect(x, 0, 2, 256);
  }
  // Athletic stitching seams
  fctx.strokeStyle = '#383838';
  fctx.lineWidth = 3;
  fctx.strokeRect(8, 8, 240, 240);
  const fabricNormal = heightCanvasToNormalTexture(fabH, 1.4, 2, 2, maxAniso);

  // 2. Silky hair strand normal map
  const hairH = document.createElement('canvas');
  hairH.width = 256;
  hairH.height = 256;
  const hrctx = hairH.getContext('2d');
  hrctx.fillStyle = '#808080';
  hrctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 3) {
    const v = Math.round(95 + rng() * 115);
    hrctx.fillStyle = `rgb(${v},${v},${v})`;
    hrctx.fillRect(x, 0, 2, 256);
  }
  const hairNormal = heightCanvasToNormalTexture(hairH, 2.2, 2, 1, maxAniso);

  // 3. Stitched leather boot normal map
  const bootH = document.createElement('canvas');
  bootH.width = 256;
  bootH.height = 256;
  const bctx = bootH.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    const v = rng() > 0.5 ? 162 : 98;
    bctx.fillStyle = `rgba(${v},${v},${v},0.45)`;
    bctx.beginPath();
    bctx.arc(rng() * 256, rng() * 256, 1.5 + rng() * 3, 0, Math.PI * 2);
    bctx.fill();
  }
  // Center lace ridges
  bctx.strokeStyle = '#ececec';
  bctx.lineWidth = 6;
  for (let y = 24; y < 232; y += 22) {
    bctx.beginPath();
    bctx.moveTo(92, y); bctx.lineTo(164, y + 16);
    bctx.moveTo(164, y); bctx.lineTo(92, y + 16);
    bctx.stroke();
  }
  const bootNormal = heightCanvasToNormalTexture(bootH, 2.4, 1, 1, maxAniso);

  // 4. Subtle skin micro-grain + athletic contour normal & sweat roughness map
  const skinH = document.createElement('canvas');
  skinH.width = 256;
  skinH.height = 256;
  const sctx = skinH.getContext('2d');
  sctx.fillStyle = '#808080';
  sctx.fillRect(0, 0, 256, 256);
  // Soft vertical muscle/limb contour highlights + micro texture
  const sg = sctx.createLinearGradient(0, 0, 256, 0);
  sg.addColorStop(0, 'rgba(95,95,95,0.45)');
  sg.addColorStop(0.25, 'rgba(155,155,155,0.45)');
  sg.addColorStop(0.5, 'rgba(120,120,120,0.45)');
  sg.addColorStop(0.75, 'rgba(155,155,155,0.45)');
  sg.addColorStop(1, 'rgba(95,95,95,0.45)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    const v = rng() > 0.5 ? 148 : 110;
    sctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
    sctx.fillRect(rng() * 256, rng() * 256, 2, 2);
  }
  const skinNormal = heightCanvasToNormalTexture(skinH, 0.65, 1, 1, maxAniso);

  // 5. Progressive mud-splatter overlay canvas texture (for fighter skin & gear!)
  const mudSp = document.createElement('canvas');
  mudSp.width = 256;
  mudSp.height = 256;
  const mctx = mudSp.getContext('2d');
  mctx.fillStyle = '#ffffff';
  mctx.fillRect(0, 0, 256, 256);
  // Subtle athletic skin tonal variation (warmer highlight center, softer shadow crease)
  const toneG = mctx.createLinearGradient(0, 0, 0, 256);
  toneG.addColorStop(0, '#fff7f2');
  toneG.addColorStop(0.5, '#ffffff');
  toneG.addColorStop(1, '#ede0d8');
  mctx.fillStyle = toneG;
  mctx.fillRect(0, 0, 256, 256);
  const skinBaseTex = new THREE.CanvasTexture(mudSp);
  skinBaseTex.wrapS = THREE.RepeatWrapping;
  skinBaseTex.wrapT = THREE.RepeatWrapping;
  skinBaseTex.colorSpace = THREE.SRGBColorSpace;

  _sharedFighterMaps = { fabricNormal, hairNormal, bootNormal, skinNormal, skinBaseTex };
  return _sharedFighterMaps;
}

/**
 * Creates a crisp PPV stadium crowd sign texture.
 */
function makeCrowdSignTexture(text, bgColor, textColor, accentColor) {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 256, 128);
  ctx.lineWidth = 10;
  ctx.strokeStyle = accentColor;
  ctx.strokeRect(5, 5, 246, 118);

  ctx.fillStyle = textColor;
  ctx.font = '900 44px Impact, Arial Black, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 66);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Replaces the bright Lego-block crowd from arena.glb with a packed, moody, animated
 * ~480-person InstancedMesh PPV stadium crowd, glowing phone lights, wrestling signs,
 * ringside steel barricades, and dark stadium architecture!
 */
export function buildStadiumCrowdAndBarricades(scene, maxAniso = 8) {
  const rng = mulberry32(20261205);
  const root = new THREE.Group();
  root.name = 'UpgradedStadiumCrowd';

  // 1. Ringside steel guardrails / barricades framing the ring mat
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x1b1e28,
    roughness: 0.42,
    metalness: 0.78,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x0f1118,
    roughness: 0.75,
    metalness: 0.1,
  });

  const addBarricadeSide = (x, z, len, rotY) => {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    grp.rotation.y = rotY;
    // Padded dark barrier wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 0.92, 0.14), padMat);
    wall.position.y = 0.46;
    wall.receiveShadow = true;
    grp.add(wall);
    // Steel top rail bar
    const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, len, 8), railMat);
    topRail.rotation.z = Math.PI / 2;
    topRail.position.y = 0.96;
    grp.add(topRail);
    // Vertical steel stanchions
    const posts = Math.max(2, Math.floor(len / 1.8));
    for (let i = 0; i <= posts; i++) {
      const px = -len / 2 + (i / posts) * len;
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.96, 0.18), railMat);
      st.position.set(px, 0.48, 0);
      grp.add(st);
    }
    root.add(grp);
  };

  // West, East, and split North barricades (leaving aisle clear for StageRamp!)
  addBarricadeSide(-7.1, 0.0, 14.4, Math.PI / 2);
  addBarricadeSide(7.1, 0.0, 14.4, Math.PI / 2);
  addBarricadeSide(-4.45, -7.2, 5.4, 0);
  addBarricadeSide(4.45, -7.2, 5.4, 0);

  // Subtle LED accent strips along bleacher risers for realistic PPV stadium depth
  const riserRedMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xdc2626).multiplyScalar(0.85),
    toneMapped: false,
  });
  const riserCyanMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x0891b2).multiplyScalar(0.85),
    toneMapped: false,
  });
  for (let tier = 0; tier < 4; tier++) {
    const y = 0.68 + tier * 0.65;
    const xOff = 9.9 + tier * 1.15;
    const stripW = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 15.8), riserRedMat);
    stripW.position.set(-xOff, y, 0);
    root.add(stripW);

    const stripE = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 15.8), riserCyanMat);
    stripE.position.set(xOff, y, 0);
    root.add(stripE);
  }

  // Dark upper arena backdrop wall ring so bleachers fade smoothly into a real enclosed stadium
  const stadiumWallMat = new THREE.MeshStandardMaterial({
    color: 0x06060d,
    roughness: 0.92,
    metalness: 0.1,
    side: THREE.BackSide,
  });
  const wallCyl = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 16, 32, 1, true), stadiumWallMat);
  wallCyl.position.y = 7.5;
  root.add(wallCyl);

  // 2. Collect realistic packed crowd seats across West, East, North-Left & North-Right tiers (plus 2 extra upper rows!)
  const seats = [];
  // West & East bleachers (6 tiers deep: 4 original + 2 shadowed upper tiers)
  for (const side of [-1, 1]) {
    for (let tier = 0; tier < 6; tier++) {
      const baseX = side * (10.35 + tier * 1.15);
      const baseY = 0.72 + tier * 0.65;
      const count = 20;
      for (let i = 0; i < count; i++) {
        const z = -7.4 + (i / (count - 1)) * 14.8 + (rng() - 0.5) * 0.28;
        const x = baseX + (rng() - 0.5) * 0.24;
        const rotY = side < 0 ? Math.PI / 2 + (rng() - 0.5) * 0.3 : -Math.PI / 2 + (rng() - 0.5) * 0.3;
        seats.push({ x, y: baseY, z, rotY, tier });
      }
    }
  }
  // North-Left & North-Right bleachers
  for (const side of [-1, 1]) {
    for (let tier = 0; tier < 6; tier++) {
      const baseZ = -(10.05 + tier * 1.15);
      const baseY = 0.72 + tier * 0.65;
      const count = 10;
      for (let i = 0; i < count; i++) {
        const x = side * (4.55 + (i / (count - 1)) * 5.8) + (rng() - 0.5) * 0.25;
        const z = baseZ + (rng() - 0.5) * 0.24;
        const rotY = (rng() - 0.5) * 0.35;
        seats.push({ x, y: baseY, z, rotY, tier });
      }
    }
  }

  // Also add front-row ringside fans right behind the steel barricades!
  for (const side of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const z = -6.4 + (i / 15) * 12.8 + (rng() - 0.5) * 0.2;
      const x = side * (7.55 + rng() * 0.35);
      seats.push({ x, y: 0.04, z, rotY: side < 0 ? Math.PI / 2 : -Math.PI / 2, tier: -1 });
    }
  }

  const totalFans = seats.length;

  // Sculpted humanoid torso & head geometries (organic silhouettes, NOT boxy Lego bricks!)
  const torsoGeo = new THREE.CapsuleGeometry(0.17, 0.34, 4, 8);
  torsoGeo.scale(1.22, 1.0, 0.72);
  const headGeo = new THREE.SphereGeometry(0.125, 10, 8);
  const armGeo = new THREE.CapsuleGeometry(0.045, 0.28, 3, 6);

  const torsoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.04,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.02,
  });

  const torsoInst = new THREE.InstancedMesh(torsoGeo, torsoMat, totalFans);
  const headInst = new THREE.InstancedMesh(headGeo, headMat, totalFans);
  const armLInst = new THREE.InstancedMesh(armGeo, torsoMat, totalFans);
  const armRInst = new THREE.InstancedMesh(armGeo, torsoMat, totalFans);

  // Realistic moody arena-audience clothing colors (rich dark concert/PPV tones clearly legible under stadium wash)
  const shirtPalette = [
    0x2a2b3d, 0x343b54, 0x452230, 0x223947, 0x3d3326,
    0x592434, 0x2a3e63, 0x3b3532, 0x4a3154, 0x2a423a,
    0x692630, 0x523c22, 0x383842, 0x2d2847,
  ];
  const skinPalette = [0xc29274, 0xa87659, 0x855842, 0xd4a688, 0x99694e, 0x6b4534];

  const fanMeta = [];
  const tmpColor = new THREE.Color();
  const dummy = new THREE.Object3D();

  for (let i = 0; i < totalFans; i++) {
    const s = seats[i];
    const scaleY = 0.88 + rng() * 0.26;
    const scaleX = 0.86 + rng() * 0.26;
    const phase = rng() * Math.PI * 2;
    const speed = 2.4 + rng() * 2.4;
    const cheery = rng() > 0.42; // 58% cheer with raised arms
    const depthFade = Math.max(0.42, 0.96 - Math.max(0, s.tier) * 0.09);

    tmpColor.setHex(shirtPalette[Math.floor(rng() * shirtPalette.length)]).multiplyScalar(depthFade);
    torsoInst.setColorAt(i, tmpColor);
    armLInst.setColorAt(i, tmpColor);
    armRInst.setColorAt(i, tmpColor);

    tmpColor.setHex(skinPalette[Math.floor(rng() * skinPalette.length)]).multiplyScalar(depthFade * 0.88);
    headInst.setColorAt(i, tmpColor);

    fanMeta.push({ ...s, scaleX, scaleY, phase, speed, cheery });

    // Initial placement
    dummy.position.set(s.x, s.y + 0.56 * scaleY, s.z);
    dummy.rotation.set(0, s.rotY, 0);
    dummy.scale.set(scaleX, scaleY, scaleX);
    dummy.updateMatrix();
    torsoInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(s.x, s.y + 0.96 * scaleY, s.z);
    dummy.scale.setScalar(scaleX * 0.95);
    dummy.updateMatrix();
    headInst.setMatrixAt(i, dummy.matrix);
  }

  torsoInst.instanceColor.needsUpdate = true;
  headInst.instanceColor.needsUpdate = true;
  armLInst.instanceColor.needsUpdate = true;
  armRInst.instanceColor.needsUpdate = true;
  root.add(torsoInst, headInst, armLInst, armRInst);

  // 3. Wrestling PPV Crowd Signs held up by excited fans!
  const signDefs = [
    ['MUD SLAM!', '#dc2626', '#fef08a', '#facc15'],
    ['FINISH HER!', '#18181b', '#facc15', '#ef4444'],
    ['TWO BROS!', '#1d4ed8', '#ffffff', '#38bdf8'],
    ['SPLASH!', '#4c1d95', '#f0abfc', '#facc15'],
    ['NO MERCY!', '#7f1d1d', '#fde047', '#ffffff'],
    ['MUD QUEEN!', '#0f172a', '#fbbf24', '#d97706'],
    ['OH YEAH!', '#14532d', '#bbf7d0', '#4ade80'],
    ['SLAP CITY!', '#831843', '#fbcfe8', '#f472b6'],
  ];
  const signs = [];
  const signGeo = new THREE.PlaneGeometry(0.95, 0.48);
  for (let i = 0; i < 12; i++) {
    const def = signDefs[i % signDefs.length];
    const seat = seats[Math.floor(rng() * Math.min(seats.length, 260))];
    const tex = makeCrowdSignTexture(...def);
    tex.anisotropy = maxAniso;
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.72,
      metalness: 0.05,
      emissive: new THREE.Color(def[2]),
      emissiveIntensity: 0.08,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(signGeo, mat);
    mesh.position.set(seat.x, seat.y + 1.48, seat.z);
    mesh.rotation.y = seat.rotY;
    root.add(mesh);
    signs.push({
      mesh,
      baseY: seat.y + 1.48,
      phase: rng() * Math.PI * 2,
      speed: 2.2 + rng() * 1.8,
    });
  }

  // 4. Scattered dim glowing smartphone screens in the crowd
  const phoneGeo = new THREE.PlaneGeometry(0.08, 0.13);
  const phoneMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xc8e4ff).multiplyScalar(1.35),
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const phoneCount = 34;
  const phoneInst = new THREE.InstancedMesh(phoneGeo, phoneMat, phoneCount);
  for (let i = 0; i < phoneCount; i++) {
    const s = seats[Math.floor(rng() * seats.length)];
    dummy.position.set(s.x, s.y + 1.12, s.z);
    dummy.rotation.set(0, s.rotY, (rng() - 0.5) * 0.25);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    phoneInst.setMatrixAt(i, dummy.matrix);
  }
  root.add(phoneInst);

  scene.add(root);

  // Reusable math objects for zero-GC crowd animation
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const euler = new THREE.Euler();

  let frameSkip = 0;
  return {
    group: root,
    update(elapsed, hypeLevel = 0) {
      // Update crowd bobbing at ~30Hz for silky performance even on Android WebView
      frameSkip = (frameSkip + 1) % 2;
      if (frameSkip !== 0) return;

      const energy = 1.0 + hypeLevel * 1.4;
      for (let i = 0; i < totalFans; i++) {
        const f = fanMeta[i];
        const bounce = Math.abs(Math.sin(elapsed * f.speed * energy + f.phase)) * (0.045 + hypeLevel * 0.08);
        const sway = Math.sin(elapsed * f.speed * 0.5 + f.phase) * 0.05;

        // Torso
        pos.set(f.x, f.y + 0.56 * f.scaleY + bounce, f.z);
        euler.set(0, f.rotY, sway);
        quat.setFromEuler(euler);
        scl.set(f.scaleX, f.scaleY, f.scaleX);
        mat4.compose(pos, quat, scl);
        torsoInst.setMatrixAt(i, mat4);

        // Head
        pos.set(f.x, f.y + 0.96 * f.scaleY + bounce * 1.15, f.z);
        scl.set(f.scaleX * 0.95, f.scaleX * 0.95, f.scaleX * 0.95);
        mat4.compose(pos, quat, scl);
        headInst.setMatrixAt(i, mat4);

        // Arms (cheering fans wave arms up in the air!)
        const raise = f.cheery ? 0.28 + Math.sin(elapsed * (f.speed * 1.35) + f.phase) * 0.14 : -0.05;
        const armY = f.y + (f.cheery ? 0.88 : 0.58) * f.scaleY + bounce;
        const cosR = Math.cos(f.rotY);
        const sinR = Math.sin(f.rotY);
        const off = 0.23 * f.scaleX;

        pos.set(f.x + cosR * off, armY + (f.cheery ? raise * 0.25 : 0), f.z - sinR * off);
        euler.set(0, f.rotY, f.cheery ? -0.35 - raise * 0.5 : 0.12);
        quat.setFromEuler(euler);
        scl.set(f.scaleX, f.scaleY, f.scaleX);
        mat4.compose(pos, quat, scl);
        armLInst.setMatrixAt(i, mat4);

        pos.set(f.x - cosR * off, armY + (f.cheery ? raise * 0.25 : 0), f.z + sinR * off);
        euler.set(0, f.rotY, f.cheery ? 0.35 + raise * 0.5 : -0.12);
        quat.setFromEuler(euler);
        mat4.compose(pos, quat, scl);
        armRInst.setMatrixAt(i, mat4);
      }
      torsoInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
      armLInst.instanceMatrix.needsUpdate = true;
      armRInst.instanceMatrix.needsUpdate = true;

      for (const s of signs) {
        s.mesh.position.y = s.baseY + Math.sin(elapsed * s.speed * energy + s.phase) * (0.07 + hypeLevel * 0.08);
        s.mesh.rotation.z = Math.sin(elapsed * s.speed * 0.8 + s.phase) * 0.12;
      }
    },
  };
}

/**
 * Filmic PPV Broadcast Color-Grading, Contrast & Subtle Vignette ShaderPass.
 */
export const BroadcastGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.12 },
    uVignette: { value: 0.26 },
    uHitFlash: { value: 0.0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uVignette;
    uniform float uHitFlash;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Subtle S-curve broadcast contrast around mid-gray
      col = (col - 0.5) * uContrast + 0.5;
      col = max(col, 0.0);

      // Vibrance / saturation pop without blowing highlights
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Subtle cool shadow / warm highlight split-tone for televised PPV look
      vec3 shadowTint = vec3(0.95, 0.96, 1.04);
      vec3 highTint = vec3(1.03, 1.0, 0.97);
      col *= mix(shadowTint, highTint, smoothstep(0.15, 0.85, luma));

      // Impact flash punch (very brief warm adrenaline pulse on heavy slams/finishers)
      col += vec3(0.16, 0.12, 0.06) * uHitFlash;

      // Soft broadcast lens vignette focusing attention on the mud ring
      vec2 centered = (vUv - 0.5) * vec2(1.18, 1.0);
      float vig = 1.0 - dot(centered, centered) * uVignette * 1.4;
      col *= clamp(vig, 0.55, 1.0);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), texel.a);
    }
  `,
};
