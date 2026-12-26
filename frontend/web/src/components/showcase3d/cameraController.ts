import * as THREE from 'three';

export interface CameraRigState {
  azimuth: number;
  elevation: number;
  distance: number;
  fov: number;
  targetX: number;
  targetY: number;
  targetZ: number;
}

export interface CameraController {
  camera: THREE.PerspectiveCamera;
  rig: CameraRigState;
  setPointerOffset: (nx: number, ny: number) => void;
  addDragDelta: (dx: number, dy: number) => void;
  resize: (width: number, height: number) => void;
  update: () => void;
}

export function createCameraController(width: number, height: number): CameraController {
  const aspect = Math.max(0.5, width / Math.max(1, height));
  const camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 40);

  const rig: CameraRigState = {
    azimuth: 0.18,
    elevation: 0.16,
    distance: aspect < 1 ? 3.9 : 3.25,
    fov: 34,
    targetX: 0,
    targetY: -0.04,
    targetZ: 0
  };

  let pointerX = 0;
  let pointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;

  let dragYaw = 0;
  let dragPitch = 0;
  let smoothDragYaw = 0;
  let smoothDragPitch = 0;

  const lookTarget = new THREE.Vector3();

  const setPointerOffset = (nx: number, ny: number) => {
    pointerX = THREE.MathUtils.clamp(nx, -1, 1);
    pointerY = THREE.MathUtils.clamp(ny, -1, 1);
  };

  const addDragDelta = (dx: number, dy: number) => {
    dragYaw = THREE.MathUtils.clamp(dragYaw - dx * 0.006, -1.2, 1.2);
    dragPitch = THREE.MathUtils.clamp(dragPitch + dy * 0.004, -0.35, 0.45);
  };

  const resize = (w: number, h: number) => {
    camera.aspect = Math.max(0.45, w / Math.max(1, h));
    camera.updateProjectionMatrix();
  };

  const update = () => {
    smoothPointerX += (pointerX - smoothPointerX) * 0.09;
    smoothPointerY += (pointerY - smoothPointerY) * 0.09;
    smoothDragYaw += (dragYaw - smoothDragYaw) * 0.1;
    smoothDragPitch += (dragPitch - smoothDragPitch) * 0.1;

    dragYaw *= 0.988;
    dragPitch *= 0.988;

    const az = rig.azimuth + smoothDragYaw + smoothPointerX * 0.14;
    const el = THREE.MathUtils.clamp(rig.elevation + smoothDragPitch + smoothPointerY * 0.08, -0.1, 0.7);

    const portraitComp = camera.aspect < 1 ? (1 - camera.aspect) * 1.15 : 0;
    const dist = rig.distance + portraitComp;

    const cosEl = Math.cos(el);
    camera.position.set(
      rig.targetX + dist * cosEl * Math.sin(az),
      rig.targetY + dist * Math.sin(el),
      rig.targetZ + dist * cosEl * Math.cos(az)
    );

    if (Math.abs(camera.fov - rig.fov) > 0.02) {
      camera.fov += (rig.fov - camera.fov) * 0.14;
      camera.updateProjectionMatrix();
    }

    lookTarget.set(rig.targetX, rig.targetY, rig.targetZ);
    camera.lookAt(lookTarget);
  };

  update();

  return {
    camera,
    rig,
    setPointerOffset,
    addDragDelta,
    resize,
    update
  };
}
