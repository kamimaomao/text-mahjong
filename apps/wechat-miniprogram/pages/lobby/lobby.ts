type SeatPosition = "top" | "right" | "bottom" | "left";

type MiniTile = {
  id: string;
  text: string;
  tone: "black" | "red" | "blue";
};

type WallStack = {
  id: string;
  layers: number;
  tiles: number[];
};

type WallSide = {
  position: SeatPosition;
  stacks: WallStack[];
};

type Seat = {
  id: string;
  name: string;
  initial: string;
  position: SeatPosition;
  score: number;
  current: boolean;
};

type PageData = {
  roomId: string;
  playerOptions: number[];
  playerCount: number;
  phase: "lobby" | "playing" | "finished";
  phaseLabel: string;
  message: string;
  seats: Seat[];
  wallSides: WallSide[];
  hand: MiniTile[];
  emptySlots: number[];
  discards: MiniTile[];
  remainingTiles: number;
  hasDrawn: boolean;
  selectedIndex: number;
  showWin: boolean;
  phrase: string;
};

type MiniPage = {
  data: PageData;
  setData(update: Partial<PageData>): void;
  dragIndex: number;
  dragStartX: number;
};

type TapEvent = {
  currentTarget: { dataset: Record<string, number> };
};

type MiniTouchEvent = TapEvent & {
  touches: Array<{ clientX: number }>;
  changedTouches: Array<{ clientX: number }>;
};

type MiniInputEvent = {
  detail: { value: string };
};

const TILE_TEXTS = [
  "爱", "骗", "妈", "看", "多", "痛", "像", "醒", "把", "夜", "甜", "宅", "笑", "冷", "梦", "野",
  "我", "你", "好", "懒", "钱", "花", "空", "坏", "喜", "老", "死", "哈", "神", "愉", "狂", "呆"
];
const POSITIONS: Record<number, SeatPosition[]> = {
  2: ["bottom", "top"],
  3: ["bottom", "left", "right"],
  4: ["bottom", "left", "top", "right"]
};

let tileSerial = 0;

Page({
  data: createPageData(4),
  dragIndex: -1,
  dragStartX: 0,

  setPlayerCount(this: MiniPage, event: TapEvent) {
    if (this.data.phase !== "lobby") return;
    const playerCount = Number(event.currentTarget.dataset.count);
    if (![2, 3, 4].includes(playerCount)) return;
    this.setData(createPageData(playerCount));
  },

  startRound(this: MiniPage) {
    tileSerial = 0;
    const hand = Array.from({ length: 7 }, (_, index) => createTile(TILE_TEXTS[index] ?? "字"));
    const remainingTiles = 144 - this.data.playerCount * 7;
    this.setData({
      phase: "playing",
      phaseLabel: "摸字",
      message: "牌墙已开，先摸一张。",
      hand,
      remainingTiles,
      wallSides: buildWallSides(remainingTiles),
      hasDrawn: false,
      selectedIndex: -1,
      discards: [],
      showWin: false,
      phrase: ""
    });
  },

  drawTile(this: MiniPage) {
    if (this.data.phase !== "playing" || this.data.hasDrawn || this.data.remainingTiles <= 0) return;
    const text = TILE_TEXTS[(tileSerial + this.data.playerCount * 7) % TILE_TEXTS.length] ?? "字";
    const remainingTiles = this.data.remainingTiles - 1;
    this.setData({
      hand: [...this.data.hand, createTile(text)],
      remainingTiles,
      wallSides: buildWallSides(remainingTiles),
      hasDrawn: true,
      phaseLabel: "出字",
      message: "摸到了，留它还是打掉？"
    });
  },

  selectTile(this: MiniPage, event: TapEvent) {
    if (this.data.phase !== "playing") return;
    this.setData({ selectedIndex: Number(event.currentTarget.dataset.index) });
  },

  discardTile(this: MiniPage) {
    if (!this.data.hasDrawn || this.data.selectedIndex < 0) return;
    const hand = [...this.data.hand];
    const discarded = hand.splice(this.data.selectedIndex, 1)[0];
    if (!discarded) return;
    this.setData({
      hand,
      discards: [...this.data.discards, discarded].slice(-10),
      hasDrawn: false,
      selectedIndex: -1,
      phaseLabel: "摸字",
      message: `「${discarded.text}」落桌，轮到下一家。`
    });
  },

  beginTileDrag(this: MiniPage, event: MiniTouchEvent) {
    this.dragIndex = Number(event.currentTarget.dataset.index);
    this.dragStartX = event.touches[0]?.clientX ?? 0;
  },

  finishTileDrag(this: MiniPage, event: MiniTouchEvent) {
    if (this.dragIndex < 0) return;
    const endX = event.changedTouches[0]?.clientX ?? this.dragStartX;
    const tileStep = 46;
    const delta = Math.round((endX - this.dragStartX) / tileStep);
    const targetIndex = Math.max(0, Math.min(this.data.hand.length - 1, this.dragIndex + delta));
    if (targetIndex !== this.dragIndex) {
      const hand = [...this.data.hand];
      const moved = hand.splice(this.dragIndex, 1)[0];
      if (moved) {
        hand.splice(targetIndex, 0, moved);
        this.setData({ hand, selectedIndex: targetIndex });
      }
    }
    this.dragIndex = -1;
  },

  openWin(this: MiniPage) {
    if (this.data.phase !== "playing") return;
    this.setData({ showWin: true });
  },

  closeWin(this: MiniPage) {
    this.setData({ showWin: false });
  },

  updatePhrase(this: MiniPage, event: MiniInputEvent) {
    this.setData({ phrase: event.detail.value });
  },

  submitWin(this: MiniPage) {
    const phrase = this.data.phrase.trim();
    if (!phrase) {
      this.setData({ message: "先说一句能胡的话。" });
      return;
    }
    this.setData({
      phase: "finished",
      phaseLabel: "胡了",
      message: `「${phrase}」拍桌成胡。`,
      showWin: false
    });
  },

  backToLobby(this: MiniPage) {
    this.setData(createPageData(this.data.playerCount));
  }
});

