import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CameraController } from './cameraController';
import { StudioLighting } from './lightingRig';
import { BantaiProductModel } from './productModel';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(ScrollTrigger);
}

export interface FilmChapter {
  index: number;
  label: string;
  tag: string;
  title: string;
  caption: string;
  seekAt: number;
}

export const FILM_CHAPTERS: FilmChapter[] = [
  {
    index: 0,
    label: 'profile',
    tag: 'ACT 01 // HERO PROFILE',
    title: 'Anodized Aluminum & Sapphire Dial',
    caption:
      'CNC-milled dark aluminum chassis with a Taxi Marigold brass belt and optical sapphire OLED telemetry visor.',
    seekAt: 0
  },
  {
    index: 1,
    label: 'macro',
    tag: 'ACT 02 // SAPPHIRE MACRO',
    title: 'Zero-Egress Prompt Telemetry',
    caption:
      'Live Ollama 11434 local weights inference inside a high-contrast instrument visor — ₹0.00 external API billing.',
    seekAt: 0.28
  },
  {
    index: 2,
    label: 'explode',
    tag: 'ACT 03 // SILICON EXPLODE',
    title: 'Sovereign Neural Die Architecture',
    caption:
      'Three-layer thermal vapor chamber splits open to reveal the local quantized weights core & encrypted UID bus.',
    seekAt: 0.56
  },
  {
    index: 3,
    label: 'meter',
    tag: 'ACT 04 // METER DOWN',
    title: 'Mechanical Dispatch Active',
    caption:
      'The signature Kaali-Peeli mechanical meter drops flat, locking local execution mode and activating emerald telemetry.',
    seekAt: 0.82
  }
];

export interface CreateCinematicTimelineOptions {
  containerEl: HTMLElement;
  product: BantaiProductModel;
  cameraCtrl: CameraController;
  lighting: StudioLighting;
  reducedMotion: boolean;
  onChapterChange: (idx: number) => void;
  onProgressChange: (progress: number) => void;
  onMeterTrigger: (down: boolean) => void;
  onPlayStateChange: (playing: boolean) => void;
}

export interface TimelineController {
  play: () => void;
  pause: () => void;
  replay: () => void;
  seekChapter: (idx: number) => void;
  setScrollScrubMode: (enabled: boolean) => void;
  destroy: () => void;
}

