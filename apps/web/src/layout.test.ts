import { describe, expect, it } from "vitest";
import { getSeatLayouts, getWallSideCounts, getWallStacks, moveItemById } from "./layout";

describe("table layout helpers", () => {
  it("places two players across the table", () => {
    expect(getSeatLayouts(["host", "guest"]).map((seat) => seat.position)).toEqual([
      "bottom",
      "top"
    ]);
  });

  it("places three players around bottom, left, and right", () => {
    expect(getSeatLayouts(["host", "guest-2", "guest-3"]).map((seat) => seat.position)).toEqual([
      "bottom",
      "left",
      "right"
    ]);
  });

  it("places four players on all four sides", () => {
    expect(
      getSeatLayouts(["host", "guest-2", "guest-3", "guest-4"]).map((seat) => seat.position)
    ).toEqual(["bottom", "left", "top", "right"]);
  });

  it("moves a hand tile before the dropped tile", () => {
    const tiles = [
      { id: "a", text: "一" },
      { id: "b", text: "二" },
      { id: "c", text: "三" },
      { id: "d", text: "四" }
    ];

    expect(moveItemById(tiles, "d", "b").map((tile) => tile.id)).toEqual(["a", "d", "b", "c"]);
  });

  it("turns the remaining deck into four physical walls", () => {
    expect(getWallSideCounts(144)).toEqual({ top: 36, right: 36, bottom: 36, left: 36 });
    expect(getWallSideCounts(116)).toEqual({ top: 36, right: 8, bottom: 36, left: 36 });
    expect(Object.values(getWallSideCounts(73)).reduce((sum, count) => sum + count, 0)).toBe(73);
    expect(Object.values(getWallSideCounts(0))).toEqual([0, 0, 0, 0]);
  });

  it("keeps two independently removable tiles in every wall stack", () => {
    expect(getWallStacks(36)).toEqual(Array(18).fill(2));
    expect(getWallStacks(23)).toEqual([...Array(11).fill(2), 1, ...Array(6).fill(0)]);
    expect(getWallStacks(0)).toEqual(Array(18).fill(0));
  });
});