function createPageData(playerCount: number): PageData {
  return {
    roomId: "8848",
    playerOptions: [2, 3, 4],
    playerCount,
    phase: "lobby",
    phaseLabel: "待开局",
    message: `${playerCount} 人桌已经摆好。`,
    seats: buildSeats(playerCount),
    wallSides: buildWallSides(144),
    hand: [],
    emptySlots: Array.from({ length: 7 }, (_, index) => index),
    discards: [],
    remainingTiles: 144,
    hasDrawn: false,
    selectedIndex: -1,
    showWin: false,
    phrase: ""
  };
}

function buildSeats(playerCount: number): Seat[] {
  const positions = POSITIONS[playerCount] ?? POSITIONS[4];
  return Array.from({ length: playerCount }, (_, index) => ({
    id: index === 0 ? "host" : `guest-${index + 1}`,
    name: index === 0 ? "你" : `玩家${index + 1}`,
    initial: index === 0 ? "你" : "玩",
    position: positions[index] ?? "bottom",
    score: 0,
    current: index === 0
  }));
}

function buildWallSides(remainingTiles: number): WallSide[] {
  const counts: Record<SeatPosition, number> = { top: 36, right: 36, bottom: 36, left: 36 };
  let consumed = 144 - Math.max(0, Math.min(144, remainingTiles));
  for (const side of ["right", "top", "left", "bottom"] as SeatPosition[]) {
    const removed = Math.min(consumed, 36);
    counts[side] -= removed;
    consumed -= removed;
  }
  return (["top", "right", "bottom", "left"] as SeatPosition[]).map((position) => ({
    position,
    stacks: Array.from({ length: 18 }, (_, index) => {
      const layers = Math.min(2, Math.max(0, counts[position] - index * 2));
      return { id: `${position}-${index}`, layers, tiles: Array.from({ length: layers }, (_, layer) => layer) };
    })
  }));
}

function createTile(text: string): MiniTile {
  tileSerial += 1;
  const tones: MiniTile["tone"][] = ["black", "red", "blue"];
  return { id: `${text}-${tileSerial}`, text, tone: tones[tileSerial % tones.length] ?? "black" };
}
