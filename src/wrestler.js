import * as THREE from 'three';
import { ensureGeometryUVs, getSharedFighterMaps } from './graphicsUpgrade.js';

const MUD_COLOR = new THREE.Color(0x261206);

function hexToCss(hex) {
  return `#${new THREE.Color(hex).getHexString()}`;
}

function makeGearTexture(primaryHex, accentHex, pattern = 'stripes') {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');

  const baseCol = new THREE.Color(primaryHex);
  const darkCol = baseCol.clone().multiplyScalar(0.55);
  const c1 = hexToCss(primaryHex);
  const cDark = `#${darkCol.getHexString()}`;
  const c2 = hexToCss(accentHex);

  // Rich satin athletic gradient with contoured shadow depth
  const grad = ctx.createLinearGradient(0, 0, S, S);
  grad.addColorStop(0, c1);
  grad.addColorStop(0.55, c1);
  grad.addColorStop(1, cDark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Subtle athletic fabric micro-weave & athletic panel seams
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = 0; y < S; y += 8) {
    ctx.fillRect(0, y, S, 2);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (let x = 0; x < S; x += 12) {
    ctx.fillRect(x, 0, 2, S);
  }

  // Fighter-specific bold wrestling motif
  ctx.strokeStyle = c2;
  ctx.fillStyle = c2;
  ctx.lineWidth = 14;

  if (pattern === 'flames') {
    for (let x = 0; x < S; x += 86) {
      ctx.beginPath();
      ctx.moveTo(x, S);
      ctx.quadraticCurveTo(x + 22, 320, x + 43, 220);
      ctx.quadraticCurveTo(x + 64, 330, x + 86, S);
      ctx.closePath();
      ctx.globalAlpha = 0.82;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'lightning') {
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = 12;
    for (let i = 0; i < 4; i++) {
      const ox = i * 128 + 26;
      ctx.beginPath();
      ctx.moveTo(ox, 0);
      ctx.lineTo(ox + 52, 170);
      ctx.lineTo(ox + 12, 194);
      ctx.lineTo(ox + 68, S);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'royal') {
    // Royal diamond filigree & gold studs
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 5;
    for (let y = 0; y < S; y += 64) {
      for (let x = 0; x < S; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x + 32, y + 6);
        ctx.lineTo(x + 58, y + 32);
        ctx.lineTo(x + 32, y + 58);
        ctx.lineTo(x + 6, y + 32);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + 32, y + 32, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'venom') {
    // Diagonal claw slash stripes
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 16;
    for (let i = -S; i < S * 2; i += 84) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 220, S);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else {
    // Classic Attitude-era chevron trim + metallic stitch bands
    ctx.globalAlpha = 0.82;
    ctx.lineWidth = 14;
    for (let y = 48; y < S; y += 110) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(S / 2, y + 52);
      ctx.lineTo(S, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Crisp metallic edge piping & contrast seam
  ctx.strokeStyle = c2;
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, S - 28, S - 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeHairTexture(hairHex) {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  const base = new THREE.Color(hairHex);
  const lighter = base.clone().lerp(new THREE.Color(0xfff4e0), 0.38);
  const darker = base.clone().multiplyScalar(0.52);

  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, S, S);

  // Layered multi-tone hair strand streaks
  for (let x = 0; x < S; x += 3) {
    ctx.fillStyle = x % 6 === 0 ? `#${lighter.getHexString()}` : `#${darker.getHexString()}`;
    ctx.globalAlpha = x % 9 === 0 ? 0.48 : 0.28;
    ctx.fillRect(x, 0, 2, S);
  }
  // Root darkening + silky anisotropic highlight band
  ctx.globalAlpha = 1;
  const rootG = ctx.createLinearGradient(0, 0, 0, S);
  rootG.addColorStop(0, 'rgba(0,0,0,0.28)');
  rootG.addColorStop(0.28, 'rgba(255,255,255,0)');
  rootG.addColorStop(0.46, 'rgba(255,255,255,0.24)');
  rootG.addColorStop(0.62, 'rgba(255,255,255,0)');
  rootG.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = rootG;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeBootTexture(bootHex, accentHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = hexToCss(bootHex);
  ctx.fillRect(0, 0, 256, 512);

  // Leather panel shading & cuff trim
  const panelG = ctx.createLinearGradient(0, 0, 256, 0);
  panelG.addColorStop(0, 'rgba(0,0,0,0.25)');
  panelG.addColorStop(0.5, 'rgba(255,255,255,0.06)');
  panelG.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = panelG;
  ctx.fillRect(0, 0, 256, 512);

  // Top & ankle accent cuff stripes
  ctx.fillStyle = hexToCss(accentHex);
  ctx.fillRect(0, 12, 256, 18);
  ctx.fillRect(0, 446, 256, 14);

  // Crossed wrestling boot laces down the front tongue
  ctx.strokeStyle = hexToCss(accentHex);
  ctx.lineWidth = 7;
  for (let y = 56; y < 430; y += 40) {
    ctx.beginPath();
    ctx.moveTo(94, y);
    ctx.lineTo(162, y + 28);
    ctx.moveTo(162, y);
    ctx.lineTo(94, y + 28);
    ctx.stroke();

    // Metallic lace eyelets
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(88, y, 5.5, 0, Math.PI * 2);
    ctx.arc(168, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeContactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(6, 3, 2, 0.72)');
  g.addColorStop(0.55, 'rgba(10, 5, 3, 0.36)');
  g.addColorStop(1, 'rgba(10, 5, 3, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const CONTACT_SHADOW_TEX = makeContactShadowTexture();

// Printed iconic glossy LEGO Minifig face texture (wraps around CylinderGeometry with face centered at +Z)
function makeLegoFaceTexture(skinHex = 0xffd428, lipHex = 0xdc2626) {
  const W = 512;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');

  // Blend fighter skin with iconic classic LEGO Minifig bright yellow so every fighter looks unmistakably LEGO!
  const legoBase = new THREE.Color(skinHex).lerp(new THREE.Color(0xffd428), 0.62);
  ctx.fillStyle = `#${legoBase.getHexString()}`;
  ctx.fillRect(0, 0, W, H);

  // Subtle top/bottom cylindrical plastic sheen gradient
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,255,255,0.22)');
  grad.addColorStop(0.2, 'rgba(255,255,255,0)');
  grad.addColorStop(0.85, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // CylinderGeometry default UV places u=0.5 at +Z (front face)
  const cx = W * 0.5;
  const cy = H * 0.50;

  // Classic LEGO bold fighting eyebrows
  ctx.strokeStyle = '#111116';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 54, cy - 34);
  ctx.lineTo(cx - 20, cy - 26);
  ctx.moveTo(cx + 54, cy - 34);
  ctx.lineTo(cx + 20, cy - 26);
  ctx.stroke();

  // Classic glossy black oval LEGO eyes with crisp white sparkle catchlights
  for (const sx of [-35, 35]) {
    ctx.fillStyle = '#0c0c12';
    ctx.beginPath();
    ctx.ellipse(cx + sx, cy - 6, 13.5, 16.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Upper-left white plastic glint
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + sx - 4.5, cy - 12, 4.8, 0, Math.PI * 2);
    ctx.fill();
    // Lower-right tiny twinkle
    ctx.beginPath();
    ctx.arc(cx + sx + 4, cy + 1, 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft rosy LEGO cheek blushes
  ctx.fillStyle = 'rgba(244, 114, 182, 0.32)';
  ctx.beginPath();
  ctx.ellipse(cx - 56, cy + 14, 11, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(cx + 56, cy + 14, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Confident classic LEGO wrestling grin with white teeth + fighter lip tint
  ctx.strokeStyle = '#0c0c12';
  ctx.lineWidth = 6.5;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy + 28);
  ctx.quadraticCurveTo(cx, cy + 56, cx + 32, cy + 28);
  ctx.quadraticCurveTo(cx, cy + 36, cx - 32, cy + 28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle lip outline
  ctx.strokeStyle = hexToCss(lipHex ?? 0xdc2626);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 28, cy + 40);
  ctx.quadraticCurveTo(cx, cy + 56, cx + 28, cy + 40);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Tapered classic LEGO Minifig trapezoid torso geometry (extruded & beveled!)
function makeLegoTorsoGeo() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.168, 0.01);
  shape.lineTo(0.168, 0.01);
  shape.lineTo(0.128, 0.39);
  shape.lineTo(-0.128, 0.39);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.168,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.084);
  geo.computeVertexNormals();
  return geo;
}

const SHARED_LEGO_TORSO_GEO = makeLegoTorsoGeo();

export class Wrestler {
  constructor(gltfScene, config) {
    this.id = config.id;
    this.name = config.name;
    this.isPlayer = Boolean(config.isPlayer);
    this.ringY = config.ringY ?? 1.03;

    this.group = new THREE.Group();
    this.model = gltfScene;
    this.group.add(this.model);

    // Upgrade meshes to MeshPhysicalMaterial so skin, satin gear, hair, and wet mud look lush under arena spotlights
    this.materials = [];
    this.skinMats = [];
    this.gear1Mats = [];
    this.gear2Mats = [];
    this.bootMats = [];
    this.hairMats = [];
    this.eyeMats = [];
    this.lipMats = [];
    this.tapeMats = [];

    const fighterMaps = getSharedFighterMaps(8);
    this.model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const oname = (obj.name || '').toLowerCase();
        // Generate real UV coordinates for every GLB mesh so gear patterns, laces, hair & normal maps actually render!
        const uvMode = oname.includes('head') || oname.includes('hand') || oname.includes('shoulder')
          ? 'spherical'
          : 'cylindricalAuto';
        ensureGeometryUVs(obj.geometry, uvMode, 1.0);

        if (obj.material) {
          const src = obj.material;
          const mname = (src.name || '').toLowerCase();
          const isSkin = mname.includes('skin');
          const isGear1 = mname.includes('gearprimary');
          const isGear2 = mname.includes('gearaccent');
          const isBoots = mname.includes('boots');
          const isHair = mname.includes('hair');
          const isEye = mname.includes('eye') && !mname.includes('white');
          const isLips = mname.includes('lips');
          const isTape = mname.includes('tape');

          const mat = new THREE.MeshPhysicalMaterial({
            name: src.name,
            color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
            map: isSkin ? fighterMaps.skinBaseTex : null,
            normalMap: isGear1 || isGear2
              ? fighterMaps.fabricNormal
              : isBoots
                ? fighterMaps.bootNormal
                : isHair
                  ? fighterMaps.hairNormal
                  : isSkin
                    ? fighterMaps.skinNormal
                    : null,
            normalScale: isHair
              ? new THREE.Vector2(0.85, 0.85)
              : isBoots
                ? new THREE.Vector2(0.8, 0.8)
                : isGear1 || isGear2
                  ? new THREE.Vector2(0.65, 0.65)
                  : new THREE.Vector2(0.35, 0.35),
            roughness: isGear1 || isGear2 ? 0.30 : isBoots ? 0.34 : isSkin ? 0.44 : isHair ? 0.36 : isEye ? 0.06 : isLips ? 0.18 : 0.52,
            metalness: isGear2 ? 0.68 : isGear1 ? 0.22 : isBoots ? 0.16 : 0.02,
            clearcoat: isGear1 || isGear2 ? 0.55 : isEye || isLips ? 0.92 : isSkin ? 0.18 : isHair ? 0.32 : 0.12,
            clearcoatRoughness: isEye || isLips ? 0.06 : isSkin ? 0.32 : 0.24,
            sheen: isSkin ? 0.38 : isGear1 ? 0.30 : isHair ? 0.35 : 0,
            sheenRoughness: isSkin ? 0.68 : 0.48,
            sheenColor: isSkin ? new THREE.Color(0xffbfa0) : new THREE.Color(0xffffff),
            envMapIntensity: isGear2 ? 1.25 : isGear1 ? 0.95 : isEye ? 1.3 : isSkin ? 0.68 : 0.85,
          });
          obj.material = mat;

          const entry = {
            mat,
            baseColor: mat.color.clone(),
            baseRoughness: mat.roughness,
            baseClearcoat: mat.clearcoat,
            skipMud: isEye || mname.includes('eyewhite') || isLips,
          };
          this.materials.push(entry);

          if (isSkin) this.skinMats.push(entry);
          else if (isGear1) this.gear1Mats.push(entry);
          else if (isGear2) this.gear2Mats.push(entry);
          else if (isBoots) this.bootMats.push(entry);
          else if (isHair) this.hairMats.push(entry);
          else if (isEye) this.eyeMats.push(entry);
          else if (isLips) this.lipMats.push(entry);
          else if (isTape) this.tapeMats.push(entry);
        }
      }
    });

    // Lookup articulated joint pivots & toggleable base parts exported from Blender
    this.joints = {
      pelvis: this._findJoint('Pelvis'),
      torso: this._findJoint('Torso'),
      head: this._findJoint('Head'),
      hairTail: this._findJoint('HairTail'),
      headband: this._findJoint('Headband'),
      bangsL: this._findJoint('BangsL'),
      bangsR: this._findJoint('BangsR'),
      armL: this._findJoint('ArmL'),
      forearmL: this._findJoint('ForearmL'),
      armR: this._findJoint('ArmR'),
      forearmR: this._findJoint('ForearmR'),
      legL: this._findJoint('LegL'),
      shinL: this._findJoint('ShinL'),
      legR: this._findJoint('LegR'),
      shinR: this._findJoint('ShinR'),
    };
    this.basePelvisY = this.joints.pelvis ? this.joints.pelvis.position.y : 0.89;
    this.baseHairTailChildren = this.joints.hairTail ? [...this.joints.hairTail.children] : [];
    this.hoopEarrings = [];
    this.chestEmblem = null;

    // Container for swappable signature 3D character details (headgear, jewelry, belt buckle, shoulder trim)
    this.detailNodes = [];
    this.mudBlobs = [];
    this.legoFaceMat = null;
    this.legoScattered = false;
    this.currentPalette = config.palette || null;

    // Phase 2 LEGO Style: Hide smooth organic GLB meshes and snap glossy 3D LEGO Minifig parts onto every articulated joint!
    this.model.traverse((obj) => {
      if (obj.isMesh) obj.visible = false;
    });
    this._buildLegoMinifigBody();
    this._buildPermanentGraphicDetails();
    this._buildProgressiveMudBlobs();

    if (config.palette) {
      this.applyPalette(config.palette, config.detailStyle);
    }

    // Grounded contact shadow disc + glowing Hype Aura ring under wrestler's feet
    const shadowGeo = new THREE.PlaneGeometry(1.18, 1.18);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: CONTACT_SHADOW_TEX,
      transparent: true,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.y = 0.025;
    this.group.add(this.contactShadow);

    const ringGeo = new THREE.RingGeometry(0.41, 0.48, 42);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: this.isPlayer ? 0xfacc15 : 0xc084fc,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.ringIndicator = new THREE.Mesh(ringGeo, ringMat);
    this.ringIndicator.position.y = 0.036;
    this.group.add(this.ringIndicator);

    // Dynamic 3D combat slash/motion-blur crescent arc for punches, kicks & finishers
    const arcGeo = new THREE.RingGeometry(0.46, 0.88, 28, 1, -Math.PI * 0.45, Math.PI * 0.9);
    arcGeo.rotateX(-Math.PI / 2);
    this.strikeTrailMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.isPlayer ? 0xfacc15 : 0xc084fc).multiplyScalar(1.45),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.strikeTrail = new THREE.Mesh(arcGeo, this.strikeTrailMat);
    this.strikeTrail.position.set(0, 1.15, 0.25);
    this.strikeTrail.visible = false;
    this.group.add(this.strikeTrail);

    this.reset(config.startPos || new THREE.Vector3(), config.startFacing ?? 0);
  }

  _findJoint(baseName) {
    const re = new RegExp(`^${baseName}(?:[._]?\\d+)?$`);
    let found = null;
    this.model.traverse((obj) => {
      if (!found && re.test(obj.name)) {
        found = obj;
      }
    });
    return found;
  }

  _buildLegoMinifigBody() {
    // Glossy injection-molded ABS LEGO plastic materials tied directly into palette + mud-coating system!
    const makePlasticMat = (hex, metalness = 0.05) =>
      new THREE.MeshPhysicalMaterial({
        color: hex,
        roughness: 0.14,
        metalness,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.35,
      });

    const legoSkinMat = makePlasticMat(0xffd428, 0.04);
    const legoFaceMat = makePlasticMat(0xffffff, 0.04);
    legoFaceMat.map = makeLegoFaceTexture(0xffd428, 0xdc2626);
    this.legoFaceMat = legoFaceMat;

    const legoTorsoMat = makePlasticMat(0xef4444, 0.08);
    const legoAccentMat = makePlasticMat(0xfacc15, 0.25);
    const legoHipMat = makePlasticMat(0x1e293b, 0.06);
    const legoBootMat = makePlasticMat(0x111827, 0.10);

    const registerMat = (mat, groupArr, skipMud = false) => {
      const entry = {
        mat,
        baseColor: mat.color.clone(),
        baseRoughness: mat.roughness,
        baseClearcoat: mat.clearcoat,
        skipMud,
      };
      this.materials.push(entry);
      if (groupArr) groupArr.push(entry);
      return entry;
    };

    registerMat(legoSkinMat, this.skinMats, false);
    registerMat(legoFaceMat, null, false);
    registerMat(legoTorsoMat, this.gear1Mats, false);
    registerMat(legoAccentMat, this.gear2Mats, false);
    registerMat(legoHipMat, this.bootMats, false);
    registerMat(legoBootMat, this.bootMats, false);

    const addPart = (parent, geo, mat, pos, rot = null) => {
      if (!parent) return null;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos);
      if (rot) m.rotation.set(...rot);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // 1. HEAD: Iconic cylindrical LEGO minifig head + beveled top/bottom rims + raised top LEGO stud + neck peg!
    if (this.joints.head) {
      const headCyl = addPart(
        this.joints.head,
        new THREE.CylinderGeometry(0.118, 0.118, 0.205, 24),
        legoFaceMat,
        [0, 0.185, 0]
      );
      if (headCyl) headCyl.rotation.y = 0; // UV u=0.5 faces +Z directly!
      // Rounded plastic cap top & chin bevel
      addPart(this.joints.head, new THREE.CylinderGeometry(0.098, 0.118, 0.028, 24), legoSkinMat, [0, 0.298, 0]);
      addPart(this.joints.head, new THREE.CylinderGeometry(0.118, 0.098, 0.026, 24), legoSkinMat, [0, 0.072, 0]);
      // Neck connector cylinder
      addPart(this.joints.head, new THREE.CylinderGeometry(0.064, 0.068, 0.065, 18), legoSkinMat, [0, 0.038, 0]);
      // Signature raised LEGO Top Head Stud!
      addPart(this.joints.head, new THREE.CylinderGeometry(0.056, 0.056, 0.052, 20), legoSkinMat, [0, 0.334, 0]);
    }

    // 2. TORSO: Classic beveled LEGO trapezoid plastic torso + belt band + shoulder collar lip
    if (this.joints.torso) {
      addPart(this.joints.torso, SHARED_LEGO_TORSO_GEO, legoTorsoMat, [0, 0.0, 0]);
      // Crisp accent wrestling waistband stripe on lower torso
      addPart(this.joints.torso, new THREE.BoxGeometry(0.352, 0.048, 0.204), legoAccentMat, [0, 0.036, 0]);
      // Front LEGO chest stud emblem (2 mini studs!)
      addPart(this.joints.torso, new THREE.CylinderGeometry(0.026, 0.026, 0.02, 14), legoAccentMat, [-0.055, 0.28, 0.105], [Math.PI / 2, 0, 0]);
      addPart(this.joints.torso, new THREE.CylinderGeometry(0.026, 0.026, 0.02, 14), legoAccentMat, [0.055, 0.28, 0.105], [Math.PI / 2, 0, 0]);
    }

    // 3. PELVIS: Classic LEGO hip bar + center T-divider brick
    if (this.joints.pelvis) {
      addPart(this.joints.pelvis, new THREE.BoxGeometry(0.325, 0.105, 0.185), legoHipMat, [0, 0.015, 0]);
      addPart(this.joints.pelvis, new THREE.BoxGeometry(0.044, 0.14, 0.182), legoHipMat, [0, -0.055, 0]);
    }

    // 4. ARMS & FOREARMS: Glossy plastic rounded-blocky LEGO arms + iconic 3D C-shaped LEGO Claw Hands!
    for (const [arm, forearm, side] of [
      [this.joints.armL, this.joints.forearmL, -1],
      [this.joints.armR, this.joints.forearmR, 1],
    ]) {
      if (arm) {
        addPart(arm, new THREE.SphereGeometry(0.062, 14, 12), legoTorsoMat, [0, -0.01, 0]);
        addPart(arm, new THREE.CylinderGeometry(0.055, 0.052, 0.24, 14), legoTorsoMat, [0, -0.13, 0]);
        addPart(arm, new THREE.SphereGeometry(0.052, 12, 10), legoTorsoMat, [0, -0.245, 0]);
      }
      if (forearm) {
        addPart(forearm, new THREE.CylinderGeometry(0.050, 0.046, 0.19, 14), legoSkinMat, [0, -0.10, 0]);
        // Wrist pin
        addPart(forearm, new THREE.CylinderGeometry(0.030, 0.030, 0.052, 12), legoSkinMat, [0, -0.215, 0]);
        // Iconic 3D LEGO C-shaped Claw Hand (open forward toward +Z)
        const claw = addPart(
          forearm,
          new THREE.TorusGeometry(0.050, 0.0175, 10, 18, Math.PI * 1.45),
          legoSkinMat,
          [0, -0.268, 0.012],
          [0, Math.PI / 2, Math.PI * 0.28]
        );
        if (claw) claw.scale.set(1.0, 1.0, 1.15);
        // Glossy accent wrist cuff
        addPart(forearm, new THREE.CylinderGeometry(0.053, 0.053, 0.034, 14), legoAccentMat, [0, -0.185, 0]);
      }
    }

    // 5. LEGS & SHINS: Classic blocky hinged rectangular LEGO legs + forward-jutting flat LEGO toe bricks!
    for (const [leg, shin] of [
      [this.joints.legL, this.joints.shinL],
      [this.joints.legR, this.joints.shinR],
    ]) {
      if (leg) {
        // Rounded LEGO hip hinge cylinder + blocky rectangular upper leg
        addPart(leg, new THREE.CylinderGeometry(0.082, 0.082, 0.132, 14), legoHipMat, [0, -0.01, 0], [0, 0, Math.PI / 2]);
        addPart(leg, new THREE.BoxGeometry(0.132, 0.355, 0.175), legoTorsoMat, [0, -0.195, 0]);
      }
      if (shin) {
        addPart(shin, new THREE.BoxGeometry(0.134, 0.34, 0.176), legoBootMat, [0, -0.185, 0]);
        // Iconic flat forward-stepping LEGO toe brick!
        addPart(shin, new THREE.BoxGeometry(0.134, 0.102, 0.082), legoBootMat, [0, -0.305, 0.118]);
        // Accent knee brick stripe
        addPart(shin, new THREE.BoxGeometry(0.138, 0.042, 0.182), legoAccentMat, [0, -0.035, 0]);
      }
    }
  }

  setLegoScattered(scattered) {
    this.legoScattered = Boolean(scattered);
    if (this.model) this.model.visible = !this.legoScattered;
    if (this.contactShadow) this.contactShadow.visible = !this.legoScattered;
  }

  _buildPermanentGraphicDetails() {
    this.accentMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.18,
      metalness: 0.88,
      clearcoat: 0.8,
    });
    this.accentGemMat = new THREE.MeshPhysicalMaterial({
      color: 0xef4444,
      roughness: 0.12,
      metalness: 0.2,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.45,
      clearcoat: 1.0,
    });

    // Head details: golden hoop earrings (eyes & smile are printed cleanly on the glossy LEGO minifig face!)
    if (this.joints.head) {
      for (const side of [-1, 1]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 8, 16), this.accentMetalMat);
        hoop.position.set(side * 0.124, 0.142, 0.0);
        hoop.rotation.y = Math.PI / 2;
        this.joints.head.add(hoop);
        this.hoopEarrings.push(hoop);
      }
    }

    // Pelvis: sculpted 3D Championship-style Metallic Belt Buckle & hip studs
    if (this.joints.pelvis) {
      const buckle = new THREE.Mesh(new THREE.OctahedronGeometry(0.046, 0), this.accentMetalMat);
      buckle.scale.set(1.25, 0.85, 0.45);
      buckle.position.set(0, 0.08, 0.135);
      this.joints.pelvis.add(buckle);

      const buckleGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), this.accentGemMat);
      buckleGem.scale.set(1.1, 0.85, 0.55);
      buckleGem.position.set(0, 0.08, 0.15);
      this.joints.pelvis.add(buckleGem);

      for (const side of [-1, 1]) {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), this.accentMetalMat);
        stud.position.set(side * 0.11, 0.08, 0.105);
        this.joints.pelvis.add(stud);
      }
    }

    // Torso: metallic chest emblem medallion
    if (this.joints.torso) {
      const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), this.accentMetalMat);
      emblem.scale.set(1.1, 1.1, 0.35);
      emblem.position.set(0, 0.29, 0.145);
      this.joints.torso.add(emblem);
      this.chestEmblem = emblem;
    }

    // Forearms: gleaming metallic wrist bracer rings
    for (const forearm of [this.joints.forearmL, this.joints.forearmR]) {
      if (!forearm) continue;
      const bracer = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.009, 8, 16), this.accentMetalMat);
      bracer.rotation.x = Math.PI / 2;
      bracer.position.set(0, -0.20, 0);
      forearm.add(bracer);
    }

    // Shins: metallic boot strap buckles & knee-pad armor crests
    for (const shin of [this.joints.shinL, this.joints.shinR]) {
      if (!shin) continue;
      const kneeCrest = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.042, 0.022), this.accentMetalMat);
      kneeCrest.position.set(0, -0.02, 0.078);
      shin.add(kneeCrest);

      const bootBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.024, 0.024), this.accentMetalMat);
      bootBuckle.position.set(0, -0.22, 0.064);
      shin.add(bootBuckle);
    }
  }

  _buildProgressiveMudBlobs() {
    // Organic flattened glossy wet mud streaks & splatters across skin/gear as muddy% increases
    const mudMat = new THREE.MeshPhysicalMaterial({
      color: 0x261206,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.25,
    });
    const blobGeo = new THREE.SphereGeometry(0.045, 10, 8);

    const placements = [
      { joint: 'torso', pos: [0.06, 0.24, 0.128], scale: [1.35, 0.95, 0.22], minMud: 10 },
      { joint: 'torso', pos: [-0.07, 0.12, 0.118], scale: [1.25, 1.1, 0.22], minMud: 18 },
      { joint: 'torso', pos: [0.02, 0.22, -0.118], scale: [1.45, 1.0, 0.22], minMud: 32 },
      { joint: 'pelvis', pos: [0.115, -0.02, 0.092], scale: [1.15, 0.9, 0.24], minMud: 14 },
      { joint: 'pelvis', pos: [-0.105, 0.02, -0.098], scale: [1.25, 0.85, 0.24], minMud: 28 },
      { joint: 'armL', pos: [-0.038, -0.12, 0.044], scale: [0.85, 1.15, 0.24], minMud: 22 },
      { joint: 'armR', pos: [0.038, -0.10, 0.044], scale: [0.9, 1.05, 0.24], minMud: 22 },
      { joint: 'legL', pos: [0.0, -0.22, 0.066], scale: [1.05, 1.35, 0.22], minMud: 10 },
      { joint: 'legR', pos: [0.0, -0.18, 0.066], scale: [1.0, 1.25, 0.22], minMud: 16 },
      { joint: 'shinL', pos: [0.0, -0.16, 0.060], scale: [1.0, 1.45, 0.24], minMud: 6 },
      { joint: 'shinR', pos: [0.0, -0.20, 0.060], scale: [1.0, 1.45, 0.24], minMud: 6 },
      { joint: 'head', pos: [-0.052, 0.14, 0.104], scale: [0.58, 0.45, 0.18], minMud: 42 },
    ];

    for (const p of placements) {
      const parent = this.joints[p.joint];
      if (!parent) continue;
      const m = new THREE.Mesh(blobGeo, mudMat);
      m.position.set(...p.pos);
      m.scale.set(0.001, 0.001, 0.001);
      m.visible = false;
      parent.add(m);
      this.mudBlobs.push({ mesh: m, targetScale: p.scale, minMud: p.minMud });
    }
  }

  _clearSignatureDetails() {
    for (const node of this.detailNodes) {
      if (node.parent) node.parent.remove(node);
    }
    this.detailNodes = [];
  }

  _buildSignatureDetails(style, palette) {
    this._clearSignatureDetails();
    const head = this.joints.head;
    const hairTail = this.joints.hairTail;
    const torso = this.joints.torso;
    const armL = this.joints.armL;
    const armR = this.joints.armR;
    if (!head) return;

    const accentHex = palette.gear2 ?? 0xfacc15;
    const primaryHex = palette.gear1 ?? 0xef4444;
    const hairHex = palette.hair ?? 0xfde047;

    // Shared portrait-matched materials
    const hairMat = this.hairMats[0]?.mat || new THREE.MeshPhysicalMaterial({
      color: hairHex,
      roughness: 0.34,
      metalness: 0.08,
      clearcoat: 0.22,
    });
    const metalMat = new THREE.MeshPhysicalMaterial({
      color: accentHex,
      roughness: 0.18,
      metalness: 0.85,
      clearcoat: 0.9,
      emissive: accentHex,
      emissiveIntensity: 0.14,
    });
    const trimMat = new THREE.MeshPhysicalMaterial({
      color: primaryHex,
      roughness: 0.26,
      metalness: 0.3,
      clearcoat: 0.72,
    });
    const steelMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbe4f0,
      roughness: 0.18,
      metalness: 0.92,
      clearcoat: 0.9,
    });
    const pearlMat = new THREE.MeshPhysicalMaterial({
      color: 0xfafaf9,
      roughness: 0.1,
      metalness: 0.08,
      clearcoat: 1.0,
    });

    const addNode = (parent, obj) => {
      if (!parent) return;
      parent.add(obj);
      this.detailNodes.push(obj);
    };

    // Helper: sculpt a curved ponytail/pigtail strand that sways with HairTail
    const makeTailStrand = (parent, xOff, yOff, zOff, tiltZ, scaleX, scaleY, tieMat, ribbonMat = null) => {
      const grp = new THREE.Group();
      grp.position.set(xOff, yOff, zOff);
      grp.rotation.z = tiltZ;

      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.012, 8, 16), tieMat);
      tie.rotation.x = Math.PI / 2;
      grp.add(tie);

      const segs = [
        [0, 0.035, -0.02, 0.052, 0.075],
        [tiltZ * -0.05, -0.05, -0.055, 0.062, 0.12],
        [tiltZ * -0.10, -0.17, -0.075, 0.056, 0.14],
        [tiltZ * -0.13, -0.30, -0.06, 0.042, 0.14],
        [tiltZ * -0.12, -0.41, -0.03, 0.024, 0.11],
      ];
      for (const [sx, sy, sz, rad, h] of segs) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        s.scale.set(scaleX, (h / rad) * 0.55 * scaleY, 0.95);
        s.position.set(sx, sy, sz);
        s.castShadow = true;
        grp.add(s);
      }

      if (ribbonMat) {
        const bowL = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.032, 0.016), ribbonMat);
        bowL.position.set(-0.04, 0.015, 0.015);
        bowL.rotation.z = 0.32;
        const bowR = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.032, 0.016), ribbonMat);
        bowR.position.set(0.04, 0.015, 0.015);
        bowR.rotation.z = -0.32;
        const tailRibbon = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.24, 0.01), ribbonMat);
        tailRibbon.position.set(0, -0.14, 0.025);
        tailRibbon.rotation.z = tiltZ * -0.25;
        grp.add(bowL, bowR, tailRibbon);
      }

      addNode(parent, grp);
    };

    // Helper: add a sculpted 3D pleated Highland tartan kilt + leather belt + sporran around pelvis!
    const addHighlandKilt = (baseHex, stripeA, stripeB, sporranColor) => {
      const pelvis = this.joints.pelvis;
      if (!pelvis) return;
      const cv = document.createElement('canvas');
      cv.width = 256;
      cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = hexToCss(baseHex);
      ctx.fillRect(0, 0, 256, 256);
      // Classic woven tartan plaid bands (horizontal + vertical with alpha weave)
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = hexToCss(stripeA);
      for (let i = 0; i < 256; i += 64) {
        ctx.fillRect(i, 0, 22, 256);
        ctx.fillRect(0, i, 256, 22);
      }
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = hexToCss(stripeB);
      for (let i = 32; i < 256; i += 64) {
        ctx.fillRect(i, 0, 6, 256);
        ctx.fillRect(0, i, 256, 6);
      }
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#09090b';
      for (let i = 10; i < 256; i += 32) {
        ctx.fillRect(i, 0, 4, 256);
        ctx.fillRect(0, i, 256, 4);
      }
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 1);
      tex.colorSpace = THREE.SRGBColorSpace;

      const kiltMat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.62,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });

      const kiltGrp = new THREE.Group();
      kiltGrp.position.set(0, -0.14, 0);

      // Flared tartan kilt skirt wrapping hips & upper thighs
      const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.258, 0.44, 24, 1, true), kiltMat);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      kiltGrp.add(skirt);

      // Sculpted vertical pleat ridges around the kilt
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const pleat = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.42, 0.022), kiltMat);
        pleat.position.set(Math.sin(ang) * 0.205, -0.01, Math.cos(ang) * 0.205);
        pleat.rotation.y = ang;
        pleat.rotation.x = -0.18;
        kiltGrp.add(pleat);
      }

      // Wide black leather Highland kilt belt & metallic buckle
      const beltMat = new THREE.MeshStandardMaterial({ color: 0x151518, roughness: 0.4 });
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.178, 0.068, 22), beltMat);
      belt.position.y = 0.21;
      kiltGrp.add(belt);
      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.064, 0.022), steelMat);
      buckle.position.set(0, 0.21, 0.175);
      kiltGrp.add(buckle);

      // Highland Sporran pouch + chain hanging at front center!
      const sporranMat = new THREE.MeshStandardMaterial({ color: sporranColor, roughness: 0.85 });
      const sporran = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), sporranMat);
      sporran.scale.set(0.95, 1.25, 0.52);
      sporran.position.set(0, 0.04, 0.205);
      kiltGrp.add(sporran);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.036, 0.03), steelMat);
      flap.position.set(0, 0.105, 0.218);
      kiltGrp.add(flap);

      addNode(pelvis, kiltGrp);
    };

    // Helper: add a sleek high collar around the neck/shoulders
    const addCollar = (mat, trimHex = null) => {
      if (!torso) return;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.102, 0.068, 16, 1, true), mat);
      collar.position.set(0, 0.405, 0.0);
      addNode(torso, collar);
      if (trimHex != null) {
        const tMat = new THREE.MeshPhysicalMaterial({ color: trimHex, roughness: 0.2, metalness: 0.85, clearcoat: 0.8 });
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 8, 20), tMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(0, 0.438, 0.0);
        addNode(torso, rim);
      }
    };

    // Hide default GLB ponytail/twintails — we sculpt exact portrait-matched hairstyles for EVERY fighter!
    for (const child of this.baseHairTailChildren) {
      child.visible = false;
    }

    // Default visibility for headband, bangs, hoops, and chest emblem (customized per fighter below)
    if (this.joints.headband) this.joints.headband.visible = ['flame', 'cat', 'jade_band', 'spikes'].includes(style);
    if (this.joints.bangsL) this.joints.bangsL.visible = !['jade_band', 'merkel', 'chancellor', 'iron_lady', 'diva', 'raider', 'rocketman', 'pontiff', 'freddie', 'derek_bun', 'carlo_rock', 'mom_boss', 'sis_punk', 'son_pride', 'daughter_pride', 'natalia_queen', 'dylan_glam', 'garrison_teach', 'hillary_suit', 'teresa_habit', 'mia_specs'].includes(style);
    if (this.joints.bangsR) this.joints.bangsR.visible = !['jade_band', 'merkel', 'chancellor', 'iron_lady', 'diva', 'raider', 'rocketman', 'pontiff', 'freddie', 'derek_bun', 'carlo_rock', 'mom_boss', 'sis_punk', 'son_pride', 'daughter_pride', 'natalia_queen', 'dylan_glam', 'garrison_teach', 'hillary_suit', 'teresa_habit', 'mia_specs'].includes(style);
    for (const h of this.hoopEarrings) h.visible = ['flame', 'crown', 'ribbons', 'mom_boss', 'natalia_queen', 'mia_specs'].includes(style);
    if (this.chestEmblem) this.chestEmblem.visible = !['chancellor', 'iron_lady', 'raider', 'rocketman', 'pontiff', 'freddie', 'derek_bun', 'carlo_rock', 'mom_boss', 'sis_punk', 'son_pride', 'daughter_pride', 'natalia_queen', 'dylan_glam', 'garrison_teach', 'hillary_suit', 'teresa_habit'].includes(style);

    // Subtle body build scale (Amber Titan is a slightly broader heavyweight!)
    const bodyScale = style === 'spikes' ? 1.055 : 1.0;
    this.model.scale.set(bodyScale, style === 'spikes' ? 1.03 : 1.0, bodyScale);

    const tailParent = hairTail || head;
    const tailBaseY = hairTail ? 0.04 : 0.27;
    const tailBaseZ = hairTail ? -0.02 : -0.12;

    if (style === 'flame') {
      // ROXY BLAZE: high thick golden ponytail + crimson/gold flame headband + big 5-point gold star!
      makeTailStrand(tailParent, 0, tailBaseY + 0.05, tailBaseZ, 0, 1.35, 1.15, trimMat);

      // 5-point sculpted gold star on forehead
      const starGrp = new THREE.Group();
      starGrp.position.set(0, 0.248, 0.118);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const point = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.048, 4), metalMat);
        point.position.set(Math.sin(ang) * 0.024, Math.cos(ang) * 0.024, 0);
        point.rotation.z = -ang;
        starGrp.add(point);
      }
      const center = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), metalMat);
      center.scale.set(1, 1, 0.45);
      starGrp.add(center);
      addNode(head, starGrp);

      // Flame-shaped gold brow wings flanking star
      for (const side of [-1, 1]) {
        const fWing = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.055, 4), metalMat);
        fWing.position.set(side * 0.068, 0.252, 0.095);
        fWing.rotation.z = side * -0.55;
        fWing.rotation.y = side * 0.4;
        addNode(head, fWing);
      }
    } else if (style === 'cat') {
      // VIXEN VIPER: twin high jet-black pigtails + lime-green spiked cat-ear headband + purple/lime choker!
      makeTailStrand(tailParent, -0.135, tailBaseY + 0.05, tailBaseZ + 0.03, 0.42, 1.05, 1.15, trimMat);
      makeTailStrand(tailParent, 0.135, tailBaseY + 0.05, tailBaseZ + 0.03, -0.42, 1.05, 1.15, trimMat);

      // Neon-green arched cat-ear headband + silver spikes
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.014, 8, 22, Math.PI * 1.1), metalMat);
      band.position.set(0, 0.215, 0.025);
      band.rotation.z = -Math.PI * 0.05;
      addNode(head, band);

      const blackInner = new THREE.MeshStandardMaterial({ color: 0x111118, roughness: 0.35 });
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.088, 3), metalMat);
        ear.position.set(side * 0.085, 0.325, 0.025);
        ear.rotation.z = side * -0.28;
        addNode(head, ear);
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.056, 3), blackInner);
        inner.position.set(side * 0.085, 0.322, 0.038);
        inner.rotation.z = side * -0.28;
        addNode(head, inner);
      }
      for (const ang of [-0.28, 0.28]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.032, 6), steelMat);
        spike.position.set(Math.sin(ang) * 0.125, 0.215 + Math.cos(ang) * 0.125, 0.025);
        spike.rotation.z = -ang;
        addNode(head, spike);
      }
      addCollar(trimMat, accentHex);
    } else if (style === 'tiara') {
      // STORM VALKYRIE: long flowing platinum-white windswept mane + tall silver Valkyrie wings + V-diadem!
      const waveOffsets = [
        [-0.145, 0.12, -0.05, 0.35, 0.075, 0.24],
        [0.145, 0.12, -0.05, -0.35, 0.075, 0.24],
        [-0.175, -0.02, -0.08, 0.55, 0.068, 0.22],
        [0.175, -0.02, -0.08, -0.55, 0.068, 0.22],
        [0, 0.04, -0.14, 0, 0.135, 0.28],
        [-0.08, -0.08, -0.13, 0.22, 0.085, 0.24],
        [0.08, -0.08, -0.13, -0.22, 0.085, 0.24],
      ];
      for (const [wx, wy, wz, rz, rad, h] of waveOffsets) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        w.scale.set(1.0, h / rad * 0.52, 0.72);
        w.position.set(wx, wy, wz);
        w.rotation.z = rz;
        w.castShadow = true;
        addNode(head, w);
      }

      // Silver V-chevron brow tiara + tall feathered wings on both temples
      const tiara = new THREE.Group();
      tiara.position.set(0, 0.242, 0.025);
      const chevron = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), steelMat);
      chevron.scale.set(1.6, 0.85, 0.35);
      chevron.position.set(0, 0.0, 0.095);
      tiara.add(chevron);
      for (const side of [-1, 1]) {
        const templeBand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.024, 0.016), steelMat);
        templeBand.position.set(side * 0.07, 0.012, 0.068);
        templeBand.rotation.y = side * -0.68;
        tiara.add(templeBand);

        // Tall sweeping Valkyrie wing (3 layered feathers)
        for (let f = 0; f < 3; f++) {
          const feather = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.13 - f * 0.022, 0.01), steelMat);
          feather.position.set(side * (0.125 + f * 0.012), 0.075 - f * 0.018, -0.005 - f * 0.025);
          feather.rotation.z = side * -(0.32 + f * 0.12);
          feather.rotation.y = side * -0.4;
          tiara.add(feather);
        }
      }
      addNode(head, tiara);
      addCollar(trimMat, 0xe2e8f0);
    } else if (style === 'crown') {
      // THE MUD QUEEN: voluminous deep ruby-crimson mane + tall ornate gold crown with glowing rubies + regal high collar!
      const maneWaves = [
        [0, 0.24, -0.05, 0, 0.125, 0.15],
        [-0.13, 0.14, -0.04, 0.25, 0.078, 0.22],
        [0.13, 0.14, -0.04, -0.25, 0.078, 0.22],
        [-0.14, 0.0, -0.08, 0.35, 0.072, 0.20],
        [0.14, 0.0, -0.08, -0.35, 0.072, 0.20],
        [0, 0.05, -0.14, 0, 0.13, 0.26],
      ];
      for (const [mx, my, mz, rz, rad, h] of maneWaves) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        m.scale.set(1.0, (h / rad) * 0.54, 0.78);
        m.position.set(mx, my, mz);
        m.rotation.z = rz;
        m.castShadow = true;
        addNode(head, m);
      }

      const rubyMat = new THREE.MeshPhysicalMaterial({
        color: 0xdc2626,
        emissive: 0x991b1b,
        emissiveIntensity: 0.65,
        roughness: 0.08,
        clearcoat: 1.0,
      });
      const crown = new THREE.Group();
      crown.position.set(0, 0.285, 0.012);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.098, 0.046, 20, 1, true), metalMat);
      crown.add(band);
      for (let i = 0; i < 5; i++) {
        const ang = (i - 2) * 0.56;
        const tall = i === 2 ? 0.12 : (i === 1 || i === 3 ? 0.085 : 0.068);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.022, tall, 4), metalMat);
        spire.position.set(Math.sin(ang) * 0.102, 0.022 + tall * 0.45, Math.cos(ang) * 0.102);
        crown.add(spire);
        if (i >= 1 && i <= 3) {
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(i === 2 ? 0.018 : 0.013, 0), rubyMat);
          gem.position.set(Math.sin(ang) * 0.112, 0.01, Math.cos(ang) * 0.112);
          crown.add(gem);
        }
      }
      addNode(head, crown);
      addCollar(trimMat, 0xf59e0b);
    } else if (style === 'ribbons') {
      // SCARLET FURY: big bouncy auburn twin pigtails with bright hot-pink satin bows & long ribbon tails!
      const pinkRibbonMat = new THREE.MeshPhysicalMaterial({
        color: 0xec4899,
        roughness: 0.22,
        metalness: 0.15,
        clearcoat: 0.8,
      });
      makeTailStrand(tailParent, -0.145, tailBaseY + 0.06, tailBaseZ + 0.03, 0.46, 1.18, 1.18, pinkRibbonMat, pinkRibbonMat);
      makeTailStrand(tailParent, 0.145, tailBaseY + 0.06, tailBaseZ + 0.03, -0.46, 1.18, 1.18, pinkRibbonMat, pinkRibbonMat);

      // Harness chest strap across collar
      if (torso) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.022, 0.018), pinkRibbonMat);
        strap.position.set(0, 0.35, 0.126);
        addNode(torso, strap);
      }
    } else if (style === 'jade_band') {
      // JADE CRUSHER: sleek black high top-bun + wide emerald headband with riveted brushed-steel shinobi plate + mandarin collar!
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 12), hairMat);
      bun.scale.set(1.0, 0.85, 1.0);
      bun.position.set(0, 0.335, -0.025);
      bun.castShadow = true;
      addNode(head, bun);

      const bunRing = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.01, 8, 18), trimMat);
      bunRing.rotation.x = Math.PI / 2;
      bunRing.position.set(0, 0.298, -0.025);
      addNode(head, bunRing);

      // Wide emerald band + brushed steel riveted plate
      const greenBand = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.118, 0.052, 22, 1, true), trimMat);
      greenBand.position.set(0, 0.238, 0.002);
      addNode(head, greenBand);

      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.044, 0.018), steelMat);
      plate.position.set(0, 0.24, 0.116);
      addNode(head, plate);
      for (const sx of [-0.048, 0.048]) {
        for (const sy of [-0.012, 0.012]) {
          const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 6, 6), metalMat);
          rivet.position.set(sx, 0.24 + sy, 0.126);
          addNode(head, rivet);
        }
      }
      addCollar(trimMat, 0xf8fafc);
    } else if (style === 'visor') {
      // NOVA THUNDER: wild cyan & magenta spiky anime hair + cyber-luchadora mask + glowing star glasses + spiked shoulder pauldrons!
      const magentaMat = new THREE.MeshPhysicalMaterial({
        color: 0xe879f9,
        emissive: 0xa21caf,
        emissiveIntensity: 0.25,
        roughness: 0.28,
        clearcoat: 0.5,
      });
      const cyanGlow = new THREE.MeshPhysicalMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.9,
        roughness: 0.1,
        clearcoat: 1.0,
      });

      // Explosive multi-spike cyan & magenta anime hair
      const spikes = [
        [0, 0.35, -0.02, -0.25, 0, 0.048, 0.17, hairMat],
        [-0.07, 0.33, -0.04, -0.35, 0.45, 0.044, 0.16, magentaMat],
        [0.07, 0.33, -0.04, -0.35, -0.45, 0.044, 0.16, hairMat],
        [-0.12, 0.26, -0.07, -0.55, 0.85, 0.042, 0.16, hairMat],
        [0.12, 0.26, -0.07, -0.55, -0.85, 0.042, 0.16, magentaMat],
        [0, 0.28, -0.12, -1.05, 0, 0.052, 0.18, hairMat],
        [-0.09, 0.19, -0.12, -1.15, 0.65, 0.042, 0.16, magentaMat],
        [0.09, 0.19, -0.12, -1.15, -0.65, 0.042, 0.16, hairMat],
      ];
      for (const [sx, sy, sz, rx, rz, rad, h, mat] of spikes) {
        const sp = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 5), mat);
        sp.position.set(sx, sy, sz);
        sp.rotation.set(rx, 0, rz);
        sp.castShadow = true;
        addNode(head, sp);
      }

      // Glowing neon star-visor glasses + luchadora mask horns
      for (const side of [-1, 1]) {
        const starGlass = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), cyanGlow);
        starGlass.scale.set(1.15, 1.15, 0.24);
        starGlass.position.set(side * 0.046, 0.184, 0.122);
        addNode(head, starGlass);

        const maskHorn = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.085, 4), magentaMat);
        maskHorn.position.set(side * 0.102, 0.285, 0.045);
        maskHorn.rotation.z = side * -0.22;
        addNode(head, maskHorn);
      }

      // Spiked neon cyan/magenta shoulder pauldrons!
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        if (!arm) continue;
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.092, 12, 10), trimMat);
        pauldron.scale.set(1.15, 0.62, 1.05);
        pauldron.position.set(side * 0.02, 0.032, 0);
        addNode(arm, pauldron);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 8, 16), magentaMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(side * 0.02, 0.018, 0);
        addNode(arm, rim);
        const s1 = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.055, 5), steelMat);
        s1.position.set(side * 0.05, 0.085, 0);
        s1.rotation.z = side * -0.45;
        addNode(arm, s1);
      }
      addCollar(trimMat, 0xe879f9);
    } else if (style === 'spikes') {
      // AMBER TITAN: wild swept-back copper-red lioness mane + ornate bronze gladiator brow band + massive riveted bronze pauldrons!
      const maneChunks = [
        [0, 0.30, -0.02, -0.35, -0.15, 0.095, 0.14],
        [-0.08, 0.27, -0.05, -0.3, 0.45, 0.08, 0.16],
        [0.09, 0.27, -0.05, -0.3, -0.5, 0.085, 0.16],
        [-0.13, 0.15, -0.06, 0, 0.35, 0.072, 0.18],
        [0.13, 0.15, -0.06, 0, -0.35, 0.072, 0.18],
        [0, 0.14, -0.13, 0, 0, 0.12, 0.22],
      ];
      for (const [mx, my, mz, rx, rz, rad, h] of maneChunks) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        m.scale.set(1.05, (h / rad) * 0.56, 0.85);
        m.position.set(mx, my, mz);
        m.rotation.set(rx, 0, rz);
        m.castShadow = true;
        addNode(head, m);
      }

      const bronzeMat = new THREE.MeshPhysicalMaterial({
        color: 0xc28b42,
        roughness: 0.26,
        metalness: 0.88,
        clearcoat: 0.55,
      });
      // Ornate bronze gladiator brow band + center dip
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.115, 0.036, 20, 1, true), bronzeMat);
      band.position.set(0, 0.236, 0.004);
      addNode(head, band);
      const vDip = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.036, 4), bronzeMat);
      vDip.rotation.x = Math.PI;
      vDip.position.set(0, 0.214, 0.115);
      addNode(head, vDip);

      // Massive riveted bronze shoulder pauldrons!
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        if (!arm) continue;
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.112, 14, 12), bronzeMat);
        pauldron.scale.set(1.22, 0.72, 1.08);
        pauldron.position.set(side * 0.032, 0.035, 0);
        pauldron.castShadow = true;
        addNode(arm, pauldron);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.013, 8, 18), bronzeMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(side * 0.032, 0.01, 0);
        addNode(arm, rim);
        for (const a of [-0.6, 0, 0.6]) {
          const stud = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), metalMat);
          stud.position.set(side * (0.075 + Math.cos(a) * 0.04), 0.068, Math.sin(a) * 0.07);
          addNode(arm, stud);
        }
      }
    } else if (style === 'chancellor') {
      // ANGELA MERKEL: iconic layered sandy-blonde short bob + crimson/gold blazer lapels + white pearl strand & chunky gold chain!
      const bobParts = [
        // Full rounded crown + side-swept short bob framing cheeks/ears
        [0, 0.242, -0.015, 1.12, 0.82, 1.06, 0.128],
        [-0.108, 0.175, -0.01, 0.56, 0.92, 0.92, 0.088],
        [0.108, 0.175, -0.01, 0.56, 0.92, 0.92, 0.088],
        [0, 0.165, -0.095, 1.05, 0.88, 0.58, 0.108],
        // Layered side-swept forehead bangs
        [-0.035, 0.245, 0.088, 1.25, 0.42, 0.52, 0.056],
        [0.048, 0.242, 0.084, 1.15, 0.42, 0.52, 0.052],
      ];
      for (const [bx, by, bz, sx, sy, sz, rad] of bobParts) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 12), hairMat);
        b.scale.set(sx, sy, sz);
        b.position.set(bx, by, bz);
        b.castShadow = true;
        addNode(head, b);
      }

      if (torso) {
        // Crisp crimson blazer-collar lapels with gold trim!
        for (const side of [-1, 1]) {
          const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.155, 0.018), trimMat);
          lapel.position.set(side * 0.068, 0.315, 0.124);
          lapel.rotation.z = side * 0.36;
          lapel.rotation.y = side * -0.18;
          addNode(torso, lapel);

          const goldEdge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.158, 0.022), metalMat);
          goldEdge.position.set(side * 0.044, 0.315, 0.128);
          goldEdge.rotation.z = side * 0.36;
          addNode(torso, goldEdge);
        }

        // Upper white pearl necklace + lower chunky gold chain necklace (matching merkel.jpg!)
        for (let i = 0; i < 9; i++) {
          const ang = ((i - 4) / 4) * 1.12;
          const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 10, 8), pearlMat);
          pearl.position.set(Math.sin(ang) * 0.088, 0.372 - Math.cos(ang) * 0.022, Math.cos(ang) * 0.088);
          addNode(torso, pearl);

          const link = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0045, 6, 12), metalMat);
          link.position.set(Math.sin(ang) * 0.094, 0.335 - Math.cos(ang) * 0.028, Math.cos(ang) * 0.096);
          link.rotation.y = ang + (i % 2 === 0 ? 0.5 : -0.5);
          addNode(torso, link);
        }
      }
    } else if (style === 'iron_lady') {
      // MARGARET THATCHER: iconic big voluminous golden-blonde bouffant + metallic iron filigree tiara + pearl studs + double pearl choker + armored iron lapels!
      const bouffantParts = [
        // High sculpted dome + wide curled side waves
        [0, 0.268, -0.015, 1.18, 0.94, 1.12, 0.132],
        [-0.128, 0.205, -0.005, 0.72, 0.95, 0.96, 0.095],
        [0.128, 0.205, -0.005, 0.72, 0.95, 0.96, 0.095],
        [-0.115, 0.135, -0.045, 0.65, 0.68, 0.78, 0.078],
        [0.115, 0.135, -0.045, 0.65, 0.68, 0.78, 0.078],
        [0, 0.18, -0.105, 1.15, 0.95, 0.62, 0.11],
        // High swept bouffant front wave
        [0.02, 0.285, 0.068, 1.2, 0.55, 0.65, 0.072],
      ];
      for (const [bx, by, bz, sx, sy, sz, rad] of bouffantParts) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 12), hairMat);
        b.scale.set(sx, sy, sz);
        b.position.set(bx, by, bz);
        b.castShadow = true;
        addNode(head, b);
      }

      // Metallic iron filigree tiara perched atop the bouffant
      const tiara = new THREE.Group();
      tiara.position.set(0, 0.375, 0.015);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.011, 8, 22), steelMat);
      band.rotation.x = Math.PI / 2;
      tiara.add(band);
      for (let i = 0; i < 5; i++) {
        const ang = (i - 2) * 0.45;
        const h = i === 2 ? 0.088 : (i === 1 || i === 3 ? 0.062 : 0.042);
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.015, h, 4), steelMat);
        spire.position.set(Math.sin(ang) * 0.082, h * 0.45, Math.cos(ang) * 0.082);
        tiara.add(spire);
      }
      addNode(head, tiara);

      // Prominent white pearl stud earrings
      for (const side of [-1, 1]) {
        const earring = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), pearlMat);
        earring.position.set(side * 0.114, 0.138, 0.012);
        addNode(head, earring);
      }

      if (torso) {
        // Double-strand white pearl choker
        for (const row of [0, 1]) {
          for (let i = 0; i < 9; i++) {
            const ang = ((i - 4) / 4) * 1.14;
            const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.015, 10, 8), pearlMat);
            pearl.position.set(
              Math.sin(ang) * (0.088 + row * 0.008),
              0.374 - row * 0.028 - Math.cos(ang) * 0.022,
              Math.cos(ang) * (0.088 + row * 0.008)
            );
            addNode(torso, pearl);
          }
        }

        // Gunmetal-iron armored collar lapels with gold trim over royal blue singlet!
        const ironArmorMat = new THREE.MeshPhysicalMaterial({
          color: 0x64748b,
          roughness: 0.28,
          metalness: 0.88,
          clearcoat: 0.65,
        });
        const goldTrim = new THREE.MeshPhysicalMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.88 });
        for (const side of [-1, 1]) {
          const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.15, 0.02), ironArmorMat);
          lapel.position.set(side * 0.072, 0.305, 0.125);
          lapel.rotation.z = side * 0.34;
          lapel.rotation.y = side * -0.18;
          addNode(torso, lapel);

          const trim = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.154, 0.024), goldTrim);
          trim.position.set(side * 0.048, 0.305, 0.129);
          trim.rotation.z = side * 0.34;
          addNode(torso, trim);
        }
      }
    } else if (style === 'diva') {
      // BARBRA STREISAND: glamorous voluminous honey-chestnut feathered curls + diamond drop earrings + gold diva star clip + velvet/gold collar!
      const divaWaves = [
        [0, 0.255, -0.02, 1.15, 0.88, 1.05, 0.13],
        [-0.132, 0.165, -0.015, 0.72, 1.15, 0.92, 0.092],
        [0.132, 0.165, -0.015, 0.72, 1.15, 0.92, 0.092],
        [-0.145, 0.03, -0.055, 0.76, 1.15, 0.84, 0.088],
        [0.145, 0.03, -0.055, 0.76, 1.15, 0.84, 0.088],
        [0, 0.09, -0.125, 1.25, 1.25, 0.65, 0.115],
        [-0.045, 0.26, 0.078, 1.15, 0.48, 0.58, 0.062],
        [0.055, 0.255, 0.074, 1.15, 0.48, 0.58, 0.060],
      ];
      for (const [dx, dy, dz, sx, sy, sz, rad] of divaWaves) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 12), hairMat);
        w.scale.set(sx, sy, sz);
        w.position.set(dx, dy, dz);
        w.castShadow = true;
        addNode(head, w);
      }

      // Golden diva star hairclip on side temple
      const clip = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), metalMat);
      clip.scale.set(1.2, 1.2, 0.35);
      clip.position.set(0.115, 0.255, 0.058);
      addNode(head, clip);

      // Sparkling diamond chandelier drop earrings
      const diamondMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        emissive: 0xe0f2fe,
        emissiveIntensity: 0.45,
        roughness: 0.05,
        metalness: 0.15,
        clearcoat: 1.0,
      });
      for (const side of [-1, 1]) {
        const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), diamondMat);
        drop.scale.set(0.85, 1.55, 0.85);
        drop.position.set(side * 0.114, 0.12, 0.015);
        addNode(head, drop);
      }
      addCollar(trimMat, 0xfde047);
    } else if (style === 'raider') {
      // ANGELINA JOLIE: long sleek flowing dark-brunette waves + tactical crossed gunmetal shoulder harness straps & bicep straps!
      const sleekWaves = [
        [0, 0.242, -0.02, 1.08, 0.84, 1.04, 0.124],
        [-0.122, 0.13, -0.025, 0.52, 1.35, 0.82, 0.084],
        [0.122, 0.13, -0.025, 0.52, 1.35, 0.82, 0.084],
        [-0.135, -0.04, -0.065, 0.55, 1.35, 0.72, 0.078],
        [0.135, -0.04, -0.065, 0.55, 1.35, 0.72, 0.078],
        [0, 0.04, -0.13, 1.18, 1.48, 0.55, 0.115],
        [-0.05, 0.245, 0.078, 1.1, 0.42, 0.52, 0.054],
        [0.05, 0.245, 0.078, 1.1, 0.42, 0.52, 0.054],
      ];
      for (const [rx, ry, rz, sx, sy, sz, rad] of sleekWaves) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 12), hairMat);
        s.scale.set(sx, sy, sz);
        s.position.set(rx, ry, rz);
        s.castShadow = true;
        addNode(head, s);
      }

      const tacMat = new THREE.MeshPhysicalMaterial({
        color: 0x27272a,
        roughness: 0.35,
        metalness: 0.55,
        clearcoat: 0.45,
      });
      if (torso) {
        // Crossed tactical shoulder harness straps + center silver buckle!
        for (const side of [-1, 1]) {
          const strap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.24, 0.018), tacMat);
          strap.position.set(side * 0.048, 0.31, 0.128);
          strap.rotation.z = side * 0.42;
          addNode(torso, strap);
        }
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.032, 0.024), steelMat);
        buckle.position.set(0, 0.30, 0.134);
        addNode(torso, buckle);
      }
      for (const arm of [armL, armR]) {
        if (!arm) continue;
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 8, 16), steelMat);
        band.rotation.x = Math.PI / 2;
        band.position.set(0, -0.10, 0);
        addNode(arm, band);
      }
    } else if (style === 'rocketman') {
      // ELTON JOHN: swept sandy-brown rockstar hair + giant sparkling hot-pink & gold star sunglasses + lush white/pink feather boa!
      const rockHair = [
        [0, 0.252, -0.012, 1.12, 0.78, 1.06, 0.122],
        [-0.098, 0.20, -0.02, 0.56, 0.76, 0.92, 0.082],
        [0.098, 0.20, -0.02, 0.56, 0.76, 0.92, 0.082],
        [0, 0.185, -0.095, 1.04, 0.74, 0.54, 0.102],
        [0.02, 0.268, 0.068, 1.25, 0.44, 0.58, 0.064],
      ];
      for (const [ex, ey, ez, sx, sy, sz, rad] of rockHair) {
        const h = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        h.scale.set(sx, sy, sz);
        h.position.set(ex, ey, ez);
        h.castShadow = true;
        addNode(head, h);
      }

      // Giant oversized glowing hot-pink & gold star-rimmed sunglasses!
      const pinkLens = new THREE.MeshPhysicalMaterial({
        color: 0xec4899,
        emissive: 0xdb2777,
        emissiveIntensity: 0.75,
        roughness: 0.06,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.88,
      });
      const goldFrame = new THREE.MeshPhysicalMaterial({
        color: 0xfacc15,
        emissive: 0xca8a04,
        emissiveIntensity: 0.3,
        roughness: 0.15,
        metalness: 0.92,
        clearcoat: 0.95,
      });
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), goldFrame);
        rim.scale.set(1.18, 1.18, 0.22);
        rim.position.set(side * 0.052, 0.186, 0.122);
        addNode(head, rim);

        const lens = new THREE.Mesh(new THREE.OctahedronGeometry(0.041, 0), pinkLens);
        lens.scale.set(1.12, 1.12, 0.26);
        lens.position.set(side * 0.052, 0.186, 0.126);
        addNode(head, lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.01, 0.012), goldFrame);
      bridge.position.set(0, 0.19, 0.126);
      addNode(head, bridge);

      // Diamond stud earring
      const stud = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 0), goldFrame);
      stud.position.set(-0.114, 0.138, 0.012);
      addNode(head, stud);

      // Lush fluffy white-and-hot-pink feather boa draped around neck & shoulders!
      if (torso) {
        const boaWhite = new THREE.MeshStandardMaterial({ color: 0xfef2f8, roughness: 0.85 });
        const boaPink = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.82 });
        const boaPts = [
          [-0.14, 0.39, 0.04], [-0.11, 0.36, 0.10], [-0.07, 0.30, 0.13],
          [-0.08, 0.22, 0.13], [0.14, 0.39, 0.04], [0.11, 0.36, 0.10],
          [0.07, 0.30, 0.13], [0.08, 0.22, 0.13], [-0.08, 0.41, -0.07],
          [0.0, 0.42, -0.10], [0.08, 0.41, -0.07],
        ];
        boaPts.forEach(([bx, by, bz], idx) => {
          const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.056, 1), idx % 2 === 0 ? boaWhite : boaPink);
          puff.scale.set(1.15, 0.9, 1.05);
          puff.position.set(bx, by, bz);
          addNode(torso, puff);
        });
      }
    } else if (style === 'pontiff') {
      // THE POPE: neat white hair + tall gleaming white-and-gold ceremonial mitre hat + crimson & gold stole/shoulder capelet!
      const whiteVestMat = new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.25,
        metalness: 0.08,
        clearcoat: 0.45,
      });
      const crimsonMat = new THREE.MeshPhysicalMaterial({
        color: 0xb91c1c,
        roughness: 0.28,
        metalness: 0.2,
        clearcoat: 0.5,
      });
      const goldTrim = new THREE.MeshPhysicalMaterial({
        color: 0xfacc15,
        emissive: 0x854d0e,
        emissiveIntensity: 0.22,
        roughness: 0.16,
        metalness: 0.9,
        clearcoat: 0.9,
      });

      // Neat short white side/back hair under mitre
      for (const side of [-1, 1]) {
        const sideHair = new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), hairMat);
        sideHair.scale.set(0.55, 0.72, 0.95);
        sideHair.position.set(side * 0.095, 0.195, -0.02);
        addNode(head, sideHair);
      }

      // Tall iconic white-and-gold ceremonial Mitre hat
      const mitre = new THREE.Group();
      mitre.position.set(0, 0.265, 0.005);

      const circlet = new THREE.Mesh(new THREE.CylinderGeometry(0.114, 0.11, 0.044, 20), goldTrim);
      mitre.add(circlet);

      // Front and back twin pointed mitre peaks
      for (const zSign of [1, -1]) {
        const peak = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.24, 4), whiteVestMat);
        peak.scale.set(1.02, 1.0, 0.42);
        peak.rotation.y = Math.PI / 4;
        peak.position.set(0, 0.135, zSign * 0.028);
        peak.castShadow = true;
        mitre.add(peak);
      }
      // Vertical + horizontal gold embroidery strips on front of mitre
      const vStripe = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.20, 0.014), goldTrim);
      vStripe.position.set(0, 0.11, 0.072);
      mitre.add(vStripe);
      const hStripe = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.022, 0.014), goldTrim);
      hStripe.position.set(0, 0.095, 0.072);
      mitre.add(hStripe);

      // Trailing white-and-gold lappet ribbons hanging down the back
      for (const side of [-1, 1]) {
        const lappet = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.22, 0.008), whiteVestMat);
        lappet.position.set(side * 0.036, -0.09, -0.105);
        lappet.rotation.x = 0.18;
        mitre.add(lappet);
        const lTrim = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.035, 0.01), goldTrim);
        lTrim.position.set(side * 0.036, -0.19, -0.124);
        mitre.add(lTrim);
      }
      addNode(head, mitre);

      // Crimson-and-gold ceremonial shoulder capelet + gold pectoral medallion
      if (torso) {
        const mantle = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.215, 0.11, 18, 1, true), crimsonMat);
        mantle.position.set(0, 0.365, 0.0);
        addNode(torso, mantle);

        const mantleGold = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.011, 8, 22), goldTrim);
        mantleGold.rotation.x = Math.PI / 2;
        mantleGold.position.set(0, 0.312, 0.0);
        addNode(torso, mantleGold);

        const medallion = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), goldTrim);
        medallion.scale.set(1.0, 1.25, 0.35);
        medallion.position.set(0, 0.26, 0.145);
        addNode(torso, medallion);
      }
    } else if (style === 'freddie') {
      // FREDDIE MERCURY: slicked-back jet-black hair + iconic thick black mustache + Wembley yellow military-buckle straps + studded Live Aid armband!
      const stacheMat = new THREE.MeshStandardMaterial({ color: 0x0f0e14, roughness: 0.45 });
      const wembleyYellow = new THREE.MeshPhysicalMaterial({
        color: 0xfacc15,
        roughness: 0.28,
        metalness: 0.18,
        clearcoat: 0.5,
      });
      const leatherMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.38 });

      // Slicked-back short rockstar hair
      const slickParts = [
        [0, 0.252, -0.015, 1.08, 0.72, 1.05, 0.12],
        [-0.092, 0.195, -0.025, 0.48, 0.7, 0.88, 0.076],
        [0.092, 0.195, -0.025, 0.48, 0.7, 0.88, 0.076],
        [0, 0.18, -0.092, 1.0, 0.7, 0.52, 0.098],
      ];
      for (const [fx, fy, fz, sx, sy, sz, rad] of slickParts) {
        const sh = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        sh.scale.set(sx, sy, sz);
        sh.position.set(fx, fy, fz);
        sh.castShadow = true;
        addNode(head, sh);
      }

      // Iconic thick Freddie Mercury mustache!
      const stache = new THREE.Group();
      stache.position.set(0, 0.135, 0.114);
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.017, 0.016), stacheMat);
        wing.position.set(side * 0.017, -0.002, 0);
        wing.rotation.z = side * -0.18;
        wing.rotation.y = side * -0.22;
        stache.add(wing);
      }
      addNode(head, stache);

      // Wembley 1986 yellow jacket lapels & silver horizontal chest buckles!
      if (torso) {
        for (const side of [-1, 1]) {
          const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.22, 0.02), wembleyYellow);
          lapel.position.set(side * 0.092, 0.27, 0.12);
          lapel.rotation.z = side * 0.12;
          lapel.rotation.y = side * -0.22;
          addNode(torso, lapel);
        }
        for (const yOff of [0.34, 0.26, 0.18]) {
          const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.018, 0.016), steelMat);
          buckle.position.set(0, yOff, 0.134);
          addNode(torso, buckle);
        }
      }

      // Studded Live Aid leather bicep armband on right arm!
      if (armR) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.058, 0.052, 14), leatherMat);
        band.position.set(0, -0.095, 0);
        addNode(armR, band);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const stud = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.022, 4), steelMat);
          stud.position.set(Math.sin(ang) * 0.064, -0.095, Math.cos(ang) * 0.064);
          stud.rotation.x = Math.PI / 2;
          stud.rotation.z = -ang;
          addNode(armR, stud);
        }
      }
    } else if (style === 'derek_bun') {
      // DEREK: swept golden-blonde hair tied back in a low man-bun + sandy-blonde stubble beard + sleek navy/cyan shoulder trim!
      const beardMat = new THREE.MeshStandardMaterial({ color: 0xb69052, roughness: 0.65 });
      const topSweep = [
        [0, 0.252, -0.015, 1.1, 0.78, 1.06, 0.122],
        [-0.095, 0.20, -0.02, 0.52, 0.74, 0.92, 0.08],
        [0.095, 0.20, -0.02, 0.52, 0.74, 0.92, 0.08],
        [-0.045, 0.25, 0.075, 1.15, 0.42, 0.55, 0.056],
      ];
      for (const [dx, dy, dz, sx, sy, sz, rad] of topSweep) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        s.scale.set(sx, sy, sz);
        s.position.set(dx, dy, dz);
        s.castShadow = true;
        addNode(head, s);
      }
      // Low blonde man-bun at back of head
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), hairMat);
      bun.scale.set(0.95, 0.88, 1.08);
      bun.position.set(0, 0.145, -0.142);
      bun.castShadow = true;
      addNode(head, bun);
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.01, 8, 16), trimMat);
      tie.position.set(0, 0.145, -0.115);
      addNode(head, tie);

      // Light sandy-blonde beard & mustache
      const chin = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), beardMat);
      chin.scale.set(1.08, 0.72, 0.72);
      chin.position.set(0, 0.098, 0.088);
      addNode(head, chin);
      const stache = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.014, 0.014), beardMat);
      stache.position.set(0, 0.132, 0.112);
      addNode(head, stache);

      addCollar(trimMat, 0x38bdf8);
      // Derek's Highland Tartan Kilt (Navy, Emerald & Electric Cyan plaid + light sporran)!
      addHighlandKilt(0x172554, 0x0f766e, 0x38bdf8, 0xd6d3d1);
    } else if (style === 'carlo_rock') {
      // CARLO: long wavy golden-brown shoulder-length rockstar hair + rugged dark-brown beard & mustache + silver pendant necklace + leather wristlets!
      const beardMat = new THREE.MeshStandardMaterial({ color: 0x4a3520, roughness: 0.6 });
      const rockWaves = [
        [0, 0.246, -0.018, 1.12, 0.82, 1.06, 0.125],
        [-0.122, 0.14, -0.02, 0.56, 1.28, 0.86, 0.086],
        [0.122, 0.14, -0.02, 0.56, 1.28, 0.86, 0.086],
        [-0.135, -0.01, -0.06, 0.58, 1.22, 0.76, 0.08],
        [0.135, -0.01, -0.06, 0.58, 1.22, 0.76, 0.08],
        [0, 0.05, -0.13, 1.2, 1.4, 0.58, 0.114],
        [-0.05, 0.25, 0.074, 1.1, 0.42, 0.52, 0.055],
        [0.055, 0.25, 0.072, 1.1, 0.42, 0.52, 0.052],
      ];
      for (const [cx, cy, cz, sx, sy, sz, rad] of rockWaves) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        w.scale.set(sx, sy, sz);
        w.position.set(cx, cy, cz);
        w.castShadow = true;
        addNode(head, w);
      }

      // Rugged beard & mustache
      const chin = new THREE.Mesh(new THREE.SphereGeometry(0.066, 12, 10), beardMat);
      chin.scale.set(1.12, 0.76, 0.74);
      chin.position.set(0, 0.096, 0.09);
      addNode(head, chin);
      const stache = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.016, 0.016), beardMat);
      stache.position.set(0, 0.133, 0.114);
      addNode(head, stache);

      // Silver rockstar pendant necklace + leather wristlets
      if (torso) {
        const cord = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.005, 6, 18), new THREE.MeshStandardMaterial({ color: 0x18181b }));
        cord.rotation.x = Math.PI / 2 + 0.35;
        cord.position.set(0, 0.36, 0.025);
        addNode(torso, cord);
        const pendant = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.006, 0.045, 8), steelMat);
        pendant.position.set(0, 0.295, 0.135);
        addNode(torso, pendant);
      }
      // Carlo's Highland Rocker Tartan Kilt (Black, Crimson & Sunburst Gold plaid + black sporran)!
      addHighlandKilt(0x18181b, 0xb91c1c, 0xf59e0b, 0x1c1917);
    } else if (style === 'mom_boss') {
      // YOUR MOM: voluminous auburn blowout + 3 pink/gold hair curlers + magenta cat-eye glasses + white/gold ruffled apron bib!
      const blowoutParts = [
        [0, 0.258, -0.015, 1.24, 0.92, 1.14, 0.132],
        [-0.132, 0.185, -0.01, 0.72, 1.05, 0.96, 0.094],
        [0.132, 0.185, -0.01, 0.72, 1.05, 0.96, 0.094],
        [0, 0.15, -0.115, 1.18, 1.12, 0.62, 0.112],
      ];
      for (const [bx, by, bz, sx, sy, sz, rad] of blowoutParts) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 12), hairMat);
        b.scale.set(sx, sy, sz);
        b.position.set(bx, by, bz);
        b.castShadow = true;
        addNode(head, b);
      }

      // 3 iconic pink & gold hair curlers pinned into the top blowout
      const pinkCurlerMat = new THREE.MeshPhysicalMaterial({ color: 0xf472b6, roughness: 0.35, clearcoat: 0.6 });
      const curlers = [
        [0, 0.365, 0.035, 0, 0.06],
        [-0.088, 0.338, 0.012, 0.42, 0.02],
        [0.088, 0.338, 0.012, -0.42, 0.02],
      ];
      for (const [cx, cy, cz, rz, rx] of curlers) {
        const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.082, 14), pinkCurlerMat);
        roller.rotation.z = Math.PI / 2 + rz;
        roller.rotation.x = rx;
        roller.position.set(cx, cy, cz);
        roller.castShadow = true;
        addNode(head, roller);
        const clip = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 6, 14), metalMat);
        clip.rotation.y = Math.PI / 2;
        clip.rotation.z = rz;
        clip.position.set(cx, cy, cz);
        addNode(head, clip);
      }

      // Sassy magenta cat-eye glasses
      const glassLensMat = new THREE.MeshPhysicalMaterial({
        color: 0xfce7f3,
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.38,
        clearcoat: 1.0,
      });
      for (const side of [-1, 1]) {
        const frame = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.0055, 8, 16), trimMat);
        frame.scale.set(1.22, 0.82, 1.0);
        frame.rotation.z = side * -0.18;
        frame.position.set(side * 0.044, 0.184, 0.114);
        addNode(head, frame);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.027, 14), glassLensMat);
        lens.scale.set(1.18, 0.78, 1.0);
        lens.position.set(side * 0.044, 0.184, 0.114);
        addNode(head, lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.006), metalMat);
      bridge.position.set(0, 0.186, 0.116);
      addNode(head, bridge);

      // White & gold ruffled kitchen-apron bib over wrestling singlet!
      if (torso) {
        const apronMat = new THREE.MeshPhysicalMaterial({ color: 0xfefce8, roughness: 0.55, clearcoat: 0.12 });
        const bib = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.25, 0.022), apronMat);
        bib.position.set(0, 0.20, 0.132);
        addNode(torso, bib);
        const goldBorder = new THREE.Mesh(new THREE.BoxGeometry(0.214, 0.022, 0.026), metalMat);
        goldBorder.position.set(0, 0.32, 0.133);
        addNode(torso, goldBorder);
        const waistTie = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.032, 20), apronMat);
        waistTie.position.set(0, 0.075, 0);
        addNode(torso, waistTie);
      }
    } else if (style === 'sis_punk') {
      // YOUR LITTLE SIS: adult punk speedster — twin messy dark/teal pigtails + hot-pink star hairclips + studded black punk choker & wristbands!
      const tealMat = new THREE.MeshPhysicalMaterial({ color: 0x14b8a6, roughness: 0.28, clearcoat: 0.5 });
      const blackLeatherMat = new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.42, metalness: 0.15 });

      makeTailStrand(tailParent, -0.14, tailBaseY + 0.06, tailBaseZ + 0.02, 0.46, 1.08, 1.15, metalMat, trimMat);
      makeTailStrand(tailParent, 0.14, tailBaseY + 0.06, tailBaseZ + 0.02, -0.46, 1.08, 1.15, metalMat, trimMat);

      // Messy spiky crown + electric-teal punk streaks
      const punkChunks = [
        [0, 0.255, -0.01, 1.12, 0.78, 1.05, 0.118, hairMat],
        [-0.075, 0.245, 0.068, 1.05, 0.48, 0.62, 0.056, tealMat],
        [0.072, 0.248, 0.066, 1.02, 0.46, 0.58, 0.052, hairMat],
        [0.02, 0.268, 0.072, 0.9, 0.44, 0.55, 0.048, tealMat],
      ];
      for (const [px, py, pz, sx, sy, sz, rad, mat] of punkChunks) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), mat);
        p.scale.set(sx, sy, sz);
        p.position.set(px, py, pz);
        p.castShadow = true;
        addNode(head, p);
      }

      // Hot-pink star hairclips on both temples
      for (const side of [-1, 1]) {
        const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), metalMat);
        star.scale.set(1.1, 1.1, 0.4);
        star.position.set(side * 0.105, 0.235, 0.068);
        addNode(head, star);
      }

      // Studded black punk choker on neck
      if (torso) {
        const choker = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.013, 8, 20), blackLeatherMat);
        choker.rotation.x = Math.PI / 2;
        choker.position.set(0, 0.422, 0.0);
        addNode(torso, choker);
        for (let i = -2; i <= 2; i++) {
          const ang = i * 0.36;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.022, 5), steelMat);
          spike.position.set(Math.sin(ang) * 0.095, 0.422, Math.cos(ang) * 0.095);
          spike.rotation.x = Math.PI / 2;
          spike.rotation.z = -ang;
          addNode(torso, spike);
        }
      }

      // Studded black leather wristbands on both arms
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        if (!arm) continue;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.044, 0.055, 14), blackLeatherMat);
        band.position.set(side * 0.01, -0.22, 0);
        addNode(arm, band);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const stud = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.016, 4), steelMat);
          stud.position.set(side * 0.01 + Math.cos(a) * 0.048, -0.22, Math.sin(a) * 0.048);
          stud.rotation.z = -Math.PI / 2;
          stud.rotation.y = -a;
          addNode(arm, stud);
        }
      }
    } else if (style === 'son_pride') {
      // YOUR GAY SON: sharp modern undercut fade with frosted platinum top + gleaming silver shoulder guards + prismatic rainbow championship sash!
      const frostedMat = new THREE.MeshPhysicalMaterial({ color: 0xe2e8f0, roughness: 0.34, clearcoat: 0.3 });
      const fadeParts = [
        [0, 0.258, 0.01, 0.94, 0.65, 1.06, 0.114, hairMat],
        [0, 0.292, 0.038, 0.78, 0.45, 0.84, 0.078, frostedMat],
        [0, 0.195, -0.095, 0.96, 0.68, 0.52, 0.092, hairMat],
      ];
      for (const [fx, fy, fz, sx, sy, sz, rad, mat] of fadeParts) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), mat);
        f.scale.set(sx, sy, sz);
        f.position.set(fx, fy, fz);
        f.castShadow = true;
        addNode(head, f);
      }

      // Gleaming silver pro-wrestling shoulder guards
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        if (!arm) continue;
        const guard = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), steelMat);
        guard.scale.set(1.18, 0.66, 1.04);
        guard.position.set(side * 0.025, 0.032, 0);
        guard.castShadow = true;
        addNode(arm, guard);
      }

      // Prismatic rainbow championship stripe bars across chest
      if (torso) {
        const prismColors = [0xef4444, 0xf97316, 0xfacc15, 0x22c55e, 0x38bdf8, 0xa855f7];
        prismColors.forEach((col, i) => {
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(0.24, 0.02, 0.022),
            new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.22, clearcoat: 0.8, emissive: col, emissiveIntensity: 0.12 })
          );
          bar.position.set(0, 0.29 - i * 0.024, 0.13);
          addNode(torso, bar);
        });
      }
      addCollar(trimMat, 0xe2e8f0);
    } else if (style === 'daughter_pride') {
      // YOUR LESBIAN DAUGHTER: sharp dark-auburn asymmetrical undercut pompadour + brushed-steel collar + sunset-orange/plum powerhouse armor & leather cuffs!
      const leatherMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45 });
      const pompadourParts = [
        [-0.02, 0.264, 0.015, 1.04, 0.72, 1.12, 0.118],
        [-0.088, 0.228, 0.025, 0.76, 0.68, 0.94, 0.086],
        [0.068, 0.205, -0.02, 0.48, 0.62, 0.78, 0.072],
        [0, 0.18, -0.10, 0.98, 0.78, 0.56, 0.096],
      ];
      for (const [px, py, pz, sx, sy, sz, rad] of pompadourParts) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        p.scale.set(sx, sy, sz);
        p.position.set(px, py, pz);
        p.castShadow = true;
        addNode(head, p);
      }

      // Heavy athletic leather forearm wraps + brushed-steel shoulder trims
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        if (!arm) continue;
        const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.095, 14), leatherMat);
        wrap.position.set(side * 0.01, -0.22, 0);
        addNode(arm, wrap);
        const cap = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.012, 8, 16), steelMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(side * 0.022, 0.022, 0);
        addNode(arm, cap);
      }

      // Sunset-orange / white / plum stripe badge across chest
      if (torso) {
        const sunsetCols = [0xf97316, 0xfb923c, 0xf8fafc, 0xd946ef, 0x7e22ce];
        sunsetCols.forEach((col, i) => {
          const stripe = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.018, 0.022),
            new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, clearcoat: 0.75 })
          );
          stripe.position.set(0, 0.28 - i * 0.022, 0.13);
          addNode(torso, stripe);
        });
      }
      addCollar(steelMat, 0xf97316);
    } else if (style === 'natalia_queen') {
      // NATALIA: long voluminous dark-espresso cascading waves + crimson-gold rose hair ornament + gold choker with ruby gem + metallic gold upper-arm cuffs!
      const waves = [
        [0, 0.248, -0.014, 1.15, 0.84, 1.08, 0.128],
        [-0.128, 0.14, -0.015, 0.58, 1.32, 0.9, 0.09],
        [0.128, 0.14, -0.015, 0.58, 1.32, 0.9, 0.09],
        [-0.138, -0.04, -0.055, 0.62, 1.35, 0.8, 0.084],
        [0.138, -0.04, -0.055, 0.62, 1.35, 0.8, 0.084],
        [0, 0.02, -0.135, 1.24, 1.55, 0.6, 0.118],
        [-0.045, 0.255, 0.078, 1.18, 0.44, 0.56, 0.056],
        [0.055, 0.252, 0.074, 1.12, 0.42, 0.54, 0.052],
      ];
      for (const [nx, ny, nz, sx, sy, sz, rad] of waves) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        w.scale.set(sx, sy, sz);
        w.position.set(nx, ny, nz);
        w.castShadow = true;
        addNode(head, w);
      }

      // Crimson-and-gold rose ornament tucked at left temple
      const rubyMat = new THREE.MeshPhysicalMaterial({
        color: 0xe11d48,
        roughness: 0.16,
        metalness: 0.2,
        clearcoat: 1.0,
        emissive: 0xbe123c,
        emissiveIntensity: 0.24,
      });
      const roseGrp = new THREE.Group();
      roseGrp.position.set(-0.115, 0.232, 0.055);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), rubyMat);
        petal.scale.set(1.1, 0.85, 0.6);
        petal.position.set(Math.cos(a) * 0.018, Math.sin(a) * 0.018, 0);
        roseGrp.add(petal);
      }
      const roseCore = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), metalMat);
      roseCore.position.z = 0.008;
      roseGrp.add(roseCore);
      addNode(head, roseGrp);

      // Gold choker collar + glowing ruby centerpiece
      addCollar(metalMat, 0xe11d48);
      if (torso) {
        const rubyGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), rubyMat);
        rubyGem.scale.set(0.85, 1.15, 0.5);
        rubyGem.position.set(0, 0.415, 0.095);
        addNode(torso, rubyGem);
      }

      // Metallic gold upper-arm cuffs
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        if (!arm) continue;
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.052, 0.052, 16), metalMat);
        cuff.position.set(side * 0.012, -0.08, 0);
        addNode(arm, cuff);
      }
    } else if (style === 'dylan_glam') {
      // DYLAN MULVANEY: glossy retro flipped chestnut-brown bob with side-swept bangs + oversized pink satin bow with pearl center + classic white pearl necklace + pearl earrings + white satin opera-glove arm cuffs!
      const bobWaves = [
        [0, 0.252, -0.012, 1.14, 0.85, 1.06, 0.125],
        [-0.125, 0.145, -0.012, 0.56, 1.16, 0.86, 0.086],
        [0.125, 0.145, -0.012, 0.56, 1.16, 0.86, 0.086],
        [-0.148, 0.035, -0.025, 0.68, 0.62, 0.78, 0.072],
        [0.148, 0.035, -0.025, 0.68, 0.62, 0.78, 0.072],
        [0, 0.08, -0.132, 1.2, 1.18, 0.58, 0.112],
        [-0.04, 0.252, 0.082, 1.25, 0.42, 0.54, 0.055],
        [0.055, 0.244, 0.074, 0.95, 0.38, 0.5, 0.048],
      ];
      for (const [nx, ny, nz, sx, sy, sz, rad] of bobWaves) {
        const w = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        w.scale.set(sx, sy, sz);
        w.position.set(nx, ny, nz);
        w.castShadow = true;
        addNode(head, w);
      }

      const pinkSatinMat = new THREE.MeshPhysicalMaterial({
        color: 0xf472b6,
        roughness: 0.24,
        metalness: 0.12,
        clearcoat: 0.9,
        emissive: 0xdb2777,
        emissiveIntensity: 0.18,
      });
      const pearlMat = new THREE.MeshPhysicalMaterial({
        color: 0xfdfdfd,
        roughness: 0.12,
        metalness: 0.15,
        clearcoat: 1.0,
      });

      // Pink satin headband + centered oversized glam pink satin bow with pearl centerpiece
      const satinBand = new THREE.Mesh(
        new THREE.TorusGeometry(0.118, 0.013, 8, 24, Math.PI * 1.05),
        pinkSatinMat
      );
      satinBand.position.set(0, 0.22, 0.018);
      satinBand.rotation.z = -Math.PI * 0.025;
      addNode(head, satinBand);

      const bowGrp = new THREE.Group();
      bowGrp.position.set(0, 0.342, 0.028);
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.SphereGeometry(0.054, 12, 10), pinkSatinMat);
        loop.scale.set(1.38, 0.74, 0.48);
        loop.position.set(side * 0.06, 0.008, 0);
        loop.rotation.z = side * 0.22;
        bowGrp.add(loop);
      }
      const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 8), pearlMat);
      bowCenter.position.set(0, 0.004, 0.014);
      bowGrp.add(bowCenter);
      addNode(head, bowGrp);

      // Pearl stud earrings
      for (const side of [-1, 1]) {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), pearlMat);
        stud.position.set(side * 0.118, 0.105, 0.015);
        addNode(head, stud);
      }

      // Classic white pearl necklace around collar
      if (torso) {
        const pearlCount = 14;
        for (let i = 0; i < pearlCount; i++) {
          const ang = (i / pearlCount) * Math.PI * 2;
          const bead = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 8, 8), pearlMat);
          bead.position.set(Math.sin(ang) * 0.095, 0.402, Math.cos(ang) * 0.092);
          addNode(torso, bead);
        }
      }

      // White satin opera-glove cuffs with gold trim rings
      for (const [arm, side] of [[armL, -1], [armR, 1]]) {
        if (!arm) continue;
        const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.05, 0.068, 16), pearlMat);
        cuff.position.set(side * 0.012, -0.09, 0);
        addNode(arm, cuff);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.006, 8, 18), metalMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(side * 0.012, -0.056, 0);
        addNode(arm, rim);
      }
    } else if (style === 'garrison_teach') {
      // MR. GARRISON: shiny bald dome + fluffy silver-gray horseshoe side/back hair tufts + thin round gold-rimmed glasses + green collared teacher shirt + Mr. Hat hand puppet on right arm!
      const baldMat = this.skinMats[0]?.mat || new THREE.MeshPhysicalMaterial({
        color: palette.skin ?? 0xe8bfa2,
        roughness: 0.32,
        clearcoat: 0.35,
      });
      const baldDome = new THREE.Mesh(new THREE.SphereGeometry(0.126, 16, 14), baldMat);
      baldDome.scale.set(1.04, 0.88, 1.05);
      baldDome.position.set(0, 0.236, -0.004);
      baldDome.castShadow = true;
      addNode(head, baldDome);

      // Fluffy silver-gray horseshoe hair fringe around sides & back
      const tufts = [
        [-0.126, 0.172, -0.012, 0.56, 0.72, 0.92, 0.066],
        [0.126, 0.172, -0.012, 0.56, 0.72, 0.92, 0.066],
        [-0.105, 0.165, -0.088, 0.74, 0.68, 0.68, 0.062],
        [0.105, 0.165, -0.088, 0.74, 0.68, 0.68, 0.062],
        [0, 0.155, -0.118, 1.15, 0.64, 0.55, 0.068],
      ];
      for (const [gx, gy, gz, sx, sy, sz, rad] of tufts) {
        const t = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), hairMat);
        t.scale.set(sx, sy, sz);
        t.position.set(gx, gy, gz);
        t.castShadow = true;
        addNode(head, t);
      }

      // Thin round gold-rimmed teacher glasses
      const wireGold = new THREE.MeshPhysicalMaterial({
        color: 0xeab308,
        roughness: 0.18,
        metalness: 0.92,
        clearcoat: 0.9,
      });
      const clearLens = new THREE.MeshPhysicalMaterial({
        color: 0xe0f2fe,
        roughness: 0.05,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.28,
      });
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.0042, 8, 20), wireGold);
        rim.position.set(side * 0.044, 0.184, 0.118);
        addNode(head, rim);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.034, 18), clearLens);
        lens.position.set(side * 0.044, 0.184, 0.119);
        addNode(head, lens);
        const temple = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.005, 0.11), wireGold);
        temple.position.set(side * 0.084, 0.186, 0.064);
        addNode(head, temple);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.005, 0.005), wireGold);
      bridge.position.set(0, 0.188, 0.119);
      addNode(head, bridge);

      // Forest-green collared shirt + white undershirt V-neck peak + button placket
      const greenShirtMat = new THREE.MeshPhysicalMaterial({
        color: 0x2e7d32,
        roughness: 0.55,
        clearcoat: 0.12,
      });
      const whiteFeltMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
      const blackBandMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });
      addCollar(greenShirtMat, 0xd6b98c);
      if (torso) {
        const undershirt = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.085, 3), whiteFeltMat);
        undershirt.rotation.x = Math.PI;
        undershirt.position.set(0, 0.365, 0.112);
        addNode(torso, undershirt);

        for (let b = 0; b < 3; b++) {
          const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 10), whiteFeltMat);
          btn.rotation.x = Math.PI / 2;
          btn.position.set(0, 0.285 - b * 0.055, 0.132);
          addNode(torso, btn);
        }
      }

      // Iconic Mr. Hat hand puppet perched on right forearm/hand!
      if (armR) {
        const mrHat = new THREE.Group();
        mrHat.position.set(0.015, -0.34, 0.045);
        mrHat.rotation.x = -0.3;

        const puppetHead = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 10), whiteFeltMat);
        puppetHead.scale.set(0.92, 1.15, 0.95);
        mrHat.add(puppetHead);

        // Googly eyes
        for (const side of [-1, 1]) {
          const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), whiteFeltMat);
          eyeWhite.position.set(side * 0.02, 0.012, 0.048);
          mrHat.add(eyeWhite);
          const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 8), blackBandMat);
          pupil.position.set(side * 0.02, 0.012, 0.059);
          mrHat.add(pupil);
        }

        // Miniature green fedora hat on Mr. Hat
        const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.075, 0.01, 16), greenShirtMat);
        hatBrim.position.set(0, 0.056, 0);
        mrHat.add(hatBrim);
        const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.058, 16), greenShirtMat);
        hatCrown.position.set(0, 0.088, 0);
        mrHat.add(hatCrown);
        const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.053, 0.014, 16), blackBandMat);
        hatBand.position.set(0, 0.068, 0);
        mrHat.add(hatBand);

        addNode(armR, mrHat);
      }
    } else if (style === 'hillary_suit') {
      // HILLARY CLINTON: sleek layered blonde power-bob + pearl stud earrings + royal-blue pantsuit blazer collar, crisp V-lapels & golden star lapel pin!
      const bobLobes = [
        [0, 0.258, -0.015, 1.18, 0.78, 1.15, 0.118],
        [-0.122, 0.165, -0.01, 0.56, 1.12, 0.96, 0.082],
        [0.122, 0.165, -0.01, 0.56, 1.12, 0.96, 0.082],
        [0, 0.155, -0.115, 1.22, 1.05, 0.62, 0.086],
        [-0.068, 0.242, 0.086, 0.85, 0.42, 0.55, 0.068],
        [0.072, 0.236, 0.082, 0.82, 0.42, 0.55, 0.064],
      ];
      for (const [bx, by, bz, sx, sy, sz, rad] of bobLobes) {
        const lobe = new THREE.Mesh(new THREE.SphereGeometry(rad, 12, 10), hairMat);
        lobe.scale.set(sx, sy, sz);
        lobe.position.set(bx, by, bz);
        lobe.castShadow = true;
        addNode(head, lobe);
      }
      // Classic pearl stud earrings
      for (const side of [-1, 1]) {
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), pearlMat);
        stud.position.set(side * 0.118, 0.145, 0.008);
        addNode(head, stud);
      }
      // Royal-blue pantsuit blazer collar + notched lapels + patriotic gold star lapel pin
      const suitMat = new THREE.MeshPhysicalMaterial({
        color: 0x1d4ed8,
        roughness: 0.42,
        metalness: 0.08,
        clearcoat: 0.25,
      });
      addCollar(suitMat, 0xfacc15);
      if (torso) {
        for (const side of [-1, 1]) {
          const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.18, 0.022), suitMat);
          lapel.position.set(side * 0.062, 0.305, 0.126);
          lapel.rotation.z = side * -0.26;
          addNode(torso, lapel);
        }
        // Pearl necklace strand
        for (let i = -3; i <= 3; i++) {
          const ang = i * 0.22;
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), pearlMat);
          p.position.set(Math.sin(ang) * 0.082, 0.382 - Math.cos(ang) * 0.012, Math.cos(ang) * 0.095);
          addNode(torso, p);
        }
        // Patriotic gold star pin on left lapel
        const starPin = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), metalMat);
        starPin.scale.set(1.1, 1.1, 0.4);
        starPin.position.set(-0.075, 0.325, 0.144);
        addNode(torso, starPin);
      }
    } else if (style === 'teresa_habit') {
      // MOTHER TERESA: iconic white cotton sari habit/wimple with crisp royal-blue triple border stripes + gleaming silver cross medallion!
      const whiteSariMat = new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        roughness: 0.68,
        metalness: 0.02,
        clearcoat: 0.08,
        side: THREE.DoubleSide,
      });
      const blueTrimMat = new THREE.MeshPhysicalMaterial({
        color: 0x1d4ed8,
        roughness: 0.52,
        metalness: 0.06,
      });
      // Draped white habit hood wrapping crown, sides & back of head
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.144, 18, 14), whiteSariMat);
      hood.scale.set(1.06, 1.05, 1.08);
      hood.position.set(0, 0.195, -0.022);
      hood.castShadow = true;
      addNode(head, hood);

      // Iconic blue-bordered headband arch framing forehead
      const blueBand = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.015, 10, 24, Math.PI * 1.18), blueTrimMat);
      blueBand.position.set(0, 0.186, 0.042);
      blueBand.rotation.z = -0.09 * Math.PI;
      blueBand.rotation.x = 0.22;
      addNode(head, blueBand);

      const innerWhiteBand = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.011, 8, 24, Math.PI * 1.16), whiteSariMat);
      innerWhiteBand.position.set(0, 0.184, 0.056);
      innerWhiteBand.rotation.z = -0.08 * Math.PI;
      innerWhiteBand.rotation.x = 0.22;
      addNode(head, innerWhiteBand);

      // Flowing side & back veil drape falling neatly to shoulders
      const veilBack = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.175, 0.26, 16, 1, true, Math.PI * 0.55, Math.PI * 0.9), whiteSariMat);
      veilBack.position.set(0, 0.08, -0.02);
      veilBack.castShadow = true;
      addNode(head, veilBack);

      // Shoulder sari shawl with iconic blue stripes + silver cross medallion on chest
      if (torso) {
        const shawl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.21, 0.14, 18, 1, true), whiteSariMat);
        shawl.position.set(0, 0.365, -0.005);
        addNode(torso, shawl);

        const shawlTrim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.012, 8, 22), blueTrimMat);
        shawlTrim.rotation.x = Math.PI / 2;
        shawlTrim.position.set(0, 0.305, -0.005);
        addNode(torso, shawlTrim);

        // Gleaming silver cross pendant
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.082, 0.012), steelMat);
        crossV.position.set(0, 0.285, 0.148);
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.015, 0.012), steelMat);
        crossH.position.set(0, 0.304, 0.148);
        addNode(torso, crossV);
        addNode(torso, crossH);
      }
    } else if (style === 'mia_specs') {
      // MIA KHALIFA: signature thick black-rimmed rectangular glasses + long glossy flowing dark wavy brunette hair + gold hoop earrings & sleek choker!
      const frameMat = new THREE.MeshPhysicalMaterial({
        color: 0x0b0b0f,
        roughness: 0.16,
        metalness: 0.18,
        clearcoat: 0.95,
      });
      const glassLens = new THREE.MeshPhysicalMaterial({
        color: 0xe2f2ff,
        roughness: 0.04,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.26,
      });
      // Thick rectangular black-rimmed glasses
      for (const side of [-1, 1]) {
        const cx = side * 0.046;
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.009, 0.012), frameMat);
        topBar.position.set(cx, 0.204, 0.121);
        const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.007, 0.012), frameMat);
        botBar.position.set(cx, 0.168, 0.121);
        const outBar = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.04, 0.012), frameMat);
        outBar.position.set(cx + side * 0.031, 0.186, 0.121);
        const inBar = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.04, 0.012), frameMat);
        inBar.position.set(cx - side * 0.03, 0.186, 0.121);
        const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.056, 0.03), glassLens);
        lens.position.set(cx, 0.186, 0.121);
        const temple = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.009, 0.115), frameMat);
        temple.position.set(side * 0.082, 0.194, 0.066);
        addNode(head, topBar);
        addNode(head, botBar);
        addNode(head, outBar);
        addNode(head, inBar);
        addNode(head, lens);
        addNode(head, temple);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.008, 0.01), frameMat);
      bridge.position.set(0, 0.196, 0.122);
      addNode(head, bridge);

      // Long flowing glossy dark brunette hair cascading past shoulders + sleek center part
      const crown = new THREE.Mesh(new THREE.SphereGeometry(0.126, 16, 12), hairMat);
      crown.scale.set(1.12, 0.86, 1.12);
      crown.position.set(0, 0.244, -0.012);
      crown.castShadow = true;
      addNode(head, crown);
      for (const side of [-1, 1]) {
        const wave1 = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), hairMat);
        wave1.scale.set(0.62, 1.85, 0.85);
        wave1.position.set(side * 0.118, 0.095, -0.025);
        wave1.castShadow = true;
        addNode(head, wave1);
        const wave2 = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), hairMat);
        wave2.scale.set(0.65, 1.7, 0.78);
        wave2.position.set(side * 0.105, -0.045, -0.055);
        wave2.castShadow = true;
        addNode(head, wave2);
      }
      makeTailStrand(tailParent, 0, tailBaseY - 0.02, tailBaseZ - 0.02, 0, 1.65, 1.35, frameMat);

      // Sleek black & gold choker collar
      if (torso) {
        const choker = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.011, 8, 20), frameMat);
        choker.rotation.x = Math.PI / 2;
        choker.position.set(0, 0.41, 0.005);
        addNode(torso, choker);
        const pendant = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), metalMat);
        pendant.position.set(0, 0.39, 0.092);
        addNode(torso, pendant);
      }
    }
  }

  applyPalette(palette, detailStyle = null) {
    const setGroup = (arr, hex, mapTex = null) => {
      if (hex == null && !mapTex) return;
      for (const e of arr) {
        if (mapTex) {
          e.mat.map = mapTex;
          e.mat.needsUpdate = true;
          e.baseColor.setHex(0xffffff);
          e.mat.color.setHex(0xffffff);
        } else {
          e.mat.map = null;
          e.mat.needsUpdate = true;
          e.baseColor.setHex(hex);
          e.mat.color.setHex(hex);
        }
      }
    };

    const pattern = detailStyle?.pattern || 'stripes';
    const gearTex = palette.gear1 != null && palette.gear2 != null
      ? makeGearTexture(palette.gear1, palette.gear2, pattern)
      : null;
    const hairTex = palette.hair != null ? makeHairTexture(palette.hair) : null;
    const bootTex = palette.boot != null
      ? makeBootTexture(palette.boot, palette.gear2 ?? 0xfacc15)
      : null;

    this.currentPalette = palette;
    const legoSkinHex = new THREE.Color(palette.skin ?? 0xffd428)
      .lerp(new THREE.Color(0xffd428), 0.62)
      .getHex();
    setGroup(this.skinMats, legoSkinHex);
    if (this.legoFaceMat) {
      this.legoFaceMat.map = makeLegoFaceTexture(palette.skin ?? 0xffd428, palette.lips ?? 0xdc2626);
      this.legoFaceMat.color.setHex(0xffffff);
      this.legoFaceMat.needsUpdate = true;
    }
    setGroup(this.gear1Mats, palette.gear1, gearTex);
    setGroup(this.gear2Mats, palette.gear2);
    setGroup(this.bootMats, palette.boot, bootTex);
    setGroup(this.hairMats, palette.hair, hairTex);
    if (palette.eye != null) setGroup(this.eyeMats, palette.eye);
    if (palette.lips != null) setGroup(this.lipMats, palette.lips);
    if (palette.gear2 != null && this.accentMetalMat) {
      this.accentMetalMat.color.setHex(palette.gear2);
    }
    if (palette.gear2 != null && this.strikeTrailMat) {
      this.strikeTrailMat.color.setHex(palette.gear2).multiplyScalar(1.45);
    }
    if (palette.gear1 != null && this.accentGemMat) {
      this.accentGemMat.color.setHex(palette.gear1);
      this.accentGemMat.emissive.setHex(palette.gear1);
    }

    this._buildSignatureDetails(detailStyle?.headgear || 'flame', palette);
    this.updateMudVisuals();
  }

  reset(startPos, facing = 0) {
    this.pos = startPos.clone();
    this.pos.y = this.ringY;
    this.vel = new THREE.Vector3();
    this.facing = facing;
    this.heightOffset = 0;

    this.hp = 100;
    this.maxHp = 100;
    this.stamina = 100;
    this.hype = 0;
    this.muddy = 0; // 0..100 dynamic mud coating!

    this.state = 'idle';
    this.stateTime = 0;
    this.stateDuration = 0;
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.hitApplied = false;
    this.invulnTimer = 0;
    this.parryWindow = 0;
    this.blocking = false;
    this.mudBlindTimer = 0;
    this.ropeBoostTimer = 0;
    this.catchWindowTimer = 0;

    this.animClock = Math.random() * 10;
    this.stepSplashTimer = 0;

    this.setLegoScattered(false);
    this.updateMudVisuals();
    this.syncTransform();
  }

  addMud(amount) {
    this.muddy = Math.min(100, this.muddy + amount);
    this.updateMudVisuals();
  }

  updateMudVisuals() {
    const ratio = this.muddy / 100;
    const t = ratio * 0.56;
    for (const entry of this.materials) {
      if (entry.skipMud) continue;
      entry.mat.color.copy(entry.baseColor).lerp(MUD_COLOR, t);
      // Wet mud makes skin & gear glossier under spotlights!
      entry.mat.roughness = THREE.MathUtils.lerp(entry.baseRoughness, 0.12, ratio);
      entry.mat.clearcoat = THREE.MathUtils.lerp(entry.baseClearcoat ?? 0.2, 1.0, ratio);
    }

    // Grow 3D mud splatter patches progressively as muddy% climbs
    for (const b of this.mudBlobs) {
      if (this.muddy >= b.minMud) {
        const f = THREE.MathUtils.clamp((this.muddy - b.minMud) / 35, 0.35, 1.15);
        b.mesh.visible = true;
        b.mesh.scale.set(
          b.targetScale[0] * f,
          b.targetScale[1] * f,
          b.targetScale[2] * f
        );
      } else {
        b.mesh.visible = false;
      }
    }
  }

  setState(newState, duration = 0) {
    this.state = newState;
    this.stateTime = 0;
    this.stateDuration = duration;
    this.hitApplied = false;
  }

  canAct() {
    return this.state === 'idle' || this.state === 'move' || this.state === 'block';
  }

  isDown() {
    return this.state === 'knockdown' || this.state === 'pinned';
  }

  syncTransform() {
    this.group.position.set(this.pos.x, this.pos.y + this.heightOffset, this.pos.z);
    this.group.rotation.set(0, this.facing, 0);
  }

  updateAnimation(dt) {
    this.animClock += dt;
    this.stateTime += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.parryWindow > 0) this.parryWindow = Math.max(0, this.parryWindow - dt);
    if (this.comboResetTimer > 0) {
      this.comboResetTimer = Math.max(0, this.comboResetTimer - dt);
      if (this.comboResetTimer === 0) this.comboStep = 0;
    }
    if (this.mudBlindTimer > 0) this.mudBlindTimer = Math.max(0, this.mudBlindTimer - dt);
    if (this.ropeBoostTimer > 0) this.ropeBoostTimer = Math.max(0, this.ropeBoostTimer - dt);
    if (this.catchWindowTimer > 0) this.catchWindowTimer = Math.max(0, this.catchWindowTimer - dt);

    const j = this.joints;
    const t = this.animClock;
    const st = this.stateTime;
    const speed = Math.hypot(this.vel.x, this.vel.z);

    // Target pose accumulator (lerped smoothly so transitions look fluid!)
    const target = {
      modelRotX: 0,
      modelRotZ: 0,
      modelPosY: 0,
      pelvisY: this.basePelvisY,
      pelvisRotY: 0,
      torsoX: 0.12,
      torsoY: 0,
      torsoZ: 0,
      headX: -0.05,
      headY: 0,
      hairX: 0.15,
      hairZ: 0,
      armLX: -0.65, armLZ: -0.28, forearmLX: -0.95,
      armRX: -0.75, armRZ: 0.28,  forearmRX: -0.95,
      legLX: -0.18, legLZ: -0.09, shinLX: 0.32,
      legRX: 0.14,  legRZ: 0.09,  shinRX: 0.24,
    };

    switch (this.state) {
      case 'idle': {
        const bob = Math.sin(t * 5.2);
        target.pelvisY = this.basePelvisY - 0.04 + bob * 0.028;
        target.torsoX = 0.16 + bob * 0.03;
        target.torsoY = Math.sin(t * 2.6) * 0.12;
        target.armLX = -0.82 + bob * 0.08;
        target.armRX = -0.92 - bob * 0.08;
        target.forearmLX = -1.1;
        target.forearmRX = -1.15;
        target.hairX = 0.15 + Math.sin(t * 5.2 - 0.5) * 0.15;
        break;
      }

      case 'move': {
        const freq = 9.5 + speed * 0.8;
        const sw = Math.sin(t * freq);
        const amp = Math.min(1, speed / 3.2);
        target.pelvisY = this.basePelvisY - 0.05 + Math.abs(sw) * 0.045 * amp;
        target.torsoX = 0.24 * amp + 0.08;
        target.torsoY = sw * 0.22 * amp;
        target.legLX = sw * 0.62 * amp;
        target.legRX = -sw * 0.62 * amp;
        target.shinLX = Math.max(0.15, -sw * 0.72 * amp + 0.35);
        target.shinRX = Math.max(0.15, sw * 0.72 * amp + 0.35);
        target.armLX = -0.65 - sw * 0.52 * amp;
        target.armRX = -0.65 + sw * 0.52 * amp;
        target.forearmLX = -0.95;
        target.forearmRX = -0.95;
        target.hairX = 0.35 + amp * 0.35 + Math.sin(t * freq - 0.7) * 0.22;
        break;
      }

      case 'dash': {
        target.torsoX = 0.52;
        target.pelvisY = this.basePelvisY - 0.10;
        target.armLX = 0.55;
        target.armRX = 0.55;
        target.legLX = -0.55;
        target.shinLX = 0.85;
        target.legRX = 0.55;
        target.shinRX = 0.65;
        target.hairX = 0.85;
        break;
      }

      case 'strike': {
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        const punch = Math.sin(p * Math.PI);
        if (this.comboStep === 1) {
          target.torsoY = -0.55 * punch;
          target.torsoX = 0.22;
          target.armRX = -0.7 - 0.95 * punch;
          target.armRZ = 0.15 + 0.25 * punch;
          target.forearmRX = -1.1 + 0.95 * punch;
          target.armLX = -0.45 + 0.4 * punch;
        } else if (this.comboStep === 2) {
          target.torsoY = 0.8 * punch;
          target.torsoX = 0.25;
          target.armLX = -1.45 * punch - 0.3;
          target.armLZ = -1.15 * punch - 0.2;
          target.forearmLX = -0.25;
          target.armRX = -0.35;
        } else {
          // 360° WHIRLWIND CLOTHESLINE FINISHER!
          target.pelvisRotY = p * Math.PI * 2;
          target.torsoX = 0.32;
          target.armLX = -1.5;
          target.armLZ = -1.35;
          target.forearmLX = -0.15;
          target.armRX = -1.5;
          target.armRZ = 1.35;
          target.forearmRX = -0.15;
        }
        target.hairZ = punch * 0.65;
        break;
      }

      case 'spin_kick': {
        // 360° Tornado Spin Kick!
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        const arc = Math.sin(p * Math.PI);
        target.modelPosY = arc * 0.62;
        target.pelvisRotY = p * Math.PI * 2;
        target.torsoX = -0.22 * arc;
        target.legRX = -1.55 * arc;
        target.legRZ = 0.45 * arc;
        target.shinRX = 0.1;
        target.legLX = 0.35 * arc;
        target.shinLX = 0.7;
        target.armLX = -0.9;
        target.armLZ = -0.95;
        target.armRX = -0.9;
        target.armRZ = 0.95;
        target.hairX = 0.95;
        break;
      }

      case 'mud_sweep': {
        // Low baseball-slide mud sweep tackle!
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        const slide = Math.sin(p * Math.PI);
        target.modelPosY = -0.28 * slide;
        target.modelRotX = -0.95 * slide;
        target.pelvisY = this.basePelvisY - 0.25 * slide;
        target.legRX = -1.35 * slide;
        target.shinRX = 0.1;
        target.legLX = 0.45 * slide;
        target.shinLX = 1.1;
        target.armLX = 0.65;
        target.armRX = -0.8;
        target.hairX = 0.85;
        break;
      }

      case 'hurricanrana': {
        // Flashy airborne luchadora headscissors flip!
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        const arc = Math.sin(p * Math.PI);
        target.modelPosY = arc * 1.25;
        target.modelRotX = p * Math.PI * 2;
        target.legLX = -0.95;
        target.legRX = -0.95;
        target.legLZ = -0.35;
        target.legRZ = 0.35;
        target.shinLX = 0.45;
        target.shinRX = 0.45;
        target.armLX = -1.6;
        target.armRX = -1.6;
        target.hairX = 1.2;
        break;
      }

      case 'bunghole_move': {
        // THE GREAT CORNHOLIO SPECIAL: "THE BUNGHOLE"!
        // Phase 1: Iconic Cornholio arms-overhead frantic pose -> Phase 2: Sky-arcing 180° Atomic Hip-Drop!
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        if (p < 0.34) {
          const shake = Math.sin(t * 44) * 0.16;
          target.pelvisY = this.basePelvisY - 0.10;
          target.torsoX = -0.18;
          target.torsoZ = shake;
          target.headX = -0.22;
          target.armLX = -3.05;
          target.armRX = -3.05;
          target.armLZ = -0.28 + shake;
          target.armRZ = 0.28 + shake;
          target.forearmLX = -1.25;
          target.forearmRX = -1.25;
          target.legLX = -0.35;
          target.legRX = 0.35;
        } else {
          const air = (p - 0.34) / 0.66;
          const arc = Math.sin(air * Math.PI);
          target.modelPosY = arc * 1.48;
          target.pelvisRotY = Math.min(1, air * 1.65) * Math.PI;
          target.torsoX = 0.55;
          target.armLX = -2.4;
          target.armRX = -2.4;
          target.armLZ = -0.75;
          target.armRZ = 0.75;
          target.legLX = -1.15 * arc;
          target.legRX = -1.15 * arc;
          target.shinLX = 0.55;
          target.shinRX = 0.55;
          target.hairX = 1.25;
        }
        break;
      }

      case 'suplex_attacker': {
        // High-arching overhead German Suplex!
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        const arch = Math.sin(p * Math.PI);
        target.modelPosY = arch * 0.35;
        target.modelRotX = -1.25 * arch;
        target.torsoX = -0.65 * arch;
        target.armLX = -1.85;
        target.armRX = -1.85;
        target.forearmLX = -0.8;
        target.forearmRX = -0.8;
        target.legLX = 0.35;
        target.legRX = 0.35;
        break;
      }

      case 'mud_dunk_attacker': {
        // Face-first mud pit dunk!
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        const dip = Math.sin(p * Math.PI);
        target.pelvisY = this.basePelvisY - 0.34 * dip;
        target.torsoX = 0.95 * dip;
        target.armLX = -1.3;
        target.armRX = -1.3;
        target.forearmLX = -0.35;
        target.forearmRX = -0.35;
        target.legLX = -0.55;
        target.shinLX = 0.95;
        target.legRX = -0.55;
        target.shinRX = 0.95;
        break;
      }

      case 'block': {
        // Tight defensive cross-arm guard!
        target.pelvisY = this.basePelvisY - 0.10;
        target.torsoX = 0.25;
        target.armLX = -1.45;
        target.armLZ = 0.38;
        target.forearmLX = -1.45;
        target.armRX = -1.45;
        target.armRZ = -0.38;
        target.forearmRX = -1.45;
        target.legLX = -0.25;
        target.legRX = 0.25;
        target.shinLX = 0.45;
        target.shinRX = 0.45;
        break;
      }

      case 'taunt': {
        // Sassy WWF crowd-popping double flex & hip sway!
        const sway = Math.sin(t * 9.0);
        target.pelvisY = this.basePelvisY + Math.abs(sway) * 0.05;
        target.torsoX = -0.18;
        target.torsoY = sway * 0.32;
        target.armLX = -1.75;
        target.armLZ = -1.15;
        target.forearmLX = -1.45;
        target.armRX = -1.75;
        target.armRZ = 1.15;
        target.forearmRX = -1.45;
        target.headX = -0.18;
        target.hairX = 0.45 + sway * 0.25;
        break;
      }

      case 'dropkick': {
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        const arc = Math.sin(p * Math.PI);
        target.modelPosY = arc * 0.75;
        target.modelRotX = -1.15 * arc;
        target.legLX = -1.2 * arc;
        target.legRX = -1.2 * arc;
        target.shinLX = 0.12;
        target.shinRX = 0.12;
        target.armLX = 0.6;
        target.armRX = 0.6;
        target.armLZ = -0.8;
        target.armRZ = 0.8;
        target.hairX = 0.9;
        break;
      }

      case 'mud_scoop': {
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        if (p < 0.45) {
          target.pelvisY = this.basePelvisY - 0.28;
          target.torsoX = 0.75;
          target.armRX = -1.0;
          target.forearmRX = -0.3;
          target.legLX = -0.55;
          target.shinLX = 0.95;
          target.legRX = -0.45;
          target.shinRX = 0.85;
        } else {
          const tp = (p - 0.45) / 0.55;
          target.torsoY = -0.65 * Math.sin(tp * Math.PI);
          target.torsoX = 0.15;
          target.armRX = -2.2 + tp * 1.4;
          target.forearmRX = -0.2;
        }
        break;
      }

      case 'mud_catch': {
        target.pelvisY = this.basePelvisY - 0.08;
        target.torsoX = 0.1;
        target.armLX = -1.35;
        target.armRX = -1.35;
        target.armLZ = 0.18;
        target.armRZ = -0.18;
        target.forearmLX = -0.5;
        target.forearmRX = -0.5;
        break;
      }

      case 'grapple': {
        const struggle = Math.sin(t * 18);
        target.pelvisY = this.basePelvisY - 0.12;
        target.torsoX = 0.35;
        target.torsoY = struggle * 0.2;
        target.armLX = -1.45;
        target.armRX = -1.45;
        target.armLZ = -0.12;
        target.armRZ = 0.12;
        target.forearmLX = -0.65;
        target.forearmRX = -0.65;
        target.legLX = -0.35;
        target.legRX = 0.28;
        target.shinLX = 0.55;
        target.shinRX = 0.45;
        break;
      }

      case 'slam_attacker': {
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        if (p < 0.55) {
          const lift = p / 0.55;
          target.pelvisY = this.basePelvisY - 0.08 + lift * 0.1;
          target.torsoX = -0.22 * lift;
          target.armLX = -2.75 * lift - 0.3;
          target.armRX = -2.75 * lift - 0.3;
          target.forearmLX = -0.3;
          target.forearmRX = -0.3;
        } else {
          const drop = (p - 0.55) / 0.45;
          target.pelvisY = this.basePelvisY - 0.22 * Math.sin(drop * Math.PI);
          target.torsoX = 0.72 * Math.sin(drop * Math.PI);
          target.armLX = -0.8;
          target.armRX = -0.8;
          target.legLX = -0.45;
          target.shinLX = 0.8;
        }
        break;
      }

      case 'slam_victim': {
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        if (p < 0.55) {
          const lift = p / 0.55;
          target.modelPosY = 0.15 + lift * 1.15;
          target.modelRotZ = lift * (Math.PI / 2);
          target.armLX = -2.2;
          target.armRX = -2.2;
          target.legLX = 0.3;
          target.legRX = -0.3;
        } else {
          const drop = (p - 0.55) / 0.45;
          target.modelPosY = Math.max(0.18, 1.3 * (1 - drop * drop));
          target.modelRotX = -Math.PI / 2 * Math.min(1, drop * 1.4);
          target.armLZ = -0.9;
          target.armRZ = 0.9;
        }
        break;
      }

      case 'finisher_attacker': {
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        const jump = Math.sin(p * Math.PI);
        target.modelPosY = jump * 1.55;
        target.torsoX = 0.4 * jump;
        target.armLX = -2.6;
        target.armRX = -2.6;
        target.armLZ = -0.5;
        target.armRZ = 0.5;
        target.legLX = -0.5;
        target.legRX = 0.4;
        target.hairX = 1.1;
        break;
      }

      case 'hitstun': {
        const recoil = Math.sin(Math.min(1, st / 0.28) * Math.PI);
        target.torsoX = -0.42 * recoil;
        target.headX = -0.35 * recoil;
        target.armLX = -0.3;
        target.armRX = -0.3;
        target.armLZ = -0.65;
        target.armRZ = 0.65;
        break;
      }

      case 'knockdown':
      case 'pinned': {
        target.modelRotX = -Math.PI / 2;
        target.modelPosY = 0.16;
        const wiggle = this.state === 'pinned' ? Math.sin(t * 22) * 0.15 : 0;
        target.armLX = -0.3;
        target.armRX = -0.3;
        target.armLZ = -0.85 + wiggle;
        target.armRZ = 0.85 - wiggle;
        target.legLX = 0.08 + wiggle;
        target.legRX = 0.08 - wiggle;
        target.shinLX = 0.22;
        target.shinRX = 0.22;
        break;
      }

      case 'pin_attacker': {
        target.pelvisY = this.basePelvisY - 0.36;
        target.torsoX = 0.85;
        target.armLX = -1.4;
        target.armRX = -1.4;
        target.forearmLX = -0.5;
        target.forearmRX = -0.5;
        target.legLX = -0.75;
        target.shinLX = 1.3;
        target.legRX = -0.65;
        target.shinRX = 1.2;
        break;
      }

      case 'victory': {
        const pump = Math.sin(t * 4.5) * 0.12;
        target.pelvisY = this.basePelvisY + Math.abs(Math.sin(t * 3.0)) * 0.05;
        target.torsoX = -0.14;
        target.armLX = -1.6 + pump;
        target.armLZ = -1.1;
        target.forearmLX = -1.45;
        target.armRX = -1.6 - pump;
        target.armRZ = 1.1;
        target.forearmRX = -1.45;
        target.headX = -0.18;
        target.hairX = 0.3 + pump;
        break;
      }

      case 'dizzy': {
        const sway = Math.sin(t * 4.2);
        target.pelvisY = this.basePelvisY - 0.08 + Math.abs(sway) * 0.03;
        target.torsoX = 0.24 + Math.cos(t * 3.1) * 0.09;
        target.torsoZ = sway * 0.28;
        target.headX = 0.32;
        target.headY = Math.sin(t * 5.6) * 0.42;
        target.armLX = -0.2 + sway * 0.25;
        target.armRX = -0.2 - sway * 0.25;
        target.armLZ = -0.55;
        target.armRZ = 0.55;
        target.legLX = -0.22;
        target.legRX = 0.18;
        target.shinLX = 0.42;
        target.shinRX = 0.38;
        target.hairZ = sway * 0.3;
        break;
      }

      case 'fatality_attacker': {
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        if (p < 0.20) {
          // Power-up crouch & flex charge
          const c = p / 0.20;
          target.pelvisY = this.basePelvisY - 0.16 * c;
          target.torsoX = 0.35 * c;
          target.armLX = -1.9 * c;
          target.armRX = -1.9 * c;
          target.armLZ = -0.95;
          target.armRZ = 0.95;
          target.headX = -0.25;
        } else if (p < 0.52) {
          // Sky-high meteor leap with spin!
          const air = (p - 0.20) / 0.32;
          const arc = Math.sin(air * Math.PI);
          target.modelPosY = arc * 3.35;
          target.pelvisRotY = air * Math.PI * 2;
          target.torsoX = 0.55;
          target.armLX = -2.7;
          target.armRX = -2.7;
          target.armLZ = -0.4;
          target.armRZ = 0.4;
          target.legLX = -0.65;
          target.legRX = 0.55;
          target.hairX = 1.3;
        } else if (p < 0.68) {
          // Impact ground-crush pose
          target.pelvisY = this.basePelvisY - 0.32;
          target.torsoX = 0.85;
          target.armLX = -1.2;
          target.armRX = -1.2;
          target.armLZ = -0.85;
          target.armRZ = 0.85;
          target.legLX = -0.65;
          target.legRX = -0.55;
          target.shinLX = 1.1;
          target.shinRX = 1.0;
        } else {
          // Triumphant dominant Fatality flex over the crater!
          const pump = Math.sin(t * 6.0) * 0.1;
          target.pelvisY = this.basePelvisY + 0.04;
          target.torsoX = -0.2;
          target.armLX = -2.3 + pump;
          target.armRX = -2.3 - pump;
          target.armLZ = -0.9;
          target.armRZ = 0.9;
          target.headX = -0.25;
        }
        break;
      }

      case 'fatality_victim': {
        const p = Math.min(1, st / Math.max(0.01, this.stateDuration));
        if (p < 0.50) {
          // Staggers and looks up in terror at incoming meteor slam!
          const sway = Math.sin(t * 6.5) * 0.18;
          target.pelvisY = this.basePelvisY - 0.06;
          target.torsoX = -0.25;
          target.torsoZ = sway;
          target.headX = -0.65;
          target.armLX = -2.1;
          target.armRX = -2.1;
          target.armLZ = -0.65;
          target.armRZ = 0.65;
        } else {
          // Slammed flat & buried deep into the mud crater!
          const sink = Math.min(1, (p - 0.50) / 0.18);
          target.modelRotX = -Math.PI / 2;
          target.modelPosY = THREE.MathUtils.lerp(0.18, -0.82, sink);
          target.armLX = -0.2;
          target.armRX = -0.2;
          target.armLZ = -1.1;
          target.armRZ = 1.1;
        }
        break;
      }
    }

    // Mud blind wobble overlay
    if (this.mudBlindTimer > 0 && (this.state === 'idle' || this.state === 'move')) {
      target.headY += Math.sin(t * 16) * 0.35;
      target.armRX = -1.75;
      target.forearmRX = -1.3;
    }

    // Smoothly interpolate joints
    const k = Math.min(1, dt * 15);
    this.model.rotation.x = THREE.MathUtils.lerp(this.model.rotation.x, target.modelRotX, k);
    this.model.rotation.z = THREE.MathUtils.lerp(this.model.rotation.z, target.modelRotZ, k);
    this.model.position.y = THREE.MathUtils.lerp(this.model.position.y, target.modelPosY, k);

    if (j.pelvis) {
      j.pelvis.position.y = THREE.MathUtils.lerp(j.pelvis.position.y, target.pelvisY, k);
      j.pelvis.rotation.y = THREE.MathUtils.lerp(j.pelvis.rotation.y, target.pelvisRotY, k);
    }
    if (j.torso) {
      j.torso.rotation.x = THREE.MathUtils.lerp(j.torso.rotation.x, target.torsoX, k);
      j.torso.rotation.y = THREE.MathUtils.lerp(j.torso.rotation.y, target.torsoY, k);
      j.torso.rotation.z = THREE.MathUtils.lerp(j.torso.rotation.z, target.torsoZ, k);
    }
    if (j.head) {
      j.head.rotation.x = THREE.MathUtils.lerp(j.head.rotation.x, target.headX, k);
      j.head.rotation.y = THREE.MathUtils.lerp(j.head.rotation.y, target.headY, k);
    }
    if (j.hairTail) {
      j.hairTail.rotation.x = THREE.MathUtils.lerp(j.hairTail.rotation.x, target.hairX, k * 0.7);
      j.hairTail.rotation.z = THREE.MathUtils.lerp(j.hairTail.rotation.z, target.hairZ, k * 0.7);
    }
    if (j.armL) {
      j.armL.rotation.x = THREE.MathUtils.lerp(j.armL.rotation.x, target.armLX, k);
      j.armL.rotation.z = THREE.MathUtils.lerp(j.armL.rotation.z, target.armLZ, k);
    }
    if (j.forearmL) j.forearmL.rotation.x = THREE.MathUtils.lerp(j.forearmL.rotation.x, target.forearmLX, k);
    if (j.armR) {
      j.armR.rotation.x = THREE.MathUtils.lerp(j.armR.rotation.x, target.armRX, k);
      j.armR.rotation.z = THREE.MathUtils.lerp(j.armR.rotation.z, target.armRZ, k);
    }
    if (j.forearmR) j.forearmR.rotation.x = THREE.MathUtils.lerp(j.forearmR.rotation.x, target.forearmRX, k);
    if (j.legL) {
      j.legL.rotation.x = THREE.MathUtils.lerp(j.legL.rotation.x, target.legLX, k);
      j.legL.rotation.z = THREE.MathUtils.lerp(j.legL.rotation.z, target.legLZ, k);
    }
    if (j.shinL) j.shinL.rotation.x = THREE.MathUtils.lerp(j.shinL.rotation.x, target.shinLX, k);
    if (j.legR) {
      j.legR.rotation.x = THREE.MathUtils.lerp(j.legR.rotation.x, target.legRX, k);
      j.legR.rotation.z = THREE.MathUtils.lerp(j.legR.rotation.z, target.legRZ, k);
    }
    if (j.shinR) j.shinR.rotation.x = THREE.MathUtils.lerp(j.shinR.rotation.x, target.shinRX, k);

    // Dynamic combat motion-blur crescent trail on punches, kicks, flips & finishers
    if (this.strikeTrail && this.strikeTrailMat) {
      const trailStates = ['strike', 'spin_kick', 'dropkick', 'hurricanrana', 'mud_sweep', 'bunghole_move', 'finisher_attacker', 'fatality_attacker'];
      if (trailStates.includes(this.state)) {
        const p = THREE.MathUtils.clamp(st / Math.max(0.05, this.stateDuration), 0, 1);
        const arcAlpha = Math.sin(p * Math.PI);
        this.strikeTrail.visible = arcAlpha > 0.08;
        this.strikeTrailMat.opacity = arcAlpha * 0.72;
        if (this.state === 'spin_kick' || (this.state === 'strike' && this.comboStep === 3)) {
          this.strikeTrail.position.set(0, 1.05, 0.05);
          this.strikeTrail.rotation.set(0, p * Math.PI * 2.4, 0.12);
          this.strikeTrail.scale.setScalar(1.18);
        } else if (this.state === 'mud_sweep') {
          this.strikeTrail.position.set(0, 0.28, 0.3);
          this.strikeTrail.rotation.set(0.15, (p - 0.5) * 1.4, 0);
          this.strikeTrail.scale.setScalar(1.05);
        } else if (this.state === 'finisher_attacker' || this.state === 'fatality_attacker') {
          this.strikeTrail.position.set(0, 1.2 + target.modelPosY * 0.5, 0.2);
          this.strikeTrail.rotation.set(0.35, p * Math.PI * 3.0, 0.3);
          this.strikeTrail.scale.setScalar(1.42);
        } else {
          this.strikeTrail.position.set(0, 1.18, 0.28);
          this.strikeTrail.rotation.set(0.22, (p - 0.5) * 2.2, this.comboStep === 2 ? -0.35 : 0.35);
          this.strikeTrail.scale.setScalar(0.95);
        }
      } else {
        this.strikeTrail.visible = false;
      }
    }

    // Pulse & bloom foot aura as Hype builds, igniting HDR gold at 100%!
    if (this.hype >= 100) {
      const pulse = 1.06 + Math.sin(t * 11) * 0.14;
      this.ringIndicator.scale.setScalar(pulse);
      this.ringIndicator.material.color.setHex(0xfef08a).multiplyScalar(1.45);
      this.ringIndicator.material.opacity = 0.85;
    } else {
      const hypeRatio = THREE.MathUtils.clamp(this.hype / 100, 0, 1);
      const baseHex = this.isPlayer ? 0xfacc15 : 0xc084fc;
      this.ringIndicator.scale.setScalar(0.96 + hypeRatio * 0.1 + Math.sin(t * 4) * 0.03);
      this.ringIndicator.material.color.setHex(baseHex).multiplyScalar(0.75 + hypeRatio * 0.45);
      this.ringIndicator.material.opacity = 0.42 + hypeRatio * 0.32;
    }
    if (this.contactShadow) {
      const airScale = Math.max(0.45, 1 - this.heightOffset * 0.35);
      this.contactShadow.scale.setScalar(airScale);
      this.contactShadow.position.y = Math.max(0.02, 0.025 - this.heightOffset);
    }

    this.syncTransform();
  }
}
