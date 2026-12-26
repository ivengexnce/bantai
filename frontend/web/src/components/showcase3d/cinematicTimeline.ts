import gsap from 'gsap';
import { CameraController } from './cameraController';
import { StudioLighting } from './lightingRig';
import { BantaiProductModel } from './productModel';

export type WorkspaceMode = 'chat' | 'code' | 'vault';

export interface WorkspaceModeSpec {
  id: WorkspaceMode;
  label: string;
  greeting: string;
  subtitle: string;
  accentHex: string;
  rgb: [number, number, number];
  azimuth: number;
  sessions: string[];
  samplePrompt: string;
  sampleReply: string;
  quickChips: Array<{ label: string; prompt: string; reply: string }>;
}

export const WORKSPACE_MODES: WorkspaceModeSpec[] = [
  {
    id: 'chat',
    label: 'Chat',
    greeting: "Hey, I'm BANTAI",
    subtitle: 'Local Hinglish, Hindi & English AI running privately on Ollama.',
    accentHex: '#ffb800',
    rgb: [1.0, 0.72, 0.0],
    azimuth: 0.16,
    sessions: ['DPDP Act Hinglish guide', 'Prepare interview prep notes', 'Summarize sprint standup'],
    samplePrompt: 'DPDP Act 2023 ko 2 simple Hinglish lines mein samjhao.',
    sampleReply:
      'Har user ko clear notice milna chahiye ki uska personal data kyu liya ja raha hai, aur woh Settings se kabhi bhi consent withdraw ya account wipe kar sakta hai.',
    quickChips: [
      {
        label: 'Explain DPDP',
        prompt: 'Explain DPDP Act 2023 user consent in Hinglish.',
        reply:
          'Users get plain-language notices, explicit consent toggles, and one-click export or full UID wipe right inside Settings.'
      },
      {
        label: 'Draft reply',
        prompt: 'Draft a polite sprint update for the product team.',
        reply:
          'Update: Local Ollama 3B/7B chat streaming and Firestore UID isolation passed all checks; Android companion sync is ready for review.'
      }
    ]
  },
  {
    id: 'code',
    label: 'Code',
    greeting: 'What can I help build?',
    subtitle: 'Fix bugs, review queries, and run guarded terminal steps locally.',
    accentHex: '#3ce8a6',
    rgb: [0.235, 0.91, 0.65],
    azimuth: -0.22,
    sessions: ['Fix UID filter in tasks API', 'Add HttpOnly CSRF middleware', 'Refactor SSE reconnect loop'],
    samplePrompt: 'Show a safe MongoDB update filter verifying session UID ownership.',
    sampleReply:
      'Query with { _id: taskId, userId: req.user.userId } using the verified server session UID so cross-user writes always fail safely.',
    quickChips: [
      {
        label: 'Check UID filter',
        prompt: 'Verify Firestore rule for private user memory.',
        reply:
          'match /users/{userId}/{doc=**} allows read/write strictly when request.auth != null && request.auth.uid == userId.'
      },
      {
        label: 'Test SSE stream',
        prompt: 'Check Ollama localhost latency budget.',
        reply:
          'BANTAI Lite (qwen2.5:3b) streams at ~2200 ch/s in 4 GB RAM, while Pro (qwen2.5:7b) handles multi-file reasoning locally.'
      }
    ]
  },
  {
    id: 'vault',
    label: 'Vault',
    greeting: 'Ask across your private docs',
    subtitle: 'Upload PDFs or Markdown notes to /users/{uid} with human approval gates.',
    accentHex: '#60a5fa',
    rgb: [0.376, 0.647, 0.98],
    azimuth: 0.28,
    sessions: ['hybrid_rag.pdf (1.4 MB)', 'architecture_notes.md', 'Action gate audit log'],
    samplePrompt: 'Hold sensitive actions until I approve arguments.',
    sampleReply:
      'Prepared email parameters inside Workspace Actions. Holding execution at requires_approval until you click Approve & Execute.',
    quickChips: [
      {
        label: 'Inspect gate',
        prompt: 'Why did my agent pause step 2?',
        reply:
          'External actions like sending emails halt at the Human Authorization Gate so you can inspect JSON arguments or verify with TOTP 2FA.'
      },
      {
        label: 'Search PDF',
        prompt: 'Find session revocation notes in architecture_notes.md.',
        reply:
          'Matched section 4.2: Disabling MFA or revoking sessions increments tokenVersion on the MongoDB UID so stale cookies fail cleanly.'
      }
    ]
  }
];

export interface CreateMascotControllerOptions {
  product: BantaiProductModel;
  cameraCtrl: CameraController;
  lighting: StudioLighting;
  reducedMotion: boolean;
}