export function createCinematicTimeline(opts: CreateCinematicTimelineOptions): TimelineController {
  const {
    containerEl,
    product,
    cameraCtrl,
    lighting,
    reducedMotion,
    onChapterChange,
    onProgressChange,
    onMeterTrigger,
    onPlayStateChange
  } = opts;

  let scrollTriggerInstance: ScrollTrigger | null = null;
  let lastChapter = -1;
  let lastMeterDown = false;

  const syncDerivedState = (progress: number) => {
    onProgressChange(progress);

    let nextChapter = 0;
    for (let i = FILM_CHAPTERS.length - 1; i >= 0; i--) {
      if (progress >= FILM_CHAPTERS[i].seekAt - 0.01) {
        nextChapter = i;
        break;
      }
    }
    if (nextChapter !== lastChapter) {
      lastChapter = nextChapter;
      onChapterChange(nextChapter);
    }

    const shouldMeterBeDown = progress >= 0.78;
    if (shouldMeterBeDown !== lastMeterDown) {
      lastMeterDown = shouldMeterBeDown;
      onMeterTrigger(shouldMeterBeDown);
    }
  };

  const tl = gsap.timeline({
    paused: true,
    repeat: reducedMotion ? 0 : -1,
    repeatDelay: 1.6,
    onUpdate: () => syncDerivedState(tl.progress()),
    onStart: () => onPlayStateChange(true),
    onComplete: () => onPlayStateChange(false)
  });

  if (!reducedMotion) {
    // Stage 1: Dramatic Hero Sweep (0s -> 3.0s)
    tl.to(
      cameraCtrl.rig,
      {
        azimuth: -0.35,
        elevation: 0.42,
        distance: 3.35,
        fov: 35,
        duration: 3.0,
        ease: 'power2.inOut'
      },
      0
    );
    tl.to(
      product.root.rotation,
      { y: 0.28, duration: 3.0, ease: 'sine.inOut' },
      0
    );

    // Stage 2: Sapphire Visor Macro Dolly-In (3.0s -> 6.0s)
    tl.to(
      cameraCtrl.rig,
      {
        azimuth: 0.14,
        elevation: 0.52,
        distance: 2.35,
        fov: 28,
        targetX: 0.05,
        targetY: 0.18,
        targetZ: 0.18,
        duration: 3.0,
        ease: 'expo.inOut'
      },
      3.0
    );
    tl.to(
      lighting.rimLight,
      { intensity: 38, duration: 2.5, ease: 'sine.inOut' },
      3.2
    );

    // Stage 3: Precision 3-Layer Silicon Core Explode (6.0s -> 9.0s)
    tl.to(
      cameraCtrl.rig,
      {
        azimuth: 0.78,
        elevation: 0.46,
        distance: 3.85,
        fov: 36,
        targetX: 0,
        targetY: 0.22,
        targetZ: 0,
        duration: 2.6,
        ease: 'power3.inOut'
      },
      6.0
    );
    tl.to(product.visorGroup.position, { y: 0.62, duration: 2.1, ease: 'power3.out' }, 6.1);
    tl.to(product.coreLayerTop.position, { y: 0.42, duration: 2.1, ease: 'power3.out' }, 6.2);
    tl.to(product.coreLayerMid.position, { y: 0.24, duration: 2.1, ease: 'power3.out' }, 6.25);
    tl.to(product.coreLayerBottom.position, { y: -0.22, duration: 2.1, ease: 'power3.out' }, 6.3);
    tl.to(product.shaderUniforms.uPulse, { value: 1.0, duration: 1.8, ease: 'sine.inOut' }, 6.2);

    // Stage 4: Reassembly + Signature Meter Drop Finale (9.0s -> 11.4s)
    tl.to(product.visorGroup.position, { y: 0, duration: 1.2, ease: 'power3.inOut' }, 9.0);
    tl.to(product.coreLayerTop.position, { y: 0.09, duration: 1.2, ease: 'power3.inOut' }, 9.05);
    tl.to(product.coreLayerMid.position, { y: 0.045, duration: 1.2, ease: 'power3.inOut' }, 9.05);
    tl.to(product.coreLayerBottom.position, { y: 0, duration: 1.2, ease: 'power3.inOut' }, 9.05);
    tl.to(product.shaderUniforms.uPulse, { value: 0.35, duration: 1.2 }, 9.1);

    tl.to(
      cameraCtrl.rig,
      {
        azimuth: 0.56,
        elevation: 0.38,
        distance: 3.45,
        fov: 35,
        targetX: 0.22,
        targetY: 0.12,
        targetZ: 0.05,
        duration: 1.8,
        ease: 'power2.out'
      },
      9.1
    );

    // Drop the mechanical Taxi Marigold meter flag arm!
    tl.to(
      product.meterArmGroup.rotation,
      { x: 0.85, duration: 0.55, ease: 'back.out(1.9)' },
      9.55
    );
    tl.to(
      product.meterFlagMat.color,
      { r: 0.235, g: 0.91, b: 0.65, duration: 0.45 },
      9.6
    );
    tl.to(
      product.meterFlagMat.emissive,
      { r: 0.235, g: 0.91, b: 0.65, duration: 0.45 },
      9.6
    );

    // Return smoothly to hero home pose for seamless loop
    tl.to(
      [product.meterArmGroup.rotation],
      { x: 0, duration: 0.65, ease: 'power2.inOut' },
      11.0
    );
    tl.to(
      product.meterFlagMat.color,
      { r: 1, g: 0.18, b: 0.49, duration: 0.4 },
      11.0
    );
    tl.to(
      product.meterFlagMat.emissive,
      { r: 1, g: 0.18, b: 0.49, duration: 0.4 },
      11.0
    );
    tl.to(
      cameraCtrl.rig,
      {
        azimuth: 0.42,
        elevation: 0.36,
        distance: 3.55,
        fov: 36,
        targetX: 0,
        targetY: 0.08,
        targetZ: 0,
        duration: 1.1,
        ease: 'power2.inOut'
      },
      11.1
    );
    tl.to(product.root.rotation, { y: 0, duration: 1.1, ease: 'power2.inOut' }, 11.1);
  }

  const play = () => {
    gsap.killTweensOf(tl);
    scrollTriggerInstance?.kill();
    scrollTriggerInstance = null;
    tl.play();
    onPlayStateChange(true);
  };

  const pause = () => {
    gsap.killTweensOf(tl);
    tl.pause();
    onPlayStateChange(false);
  };

  const replay = () => {
    gsap.killTweensOf(tl);
    scrollTriggerInstance?.kill();
    scrollTriggerInstance = null;
    tl.restart();
    onPlayStateChange(true);
  };

  const seekChapter = (idx: number) => {
    const ch = FILM_CHAPTERS[idx];
    if (!ch) return;
    gsap.killTweensOf(tl);
    scrollTriggerInstance?.kill();
    scrollTriggerInstance = null;
    tl.pause();
    onPlayStateChange(false);
    if (reducedMotion) {
      tl.progress(ch.seekAt);
      syncDerivedState(ch.seekAt);
      return;
    }
    gsap.to(tl, {
      progress: ch.seekAt,
      duration: 0.85,
      ease: 'power3.out'
    });
  };

  const setScrollScrubMode = (enabled: boolean) => {
    gsap.killTweensOf(tl);
    scrollTriggerInstance?.kill();
    scrollTriggerInstance = null;

    if (!enabled) {
      return;
    }

    tl.pause();
    onPlayStateChange(false);

    scrollTriggerInstance = ScrollTrigger.create({
      trigger: containerEl,
      start: 'top 75%',
      end: 'bottom 25%',
      scrub: 0.85,
      onUpdate: self => {
        tl.progress(self.progress);
      }
    });
  };

  const destroy = () => {
    gsap.killTweensOf(tl);
    scrollTriggerInstance?.kill();
    scrollTriggerInstance = null;
    tl.kill();
  };

  return {
    play,
    pause,
    replay,
    seekChapter,
    setScrollScrubMode,
    destroy
  };
}
