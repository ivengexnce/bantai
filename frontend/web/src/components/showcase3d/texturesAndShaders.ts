import * as THREE from 'three';

function loadTextureWithCanvasFallback(
  imageUrl: string,
  drawFallback: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  overlayOnImage?: (ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) => void,
  width = 512,
  height = 512
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    drawFallback(ctx, width, height);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  if (typeof window !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!ctx) return;
      if (overlayOnImage) {
        overlayOnImage(ctx, img, width, height);
      } else {
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
      }
      tex.needsUpdate = true;
    };
    img.src = imageUrl;
  }

  return tex;
}

export function createBrushedMetalMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (bCtx && rCtx) {
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = '#3d3d3d';
    rCtx.fillRect(0, 0, size, size);

    // Deterministic horizontal CNC brushed grain lines
    for (let y = 0; y < size; y++) {
      const seed = Math.sin(y * 12.9898) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const bVal = Math.floor(110 + frac * 42);
      const rVal = Math.floor(46 + frac * 34);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(0, y, size, 1);

      rCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
      rCtx.fillRect(0, y, size, 1);
    }

    // Subtle micro cross-sheen variation
    for (let i = 0; i < 420; i++) {
      const s1 = Math.abs(Math.sin(i * 78.233));
      const s2 = Math.abs(Math.sin(i * 39.417));
      const x = Math.floor(s1 * size);
      const y = Math.floor(s2 * size);
      const len = 18 + Math.floor(s1 * 64);
      bCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      bCtx.fillRect(x, y, len, 1);
    }
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);

  return { bumpMap, roughnessMap };
}

export function createSapphireDisplayTexture(): THREE.CanvasTexture {
  const drawHud = (ctx: CanvasRenderingContext2D, w: number, h: number, emblem?: HTMLImageElement) => {
    // Deep sapphire OLED dial background
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#07080a');
    grad.addColorStop(0.5, '#0d1017');
    grad.addColorStop(1, '#080807');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle precision telemetry grid
    ctx.strokeStyle = 'rgba(255, 184, 0, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 32; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 18);
      ctx.lineTo(x, h - 18);
      ctx.stroke();
    }
    for (let y = 24; y < h; y += 48) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(w - 20, y);
      ctx.stroke();
    }

    // Precision outer hairline frame
    ctx.strokeStyle = 'rgba(255, 184, 0, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, w - 40, h - 40);

    // Header bar inside OLED dial
    ctx.fillStyle = '#ffb800';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('BANTAI // MH·01 INSTRUMENT', 42, 58);

    ctx.fillStyle = '#3ce8a6';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('OLLAMA 11434 · LOCAL SILICON', 42, 86);

    // Brand emblem mark integrated cleanly on the right
    if (emblem) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.beginPath();
      ctx.roundRect(w - 134, 38, 88, 88, 12);
      ctx.fill();
      ctx.drawImage(emblem, w - 126, 46, 72, 72);
      ctx.restore();
    } else {
      ctx.fillStyle = '#ffb800';
      ctx.fillRect(w - 122, 42, 76, 76);
      ctx.fillStyle = '#111110';
      ctx.font = 'bold 42px sans-serif';
      ctx.fillText('B', w - 99, 95);
    }

    // Metric readout panels
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(42, 128, w - 84, 118);
    ctx.strokeStyle = 'rgba(60, 232, 166, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(42, 128, w - 84, 118);

    ctx.fillStyle = '#c5bfb2';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('ACTIVE WEIGHTS          HINGLISH + CODE PRO 7B', 60, 162);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('₹0.00 / TOKEN  ·  UID AES-256-GCM', 60, 206);
    ctx.fillStyle = '#3ce8a6';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('STATUS: METER DOWN · ZERO EXTERNAL API EGRESS', 60, 234);

    // Neural signal waveform bar
    const baseY = 304;
    for (let i = 0; i < 42; i++) {
      const x = 44 + i * 21;
      const amp = 14 + Math.abs(Math.sin(i * 0.45)) * 34;
      ctx.fillStyle = i % 5 === 0 ? '#3ce8a6' : '#ffb800';
      ctx.fillRect(x, baseY - amp * 0.5, 10, amp);
    }

    // Footer plate text
    ctx.fillStyle = '#9b9588';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('APNA MODEL. APNA DIMAAG. APNA AI.', 42, h - 42);
    ctx.fillStyle = '#ffb800';
    ctx.fillText('MUMBAI SPEC // REV 04', w - 240, h - 42);
  };

  return loadTextureWithCanvasFallback(
    '/bantai-logo-mark.png',
    (ctx, w, h) => drawHud(ctx, w, h),
    (ctx, img, w, h) => drawHud(ctx, w, h, img),
    1024,
    384
  );
}