export interface TimelineController {
  setMode: (mode: WorkspaceMode) => void;
  triggerReaction: () => void;
  setPointerLook: (nx: number, ny: number) => void;
  setTypingActive: (typing: boolean) => void;
  destroy: () => void;
}

export function createMascotController(opts: CreateMascotControllerOptions): TimelineController {
  const { product, cameraCtrl, lighting, reducedMotion } = opts;
  let isTyping = false;

  // Periodic natural eye blink
  let blinkInterval: ReturnType<typeof setInterval> | null = null;
  if (!reducedMotion) {
    blinkInterval = setInterval(() => {
      gsap.to([product.leftEye.scale, product.rightEye.scale], {
        y: 0.14,
        duration: 0.08,
        yoyo: true,
        repeat: 1,
        ease: 'power2.inOut'
      });
    }, 4200);
  }

  const setPointerLook = (nx: number, ny: number) => {
    if (reducedMotion || isTyping) return;
    gsap.to(product.headGroup.rotation, {
      y: nx * 0.28,
      x: -ny * 0.16,
      duration: 0.45,
      ease: 'power2.out',
      overwrite: 'auto'
    });
    gsap.to(product.bodyGroup.rotation, {
      y: nx * 0.08,
      duration: 0.55,
      ease: 'power2.out',
      overwrite: 'auto'
    });
  };

  const setTypingActive = (typing: boolean) => {
    if (typing === isTyping || reducedMotion) {
      isTyping = typing;
      return;
    }
    isTyping = typing;
    gsap.to(product.headGroup.rotation, {
      x: typing ? 0.2 : 0,
      y: typing ? 0.05 : 0,
      duration: 0.35,
      ease: 'power2.out',
      overwrite: 'auto'
    });
    gsap.to(product.bodyGroup.rotation, {
      x: typing ? 0.08 : 0,
      duration: 0.4,
      ease: 'power2.out',
      overwrite: 'auto'
    });
  };

  const triggerReaction = () => {
    if (reducedMotion) return;
    isTyping = false;
    gsap.to(product.headGroup.rotation, { x: -0.05, duration: 0.22, yoyo: true, repeat: 1, ease: 'power2.out' });
    gsap.to(product.bodyGroup.rotation, { x: 0, duration: 0.28, ease: 'power2.out' });
    gsap.fromTo(
      product.bodyGroup.position,
      { y: 0 },
      { y: 0.12, duration: 0.22, yoyo: true, repeat: 1, ease: 'power2.out' }
    );
    gsap.fromTo(
      product.rightArm.rotation,
      { z: 0 },
      { z: 0.68, duration: 0.24, yoyo: true, repeat: 1, ease: 'back.out(2)' }
    );
    gsap.fromTo(
      product.leftArm.rotation,
      { z: 0 },
      { z: -0.35, duration: 0.24, yoyo: true, repeat: 1, ease: 'power2.out' }
    );
    gsap.fromTo(
      [product.leftEye.scale, product.rightEye.scale],
      { x: 1, y: 1 },
      { x: 1.08, y: 0.62, duration: 0.16, yoyo: true, repeat: 1, ease: 'power2.out' }
    );
  };

  const setMode = (mode: WorkspaceMode) => {
    const spec = WORKSPACE_MODES.find(m => m.id === mode) || WORKSPACE_MODES[0];
    const [r, g, b] = spec.rgb;

    gsap.to(product.eyeMat.color, { r, g, b, duration: 0.4 });
    gsap.to(product.eyeMat.emissive, { r, g, b, duration: 0.4 });
    gsap.to(product.headbandMat.color, { r, g, b, duration: 0.4 });
    gsap.to(lighting.rimLight.color, { r, g, b, duration: 0.45 });

    if (!reducedMotion) {
      gsap.to(cameraCtrl.rig, {
        azimuth: spec.azimuth,
        duration: 0.75,
        ease: 'power3.out'
      });
      triggerReaction();
    }
  };

  const destroy = () => {
    if (blinkInterval) clearInterval(blinkInterval);
    gsap.killTweensOf([
      product.bodyGroup.position,
      product.bodyGroup.rotation,
      product.headGroup.rotation,
      product.leftEye.scale,
      product.rightEye.scale,
      product.leftArm.rotation,
      product.rightArm.rotation,
      product.eyeMat.color,
      product.eyeMat.emissive,
      product.headbandMat.color,
      cameraCtrl.rig,
      lighting.rimLight.color
    ]);
  };

  return {
    setMode,
    triggerReaction,
    setPointerLook,
    setTypingActive,
    destroy
  };
}
