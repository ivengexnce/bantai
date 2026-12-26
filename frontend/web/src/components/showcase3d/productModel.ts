import * as THREE from 'three';
import { createMascotBadgeTexture } from './texturesAndShaders';

export interface BantaiProductModel {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  eyeMat: THREE.MeshStandardMaterial;
  headbandMat: THREE.MeshStandardMaterial;
  shaderUniforms: { uTime: { value: number }; uPulse: { value: number } };
  dispose: () => void;
}

export function buildBantaiProductModel(): BantaiProductModel {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const badgeTex = track(createMascotBadgeTexture());

  // Satin ceramic obsidian shell for smooth sculptural highlight separation
  const shellMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#232320',
      metalness: 0.14,
      roughness: 0.36,
      clearcoat: 0.42,
      clearcoatRoughness: 0.24
    })
  );

  // Smoked low-glare optical glass visor on face
  const visorMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#09090c',
      metalness: 0.08,
      roughness: 0.28,
      clearcoat: 0.26,
      clearcoatRoughness: 0.32
    })
  );

  // Taxi Marigold headband + ear/crest trim accents
  const headbandMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffb800',
      emissive: new THREE.Color('#6b4700'),
      emissiveIntensity: 0.24,
      roughness: 0.3,
      metalness: 0.32
    })
  );

  // Crisp glowing minimalist capsule eyes
  const eyeMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffb800',
      emissive: new THREE.Color('#ffb800'),
      emissiveIntensity: 1.5,
      roughness: 0.18
    })
  );

  const trimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#2d2b28',
      metalness: 0.65,
      roughness: 0.35
    })
  );

  const badgeMat = track(
    new THREE.MeshStandardMaterial({
      map: badgeTex,
      roughness: 0.35,
      metalness: 0.1
    })
  );

  const bodyGroup = new THREE.Group();

  // Torso (smooth rounded capsule Silhouette)
  const torsoGeo = track(new THREE.CapsuleGeometry(0.42, 0.36, 16, 32));
  const torso = new THREE.Mesh(torsoGeo, shellMat);
  torso.position.y = -0.34;
  torso.scale.set(1.06, 0.92, 0.9);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Chest BANTAI emblem badge framed with slim metallic marigold bezel ring
  const chestPlateGeo = track(new THREE.CylinderGeometry(0.145, 0.145, 0.036, 32));
  chestPlateGeo.rotateX(Math.PI / 2);
  const chestPlate = new THREE.Mesh(chestPlateGeo, badgeMat);
  chestPlate.position.set(0, -0.31, 0.372);
  bodyGroup.add(chestPlate);

  const chestBezelGeo = track(new THREE.TorusGeometry(0.152, 0.014, 12, 36));
  const chestBezel = new THREE.Mesh(chestBezelGeo, headbandMat);
  chestBezel.position.set(0, -0.31, 0.382);
  bodyGroup.add(chestBezel);

  // Cute stubby feet / Hover base pads
  const footGeo = track(new THREE.CapsuleGeometry(0.11, 0.14, 12, 20));
  footGeo.rotateX(Math.PI / 2);
  const footL = new THREE.Mesh(footGeo, trimMat);
  footL.position.set(-0.2, -0.78, 0.06);
  footL.castShadow = true;
  bodyGroup.add(footL);

  const footR = new THREE.Mesh(footGeo, trimMat);
  footR.position.set(0.2, -0.78, 0.06);
  footR.castShadow = true;
  bodyGroup.add(footR);

  // Expressive Floating Pill Arms
  const armGeo = track(new THREE.CapsuleGeometry(0.095, 0.24, 12, 20));

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.53, -0.25, 0.04);
  const leftArmMesh = new THREE.Mesh(armGeo, shellMat);
  leftArmMesh.rotation.z = 0.28;
  leftArmMesh.castShadow = true;
  leftArm.add(leftArmMesh);
  bodyGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.53, -0.25, 0.04);
  const rightArmMesh = new THREE.Mesh(armGeo, shellMat);
  rightArmMesh.rotation.z = -0.28;
  rightArmMesh.castShadow = true;
  rightArm.add(rightArmMesh);
  bodyGroup.add(rightArm);

  // Articulated Rounded Head Group (tracks cursor cleanly!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.35, 0);

  const headGeo = track(new THREE.SphereGeometry(0.52, 36, 28));
  const headMesh = new THREE.Mesh(headGeo, shellMat);
  headMesh.scale.set(1.12, 0.94, 0.94);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Optical Face Visor Front Shield
  const visorGeo = track(new THREE.CapsuleGeometry(0.24, 0.36, 16, 28));
  visorGeo.rotateZ(Math.PI / 2);
  const visorMesh = new THREE.Mesh(visorGeo, visorMat);
  visorMesh.position.set(0, -0.02, 0.33);
  visorMesh.scale.set(1.0, 0.92, 0.65);
  headGroup.add(visorMesh);

  // Expressive Eyes Inside Visor
  const eyeGeo = track(new THREE.CapsuleGeometry(0.055, 0.085, 12, 18));
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.145, 0.0, 0.485);
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.145, 0.0, 0.485);
  headGroup.add(rightEye);

  // Signature Taxi Marigold Headband Crown Ring
  const bandGeo = track(new THREE.TorusGeometry(0.515, 0.048, 16, 48));
  bandGeo.rotateX(Math.PI / 2 + 0.14);
  const bandMesh = new THREE.Mesh(bandGeo, headbandMat);
  bandMesh.position.set(0, 0.21, -0.01);
  bandMesh.scale.set(1.09, 0.95, 1.0);
  headGroup.add(bandMesh);

  // Sleek Side Ear Buds with Gold Accent
  const earGeo = track(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 24));
  earGeo.rotateZ(Math.PI / 2);
  const earRingGeo = track(new THREE.TorusGeometry(0.095, 0.016, 12, 24));
  earRingGeo.rotateY(Math.PI / 2);

  const earL = new THREE.Mesh(earGeo, trimMat);
  earL.position.set(-0.58, 0.02, 0);
  headGroup.add(earL);
  const ringL = new THREE.Mesh(earRingGeo, headbandMat);
  ringL.position.set(-0.625, 0.02, 0);
  headGroup.add(ringL);

  const earR = new THREE.Mesh(earGeo, trimMat);
  earR.position.set(0.58, 0.02, 0);
  headGroup.add(earR);
  const ringR = new THREE.Mesh(earRingGeo, headbandMat);
  ringR.position.set(0.625, 0.02, 0);
  headGroup.add(ringR);

  bodyGroup.add(headGroup);
  root.add(bodyGroup);

  const shaderUniforms = {
    uTime: { value: 0 },
    uPulse: { value: 0.35 }
  };

  const dispose = () => {
    disposables.forEach(item => item.dispose());
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftEye,
    rightEye,
    leftArm,
    rightArm,
    eyeMat,
    headbandMat,
    shaderUniforms,
    dispose
  };
}
