# Text Mahjong WebRTC MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first playable Web MVP for 9:16 text mahjong with a shared rules package and a WeChat Mini Program skeleton.

**Architecture:** Use a minimal npm workspace. `packages/core` owns deterministic rules and protocol types. `apps/web` owns the mobile-first Vite UI and browser WebRTC/manual signaling adapter. `apps/wechat-miniprogram` is a protocol-aligned skeleton that can render local demo state later.

**Tech Stack:** TypeScript, Vite, Vitest, plain DOM/CSS, WebRTC DataChannel, static GitHub Pages build.

---

### Task 1: Workspace Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `apps/web/package.json`
- Create: `apps/web/index.html`
- Create: `apps/web/src/main.ts`
- Create: `apps/web/src/styles.css`
- Create: `packages/core/package.json`
- Create: `packages/core/src/index.ts`
- Create: `apps/wechat-miniprogram/README.md`

- [ ] **Step 1: Create the npm workspace files.**

Add workspace scripts for `dev`, `build`, `test`, and `typecheck`. Keep dependencies limited to Vite, TypeScript, and Vitest.

- [ ] **Step 2: Verify install and empty build.**

Run: `npm install`

Expected: dependencies install and `package-lock.json` is created.

Run: `npm run build`

Expected: Web app builds to `apps/web/dist`.

- [ ] **Step 3: Commit.**

Run: `git add . && git commit -m "chore: scaffold text mahjong workspace"`

### Task 2: Core Rules, Types, and Tests

**Files:**
- Create: `packages/core/src/types.ts`
- Create: `packages/core/src/deck.ts`
- Create: `packages/core/src/reducer.ts`
- Create: `packages/core/src/demo.ts`
- Create: `packages/core/src/core.test.ts`
- Modify: `packages/core/src/index.ts`

- [ ] **Step 1: Write failing Vitest tests.**

Tests must cover deterministic deck shuffle, starting a room, ready players, starting a round, draw/discard turn flow, wildcard phrase validation, accepted win, and draw result on deck exhaustion.

Run: `npm run test -- packages/core/src/core.test.ts --run`

Expected: tests fail because modules are not implemented.

- [ ] **Step 2: Implement minimal core.**

Implement pure functions only:

- `createRoom`
- `addPlayer`
- `setReady`
- `startRound`
- `applyAction`
- `createDeck`
- `shuffleDeck`
- `validatePhrase`

- [ ] **Step 3: Verify core.**

Run: `npm run test -- packages/core/src/core.test.ts --run`

Expected: all core tests pass.

- [ ] **Step 4: Commit.**

Run: `git add packages/core && git commit -m "feat: add text mahjong core rules"`

### Task 3: Web UI Shell

**Files:**
- Modify: `apps/web/src/main.ts`
- Modify: `apps/web/src/styles.css`

- [ ] **Step 1: Build a 9:16 UI around local core state.**

Render lobby controls, room status, opponent seats, discard stream, current hand, draw/discard/ready/start/submit buttons, and log messages.

- [ ] **Step 2: Verify UI build.**

Run: `npm run build`

Expected: Vite production build succeeds.

- [ ] **Step 3: Commit.**

Run: `git add apps/web && git commit -m "feat: add mobile text mahjong web shell"`

### Task 4: Manual WebRTC Transport

**Files:**
- Create: `apps/web/src/webrtc.ts`
- Modify: `apps/web/src/main.ts`

- [ ] **Step 1: Add DataChannel helper.**

Implement host offer creation, guest answer creation, answer import, JSON message send, and message subscription.

- [ ] **Step 2: Wire manual signaling UI.**

Expose textareas for host offer, guest answer, and imported remote descriptions. Keep game actions usable locally when no peer is connected.

- [ ] **Step 3: Verify build.**

Run: `npm run build`

Expected: Vite production build succeeds with WebRTC code.

- [ ] **Step 4: Commit.**

Run: `git add apps/web && git commit -m "feat: add manual webrtc signaling"`

### Task 5: Host-Authority Sync

**Files:**
- Create: `apps/web/src/session.ts`
- Modify: `apps/web/src/main.ts`

- [ ] **Step 1: Add host/guest session controller.**

Host applies core actions and broadcasts snapshots. Guest sends action requests and renders confirmed snapshots.

- [ ] **Step 2: Verify build and tests.**

Run: `npm run test -- --run`

Expected: core tests still pass.

Run: `npm run build`

Expected: Web build succeeds.

- [ ] **Step 3: Commit.**

Run: `git add apps/web && git commit -m "feat: add host authority session flow"`

### Task 6: WeChat Mini Program Skeleton and Docs

**Files:**
- Create: `apps/wechat-miniprogram/app.json`
- Create: `apps/wechat-miniprogram/app.ts`
- Create: `apps/wechat-miniprogram/pages/lobby/lobby.json`
- Create: `apps/wechat-miniprogram/pages/lobby/lobby.wxml`
- Create: `apps/wechat-miniprogram/pages/lobby/lobby.wxss`
- Create: `apps/wechat-miniprogram/pages/lobby/lobby.ts`
- Create: `README.md`
- Create: `.github/workflows/pages.yml`

- [ ] **Step 1: Add Mini Program shell.**

Create a minimal lobby page that documents the shared protocol boundary and shows local placeholder state.

- [ ] **Step 2: Add GitHub Pages workflow and README.**

Document `npm install`, `npm run dev`, `npm run test -- --run`, `npm run build`, and manual WebRTC signaling.

- [ ] **Step 3: Final verification.**

Run: `npm run test -- --run`

Expected: all tests pass.

Run: `npm run build`

Expected: production build succeeds.

- [ ] **Step 4: Commit.**

Run: `git add . && git commit -m "docs: add deployment and mini program skeleton"`

