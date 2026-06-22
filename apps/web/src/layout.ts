export type SeatPosition = "top" | "right" | "bottom" | "left";

export interface SeatLayout {
  playerId: string;
  position: SeatPosition;
}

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
