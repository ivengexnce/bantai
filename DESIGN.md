# BANTAI Design System & UX Architecture (`DESIGN.md`)

> **Concept:** **Bambai Broadsheet & Dual-Polarity Workspace** — editorial Mumbai broadsheet typography on public pages paired with a crisp Obsidian Dark / Light Newsprint workspace shell, `BittuMascot` interactive companion, and tactile scroll-driven storytelling.  
> **Tagline:** *Apna Model. Apna Dimaag. Apna AI.*

---

## 1. Brand Identity & Assets

- **Mark & Lockup Component:** `AutoEmblem` (`frontend/web/src/components/auto/AutoEmblem.tsx`)
  - `variant="mark"` renders `/bantai-logo-mark.png` (compact navigation badge, `24px–32px`).
  - `variant="full"` renders `/bantai-logo.png` (expanded header / brand lockup).
- **Static & Metadata Icons (`frontend/web/public/` & `frontend/web/src/app/`):**
  - `/favicon.ico`, `/icon.png`, `/apple-icon.png`, `/opengraph-image.png`, `/manifest.webmanifest`.

---

## 2. Color Tokens (`frontend/web/src/app/globals.css`)

### Theme-Aware Neutral Polarities
| Token | Dark Mode (`html[data-theme="dark"]`, Default) | Light Mode (`html[data-theme="light"]`) | Role |
| :--- | :---: | :---: | :--- |
| `--bg` | `#0a0a09` | `#f4efe4` | Primary canvas (`Carbon` / `Warm Newsprint`) |
| `--s1` | `#141311` | `#fbf9f3` | Elevated panel / card surface |
| `--s2` | `#1e1c19` | `#e9e2d2` | Secondary inset / subtle surface |
| `--t` | `#f7f3e8` | `#111110` | Primary high-contrast ink |
| `--t2` | `#c5bfb2` | `#464037` | Secondary body & metadata ink |
| `--line` | `rgba(247, 243, 232, 0.22)` | `#111110` | Broadsheet hairline & brutalist border |
| `--text-muted` | `#989083` | `#5a5349` | Muted caption ink |

### Signature & Semantic Accents
| Token | Hex | Role |
| :--- | :---: | :--- |
| `--y` | `#ffb800` | Taxi Marigold — primary indicator, active states, drop meter |
| `--cobalt` | `#2b3cff` | Electric Cobalt — primary conversion CTA (`Set up BANTAI`) |
| `--mint` | `#3ce8a6` | Mint Signal — UID privacy, telemetry & healthy engine state |
| `--pink` | `#ff2e7e` | Hot Pink — alert flag, off-duty meter indicator |
| `--ink` | `#111110` | Brutalist drop shadow & dark ink lock |
| `--bt-ok` | `#10b981` | Success verification & toast border |
| `--bt-crimson` | `#ef4444` | Error / destructive / warning states |

### Section-Scoped Poster Blocks (`globals.css`)
Saturated poster bands override `--bg`, `--s1`, `--s2`, `--t`, `--t2`, and `--line` locally so contrast stays crisp regardless of Dark/Light toggle:
- `.block-yellow` (`#ffc619` bg / `#14110f` text)
- `.block-pink` (`#ff3e8a` bg / `#14110f` text)
- `.block-cobalt` (`#2b3cff` bg / `#ffffff` text)
- `.block-mint` (`#5fe3b4` bg / `#14110f` text)
- `.block-ink` (`#14110f` bg / `#f6f4ef` text)

---

## 3. Typography & Broadsheet Grid

- **Font Stack (`globals.css`):**
  - `--font-display`: `"Segoe UI Variable Display", "Bahnschrift", "Inter", system-ui, -apple-system, sans-serif` (display headings, `letter-spacing: -0.02em` base / `-0.045em` hero)
  - `--font-ui`: `"Segoe UI Variable Text", "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif` (body copy)
  - `--font-mono`: `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` (strictly for UIDs, model telemetry, CLI commands, and code blocks)
- **Container & Alignment Grid (`LandingPage.tsx`):**
  - All primary editorial bands (`header`, top issue metadata bar, hero, storytelling sections, and `footer`) share a unified `max-w-7xl` column so vertical grid borders align edge-to-edge.
  - Hero `<h1>` (`APNA MODEL. APNA DIMAAG. APNA AI.`) locks onto a single commanding horizontal desktop line using `lg:text-[clamp(2.5rem,4.38vw,4.35rem)] lg:whitespace-nowrap`.
- **Sticky & Overflow Discipline:**
  - `html`, `body`, and page shells use `overflow-x: clip` (`overflow-x-clip`) instead of `overflow-x: hidden` so `position: sticky` headers and sticky storytelling rails remain active (`top: 80px`) without introducing horizontal scrolling.

---

## 4. Scroll-Driven Storytelling & Motion (`Cinematic.tsx` + `cinematic.css`)

