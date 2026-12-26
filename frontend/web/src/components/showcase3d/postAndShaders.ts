import * as THREE from 'three';

export interface PostPipeline {
  render: () => void;
  resize: (width: number, height: number, dpr: number) => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera
): PostPipeline {
  return {
    render: () => renderer.render(scene, camera),
    resize: () => { },
    dispose: () => { }
  };
}
