import * as THREE from 'three';

/**
 * Classy, tasteful PG-13 Chippendales-style 3D Gentleman Entertainer Award
 * ("MR. GOLDEN ROSE") — struts out with tuxedo collar, bow tie, cuffs,
 * sunglasses, tailored tuxedo trousers, and a golden rose when you win the Tournament!
 */
export class VipGentlemanAward {
  constructor(scene, ringY = 1.04) {
    this.scene = scene;
    this.ringY = ringY;
    this.active = false;
    this.clock = 0;
    this.petals = [];

    this.group = new THREE.Group();
    this.group.visible = false;

    this._buildCharacter();
    this._buildSpotlightAndPetals();
    this.scene.add(this.group);
  }

  _buildCharacter() {
    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xd09266,
      roughness: 0.36,
      metalness: 0.04,
      clearcoat: 0.35,
      clearcoatRoughness: 0.3,
    });
    const tuxBlack = new THREE.MeshPhysicalMaterial({
      color: 0x121218,
      roughness: 0.32,
      metalness: 0.12,
      clearcoat: 0.4,
    });
    const satinWhite = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.28,
      metalness: 0.05,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.18,
      metalness: 0.88,
      emissive: 0x5c3c00,
      emissiveIntensity: 0.25,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x26180f,
      roughness: 0.38,
      metalness: 0.12,
    });
    const roseMat = new THREE.MeshPhysicalMaterial({
      color: 0xe11d48,
      roughness: 0.25,
      emissive: 0x881337,
      emissiveIntensity: 0.35,
      clearcoat: 0.6,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 });

    this.root = new THREE.Group();
    this.group.add(this.root);

    // Pelvis & tailored black tuxedo trousers
    this.pelvis = new THREE.Group();
    this.pelvis.position.set(0, 0.94, 0);
    this.root.add(this.pelvis);

    const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.22, 16), tuxBlack);
    hips.castShadow = true;
    this.pelvis.add(hips);

    // Gold satin cummerbund / belt buckle
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.176, 0.174, 0.065, 20), goldMat);
    belt.position.y = 0.08;
    this.pelvis.add(belt);

    // Legs (tuxedo trousers with gold side-stripes & shiny dress shoes)
    this.legL = new THREE.Group();
    this.legL.position.set(-0.095, -0.06, 0);
    this.legR = new THREE.Group();
    this.legR.position.set(0.095, -0.06, 0);
    this.pelvis.add(this.legL, this.legR);

    for (const [leg, side] of [[this.legL, -1], [this.legR, 1]]) {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.44, 14), tuxBlack);
      upper.position.y = -0.22;
      upper.castShadow = true;
      leg.add(upper);

      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.056, 0.42, 14), tuxBlack);
      lower.position.y = -0.63;
      lower.castShadow = true;
      leg.add(lower);

      // Gold satin tuxedo trouser stripe
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.80, 0.025), goldMat);
      stripe.position.set(side * 0.072, -0.42, 0);
      leg.add(stripe);

      // Polished dress shoe
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.07, 0.20), tuxBlack);
      shoe.position.set(0, -0.84, 0.045);
      shoe.castShadow = true;
      leg.add(shoe);
    }

    // Athletic Torso (Chippendales classic collar + bow tie, sculpted fitness silhouette)
    this.torso = new THREE.Group();
    this.torso.position.set(0, 0.12, 0);
    this.pelvis.add(this.torso);

    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.145, 0.24, 16), skinMat);
    waist.position.y = 0.12;
    waist.castShadow = true;
    this.torso.add(waist);

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.28, 18), skinMat);
    chest.position.y = 0.36;
    chest.scale.set(1.06, 1, 0.78);
    chest.castShadow = true;
    this.torso.add(chest);

    // Subtle sculpted pectoral & athletic contours
    for (const side of [-1, 1]) {
      const pec = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), skinMat);
      pec.scale.set(1.05, 0.72, 0.52);
      pec.position.set(side * 0.09, 0.38, 0.13);
      this.torso.add(pec);
    }

    // Crisp white Chippendales tuxedo collar & black satin bow tie
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.108, 0.075, 18), satinWhite);
    collar.position.y = 0.52;
    this.torso.add(collar);

    const bowCenter = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.03), tuxBlack);
    bowCenter.position.set(0, 0.505, 0.105);
    this.torso.add(bowCenter);
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.068, 4), tuxBlack);
      wing.rotation.z = side * (Math.PI / 2);
      wing.position.set(side * 0.042, 0.505, 0.102);
      this.torso.add(wing);
    }

    // Head, styled hair, golden shades & confident smile
    this.head = new THREE.Group();
    this.head.position.set(0, 0.56, 0);
    this.torso.add(this.head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.072, 0.10, 12), skinMat);
    neck.position.y = 0.03;
    this.head.add(neck);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 16), skinMat);
    skull.scale.set(0.92, 1.08, 0.96);
    skull.position.y = 0.17;
    skull.castShadow = true;
    this.head.add(skull);

    // Stylish swept-back pompadour hair
    const hairTop = new THREE.Mesh(new THREE.SphereGeometry(0.142, 16, 14), hairMat);
    hairTop.scale.set(0.98, 0.72, 1.08);
    hairTop.position.set(0, 0.24, -0.01);
    this.head.add(hairTop);

    const hairSweep = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.15), hairMat);
    hairSweep.position.set(0.01, 0.295, 0.045);
    hairSweep.rotation.x = -0.25;
    hairSweep.rotation.z = 0.08;
    this.head.add(hairSweep);

    // Golden Aviator Sunglasses
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f172a,
      roughness: 0.05,
      metalness: 0.9,
      clearcoat: 1.0,
    });
    for (const side of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.044, 0.016), lensMat);
      lens.position.set(side * 0.046, 0.185, 0.125);
      this.head.add(lens);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.050, 0.012), goldMat);
      rim.position.set(side * 0.046, 0.185, 0.121);
      this.head.add(rim);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.014), goldMat);
    bridge.position.set(0, 0.195, 0.124);
    this.head.add(bridge);

    // Confident smile
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 14, Math.PI), satinWhite);
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.125, 0.122);
    this.head.add(smile);

    // Arms with classic white tuxedo wrist cuffs & gold cufflinks
    this.armL = new THREE.Group();
    this.armL.position.set(-0.27, 0.44, 0);
    this.armR = new THREE.Group();
    this.armR.position.set(0.27, 0.44, 0);
    this.torso.add(this.armL, this.armR);

    for (const [arm, isRight] of [[this.armL, false], [this.armR, true]]) {
      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 12), skinMat);
      arm.add(shoulder);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.054, 0.28, 12), skinMat);
      upper.position.y = -0.15;
      upper.castShadow = true;
      arm.add(upper);

      const forearm = new THREE.Group();
      forearm.position.y = -0.29;
      arm.add(forearm);
      if (isRight) this.forearmR = forearm;
      else this.forearmL = forearm;

      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.25, 12), skinMat);
      lower.position.y = -0.12;
      lower.castShadow = true;
      forearm.add(lower);

      // White satin tuxedo cuff + golden cufflink
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.052, 0.07, 14), satinWhite);
      cuff.position.y = -0.22;
      forearm.add(cuff);

      const link = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 8), goldMat);
      link.position.set(isRight ? 0.054 : -0.054, -0.22, 0.01);
      forearm.add(link);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), skinMat);
      hand.position.y = -0.28;
      forearm.add(hand);

      // Put the glowing Golden-Crimson Rose in his right hand!
      if (isRight) {
        const roseGroup = new THREE.Group();
        roseGroup.position.set(0, -0.29, 0.05);
        roseGroup.rotation.x = 0.7;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.34, 8), stemMat);
        stem.position.y = 0.08;
        const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 1), roseMat);
        bloom.position.y = 0.25;
        const goldHalo = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.01, 8, 18), goldMat);
        goldHalo.position.y = 0.25;
        goldHalo.rotation.x = Math.PI / 2;
        roseGroup.add(stem, bloom, goldHalo);
        forearm.add(roseGroup);
      }
    }
  }

  _buildSpotlightAndPetals() {
    // Golden VIP stage halo ring beneath Mr. Golden Rose
    const stageRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    stageRing.rotation.x = -Math.PI / 2;
    stageRing.position.y = 0.05;
    this.stageRing = stageRing;
    this.group.add(stageRing);

    // Warm rose-gold VIP celebration point light
    this.vipLight = new THREE.PointLight(0xffb703, 18, 9);
    this.vipLight.position.set(0, 2.7, 1.0);
    this.group.add(this.vipLight);

    // Floating celebratory rose petals & gold sparkles
    const petalGeo = new THREE.CircleGeometry(0.055, 6);
    for (let i = 0; i < 36; i++) {
      const isGold = i % 3 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isGold ? 0xfde047 : 0xf43f5e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const m = new THREE.Mesh(petalGeo, mat);
      this.group.add(m);
      this.petals.push({
        mesh: m,
        angle: Math.random() * Math.PI * 2,
        radius: 0.6 + Math.random() * 1.4,
        y: Math.random() * 3.0,
        speed: 0.55 + Math.random() * 0.75,
        spin: 2 + Math.random() * 4,
      });
    }
  }

  showAt(x, z, facing = 0) {
    this.active = true;
    this.clock = 0;
    this.group.visible = true;
    this.group.position.set(x, this.ringY, z);
    this.group.rotation.set(0, facing, 0);
  }

  hide() {
    this.active = false;
    this.group.visible = false;
  }

  update(dt) {
    if (!this.active) return;
    this.clock += dt;
    const t = this.clock;

    // Fun celebratory Chippendales disco-groove & rose-offering dance!
    const groove = Math.sin(t * 5.0);
    const bounce = Math.abs(Math.sin(t * 5.0));

    this.pelvis.position.y = 0.94 + bounce * 0.06;
    this.pelvis.rotation.y = Math.sin(t * 2.5) * 0.35;
    this.torso.rotation.y = Math.sin(t * 5.0) * 0.24;
    this.torso.rotation.z = Math.cos(t * 2.5) * 0.08;
    this.head.rotation.y = Math.sin(t * 2.5 - 0.3) * 0.18;

    // Left arm flex / fist pump, right arm gracefully presents the Golden Rose!
    this.armL.rotation.x = -1.55 + groove * 0.22;
    this.armL.rotation.z = -0.85;
    this.forearmL.rotation.x = -1.35 + groove * 0.2;

    this.armR.rotation.x = -1.15 - groove * 0.15;
    this.armR.rotation.z = 0.35 + Math.sin(t * 2.5) * 0.18;
    this.forearmR.rotation.x = -0.55;

    // Playful dance step
    this.legL.rotation.x = groove * 0.22;
    this.legR.rotation.x = -groove * 0.22;

    // Slow showcase turntable sway
    this.root.rotation.y = Math.sin(t * 0.9) * 0.55;

    // Pulse VIP spotlight & floor ring
    const pulse = 1 + Math.sin(t * 6) * 0.09;
    this.stageRing.scale.setScalar(pulse);
    this.vipLight.color.setHSL((t * 0.18) % 1, 0.85, 0.6);

    // Swirling rose petals & gold confetti
    for (const p of this.petals) {
      p.y -= p.speed * dt;
      p.angle += dt * 1.1;
      if (p.y < 0.08) {
        p.y = 2.8 + Math.random() * 0.6;
      }
      p.mesh.position.set(
        Math.cos(p.angle) * p.radius,
        p.y,
        Math.sin(p.angle) * p.radius
      );
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * 0.7 * dt;
    }
  }
}
