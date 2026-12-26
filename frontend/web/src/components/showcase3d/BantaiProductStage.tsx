'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowUp, MessageSquare, Plus, Search, Sparkles } from 'lucide-react';
import { AutoEmblem } from '../auto/AutoEmblem';
import { createCameraController } from './cameraController';
import {
  createMascotController,
  TimelineController,
  WORKSPACE_MODES,
  WorkspaceMode
} from './cinematicTimeline';
import { setupStudioLighting } from './lightingRig';
import { createPostPipeline } from './postAndShaders';
import { buildBantaiProductModel } from './productModel';
import { createStudioFloorMaterial } from './texturesAndShaders';

function isWebGLSupported(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    return Boolean(testCanvas.getContext('webgl2') || testCanvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function BantaiProductStage() {
  const hostRef = useRef<HTMLDivElement>(null);
  const ctrlRef = useRef<TimelineController | null>(null);

  const [webglReady, setWebglReady] = useState(true);
  const [activeMode, setActiveMode] = useState<WorkspaceMode>('chat');
  const [selectedSessionIdx, setSelectedSessionIdx] = useState(0);
  const [draft, setDraft] = useState('');
  const [customTurn, setCustomTurn] = useState<{ prompt: string; reply: string } | null>(null);

  const modeSpec = WORKSPACE_MODES.find(m => m.id === activeMode) || WORKSPACE_MODES[0];

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof window === 'undefined') return;

    if (!isWebGLSupported()) {
      setWebglReady(false);
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isMobile = window.innerWidth < 768;
    const initialW = Math.max(240, host.clientWidth || 560);
    const initialH = Math.max(200, host.clientHeight || 250);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: isMobile ? 'low-power' : 'high-performance',
        alpha: true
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
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const cameraCtrl = createCameraController(initialW, initialH);
    const lighting = setupStudioLighting(renderer, scene, isMobile);
    const product = buildBantaiProductModel();
    scene.add(product.root);

    const floorGeo = new THREE.PlaneGeometry(6, 6);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = createStudioFloorMaterial();
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.9;
    scene.add(floorMesh);

    const shadowGeo = new THREE.PlaneGeometry(4, 4);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.4 });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.y = -0.895;
    shadowMesh.receiveShadow = true;
    scene.add(shadowMesh);

    const post = createPostPipeline(renderer, scene, cameraCtrl.camera);
    const ctrl = createMascotController({
      product,
      cameraCtrl,
      lighting,
      reducedMotion
    });
    ctrlRef.current = ctrl;

    let inViewport = true;
    let tabVisible = !document.hidden;

    const observer = new IntersectionObserver(
      ([entry]) => {
        inViewport = entry.isIntersecting;
      },
      { threshold: 0.1 }
    );
    observer.observe(host);

    const onVisChange = () => {
      tabVisible = !document.hidden;
    };
    document.addEventListener('visibilitychange', onVisChange);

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
      ctrl.setPointerLook(nx, ny);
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
      const w = Math.max(240, Math.round(entry.contentRect.width));
      const h = Math.max(200, Math.round(entry.contentRect.height));
      const curDpr = Math.min(window.devicePixelRatio || 1, w < 768 ? 1.5 : 2);
      renderer.setPixelRatio(curDpr);
      renderer.setSize(w, h);
      cameraCtrl.resize(w, h);
    });
    resizeObserver.observe(host);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!inViewport || !tabVisible) return;

      const elapsed = clock.getElapsedTime();
      if (!reducedMotion) {
        product.root.position.y = Math.sin(elapsed * 1.7) * 0.045;
        product.leftArm.position.y = -0.25 + Math.sin(elapsed * 2.0 + 0.5) * 0.02;
        product.rightArm.position.y = -0.25 + Math.sin(elapsed * 2.0 + 1.1) * 0.02;
      }

      cameraCtrl.update();
      post.render();
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      ctrl.destroy();
      ctrlRef.current = null;
      post.dispose();
      product.dispose();
      lighting.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  const switchMode = (next: WorkspaceMode) => {
    setActiveMode(next);
    setSelectedSessionIdx(0);
    setCustomTurn(null);
    ctrlRef.current?.setMode(next);
  };

  const triggerChip = (prompt: string, reply: string) => {
    setCustomTurn({ prompt, reply });
    ctrlRef.current?.triggerReaction();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = draft.trim();
    if (!q) return;
    setCustomTurn({
      prompt: q,
      reply: `BANTAI (${activeMode.toUpperCase()} · Ollama localhost:11434): Routed locally under your AES-256 UID with ₹0.00 external API billing. Sign in to stream full model responses.`
    });
    setDraft('');
    ctrlRef.current?.triggerReaction();
  };

  const shownPrompt = customTurn?.prompt || modeSpec.samplePrompt;
  const shownReply = customTurn?.reply || modeSpec.sampleReply;

  return (
    <div data-bantai-3d-stage="true" className="mx-auto max-w-6xl px-4 sm:px-6">
      <div className="rounded-2xl border border-black/15 dark:border-white/[0.1] bg-[#0e0e0d] text-[#f7f3e8] shadow-[0_28px_80px_rgba(0,0,0,0.45)] overflow-hidden">
        {/* Clean Freebuff-Style App Window Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] bg-[#141412] px-4 sm:px-5 py-2.5">
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
              <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            </span>
            <AutoEmblem size={22} alt="BANTAI mascot badge" />
          </div>

          {/* Center Mode Pills (Chat / Code / Vault) */}
          <div
            role="tablist"
            aria-label="Workspace modes"
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#0b0b0a] p-1"
          >
            {WORKSPACE_MODES.map(m => {
              const selected = activeMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => switchMode(m.id)}
                  className={`min-h-[44px] rounded-full px-4 font-mono text-xs font-semibold transition-colors ${selected
                    ? 'bg-[#ffb800] text-[#111110] font-bold'
                    : 'text-[#9b9588] hover:text-white'
                    }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <span className="hidden md:inline-flex items-center gap-1.5 font-mono text-[11px] text-[#3ce8a6]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#3ce8a6]" aria-hidden="true" />
            Ollama 11434 · Private
          </span>
        </div>

        {/* Desktop Workspace Split: Left Thread List + Main Mascot & Live Chat */}
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[480px]">
          {/* Left Session Sidebar (Desktop) */}
          <aside className="hidden lg:flex lg:col-span-3 flex-col justify-between border-r border-white/[0.08] bg-[#111110] p-4 space-y-4">
            <div className="space-y-3">
              <div className="space-y-1 text-xs text-[#9b9588]">
                <button
                  type="button"
                  onClick={() => setCustomTurn(null)}
                  className="w-full min-h-[44px] flex items-center gap-2 rounded-xl px-3 text-left text-white/90 hover:bg-white/[0.05] transition-colors"
                >
                  <Plus size={14} aria-hidden="true" />
                  <span>New {modeSpec.label.toLowerCase()}</span>
                </button>
                <div className="min-h-[36px] flex items-center gap-2 px-3 text-[#7a756b]">
                  <Search size={13} aria-hidden="true" />
                  <span>Local threads</span>
                </div>
              </div>

              <div className="border-t border-white/[0.07] pt-3 space-y-1">
                <p className="px-3 pb-1 font-mono text-[10px] uppercase tracking-wider text-[#7a756b]">
                  Recent
                </p>
                {modeSpec.sessions.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setSelectedSessionIdx(idx);
                      setCustomTurn(null);
                      ctrlRef.current?.triggerReaction();
                    }}
                    className={`w-full min-h-[44px] rounded-xl px-3 text-left text-xs truncate transition-colors ${selectedSessionIdx === idx
                      ? 'bg-white/[0.08] text-white font-medium'
                      : 'text-[#9b9588] hover:bg-white/[0.04] hover:text-white'
                      }`}
                  >
                    <MessageSquare size={12} className="inline mr-2 opacity-70" aria-hidden="true" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5 font-mono text-[10px] text-[#9b9588]">
              AES-256 UID · Strict Opt-Out
            </div>
          </aside>

          {/* Main Stage: 3D BANTAI Mascot + Conversation + Live Input Bar */}
          <div className="lg:col-span-9 flex flex-col justify-between bg-[#090908] p-4 sm:p-6 gap-4">
            {/* Mascot Canvas + Greeting */}
            <div className="flex flex-col items-center text-center pt-1">
              <div className="relative h-[220px] sm:h-[245px] w-full max-w-md">
                {webglReady ? (
                  <div
                    ref={hostRef}
                    aria-label="Interactive 3D BANTAI mascot"
                    className="h-full w-full cursor-grab active:cursor-grabbing"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center gap-3">
                    <AutoEmblem variant="full" size={76} alt="BANTAI mascot crest" />
                  </div>
                )}
              </div>

              <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {modeSpec.greeting}
              </h3>
              <p className="mt-1 max-w-lg text-xs sm:text-sm text-[#9b9588]">
                {modeSpec.subtitle}
              </p>
            </div>

            {/* Clean Chat Exchange Bubble Preview */}
            <div className="mx-auto w-full max-w-2xl space-y-2.5">
              <div className="ml-auto max-w-[85%] rounded-2xl bg-white/[0.07] px-4 py-2.5 text-xs sm:text-[13px] text-white">
                {shownPrompt}
              </div>
              <div className="max-w-[92%] rounded-2xl border border-white/[0.08] bg-[#141412] px-4 py-3 text-xs sm:text-[13px] leading-relaxed text-[#dfd9cc] flex items-start gap-2.5">
                <Sparkles size={15} className="shrink-0 mt-0.5 text-[#ffb800]" aria-hidden="true" />
                <span>{shownReply}</span>
              </div>
            </div>

            {/* Interactive Prompt Composer Bar */}
            <div className="mx-auto w-full max-w-2xl space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {modeSpec.quickChips.map(chip => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => triggerChip(chip.prompt, chip.reply)}
                    className="min-h-[44px] rounded-full border border-white/10 bg-white/[0.03] px-3.5 font-mono text-[11px] text-[#c5bfb2] hover:border-[#ffb800]/50 hover:text-white transition-colors"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={handleSubmit}
                className="flex items-center gap-2 rounded-2xl border border-white/[0.12] bg-[#141412] p-1.5 pl-4 focus-within:border-[#ffb800]/60 transition-colors"
              >
                <input
                  type="text"
                  value={draft}
                  onFocus={() => ctrlRef.current?.setTypingActive(true)}
                  onBlur={() => ctrlRef.current?.setTypingActive(draft.trim().length > 0)}
                  onChange={e => {
                    const nextVal = e.target.value;
                    setDraft(nextVal);
                    ctrlRef.current?.setTypingActive(nextVal.trim().length > 0);
                  }}
                  placeholder={`Message BANTAI (${modeSpec.label})...`}
                  aria-label="Test prompt with BANTAI"
                  className="min-w-0 flex-1 bg-transparent text-xs sm:text-sm text-white placeholder:text-[#7a756b] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Send message"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#ffb800] text-[#111110] hover:bg-[#ffc933] transition-colors shrink-0"
                >
                  <ArrowUp size={16} aria-hidden="true" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
