# 文字麻将

9:16 mobile-first text mahjong game. The Web app is playable as a local hot-seat game or a host-authoritative WebRTC room and can be deployed as static files through GitHub Pages.

## Scope

- Web: Vite + TypeScript, manual WebRTC signaling, host-authoritative state, and 2/3/4-player rooms.
- Core: pure TypeScript rules and protocol types in `packages/core`.
- WeChat Mini Program: local playable table aligned with the Web interaction and visual model.

The first version does not use a central game server. Manual WebRTC signaling is copied between players.

## Commands

```bash
npm install
npm run dev
npm run test -- --run
npm run build
```

## Manual WebRTC Flow

1. Host selects a 2/3/4-player table, opens `联机`, and clicks `房主加座`.
2. Host sends the generated local signal text to one guest.
3. Guest pastes it into `对方口令` and clicks `客人应答`.
4. Guest sends the generated local signal text back to the host.
5. Host pastes the guest answer into `对方口令` and clicks `房主接入`.
6. For a 3/4-player table, repeat `房主加座` for each remaining guest.

Every DataChannel is assigned to one fixed player seat. Host snapshots are the official game state and guest actions are accepted only for their assigned seat.

## Current Rule Model

- 2 to 4 players.
- 143 text tiles plus 1 wildcard tile.
- The text deck is transcribed from the public 3DGO/MakerWorld `白色失明文字麻将` model preview image.
- A few source-image characters are low-contrast; the deck is kept as an explicit list in `packages/core/src/deck.ts` so corrections are easy.
- Each player starts with 7 tiles.
- Turn flow: draw one tile, discard one tile, or submit a phrase.
- The four physical walls contain 144 independent tile blocks. Dealing and drawing remove the same number of blocks from the visible wall.
- Touch and mouse Pointer Events both support hand sorting.
- Wildcard flower tiles can satisfy missing phrase characters.
- Host acceptance is the final MVP judgement for submitted phrases.

## WeChat Mini Program

`apps/wechat-miniprogram` contains the synchronized local table: 2/3/4-player layouts, physical walls, drawing, discarding, phrase submission, and touch sorting. It does not yet implement peer-to-peer networking inside WeChat.
