import * as THREE from 'three';

export function createMascotBadgeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const drawFallback = () => {
    if (!ctx) return;
    ctx.fillStyle = '#121210';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#ffb800';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(14, 14, size - 28, size - 28, 36);
    ctx.stroke();

    ctx.fillStyle = '#ffb800';
    ctx.font = 'bold 110px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('B', size / 2, size / 2 + 6);
  };

  drawFallback();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  if (typeof window !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!ctx) return;
      ctx.fillStyle = '#f7f3e8';
      ctx.beginPath();
      ctx.roundRect(8, 8, size - 16, size - 16, 40);
      ctx.fill();
      ctx.drawImage(img, 24, 24, size - 48, size - 48);
      tex.needsUpdate = true;
    };
    img.src = '/bantai-logo-mark.png';
  }

  return tex;
}

export function createStudioFloorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColorInner: { value: new THREE.Color('#191714') },
      uColorOuter: { value: new THREE.Color('#090908') },
      uAccent: { value: new THREE.Color('#ffb800') }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorInner;
      uniform vec3 uColorOuter;
      uniform vec3 uAccent;
      varying vec2 vUv;

      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float edgeFade = 1.0 - smoothstep(0.58, 0.96, d);
        float glow = exp(-d * 3.2) * edgeFade;
        float ring = smoothstep(0.008, 0.0, abs(d - 0.34)) * 0.12 * edgeFade;
        vec3 col = mix(uColorOuter, uColorInner, glow) + uAccent * ring;
        float alpha = clamp(glow * 0.85 + ring, 0.0, 1.0) * edgeFade;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}
