import * as THREE from 'three';

function makeSoftRippleTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(255,255,255,0)');
  g.addColorStop(0.74, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.86, 'rgba(255,255,255,0.38)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}

function makeSplashMistTexture() {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  // Organic clustered spray droplets
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 58);
  g.addColorStop(0, 'rgba(42, 20, 8, 0.82)');
  g.addColorStop(0.45, 'rgba(32, 14, 5, 0.45)');
  g.addColorStop(1, 'rgba(24, 10, 4, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const d = 18 + (i % 4) * 9;
    const r = 4 + (i % 3) * 3;
    ctx.fillStyle = 'rgba(34, 15, 6, 0.65)';
    ctx.beginPath();
    ctx.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCrownTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  // Jagged liquid mud crown silhouette fading smoothly at top and bottom
  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = '#281206';
  ctx.beginPath();
  ctx.moveTo(0, 128);
  const spikes = 16;
  for (let i = 0; i <= spikes; i++) {
    const x = (i / spikes) * 256;
    const peakY = i % 2 === 0 ? 12 + (i % 4) * 8 : 58 + (i % 3) * 7;
    ctx.lineTo(x, peakY);
  }
  ctx.lineTo(256, 128);
  ctx.closePath();
  ctx.fill();

  // Wet highlight glints on crown tips
  const rim = ctx.createLinearGradient(0, 12, 0, 110);
  rim.addColorStop(0, 'rgba(135, 82, 42, 0.55)');
  rim.addColorStop(0.5, 'rgba(56, 26, 10, 0.25)');
  rim.addColorStop(1, 'rgba(20, 8, 3, 0)');
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, 256, 128);

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class EffectsManager {
  constructor(scene, mudY = 1.05) {
    this.scene = scene;
    this.mudY = mudY;
    this.particles = [];
    this.ripples = [];
    this.crowns = [];
    this.mists = [];
    this.sparks = [];
    this.shockwaves = [];
    this.legoStuds = [];
    this.legoBricks = [];
    this.shakeTime = 0;
    this.shakeIntensity = 0;
    this.hitStopTimer = 0;
    this.fovKick = 0;
    this.hitFlashPulse = 0;

    // Controlled impact point light (illuminates fighters & mud without blowing out the whole ring)
    this.flashLight = new THREE.PointLight(0xfde047, 0, 9.5, 1.8);
    this.flashLight.position.set(0, mudY + 1.4, 0);
    this.scene.add(this.flashLight);
    this.flashTimer = 0;
    this.flashDuration = 0.18;
    this.flashPeak = 0;

    this.rippleTex = makeSoftRippleTexture();
    this.mistTex = makeSplashMistTexture();
    this.crownTex = makeCrownTexture();

    // Sleek organic wet mud droplets (properly scaled — NO giant Easter-egg icosahedrons!)
    this.mudDropGeo = new THREE.SphereGeometry(0.044, 7, 6);
    this.mudDropMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e0d04,
      roughness: 0.08,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.25,
    });
    this.mudLightMat = new THREE.MeshPhysicalMaterial({
      color: 0x381b0a,
      roughness: 0.12,
      metalness: 0.03,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.15,
    });

    this.rippleGeo = new THREE.PlaneGeometry(0.95, 0.95);
    this.rippleGeo.rotateX(-Math.PI / 2);

    this.crownGeo = new THREE.CylinderGeometry(0.55, 0.24, 0.56, 20, 1, true);
    this.crownGeo.translate(0, 0.28, 0);

    this.mistGeo = new THREE.PlaneGeometry(0.65, 0.65);

    this.shockGeo = new THREE.PlaneGeometry(1.1, 1.1);
    this.shockGeo.rotateX(-Math.PI / 2);

    this.sparkGeo = new THREE.OctahedronGeometry(0.072, 0);
    this.sparkGeo.scale(0.45, 2.2, 0.45);

    // Phase 2 LEGO 3D Stud & Brick Geometries + Glossy ABS Plastic Materials
    this.legoStudGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.036, 14);
    this.legoStudKnobGeo = new THREE.CylinderGeometry(0.044, 0.044, 0.022, 12);
    this.legoStudMats = [0xfacc15, 0x3b82f6, 0xe2e8f0, 0xec4899, 0x22c55e].map(
      (hex) =>
        new THREE.MeshPhysicalMaterial({
          color: hex,
          roughness: 0.14,
          metalness: hex === 0xfacc15 || hex === 0xe2e8f0 ? 0.65 : 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          emissive: hex,
          emissiveIntensity: 0.22,
          envMapIntensity: 1.4,
        })
    );
    this.legoBrickBodyGeo = new THREE.BoxGeometry(0.18, 0.11, 0.10);
    this.legoBrickKnobGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.024, 10);

    this._tmpTarget = new THREE.Vector3();
  }

  addShake(intensity = 0.25, duration = 0.22) {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
    if (intensity >= 0.32) {
      this.addFovKick(Math.min(4.8, intensity * 6.0));
      this.hitFlashPulse = Math.max(this.hitFlashPulse, Math.min(1.0, intensity * 1.4));
    }
    if (intensity >= 0.4) {
      this.triggerHitStop(Math.min(0.065, 0.032 + intensity * 0.035));
    }
  }

  triggerHitStop(duration = 0.045) {
    this.hitStopTimer = Math.max(this.hitStopTimer, duration);
  }

  addFovKick(amount = 2.8) {
    this.fovKick = Math.min(6.0, Math.max(this.fovKick, amount));
  }

  consumeHitStop(dt) {
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return true;
    }
    return false;
  }

  getFovOffset() {
    return this.fovKick;
  }

  getHitFlash() {
    return this.hitFlashPulse;
  }

  getShakeOffset() {
    if (this.shakeTime <= 0) return new THREE.Vector3();
    const s = this.shakeIntensity * Math.min(1, this.shakeTime * 5);
    return new THREE.Vector3(
      (Math.random() - 0.5) * s,
      (Math.random() - 0.5) * s * 0.8,
      (Math.random() - 0.5) * s * 0.5
    );
  }

  triggerImpactFlash(pos, color = 0xfde047, intensity = 11, duration = 0.18) {
    this.flashLight.position.set(pos.x, Math.max(this.mudY + 0.55, pos.y), pos.z);
    this.flashLight.color.setHex(color);
    this.flashPeak = Math.min(16, Math.max(this.flashPeak, intensity * 0.55));
    this.flashLight.intensity = this.flashPeak;
    this.flashDuration = duration;
    this.flashTimer = duration;
  }

  spawnShockwave(pos, color = 0xfde047, maxScale = 2.0) {
    const c = new THREE.Color(color).multiplyScalar(1.35);
    const mat = new THREE.MeshBasicMaterial({
      color: c,
      map: this.rippleTex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(this.shockGeo, mat);
    ring.position.set(pos.x, Math.max(this.mudY + 0.06, pos.y * 0.25 + this.mudY * 0.75), pos.z);
    ring.scale.setScalar(0.32);
    this.scene.add(ring);
    this.shockwaves.push({
      mesh: ring,
      mat,
      life: 0.34,
      maxLife: 0.34,
      maxScale,
    });
  }

  spawnMudCrown(x, z, power = 1.0) {
    const mat = new THREE.MeshPhysicalMaterial({
      map: this.crownTex,
      transparent: true,
      opacity: 0.92,
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.crownGeo, mat);
    mesh.position.set(x, this.mudY - 0.02, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.scale.set(0.45 * power, 0.2, 0.45 * power);
    this.scene.add(mesh);
    this.crowns.push({
      mesh,
      mat,
      power,
      life: 0.38,
      maxLife: 0.38,
    });
  }

  spawnMudSplash(pos, count = 16, power = 1.0) {
    this.spawnRipple(pos.x, pos.z, 0.85 + power * 0.75, 0x5c3318);
    if (power >= 0.85) {
      this.spawnMudCrown(pos.x, pos.z, Math.min(1.65, 0.65 + power * 0.55));
    }
    if (power >= 1.1) {
      this.spawnRipple(pos.x, pos.z, 1.3 + power * 1.05, 0x7c4820);
    }

    // Fine wet mud spray mist clouds around splash center
    const mistCount = Math.min(5, Math.max(1, Math.round(power * 2.5)));
    for (let m = 0; m < mistCount; m++) {
      const mMat = new THREE.MeshBasicMaterial({
        map: this.mistTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const mMesh = new THREE.Mesh(this.mistGeo, mMat);
      mMesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.4,
        Math.max(this.mudY + 0.14, pos.y),
        pos.z + (Math.random() - 0.5) * 0.4
      );
      mMesh.rotation.z = Math.random() * Math.PI * 2;
      const baseS = (0.45 + Math.random() * 0.45) * power;
      mMesh.scale.setScalar(baseS);
      this.scene.add(mMesh);
      this.mists.push({
        mesh: mMesh,
        mat: mMat,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.1 * power, (1.1 + Math.random() * 1.4) * power, (Math.random() - 0.5) * 1.1 * power),
        baseS,
        life: 0.42 + Math.random() * 0.22,
        maxLife: 0.64,
      });
    }

    // Varied liquid droplets (fine spray + medium arcing drops — sleek & stretched along velocity!)
    const capped = Math.min(count, 42);
    for (let i = 0; i < capped; i++) {
      const mat = i % 3 === 0 ? this.mudLightMat : this.mudDropMat;
      const mesh = new THREE.Mesh(this.mudDropGeo, mat);
      const isFineSpray = i % 2 === 0;
      const scale = isFineSpray
        ? (0.34 + Math.random() * 0.36) * (0.75 + power * 0.25)
        : (0.62 + Math.random() * 0.52) * (0.75 + power * 0.28);
      mesh.scale.setScalar(scale);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.32,
        Math.max(this.mudY + 0.04, pos.y),
        pos.z + (Math.random() - 0.5) * 0.32
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = (1.1 + Math.random() * 2.8) * power;
      const vy = (2.2 + Math.random() * 3.4) * power;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        baseScale: scale,
        vel: new THREE.Vector3(Math.cos(ang) * spd, vy, Math.sin(ang) * spd),
        life: 0.48 + Math.random() * 0.4,
        maxLife: 0.88,
        landed: false,
      });
    }
  }

  spawnRipple(x, z, maxScale = 1.5, color = 0x6b3c1c) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      map: this.rippleTex,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.rippleGeo, mat);
    ring.position.set(x, this.mudY + 0.03, z);
    ring.scale.setScalar(0.32);
    this.scene.add(ring);
    this.ripples.push({
      mesh: ring,
      mat,
      life: 0.65,
      maxLife: 0.65,
      maxScale,
    });
  }

  spawnHitSparks(pos, color = 0xfde047, count = 10) {
    const hdrColor = new THREE.Color(color).multiplyScalar(1.65);
    const mat = new THREE.MeshBasicMaterial({
      color: hdrColor,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const flashPower = Math.min(20, 6 + count * 0.6);
    this.triggerImpactFlash(pos, color, flashPower, count >= 18 ? 0.24 : 0.16);
    if (count >= 12) {
      this.spawnShockwave(pos, color, count >= 22 ? 2.4 : 1.55);
    }

    const capped = Math.min(count, 28);
    for (let i = 0; i < capped; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(pos);
      const ang = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.3) * Math.PI;
      const spd = 3.0 + Math.random() * 4.2;
      const vel = new THREE.Vector3(
        Math.cos(ang) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + 1.4,
        Math.sin(ang) * Math.cos(elev) * spd
      );
      mesh.scale.setScalar(0.5 + Math.random() * 0.75);
      mesh.lookAt(this._tmpTarget.copy(pos).add(vel));
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        mat,
        ownsMat: i === 0,
        vel,
        life: 0.22 + Math.random() * 0.16,
        maxLife: 0.38,
      });
    }
  }

  update(dt, camera = null) {
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    if (this.fovKick > 0.01) {
      this.fovKick = THREE.MathUtils.lerp(this.fovKick, 0, Math.min(1, dt * 8.5));
    } else {
      this.fovKick = 0;
    }

    if (this.hitFlashPulse > 0.005) {
      this.hitFlashPulse = Math.max(0, this.hitFlashPulse - dt * 5.2);
    } else {
      this.hitFlashPulse = 0;
    }

    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      const f = this.flashTimer / Math.max(0.01, this.flashDuration);
      this.flashLight.intensity = this.flashPeak * f * f;
      if (this.flashTimer === 0) {
        this.flashPeak = 0;
        this.flashLight.intensity = 0;
      }
    }

    // Update liquid mud splash crowns
    for (let i = this.crowns.length - 1; i >= 0; i--) {
      const c = this.crowns[i];
      c.life -= dt;
      const t = 1 - Math.max(0, c.life / c.maxLife);
      const rise = Math.sin(t * Math.PI);
      const spread = 0.5 + t * 1.45;
      c.mesh.scale.set(c.power * spread, Math.max(0.05, c.power * rise * 1.15), c.power * spread);
      c.mat.opacity = (1 - t) * 0.92;
      if (c.life <= 0) {
        this.scene.remove(c.mesh);
        c.mat.dispose();
        this.crowns.splice(i, 1);
      }
    }

    // Update wet mud spray mist puffs (billboarded toward camera when supplied)
    for (let i = this.mists.length - 1; i >= 0; i--) {
      const m = this.mists[i];
      m.life -= dt;
      m.vel.y -= 4.2 * dt;
      m.mesh.position.addScaledVector(m.vel, dt);
      if (camera) m.mesh.quaternion.copy(camera.quaternion);
      const t = 1 - Math.max(0, m.life / m.maxLife);
      m.mesh.scale.setScalar(m.baseS * (1 + t * 1.25));
      m.mat.opacity = (1 - t) * 0.58;
      if (m.life <= 0) {
        this.scene.remove(m.mesh);
        m.mat.dispose();
        this.mists.splice(i, 1);
      }
    }

    // Update sleek glossy mud droplets stretched along velocity direction
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 13.8 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);

      if (!p.landed) {
        const spd = p.vel.length();
        const stretch = 1 + Math.min(1.35, spd * 0.16);
        this._tmpTarget.copy(p.mesh.position).add(p.vel);
        p.mesh.lookAt(this._tmpTarget);
        const thin = p.baseScale / Math.sqrt(stretch);
        p.mesh.scale.set(thin, thin, p.baseScale * stretch);
      }

      if (p.mesh.position.y < this.mudY) {
        p.mesh.position.y = this.mudY + 0.005;
        p.vel.y = 0;
        p.vel.x *= 0.45;
        p.vel.z *= 0.45;
        p.landed = true;
        p.mesh.rotation.set(0, 0, 0);
        p.mesh.scale.set(
          p.baseScale * 1.45,
          Math.max(0.08, p.baseScale * 0.16),
          p.baseScale * 1.45
        );
      }

      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      } else if (p.life < 0.18) {
        p.mesh.scale.multiplyScalar(0.88);
      }
    }

    // Update soft concentric mud ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      const easeOut = 1 - (1 - t) * (1 - t);
      const sc = 0.32 + easeOut * r.maxScale * 2.2;
      r.mesh.scale.setScalar(sc);
      r.mat.opacity = (1 - t) * 0.68;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mat.dispose();
        this.ripples.splice(i, 1);
      }
    }

    // Update HDR shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const w = this.shockwaves[i];
      w.life -= dt;
      const t = 1 - Math.max(0, w.life / w.maxLife);
      const easeOut = 1 - Math.pow(1 - t, 3);
      w.mesh.scale.setScalar(0.32 + easeOut * w.maxScale * 2.6);
      w.mat.opacity = (1 - t) * 0.85;
      if (w.life <= 0) {
        this.scene.remove(w.mesh);
        w.mat.dispose();
        this.shockwaves.splice(i, 1);
      }
    }

    // Update HDR hit sparks
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      s.vel.y -= 5.2 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.scale.multiplyScalar(0.92);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        if (s.ownsMat) s.mat.dispose();
        this.sparks.splice(i, 1);
      }
    }

    // Update bouncing glossy 3D LEGO studs!
    for (let i = this.legoStuds.length - 1; i >= 0; i--) {
      const st = this.legoStuds[i];
      st.life -= dt;
      st.vel.y -= 13.5 * dt;
      st.mesh.position.addScaledVector(st.vel, dt);
      st.mesh.rotation.x += st.spin.x * dt;
      st.mesh.rotation.y += st.spin.y * dt;
      st.mesh.rotation.z += st.spin.z * dt;
      if (st.mesh.position.y < this.mudY + 0.03) {
        st.mesh.position.y = this.mudY + 0.03;
        if (Math.abs(st.vel.y) > 0.65) {
          st.vel.y = -st.vel.y * 0.54;
          st.vel.x *= 0.72;
          st.vel.z *= 0.72;
        } else {
          st.vel.y = 0;
          st.vel.x *= 0.82;
          st.vel.z *= 0.82;
          st.mesh.rotation.x *= 0.7;
          st.mesh.rotation.z *= 0.7;
        }
      }
      if (st.life < 0.35) {
        st.mesh.scale.setScalar(Math.max(0.01, st.life / 0.35));
      }
      if (st.life <= 0) {
        this.scene.remove(st.mesh);
        this.legoStuds.splice(i, 1);
      }
    }

    // Update tumbling 3D LEGO Brick-Burst K.O. debris!
    for (let i = this.legoBricks.length - 1; i >= 0; i--) {
      const b = this.legoBricks[i];
      b.life -= dt;
      b.vel.y -= 14.5 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.rotation.x += b.spin.x * dt;
      b.mesh.rotation.y += b.spin.y * dt;
      b.mesh.rotation.z += b.spin.z * dt;
      if (b.mesh.position.y < this.mudY + 0.06) {
        b.mesh.position.y = this.mudY + 0.06;
        if (Math.abs(b.vel.y) > 0.8) {
          b.vel.y = -b.vel.y * 0.45;
          b.vel.x *= 0.68;
          b.vel.z *= 0.68;
          b.spin.multiplyScalar(0.7);
        } else {
          b.vel.y = 0;
          b.vel.x *= 0.85;
          b.vel.z *= 0.85;
          b.spin.multiplyScalar(0.6);
        }
      }
      if (b.life < 0.45) {
        b.mesh.scale.setScalar(Math.max(0.01, b.life / 0.45));
      }
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        if (b.ownsMat) b.mat.dispose();
        this.legoBricks.splice(i, 1);
      }
    }
  }

  // Pop shiny 3D LEGO studs on strikes, slams, catches & BOING gong!
  spawnLegoStuds(pos, count = 8) {
    const capped = Math.min(count, 20);
    for (let i = 0; i < capped; i++) {
      const mat = this.legoStudMats[i % this.legoStudMats.length];
      const grp = new THREE.Group();
      const base = new THREE.Mesh(this.legoStudGeo, mat);
      const knob = new THREE.Mesh(this.legoStudKnobGeo, mat);
      knob.position.y = 0.026;
      grp.add(base, knob);
      grp.position.set(
        pos.x + (Math.random() - 0.5) * 0.35,
        Math.max(this.mudY + 0.35, pos.y),
        pos.z + (Math.random() - 0.5) * 0.35
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 2.8;
      this.scene.add(grp);
      this.legoStuds.push({
        mesh: grp,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 3.0 + Math.random() * 3.0, Math.sin(ang) * spd),
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 14
        ),
        life: 1.35 + Math.random() * 0.65,
      });
    }
  }

  // Explosive 3D LEGO Brick-Burst on K.O. (fighter pops into flying glossy bricks + yellow minifig head stud!)
  spawnLegoBrickBurst(pos, palette = null) {
    const colors = [
      palette?.gear1 ?? 0xef4444,
      palette?.gear2 ?? 0xfacc15,
      palette?.boot ?? 0x1e293b,
      palette?.hair ?? 0xfde047,
      0xfacc15, // classic LEGO minifig yellow
      0x2563eb, // classic LEGO blue
    ];
    const mats = colors.map(
      (hex) =>
        new THREE.MeshPhysicalMaterial({
          color: hex,
          roughness: 0.14,
          metalness: 0.08,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
          envMapIntensity: 1.35,
        })
    );
    this.spawnLegoStuds(pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 14);
    this.spawnShockwave(pos, 0xfacc15, 2.3);
    const total = 30;
    for (let i = 0; i < total; i++) {
      const matIdx = i % mats.length;
      const mat = mats[matIdx];
      const grp = new THREE.Group();
      const body = new THREE.Mesh(this.legoBrickBodyGeo, mat);
      body.castShadow = true;
      const k1 = new THREE.Mesh(this.legoBrickKnobGeo, mat);
      k1.position.set(-0.044, 0.066, 0);
      const k2 = new THREE.Mesh(this.legoBrickKnobGeo, mat);
      k2.position.set(0.044, 0.066, 0);
      grp.add(body, k1, k2);
      const scale = 0.78 + Math.random() * 0.65;
      grp.scale.setScalar(scale);
      grp.position.set(
        pos.x + (Math.random() - 0.5) * 0.45,
        Math.max(this.mudY + 0.25, pos.y + 0.2 + Math.random() * 1.15),
        pos.z + (Math.random() - 0.5) * 0.45
      );
      const ang = (i / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const spd = 2.0 + Math.random() * 4.2;
      this.scene.add(grp);
      this.legoBricks.push({
        mesh: grp,
        mat,
        ownsMat: i < mats.length,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 3.2 + Math.random() * 4.4, Math.sin(ang) * spd),
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16,
          (Math.random() - 0.5) * 16
        ),
        life: 2.3 + Math.random() * 0.7,
      });
    }
  }
}