export function createBrandPlateTexture(): THREE.CanvasTexture {
  const drawPlate = (ctx: CanvasRenderingContext2D, w: number, h: number, logo?: HTMLImageElement) => {
    ctx.fillStyle = '#121210';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#d4a644';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    if (logo) {
      ctx.fillStyle = '#f7f3e8';
      ctx.beginPath();
      ctx.roundRect(w / 2 - 58, 42, 116, 116, 16);
      ctx.fill();
      ctx.drawImage(logo, w / 2 - 46, 54, 92, 92);
    }

    ctx.fillStyle = '#f7f3e8';
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('BANTAI // MH·01', w / 2, 206);

    ctx.fillStyle = '#d4a644';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('SOVEREIGN LOCAL INSTRUMENT', w / 2, 238);
    ctx.textAlign = 'left';
  };

  return loadTextureWithCanvasFallback(
    '/brand-icon.png',
    (ctx, w, h) => drawPlate(ctx, w, h),
    (ctx, img, w, h) => drawPlate(ctx, w, h, img),
    512,
    280
  );
}

export function createCoreShaderMaterial(): {
  material: THREE.ShaderMaterial;
  uniforms: { uTime: { value: number }; uPulse: { value: number } };
} {
  const uniforms = {
    uTime: { value: 0 },
    uPulse: { value: 0.35 }
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulse;
      varying vec2 vUv;
      varying vec3 vNormal;

      void main() {
        vec2 centered = vUv - 0.5;
        float dist = length(centered);

        // Precision silicon bus traces
        float gridX = smoothstep(0.035, 0.0, abs(fract(vUv.x * 16.0) - 0.5));
        float gridY = smoothstep(0.035, 0.0, abs(fract(vUv.y * 10.0) - 0.5));
        float traces = max(gridX, gridY) * 0.45;

        // Traveling compute wavefront across die
        float wave = sin(dist * 26.0 - uTime * 3.4);
        float pulseMask = smoothstep(0.35, 0.98, wave) * (0.35 + uPulse * 1.45);

        vec3 baseSilicon = vec3(0.05, 0.055, 0.07);
        vec3 marigold = vec3(1.0, 0.72, 0.02);
        vec3 emerald = vec3(0.24, 0.91, 0.65);

        vec3 traceColor = mix(marigold, emerald, 0.5 + 0.5 * sin(uTime * 1.4 + vUv.x * 6.28));
        float radialFade = 1.0 - smoothstep(0.18, 0.62, dist);

        vec3 col = baseSilicon + traceColor * traces * (0.55 + uPulse) + emerald * pulseMask * radialFade * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  return { material, uniforms };
}

export function createStudioFloorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColorInner: { value: new THREE.Color('#1c1914') },
      uColorOuter: { value: new THREE.Color('#0a0a09') },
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
        float glow = exp(-d * 3.1);
        float ring1 = smoothstep(0.008, 0.0, abs(d - 0.34)) * 0.14;
        float ring2 = smoothstep(0.006, 0.0, abs(d - 0.52)) * 0.09;
        vec3 col = mix(uColorOuter, uColorInner, glow) + uAccent * (ring1 + ring2);
        float alpha = clamp(glow * 0.95 + ring1 + ring2, 0.0, 1.0);
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}