- **Core Components (`frontend/web/src/components/ui/Cinematic.tsx` & `LandingPage.tsx`):**
  - **Hero Opening & Interactive Stage (`LandingPage.tsx` + `BittuMascot` + `LineMaskReveal`):** One-time Kaali-Peeli entrance drive (`cx-taxi-arrive` `1.2s`), suspension settle (`cx-taxi-brake-rock`), wheel rotation (`cx-wheel-roll`), masked headline wipe (`cx-line-mask`), and an interactive `Bittu` mascot + live local chat showcase with starter prompts and 3D hardware-free visual telemetry.
  - **`ParallaxLayer`:** Continuous `requestAnimationFrame` scroll parallax (`speed`, `maxOffset`, `scaleEnd`, dampened to `0.35x` on viewports `< 768px`).
  - **`ScrollDriftTrack`:** Opposite horizontal scroll-scrubbed marquee bands (`direction="left" | "right"`).
  - **`useSectionScrollProgress` + `ScrollVault3D`:** Sticky dual-column `01`–`04` storytelling section paired with a live 3D exploded layer stack (`translateZ` + `rotateX`/`rotateY` scrubbed `0%–100%`).
  - **`FocusFrameSlider`:** 3-column perspective focus carousel (`ArrowLeft` / `ArrowRight` keyboard navigation + numbered tactile index buttons).
  - **`ScrollZoom3D` & `Reveal`:** Continuous perspective zoom cards and one-shot `IntersectionObserver` section reveals.
  - **`useScrollMetrics` & `BackToTopPill`:** Drives the `3px` header progress bar and floating bottom-left back-to-top button after `680px` scroll.
- **Reduced Motion Compliance:** `@media (prefers-reduced-motion: reduce)` in `globals.css` and `cinematic.css` disables loops, transforms, parallax, and keyframes immediately to static end states.

---

## 5. Micro-Interactions & Notifications (`ToastProvider.tsx`)

- **Toast Notification Stack (`frontend/web/src/components/ui/ToastProvider.tsx`):**
  - Floating edge-anchored stack (`fixed top-16 inset-x-3 sm:top-20 sm:right-5 sm:w-96 z-50`), safely clear below sticky headers.
  - Supports `success`, `info`, `warning`, and `error` variants (`role="status"` / `role="alert"`), pause-on-hover countdown bar, optional action button (`min-h-[44px]`), and dismiss button (`min-h-[44px] min-w-[44px]`).
  - **`AnimatedCheck`:** Stroke-drawn SVG confirmation tick (`cx-draw-check` `stroke-dashoffset` animation).
- **Interactive Tactile Detent (`globals.css` + `cinematic.css`):**
  - Global press feedback (`:where(button, a[href]):not(:disabled):active { transform: scale(0.965); }`), `.cx-btn` hover/press motion, `.cx-nudge-right` directional icon nudge, `.cx-spotlight` radial pointer illumination, and desktop-only `MagneticLink` (`±6px` cursor pull).

---

## 6. Web Routes & Workspace Shells (`frontend/web/src/app/`)

| Route | Component / Purpose |
| :--- | :--- |
| `/` | Unauthenticated: `LandingPage` (Bambai Broadsheet + interactive `Bittu` chat preview). Authenticated (`HomeApp`): `GlassIrisNavRail` + `WorkspaceSidebar` + `GlassIrisTopBar` framing **`ChatView`**, **`PersonasView`**, **`AppsView`** (Discover Carousel, Models, Tools, Encrypted Plugins & Skill Dojo), **`LibraryView`** (full-canvas Docs/Slides/Sheets/Design/Whiteboard + extracted code cards), **`WorkspaceView`** (Memories + Hybrid RAG + 13-Tool Agent Actions), scrollable **`SettingsView`** (Appearance accent/size/comfort/hide-mascot controls + offline SVG TOTP MFA), and **`CommandPaletteModal`** (`Ctrl/⌘ + Shift + K`). |
| `/login`, `/signup`, `/auth` | `AuthScreen` — Email/Password, Phone SMS OTP, Google OAuth, and 1-click Demo Profile sign-in with UID security assurances. |
| `/privacy`, `/terms`, `/data-deletion`, `/ownership`, `/security` | `LegalPageShell` — GDPR/Indian DPDP, security architecture, and ownership policy pages. |
| `/thank-you` | Post-action confirmation route. |
| Custom 404 | `not-found.tsx` with direct navigation back to `/`. |
| SEO / Platform | `/robots.txt` (`robots.ts`), `/sitemap.xml` (`sitemap.ts`), `/manifest.webmanifest` (`manifest.ts`), `/opengraph-image.png`. |

---

## 7. Android Companion Theme (`frontend/mobile/App.tsx`)

- Compact native React Native / Expo UI built with `#0a0a0f` / `#0d0e15` / `#11121a` surfaces, `#f0b232` gold primary actions/active borders, `#f4f1ea` foreground ink, custom `AutoRoadLoader` using `Animated.Value`, and 4 bottom tabs (`Chat`, `Tasks`, `Memory`, `Settings`).

---

## 8. UX & Accessibility Floor

- **Minimum Tap Target:** All visible interactive `<button>` and link controls enforce `min-h-[44px]` (`min-h-[46px]` inside transformed/tight hero dispatch strips).
- **Responsive Viewports:** Verified with `0` horizontal overflow at `320x720`, `390x844`, `768x1024`, `1366x768`, and `1440x900` in both Dark and Light themes.
- **Semantics & Landmarks:** One `<h1>` per page (`h1Count === 1`), keyboard-accessible skip link (`Skip to main content` -> `#main-content`), explicit `alt` attributes on meaningful images, and persistent `CookieConsentAnalytics` preferences.
