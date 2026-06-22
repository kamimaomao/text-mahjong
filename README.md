# 文字麻将

9:16 mobile-first text mahjong MVP. The Web app is the first playable target and can be deployed as static files through GitHub Pages.

## Scope

- Web: Vite + TypeScript, manual WebRTC signaling, host-authoritative state.
- Core: pure TypeScript rules and protocol types in `packages/core`.
- WeChat Mini Program: skeleton aligned with the same rules and message names.

The first version does not use a central game server. Manual WebRTC signaling is copied between players.

## Commands

```bash
npm install
npm run dev
npm run test -- --run
npm run build
```

## Manual WebRTC Flow

1. Host opens the Web app and clicks `房主生成`.
2. Host sends the generated local signal text to the guest.
3. Guest pastes it into `远端信令` and clicks `客人应答`.
4. Guest sends the generated local signal text back to the host.
5. Host pastes the guest answer into `远端信令` and clicks `房主导入`.

When the DataChannel opens, host snapshots are the official game state.

## Current Rule Model

- 2 to 4 players.
- 140 text tiles plus 4 wildcard flower tiles.
- The text deck uses a meme-ready weighted distribution rather than flat counts:
  - high-frequency glue: `我/你/的/了/不/没/是/要`
  - tone and reaction: `啊/吧/吗/呢/哈/笑`
  - work and social setup: `班/钱/活/加/老/板/领/导/客/户`
  - punchline pieces: `摆/卷/躺/装/废/疯/尴/尬/社/死/绝/离/谱`
- Each player starts with 7 tiles.
- Turn flow: draw one tile, discard one tile, or submit a phrase.
- Wildcard flower tiles can satisfy missing phrase characters.
- Host acceptance is the final MVP judgement for submitted phrases.

## WeChat Mini Program

`apps/wechat-miniprogram` is a skeleton. It mirrors the Web protocol boundary but does not yet implement peer-to-peer networking.
