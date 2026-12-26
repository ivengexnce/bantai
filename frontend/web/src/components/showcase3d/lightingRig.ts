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
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new RoomEnvironment();
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.45;
  envScene.dispose();
  pmrem.dispose();

  const ambient = new THREE.AmbientLight('#f4efe4', 0.24);
  scene.add(ambient);

  const hemiBounce = new THREE.HemisphereLight('#d6deff', '#2a2216', 0.42);
  scene.add(hemiBounce);

  const keyLight = new THREE.SpotLight('#fff8ec', 15.5, 16, Math.PI / 4, 0.68, 1.3);
  keyLight.position.set(2.4, 3.6, 3.8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(isMobile ? 512 : 1024, isMobile ? 512 : 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 12;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const fillLight = new THREE.DirectionalLight('#b4c6ff', 0.72);
  fillLight.position.set(-3.2, 1.5, 2.5);
  scene.add(fillLight);

  const rimLight = new THREE.SpotLight('#ffb800', 15, 14, Math.PI / 4.2, 0.72, 1.25);
  rimLight.position.set(-2.4, 2.5, -2.8);
  scene.add(rimLight);
  scene.add(rimLight.target);

  const accentLight = new THREE.PointLight('#ffd98c', 0.9, 6.5, 1.6);
  accentLight.position.set(0.6, 0.8, 2.2);
  scene.add(accentLight);

  const updatePointerLight = (nx: number, ny: number) => {
    accentLight.position.x = THREE.MathUtils.clamp(nx * 1.8, -2.0, 2.0);
    accentLight.position.y = THREE.MathUtils.clamp(0.4 + ny * 0.9, -0.3, 1.8);
  };

  const dispose = () => {
    envRT.dispose();
    scene.environment = null;
    keyLight.shadow.map?.dispose();
    scene.remove(ambient, hemiBounce, keyLight, keyLight.target, fillLight, rimLight, rimLight.target, accentLight);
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
