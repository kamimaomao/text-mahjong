# Text Mahjong WebRTC MVP Design

## Goal

Build a 9:16 mobile-first browser version of text mahjong that can be hosted as static files on GitHub Pages. The first version uses WebRTC DataChannels for peer-to-peer play. The room creator is the authoritative host for game state, rule checks, and broadcasts.

The same TypeScript rule model and message protocol should be reusable by a WeChat Mini Program version. The Mini Program is developed in parallel at the project-structure and rule-interface level, but the Web version is the first playable target.

## Non-Goals

- No central game server.
- No account system, leaderboard, match history, or cloud save.
- No AI players, spectators, replay system, or host migration.
- No traditional mahjong meld rules such as chi, peng, gang, or 4 melds plus 1 pair.
- No full Web and Mini Program WebRTC compatibility promise in the first version.

## Product Scope

The MVP supports 2 to 4 players.

Players create or join a room, mark ready, and play one full round. During the round, players draw text tiles, discard unwanted text tiles, and try to assemble a valid phrase or sentence. A wildcard flower tile can stand in for any missing character. When a player declares a win, the host records the submitted phrase and triggers the confirmation flow. The first version can use host confirmation as the final ruling, with a visible result broadcast to all players.

## Text Mahjong Rules

The first rule set is intentionally small:

- The deck contains text tiles and wildcard flower tiles.
- The host shuffles and deals.
- A turn consists of drawing one tile, then discarding one tile unless the player declares a win.
- A wildcard flower tile can substitute for any one character in the submitted phrase.
- A win is a submitted phrase or sentence that the host accepts as readable and meaningful.
- The round ends when a win is accepted or the deck is exhausted.
- Scoring is minimal: winner plus one round point; others lose one round point.

Ambiguous language judgement is not automated in the first version. The host is the final judge.

## Architecture

### Shared Core

`packages/core` owns pure TypeScript data structures and functions:

- deck construction and seeded shuffle
- room and game state types
- action and event types
- turn reducer
- win submission validation shape
- snapshot serialization

The core package has no DOM, browser, WebRTC, or Mini Program dependencies.

### Web App

`apps/web` owns:

- 9:16 mobile-first UI
- room creation and join flow
- manual copy/paste or QR-based WebRTC signaling
- WebRTC DataChannel transport
- host and guest client controllers
- rendering of hand, discard pile, deck count, turn state, and result

The first implementation should use simple DOM UI rather than a canvas-heavy renderer because text layout and mobile controls are the main experience.

### Mini Program App

`apps/wechat-miniprogram` owns:

- matching page structure for lobby and game table
- local demo flow using the shared core package
- protocol-compatible action and event naming

The first version does not need full peer-to-peer networking inside WeChat. It should stay aligned with shared state and protocol contracts so networking can be added later.

## Networking

The Web version uses WebRTC DataChannels. GitHub Pages serves only static assets.

The first signaling path is manual:

1. Host creates a room and generates an offer.
2. Guest pastes or scans the host offer.
3. Guest generates an answer.
4. Host imports the guest answer.
5. DataChannel opens and the host sends the current room snapshot.

This is less convenient than a signaling server, but it preserves the no-server constraint.

## Host Authority

The host is the only authority that can mutate the official room state.

Guest clients send action requests:

- join room
- ready
- draw
- discard
- submit win
- acknowledge result

The host validates each request against the current state. If accepted, the host applies the reducer and broadcasts an event plus the latest state version. If rejected, the host sends an error event to the requester.

If the host disconnects, the MVP room ends. Host migration is explicitly out of scope.

## State Sync

Each official state update has:

- `roomId`
- `seq`
- `stateVersion`
- `event`
- `snapshot` when needed

Clients render only confirmed host state. Local optimistic UI is limited to button disabled states and pending indicators.

## UI Direction

The Web UI is a portrait game table:

- top area: opponents and room status
- center area: discard stream and submitted phrase preview
- lower area: current player's hand
- bottom controls: draw, discard, submit win, ready, copy signaling

The visual style should be high-contrast and text-first. Tile cards can be simple rectangles with large Chinese characters.

## Validation

Core rules should be tested before UI work:

- deck construction includes wildcard flowers
- seeded shuffle is deterministic
- only the current player can draw or discard
- discard advances turn
- wildcard flowers can satisfy submitted phrase placeholders
- accepted win ends the round
- deck exhaustion causes draw result

Web validation:

- build succeeds
- at least one local two-player manual signaling flow can complete a round
- mobile 9:16 layout has no overlapping controls

Mini Program validation:

- project directory exists
- page can import or mirror core protocol types
- local demo state can render a hand and submit action names matching the Web protocol

