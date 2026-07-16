export type SeatPosition = "top" | "right" | "bottom" | "left";

export interface SeatLayout {
  playerId: string;
  position: SeatPosition;
}

export type WallSideCounts = Record<SeatPosition, number>;

const TILES_PER_WALL = 36;
const STACKS_PER_WALL = 18;
const WALL_DRAW_ORDER: SeatPosition[] = ["right", "top", "left", "bottom"];

const POSITION_BY_COUNT: Record<number, SeatPosition[]> = {
  1: ["bottom"],
  2: ["bottom", "top"],
  3: ["bottom", "left", "right"],
  4: ["bottom", "left", "top", "right"]
};

export function getSeatLayouts(playerIds: string[]): SeatLayout[] {
  const positions = POSITION_BY_COUNT[Math.min(Math.max(playerIds.length, 1), 4)] ?? [];
  return playerIds.slice(0, 4).map((playerId, index) => ({
    playerId,
    position: positions[index] ?? "bottom"
  }));
}

export function getWallSideCounts(remainingTiles: number): WallSideCounts {
  const counts: WallSideCounts = {
    top: TILES_PER_WALL,
    right: TILES_PER_WALL,
    bottom: TILES_PER_WALL,
    left: TILES_PER_WALL
  };
  let consumed = 144 - Math.min(144, Math.max(0, remainingTiles));

  for (const side of WALL_DRAW_ORDER) {
    const removed = Math.min(consumed, TILES_PER_WALL);
    counts[side] -= removed;
    consumed -= removed;
  }

  return counts;
}

export function getWallStacks(tileCount: number): number[] {
  const clampedCount = Math.min(TILES_PER_WALL, Math.max(0, tileCount));
  return Array.from({ length: STACKS_PER_WALL }, (_, index) =>
    Math.min(2, Math.max(0, clampedCount - index * 2))
  );
}

export function moveItemById<T extends { id: string }>(items: T[], draggedId: string, targetId: string): T[] {
  if (draggedId === targetId) return items;

  const fromIndex = items.findIndex((item) => item.id === draggedId);
  const toIndex = items.findIndex((item) => item.id === targetId);
  if (fromIndex < 0 || toIndex < 0) return items;

  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return items;

  const adjustedIndex = fromIndex < toIndex ? toIndex - 1 : toIndex;
  next.splice(adjustedIndex, 0, moved);
  return next;
}
