import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export interface PostPipeline {
  render: () => void;
  resize: (width: number, height: number, dpr: number) => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  isMobile: boolean
): PostPipeline {
  // Skip multi-pass composer on mobile GPUs for crisp 60 FPS thermals
  if (isMobile) {
    return {
      render: () => renderer.render(scene, camera),
      resize: () => { },
      dispose: () => { }
    };
  }

  let composer: EffectComposer | null = null;
  let bloomPass: UnrealBloomPass | null = null;

  try {
    composer = new EffectComposer(renderer);
    composer.setSize(width, height);
    composer.addPass(new RenderPass(scene, camera));

    // High threshold keeps brushed aluminum dark & clean while only glowing OLED/core highlights bloom delicately
    bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.22, 0.35, 0.88);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
  } catch {
    composer = null;
  }

  const render = () => {
    if (composer) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  };

  const resize = (w: number, h: number, dpr: number) => {
    if (composer) {
      composer.setPixelRatio(dpr);
      composer.setSize(w, h);
    }
    if (bloomPass) {
      bloomPass.resolution.set(w, h);
    }
  };

  const dispose = () => {
    bloomPass?.dispose();
    composer?.dispose();
  };

  return { render, resize, dispose };
}
