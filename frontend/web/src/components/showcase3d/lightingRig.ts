import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export interface StudioLighting {
  keyLight: THREE.SpotLight;
  fillLight: THREE.DirectionalLight;
  rimLight: THREE.SpotLight;
  accentLight: THREE.PointLight;
  updatePointerLight: (nx: number, ny: number) => void;
  dispose: () => void;
}

export function setupStudioLighting(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  isMobile: boolean
): StudioLighting {
  // Local procedural HDRI reflections via PMREM + RoomEnvironment (zero external network fetches)
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new RoomEnvironment();
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.88;
  envScene.dispose();
  pmrem.dispose();

  const ambient = new THREE.AmbientLight('#f4efe4', 0.22);
  scene.add(ambient);

  // Overhead warm studio softbox key light
  const keyLight = new THREE.SpotLight('#fff6e5', 24, 18, Math.PI / 4.2, 0.55, 1.4);
  keyLight.position.set(3.2, 4.4, 3.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(isMobile ? 512 : 1024, isMobile ? 512 : 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 14;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.015;
  scene.add(keyLight);
  scene.add(keyLight.target);

  // Cool architectural slate fill to preserve dark anodized surface gradation
  const fillLight = new THREE.DirectionalLight('#9ab2ff', 0.95);
  fillLight.position.set(-3.8, 1.6, 2.2);
  scene.add(fillLight);

  // Taxi Marigold back-left silhouette rim light
  const rimLight = new THREE.SpotLight('#ffb800', 28, 16, Math.PI / 5, 0.65, 1.3);
  rimLight.position.set(-2.8, 2.7, -3.4);
  scene.add(rimLight);
  scene.add(rimLight.target);

  // Subtle responsive cursor specular accent light
  const accentLight = new THREE.PointLight('#ffd269', 2.4, 7.5, 1.8);
  accentLight.position.set(0.9, 1.1, 2.4);
  scene.add(accentLight);

  const updatePointerLight = (nx: number, ny: number) => {
    accentLight.position.x = THREE.MathUtils.clamp(nx * 2.1, -2.4, 2.4);
    accentLight.position.y = THREE.MathUtils.clamp(0.85 + ny * 1.15, -0.2, 2.6);
  };

  const dispose = () => {
    envRT.dispose();
    scene.environment = null;
    keyLight.shadow.map?.dispose();
    scene.remove(ambient, keyLight, keyLight.target, fillLight, rimLight, rimLight.target, accentLight);
  };

  return {
    keyLight,
    fillLight,
    rimLight,
    accentLight,
    updatePointerLight,
    dispose
  };
}
