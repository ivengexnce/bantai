'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { AutoEmblem } from '../auto/AutoEmblem';
import { createCameraController } from './cameraController';
import { createCinematicTimeline, FILM_CHAPTERS, TimelineController } from './cinematicTimeline';
import { setupStudioLighting } from './lightingRig';
import { createPostPipeline } from './postAndShaders';
import { buildBantaiProductModel } from './productModel';
import { createStudioFloorMaterial } from './texturesAndShaders';

function playSubtleMechanicalClick() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(160, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.07);
    setTimeout(() => {
      ctx.close().catch(() => { });
    }, 150);
  } catch {
    // AudioContext blocked or unsupported
  }
}

function isWebGLSupported(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    return Boolean(testCanvas.getContext('webgl2') || testCanvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function BantaiProductStage() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const timelineCtrlRef = useRef<TimelineController | null>(null);
  const soundEnabledRef = useRef(false);

  const [webglReady, setWebglReady] = useState(true);
  const [activeChapter, setActiveChapter] = useState(0);
  const [filmProgress, setFilmProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [scrollScrub, setScrollScrub] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [meterActive, setMeterActive] = useState(false);

  useEffect(() => {
    soundEnabledRef.current = soundOn;
  }, [soundOn]);

  useEffect(() => {
    const host = canvasHostRef.current;
    const container = sectionRef.current;
    if (!host || !container || typeof window === 'undefined') return;

    if (!isWebGLSupported()) {
      setWebglReady(false);
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isMobile = window.innerWidth < 768;
    const initialW = Math.max(300, host.clientWidth || 960);
    const initialH = Math.max(340, host.clientHeight || 520);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: isMobile ? 'low-power' : 'high-performance',
        alpha: false
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const maxDpr = isMobile ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(initialW, initialH);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0a0a09');
    scene.fog = new THREE.FogExp2('#0a0a09', 0.065);

    const cameraCtrl = createCameraController(initialW, initialH);
    const lighting = setupStudioLighting(renderer, scene, isMobile);
    const product = buildBantaiProductModel();
    scene.add(product.root);

    // Subtle radial instrument studio plinth shadow floor
    const floorGeo = new THREE.PlaneGeometry(12, 12);
    floorGeo.rotateX(-Math.PI / 2);
    const floorShaderMat = createStudioFloorMaterial();
    const floorMesh = new THREE.Mesh(floorGeo, floorShaderMat);
    floorMesh.position.y = -0.3;
    scene.add(floorMesh);

    const shadowPlaneGeo = new THREE.PlaneGeometry(7, 7);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.45 });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowMat);
    shadowPlane.position.y = -0.295;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const post = createPostPipeline(renderer, scene, cameraCtrl.camera, initialW, initialH, isMobile);

    const ctrl = createCinematicTimeline({
      containerEl: container,
      product,
      cameraCtrl,
      lighting,
      reducedMotion,
      onChapterChange: idx => setActiveChapter(idx),
      onProgressChange: p => setFilmProgress(p),
      onMeterTrigger: down => {
        setMeterActive(down);
        if (down && soundEnabledRef.current) {
          playSubtleMechanicalClick();
        }
      },
      onPlayStateChange: playing => setIsPlaying(playing)
    });
    timelineCtrlRef.current = ctrl;

    // Visibility & off-screen frame loop suspension for 60 FPS battery hygiene
    let inViewport = true;
    let tabVisible = !document.hidden;
    let autoPlayedOnce = false;

    const observer = new IntersectionObserver(
      ([entry]) => {
        inViewport = entry.isIntersecting;
        if (inViewport && !autoPlayedOnce && !reducedMotion) {
          autoPlayedOnce = true;
          ctrl.play();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(container);

    const onVisibilityChange = () => {
      tabVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // Mouse parallax + drag-to-orbit interactions
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      cameraCtrl.setPointerOffset(nx, ny);
      lighting.updatePointerLight(nx, ny);
      if (dragging) {
        cameraCtrl.addDragDelta(e.clientX - lastX, e.clientY - lastY);
        lastX = e.clientX;
        lastY = e.clientY;
      }
    };
    const onPointerUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(entries => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(300, Math.round(entry.contentRect.width));
      const h = Math.max(320, Math.round(entry.contentRect.height));
      const curDpr = Math.min(window.devicePixelRatio || 1, w < 768 ? 1.5 : 2);
      renderer.setPixelRatio(curDpr);
      renderer.setSize(w, h);
      cameraCtrl.resize(w, h);
      post.resize(w, h, curDpr);
    });
    resizeObserver.observe(host);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!inViewport || !tabVisible) return;

      const elapsed = clock.getElapsedTime();
      product.shaderUniforms.uTime.value = elapsed;

      // Subtle floating instrument breath when unlocked/idling (respects reduced motion)
      if (!reducedMotion) {
        product.root.position.y = Math.sin(elapsed * 1.35) * 0.018;
      }

      cameraCtrl.update();
      post.render();
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);

      ctrl.destroy();
      timelineCtrlRef.current = null;
      post.dispose();
      product.dispose();
      lighting.dispose();
      floorGeo.dispose();
      floorShaderMat.dispose();
      shadowPlaneGeo.dispose();
      shadowMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  const currentChapter = FILM_CHAPTERS[activeChapter] || FILM_CHAPTERS[0];

  const handleTogglePlay = () => {
    const ctrl = timelineCtrlRef.current;
    if (!ctrl) return;
    if (isPlaying) ctrl.pause();
    else {
      if (scrollScrub) setScrollScrub(false);
      ctrl.play();
    }
  };

  const handleReplay = () => {
    setScrollScrub(false);
    timelineCtrlRef.current?.replay();
  };

  const handleToggleScrollScrub = () => {
    const next = !scrollScrub;
    setScrollScrub(next);
    timelineCtrlRef.current?.setScrollScrubMode(next);
  };

  return (
    <div ref={sectionRef} data-bantai-3d-stage="true" className="mx-auto max-w-7xl px-4 sm:px-6 space-y-5">
      {/* Studio Film Stage Frame */}
      <div className="border-2 border-[var(--line)] bg-[#0a0a09] text-[#f7f3e8] shadow-[8px_8px_0_var(--ink)] overflow-hidden">
        {/* Top Studio Slate Telemetry */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#111110] px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <AutoEmblem size={26} alt="BANTAI studio emblem" />
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#ffb800]">
                {currentChapter.tag}
              </p>
              <p className="font-display text-sm sm:text-base font-black text-white truncate">
                {currentChapter.title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 font-mono text-[10px]">
            <span
              className={`px-2.5 py-1 border font-bold uppercase ${meterActive
                ? 'border-[#3ce8a6] bg-[#3ce8a6]/15 text-[#3ce8a6]'
                : 'border-[#ff2e7e]/50 bg-[#ff2e7e]/15 text-[#ff70a6]'
                }`}
            >
              {meterActive ? 'METER DOWN · ₹0.00 API' : 'FOR HIRE · STANDBY'}
            </span>
            <span className="hidden md:inline text-[#c5bfb2]">Drag to orbit · Scroll or Replay</span>
          </div>
        </div>

        {/* WebGL Canvas Stage OR Headless/No-GPU Fallback */}
        <div className="relative h-[360px] sm:h-[460px] lg:h-[520px] w-full bg-[#0a0a09]">
          {webglReady ? (
            <div
              ref={canvasHostRef}
              aria-label="Interactive 3D commercial showcase of BANTAI MH-01 instrument"
              className="h-full w-full cursor-grab active:cursor-grabbing"
            />
          ) : (
            <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center space-y-4">
              <AutoEmblem variant="full" size={76} alt="BANTAI MH-01 studio crest" />
              <div className="space-y-1.5 max-w-md">
                <p className="font-mono text-xs font-bold uppercase text-[#ffb800]">
                  BANTAI MH·01 // Studio Hardware Schematic
                </p>
                <p className="text-xs sm:text-sm text-[#c5bfb2]">{currentChapter.caption}</p>
              </div>
            </div>
          )}

          {/* Subtle Bottom Caption Overlay (pointer-events-none so drag works everywhere) */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0a0a09]/95 via-[#0a0a09]/50 to-transparent px-4 sm:px-6 pb-4 pt-10 flex items-end justify-between gap-4">
            <p className="max-w-xl text-xs sm:text-sm text-[#e4dfd4] leading-relaxed">
              {currentChapter.caption}
            </p>
            <span className="hidden sm:inline font-mono text-xs font-bold text-[#ffb800] tabular-nums shrink-0">
              {Math.round(filmProgress * 100)}%
            </span>
          </div>
        </div>

        {/* Film Scrub Progress Track */}
        <div className="h-[3px] w-full bg-[#1e1c19] overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-[#ffb800] origin-left transition-transform duration-75"
            style={{ transform: `scaleX(${Math.max(0.03, filmProgress)})` }}
          />
        </div>

        {/* Commercial Playback & Chapter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#141311] px-4 sm:px-6 py-3 border-t border-white/15">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Commercial film chapters">
            {FILM_CHAPTERS.map(ch => {
              const selected = activeChapter === ch.index;
              return (
                <button
                  key={ch.label}
                  type="button"
                  onClick={() => {
                    setScrollScrub(false);
                    timelineCtrlRef.current?.seekChapter(ch.index);
                  }}
                  aria-pressed={selected}
                  className={`min-h-[44px] px-3 font-mono text-[11px] font-black uppercase border transition-colors ${selected
                    ? 'bg-[#ffb800] text-[#111110] border-[#ffb800]'
                    : 'bg-[#0a0a09] text-[#c5bfb2] border-white/20 hover:border-[#ffb800] hover:text-white'
                    }`}
                >
                  0{ch.index + 1}
                  <span className="hidden sm:inline ml-1.5">{ch.tag.split('// ')[1]}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              disabled={!webglReady}
              className="cx-btn inline-flex min-h-[44px] items-center gap-1.5 border border-white/25 bg-[#0a0a09] px-3.5 font-mono text-xs font-bold uppercase text-white hover:border-[#ffb800] disabled:opacity-40"
            >
              {isPlaying ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={handleReplay}
              disabled={!webglReady}
              className="cx-btn inline-flex min-h-[44px] items-center gap-1.5 border border-[#ffb800] bg-[#ffb800] px-3.5 font-mono text-xs font-black uppercase text-[#111110] disabled:opacity-40"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Replay Film</span>
            </button>

            <button
              type="button"
              onClick={handleToggleScrollScrub}
              disabled={!webglReady}
              aria-pressed={scrollScrub}
              className={`cx-btn inline-flex min-h-[44px] items-center gap-1.5 border px-3 font-mono text-xs font-bold uppercase disabled:opacity-40 ${scrollScrub
                ? 'border-[#3ce8a6] bg-[#3ce8a6]/15 text-[#3ce8a6]'
                : 'border-white/25 bg-[#0a0a09] text-[#c5bfb2] hover:text-white'
                }`}
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>Scroll Sync</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundOn(s => !s)}
              aria-pressed={soundOn}
              aria-label={soundOn ? 'Mute mechanical audio' : 'Enable subtle mechanical audio'}
              className="cx-btn inline-flex min-h-[44px] min-w-[44px] items-center justify-center border border-white/25 bg-[#0a0a09] text-[#c5bfb2] hover:text-white"
            >
              {soundOn ? <Volume2 size={15} className="text-[#3ce8a6]" /> : <VolumeX size={15} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
