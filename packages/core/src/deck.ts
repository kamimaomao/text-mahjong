import type { Tile } from "./types";

const TEXTS = [
  "我",
  "你",
  "他",
  "她",
  "爱",
  "想",
  "是",
  "不",
  "有",
  "在",
  "去",
  "来",
  "看",
  "听",
  "说",
  "吃",
  "喝",
  "玩",
  "梦",
  "花",
  "月",
  "山",
  "水",
  "风",
  "雨",
  "天",
  "地",
  "人",
  "心",
  "光",
  "白",
  "黑",
  "好",
  "坏",
  "了"
];

export function createDeck(): Tile[] {
  const textTiles = TEXTS.flatMap((text) =>
    Array.from({ length: 4 }, (_, copy) => ({
      id: `${text}-${copy + 1}`,
      text,
      kind: "text" as const
    }))
  );
  const wildcards = Array.from({ length: 4 }, (_, copy) => ({
    id: `wildcard-${copy + 1}`,
    text: "花",
    kind: "wildcard" as const
  }));

  return [...textTiles, ...wildcards];
}

export function shuffleDeck(deck: Tile[], seed: number): Tile[] {
  const shuffled = [...deck];
  let state = seed || 1;

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const swapIndex = state % (index + 1);
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  return shuffled;
}
