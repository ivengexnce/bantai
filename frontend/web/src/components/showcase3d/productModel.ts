import * as THREE from 'three';
import {
  createBrandPlateTexture,
  createBrushedMetalMaps,
  createCoreShaderMaterial,
  createSapphireDisplayTexture
} from './texturesAndShaders';

export interface BantaiProductModel {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  visorGroup: THREE.Group;
  coreLayerTop: THREE.Mesh;
  coreLayerMid: THREE.Group;
  coreLayerBottom: THREE.Mesh;
  meterArmGroup: THREE.Group;
  meterFlagMat: THREE.MeshStandardMaterial;
  shaderUniforms: { uTime: { value: number }; uPulse: { value: number } };
  dispose: () => void;
}

function createRoundedBoxShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

export function buildBantaiProductModel(): BantaiProductModel {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const { bumpMap, roughnessMap } = createBrushedMetalMaps();
  track(bumpMap);
  track(roughnessMap);

  const displayTex = track(createSapphireDisplayTexture());
  const plateTex = track(createBrandPlateTexture());
  const { material: coreDieMat, uniforms: shaderUniforms } = createCoreShaderMaterial();
  track(coreDieMat);

  // Materials
  const anodizedMat = track(
    new THREE.MeshStandardMaterial({
      color: '#191816',
      metalness: 0.86,
      roughness: 0.34,
      bumpMap,
      bumpScale: 0.008,
      roughnessMap
    })
  );

  const darkBeadBlastMat = track(
    new THREE.MeshStandardMaterial({
      color: '#10100f',
      metalness: 0.72,
      roughness: 0.56
    })
  );

  const brassChamferMat = track(
    new THREE.MeshStandardMaterial({
      color: '#d4a644',
      metalness: 0.94,
      roughness: 0.22
    })
  );

  const steelTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#b8b4aa',
      metalness: 0.92,
      roughness: 0.2
    })
  );

  const sapphireGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#e8eef8',
      metalness: 0.05,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.54,
      transparent: true,
      opacity: 0.28
    })
  );

  const oledDisplayMat = track(
    new THREE.MeshStandardMaterial({
      map: displayTex,
      emissiveMap: displayTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.92,
      roughness: 0.28,
      metalness: 0.1
    })
  );

  const brandPlateMat = track(
    new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.36,
      metalness: 0.5
    })
  );

  const meterFlagMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ff2e7e',
      emissive: new THREE.Color('#ff2e7e'),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.35
    })
  );

  // 1. Machined Unibody Chassis Group
  const chassisGroup = new THREE.Group();

  const bodyShape = createRoundedBoxShape(2.24, 1.38, 0.14);
  const bodyGeo = track(
    new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.04,
      bevelSegments: 4
    })
  );
  bodyGeo.center();
  bodyGeo.rotateX(Math.PI / 2);
  const chassisBody = new THREE.Mesh(bodyGeo, anodizedMat);
  chassisBody.castShadow = true;
  chassisBody.receiveShadow = true;
  chassisGroup.add(chassisBody);

  // Precision brass accent belt around chassis seam
  const beltShape = createRoundedBoxShape(2.29, 1.43, 0.15);
  const beltGeo = track(
    new THREE.ExtrudeGeometry(beltShape, {
      depth: 0.032,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 2
    })
  );
  beltGeo.center();
  beltGeo.rotateX(Math.PI / 2);
  const beltMesh = new THREE.Mesh(beltGeo, brassChamferMat);
  beltMesh.position.y = -0.025;
  chassisGroup.add(beltMesh);

  // Machined side cooling louvers (left & right flanks)
  const finGeo = track(new THREE.BoxGeometry(0.08, 0.06, 0.72));
  for (let i = -3; i <= 3; i++) {
    const finL = new THREE.Mesh(finGeo, darkBeadBlastMat);
    finL.position.set(-1.14, 0.02, i * 0.13);
    finL.castShadow = true;
    chassisGroup.add(finL);

    const finR = new THREE.Mesh(finGeo, darkBeadBlastMat);
    finR.position.set(1.14, 0.02, i * 0.13);
    finR.castShadow = true;
    chassisGroup.add(finR);
  }

  // Isolation feet underneath
  const footGeo = track(new THREE.CylinderGeometry(0.08, 0.09, 0.04, 20));
  const footOffsets: Array<[number, number]> = [
    [-0.86, -0.5],
    [0.86, -0.5],
    [-0.86, 0.5],
    [0.86, 0.5]
  ];
  footOffsets.forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(footGeo, brassChamferMat);
    foot.position.set(fx, -0.185, fz);
    foot.castShadow = true;
    chassisGroup.add(foot);
  });

  // Top rear milled spec plate with BANTAI crest
  const topPlateGeo = track(new THREE.BoxGeometry(0.74, 0.018, 0.42));
  const topPlate = new THREE.Mesh(topPlateGeo, brandPlateMat);
  topPlate.position.set(-0.62, 0.165, -0.36);
  chassisGroup.add(topPlate);

  // Tactile hardware rotary encoder dial + physical kill switch
  const dialGeo = track(new THREE.CylinderGeometry(0.11, 0.115, 0.065, 32));
  const dialMesh = new THREE.Mesh(dialGeo, brassChamferMat);
  dialMesh.position.set(0.84, 0.185, -0.44);
  dialMesh.castShadow = true;
  chassisGroup.add(dialMesh);

  const dialCapGeo = track(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 24));
  const dialCap = new THREE.Mesh(dialCapGeo, anodizedMat);
  dialCap.position.set(0.84, 0.222, -0.44);
  chassisGroup.add(dialCap);

  root.add(chassisGroup);

  // 2. Sapphire Front Display Visor Group
  const visorGroup = new THREE.Group();

  const bezelShape = createRoundedBoxShape(1.94, 0.72, 0.07);
  const bezelGeo = track(
    new THREE.ExtrudeGeometry(bezelShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3
    })
  );
  bezelGeo.center();
  bezelGeo.rotateX(Math.PI / 2);
  const bezelMesh = new THREE.Mesh(bezelGeo, steelTrimMat);
  bezelMesh.position.set(0, 0.165, 0.22);
  visorGroup.add(bezelMesh);

  const oledGeo = track(new THREE.PlaneGeometry(1.82, 0.64));
  oledGeo.rotateX(-Math.PI / 2);
  const oledMesh = new THREE.Mesh(oledGeo, oledDisplayMat);
  oledMesh.position.set(0, 0.194, 0.22);
  visorGroup.add(oledMesh);

  const glassGeo = track(new THREE.BoxGeometry(1.88, 0.014, 0.67));
  const glassMesh = new THREE.Mesh(glassGeo, sapphireGlassMat);
  glassMesh.position.set(0, 0.208, 0.22);
  visorGroup.add(glassMesh);

  root.add(visorGroup);

  // 3. Exploded 3-Layer Sovereign Silicon Core
  const coreBottomGeo = track(new THREE.BoxGeometry(1.38, 0.026, 0.78));
  const coreLayerBottom = new THREE.Mesh(coreBottomGeo, brassChamferMat);
  coreLayerBottom.position.set(0, 0.0, 0.04);
  coreLayerBottom.castShadow = true;
  root.add(coreLayerBottom);

  const coreLayerMid = new THREE.Group();
  coreLayerMid.position.set(0, 0.045, 0.04);

  const dieFrameGeo = track(new THREE.BoxGeometry(1.18, 0.032, 0.62));
  const dieFrame = new THREE.Mesh(dieFrameGeo, darkBeadBlastMat);
  coreLayerMid.add(dieFrame);

  const dieShaderPlane = track(new THREE.PlaneGeometry(1.08, 0.52));
  dieShaderPlane.rotateX(-Math.PI / 2);
  const dieMesh = new THREE.Mesh(dieShaderPlane, coreDieMat);
  dieMesh.position.y = 0.018;
  coreLayerMid.add(dieMesh);

  // Brass pin array flanking the neural die
  const pinGeo = track(new THREE.BoxGeometry(0.025, 0.038, 0.04));
  for (let i = -5; i <= 5; i++) {
    const pinF = new THREE.Mesh(pinGeo, brassChamferMat);
    pinF.position.set(i * 0.095, 0.005, 0.32);
    coreLayerMid.add(pinF);

    const pinB = new THREE.Mesh(pinGeo, brassChamferMat);
    pinB.position.set(i * 0.095, 0.005, -0.32);
    coreLayerMid.add(pinB);
  }
  root.add(coreLayerMid);

  const coreTopGeo = track(new THREE.BoxGeometry(1.26, 0.018, 0.68));
  const coreLayerTop = new THREE.Mesh(coreTopGeo, steelTrimMat);
  coreLayerTop.position.set(0, 0.09, 0.04);
  coreLayerTop.castShadow = true;
  root.add(coreLayerTop);

  // 4. Signature Articulated Kaali-Peeli Mechanical Meter Flag Arm (right flank)
  const meterArmGroup = new THREE.Group();
  meterArmGroup.position.set(1.18, 0.08, 0.16);

  const pivotHubGeo = track(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 24));
  pivotHubGeo.rotateZ(Math.PI / 2);
  const pivotHub = new THREE.Mesh(pivotHubGeo, brassChamferMat);
  pivotHub.castShadow = true;
  meterArmGroup.add(pivotHub);

  const stemGeo = track(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 16));
  const stemMesh = new THREE.Mesh(stemGeo, steelTrimMat);
  stemMesh.position.set(0.055, 0.28, 0);
  stemMesh.castShadow = true;
  meterArmGroup.add(stemMesh);

  const flagShape = createRoundedBoxShape(0.32, 0.19, 0.024);
  const flagGeo = track(
    new THREE.ExtrudeGeometry(flagShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2
    })
  );
  flagGeo.center();
  const flagMesh = new THREE.Mesh(flagGeo, meterFlagMat);
  flagMesh.position.set(0.055, 0.52, 0.14);
  flagMesh.rotation.y = Math.PI / 2;
  flagMesh.castShadow = true;
  meterArmGroup.add(flagMesh);

  root.add(meterArmGroup);

  const dispose = () => {
    disposables.forEach(item => item.dispose());
  };

  return {
    root,
    chassisGroup,
    visorGroup,
    coreLayerTop,
    coreLayerMid,
    coreLayerBottom,
    meterArmGroup,
    meterFlagMat,
    shaderUniforms,
    dispose
  };
}
