import type { Tile } from "./types";

const TEXT_DISTRIBUTION: Array<[text: string, count: number]> = [
  ["我", 6],
  ["你", 5],
  ["他", 3],
  ["她", 2],
  ["们", 2],
  ["的", 4],
  ["了", 3],
  ["不", 3],
  ["没", 2],
  ["是", 6],
  ["要", 4],
  ["在", 3],
  ["去", 2],
  ["来", 2],
  ["想", 3],
  ["吃", 2],
  ["喝", 2],
  ["看", 2],
  ["说", 2],
  ["啊", 4],
  ["吧", 3],
  ["吗", 3],
  ["呢", 2],
  ["呀", 2],
  ["哎", 2],
  ["哈", 3],
  ["哦", 1],
  ["笑", 2],
  ["班", 6],
  ["钱", 4],
  ["活", 3],
  ["加", 3],
  ["老", 2],
  ["板", 2],
  ["领", 2],
  ["导", 2],
  ["同", 1],
  ["事", 1],
  ["客", 1],
  ["户", 1],
  ["摸", 2],
  ["摆", 2],
  ["卷", 2],
  ["躺", 2],
  ["装", 2],
  ["废", 2],
  ["疯", 2],
  ["尴", 2],
  ["尬", 2],
  ["社", 2],
  ["死", 2],
  ["绝", 2],
  ["离", 2],
  ["谱", 2],
  ["累", 1],
  ["困", 1],
  ["饿", 1],
  ["惨", 1]
];

export function createDeck(): Tile[] {
  const textTiles = TEXT_DISTRIBUTION.flatMap(([text, count]) =>
    Array.from({ length: count }, (_, copy) => ({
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
